// 06-ui/battle-view/index.js — M24 战斗视图（纯 DOM ESM + 内联 SVG 程序化背景）
// 唯一权威：docs/00-需求原文.md 第 4.3/4.4/4.7/5/8 节；00-contracts/{ids,types,ui-api,precedence}；
//           02-core/calc-damage.js（estimateDamage/calcDamage 签名）；01-config/index.js（CONFIG）。
// 铁律：只读契约与内核；无第三方库、无外部图片、无 Math.random 规则数值。

import { ELEMENT_CN, UNIT_STATES } from '../../00-contracts/ids.js';
import { CONFIG as DEFAULT_CFG } from '../../01-config/index.js';
import { estimateDamage, calcDamage } from '../../02-core/calc-damage.js';

const STATUS_GLYPH = Object.freeze({
  stun: '晕', freeze: '冰', confusion: '乱', vinePoison: '毒', burn: '灼',
  atkDown: '攻', defDown: '防', armorBreak: '甲', frost: '霜', rockPress: '压',
  thoughtErosion: '蚀', shield: '盾', taunt: '嘲', guard: '势'
});
const DEFAULT_HERO_NAMES = Object.freeze(['云小霄', '叶灵儿', '沈听潮', '炎小炽', '石小坚']);
const DEFAULT_HERO_SECTS = Object.freeze(['lingxiao', 'qingteng', 'canglan', 'chiyan', 'panshi']);
const DEFAULT_PET_NAMES = Object.freeze(['云朵灵猴', '捣药玉兔', '玄甲小龟', '赤焰灵狐', '机关木鸢']);
const GROUP_CN = Object.freeze(['一', '二', '三', '四', '五']);
const ELEM_CLASS = Object.freeze({ metal: 'metal', wood: 'wood', water: 'water', fire: 'fire', earth: 'earth', none: 'none' });
const BEAT_MS = 1750;          // 8 章：行动动画 1.5–2s
const META_BEAT_MS = 420;      // 回合/队列等元事件节奏
const REPLAY_STEP_MS = 240;    // 回放非行动事件步进
const LOG_DOM_CAP = 260;       // 日志 DOM 上限，防止 400+ 事件内存膨胀
const FX_NODE_CAP = 48;        // 特效节点上限
const INTERACT_DEFAULT_SEC = 10;

function num(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}
function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}
function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function fmt(v, digits = 2) {
  if (!Number.isFinite(Number(v))) return '-';
  return Number(v).toFixed(digits).replace(/\.?0+$/, '');
}
function dice(v) {
  const n = num(v, NaN);
  if (!Number.isFinite(n)) return '-';
  return n <= 1 ? `${Math.round(n * 100)}（${n.toFixed(3)}）` : fmt(n, 3);
}
function pctText(v, digits = 0) {
  return `${(num(v) * 100).toFixed(digits)}%`;
}
function arr(v) {
  return Array.isArray(v) ? v : [];
}
function obj(v) {
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
}
function pickList(source, keys) {
  for (const k of keys) {
    if (Array.isArray(source?.[k])) return source[k];
  }
  return [];
}
function section(config, key, fallbackKey) {
  return obj(config?.[key] ?? (fallbackKey ? config?.[fallbackKey] : null));
}
function collectIndex(config) {
  const skills = new Map();
  for (const k of ['hero-skills', 'pet-skills', 'heroSkills', 'petSkills']) {
    for (const s of pickList(config, [k])) {
      if (s && (s.id || s.skillId)) skills.set(s.id || s.skillId, s);
    }
  }
  const mapOf = keys => {
    const m = new Map();
    for (const k of keys) {
      for (const item of pickList(config, [k])) {
        if (item && (item.id || item.name)) m.set(item.id || item.name, item);
      }
    }
    return m;
  };
  return {
    skills,
    statuses: mapOf(['statuses']),
    sects: mapOf(['sects']),
    reactions: mapOf(['reactions']),
    artifacts: mapOf(['artifacts']),
    potions: mapOf(['potions']),
    pets: mapOf(['pets'])
  };
}

function makePlaceholderUnit(side, groupIndex, idx) {
  const isPet = groupIndex >= 5;
  const heroIdx = groupIndex - 5;
  const sectId = DEFAULT_HERO_SECTS[groupIndex % 5];
  const sect = DEFAULT_CFG.sects?.find(s => s.id === sectId);
  const name = side === 'A'
    ? (isPet ? DEFAULT_PET_NAMES[heroIdx] : DEFAULT_HERO_NAMES[groupIndex])
    : (isPet ? `敌方·${DEFAULT_PET_NAMES[heroIdx]}` : `敌方·${sect?.name || '修士'}${GROUP_CN[groupIndex]}`);
  const base = {
    id: `${side}${groupIndex}`, side, kind: isPet ? 'PET' : 'HERO', groupIndex,
    name, sectId: isPet ? 'common' : sectId,
    element: isPet ? ['metal', 'wood', 'earth', 'fire', 'water'][heroIdx] : (sect?.element || 'none'),
    hp: 1000, maxHp: 1000, mp: 100, maxMp: 100, spirit: 3, maxSpirit: 5,
    rp: 0, maxRp: 200, speed: 100, atkPhys: 100, atkMag: 100, defPhys: 50, defMag: 50,
    healCoeff: 1, critRate: 0.05, dodgeRate: 0.03, damageReduction: 0, activeAura: 0,
    statuses: [], guardSlot: null, shield: null, status: 'STANDING',
    negativeHp: 0, downedGain: 0, defendFlag: false, tauntSource: null,
    chargingStacks: 0, elementShift: null, dormantTurns: 2,
    skillIds: isPet ? ['pet_common_01'] : ['basic_hero'],
    skillUses: {}, artifactId: null, potionIds: []
  };
  return base;
}

function normalizeUnit(raw, idx) {
  const u = obj(raw);
  const side = u.side === 'B' ? 'B' : 'A';
  const groupIndex = Number.isInteger(u.groupIndex) ? clamp(u.groupIndex, 0, 9)
    : (Number.isInteger(idx) ? idx % 10 : 0);
  const placeholder = makePlaceholderUnit(side, groupIndex, groupIndex);
  const kind = u.kind === 'PET' || groupIndex >= 5 ? 'PET' : 'HERO';
  const hp = num(u.hp, placeholder.hp);
  const maxHp = Math.max(1, num(u.maxHp, hp || placeholder.maxHp));
  const mp = num(u.mp, placeholder.mp);
  const maxMp = Math.max(1, num(u.maxMp, mp || placeholder.maxMp));
  const spirit = num(u.spirit, placeholder.spirit);
  return {
    ...placeholder,
    id: typeof u.id === 'string' && u.id ? u.id : `${side}${groupIndex}`,
    side, kind, groupIndex,
    name: typeof u.name === 'string' && u.name ? u.name : placeholder.name,
    sectId: u.sectId || placeholder.sectId,
    element: ELEMENT_CN[u.element] ? u.element : placeholder.element,
    hp, maxHp, mp, maxMp,
    spirit, maxSpirit: Math.max(1, num(u.maxSpirit, spirit || placeholder.maxSpirit)),
    rp: num(u.rp, 0), maxRp: Math.max(1, num(u.maxRp, 200)),
    speed: num(u.speed, placeholder.speed),
    atkPhys: num(u.atkPhys, placeholder.atkPhys), atkMag: num(u.atkMag, placeholder.atkMag),
    defPhys: num(u.defPhys, placeholder.defPhys), defMag: num(u.defMag, placeholder.defMag),
    healCoeff: num(u.healCoeff, 1), critRate: num(u.critRate, 0.05), dodgeRate: num(u.dodgeRate, 0.03),
    damageReduction: num(u.damageReduction, 0), activeAura: num(u.activeAura, 0),
    statuses: arr(u.statuses).map(s => ({ ...obj(s) })),
    guardSlot: u.guardSlot ? { ...obj(u.guardSlot) } : null,
    shield: u.shield ? { ...obj(u.shield) } : null,
    status: UNIT_STATES.includes(u.status) ? u.status : (hp <= 0 ? (kind === 'PET' ? 'SEVERED' : 'DOWNED') : 'STANDING'),
    negativeHp: num(u.negativeHp, hp < 0 ? -hp : 0),
    downedGain: num(u.downedGain, 0),
    defendFlag: Boolean(u.defendFlag),
    tauntSource: u.tauntSource ?? null,
    chargingStacks: num(u.chargingStacks, 0),
    elementShift: u.elementShift ? { ...obj(u.elementShift) } : null,
    dormantTurns: num(u.dormantTurns ?? u.sleepTurns ?? u.turns, 2),
    skillIds: arr(u.skillIds).length ? [...u.skillIds] : placeholder.skillIds,
    skillUses: { ...obj(u.skillUses) },
    artifactId: u.artifactId ?? null,
    potionIds: arr(u.potionIds)
  };
}

function normalizeEvents(input) {
  return arr(input).map((raw, i) => {
    const ev = obj(raw);
    const payload = obj(ev.payload);
    const type = typeof ev.type === 'string' ? ev.type.toUpperCase() : 'LOG';
    const targetIds = arr(ev.targetIds).length ? [...ev.targetIds]
      : payload.targetId ? [payload.targetId]
        : payload.unitId ? [payload.unitId] : [];
    return {
      ...ev,
      type,
      payload,
      eventId: ev.eventId ?? i + 1,
      stateVersion: num(ev.stateVersion, i + 1),
      round: num(ev.round, 0),
      actionSeq: num(ev.actionSeq, 0),
      actorId: ev.actorId ?? payload.actorId ?? payload.sourceUnitId ?? payload.ownerId ?? null,
      targetIds,
      rollLogs: arr(ev.rollLogs).length ? arr(ev.rollLogs)
        : (arr(payload.rollLogs).length ? arr(payload.rollLogs)
          : (payload.roll != null || payload.threshold != null ? [payload] : []))
    };
  }).filter(Boolean);
}

function initialUnitsFromSnapshot(snapshot) {
  const rawUnits = pickList(snapshot, ['units', 'state.units']);
  const embedded = snapshot?.state?.units || snapshot?.snapshot?.units;
  const list = rawUnits.length ? rawUnits : arr(embedded);
  const units = new Map();
  for (let i = 0; i < 10; i++) {
    units.set(`A${i}`, makePlaceholderUnit('A', i, i));
    units.set(`B${i}`, makePlaceholderUnit('B', i, i));
  }
  for (let i = 0; i < list.length; i++) units.set(`${i}`, normalizeUnit(list[i], i));
  // 以规范 ID 覆盖，保持 A0..A9 / B0..B9 全 20 单位恒定
  const byId = new Map();
  for (const u of units.values()) byId.set(`${u.side}${u.groupIndex}`, u);
  for (let i = 0; i < 10; i++) {
    if (!byId.has(`A${i}`)) byId.set(`A${i}`, makePlaceholderUnit('A', i, i));
    if (!byId.has(`B${i}`)) byId.set(`B${i}`, makePlaceholderUnit('B', i, i));
  }
  return new Map([...byId.entries()].sort((a, b) => a[0].localeCompare(b[0])));
}

const SCENE_SVG = `
<svg class="bv-scene" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="bvSky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="var(--bv-ink)" />
      <stop offset="48%" stop-color="var(--bv-panel)" />
      <stop offset="100%" stop-color="var(--bv-ink)" />
    </linearGradient>
    <radialGradient id="bvAura" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="var(--bv-gold)" stop-opacity=".22" />
      <stop offset="60%" stop-color="var(--bv-jade)" stop-opacity=".06" />
      <stop offset="100%" stop-color="var(--bv-gold)" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="bvMount" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="var(--bv-card)" stop-opacity=".85" />
      <stop offset="100%" stop-color="var(--bv-ink)" stop-opacity=".96" />
    </linearGradient>
    <filter id="bvBlur"><feGaussianBlur stdDeviation="9" /></filter>
  </defs>
  <rect width="1280" height="720" fill="url(#bvSky)" />
  <g opacity=".55">
    <path d="M0 250 L90 165 L175 225 L265 128 L360 215 L470 145 L580 228 L690 156 L800 220 L910 132 L1030 215 L1140 158 L1280 235 L1280 360 L0 360 Z" fill="url(#bvMount)" />
    <path d="M0 560 L110 470 L210 525 L330 430 L445 515 L560 445 L680 520 L790 440 L910 518 L1035 435 L1150 505 L1280 455 L1280 720 L0 720 Z" fill="url(#bvMount)" opacity=".7" />
  </g>
  <g fill="var(--bv-jade)" opacity=".09" filter="url(#bvBlur)">
    <ellipse cx="180" cy="330" rx="220" ry="34" /><ellipse cx="640" cy="362" rx="300" ry="30" />
    <ellipse cx="1080" cy="318" rx="240" ry="36" /><ellipse cx="330" cy="470" rx="260" ry="32" />
    <ellipse cx="960" cy="485" rx="260" ry="30" />
  </g>
  <g fill="var(--bv-gold)" opacity=".45">
    <circle cx="92" cy="96" r="1.4" /><circle cx="310" cy="62" r="1" /><circle cx="520" cy="118" r="1.3" />
    <circle cx="810" cy="70" r="1.1" /><circle cx="1060" cy="105" r="1.5" /><circle cx="1195" cy="68" r="1" />
    <circle cx="150" cy="620" r="1.2" /><circle cx="720" cy="660" r="1" /><circle cx="1130" cy="610" r="1.3" />
  </g>
  <g class="bv-array" transform="translate(640 345)" stroke="var(--bv-gold)" fill="none">
    <circle r="205" stroke-opacity=".18" stroke-width="1.2" />
    <circle r="168" stroke-opacity=".26" stroke-width="1" stroke-dasharray="8 10" />
    <circle r="118" stroke-opacity=".14" stroke-width="1" />
    <circle r="74" stroke-opacity=".22" stroke-width="1" />
    <path d="M-230 0 L230 0 M0 -170 L0 170 M-162 -162 L162 162 M-162 162 L162 -162" stroke-opacity=".12" stroke-width="1" />
    <g stroke-opacity=".34" stroke-width="1.4">
      <path d="M-12 -205 L12 -205 M-12 205 L12 205 M-205 -12 L-205 12 M205 -12 L205 12" />
      <path d="M-150 -150 L-134 -134 M150 -150 L134 -134 M-150 150 L-134 134 M150 150 L134 134" />
    </g>
  </g>
  <rect width="1280" height="720" fill="url(#bvAura)" opacity=".55" />
</svg>`;

const ROWS = Object.freeze([
  { key: 'bp', side: 'B', kind: 'PET', label: '敌方灵宠' },
  { key: 'bh', side: 'B', kind: 'HERO', label: '敌方人物' },
  { key: 'ah', side: 'A', kind: 'HERO', label: '我方人物' },
  { key: 'ap', side: 'A', kind: 'PET', label: '我方灵宠' }
]);

/**
 * M24 精确导出
 * @returns {{applyEvents:Function,setSnapshot:Function,setSpeed:Function,showReplay:Function,destroy:Function}}
 */
export function createBattleView({ mount, cfg, onCommand, onFinish, onToast } = {}) {
  if (!mount || typeof mount.appendChild !== 'function') throw new Error('createBattleView: mount 必填');
  const config = cfg && typeof cfg === 'object' && Object.keys(cfg).length ? cfg : DEFAULT_CFG;
  const index = collectIndex(config);
  const constants = obj(config.constants);
  const combatCfg = obj(constants.combat);
  const downCfg = obj(constants.downed);
  const interCfg = obj(obj(config.matchmaking).interactionAndProtocol);
  const deathLine = Math.abs(num(downCfg.deathLine, -0.5));
  const downedSeq = arr(downCfg.sequence).length ? arr(downCfg.sequence) : [0.1, 0.15, 0.2, 0.25, 0.3];
  const interactSec = num(interCfg.interactTimeoutSec, INTERACT_DEFAULT_SEC);

  let destroyed = false;
  let speed = 1;
  let mode = 'live'; // live | replay
  let alwaysExpand = false;
  let units = initialUnitsFromSnapshot(null);
  let baseUnits = null;
  let currentRound = 0;
  let actionSeq = 0;
  let activeActorId = null;
  let currentQueue = [];
  let armedSkillId = null;
  let selectedTargetId = null;
  let lastSkill = null;
  let pendingInteract = null;
  let finishedPayload = null;
  let stateVersion = 0;

  // 队列与回放
  let liveQueue = [];
  let liveHead = 0;
  let livePumpTimer = null;
  let livePumping = false;
  let replayEvents = [];
  let replayCursor = 0;
  let replayPlaying = false;
  let replayTimer = null;
  let finishNotified = false;

  // 资源追踪（全部在 destroy 清理）
  const timers = new Set();
  const intervals = new Set();
  const fxNodes = new Set();
  const cardEls = new Map();
  const cardRefs = new Map();

  const safeToast = msg => { if (typeof onToast === 'function' && !destroyed) onToast(String(msg)); };
  const safeCommand = cmd => { if (typeof onCommand === 'function' && !destroyed) onCommand(cmd); };
  const safeFinish = payload => { if (typeof onFinish === 'function' && !destroyed) onFinish(payload); };
  function later(fn, ms) {
    const id = setTimeout(() => {
      timers.delete(id);
      if (!destroyed) fn();
    }, Math.max(0, ms));
    timers.add(id);
    return id;
  }
  function every(fn, ms) {
    const id = setInterval(() => { if (!destroyed) fn(); }, ms);
    intervals.add(id);
    return id;
  }
  function cancelTimer(id) {
    if (id != null) { clearTimeout(id); timers.delete(id); }
  }

  // ---------- DOM 骨架 ----------
  const root = document.createElement('div');
  root.className = 'bv';
  root.style.setProperty('--bv-speed', String(speed));
  root.innerHTML = `
    <div class="bv-top">
      <div class="bv-title"><span class="bv-seal">云墟</span><strong>仙战 · 擂台录</strong><em data-role="roundLabel">第 0 回合</em></div>
      <div class="bv-top-right">
        <span class="bv-hint">敌方在上 · 我方在下 · 灵宠居后</span>
        <div class="bv-speed-group" role="group" aria-label="播放倍速">
          <button type="button" class="bv-btn bv-speed-btn is-on" data-act="speed1">1×</button>
          <button type="button" class="bv-btn bv-speed-btn" data-act="speed2">2×</button>
        </div>
        <button type="button" class="bv-btn bv-toggle" data-act="alwaysExpand" aria-pressed="false">常展开算式：关</button>
        <span class="bv-ver" data-role="versionLabel">v0</span>
      </div>
    </div>
    <div class="bv-arena" data-role="arena">
      ${SCENE_SVG}
      <div class="bv-rows">
        <div class="bv-row" data-row="bp"></div>
        <div class="bv-row" data-row="bh"></div>
        <div class="bv-divider"><span class="bv-div-line"></span><span class="bv-div-text" data-role="dividerText">云墟擂台 · 第 0 回合</span><span class="bv-div-line"></span></div>
        <div class="bv-row" data-row="ah"></div>
        <div class="bv-row" data-row="ap"></div>
      </div>
      <div class="bv-fx-layer" data-role="fxLayer"></div>
      <div class="bv-banner" data-role="banner" hidden></div>
    </div>
    <div class="bv-replay" data-role="replayBar" hidden>
      <button type="button" class="bv-btn" data-act="replayPlay">播放</button>
      <button type="button" class="bv-btn" data-act="replayPause">暂停</button>
      <input type="range" class="bv-range" data-role="replayRange" min="0" max="0" value="0" aria-label="回放进度">
      <span data-role="replayInfo">0 / 0</span>
      <button type="button" class="bv-btn" data-act="replayExit">退出回放</button>
    </div>
    <div class="bv-dock">
      <section class="bv-command">
        <header class="bv-panel-head"><span>指令 · <b data-role="actorName">待命</b></span><span class="bv-cmd-sub" data-role="cmdHint">点击技能与目标提交决策</span></header>
        <div class="bv-skills" data-role="skills"></div>
        <div class="bv-cmd-foot">
          <button type="button" class="bv-btn bv-basic" data-act="basic">普攻（必中·100%）</button>
          <button type="button" class="bv-btn bv-defend" data-act="defend">防御（解嘲·守势30%）</button>
          <button type="button" class="bv-btn bv-mini" data-act="delay">延迟行动</button>
          <span class="bv-potions" data-role="potions"></span>
          <button type="button" class="bv-btn bv-clear" data-act="clearArm">取消选中</button>
        </div>
      </section>
      <section class="bv-log">
        <header class="bv-panel-head">
          <span>战斗日志 · <b data-role="logCount">0</b> 条</span>
          <span class="bv-log-tools">
            <button type="button" class="bv-btn bv-mini" data-act="scrollLatest">滚动定位</button>
          </span>
        </header>
        <div class="bv-log-list" data-role="logList"></div>
      </section>
    </div>
    <div class="bv-interact" data-role="interact" hidden>
      <div class="bv-interact-card">
        <div class="bv-interact-title" data-role="interactTitle">交互法宝</div>
        <p class="bv-interact-desc" data-role="interactDesc"></p>
        <div class="bv-interact-timer">
          <div class="bv-interact-track"><i data-role="interactFill"></i></div>
          <span data-role="interactCountdown">10.0 秒</span>
        </div>
        <div class="bv-interact-targets" data-role="interactTargets"></div>
        <div class="bv-interact-foot">
          <button type="button" class="bv-btn" data-act="interactAbandon">放弃，不判负</button>
        </div>
      </div>
    </div>
    <div class="bv-tip" data-role="tip" hidden></div>
  `;
  mount.appendChild(root);

  const q = sel => root.querySelector(sel);
  const el = {
    arena: q('[data-role="arena"]'),
    fxLayer: q('[data-role="fxLayer"]'),
    roundLabel: q('[data-role="roundLabel"]'),
    versionLabel: q('[data-role="versionLabel"]'),
    dividerText: q('[data-role="dividerText"]'),
    banner: q('[data-role="banner"]'),
    replayBar: q('[data-role="replayBar"]'),
    replayRange: q('[data-role="replayRange"]'),
    replayInfo: q('[data-role="replayInfo"]'),
    actorName: q('[data-role="actorName"]'),
    cmdHint: q('[data-role="cmdHint"]'),
    skills: q('[data-role="skills"]'),
    potions: q('[data-role="potions"]'),
    logList: q('[data-role="logList"]'),
    logCount: q('[data-role="logCount"]'),
    interact: q('[data-role="interact"]'),
    interactTitle: q('[data-role="interactTitle"]'),
    interactDesc: q('[data-role="interactDesc"]'),
    interactFill: q('[data-role="interactFill"]'),
    interactCountdown: q('[data-role="interactCountdown"]'),
    interactTargets: q('[data-role="interactTargets"]'),
    tip: q('[data-role="tip"]')
  };
  const rowEls = new Map();
  for (const r of ROWS) rowEls.set(r.key, q(`[data-row="${r.key}"]`));

  // ---------- 20 个单位卡（常驻 DOM，动画不重建） ----------
  function buildCards() {
    for (const row of ROWS) {
      const frag = document.createDocumentFragment();
      for (let i = 0; i < 5; i++) {
        const id = `${row.side}${row.kind === 'PET' ? i + 5 : i}`;
        const card = document.createElement('div');
        card.className = `bv-unit bv-${row.side.toLowerCase()} bv-${row.kind.toLowerCase()}`;
        card.dataset.unit = id;
        card.innerHTML = `
          <div class="bv-unit-top">
            <span class="bv-elem" data-role="elem"></span>
            <span class="bv-name" data-role="name"></span>
            <span class="bv-sect" data-role="sect"></span>
            <span class="bv-marks" data-role="marks"></span>
          </div>
          <div class="bv-bars">
            <div class="bv-bar bv-bar-hp"><i data-role="hpFill"></i><span data-role="hpText"></span></div>
            <div class="bv-bar bv-bar-mp"><i data-role="mpFill"></i><span data-role="mpText"></span></div>
            <div class="bv-bar bv-bar-rp"><i data-role="rpFill"></i><span data-role="rpText"></span></div>
          </div>
          <div class="bv-unit-foot">
            <div class="bv-statuses" data-role="statuses"></div>
            <div class="bv-downed" data-role="downed" hidden>
              <span class="bv-downed-label" data-role="downedText"></span>
              <div class="bv-downed-track"><i data-role="downedFill"></i><b class="bv-death-line"></b><em>−50% 阵亡线</em></div>
            </div>
          </div>
          <div class="bv-veil" data-role="veil" hidden></div>
        `;
        frag.appendChild(card);
        cardEls.set(id, card);
        const ref = {};
        card.querySelectorAll('[data-role]').forEach(n => { ref[n.dataset.role] = n; });
        cardRefs.set(id, ref);
      }
      rowEls.get(row.key).appendChild(frag);
    }
  }
  buildCards();

  function statusDesc(s) {
    const def = index.statuses.get(s.statusId);
    const name = def?.name || s.name || s.statusId;
    const base = def?.desc || def?.effect || '';
    const stacks = num(s.stacks, 1) > 1 ? ` · ${num(s.stacks, 1)} 层` : '';
    const turns = s.turns != null ? ` · 剩余 ${num(s.turns, 0)} 回合` : '';
    return `${name}${stacks}${turns}：${base}`;
  }

  function markerHtml(u) {
    const out = [];
    if (u.shield && num(u.shield.amount, 0) > 0) {
      out.push(`<span class="bv-mk bv-mk-shield" data-tip="护盾 ${Math.round(num(u.shield.amount))}：等额吸收最终伤害，吸收部分不掉血、不产受击 RP；打破或 3 回合消失">盾${Math.round(num(u.shield.amount))}</span>`);
    }
    if (u.guardSlot && num(u.guardSlot.value, 0) > 0) {
      out.push(`<span class="bv-mk bv-mk-guard" data-tip="守势 ${pctText(u.guardSlot.value)}（唯一槽取最高不叠乘，剩余 ${num(u.guardSlot.turns, 0)} 回合）：减伤 ${pctText(u.guardSlot.value)}">势${Math.round(num(u.guardSlot.value) * 100)}%</span>`);
    }
    if (u.tauntSource) {
      out.push(`<span class="bv-mk bv-mk-taunt" data-tip="嘲讽：敌方单体必须强制锁定该单位（防御可解嘲，群攻与 DOT 不受影响）">嘲</span>`);
    }
    if (u.defendFlag) {
      out.push(`<span class="bv-mk bv-mk-defend" data-tip="防御：双防 +50%、守势 30%、受击额外 +10 RP、免疫嘲讽锁定">防</span>`);
    }
    if (num(u.chargingStacks, 0) > 0) {
      out.push(`<span class="bv-mk bv-mk-charge" data-tip="蓄灵质押 ${num(u.chargingStacks)} 层（上限 3）：灵爆每层 +25% 伤害，不占灵力槽">蓄${num(u.chargingStacks)}</span>`);
    }
    if (u.elementShift) {
      out.push(`<span class="bv-mk bv-mk-shift" data-tip="五行易行：战斗五行临时变更，攻防两端按新五行判克制，不改变异常类型与羁绊">易</span>`);
    }
    if (num(u.activeAura, 0) > 0) {
      out.push(`<span class="bv-mk bv-mk-aura" data-tip="战意增益：全体物攻与法攻各 +10%、开局 RP +15">战意</span>`);
    }
    return out.join('');
  }

  function renderCard(id) {
    const u = units.get(id);
    const card = cardEls.get(id);
    const ref = cardRefs.get(id);
    if (!u || !card || !ref) return;
    const sect = index.sects.get(u.sectId);
    const down = u.status === 'DOWNED' || (u.kind === 'HERO' && u.hp < 0);
    const dead = u.status === 'DEAD';
    const severed = u.status === 'SEVERED';
    const dormant = u.status === 'DORMANT';

    card.classList.toggle('is-active', activeActorId === id);
    card.classList.toggle('is-target', selectedTargetId === id);
    card.classList.toggle('is-downed', down);
    card.classList.toggle('is-dead', dead);
    card.classList.toggle('is-severed', severed);
    card.classList.toggle('is-dormant', dormant);
    card.classList.toggle('is-pet', u.kind === 'PET');
    card.dataset.element = ELEM_CLASS[u.element] || 'none';

    ref.elem.textContent = ELEMENT_CN[u.element] || '无';
    ref.elem.dataset.tip = `五行：${ELEMENT_CN[u.element] || '无'}（相克链 金→木→土→水→火→金；克制 ×1.25、被克 ×0.8、无关 ×1.0）`;
    ref.name.textContent = u.name;
    ref.sect.textContent = sect?.name || (u.kind === 'PET' ? `灵宠·${GROUP_CN[u.groupIndex - 5] || ''}` : '散修');
    ref.marks.innerHTML = markerHtml(u);

    const hpRatio = clamp(u.hp / u.maxHp, 0, 1);
    ref.hpFill.style.width = `${hpRatio * 100}%`;
    ref.hpText.textContent = `${Math.round(u.hp)}/${Math.round(u.maxHp)}`;
    const isPet = u.kind === 'PET';
    const mpCur = isPet ? u.spirit : u.mp;
    const mpMax = isPet ? u.maxSpirit : u.maxMp;
    ref.mpFill.style.width = `${clamp(mpCur / Math.max(1, mpMax), 0, 1) * 100}%`;
    ref.mpText.textContent = isPet ? `灵力 ${mpCur}/${mpMax}` : `法力 ${Math.round(mpCur)}/${Math.round(mpMax)}`;
    ref.rpFill.style.width = `${clamp(u.rp / Math.max(1, u.maxRp), 0, 1) * 100}%`;
    ref.rpText.textContent = `RP ${Math.round(u.rp)}/${Math.round(u.maxRp)}`;

    const statuses = arr(u.statuses).filter(s => s && s.statusId && (num(s.turns, 1) > 0 || s.turns == null));
    ref.statuses.innerHTML = statuses.map(s => {
      const glyph = STATUS_GLYPH[s.statusId] || (index.statuses.get(s.statusId)?.name || '状').slice(0, 1);
      const stacks = num(s.stacks, 1) > 1 ? `<i>${num(s.stacks)}</i>` : '';
      return `<span class="bv-st bv-st-${esc(s.statusId)}" data-tip="${esc(statusDesc(s))}"><b>${esc(glyph)}</b>${stacks}</span>`;
    }).join('');

    // 4.7 倒地负血读秒条、−50% 阵亡线与下一回合自动增量
    if (down) {
      const negPct = Math.max(0, -u.hp / u.maxHp);
      const ratio = clamp(negPct / deathLine, 0, 1);
      const nextPct = num(downedSeq[Math.min(num(u.downedGain, 0), downedSeq.length - 1)], 0.3);
      ref.downed.hidden = false;
      ref.downedFill.style.width = `${ratio * 100}%`;
      ref.downedText.textContent = `倒地 −${(negPct * 100).toFixed(1)}% ｜ 下回合自动 −${(nextPct * 100).toFixed(0)}%`;
    } else {
      ref.downed.hidden = true;
    }

    if (dead || severed || dormant) {
      ref.veil.hidden = false;
      ref.veil.className = `bv-veil bv-veil-${dead ? 'dead' : severed ? 'severed' : 'dormant'}`;
      ref.veil.textContent = dead
        ? `阵亡 · 负血跨越 −${Math.round(deathLine * 100)}% · 不可扶起`
        : severed
          ? '灵契断绝 · 待主人燃血续契'
          : `灵契沉睡 · ${Math.max(0, Math.round(num(u.dormantTurns, 2)))} 回合后返回`;
    } else {
      ref.veil.hidden = true;
    }
  }
  function renderBoard() {
    if (el.tip) el.tip.hidden = true;
    for (const id of cardEls.keys()) renderCard(id);
    el.roundLabel.textContent = `第 ${currentRound} 回合`;
    el.dividerText.textContent = `云墟擂台 · 第 ${currentRound} 回合`;
    el.versionLabel.textContent = `v${stateVersion}`;
  }

  // ---------- 技能指令与伤害预估（8 章 / estimateDamage） ----------
  function damageEstimateFor(actor, skill, target) {
    if (!actor || !skill) return null;
    const mult = num(skill.multiplier ?? skill.mult, 0);
    if (mult <= 0) return null;
    const ctx = {
      state: { flags: {}, units: [...units.values()] },
      config,
      actor,
      target: target || [...units.values()].find(u => u.side !== actor.side && u.status === 'STANDING') || {},
      meta: { skill, skillId: skill.id }
    };
    try {
      return estimateDamage(ctx);
    } catch (_) {
      return null;
    }
  }
  function renderCommandDeck() {
    if (el.tip) el.tip.hidden = true;
    const head = currentQueue[0] || null;
    if (head && units.has(head)) activeActorId = head;
    const actorId = activeActorId && units.has(activeActorId) ? activeActorId : head || 'A0';
    const actor = units.get(actorId);
    const isMine = Boolean(actor && actor.side === 'A' && head === actorId && !finishedPayload);
    el.actorName.textContent = actor ? `${actor.side === 'A' ? '我方' : '敌方'}·${actor.name}` : '待命';
    el.cmdHint.textContent = !actor ? '等待行动序列'
      : !isMine ? `${actor.name} 行动中，等待轮到我方单位`
      : armedSkillId ? '已选技能：点击目标卡提交决策'
      : `请出令 · 气血 ${Math.round(num(actor.hp))}/${Math.round(num(actor.maxHp))} · ${actor.kind === 'PET' ? `灵力 ${num(actor.spirit)}/${num(actor.maxSpirit)}` : `法力 ${num(actor.mp)}/${num(actor.maxMp)}`} · RP ${Math.round(num(actor.rp))}`;
    el.skills.querySelectorAll('button').forEach(b => { if (isMine) b.disabled = false; });
    const footBtns = root.querySelectorAll('.bv-cmd-foot button[data-act="basic"], .bv-cmd-foot button[data-act="defend"], .bv-cmd-foot button[data-act="delay"]');
    footBtns.forEach(b => { b.disabled = !isMine || mode === 'replay'; });
    if (el.potions) {
      const potions = arr(config.potions);
      el.potions.innerHTML = isMine
        ? potions.map(p => `<button type="button" class="bv-btn bv-mini" data-act="potion" data-potion="${esc(p.id)}" data-actor="${esc(actorId)}" data-tip="${esc(p.desc || p.name || p.id)}">${esc(p.name || p.id)}</button>`).join('')
        : '';
    }
    if (!actor) { el.skills.innerHTML = ''; return; }
    const skillIds = arr(actor.skillIds).length ? arr(actor.skillIds) : (actor.kind === 'PET' ? ['pet_common_01'] : ['basic_hero']);
    const isPet = actor.kind === 'PET';
    const enemySide = actor.side === 'A' ? 'B' : 'A';
    const target = [...units.values()].find(u => u.side === enemySide && u.status === 'STANDING');
    const html = skillIds.slice(0, 5).map(sid => {
      const sk = index.skills.get(sid) || { id: sid, name: String(sid), type: '技能', cost: 0, costType: isPet ? 'spirit' : 'mp' };
      const costText = num(sk.cost, 0) > 0
        ? `${num(sk.cost)}${sk.costType === 'rp' ? ' RP' : sk.costType === 'spirit' ? ' 灵力' : ' MP'}`
        : '0 消耗';
      const est = damageEstimateFor(actor, sk, target);
      const estText = est
        ? `预估 低 ${est.low} / 高 ${est.high} / 暴击 ${est.crit} / 均值 ${est.mean}${target ? `（对${target.name}）` : ''}`
        : (num(sk.multiplier, 0) > 0 ? '预估：暂无合法目标' : (sk.desc || sk.effectText || '非伤害技能 · 无伤害预估').slice(0, 48));
      const costType = sk.costType === 'rp' ? 'rp' : sk.costType === 'spirit' ? 'spirit' : 'mp';
      const enough = num(sk.cost, 0) === 0 || (
        costType === 'rp' ? actor.rp >= num(sk.cost) : costType === 'spirit' ? actor.spirit >= num(sk.cost) : actor.mp >= num(sk.cost)
      );
      return `<button type="button" class="bv-skill ${armedSkillId === sid ? 'is-armed' : ''} ${enough && isMine ? '' : 'is-poor'}"
        data-act="skill" data-skill="${esc(sid)}" data-actor="${esc(actorId)}" ${isMine && mode !== 'replay' && enough ? '' : 'disabled'}
        title="${esc(sk.desc || sk.effectText || sk.name)}">
        <span class="bv-skill-top"><b>${esc(sk.name)}</b><em>${esc(sk.type || '技能')} · ${esc(sk.target || '敌单')}</em><i>${esc(costText)}</i></span>
        <span class="bv-skill-est">${esc(estText)}</span>
      </button>`;
    }).join('');
    el.skills.innerHTML = html || '<div class="bv-empty">暂无可用技能</div>';
    const btn = root.querySelector('[data-act="defend"]');
    if (btn) btn.disabled = mode === 'replay';
  }

  // ---------- 日志与逐项算式 ----------
  function rollLabel(roll) {
    const tag = String(roll?.tag || roll?.phase || '').toUpperCase();
    if (/HIT/.test(tag)) return '命中掷骰';
    if (/DODGE/.test(tag)) return '闪避掷骰';
    if (/VARIANCE|FLOAT/.test(tag)) return '浮动掷骰';
    if (/CRIT/.test(tag)) return '暴击掷骰';
    if (/ATTACH|STATUS/.test(tag)) return '附着掷骰';
    if (/TRANSFORM|FREEZE/.test(tag)) return '冰封转化掷骰';
    if (/REFLECT/.test(tag)) return '反噬掷骰';
    if (/REACTION/.test(tag)) return '元素反应掷骰';
    if (/AI/.test(tag)) return 'AI 决策掷骰';
    return `${roll?.phase || '判定'}掷骰`;
  }
  function rollRowsHtml(rollLogs) {
    const list = arr(rollLogs);
    if (!list.length) return '';
    return `<div class="bv-rolls"><div class="bv-sub-title">掷骰公示（骰点 / 阈值 / 结果）</div>${list.map(r => {
      const rec = obj(r);
      return `<div class="bv-roll">${esc(rec.rollId || '')} ${esc(rec.stream || '')} · ${esc(rollLabel(rec))} ${dice(rec.roll)} ${esc(rec.operator || '<=')} 阈值 ${dice(rec.threshold)} → ${rec.hit ? '成功' : '失败'}（${esc(rec.outcome || (rec.hit ? 'HIT' : 'MISS'))}）${rec.skillKey ? ` · ${esc(rec.skillKey)}` : ''}</div>`;
    }).join('')}</div>`;
  }
  function unitName(id, fallback = '未知') {
    return units.get(id)?.name || (typeof id === 'string' ? id : fallback);
  }
  function namesHtml(ids) {
    return arr(ids).map(id => esc(unitName(id))).join('、') || '—';
  }
  function damageBreakdownHtml(ev, actor, target) {
    const p = obj(ev.payload);
    const amount = num(p.amount, num(p.hpLoss, Math.abs(num(p.hpDelta, 0))));
    const tags = [];
    let computed = null;
    const skill = (lastSkill && (ev.actionSeq === lastSkill.actionSeq || lastSkill.actorId === ev.actorId))
      ? index.skills.get(lastSkill.skillId) : null;
    try {
      computed = calcDamage({
        state: { flags: {}, units: [...units.values()] },
        config,
        actor: actor || {},
        target: target || {},
        meta: skill ? { skill } : {}
      }, true);
    } catch (_) { computed = null; }

    if (p.trueDamage) tags.push('真实伤害');
    if (p.isCrit || (p.crit && p.crit !== 1)) tags.push('暴击');
    if (num(p.elementMult, 1) > 1) tags.push('五行克制');
    if (num(p.elementMult, 1) < 1) tags.push('五行被克');
    if (p.dodged) tags.push('闪避');
    if (p.hit === false) tags.push('未命中');
    if (num(p.absorbed, 0) > 0) tags.push('护盾吸收');
    if (String(p.eventType || '').toUpperCase().includes('REFLECT') || p.isReflect) tags.push('反噬');
    if (String(p.eventType || '').toUpperCase().includes('DOT') || p.isDot) tags.push('DOT');
    if (String(p.eventType || '').toUpperCase().includes('REACTION') || p.isReaction) tags.push('元素反应');

    const critRoll = arr(ev.rollLogs).find(r => String(r?.tag || '').toUpperCase() === 'CRIT');
    const varRoll = arr(ev.rollLogs).find(r => String(r?.tag || '').toUpperCase() === 'VARIANCE');
    const hitRoll = arr(ev.rollLogs).find(r => String(r?.tag || '').toUpperCase() === 'HIT');
    const dodgeRoll = arr(ev.rollLogs).find(r => String(r?.tag || '').toUpperCase() === 'DODGE');
    const rows = [];
    if (computed && Array.isArray(computed.breakdown)) {
      for (const step of computed.breakdown) {
        rows.push(`<div class="bv-calc"><span>${esc(step.step)} ${esc(step.name)}</span><b>${fmt(step.value, 4)}</b><em>${esc(step.formula)}</em></div>`);
      }
    } else {
      rows.push(`<div class="bv-calc"><span>最终伤害</span><b>${fmt(amount, 0)}</b><em>事件公示 ${fmt(amount, 0)}；各中间值未在事件中单独下发</em></div>`);
    }
    // 明确列出 8 章要求的 7 项关键值 + 实际掷骰结果
    const key = [
      ['攻击力', computed ? fmt(computed.effAtk, 2) : (actor ? fmt(actor.atkPhys, 1) : '-')],
      ['倍率', skill ? `${fmt(skill.multiplier, 2)} × ${num(skill.hits, 1)} 段` : (p.multiplier != null ? fmt(p.multiplier, 2) : '见事件')],
      ['有效防御', computed ? fmt(computed.effDef, 2) : (target ? fmt(target.defPhys, 1) : '-')],
      ['五行系数', computed ? fmt(computed.elementMult, 2) : (p.elementMult != null ? fmt(p.elementMult, 2) : '1')],
      ['防御减伤', computed ? fmt(computed.defReduction, 4) : (p.defReduction != null ? fmt(p.defReduction, 4) : '-')],
      ['守势减伤', computed ? fmt(computed.guardMult, 2) : (p.guardMult != null ? fmt(p.guardMult, 2) : '-')],
      ['浮动', varRoll ? `${fmt(varRoll.roll, 3)} → ${fmt(num(computed?.variance ?? 1), 4)}` : '0.95~1.05（dryRun 基准）'],
      ['暴击', `${pctText(computed ? computed.critRate : num(combatCfg.critRate, 0.05))} / ×${fmt(computed ? computed.critMult : num(combatCfg.critMult, 1.5), 2)}${critRoll ? ` · 掷骰 ${dice(critRoll.roll)}` : ''}`]
    ];
    const keyHtml = `<div class="bv-keygrid">${key.map(([k, v]) => `<span><i>${esc(k)}</i><b>${esc(v)}</b></span>`).join('')}</div>`;
    const extra = [
      `最终伤害 ${fmt(amount, 0)} = max(${num(combatCfg.minDamage, 1)}, round(结果))`,
      num(p.absorbed, 0) > 0 ? `护盾吸收 ${fmt(p.absorbed, 0)}，实际掉血 ${fmt(p.hpLoss, Math.abs(num(p.hpDelta, 0)))}（吸收部分不掉血、不产受击 RP）` : '',
      num(p.rpGain, 0) > 0 ? `受击 RP +${fmt(p.rpGain, 0)}（本次实际扣除生命 / 最大生命 ×100，单次上限 +75）` : '',
      hitRoll ? `命中掷骰 ${dice(hitRoll.roll)} ≤ 阈值 ${dice(hitRoll.threshold)} → ${hitRoll.hit ? '命中' : '未命中'}` : '',
      dodgeRoll ? `闪避掷骰 ${dice(dodgeRoll.roll)} < ${dice(dodgeRoll.threshold)} → ${dodgeRoll.hit ? '闪避' : '未闪避'}` : ''
    ].filter(Boolean).map(t => `<div class="bv-extra">${esc(t)}</div>`).join('');
    return `<div class="bv-sub-title">4.3 逐项算式 · 攻击力 / 倍率 / 五行系数 / 防御 / 守势 / 浮动 / 暴击</div>${keyHtml}${rows.join('')}${extra}`;
  }

  function describeEvent(ev) {
    const p = obj(ev.payload);
    const actor = (ev.actorId && units.get(ev.actorId)) || (lastSkill?.actorId && units.get(lastSkill.actorId)) || null;
    const target = units.get(p.targetId || p.unitId || ev.targetIds[0]);
    const aName = actor?.name || (ev.actorId || '系统');
    const tName = target?.name || (p.targetId || p.unitId || ev.targetIds[0] || '—');
    const skillId = p.skillId || lastSkill?.skillId || null;
    const skill = (skillId && index.skills.get(skillId)) || (lastSkill && index.skills.get(lastSkill.skillId));
    const skillName = p.skillName || skill?.name || (lastSkill?.name ?? null);
    const prefix = `[回合${ev.round}]`;
    let summary = '';
    let details = '';
    const tags = [];

    switch (ev.type) {
      case 'BATTLE_START':
        summary = `${prefix} 云墟擂台开战：${num(p.unitCount, 20)} 单位列阵，模式 ${p.mode || '擂台'}，种子 ${p.seed || '—'}`;
        details = `<div class="bv-extra">先后手：${p.sideA || 'A'} / ${p.sideB || 'B'}；masterSeed ${p.masterSeed ? '服务端只读' : '本地生成'}；实时日志与回放共用 events[]。</div>`;
        break;
      case 'ROUND_START':
        summary = `${prefix} 回合开始，结算回合级法宝并生成速度行动序列`;
        break;
      case 'QUEUE':
        summary = `${prefix} 行动序列：${namesHtml(p.queue || p.order || ev.targetIds)}`;
        break;
      case 'ACTION_START':
        summary = `${prefix} ${aName} 开始行动${p.delay ? '（延迟行动·速度升序）' : ''}`;
        break;
      case 'SKILL': {
        const costText = num(p.cost, 0) > 0 ? `（消耗 ${num(p.cost)} ${p.costType === 'rp' ? 'RP' : p.costType === 'spirit' ? '灵力' : 'MP'}）` : '';
        summary = `${prefix} ${aName} 施展「${p.skillName || skillName || skillId || '技能'}」→ ${namesHtml(p.targetIds || ev.targetIds)}${costText}`;
        details = `<div class="bv-extra">${esc(skill?.desc || skill?.effectText || '技能效果以配置为准')}</div>`;
        break;
      }
      case 'POTION': {
        const potion = index.potions.get(p.potionId);
        summary = `${prefix} ${aName} 使用药瓶「${p.potionName || potion?.name || p.potionId || '药瓶'}」→ ${namesHtml(p.targetIds || ev.targetIds)}`;
        details = `<div class="bv-extra">${esc(potion?.desc || potion?.effect || '每瓶每局 1 次，消耗 1 次行动')}</div>`;
        break;
      }
      case 'DAMAGE': {
        const amount = num(p.amount, num(p.hpLoss, Math.abs(num(p.hpDelta, 0))));
        summary = `${prefix} ${aName} → ${tName}：${skillName || p.op || '伤害'}，造成 ${Math.round(amount)} 伤害`;
        const isCrit = Boolean(p.isCrit) || Boolean(arr(ev.rollLogs).find(r => String(r?.tag || '').toUpperCase() === 'CRIT' && r?.hit));
        if (p.trueDamage) tags.push('真实伤害');
        if (isCrit) tags.push('暴击');
        if (num(p.elementMult, 1) > 1) tags.push('五行克制');
        else if (num(p.elementMult, 1) < 1) tags.push('五行被克');
        if (p.dodged) tags.push('闪避');
        if (p.hit === false) tags.push('未命中');
        if (num(p.absorbed, 0) > 0) tags.push('护盾吸收');
        if (String(p.eventType || '').toUpperCase().includes('REFLECT') || p.isReflect) tags.push('反噬');
        if (String(p.eventType || '').toUpperCase().includes('DOT') || p.isDot) tags.push('DOT');
        if (String(p.eventType || '').toUpperCase().includes('REACTION') || p.isReaction) tags.push('元素反应');
        details = damageBreakdownHtml(ev, actor, target);
        break;
      }
      case 'HEAL': {
        const amount = num(p.amount, num(p.hpDelta, 0));
        summary = `${prefix} ${aName} 为 ${tName} 回复 ${Math.round(amount)} 气血${p.revivePct != null ? '（扶起/复苏）' : ''}`;
        if (p.revivePct != null) tags.push('复苏固定值');
        const coeff = num(target?.healCoeff, 1);
        details = p.revivePct != null
          ? `<div class="bv-extra">复苏 / 扶起固定 ${pctText(p.revivePct)} 最大气血 = ${Math.round(amount)}，不受治疗系数影响（4.7）。</div>`
          : `<div class="bv-extra">标称治疗量 × 治疗系数（1.0 + 灵 × 0.02 = ${fmt(coeff, 3)}）→ 实际回复 ${Math.round(amount)}；普通回春不扶起倒地。</div>`;
        break;
      }
      case 'SHIELD':
        summary = p.broken
          ? `${prefix} ${tName} 的护盾被打破（吸收 ${Math.round(num(p.absorbed, 0))}）`
          : `${prefix} ${tName} 获得护盾 ${Math.round(num(p.amount ?? p.absorbed, 0))}${p.remaining != null ? `，剩余 ${Math.round(num(p.remaining))}` : ''}`;
        details = `<div class="bv-extra">护盾等额吸收最终伤害，吸收部分不掉血、不产受击 RP；倒地自动负血递增与自损护盾不拦（4.3 护盾交互矩阵）。</div>`;
        break;
      case 'STATUS_ADD': {
        const st = index.statuses.get(p.statusId);
        const stName = p.statusName || st?.name || p.statusId || '状态';
        summary = `${prefix} ${aName} 对 ${tName} 附着「${stName}」${num(p.stacks, 1) > 1 ? ` ${num(p.stacks)} 层` : ''}${p.turns != null ? `（${num(p.turns)} 回合）` : ''}`;
        tags.push('状态附着');
        details = `<div class="bv-extra">附着概率 = 技能触发率 + 施法者状态命中% − 目标状态抵抗%，钳制 [5%,95%]；${esc(st?.desc || '')}</div>`;
        break;
      }
      case 'STATUS_TICK': {
        const st = index.statuses.get(p.statusId);
        summary = `${prefix} ${tName} 状态结算：${p.statusName || st?.name || p.statusId || '状态'}${p.removed ? ' 移除' : ''}${p.desc ? `，${p.desc}` : ''}`;
        if (p.removed) tags.push('状态移除');
        break;
      }
      case 'REACTION': {
        const reaction = (p.reactionId && index.reactions.get(p.reactionId))
          || (p.reactionName && index.reactions.get(p.reactionName))
          || [...index.reactions.values()].find(r => r.id === p.reactionId || r.name === p.reactionName);
        summary = `${prefix} ${tName} 触发元素反应「${p.reactionName || reaction?.name || p.reactionId || '元素反应'}」${p.cost ? `（额外消耗 ${p.cost} ${p.costType === 'spirit' ? '灵力' : 'MP'}）` : ''}`;
        tags.push('元素反应');
        details = `<div class="bv-extra">${esc(reaction?.desc || reaction?.effect || '需两状态达层数门槛；每目标每回合最多 1 次反应，多反应按 金→水→木→火→土（R4）')}</div>`;
        break;
      }
      case 'RP_GAIN': {
        const src = p.source || '行动';
        const label = /受击/.test(src) ? '受击 +' : /战意/.test(src) ? '战意 +' : /反噬/.test(src) ? '反噬 +' : /代打/.test(src) ? '代打不计' : '行动 +';
        summary = `${prefix} ${tName} 怒气 ${label}${num(p.amount, 0) > 0 ? ` ${Math.round(num(p.amount))}` : ''} → ${Math.round(num(p.rp ?? p.amount))}/200`;
        tags.push(src);
        const raw = p.rawPct != null ? `${pctText(p.rawPct, 2)} × 100 = ${fmt(num(p.rawPct) * 100, 1)}` : '本次实际扣除生命值 / 最大生命值 × 100';
        details = `<div class="bv-extra">来源标签「${esc(src)}」；原始损失百分比 ${esc(raw)}，单次上限 +75；行动软上限 100、受击/行动外硬上限 200；护盾吸收部分不掉血、不产 RP（4.6）。</div>`;
        break;
      }
      case 'MP_GAIN':
        summary = `${prefix} ${tName} ${isPetLike(target?.id || p.targetId || p.unitId || ev.targetIds[0]) ? '灵力' : '法力'} +${Math.round(num(p.amount, 0))}${p.mp != null ? ` → ${Math.round(num(p.mp))}` : ''}`;
        break;
      case 'REFLECT':
        summary = `${prefix} ${aName} 对 ${tName} 触发反噬（倍率 ${fmt(p.ratio, 2)}，深度 ≤2）`;
        tags.push('反噬');
        details = `<div class="bv-extra">反噬链深度 ≤2，第 2 层概率与倍率减半，仅五行异常可连锁，控制类不可由反噬附着（4.3）。</div>`;
        break;
      case 'DOWNED':
        summary = `${prefix} ${tName} 倒地，当前气血 ${Math.round(num(p.hp, 0))}（负血 −${pctText(Math.max(0, -num(p.hp, 0)) / Math.max(1, target?.maxHp || 1), 1)}），下回合自动负血递增`;
        tags.push('倒地');
        details = `<div class="bv-extra">负血序列 10% / 15% / 20% / 25% / 30%，累计跨越 −50% 即刻阵亡；倒地受伤害梯度减伤 −70% / −50% / −30%（4.7）。</div>`;
        break;
      case 'DEAD':
        summary = `${prefix} ${tName} 累计负血跨越 −50% 阵亡，不可被治疗或复苏扶起`;
        tags.push('阵亡');
        break;
      case 'REVIVE':
        summary = `${prefix} ${tName} 被「${p.source || '复苏'}」扶起，恢复至 ${Math.round(num(p.hp, 0))} 气血${p.blocksWipe ? '（阻止全灭判负）' : ''}`;
        tags.push('扶起');
        break;
      case 'SEVERED':
        summary = `${prefix} ${tName} 灵契断绝，本局退场（不走负血梯度，待主人燃血续契）`;
        tags.push('灵契断绝');
        break;
      case 'DORMANT':
        summary = `${prefix} ${tName} 进入灵契沉睡，${num(p.returnTurns ?? p.turns, 2)} 回合后返回`;
        tags.push('灵契沉睡');
        break;
      case 'INTERACT_REQUEST': {
        const art = index.artifacts.get(p.artifactId);
        summary = `${prefix} 交互法宝「${p.prompt || art?.name || p.artifactId || '法宝'}」请求选择：合格目标 ${namesHtml(p.legalTargets)}，倒计时 ${num(p.timeoutSec, interactSec)} 秒（超时视为放弃、不判负）`;
        tags.push('交互法宝');
        details = `<div class="bv-extra">交互期间战斗时钟挂起；合格目标 ${namesHtml(p.legalTargets)}；提交 INTERACT_CHOICE 或放弃。</div>`;
        break;
      }
      case 'INTERACT_RESOLVE':
        summary = `${prefix} 交互选择结果：${p.accepted ? `冰封 ${unitName(p.targetId)}` : '放弃，不判负'}（${p.reason || 'CHOSEN'}）`;
        tags.push('交互结算');
        break;
      case 'BATTLE_END': {
        const win = p.winner === 'A' ? '我方胜' : p.winner === 'B' ? '敌方胜' : '平局';
        summary = `${prefix} 战斗结束：${win} · ${p.endReason || 'WIPE'} · 第 ${num(p.rounds, currentRound)} 回合`;
        tags.push('战斗结束');
        break;
      }
      case 'LOG':
      default: {
        const isRoll = p.roll != null || p.threshold != null || ev.type === 'ROLL_LOG';
        const text = p.desc || p.text || p.message || p.event || (isRoll ? `${rollLabel(p)}：骰点 ${dice(p.roll)} ≤ 阈值 ${dice(p.threshold)} → ${p.hit ? '成功' : '失败'}` : ev.type);
        summary = `${prefix} ${aName !== '系统' ? `${aName}：` : ''}${text}${p.code ? `〔${p.code}〕` : ''}`;
        if (p.source) tags.push(p.source);
        if (p.level === 'WARN') tags.push('提示');
        if (isRoll) tags.push('掷骰公示');
        details = p.desc && p.code ? `<div class="bv-extra">事件类型 ${esc(ev.type)} · 版本 v${ev.stateVersion ?? 0} · 动作序号 ${ev.actionSeq ?? 0}</div>` : '';
      }
    }
    return { summary, tags, details, rolls: rollRowsHtml(ev.rollLogs) };
  }
  function isPetLike(id) {
    return units.get(id)?.kind === 'PET';
  }

  let logCount = 0;
  function appendLog(ev) {
    const { summary, tags, details, rolls } = describeEvent(ev);
    const row = document.createElement('div');
    row.className = `bv-log-row bv-log-${esc(ev.type.toLowerCase())}`;
    row.dataset.eventId = String(ev.eventId);
    row.dataset.index = String(logCount);
    const tagHtml = tags.length ? `<span class="bv-tags">${tags.map(t => `<i>${esc(t)}</i>`).join('')}</span>` : '';
    row.innerHTML = `<div class="bv-log-summary"><span class="bv-round">[回合${ev.round}]</span><span class="bv-log-text">${esc(summary.replace(/^\[回合\d+\]\s*/, ''))}</span>${tagHtml}</div>
      <details class="bv-log-details" ${alwaysExpand ? 'open' : ''}><summary>逐项算式 / 掷骰公示</summary><div class="bv-log-body">${details}${rolls || '<div class="bv-extra">本事件无掷骰</div>'}</div></details>`;
    el.logList.appendChild(row);
    logCount += 1;
    el.logCount.textContent = String(logCount);
    while (el.logList.children.length > LOG_DOM_CAP) el.logList.removeChild(el.logList.firstElementChild);
    return row;
  }
  function renderLogRange(events, highlightLast = true) {
    el.logList.innerHTML = '';
    logCount = 0;
    const slice = events.length > LOG_DOM_CAP ? events.slice(-LOG_DOM_CAP) : events;
    const frag = document.createDocumentFragment();
    for (const ev of slice) {
      const { summary, tags, details, rolls } = describeEvent(ev);
      const row = document.createElement('div');
      row.className = `bv-log-row bv-log-${esc(ev.type.toLowerCase())}`;
      row.dataset.eventId = String(ev.eventId);
      const tagHtml = tags.length ? `<span class="bv-tags">${tags.map(t => `<i>${esc(t)}</i>`).join('')}</span>` : '';
      row.innerHTML = `<div class="bv-log-summary"><span class="bv-round">[回合${ev.round}]</span><span class="bv-log-text">${esc(summary.replace(/^\[回合\d+\]\s*/, ''))}</span>${tagHtml}</div>
        <details class="bv-log-details" ${alwaysExpand ? 'open' : ''}><summary>逐项算式 / 掷骰公示</summary><div class="bv-log-body">${details}${rolls || '<div class="bv-extra">本事件无掷骰</div>'}</div></details>`;
      frag.appendChild(row);
      logCount += 1;
    }
    el.logList.appendChild(frag);
    el.logCount.textContent = String(events.length);
    if (highlightLast && el.logList.lastElementChild) {
      const dt = el.logList.lastElementChild.querySelector('details');
      if (dt) dt.open = true;
      el.logList.scrollTop = el.logList.scrollHeight;
    }
  }
  function scrollLatest() {
    el.logList.scrollTop = el.logList.scrollHeight;
  }

  // ---------- 视觉特效四件套：动作动画 / 命中特效 / 飘字 / 日志 ----------
  function spawnFx(node, lifeMs) {
    if (fxNodes.size >= FX_NODE_CAP) {
      const oldest = fxNodes.values().next().value;
      if (oldest) { oldest.remove(); fxNodes.delete(oldest); }
    }
    fxNodes.add(node);
    el.fxLayer.appendChild(node);
    later(() => { node.remove(); fxNodes.delete(node); }, lifeMs / speed);
  }
  function clearFx() {
    for (const n of fxNodes) n.remove();
    fxNodes.clear();
    for (const card of cardEls.values()) {
      card.classList.remove('bv-fx-dash', 'bv-fx-cast', 'bv-fx-awe', 'bv-fx-spell', 'bv-fx-hit', 'bv-fx-shield');
    }
  }
  function rectInArena(id) {
    const card = cardEls.get(id);
    if (!card) return null;
    const a = el.arena.getBoundingClientRect();
    const r = card.getBoundingClientRect();
    return { x: r.left - a.left + r.width / 2, y: r.top - a.top + r.height / 2, w: r.width, h: r.height };
  }
  function floatText(id, text, cls) {
    const pos = rectInArena(id);
    if (!pos) return;
    const node = document.createElement('div');
    node.className = `bv-float ${cls || ''}`;
    node.textContent = text;
    node.style.left = `${pos.x}px`;
    node.style.top = `${pos.y - pos.h * 0.32}px`;
    spawnFx(node, 1200);
  }
  function burstAt(id, element, isHit) {
    const pos = rectInArena(id);
    if (!pos) return;
    const ring = document.createElement('div');
    ring.className = `bv-burst bv-el-${ELEM_CLASS[element] || 'none'}${isHit ? ' is-hit' : ''}`;
    ring.style.left = `${pos.x}px`;
    ring.style.top = `${pos.y}px`;
    ring.innerHTML = Array.from({ length: 8 }, (_, i) => {
      const ang = (i / 8) * Math.PI * 2;
      const dx = Math.round(Math.cos(ang) * (28 + (i % 3) * 10));
      const dy = Math.round(Math.sin(ang) * (18 + (i % 2) * 8));
      return `<i style="--dx:${dx}px;--dy:${dy}px"></i>`;
    }).join('');
    spawnFx(ring, 1100);
  }
  function projectile(fromId, toId, element, kind) {
    const a = rectInArena(fromId);
    const b = rectInArena(toId);
    if (!a || !b) return;
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.max(12, Math.hypot(dx, dy));
    const angle = Math.atan2(dy, dx) * 180 / Math.PI;
    const ray = document.createElement('div');
    ray.className = `bv-ray bv-ray-${kind} bv-el-${ELEM_CLASS[element] || 'none'}`;
    ray.style.left = `${a.x}px`;
    ray.style.top = `${a.y}px`;
    ray.style.width = `${len}px`;
    ray.style.setProperty('--ang', `${angle}deg`);
    spawnFx(ray, 850);
  }

  function playBeatFx(beat) {
    clearFx();
    const action = beat.find(e => e.type === 'ACTION_START') || beat.find(e => e.type === 'SKILL');
    const skillEv = beat.find(e => e.type === 'SKILL');
    const actorId = action?.actorId || skillEv?.actorId || null;
    const tid = skillId => index.skills.get(skillId);
    const sk = (skillEv && (index.skills.get(skillEv.payload?.skillId) || tid(lastSkill?.skillId))) || null;
    const element = sk?.element || units.get(actorId)?.element || 'none';
    const isSupport = sk && (/辅助|治疗/.test(sk.type || '') || num(sk.multiplier, 0) === 0);
    const isAwe = sk && (/大招|群攻|群体/.test(sk.type || '') || /全体/.test(sk.target || ''));
    const isMagic = sk && (/法术|法攻/.test(sk.damageType || '') || ['wood', 'water'].includes(sk.element));
    const anim = isSupport ? 'bv-fx-cast' : isAwe ? 'bv-fx-awe' : isMagic ? 'bv-fx-spell' : 'bv-fx-dash';
    if (actorId && cardEls.has(actorId)) {
      const card = cardEls.get(actorId);
      card.classList.add(anim);
      later(() => card.classList.remove(anim), BEAT_MS);
    }
    const targets = [...new Set(beat.flatMap(e => arr(e.targetIds).concat(e.payload?.targetId ? [e.payload.targetId] : []))
      .filter(id => cardEls.has(id) && id !== actorId))];
    const hitTargets = beat.filter(e => e.type === 'DAMAGE' || e.type === 'HEAL' || e.type === 'SHIELD' || e.type === 'STATUS_ADD')
      .map(e => e.payload?.targetId || e.payload?.unitId || arr(e.targetIds)[0]).filter(Boolean);

    if (actorId && !isSupport) {
      const dests = targets.length ? targets : [actorId === 'A0' ? 'B0' : 'A0'];
      for (const d of dests.slice(0, 5)) projectile(actorId, d, element, isAwe ? 'awe' : isMagic ? 'spell' : 'slash');
    } else if (actorId && isSupport) {
      burstAt(actorId, element, false);
    }
    later(() => {
      for (const id of [...new Set(hitTargets.length ? hitTargets : targets)].slice(0, 8)) {
        const card = cardEls.get(id);
        if (!card) continue;
        card.classList.add('bv-fx-hit');
        later(() => card.classList.remove('bv-fx-hit'), 480);
        burstAt(id, element, true);
      }
      for (const e of beat) {
        const p = obj(e.payload);
        const tid2 = p.targetId || p.unitId || arr(e.targetIds)[0];
        if (!tid2) continue;
        if (e.type === 'DAMAGE') {
          const amount = num(p.amount, num(p.hpLoss, Math.abs(num(p.hpDelta, 0))));
          const crit = Boolean(p.isCrit) || arr(e.rollLogs).some(r => String(r?.tag || '').toUpperCase() === 'CRIT' && r?.hit);
          floatText(tid2, p.dodged ? '闪避' : p.hit === false ? '未命中' : `${crit ? '暴击 ' : ''}-${Math.round(amount)}`, crit ? 'is-crit' : 'is-dmg');
        } else if (e.type === 'HEAL') {
          floatText(tid2, `+${Math.round(num(p.amount, num(p.hpDelta, 0)))}`, 'is-heal');
        } else if (e.type === 'SHIELD') {
          floatText(tid2, p.broken ? '护盾打破' : `护盾 ${Math.round(num(p.amount ?? p.absorbed, 0))}`, 'is-shield');
        } else if (e.type === 'STATUS_ADD') {
          floatText(tid2, `附着 ${p.statusName || index.statuses.get(p.statusId)?.name || p.statusId || '状态'}`, 'is-status');
        } else if (e.type === 'REACTION') {
          floatText(tid2, `元素反应 · ${p.reactionName || '反应'}`, 'is-reaction');
        }
      }
    }, 430 / speed);
  }

  // ---------- 状态推进（唯一事实源：events[]） ----------
  function syncUnitsFrom(rawUnits) {
    if (!Array.isArray(rawUnits)) return;
    const mapped = new Map();
    for (let i = 0; i < rawUnits.length; i++) {
      const u = normalizeUnit(rawUnits[i], i);
      mapped.set(`${u.side}${u.groupIndex}`, u);
    }
    for (let i = 0; i < 10; i++) {
      const key = `A${i}`;
      if (mapped.has(key)) units.set(key, mapped.get(key));
      const keyB = `B${i}`;
      if (mapped.has(keyB)) units.set(keyB, mapped.get(keyB));
    }
  }
  function upsertStatus(u, data) {
    const s = obj(data);
    const id = s.statusId;
    if (!id) return;
    const found = arr(u.statuses).find(x => x.statusId === id);
    if (found) {
      found.stacks = num(s.stacks, found.stacks ?? 1);
      found.turns = s.turns != null ? Math.max(num(found.turns, 0), num(s.turns, 0)) : found.turns;
      Object.assign(found, s);
    } else {
      u.statuses.push({ ...s });
    }
    if (id === 'guard' || s.guardSlot) {
      u.guardSlot = { value: num(s.value, 0.25), turns: num(s.turns, 2), sourceId: s.sourceId ?? null };
    }
    if (id === 'taunt') u.tauntSource = s.sourceId || u.tauntSource || 'taunt';
    if (id === 'shield' && num(s.amount, 0) > 0 && !u.shield) u.shield = { amount: num(s.amount), turns: num(s.turns, 3) };
    if (id === 'dormant' || id === 'sleep') u.dormantTurns = num(s.turns, 2);
  }
  function removeStatus(u, statusId) {
    u.statuses = arr(u.statuses).filter(s => s.statusId !== statusId);
    if (statusId === 'guard') u.guardSlot = null;
    if (statusId === 'taunt') u.tauntSource = null;
    if (statusId === 'shield') u.shield = null;
  }

  function applyEventToState(ev) {
    const p = obj(ev.payload);
    if (num(ev.round, 0) > currentRound) currentRound = num(ev.round, 0);
    if (num(ev.actionSeq, 0) > 0) actionSeq = num(ev.actionSeq, 0);
    if (num(ev.stateVersion, 0) > stateVersion) stateVersion = num(ev.stateVersion, 0);
    if (p.snapshot) syncUnitsFrom(p.snapshot.units || p.snapshot.state?.units);
    if (p.units) syncUnitsFrom(p.units);

    const targetId = p.targetId || p.unitId || arr(ev.targetIds)[0] || null;
    const target = targetId ? units.get(targetId) : null;
    const actor = ev.actorId ? units.get(ev.actorId) : null;
    const skill = p.skillId ? index.skills.get(p.skillId) : null;

    switch (ev.type) {
      case 'BATTLE_START':
        if (p.sideA) stateVersion = Math.max(stateVersion, 0);
        break;
      case 'ACTION_START':
        activeActorId = ev.actorId || p.unitId || p.actorId || activeActorId;
        if (p.skillId) lastSkill = { actorId: activeActorId, skillId: p.skillId, name: index.skills.get(p.skillId)?.name || null, actionSeq: ev.actionSeq };
        renderCommandDeck();
        break;
      case 'SKILL':
        activeActorId = ev.actorId || activeActorId;
        lastSkill = {
          actorId: activeActorId,
          skillId: p.skillId || null,
          name: p.skillName || (p.skillId && index.skills.get(p.skillId)?.name) || null,
          actionSeq: ev.actionSeq
        };
        break;
      case 'DAMAGE':
        if (target) {
          if (p.hpAfter != null) target.hp = num(p.hpAfter, target.hp);
          else if (p.hpDelta != null) target.hp += num(p.hpDelta, 0);
          else if (p.amount != null) target.hp -= Math.max(0, num(p.amount, 0) - num(p.absorbed, 0));
          if (p.negativeHp != null) target.negativeHp = num(p.negativeHp, 0);
          else if (target.hp < 0) target.negativeHp = -target.hp;
          if (p.status && UNIT_STATES.includes(p.status)) target.status = p.status;
          if (p.broken) target.shield = null;
          else if (p.absorbed > 0 && p.remaining != null && target.shield) target.shield.amount = num(p.remaining, 0);
          if (p.rp != null) target.rp = num(p.rp, target.rp);
          else if (num(p.rpGain, 0) > 0) target.rp = clamp(target.rp + num(p.rpGain), 0, target.maxRp);
        }
        break;
      case 'HEAL':
        if (target) {
          if (p.hpAfter != null) target.hp = num(p.hpAfter, target.hp);
          else if (p.hpDelta != null) target.hp += num(p.hpDelta, 0);
          else if (p.amount != null) target.hp = Math.min(target.maxHp, target.hp + num(p.amount, 0));
          if (p.revivePct != null) { target.status = 'STANDING'; target.negativeHp = 0; target.downedGain = 0; }
        }
        break;
      case 'SHIELD':
        if (target) {
          if (p.broken) target.shield = null;
          else if (num(p.amount, 0) > 0) target.shield = { amount: num(p.amount), turns: num(p.turns, 3), sourceId: p.sourceId ?? null };
          else if (p.remaining != null && target.shield) target.shield.amount = num(p.remaining, 0);
          if (p.absorbed > 0 && p.remaining != null && target.shield) target.shield.amount = num(p.remaining, 0);
        }
        break;
      case 'STATUS_ADD':
        if (target && p.statusId) upsertStatus(target, { ...p, statusId: p.statusId });
        break;
      case 'STATUS_TICK':
        if (target && p.statusId) {
          if (p.removed || num(p.turns, 1) <= 0) removeStatus(target, p.statusId);
          else {
            const st = arr(target.statuses).find(s => s.statusId === p.statusId);
            if (st) st.turns = p.turns != null ? num(p.turns) : Math.max(0, num(st.turns, 1) - 1);
          }
          if (/dormant|sleep/i.test(p.statusId) && p.turns != null) target.dormantTurns = num(p.turns);
        }
        break;
      case 'REACTION':
        if (target && p.statusId) upsertStatus(target, { ...p, statusId: p.statusId });
        if (target && p.cost) {
          if (p.costType === 'spirit') target.spirit = Math.max(0, target.spirit - num(p.cost));
          else target.mp = Math.max(0, target.mp - num(p.cost));
        }
        break;
      case 'RP_GAIN':
        if (target) target.rp = p.rp != null ? num(p.rp, target.rp) : clamp(target.rp + num(p.amount, 0), 0, target.maxRp);
        break;
      case 'MP_GAIN':
        if (target) {
          if (p.mp != null) target.mp = num(p.mp, target.mp);
          else if (p.resource === 'spirit') target.spirit = clamp(target.spirit + num(p.amount, 0), 0, target.maxSpirit);
          else target.mp = clamp(target.mp + num(p.amount, 0), 0, target.maxMp);
        }
        break;
      case 'DOWNED':
        if (target) { target.status = 'DOWNED'; if (p.hp != null) target.hp = num(p.hp); if (p.downedGain != null) target.downedGain = num(p.downedGain); }
        break;
      case 'DEAD':
        if (target) {
          target.status = 'DEAD';
          if (p.hp != null) target.hp = Math.min(target.hp, num(p.hp));
          else target.hp = Math.min(target.hp, -deathLine * target.maxHp);
          target.negativeHp = -target.hp;
        }
        break;
      case 'REVIVE':
        if (target) {
          target.status = 'STANDING';
          target.negativeHp = 0;
          target.downedGain = 0;
          if (p.hp != null) target.hp = num(p.hp);
          else if (p.hpRatio != null) target.hp = Math.round(target.maxHp * num(p.hpRatio));
          removeStatus(target, 'dormant');
        }
        break;
      case 'SEVERED':
        if (target) { target.status = 'SEVERED'; target.hp = 0; target.negativeHp = 0; }
        break;
      case 'DORMANT':
        if (target) {
          target.status = 'DORMANT';
          target.hp = 0;
          target.dormantTurns = num(p.returnTurns ?? p.turns, 2);
        }
        break;
      case 'INTERACT_REQUEST':
        if (mode === 'live') openInteract(ev);
        break;
      case 'INTERACT_RESOLVE':
        closeInteract();
        break;
      case 'BATTLE_END':
        finishedPayload = p;
        el.banner.hidden = false;
        el.banner.className = `bv-banner is-${p.winner === 'A' ? 'win' : p.winner === 'B' ? 'lose' : 'draw'}`;
        el.banner.textContent = `战斗结束 · ${p.winner === 'A' ? '我方胜' : p.winner === 'B' ? '敌方胜' : '平局'} · 第 ${num(p.rounds, currentRound)} 回合`;
        if (mode === 'live' && !finishNotified) { finishNotified = true; safeFinish(p); }
        break;
      default:
        break;
    }
    if (actor && p.status === 'STANDING') actor.defendFlag = false;
    if (skill && actor && ev.type === 'SKILL') {
      if (p.defend) actor.defendFlag = true;
    }
  }

  // ---------- 交互法宝 10s 倒计时 ----------
  let interactTimer = null;
  let interactDeadline = 0;
  function closeInteract() {
    if (interactTimer != null) { clearInterval(interactTimer); intervals.delete(interactTimer); interactTimer = null; }
    pendingInteract = null;
    el.interact.hidden = true;
  }
  function openInteract(ev) {
    closeInteract();
    const p = obj(ev.payload);
    const timeoutMs = num(p.timeoutSec, interactSec) * 1000;
    const now = Date.now();
    const deadlineTs = num(p.deadlineTs, 0);
    interactDeadline = deadlineTs > 1e12 ? deadlineTs : (deadlineTs > now ? deadlineTs : now + timeoutMs);
    pendingInteract = {
      interactionId: p.id || p.interactionId || `I${ev.eventId}`,
      artifactId: p.artifactId,
      legalTargets: arr(p.legalTargets),
      ownerId: p.ownerId || ev.actorId
    };
    const art = index.artifacts.get(p.artifactId);
    el.interactTitle.textContent = `交互法宝 · ${p.prompt || art?.name || p.artifactId || '玄冰鉴'}`;
    el.interactDesc.textContent = `战斗时钟已挂起，请在 ${num(p.timeoutSec, interactSec)} 秒内选择 1 名合格目标；超时或放弃均不判负。`;
    el.interactTargets.innerHTML = pendingInteract.legalTargets.map(id => {
      const u = units.get(id);
      return `<button type="button" class="bv-btn bv-interact-target" data-act="interactChoice" data-target="${esc(id)}">${esc(u?.name || id)} · 气血 ${u ? `${Math.round(u.hp)}/${Math.round(u.maxHp)}` : '—'}</button>`;
    }).join('') || '<span class="bv-empty">无合格目标，可放弃</span>';
    el.interactFill.style.width = '100%';
    el.interact.hidden = false;
    const tick = () => {
      const remainMs = Math.max(0, interactDeadline - Date.now());
      el.interactFill.style.width = `${clamp(remainMs / timeoutMs, 0, 1) * 100}%`;
      el.interactCountdown.textContent = `${(remainMs / 1000).toFixed(1)} 秒`;
      if (remainMs <= 0) {
        const req = pendingInteract;
        closeInteract();
        safeToast('交互超时：放弃，不判负');
        if (req) safeCommand({ type: 'INTERACT_CHOICE', interactionId: req.interactionId, artifactId: req.artifactId, choice: null, targetIds: [], abandon: true });
      }
    };
    tick();
    interactTimer = every(tick, 100);
  }
  function submitInteract(targetId) {
    const req = pendingInteract;
    if (!req) return;
    const valid = targetId && req.legalTargets.includes(targetId);
    closeInteract();
    if (!valid) {
      safeToast('放弃交互：不判负');
      safeCommand({ type: 'INTERACT_CHOICE', interactionId: req.interactionId, artifactId: req.artifactId, choice: null, targetIds: [], abandon: true });
      return;
    }
    safeCommand({ type: 'INTERACT_CHOICE', interactionId: req.interactionId, artifactId: req.artifactId, choice: targetId, targetIds: [targetId], abandon: false });
  }

  // ---------- 实时事件队列（400+ 事件分批按时序推进） ----------
  function takeBeat() {
    if (liveHead >= liveQueue.length) return null;
    const first = liveQueue[liveHead];
    const beat = [first];
    liveHead += 1;
    const isBoundary = t => t === 'ACTION_START' || t === 'BATTLE_END' || t === 'INTERACT_REQUEST' || t === 'ROUND_START';
    if (isBoundary(first.type)) return { beat, meta: first.type === 'ACTION_START' || first.type === 'ROUND_START' };
    const seqKey = e => `${e.round}:${e.actionSeq}`;
    let guard = 0;
    while (liveHead < liveQueue.length && guard < 60) {
      const next = liveQueue[liveHead];
      if (isBoundary(next.type)) break;
      if (seqKey(next) !== seqKey(first)) break;
      beat.push(next);
      liveHead += 1;
      guard += 1;
    }
    return { beat, meta: false };
  }
  function pumpLive() {
    if (destroyed || mode !== 'live' || !livePumping) return;
    if (pendingInteract) {
      const hasResolveAhead = liveQueue.slice(liveHead).some(e => e.type === 'INTERACT_RESOLVE' || e.type === 'BATTLE_END');
      if (!hasResolveAhead) { livePumpTimer = later(pumpLive, 250); return; }
    }
    if (liveHead >= liveQueue.length) {
      livePumping = false;
      if (liveHead > 200) { liveQueue = liveQueue.slice(liveHead); liveHead = 0; }
      else if (liveHead > 0) { liveQueue.length = 0; liveHead = 0; }
      return;
    }
    const chunk = takeBeat();
    if (!chunk) { livePumping = false; return; }
    const { beat, meta } = chunk;
    // 同步推进状态 + 日志（每拍有界，绝不阻塞 UI）
    for (const ev of beat) {
      applyEventToState(ev);
      appendLog(ev);
    }
    renderBoard();
    renderCommandDeck();
    playBeatFx(beat);
    const unit = (meta ? META_BEAT_MS : BEAT_MS) / speed;
    const backlog = liveQueue.length - liveHead;
    const duration = backlog > 24 ? Math.max(35, unit / 8) : unit;
    livePumpTimer = later(pumpLive, duration);
  }
  function startLivePump() {
    if (livePumping || destroyed || mode !== 'live') return;
    livePumping = true;
    livePumpTimer = later(pumpLive, 0);
  }

  // ---------- 回放（与实时同源 events[]） ----------
  function stopReplayTimer() {
    if (replayTimer != null) { cancelTimer(replayTimer); replayTimer = null; }
    replayPlaying = false;
  }
  function renderReplayAt(index, expandCurrent = true) {
    const n = replayEvents.length;
    const k = clamp(Math.round(index), 0, n);
    replayCursor = k;
    units = new Map([...(baseUnits || initialUnitsFromSnapshot(null)).entries()].map(([id, u]) => [id, normalizeUnit(u, u.groupIndex)]));
    currentRound = 0;
    actionSeq = 0;
    activeActorId = null;
    lastSkill = null;
    stateVersion = 0;
    finishedPayload = null;
    el.banner.hidden = true;
    clearFx();
    const slice = replayEvents.slice(0, k);
    for (const ev of slice) applyEventToState(ev);
    renderBoard();
    renderCommandDeck();
    renderLogRange(slice, expandCurrent);
    if (k > 0 && expandCurrent) {
      const row = el.logList.lastElementChild;
      if (row) {
        const dt = row.querySelector('details');
        if (dt) dt.open = true;
        row.classList.add('is-current');
        row.scrollIntoView({ block: 'nearest' });
      }
    }
    el.replayRange.max = String(n);
    el.replayRange.value = String(k);
    el.replayInfo.textContent = `${k} / ${n} 条 · 第 ${currentRound} 回合 · v${stateVersion}`;
  }
  function stepReplay() {
    if (!replayPlaying || destroyed || mode !== 'replay') return;
    if (replayCursor >= replayEvents.length) { stopReplayTimer(); return; }
    const ev = replayEvents[replayCursor];
    applyEventToState(ev);
    replayCursor += 1;
    const row = appendLog(ev);
    if (row) {
      const dt = row.querySelector('details');
      if (dt) dt.open = true;
      scrollLatest();
    }
    renderBoard();
    renderCommandDeck();
    playBeatFx([ev]);
    el.replayRange.value = String(replayCursor);
    el.replayInfo.textContent = `${replayCursor} / ${replayEvents.length} 条 · 第 ${currentRound} 回合 · v${stateVersion}`;
    if (replayCursor >= replayEvents.length) { stopReplayTimer(); return; }
    const isAction = ev.type === 'ACTION_START' || ev.type === 'SKILL';
    replayTimer = later(stepReplay, (isAction ? BEAT_MS : REPLAY_STEP_MS) / speed);
  }
  function startReplayPlay() {
    if (replayPlaying) return;
    if (replayCursor >= replayEvents.length) renderReplayAt(0, false);
    replayPlaying = true;
    replayTimer = later(stepReplay, 0);
  }

  // ---------- 交互事件绑定 ----------
  function onRootClick(e) {
    if (el.tip) el.tip.hidden = true;
    const btn = e.target.closest('[data-act]');
    if (!btn || !root.contains(btn)) {
      const card = e.target.closest('.bv-unit');
      if (card && mode === 'live') onCardClick(card.dataset.unit);
      return;
    }
    const act = btn.dataset.act;
    if (act === 'speed1' || act === 'speed2') {
      setSpeed(act === 'speed2' ? 2 : 1);
    } else if (act === 'alwaysExpand') {
      alwaysExpand = !alwaysExpand;
      btn.classList.toggle('is-on', alwaysExpand);
      btn.setAttribute('aria-pressed', String(alwaysExpand));
      btn.textContent = `常展开算式：${alwaysExpand ? '开' : '关'}`;
      el.logList.querySelectorAll('details.bv-log-details').forEach(d => { d.open = alwaysExpand; });
    } else if (act === 'scrollLatest') {
      scrollLatest();
    } else if (act === 'basic') {
      if (mode === 'replay') return;
      const actorId = currentQueue[0] || activeActorId || 'A0';
      armedSkillId = units.get(actorId)?.kind === 'PET' ? 'pet_common_01' : 'basic_hero';
      selectedTargetId = null;
      safeToast('已选普攻，请点击敌方目标卡');
      renderCommandDeck();
      renderBoard();
    } else if (act === 'skill') {
      if (mode === 'replay') { safeToast('回放中不可提交行动'); return; }
      const skillId = btn.dataset.skill;
      const actorId = btn.dataset.actor;
      const sk = index.skills.get(skillId);
      const actor = units.get(actorId);
      armedSkillId = skillId;
      selectedTargetId = null;
      const isAoe = sk && (/全体|敌全体/.test(sk.target || '') || /群体/.test(sk.type || ''));
      const isSelf = sk && (/自身|友全体|友单/.test(sk.target || ''));
      if (isAoe || isSelf) {
        const enemySide = actor?.side === 'B' ? 'A' : 'B';
        const targets = isSelf
          ? (sk.target === '友全体' ? [...units.values()].filter(u => u.side === actor?.side && u.status === 'STANDING').map(u => u.id) : [actorId])
          : [...units.values()].filter(u => u.side === enemySide && u.status === 'STANDING').map(u => u.id);
        safeCommand({ type: 'ACTION', actorId, skillId, targetIds: targets });
        armedSkillId = null;
        safeToast(`已提交「${sk?.name || skillId}」`);
      } else {
        safeToast(`已选「${sk?.name || skillId}」，请点击目标`);
      }
      renderCommandDeck();
      renderBoard();
    } else if (act === 'clearArm') {
      armedSkillId = null;
      selectedTargetId = null;
      renderCommandDeck();
      renderBoard();
    } else if (act === 'defend') {
      if (mode === 'replay') return;
      const actorId = currentQueue[0] || activeActorId || 'A0';
      safeCommand({ type: 'DEFEND', actorId, targetIds: [] });
      safeToast(`${unitName(actorId)} 选择防御`);
    } else if (act === 'delay') {
      if (mode === 'replay') return;
      const actorId = currentQueue[0] || activeActorId || 'A0';
      safeCommand({ type: 'DELAY', actorId, targetIds: [] });
      safeToast(`${unitName(actorId)} 选择延迟行动`);
    } else if (act === 'potion') {
      if (mode === 'replay') return;
      const actorId = currentQueue[0] || btn.dataset.actor || activeActorId || 'A0';
      const pid = btn.dataset.potion;
      const potion = (config.potions || []).find(p => p.id === pid);
      const mySide = units.get(actorId)?.side || 'A';
      const allies = [...units.values()].filter(u => u.side === mySide && u.status === 'STANDING');
      let ally;
      if (pid === 'nuyan') {
        ally = allies.slice().sort((a, b) => num(b.rp) - num(a.rp))[0];
      } else {
        ally = allies.slice().sort((a, b) =>
          (num(a.hp) / Math.max(1, num(a.maxHp))) - (num(b.hp) / Math.max(1, num(b.maxHp)))
          || (arr(a.statuses).length < arr(b.statuses).length ? 1 : -1))[0];
      }
      const targetIds = ally ? [ally.id] : [];
      safeCommand({ type: 'POTION', actorId, potionId: pid, targetIds });
      safeToast(`已提交药瓶「${potion?.name || pid}」`);
    } else if (act === 'interactChoice') {
      submitInteract(btn.dataset.target);
    } else if (act === 'interactAbandon') {
      submitInteract(null);
    } else if (act === 'replayPlay') {
      startReplayPlay();
    } else if (act === 'replayPause') {
      stopReplayTimer();
    } else if (act === 'replayExit') {
      stopReplayTimer();
      mode = 'live';
      el.replayBar.hidden = true;
      if (units.size) renderBoard();
      renderCommandDeck();
    }
  }
  function onCardClick(id) {
    const u = units.get(id);
    if (!u) return;
    if (pendingInteract) {
      if (pendingInteract.legalTargets.includes(id)) submitInteract(id);
      return;
    }
    if (armedSkillId) {
      const actorId = currentQueue[0] || activeActorId || 'A0';
      const actor = units.get(actorId);
      selectedTargetId = id;
      safeCommand({ type: 'ACTION', actorId, skillId: armedSkillId, targetIds: [id] });
      const sk = index.skills.get(armedSkillId);
      safeToast(`已提交 ${actor?.name || actorId}「${sk?.name || (armedSkillId === 'basic_hero' ? '普攻' : armedSkillId)}」→ ${u.name}`);
      armedSkillId = null;
      renderCommandDeck();
      renderBoard();
    } else if (u.side === 'A') {
      activeActorId = id;
      renderCommandDeck();
      renderBoard();
    }
  }
  function onRootOver(e) {
    const host = e.target.closest('[data-tip]');
    if (!host || !root.contains(host)) { el.tip.hidden = true; return; }
    const text = host.getAttribute('data-tip');
    if (!text) { el.tip.hidden = true; return; }
    el.tip.textContent = text;
    el.tip.hidden = false;
    const rr = root.getBoundingClientRect();
    const hr = host.getBoundingClientRect();
    const tr = el.tip.getBoundingClientRect();
    el.tip.style.left = `${clamp(hr.left - rr.left + hr.width / 2 - tr.width / 2, 8, Math.max(8, rr.width - tr.width - 8))}px`;
    el.tip.style.top = `${clamp(hr.top - rr.top - tr.height - 8, 8, Math.max(8, rr.height - tr.height - 8))}px`;
  }
  function onRootOut(e) {
    const host = e.target.closest('[data-tip]');
    if (host && (!e.relatedTarget || !host.contains(e.relatedTarget))) el.tip.hidden = true;
  }
  function onReplayInput() {
    stopReplayTimer();
    renderReplayAt(num(el.replayRange.value, 0), true);
  }
  function hideTipGlobal() { if (el.tip && !el.tip.hidden) el.tip.hidden = true; }
  root.addEventListener('click', onRootClick);
  root.addEventListener('pointerover', onRootOver);
  root.addEventListener('pointerout', onRootOut);
  root.addEventListener('pointerleave', hideTipGlobal);
  document.addEventListener('click', hideTipGlobal, true);
  window.addEventListener('scroll', hideTipGlobal, true);
  el.replayRange.addEventListener('input', onReplayInput);

  // ---------- 公开 API ----------
  function setSpeed(x) {
    speed = clamp(num(x, 1), 0.5, 2);
    root.style.setProperty('--bv-speed', String(speed));
    root.querySelectorAll('[data-act="speed1"], [data-act="speed2"]').forEach(b => {
      b.classList.toggle('is-on', (b.dataset.act === 'speed2' ? 2 : 1) === speed);
    });
    if (livePumping && livePumpTimer != null) {
      cancelTimer(livePumpTimer);
      livePumpTimer = later(pumpLive, 0);
    }
    if (replayPlaying && replayTimer != null) {
      cancelTimer(replayTimer);
      replayTimer = later(stepReplay, 0);
    }
    return speed;
  }
  function setSnapshot(snapshot) {
    if (destroyed || !snapshot || typeof snapshot !== 'object') return;
    const snap = snapshot.snapshot && typeof snapshot.snapshot === 'object' ? snapshot.snapshot : snapshot;
    const rawUnits = arr(snap.units).length ? arr(snap.units)
      : arr(snap.state?.units).length ? arr(snap.state.units) : [];
    if (rawUnits.length) {
      syncUnitsFrom(rawUnits);
      if (!baseUnits || num(snap.round, -1) <= 0) baseUnits = new Map([...units.entries()].map(([id, u]) => [id, normalizeUnit(u, u.groupIndex)]));
    }
    if (snap.round != null) currentRound = num(snap.round, currentRound);
    if (snap.stateVersion != null) stateVersion = Math.max(stateVersion, num(snap.stateVersion, 0));
    if (Array.isArray(snap.queue)) currentQueue = [...snap.queue];
    if (snap.activeActorId || snap.currentActorId) activeActorId = snap.activeActorId || snap.currentActorId;
    else if (currentQueue.length) activeActorId = currentQueue[0];
    if (snap.result) finishedPayload = obj(snap.result);
    renderBoard();
    renderCommandDeck();
  }
  function applyEvents(events) {
    if (destroyed) return;
    const list = normalizeEvents(events);
    if (!list.length) return;
    if (mode === 'replay') {
      replayEvents = [...replayEvents, ...list];
      renderReplayAt(replayCursor, true);
      return;
    }
    liveQueue.push(...list);
    startLivePump();
  }
  function showReplay(timeline) {
    if (destroyed) return;
    stopReplayTimer();
    let events = [];
    let snap = null;
    if (Array.isArray(timeline)) events = timeline;
    else {
      const t = obj(timeline);
      events = arr(t.events).length ? arr(t.events) : liveQueue.slice(0, liveHead);
      snap = t.snapshot || t.state || null;
    }
    if (!events.length && liveHead > 0) events = liveQueue.slice(0, liveHead);
    replayEvents = normalizeEvents(events);
    if (snap) {
      baseUnits = initialUnitsFromSnapshot(snap);
      const sm = snap.units || snap.state?.units;
      if (Array.isArray(sm) && sm.length) {
        const pre = new Map();
        for (let i = 0; i < 10; i++) { pre.set(`A${i}`, makePlaceholderUnit('A', i, i)); pre.set(`B${i}`, makePlaceholderUnit('B', i, i)); }
        for (const u of sm) pre.set(`${u.side}${u.groupIndex}`, normalizeUnit(u, u.groupIndex));
        baseUnits = pre;
      }
    } else if (!baseUnits) {
      baseUnits = new Map([...units.entries()].map(([id, u]) => [id, normalizeUnit(u, u.groupIndex)]));
    }
    mode = 'replay';
    el.replayBar.hidden = false;
    closeInteract();
    renderReplayAt(0, false);
  }
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    livePumping = false;
    stopReplayTimer();
    closeInteract();
    if (livePumpTimer != null) cancelTimer(livePumpTimer);
    for (const id of timers) clearTimeout(id);
    for (const id of intervals) clearInterval(id);
    timers.clear(); intervals.clear();
    clearFx();
    root.removeEventListener('click', onRootClick);
    root.removeEventListener('pointerover', onRootOver);
    root.removeEventListener('pointerout', onRootOut);
    root.removeEventListener('pointerleave', hideTipGlobal);
    document.removeEventListener('click', hideTipGlobal, true);
    window.removeEventListener('scroll', hideTipGlobal, true);
    el.replayRange.removeEventListener('input', onReplayInput);
    if (root.parentNode) root.parentNode.removeChild(root);
    cardEls.clear(); cardRefs.clear();
    liveQueue = []; replayEvents = [];
    units.clear(); baseUnits = null;
  }

  renderBoard();
  renderCommandDeck();
  return { applyEvents, setSnapshot, setSpeed, showReplay, destroy };
}
