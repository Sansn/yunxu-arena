// 06-ui/shell/index.js — M25 主控外壳（纯 DOM ESM，无第三方库）
// 唯一权威：docs/00-需求原文.md §2 §5 §6 §7；00-contracts/{ids.js,types.js,runtime-api.md,ui-api.md,precedence.md}；
//           01-config/index.js（CONFIG）；02-core/derive.js；03-decision/opponent-generator.js；
//           04-runtime/{battle-session,mode-sandbox,mode-wave,pvp-gateway,pvp-server}.js；
//           05-meta/{settlement,progression}.js
// 所有权：仅本文件与 06-ui/shell/shell.css；不修改契约与内核。
import { ELEMENT_CN, SECT_IDS, stableGroupOrder, unitId } from '../../00-contracts/ids.js';
import { PROTO_VERSION } from '../../00-contracts/types.js';

const STORAGE_REPLAY = 'yunxu-arena:replay-archive';
const STORAGE_LAST = 'yunxu-arena:lastBattle:fallback';
const STORAGE_HISTORY = 'yunxu-arena:history';
const DIFFICULTIES = Object.freeze(['切磋', '进阶', '论道']);
const RANK_DEMO_THRESHOLDS = Object.freeze([
  { rank: '修士', min: 0 }, { rank: '真人', min: 100 },
  { rank: '天师', min: 300 }, { rank: '仙尊', min: 600 }
]);
const NAV_ITEMS = Object.freeze([
  { id: 'menu', label: '主菜单', sub: '云墟总览' },
  { id: 'team', label: '配队', sub: '五人五宠' },
  { id: 'single', label: '单人擂台', sub: 'AI 对阵' },
  { id: 'pvp', label: '实时 PVP', sub: '服务端权威' },
  { id: 'sandbox', label: '云墟秘境', sub: '五层闯关' },
  { id: 'waves', label: '灵波·征召', sub: '周常公示' },
  { id: 'economy', label: '养成经济', sub: '兑换淬炼' },
  { id: 'replay', label: '战报回放', sub: '同源事件' }
]);

// ---------- 纯工具 ----------
const isObj = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const num = (v, f = 0) => { const n = Number(v); return Number.isFinite(n) ? n : f; };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const clone = v => { try { return JSON.parse(JSON.stringify(v)); } catch { return v; } };
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (v, d = 0) => Number(num(v)).toLocaleString('zh-CN', { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (v, d = 1) => `${(num(v) * 100).toFixed(d)}%`;
const elName = e => ELEMENT_CN[e] || e || '无';
const sectName = (C, id) => C.sects?.find(s => s.id === id)?.name || id || '通用';
const petName = (C, id) => C.pets?.find(p => p.id === id)?.name || id || '灵宠';
const qualityName = (C, q) => C.equipment?.qualities?.find(x => x.quality === q)?.name || q || '凡品';
const rankName = (C, r) => C.matchmaking?.pvpQueue?.rankOrder?.includes(r) ? r : (C.matchmaking?.pvpQueue?.rankOrder?.[0] || '修士');
const cfgOf = raw => (isObj(raw?.CONFIG) ? raw.CONFIG : (isObj(raw?.cfg) ? raw.cfg : (isObj(raw) ? raw : {})));
const localGet = key => { try { return globalThis.localStorage?.getItem(key) ?? null; } catch { return null; } };
const localSet = (key, val) => { try { globalThis.localStorage?.setItem(key, String(val)); return true; } catch { return false; } };
const localDel = key => { try { globalThis.localStorage?.removeItem(key); } catch { /* ignore */ } };
const nowMs = () => Date.now();
const newId = prefix => {
  let rand = '';
  try {
    const a = new Uint8Array(4);
    if (globalThis.crypto?.getRandomValues) rand = Array.from(globalThis.crypto.getRandomValues(a)).map(x => x.toString(16).padStart(2, '0')).join('');
  } catch { /* ignore */ }
  return `${prefix}-${nowMs().toString(36)}-${(++seedCounter).toString(36)}-${rand || 'local'}`;
};
let seedCounter = 0;

/** 规范化注入的 runtime；缺失字段在 boot 阶段按项目路径动态补齐，仍缺失则优雅降级 */
async function loadRuntimeFallbacks(R, setSessionCtor) {
  const dynamic = [
    ['derive', '../../02-core/derive.js', null],
    ['createRngManager', '../../02-core/rng.js', 'createRngManager'],
    ['buildActionQueue', '../../02-core/turn-order.js', 'buildActionQueue'],
    ['generateOpponent', '../../03-decision/opponent-generator.js', 'generateOpponent'],
    ['createSandboxRun', '../../04-runtime/mode-sandbox.js', 'createSandboxRun'],
    ['getWeeklyWaves', '../../04-runtime/mode-wave.js', 'getWeeklyWaves'],
    ['createDraftSession', '../../04-runtime/mode-wave.js', 'createDraftSession'],
    ['createGateway', '../../04-runtime/pvp-gateway.js', 'createGateway'],
    ['createPvpServer', '../../04-runtime/pvp-server.js', 'createPvpServer'],
    ['settleBattle', '../../05-meta/settlement.js', 'settleBattle'],
    ['formatBattleReport', '../../05-meta/settlement.js', 'formatBattleReport'],
    ['buildReplayTimeline', '../../05-meta/settlement.js', 'buildReplayTimeline']
  ];
  for (const [key, path, exportName] of dynamic) {
    if (typeof R[key] === 'function' || (isObj(R[key]) && key === 'derive')) continue;
    try {
      const ns = await import(path);
      if (exportName && typeof ns[exportName] === 'function') R[key] = ns[exportName];
      else if (!exportName && isObj(ns)) R[key] = ns;
    } catch { /* 保持缺失，由调用处降级 */ }
  }
  if (!R.decideCommand) {
    try { R.decideCommand = (await import('../../03-decision/ai.js')).decideCommand; }
    catch { R.decideCommand = null; }
  }
  try {
    const ctor = (await import('../../04-runtime/battle-session.js')).BattleSession;
    if (typeof ctor === 'function') setSessionCtor(ctor);
  } catch { /* 保持缺失，由调用处降级 */ }
}

/** 缺少 createRngManager 时的确定性本地 PRNG 兜底（仅用于本地 UI 种子，不参与内核规则） */
function simpleRng(seedText) {
  let h = 0x811c9dc5;
  for (let i = 0; i < String(seedText).length; i += 1) h = Math.imul(h ^ String(seedText).charCodeAt(i), 0x01000193) >>> 0;
  const nextUnit = () => { h = (Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0) || 1; return (h >>> 0) / 4294967296; };
  const streams = new Map();
  return {
    nextUnit,
    stream(name) {
      if (!streams.has(name)) streams.set(name, simpleRng(`${seedText}:${name}`));
      return streams.get(name);
    },
    roll(name, threshold = 1) {
      const roll = this.stream(name).nextUnit();
      return { roll, threshold, hit: roll <= threshold, stream: name };
    },
    drainLogs() { return []; }
  };
}

/** 无 M24 注入时的可玩降级战斗视图：单位状态、行动按钮、交互面板与同源日志 */
function createFallbackBattleView({ mount, cfg, onCommand, onToast }) {
  let speed = 1;
  let lastSnapshot = null;
  let logLines = [];
  let selectedTarget = null;
  let replayTimer = null;
  let logEl = null;
  function logHtml() { return logLines.slice(-40).map(l => `<div>${esc(l)}</div>`).join(''); }
  function renderLog() {
    if (!logEl) logEl = mount?.querySelector?.('#yx-fb-log') || null;
    if (logEl) logEl.innerHTML = logHtml();
  }
  function render() {
    if (!mount) return;
    const snap = lastSnapshot || { units: [], round: 0, queue: [], pendingInteractions: [] };
    const units = Array.isArray(snap.units) ? snap.units : [];
    const enemy = units.filter(u => u.side === 'B');
    const ally = units.filter(u => u.side === 'A');
    const pending = (snap.pendingInteractions || [])[0] || null;
    const head = snap.queue?.[0] || null;
    const unitHtml = u => {
      const ratio = u.maxHp > 0 ? clamp(u.hp / u.maxHp, -0.5, 1) : 0;
      const hpPct = clamp(ratio * 100, 0, 100);
      const mp = u.kind === 'HERO'
        ? `${fmt(u.mp)}/${fmt(u.maxMp)} MP`
        : `${fmt(u.spirit)}/${fmt(u.maxSpirit)} 灵力`;
      const st = (u.statuses || []).map(x => esc(x.statusId)).join(' ');
      return `<div class="yx-fb-unit ${u.status !== 'STANDING' ? 'is-down' : ''} ${head === u.id ? 'is-active' : ''}" data-fb-target="${esc(u.id)}">
        <div class="yx-fb-name">${esc(u.name)} <small>${esc(elName(u.element))}·${esc(u.kind === 'PET' ? '灵宠' : sectName(cfg, u.sectId))}</small></div>
        <div class="yx-fb-bar"><i style="width:${hpPct}%"></i></div>
        <div class="yx-fb-meta">气血 ${fmt(u.hp)}/${fmt(u.maxHp)} · ${esc(mp)} · RP ${fmt(u.rp)}</div>
        <div class="yx-fb-meta">${esc(u.status)} ${st ? '· ' + st : ''} ${u.shield ? `· 护盾${fmt(u.shield.amount)}` : ''}</div>
      </div>`;
    };
    mount.innerHTML = `<div class="yx-fb-battle">
      <div class="yx-fb-side">敌方（B）<div class="yx-fb-grid">${enemy.map(unitHtml).join('')}</div></div>
      <div class="yx-fb-mid">第 ${fmt(snap.round)} 回合 · 当前行动 ${esc(head || '结算中')} · 倍速 ${speed}x</div>
      <div class="yx-fb-side">我方（A）<div class="yx-fb-grid">${ally.map(unitHtml).join('')}</div></div>
      <div class="yx-fb-ctrl">
        ${pending ? `<div class="yx-fb-interact">交互法宝「玄冰鉴」挂起：请选择合格目标（10 秒）
          ${(pending.legalTargets || []).map(t => `<button class="yx-btn yx-btn-gold" data-fb-interact="${esc(t)}">冰封 ${esc(t)}</button>`).join('')}
          <button class="yx-btn" data-fb-interact="abandon">放弃（不判负）</button></div>` : ''}
        <div class="yx-fb-actions">
          <span>目标：<b>${esc(selectedTarget || head || '未选')}</b></span>
          <button class="yx-btn" data-fb-cmd="DEFEND">防御</button>
          <button class="yx-btn yx-btn-gold" data-fb-cmd="BASIC">普攻</button>
          <button class="yx-btn" data-fb-cmd="SKILL1">技能 1</button>
          <button class="yx-btn" data-fb-cmd="SKILL2">技能 2</button>
          <button class="yx-btn" data-fb-cmd="AUTO">自动托管</button>
        </div>
      </div>
      <div class="yx-fb-log" id="yx-fb-log">${logHtml()}</div>
    </div>`;
    logEl = mount.querySelector?.('#yx-fb-log') || null;
  }
  mount.addEventListener('click', ev => {
    const t = ev.target.closest('[data-fb-target],[data-fb-cmd],[data-fb-interact]');
    if (!t) return;
    if (t.dataset.fbTarget) {
      selectedTarget = t.dataset.fbTarget;
      render();
      return;
    }
    if (t.dataset.fbInteract) {
      const choice = t.dataset.fbInteract === 'abandon' ? null : t.dataset.fbInteract;
      onCommand?.({ type: choice ? 'INTERACT_CHOICE' : 'INTERACT_TIMEOUT', choice, targetIds: choice ? [choice] : [] });
      return;
    }
    const cmd = t.dataset.fbCmd;
    const head = lastSnapshot?.queue?.[0];
    if (!head) { onToast?.('当前无行动单位，请稍候'); return; }
    const actor = (lastSnapshot?.units || []).find(u => u.id === head);
    if (!actor) return;
    if (cmd === 'AUTO') { onCommand?.({ type: 'AUTOPILOT' }); return; }
    const enemies = (lastSnapshot?.units || []).filter(u => u.side !== actor.side && u.status === 'STANDING');
    const targetId = selectedTarget || enemies[0]?.id || null;
    if (cmd === 'DEFEND') onCommand?.({ type: 'DEFEND', actorId: head, targetIds: [] });
    else {
      const idx = cmd === 'BASIC' ? 0 : (cmd === 'SKILL1' ? 1 : 2);
      const skillId = actor.skillIds?.[idx] || actor.skillIds?.[0] || null;
      onCommand?.({ type: 'ACTION', actorId: head, skillId, targetIds: targetId ? [targetId] : [] });
    }
  });
  render();
  return {
    applyEvents(events) {
      for (const e of events || []) {
        if (['BATTLE_START', 'ROUND_START', 'SKILL', 'DAMAGE', 'HEAL', 'DOWNED', 'REVIVE', 'REACTION', 'INTERACT_REQUEST', 'INTERACT_RESOLVE', 'BATTLE_END'].includes(e.type)) {
          const p = e.payload || {};
          const txt = `[R${e.round ?? 0}] ${e.type} ${p.skillName || p.name || p.reason || ''} ${p.amount ?? p.hpLoss ?? ''}`;
          logLines.push(txt);
        }
      }
      if (logLines.length > 200) logLines = logLines.slice(-200);
      renderLog();
    },
    setSnapshot(snap) { lastSnapshot = snap; render(); },
    setSpeed(x) { speed = num(x, 1) || 1; render(); },
    showReplay(timeline) {
      if (replayTimer) clearInterval(replayTimer);
      const events = timeline?.events || [];
      let idx = 0;
      logLines = [];
      replayTimer = setInterval(() => {
        if (idx >= events.length) { clearInterval(replayTimer); replayTimer = null; return; }
        this.applyEvents([events[idx++]]);
      }, Math.max(40, 220 / speed));
    },
    destroy() { if (replayTimer) clearInterval(replayTimer); replayTimer = null; }
  };
}

export function createShell({ root, cfg, progression, BattleSession, createTeamBuilder, createBattleView, runtime } = {}) {
  const C = cfgOf(cfg);
  const R = isObj(runtime) ? { ...runtime } : {};
  let BattleSessionCtor = BattleSession || null;
  let booted = false;

  const S = {
    view: 'menu',
    difficulty: '进阶',
    build: null,
    presetMode: 'single',
    presetSlot: 1,
    weekly: null,
    lastBattle: null,
    replayArchive: null,
    history: [],
    activeBattle: null,
    pvp: null,
    sandbox: null,
    draft: null,
    saveModal: null,
    busy: false,
    teamBuilder: null,
    battleView: null,
    fallbackBattle: false
  };

  let shellEl = null;
  let stageEl = null;
  let topbarEl = null;
  let toastEl = null;
  let modalEl = null;
  let pumpTimer = null;
  let pvpTimer = null;
  let interactTimer = null;

  // ---------- 基础 UI 反馈 ----------
  function toast(message, kind = 'info') {
    if (!toastEl) return;
    const item = document.createElement('div');
    item.className = `yx-toast yx-toast-${['info', 'success', 'warn', 'error'].includes(kind) ? kind : 'info'}`;
    item.textContent = `【云墟提示】${String(message || '未知提示')}`;
    toastEl.appendChild(item);
    setTimeout(() => item.classList.add('is-out'), 4200);
    setTimeout(() => item.remove(), 4800);
    let excess = (toastEl.children?.length || 0) - 5;
    while (excess-- > 0 && toastEl.children.length) {
      const oldest = toastEl.children[0];
      if (oldest && typeof oldest.remove === 'function') oldest.remove();
      if (toastEl.children[0] === oldest) toastEl.children.shift();
    }
  }
  function fail(prefix, err) {
    const msg = `${prefix}：${err?.message || String(err || '未知异常')}`;
    console.error('[云墟仙战]', msg, err);
    toast(msg, 'error');
    return msg;
  }
  function guard(prefix, fn, fallback = null) {
    try { return fn(); }
    catch (err) { fail(prefix, err); return fallback; }
  }
  function setBusy(on, label = '处理中…') {
    S.busy = Boolean(on);
    if (!shellEl) return;
    shellEl.classList.toggle('is-busy', S.busy);
    const badge = shellEl.querySelector('.yx-loading');
    if (badge) badge.textContent = label;
  }
  function stopPump() {
    if (pumpTimer) { clearTimeout(pumpTimer); pumpTimer = null; }
    if (interactTimer) { clearInterval(interactTimer); interactTimer = null; }
  }
  function stopTimers() {
    stopPump();
    if (pvpTimer) { clearInterval(pvpTimer); pvpTimer = null; }
  }
  function destroySubViews() {
    if (S.teamBuilder && typeof S.teamBuilder.destroy === 'function') guard('关闭配队面板', () => S.teamBuilder.destroy());
    S.teamBuilder = null;
    if (S.battleView && typeof S.battleView.destroy === 'function') guard('关闭战斗视图', () => S.battleView.destroy());
    S.battleView = null;
  }

  // ---------- 数据读取与持久化 ----------
  function readHistory() {
    return guard('读取战绩画像', () => {
      const raw = localGet(STORAGE_HISTORY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.slice(-20) : [];
    }, []);
  }
  function appendHistory(outcome) {
    S.history = [...S.history, { outcome, ts: nowMs() }].slice(-20);
    localSet(STORAGE_HISTORY, JSON.stringify(S.history));
  }
  function readArchive() {
    return guard('读取战报回放档案', () => {
      const raw = localGet(STORAGE_REPLAY);
      return raw ? JSON.parse(raw) : null;
    }, null);
  }
  function persistLastBattle(lb, state) {
    if (!isObj(lb)) return;
    try {
      const profile = progression?.getProfile?.() || {};
      progression?.importSave?.(JSON.stringify({ ...profile, lastBattle: lb }));
    } catch (err) {
      fail('写回 progression.lastBattle', err);
    }
    localSet(STORAGE_LAST, JSON.stringify(lb));
    const archive = {
      battleId: lb.battleId,
      mode: lb.mode,
      difficulty: lb.difficulty,
      masterSeed: lb.masterSeed || null,
      seed: lb.seed || null,
      rounds: lb.rounds,
      timestamp: lb.timestamp,
      lastBattle: lb,
      events: Array.isArray(state?.log) ? clone(state.log) : []
    };
    S.replayArchive = archive;
    localSet(STORAGE_REPLAY, JSON.stringify(archive));
    S.lastBattle = lb;
  }
  function getProfile() { return progression?.getProfile?.() || {}; }
  function getEconomy() { return guard('读取养成经济', () => progression?.getEconomy?.() || {}, {}); }
  function getTickets() { return guard('读取挑战券', () => progression?.getTickets?.() || {}, {}); }

  function makeRng(tag, battleId = newId('rng')) {
    const masterSeed = `${tag}-${nowMs().toString(36)}-${++seedCounter}`;
    if (typeof R.createRngManager === 'function') {
      try { return R.createRngManager({ masterSeed, battleId }); }
      catch (err) { fail('创建确定性 RNG', err); }
    }
    return simpleRng(`${masterSeed}:${battleId}`);
  }
  function getActiveBuild(mode = 'single', slotIndex = null) {
    const profile = getProfile();
    const idx = slotIndex != null ? slotIndex : (profile.activePreset?.[mode] ?? 0);
    const slotNo = idx + 1;
    const res = progression?.switchPreset?.({ mode, slot: slotNo });
    if (res && res.ok === false) {
      toast(res.error || '预设切换失败，请检查构筑校验', 'warn');
      return null;
    }
    const build = res?.build || profile.presets?.[mode]?.[idx]?.build || null;
    if (!isObj(build)) { toast('未找到可用配队预设，请先进入配队页保存构筑', 'warn'); return null; }
    return clone(build);
  }
  function snapshotOf(build, mode = 'single', slotNo = 1) {
    return guard('保存当前构筑', () => progression?.savePreset?.({ mode, slot: slotNo }, build), null);
  }

  /** 3.6 战力公示：直接调用 derive.deriveHeroAttributes / derivePetAttributes / computePower */
  function getBuildPower(build) {
    if (!isObj(build) || !R.derive) return { power: 0, effectivePower: 0, breakdown: [], bonusCoefs: [] };
    return guard('计算有效战力', () => {
      const heroes = (build.heroSlots || []).map((s, i) => R.derive.deriveHeroAttributes({ ...s, id: unitId('A', i), side: 'A', groupIndex: i }, C));
      const pets = (build.petSlots || []).map((s, i) => R.derive.derivePetAttributes({ ...s, id: unitId('A', 5 + i), side: 'A', groupIndex: 5 + i }, C));
      return R.derive.computePower({ heroes, pets }, C);
    }, { power: 0, effectivePower: 0, breakdown: [], bonusCoefs: [] });
  }
  function buildProfileForOpponent(build) {
    const profile = getProfile();
    const recent = S.history.slice(-20).map(h => h.outcome);
    const wins = recent.filter(o => o === 'WIN').length;
    const W = recent.length ? wins / recent.length : 0.5;
    const ranks = C.matchmaking?.pvpQueue?.rankOrder || ['修士', '真人', '天师', '仙尊'];
    const rankIdx = Math.max(0, ranks.indexOf(rankName(C, profile.rank)));
    const L = clamp(1 + rankIdx * 2 + Math.floor(num(profile.rankPoints) / 200), 1, 10);
    const qDefs = C.equipment?.qualities || [];
    const maxCoef = Math.max(...qDefs.map(q => num(q.mainCoef, 1)), 1);
    let coefSum = 0, coefN = 0;
    for (const h of build?.heroSlots || []) {
      for (const eq of Object.values(h.equipment || {})) {
        const q = qDefs.find(x => x.quality === eq?.quality || x.name === eq?.quality);
        coefSum += num(q?.mainCoef, 1) / maxCoef;
        coefN += 1;
      }
    }
    const E = coefN ? coefSum / coefN : 0.5;
    const last = recent[recent.length - 1] || null;
    let winStreak = 0, loseStreak = 0;
    for (let i = recent.length - 1; i >= 0; i -= 1) {
      if (recent[i] === 'WIN' && !loseStreak) winStreak += 1;
      else if (recent[i] === 'LOSE' && !winStreak) loseStreak += 1;
      else if (recent[i] !== 'WIN' && recent[i] !== 'LOSE') break;
    }
    return {
      L, E, W, winStreak, loseStreak, streak: winStreak || -loseStreak,
      lastResult: last, recentResults: recent,
      flags: { invertFiveElements: Boolean(S.weekly?.invertFiveElements) }
    };
  }
  function getWeekly() {
    if (S.weekly) return S.weekly;
    if (typeof R.getWeeklyWaves !== 'function') return null;
    const dateKey = new Date().toISOString().slice(0, 10);
    S.weekly = guard('生成本周灵波公示', () => R.getWeeklyWaves(dateKey, C, makeRng('weekly')), null);
    return S.weekly;
  }
  function difficultyAccuracy(d) {
    const v = C.matchmaking?.difficultyLevels?.[d] ?? C.constants?.difficulty?.({ 切磋: 'practice', 进阶: 'advanced', 论道: 'lundao' }[d]);
    return typeof v === 'number' ? v : ({ 切磋: 0.70, 进阶: 0.90, 论道: 1.00 }[d] ?? 0.90);
  }

  // ---------- 顶级渲染 ----------
  function renderTopbar() {
    if (!topbarEl) return;
    const profile = getProfile();
    const eco = getEconomy();
    const tickets = getTickets();
    topbarEl.innerHTML = `<div class="yx-brand">
        <span class="yx-seal">云墟</span>
        <span class="yx-title">《云墟仙战·擂台录》</span>
        <span class="yx-subtitle">玄金水墨 · 回合策略擂台</span>
      </div>
      <div class="yx-currencies">
        <div class="yx-cur" title="声望：PVE 产出，用于装备解锁/灵宠升级/加点重置/淬炼"><span>声望</span><b>${fmt(profile.reputation)}</b></div>
        <div class="yx-cur" title="竞技点：PVP 产出，仅兑换非数值奖励"><span>竞技点</span><b>${fmt(profile.arenaPoints)}</b></div>
        <div class="yx-cur" title="段位与段位胜点独立于竞技点"><span>段位</span><b>${esc(rankName(C, profile.rank))}</b><small>${fmt(profile.rankPoints)} 胜点</small></div>
        <div class="yx-cur" title="每周 5 张，Demo 阶段进入秘境不消耗"><span>挑战券</span><b>${fmt(tickets.count)}/${fmt(tickets.weeklyLimit)}</b></div>
      </div>
      <div class="yx-top-actions">
        <button class="yx-btn yx-btn-ghost" data-act="waves" title="每周三条灵波公示与 BP">周常灵波</button>
        <button class="yx-btn yx-btn-ghost" data-act="save-export">导出存档</button>
        <button class="yx-btn yx-btn-ghost" data-act="save-import">导入存档</button>
        <button class="yx-btn yx-btn-ghost yx-btn-danger" data-act="save-reset">重置存档</button>
      </div>
      <div class="yx-loading">${S.busy ? '处理中…' : ''}</div>`;
  }
  function renderNav() {
    return `<nav class="yx-nav" aria-label="主导航">${NAV_ITEMS.map(n =>
      `<button class="yx-nav-item ${S.view === n.id || (S.view === 'prebattle' && n.id === 'single') || (S.view === 'result' && n.id === 'menu') ? 'is-active' : ''}" data-act="nav" data-view="${n.id}">
        <b>${n.label}</b><small>${n.sub}</small></button>`).join('')}
      <div class="yx-nav-foot">protoVersion ${esc(PROTO_VERSION)}<br>纯 DOM · 无外部素材</div>
    </nav>`;
  }
  function render() {
    if (!shellEl || !stageEl) return;
    renderTopbar();
    shellEl.dataset.view = S.view;
    stopPump();
    destroySubViews();
    if (S.view === 'battle') {
      stageEl.innerHTML = `<div class="yx-stage-full" id="yx-battle-stage">
        <div class="yx-battle-hud" id="yx-battle-hud"></div>
        <div class="yx-battle-mount" id="yx-battle-mount"></div>
      </div>`;
      mountBattleView();
      updateBattleHud();
      return;
    }
    stageEl.innerHTML = `${renderNav()}<main class="yx-main">${renderStage()}</main>`;
    if (S.view === 'team') mountTeamBuilder();
    if (S.view === 'pvp') { updatePvpQueueInfo(); updatePvpStatus(); if (S.pvp?.battleId && !S.battleView) mountPvpBattleView(); }
    if (S.view === 'replay') mountReplayView();
  }
  function renderStage() {
    try {
      switch (S.view) {
        case 'menu': return renderMenu();
        case 'team': return renderTeam();
        case 'single': return renderSingleSetup();
        case 'prebattle': return renderPrebattle();
        case 'result': return renderResult();
        case 'pvp': return renderPvp();
        case 'sandbox': return renderSandbox();
        case 'waves': return renderWaves();
        case 'economy': return renderEconomy();
        case 'replay': return renderReplay();
        default: return renderMenu();
      }
    } catch (err) {
      const msg = fail('渲染页面', err);
      return `<section class="yx-card yx-error-card"><h2>页面渲染遇到问题</h2>
        <p>${esc(msg)}</p>
        <button class="yx-btn yx-btn-gold" data-act="nav" data-view="menu">返回主菜单</button></section>`;
    }
  }
  function cleanupPvp() {
    if (!S.pvp) return;
    if (pvpTimer) { clearInterval(pvpTimer); pvpTimer = null; }
    if (!S.pvp.finalized && S.pvp.battleId) sendPvp('DISCONNECT', {});
    S.pvp = null;
  }
  function go(view) {
    if (S.pvp && view !== 'pvp' && view !== 'result') cleanupPvp();
    S.view = view;
    render();
  }

  // ---------- 主菜单 ----------
  function renderMenu() {
    const profile = getProfile();
    const eco = getEconomy();
    const weekly = getWeekly();
    const tickets = getTickets();
    const lb = S.lastBattle || profile.lastBattle;
    const dHtml = DIFFICULTIES.map(d => `<button class="yx-diff ${S.difficulty === d ? 'is-active' : ''}" data-act="difficulty" data-difficulty="${d}">
      <b>${d}</b><small>AI 决策准确率 ${pct(difficultyAccuracy(d), 0)}</small></button>`).join('');
    return `<section class="yx-hero">
      <div class="yx-hero-inner">
        <h1>云墟仙战 · 擂台录</h1>
        <p>五人五宠列阵，五行相生相克；配队 → 对阵 → 结算 → 养成，循环往复。所有机制、数值、概率与公式均在配队面板或战斗日志公开。</p>
        <div class="yx-hero-stats">
          <span>段位 ${esc(rankName(C, profile.rank))}</span><span>声望 ${fmt(profile.reputation)}</span>
          <span>竞技点 ${fmt(profile.arenaPoints)}</span><span>挑战券 ${fmt(tickets.count)}/${fmt(tickets.weeklyLimit)}</span>
        </div>
      </div>
    </section>
    <div class="yx-menu-grid">
      <article class="yx-card yx-menu-card">
        <div class="yx-card-tag">核心循环 · 单人</div><h2>单人擂台</h2>
        <p>按动态画像生成战力相近对手，阵容与五行战前全公开；难度仅改 AI 决策准确率，不改任何数值。</p>
        <div class="yx-diff-row">${dHtml}</div>
        <div class="yx-note">切磋 70% / 进阶 90% / 论道 100% 且集火协同；误差 ±3%（五行冲突放宽 ±5%）。</div>
        <div class="yx-card-actions"><button class="yx-btn yx-btn-gold" data-act="single-start">开始单人擂台</button><button class="yx-btn" data-act="nav" data-view="team">先去配队</button></div>
      </article>
      <article class="yx-card yx-menu-card">
        <div class="yx-card-tag">服务端权威 · 7.4/7.5</div><h2>实时 PVP 匹配</h2>
        <p>本机服务端权威模拟对手，完整实现 seq 去重、stateVersion 单调广播、交互挂起 10 秒、30 秒重连补增量；master_seed 绝不下发客户端。</p>
        <div class="yx-note">队列展示等待秒数 / 队列人数 / 双方有效战力差 / 先后手 / 可接受战力差，可随时取消。</div>
        <div class="yx-card-actions"><button class="yx-btn yx-btn-jade" data-act="pvp-start">进入 PVP 匹配</button></div>
      </article>
      <article class="yx-card yx-menu-card">
        <div class="yx-card-tag">独立 PVE · 7.1</div><h2>云墟秘境</h2>
        <p>5 层闯关：普通/精英/事件/休息/Boss 选房，战斗层 3 选 1 祝福，事件房 2 选 1，掉落归档；祝福仅本局生效。</p>
        <div class="yx-note">Demo 阶段不消耗挑战券（本周剩余 ${fmt(tickets.count)}/${fmt(tickets.weeklyLimit)}）；Boss 2.6 系数覆盖层级系数并含两阶段。</div>
        <div class="yx-card-actions"><button class="yx-btn yx-btn-gold" data-act="sandbox-start">进入秘境</button></div>
      </article>
      <article class="yx-card yx-menu-card">
        <div class="yx-card-tag">周常 · 7.2/7.3</div><h2>灵波动荡与征召 BP</h2>
        <p>${weekly ? `本周 ${esc(weekly.weekKey)}：${esc(weekly.p?.code)}「${esc(weekly.p?.name)}」／${esc(weekly.c?.code)}「${esc(weekly.c?.name)}」／${esc(weekly.l?.code)}「${esc(weekly.l?.name)}」` : '周常灵波公示待加载'}</p>
        <div class="yx-note">每周三条按 P → C → L 结算；BP 双方轮流禁用 1 门派，再依次选 5 名角色。</div>
        <div class="yx-card-actions"><button class="yx-btn" data-act="nav" data-view="waves">查看公示与 BP</button><button class="yx-btn yx-btn-gold" data-act="wave-start">本周灵波对战</button></div>
      </article>
      <article class="yx-card yx-menu-card">
        <div class="yx-card-tag">养成 · 6.1/6.2</div><h2>养成经济</h2>
        <p>声望解锁装备品质、升灵宠、重置加点与淬炼预览；竞技点兑换外观、限定法宝外观、灵宠皮肤与挑战券。</p>
        <div class="yx-note">已解锁：${esc((eco.qualityUnlockNames || []).join('、') || '凡品')}；灵宠 30 点自由加点上限不变。</div>
        <div class="yx-card-actions"><button class="yx-btn yx-btn-jade" data-act="nav" data-view="economy">进入养成经济</button></div>
      </article>
      <article class="yx-card yx-menu-card">
        <div class="yx-card-tag">可回溯 · 5.1/5</div><h2>战报回放</h2>
        <p>${lb ? `上一战：${esc(lb.outcome === 'WIN' ? '胜' : lb.outcome === 'LOSE' ? '负' : '平')} · 第 ${fmt(lb.rounds)} 回合 · MVP ${esc(lb.mvp?.name || '暂无')}` : '暂无战报，完成一场对战后即可同源回放。'}</p>
        <div class="yx-note">lastBattle 与 events[] 同源自 state.log；实时日志与回放共享同一数据源，支持逐项算式展开。</div>
        <div class="yx-card-actions"><button class="yx-btn" data-act="nav" data-view="replay">打开战报回放</button></div>
      </article>
    </div>`;
  }

  // ---------- 配队 ----------
  function renderTeam() {
    return `<section class="yx-card yx-panel">
      <div class="yx-panel-head"><div><h2>配队面板</h2><p>五人物 + 五灵宠 + 四药瓶，5 预设槽（单人/PVP 独立命名）；非法构筑将阻止切换并高亮原因。</p></div>
        <div class="yx-panel-actions"><button class="yx-btn yx-btn-gold" data-act="single-start">开始单人擂台</button>
        <button class="yx-btn yx-btn-jade" data-act="pvp-start">进入 PVP 匹配</button>
        <button class="yx-btn" data-act="nav" data-view="menu">返回主菜单</button></div>
      </div>
      <div id="yx-team-mount" class="yx-team-mount"><div class="yx-placeholder">正在载入配队面板…</div></div>
    </section>`;
  }
  function mountTeamBuilder() {
    const mount = stageEl?.querySelector('#yx-team-mount');
    if (!mount) return;
    if (typeof createTeamBuilder !== 'function') {
      mount.innerHTML = `<div class="yx-placeholder">配队组件 M23 未注入，以下为本局当前构筑摘要：</div>${renderBuildBrief()}`;
      return;
    }
    guard('初始化配队组件', () => {
      S.teamBuilder = createTeamBuilder({
        mount, cfg: C, progression,
        derive: R.derive || {},
        onStart: (mode, build) => {
          if (isObj(build)) S.build = clone(build);
          const m = String(mode || '').toLowerCase();
          if (m.includes('pvp')) go('pvp');
          else if (m.includes('sandbox') || m.includes('秘境')) startSandbox();
          else if (m.includes('wave') || m.includes('灵波')) go('waves');
          else startSingle();
        },
        onToast: (msg, kind) => toast(msg, kind)
      });
      if (S.build && typeof S.teamBuilder.render === 'function') S.teamBuilder.render(clone(S.build));
    });
  }
  function renderBuildBrief() {
    const b = S.build || getActiveBuild('single') || {};
    const pw = getBuildPower(b);
    return `<div class="yx-brief">
      <div>当前构筑：<b>${esc(b.name || '默认预设')}</b> · 显示战力 ${fmt(pw.power)} · 有效战力 ${fmt(pw.effectivePower)}（加成 ${pct(pw.bonusApplied)} / 上限 ${pct(pw.bonusCap)}）</div>
      <div>人物 ${(b.heroSlots || []).map(h => esc(h.name)).join('、')}｜灵宠 ${(b.petSlots || []).map(p => esc(p.name)).join('、')}</div>
      <div class="yx-note">加成来源：${esc((pw.breakdown || []).filter(x => x.group === 'bonus' && num(x.value) > 0).map(x => `${x.name} +${pct(x.value)}`).join('；') || '无')}</div>
    </div>`;
  }
  function currentBuild(mode = 'single') {
    let b = null;
    if (typeof S.teamBuilder?.getBuild === 'function') b = guard('读取配队构筑', () => S.teamBuilder.getBuild(), null);
    if (!isObj(b)) b = getActiveBuild(mode);
    if (isObj(b)) S.build = clone(b);
    return S.build;
  }

  // ---------- 单人 / 灵波 ----------
  function renderSingleSetup() {
    const b = currentBuild('single');
    if (!b) return `<section class="yx-card"><h2>暂无可用构筑</h2><p>请先前往配队页保存合法预设。</p><button class="yx-btn yx-btn-gold" data-act="nav" data-view="team">前往配队</button></section>`;
    const pw = getBuildPower(b);
    const weekly = getWeekly();
    return `<section class="yx-card yx-panel">
      <div class="yx-panel-head"><div><h2>单人擂台 · 战前设置</h2><p>难度只改 AI 决策准确率，不改任何数值；对手阵容与五行在战前完整公示。</p></div>
        <button class="yx-btn" data-act="nav" data-view="menu">返回主菜单</button></div>
      <h3>选择难度</h3>
      <div class="yx-diff-row">${DIFFICULTIES.map(d => `<button class="yx-diff ${S.difficulty === d ? 'is-active' : ''}" data-act="difficulty" data-difficulty="${d}">
        <b>${d}</b><small>AI 决策准确率 ${pct(difficultyAccuracy(d), 0)}${d === '论道' ? ' · 集火协同' : ''}</small></button>`).join('')}</div>
      <div class="yx-grid-2">
        <div>${renderBuildBrief()}</div>
        <div class="yx-card yx-inner-card"><h3>本周灵波（战前公示）</h3>
          <p>${weekly ? `正向 ${esc(weekly.p.code)}「${esc(weekly.p.name)}」／混乱 ${esc(weekly.c.code)}「${esc(weekly.c.name)}」／限定 ${esc(weekly.l.code)}「${esc(weekly.l.name)}」` : '未启用'}</p>
          <p class="yx-note">五行克制反转：${weekly?.invertFiveElements ? '是（生成端与战斗端共用 flags.invertFiveElements）' : '否'}</p>
          <button class="yx-btn yx-btn-gold" data-act="single-start">生成对手并公示阵容</button>
        </div>
      </div>
    </section>`;
  }
  function startSingle() {
    const build = currentBuild('single');
    if (!build) { go('team'); return; }
    setBusy(true, '正在生成对手…');
    try {
      const battleId = newId('S');
      const masterSeed = newId('seed');
      const rngOpp = makeRng(masterSeed, `opp-${battleId}`);
      if (typeof R.generateOpponent !== 'function') throw new Error('对手生成器 generateOpponent 不可用');
      const enemy = R.generateOpponent(clone(build), buildProfileForOpponent(build), C, rngOpp);
      const weekly = getWeekly();
      launchBattle({
        kind: 'SINGLE', buildA: clone(build), buildB: enemy, masterSeed, battleId,
        difficulty: S.difficulty, waveConfig: weekly?.waveConfig || null,
        extraMeta: { invertFiveElements: Boolean(weekly?.invertFiveElements) }
      });
    } catch (err) { fail('生成单人对手', err); }
    finally { setBusy(false); }
  }
  function startWaveBattle() {
    const build = currentBuild('single');
    if (!build) { go('team'); return; }
    const weekly = getWeekly();
    if (!weekly?.waveConfig) { toast('本周灵波配置不可用，无法进入灵波对战', 'warn'); return; }
    setBusy(true, '正在接入本周灵波…');
    try {
      const battleId = newId('W');
      const masterSeed = newId('seed');
      const rngOpp = makeRng(masterSeed, `opp-${battleId}`);
      const enemy = R.generateOpponent(clone(build), buildProfileForOpponent(build), C, rngOpp);
      launchBattle({
        kind: 'WAVE', buildA: clone(build), buildB: enemy, masterSeed, battleId,
        difficulty: S.difficulty, waveConfig: weekly.waveConfig,
        extraMeta: { weeklyCodes: weekly.waveConfig.codes, weekKey: weekly.weekKey }
      });
    } catch (err) { fail('进入灵波对战', err); }
    finally { setBusy(false); }
  }
  /** 仅对注入 cfg 做浅拷贝调整每回合 MP 回复，绝不修改原始配置或内核 */
  function battleCfgWith(extraMpPerRound = 0) {
    const add = num(extraMpPerRound);
    if (!add || !C.constants?.rp?.mp) return C;
    return {
      ...C,
      constants: {
        ...C.constants,
        rp: {
          ...C.constants.rp,
          mp: { ...C.constants.rp.mp, perRoundRegen: num(C.constants.rp.mp.perRoundRegen, 10) + add }
        }
      }
    };
  }
  function launchBattle({ kind, buildA, buildB, masterSeed, battleId, difficulty = '进阶', waveConfig = null, sandboxCtx = null, extraMeta = {} }) {
    if (typeof BattleSessionCtor !== 'function') throw new Error('BattleSession 不可用，无法开战');
    const extraMp = kind === 'WAVE'
      ? num(waveConfig?.settlement?.effective?.extraMpPerRound)
      : 0;
    const session = new BattleSessionCtor({
      cfg: battleCfgWith(extraMp), buildA, buildB, masterSeed, battleId,
      mode: kind === 'WAVE' ? 'SINGLE' : kind,
      difficulty, waveConfig
    });
    const state = session.start();
    if (kind === 'SANDBOX' && sandboxCtx) applySandboxToSession(session, sandboxCtx);
    const B = {
      kind, session, state, difficulty, waveConfig, sandboxCtx, buildA, buildB,
      extraMeta, lastVersion: 0, autoPilot: false, manualCommand: null,
      interactDeadline: null, running: false, finalized: false, startedAt: nowMs(),
      speed: 1, playerSide: 'A'
    };
    S.activeBattle = B;
    S.view = 'prebattle';
    render();
  }

  /** 应用秘境层级系数、房间敌方单位、祝福与事件本局增益（全部在战前公示并写入日志） */
  function applySandboxToSession(session, ctx) {
    const s = session.state;
    const room = ctx.room;
    const waveCfg = ctx.waveConfig;
    const ally = s.units.filter(u => u.side === 'A');
    const enemies = clone(room?.enemyUnits || []).map(u => ({ ...u, side: 'B' }));
    if (!enemies.length) throw new Error('秘境房间缺少敌方单位');
    applyBlessingsToUnits(ally, waveCfg);
    s.units = stableGroupOrder([...ally, ...enemies]);
    // 房间敌方单位列表与原 B 方队列 ID 不同，须按内核编排重建行动队列，否则队列指向已不存在单位
    s.queue = [];
    if (typeof R.buildActionQueue === 'function') {
      guard('重建秘境行动队列', () => R.buildActionQueue(s, C, session.rng));
    }
    if (!Array.isArray(s.queue) || !s.queue.length) {
      s.queue = stableGroupOrder(s.units).map(u => u.id);
    }
    s.waveConfig = waveCfg;
    s.buildSnapshots = Object.fromEntries(s.units.map(u => [u.id, {
      id: u.id, side: u.side, kind: u.kind, name: u.name, sectId: u.sectId,
      element: u.element, hp: u.maxHp, mp: u.maxMp, speed: u.speed,
      skillIds: [...(u.skillIds || [])], artifactId: u.artifactId || null
    }]));
    s.flags.sandboxFloor = room?.floor ?? waveCfg?.floor ?? 1;
    s.flags.sandboxRoomType = room?.type || null;
    s.flags.sandboxBlessings = (waveCfg?.blessings || []).map(b => `${b.name}×${b.stacks}`);
    try {
      session.services?.emit?.('LOG', {
        source: 'SANDBOX_ROOM',
        floor: room?.floor,
        roomType: room?.type,
        enemyCount: enemies.length,
        enemyRoster: (room?.enemyRoster || []).map(r => ({ id: r.id, name: r.name, coef: r.hpAtkDefCoef, bossCoef: r.bossCoef, isBoss: r.isBoss, isElite: r.isElite })),
        blessings: s.flags.sandboxBlessings,
        runEffects: waveCfg?.runEffects || {},
        text: `秘境第 ${room?.floor} 层「${room?.type}」：敌方 ${enemies.length} 单位，层级气血/攻防系数 ${room?.coefficients?.hpAtkDefCoef}，速度系数 ${room?.coefficients?.speedCoef}，AI 决策准确率 ${pct(room?.aiAccuracy?.value)}；祝福仅本局生效`
      });
    } catch { /* 日志失败不阻断战斗 */ }
  }
  function applyBlessingsToUnits(units, waveCfg) {
    const blessings = Array.isArray(waveCfg?.blessings) ? waveCfg.blessings : [];
    const effects = waveCfg?.runEffects || {};
    for (const b of blessings) {
      const p = b.params || {};
      const stacks = num(b.stacks, 1);
      for (const u of units) {
        if (b.category === 'MP' && p.maxMpBonusPerStack != null) {
          const bonus = Math.min(num(p.cap, 60), num(p.maxMpBonusPerStack) * stacks);
          u.maxMp = num(u.maxMp) + bonus;
          u.mp = Math.min(u.maxMp, num(u.mp) + Math.min(num(p.cap, 60), num(p.immediateMpRestorePerStack) * stacks));
        }
        if (p.initialRpPerStack != null) u.rp = Math.min(num(u.maxRp, 200), num(u.rp) + Math.min(num(p.cap, 60), num(p.initialRpPerStack) * stacks));
        if (p.critRatePerStack != null) u.critRate = num(u.critRate, 0.05) + Math.min(num(p.cap, 0.3), num(p.critRatePerStack) * stacks);
        if (p.speedBonusPerStack != null) u.speed = Math.round(num(u.speed) * (1 + Math.min(num(p.cap, 0.3), num(p.speedBonusPerStack) * stacks)));
        if (p.shieldRatioPerStack != null) {
          const ratio = Math.min(num(p.cap, 0.3), num(p.shieldRatioPerStack) * stacks);
          u.shield = { amount: Math.round(num(u.maxHp) * ratio), turns: 3, sourceId: b.id };
        }
      }
    }
    for (const u of units) {
      if (num(effects.attackBonus) > 0) {
        u.atkPhys = Math.round(num(u.atkPhys) * (1 + num(effects.attackBonus)));
        u.atkMag = Math.round(num(u.atkMag) * (1 + num(effects.attackBonus)));
      }
      if (num(effects.speedBonus) > 0) u.speed = Math.round(num(u.speed) * (1 + num(effects.speedBonus)));
    }
  }

  function renderPrebattle() {
    const B = S.activeBattle;
    if (!B?.state) { go('menu'); return ''; }
    const s = B.state;
    const head = s.queue?.[0] || null;
    const firstSide = head ? head[0] : '—';
    const ownPw = getBuildPower(B.buildA);
    const oppPw = B.buildB?.publicInfo?.power || getBuildPower(B.buildB);
    const info = B.buildB?.publicInfo;
    const lineupRow = u => `<div class="yx-lineup-item"><b>${esc(u.name || sectName(C, u.sectId))}</b>
      <small>${esc(elName(u.element))} · ${esc(u.kind === 'PET' ? '灵宠' : sectName(C, u.sectId))}${u.isBoss ? ' · BOSS' : ''}${u.isElite ? ' · 精英' : ''}</small></div>`;
    const allyUnits = s.units.filter(u => u.side === 'A').map(u => ({ name: u.name, element: u.element, sectId: u.sectId, kind: u.kind }));
    const enemyUnits = s.units.filter(u => u.side === 'B').map(u => ({ name: u.name, element: u.element, sectId: u.sectId, kind: u.kind, isBoss: u.isBoss, isElite: u.isElite }));
    const waveTags = (B.waveConfig?.codes || []).map(code => {
      const w = (B.waveConfig.waves || []).find(x => x.code === code);
      return `<span class="yx-tag">${esc(code)} ${esc(w?.name || '')}</span>`;
    }).join('');
    return `<section class="yx-card yx-panel">
      <div class="yx-panel-head"><div><h2>战前公示 · ${esc(B.kind === 'WAVE' ? '灵波动荡' : B.kind === 'SANDBOX' ? '云墟秘境' : B.kind === 'PVP' ? '实时 PVP' : '单人擂台')}</h2>
        <p>双方阵容、五行、有效战力与先后手完整公开；进入战斗后不可更换规则。</p></div>
        <button class="yx-btn" data-act="prebattle-back">返回</button></div>
      <div class="yx-grid-2 yx-pre-grid">
        <div class="yx-pre-side"><h3>我方（A）</h3>
          <div class="yx-powline">显示战力 <b>${fmt(ownPw.power)}</b> · 有效战力 <b class="yx-gold">${fmt(ownPw.effectivePower)}</b></div>
          <div class="yx-note">加成来源：${esc((ownPw.breakdown || []).filter(x => x.group === 'bonus' && num(x.value) > 0).map(x => `${x.name}+${pct(x.value)}`).join('；') || '无')}</div>
          <div class="yx-lineup">${allyUnits.map(lineupRow).join('')}</div>
        </div>
        <div class="yx-pre-side"><h3>对手（B）</h3>
          <div class="yx-powline">显示战力 <b>${fmt(oppPw?.displayPower ?? oppPw?.power)}</b> · 有效战力 <b class="yx-gold">${fmt(oppPw?.effectivePower)}</b></div>
          <div class="yx-note">${info ? `目标有效战力 ${fmt(info.power?.targetEffectivePower)} · 误差 ${pct(info.power?.error, 2)} · 五行克制均值 ${fmt(info.fiveElements?.counterCoefMean, 3)}（门槛 ${fmt(info.fiveElements?.meanMin, 2)}）` : '服务端模板构筑，资产归属已校验'}</div>
          <div class="yx-lineup">${enemyUnits.map(lineupRow).join('')}</div>
        </div>
      </div>
      <div class="yx-disclosure">
        <div><span>先后手</span><b>${firstSide === 'A' ? '我方先手' : firstSide === 'B' ? '对手先手' : '待定'}</b><small>仅影响初始状态，不影响延迟行动阶段速度升序</small></div>
        <div><span>难度</span><b>${esc(B.difficulty)}</b><small>AI 决策准确率 ${pct(difficultyAccuracy(B.difficulty), 0)}，不改数值</small></div>
        <div><span>战斗规模</span><b>${s.units.length} 单位</b><small>100 回合硬上限</small></div>
        <div><span>本周灵波</span><b>${waveTags || '无'}</b><small>${B.waveConfig?.flags?.invertFiveElements ? '五行克制反转已启用' : '常规五行克制'}</small></div>
      </div>
      <div class="yx-card-actions"><button class="yx-btn yx-btn-gold yx-btn-lg" data-act="battle-begin">开战</button></div>
    </section>`;
  }

  // ---------- 战斗 HUD / 驱动 ----------
  function mountBattleView() {
    const mount = stageEl?.querySelector('#yx-battle-mount');
    if (!mount || !S.activeBattle) return;
    const B = S.activeBattle;
    const opts = {
      mount, cfg: C,
      onCommand: cmd => handlePlayerCommand(cmd),
      onFinish: () => finalizeBattle(),
      onToast: (msg, kind) => toast(msg, kind)
    };
    if (typeof createBattleView === 'function') {
      guard('初始化战斗视图', () => {
        S.battleView = createBattleView(opts);
        if (!S.battleView || typeof S.battleView.applyEvents !== 'function') throw new Error('战斗视图无 applyEvents 接口');
        S.fallbackBattle = false;
      });
    }
    if (!S.battleView) {
      S.fallbackBattle = true;
      S.battleView = createFallbackBattleView(opts);
      toast('战斗视图 M24 未注入，已启用内置可玩视图与自动托管', 'warn');
    }
    guard('设置战斗倍速', () => S.battleView.setSpeed?.(B.speed));
    const initEvents = B.session.getEvents(0);
    B.lastVersion = Math.max(B.lastVersion, B.state.stateVersion);
    feedEvents(initEvents);
    B.running = true;
    pump();
  }
  function updateBattleHud() {
    const hud = stageEl?.querySelector('#yx-battle-hud');
    const B = S.activeBattle;
    if (!hud || !B) return;
    const s = B.state;
    const head = s.queue?.[0] || '—';
    const pending = (s.pendingInteractions || [])[0] || null;
    hud.innerHTML = `<div class="yx-hud-left"><b>${esc(B.kind === 'WAVE' ? '灵波动荡' : B.kind === 'SANDBOX' ? `云墟秘境·第${B.sandboxCtx?.room?.floor ?? 1}层` : B.kind === 'PVP' ? '实时 PVP' : '单人擂台')}</b>
      <span>第 ${fmt(s.round)} 回合</span><span>stateVersion ${fmt(s.stateVersion)}</span><span>行动 ${esc(head)}</span>
      ${pending ? `<span class="yx-hud-warn">交互挂起 ${fmt(Math.max(0, (B.interactDeadline || nowMs()) - nowMs()) / 1000, 1)}s</span>` : ''}</div>
      <div class="yx-hud-right">
        <button class="yx-btn yx-btn-sm ${B.autoPilot ? 'is-on' : ''}" data-act="toggle-auto">${B.autoPilot ? '托管：开' : '手动出令（点击技能/防御/药瓶）'}</button>
        <button class="yx-btn yx-btn-sm" data-act="speed" data-speed="1">1x</button>
        <button class="yx-btn yx-btn-sm" data-act="speed" data-speed="2">2x</button>
        <button class="yx-btn yx-btn-sm" data-act="battle-quit">退出本局</button>
      </div>`;
  }
  function feedEvents(events) {
    const B = S.activeBattle;
    if (!B || !Array.isArray(events) || !events.length) return;
    guard('提交战斗事件至视图', () => S.battleView?.applyEvents?.(clone(events)));
    guard('同步战斗快照', () => S.battleView?.setSnapshot?.(B.session.getSnapshot()));
    updateBattleHud();
    if (events.some(e => e.type === 'BATTLE_END') || B.state.result) finalizeBattle();
  }
  function decideFor(state, actor, difficulty = '进阶') {
    if (typeof R.decideCommand === 'function') {
      try {
        const cmd = R.decideCommand(state, actor, C, makeRng('client-ai', state.battleId || 'ai'), difficulty);
        if (isObj(cmd) && cmd.actorId) return cmd;
      } catch (err) { fail('自动托管决策', err); }
    }
    const enemies = (state.units || []).filter(u => u.side !== actor.side && u.status === 'STANDING');
    return { type: 'ACTION', actorId: actor.id, skillId: actor.skillIds?.[0] || null, targetIds: enemies[0] ? [enemies[0].id] : [], potionId: null };
  }
  function submitSingle(cmd) {
    const B = S.activeBattle;
    if (!B || B.finalized) return;
    const r = guard('提交战斗指令', () => B.session.submitCommand(cmd), null);
    if (!r) return;
    if (r.ok === false) toast(`指令未生效：${r.error}`, 'warn');
    B.lastVersion = B.state.stateVersion;
    if (Array.isArray(r.events) && r.events.length) feedEvents(r.events);
    else updateBattleHud();
  }
  function handlePlayerCommand(cmd) {
    const B = S.activeBattle;
    if (!B || B.finalized) return;
    if (B.kind === 'PVP') {
      handlePvpCommand(cmd);
      return;
    }
    if (!isObj(cmd)) return;
    if (cmd.type === 'AUTOPILOT') {
      B.autoPilot = !B.autoPilot;
      updateBattleHud();
      toast(`自动托管已${B.autoPilot ? '开启' : '关闭'}`, 'info');
      pump();
      return;
    }
    if (cmd.type === 'INTERACT_CHOICE' || cmd.type === 'INTERACT_TIMEOUT') {
      B.interactDeadline = null;
      submitSingle(cmd);
      return;
    }
    B.autoPilot = false;
    B.manualCommand = cmd;
    updateBattleHud();
    pump();
  }
  function pump() {
    if (pumpTimer) { clearTimeout(pumpTimer); pumpTimer = null; }
    const B = S.activeBattle;
    if (!B || !B.running || B.finalized || S.view !== 'battle') return;
    const delay = S.fallbackBattle
      ? Math.max(12, Math.round(35 / num(B.speed, 1)))
      : Math.max(40, Math.round(120 / num(B.speed, 1)));
    try {
      const s = B.state;
      if (s.result) { finalizeBattle(); return; }
      if (s.pendingInteractions?.length) {
        if (!B.interactDeadline) B.interactDeadline = nowMs() + num(s.pendingInteractions[0].timeoutSec, 10) * 1000;
        updateBattleHud();
        if (B.autoPilot || nowMs() >= B.interactDeadline) {
          const p = s.pendingInteractions[0];
          submitSingle(B.autoPilot
            ? { type: 'INTERACT_CHOICE', choice: p.legalTargets?.[0] || null, targetIds: p.legalTargets?.[0] ? [p.legalTargets[0]] : [] }
            : { type: 'INTERACT_TIMEOUT', choice: null });
        }
      } else {
        const head = s.queue?.[0] || null;
        const actor = head ? s.units.find(u => u.id === head) : null;
        if (actor && actor.status !== 'STANDING' && typeof B.session?._advance === 'function') {
          // 队列首位在轮到自己前已倒地/沉睡：按内核编排推进队列，不提交非法指令
          guard('跳过不可行动单位', () => B.session._advance());
          const fresh = B.session.getEvents(B.lastVersion);
          B.lastVersion = B.state.stateVersion;
          if (fresh.length) feedEvents(fresh);
        } else if (!actor && head && typeof B.session?._advance === 'function') {
          // 防御：队列中出现已不存在的单位 ID 时按内核编排清理，避免卡死
          guard('清理过期行动队列', () => B.session._advance());
          const fresh = B.session.getEvents(B.lastVersion);
          B.lastVersion = B.state.stateVersion;
          if (fresh.length) feedEvents(fresh);
        } else if (!actor) { /* 等待下一回合序列 */ }
        else if (actor.side === 'A') {
          if (B.manualCommand) { const c = B.manualCommand; B.manualCommand = null; submitSingle(c); }
          else if (B.autoPilot) submitSingle(decideFor(s, actor, B.difficulty));
        } else {
          // SINGLE 模式 B 方 AI 由 BattleSession._autoAdvance 自动补令
          if (typeof B.session._autoAdvance === 'function') {
            B.session._autoAdvance();
            const fresh = B.session.getEvents(B.lastVersion);
            B.lastVersion = s.stateVersion;
            if (fresh.length) feedEvents(fresh);
          } else {
            submitSingle({ type: 'ACTION', actorId: actor.id });
          }
        }
      }
    } catch (err) { fail('推进战斗队列', err); }
    pumpTimer = setTimeout(pump, delay);
  }

  // ---------- 结算与回放持久化 ----------
  function finalizeBattle() {
    const B = S.activeBattle;
    if (!B || B.finalized || !B.state?.result) return;
    B.finalized = true;
    B.running = false;
    if (pumpTimer) { clearTimeout(pumpTimer); pumpTimer = null; }
    setBusy(true, '正在结算战报…');
    try {
      if (typeof R.settleBattle !== 'function') throw new Error('结算模块 settleBattle 不可用');
      const profile = getProfile();
      const ownPw = getBuildPower(B.buildA).effectivePower;
      const oppPw = B.extraMeta?.opponentEffectivePower ?? B.buildB?.publicInfo?.power?.effectivePower ?? getBuildPower(B.buildB).effectivePower;
      const meta = {
        mode: B.kind === 'WAVE' ? 'WAVE' : B.kind,
        difficulty: B.difficulty,
        playerSide: B.playerSide || 'A',
        winner: B.state.result.winner,
        endReason: B.state.result.endReason,
        timestamp: nowMs(),
        durationSec: Math.round((nowMs() - B.startedAt) / 1000),
        ownEffectivePower: ownPw,
        opponentEffectivePower: B.extraMeta?.opponentEffectivePower || oppPw,
        rank: rankName(C, profile.rank),
        loseStreak: num(profile.loseStreak, 0),
        moraleBuff: Boolean(B.extraMeta?.moraleBuff),
        floor: B.sandboxCtx?.room?.floor,
        blessings: B.sandboxCtx ? (B.sandboxCtx.waveConfig?.blessings || []) : undefined
      };
      const settlement = R.settleBattle(B.state, C, meta);
      const report = typeof R.formatBattleReport === 'function'
        ? R.formatBattleReport(B.state, settlement)
        : { title: '战报', rows: [], mvpText: settlement?.mvp?.name || '暂无', highlights: settlement?.lastBattle?.highlights || [] };
      const timeline = typeof R.buildReplayTimeline === 'function'
        ? R.buildReplayTimeline(B.state)
        : { events: B.state.log || [], maxVersion: B.state.stateVersion, rounds: B.state.result.rounds };
      const rewards = settlement?.rewards || {};
      const lines = [];
      if (num(rewards.reputation)) lines.push(progression?.grant?.('reputation', rewards.reputation, `${B.kind} 战斗结算`)?.desc || `声望 ${rewards.reputation}`);
      if (num(rewards.arenaPoints)) lines.push(progression?.grant?.('arenaPoints', rewards.arenaPoints, 'PVP 竞技点产出')?.desc || `竞技点 ${rewards.arenaPoints}`);
      if (num(rewards.rankPoints)) lines.push(progression?.grant?.('rankPoints', rewards.rankPoints, 'PVP 段位胜点')?.desc || `段位胜点 ${rewards.rankPoints}`);
      if (B.kind === 'PVP') {
        const after = getProfile();
        const target = [...RANK_DEMO_THRESHOLDS].reverse().find(t => num(after.rankPoints) >= t.min);
        if (target && target.rank !== after.rank) {
          const r = progression?.grant?.('rank', target.rank, '段位胜点达到本地公示晋升阈值');
          if (r?.ok) lines.push(r.desc);
        }
      }
      appendHistory(settlement?.lastBattle?.outcome || 'ONGOING');
      persistLastBattle(settlement.lastBattle, B.state);
      S.lastResult = { settlement, report, timeline, rewardLines: lines, kind: B.kind };
      S.view = 'result';
      render();
      toast(`战斗结束：${settlement.lastBattle.outcome === 'WIN' ? '胜利' : settlement.lastBattle.outcome === 'LOSE' ? '落败' : '平局'}，战报已持久化`, 'success');
    } catch (err) {
      fail('结算战报', err);
      go('menu');
    } finally { setBusy(false); }
  }

  function renderFormulaLog(events) {
    const rows = (events || []).filter(e => ['SKILL', 'DAMAGE', 'HEAL', 'REACTION', 'REVIVE', 'INTERACT_RESOLVE', 'BATTLE_END'].includes(e.type));
    if (!rows.length) return '<div class="yx-note">本局暂无可展开的逐项算式日志。</div>';
    return `<div class="yx-formula-list">${rows.slice(0, 120).map(e => {
      const p = e.payload || {};
      const summary = e.type === 'SKILL'
        ? `[回合${e.round}] ${e.actorId || '系统'} → ${(e.targetIds || []).join('、')}：${p.skillName || p.skillId || '行动'}`
        : e.type === 'DAMAGE'
          ? `[回合${e.round}] ${e.actorId || '系统'} → ${p.unitId || p.targetId || (e.targetIds || []).join('、')}：造成 ${fmt(p.hpLoss ?? p.amount)} 伤害${p.crit ? '（暴击）' : ''}${num(p.absorbed) > 0 ? `（护盾吸收 ${fmt(p.absorbed)}）` : ''}`
          : e.type === 'HEAL'
            ? `[回合${e.round}] 治疗 ${fmt(p.hpDelta ?? p.amount)} → ${p.unitId || e.targetIds?.[0] || ''}`
            : `[回合${e.round}] ${e.type}${p.name ? '「' + p.name + '」' : ''}${p.reason ? '（' + p.reason + '）' : ''}`;
      const rolls = Array.isArray(e.rollLogs) ? e.rollLogs : [];
      const rollHtml = rolls.length ? `<div class="yx-rolls"><b>掷骰日志（roll ≤ threshold）</b>${rolls.map(r => `<div>${esc(r.stream || 'RNG')} · ${esc(r.phase || r.tag || '')} · 骰点 ${fmt(r.roll, 4)} ≤ 阈值 ${fmt(r.threshold, 4)} → ${esc(r.outcome || (r.hit ? '成功' : '失败'))}</div>`).join('')}</div>` : '<div class="yx-note">本事件无掷骰记录</div>';
      const detail = Object.entries(p).map(([k, v]) => `<div>${esc(k)}：${esc(typeof v === 'object' ? JSON.stringify(v) : v)}</div>`).join('');
      return `<details class="yx-formula-item"><summary>${esc(summary)} <span class="yx-tag">v${fmt(e.stateVersion)}</span></summary>
        <div class="yx-formula-body"><div><b>payload 逐项算式</b>${detail || '<div class="yx-note">无额外中间值</div>'}</div>${rollHtml}</div></details>`;
    }).join('')}</div>`;
  }
  function renderResult() {
    const res = S.lastResult;
    if (!res) return `<section class="yx-card"><h2>暂无结算数据</h2><button class="yx-btn yx-btn-gold" data-act="nav" data-view="menu">返回主菜单</button></section>`;
    const lb = res.settlement?.lastBattle || {};
    const report = res.report || {};
    const rewards = res.settlement?.rewards || {};
    const outcome = lb.outcome === 'WIN' ? '胜' : lb.outcome === 'LOSE' ? '负' : '平';
    const breakdown = rewards.breakdown || {};
    return `<section class="yx-card yx-panel">
      <div class="yx-panel-head"><div><h2 class="yx-result-title ${lb.outcome === 'WIN' ? 'is-win' : ''}">${outcome} · 第 ${fmt(lb.rounds)} 回合</h2>
        <p>${esc(report.title || '')} · 结束原因 ${esc(lb.endReasonText || lb.endReason || '—')}</p></div>
        <span class="yx-tag">${esc(lb.mode || res.kind)} · ${esc(lb.difficulty || '')}</span></div>
      <div class="yx-result-grid">
        <div class="yx-card yx-inner-card"><h3>MVP 与战报</h3><p class="yx-mvp">${esc(report.mvpText || 'MVP：暂无')}</p>
          <div class="yx-table-wrap"><table class="yx-table"><thead><tr><th>单位</th><th>伤害</th><th>治疗</th><th>承伤</th><th>命中/暴击</th><th>击倒/控制/复活</th></tr></thead>
          <tbody>${(report.rows || []).map(r => `<tr><td>${esc(r.side === 'A' ? '我方' : '对方')}·${esc(r.name)}</td><td>${fmt(r.damage)}</td><td>${fmt(r.heal)}</td><td>${fmt(r.taken)}</td><td>${fmt(r.hits)}/${fmt(r.crits)}</td><td>${fmt(r.knockdowns)}/${fmt(r.controls)}/${fmt(r.revives)}</td></tr>`).join('')}</tbody></table></div>
        </div>
        <div class="yx-card yx-inner-card"><h3>奖励明细与逐项算式</h3>
          <ul class="yx-reward-list">
            <li>声望：<b>${fmt(rewards.reputation)}</b> · ${esc(breakdown.reputation?.formula || '—')}</li>
            <li>竞技点：<b>${fmt(rewards.arenaPoints)}</b> · ${esc(breakdown.arenaPoints?.formula || 'PVP 产出按 2.2 公式')}</li>
            <li>段位胜点：<b>${fmt(rewards.rankPoints)}</b>（胜 +${fmt(breakdown.rankPoints?.win ?? 20)}／负 ${fmt(breakdown.rankPoints?.lose ?? -15)}）</li>
            <li>掉落：${esc((rewards.drops || []).map(d => d.name || d.text || d.type).join('、') || '无')}</li>
          </ul>
          <div class="yx-note">${esc((rewards.notes || []).join(' ｜ '))}</div>
          ${res.rewardLines?.length ? `<div class="yx-note">写回进度：${esc(res.rewardLines.join('；'))}</div>` : ''}
          <details><summary>逐项算式日志（默认折叠，可设常展开）</summary>${renderFormulaLog(res.timeline?.events)}</details>
        </div>
      </div>
      <div class="yx-card-actions">
        <button class="yx-btn yx-btn-gold" data-act="result-replay">一键回放</button>
        <button class="yx-btn yx-btn-jade" data-act="result-rematch">再战</button>
        ${res.kind === 'SANDBOX' && S.sandbox ? `<button class="yx-btn yx-btn-gold" data-act="sandbox-continue">领取祝福 / 继续下一层</button>` : ''}
        <button class="yx-btn" data-act="nav" data-view="team">返回配队</button>
        <button class="yx-btn yx-btn-ghost" data-act="nav" data-view="menu">主菜单</button>
      </div>
    </section>`;
  }
  function openReplay(timeline, meta = {}) {
    const t = timeline && Array.isArray(timeline.events)
      ? timeline
      : (S.replayArchive ? { events: S.replayArchive.events || [], maxVersion: (S.replayArchive.lastBattle?.stateVersion || 0), rounds: S.replayArchive.rounds || 0 } : { events: [], maxVersion: 0, rounds: 0 });
    if (!t.events.length) { toast('该战报缺少 events[]，无法进行同源回放', 'warn'); return; }
    S.replayData = { timeline: t, meta };
    S.view = 'replay';
    render();
  }
  function renderReplay() {
    const arc = S.replayArchive;
    const lb = arc?.lastBattle || S.lastBattle || getProfile().lastBattle;
    const replay = S.replayData?.timeline;
    return `<section class="yx-card yx-panel">
      <div class="yx-panel-head"><div><h2>战报回放</h2>
        <p>读取 lastBattle 与 events[] 同源回放；实时日志与回放共用 state.log，拖动进度条同步展开算式面板。</p></div>
        <button class="yx-btn yx-btn-ghost" data-act="nav" data-view="menu">返回主菜单</button></div>
      ${lb ? `<div class="yx-disclosure">
        <div><span>胜负</span><b>${esc(lb.outcome === 'WIN' ? '胜' : lb.outcome === 'LOSE' ? '负' : '平')}</b><small>${esc(lb.mode || '')}</small></div>
        <div><span>回合数</span><b>${fmt(lb.rounds)}</b><small>stateVersion ${fmt(lb.stateVersion)}</small></div>
        <div><span>MVP</span><b>${esc(lb.mvp?.name || '暂无')}</b><small>评分 ${fmt(lb.mvp?.score)}</small></div>
        <div><span>事件数</span><b>${fmt(arc?.events?.length || 0)}</b><small>${lb.stateHash ? 'stateHash ' + esc(String(lb.stateHash).slice(0, 12)) : '同源 events[]'}</small></div>
      </div>` : '<div class="yx-placeholder">暂无 lastBattle，请先完成一场对局。</div>'}
      <div class="yx-card-actions">
        <button class="yx-btn yx-btn-gold" data-act="replay-play" ${arc?.events?.length ? '' : 'disabled'}>一键回放（${fmt(arc?.events?.length || 0)} 条事件）</button>
        ${lb ? `<button class="yx-btn" data-act="replay-formula">查看逐项算式日志</button>` : ''}
      </div>
      ${replay ? `<div class="yx-replay-stage"><div class="yx-battle-hud"><span>回放中 · ${fmt(replay.events.length)} 条同源事件 · 最高版本 v${fmt(replay.maxVersion)}</span>
        <div><button class="yx-btn yx-btn-sm" data-act="speed" data-speed="1">1x</button><button class="yx-btn yx-btn-sm" data-act="speed" data-speed="2">2x</button>
        <button class="yx-btn yx-btn-sm" data-act="replay-restart">重播</button></div></div>
        <div class="yx-battle-mount" id="yx-battle-mount"></div>
        <div class="yx-replay-slider"><label for="yx-replay-range">同源进度条：第 <b id="yx-replay-pos">0</b> / ${fmt(replay.events.length)} 条事件</label>
          <input id="yx-replay-range" type="range" min="0" max="${fmt(replay.events.length)}" value="0"></div></div>` : ''}
      <details id="yx-replay-formula-box"><summary>逐项算式日志（来自 events[]）</summary>${renderFormulaLog(arc?.events || [])}</details>
    </section>`;
  }
  function mountReplayView() {
    if (!S.replayData?.timeline) return;
    const mount = stageEl?.querySelector('#yx-battle-mount');
    if (!mount) return;
    const opts = { mount, cfg: C, onCommand: () => {}, onFinish: () => {}, onToast: toast };
    if (typeof createBattleView === 'function') {
      guard('初始化回放视图', () => { S.battleView = createBattleView(opts); });
    }
    if (!S.battleView) S.battleView = createFallbackBattleView(opts);
    guard('载入回放时间线', () => S.battleView.showReplay?.(S.replayData.timeline));
    const range = stageEl?.querySelector('#yx-replay-range');
    const pos = stageEl?.querySelector('#yx-replay-pos');
    if (range) range.addEventListener('input', () => {
      const n = Math.floor(num(range.value));
      if (pos) pos.textContent = String(n);
      guard('拖动回放进度', () => S.battleView.showReplay?.({ ...S.replayData.timeline, events: S.replayData.timeline.events.slice(0, n) }));
    });
  }

  // ---------- 实时 PVP（7.4 / 7.5） ----------
  function sendPvp(type, payload = {}, side = 'client') {
    const P = S.pvp;
    if (!P?.server) return null;
    const req = side === 'bot'
      ? { msgId: newId('msg'), sessionId: P.botId, seq: ++P.botSeq, type, payload: { protoVersion: P.protoVersion, ...payload }, clientTs: nowMs() }
      : { msgId: newId('msg'), sessionId: P.sessionId, seq: ++P.seq, type, payload: { protoVersion: P.protoVersion, ...payload }, clientTs: nowMs() };
    return guard('发送 PVP 协议请求', () => P.server.handleRequest(req), null);
  }
  function applyPvpResponse(res) {
    const P = S.pvp;
    if (!res || !P) return;
    if (res.error) {
      toast(`服务端 ${res.error.code}：${res.error.message}`, res.error.code === 'INTERACT_TIMEOUT' ? 'warn' : 'error');
    }
    if (!Array.isArray(P.clientEvents)) P.clientEvents = [];
    const incoming = Array.isArray(res.events) ? res.events : [];
    const fresh = incoming.filter(e =>
      num(e.stateVersion) > P.clientVersion && !JSON.stringify(e).includes('masterSeed'));
    for (const e of fresh) {
      P.clientVersion = Math.max(P.clientVersion, num(e.stateVersion));
      P.clientEvents.push(clone(e));
    }
    if (fresh.length && S.view === 'pvp') {
      guard('渲染 PVP 增量事件', () => S.battleView?.applyEvents?.(fresh));
      const snap = res.snapshot || P.server?.getSession?.(P.battleId)?.snapshot;
      if (snap) guard('同步 PVP 快照', () => S.battleView?.setSnapshot?.(snap));
      updatePvpStatus();
    }
    if (res.snapshot && !fresh.length) guard('同步 PVP 快照', () => S.battleView?.setSnapshot?.(res.snapshot));
  }
  function startPvp() {
    const build = currentBuild('single');
    if (!build) { go('team'); return; }
    if (typeof R.createGateway !== 'function' || typeof R.createPvpServer !== 'function') {
      toast('PVP 网关或战斗服模块不可用，无法进入实时 PVP', 'error');
      return;
    }
    go('pvp');
    setBusy(true, '正在接入 PVP 服务端…');
    try {
      const profile = getProfile();
      const ownPw = getBuildPower(build);
      const protoVersion = C.matchmaking?.interactionAndProtocol?.protoVersion || PROTO_VERSION;
      const sessionId = newId('sess');
      const botId = newId('bot');
      const rng = makeRng('pvp-gw');
      const gateway = R.createGateway({ cfg: C, rng });
      const server = R.createPvpServer({ cfg: C, gateway });
      const oppBuild = R.generateOpponent
        ? R.generateOpponent(clone(build), buildProfileForOpponent(build), C, makeRng('pvp-bot'))
        : clone(build);
      const oppPw = getBuildPower(oppBuild);
      const bonusSources = (ownPw.breakdown || []).filter(x => x.group === 'bonus' && num(x.value) > 0)
        .map(x => ({ name: x.name, value: x.value, formula: x.formula }));
      const P = {
        sessionId, botId, gateway, server, protoVersion,
        seq: 0, botSeq: 0, clientVersion: 0, battleId: null, mySide: null,
        status: 'QUEUED', joinedAt: nowMs(), buildSnapshot: clone(build), oppBuild,
        ownPower: ownPw.effectivePower, oppPower: oppPw.effectivePower,
        bonusSources, matchInfo: null, disconnected: false, disconnectAt: null,
        autoPilot: false, finalized: false, manualCommand: null, interactChoiceSent: null,
        clientEvents: [], deltaCount: 0, queueSize: 1, acceptableDiff: 0.08, waitedSec: 0
      };
      S.pvp = P;
      render(); // S.pvp 赋值后须重建 PVP 工具栏与战斗挂载点
      // 注入匹配回调：masterSeed 仅转交 BattleSession 与服务端，不落客户端状态
      const rawPoll = gateway.poll.bind(gateway);
      gateway.poll = dt => {
        const out = rawPoll(dt);
        for (const m of out?.matches || []) onPvpMatch(m);
        return out;
      };
      applyPvpResponse(sendPvp('HELLO', {}));
      applyPvpResponse(sendPvp('JOIN_QUEUE', {
        id: sessionId, playerId: sessionId, effectivePower: ownPw.effectivePower, basePower: ownPw.power,
        powerBonusSources: bonusSources, rank: rankName(C, profile.rank),
        build: clone(build), profile
      }));
      applyPvpResponse(sendPvp('HELLO', {}, 'bot'));
      applyPvpResponse(sendPvp('JOIN_QUEUE', {
        id: botId, playerId: botId, effectivePower: oppPw.effectivePower, basePower: oppPw.power,
        powerBonusSources: [], rank: rankName(C, profile.rank),
        build: clone(oppBuild), profile: { rating: 0 }
      }, 'bot'));
      pvpTimer = setInterval(pvpTick, 180);
      toast(`已进入 PVP 队列：有效战力 ${fmt(ownPw.effectivePower)}（加成来源 ${bonusSources.length} 项）`, 'info');
      updatePvpPanel();
    } catch (err) { fail('进入 PVP 匹配', err); }
    finally { setBusy(false); }
  }
  function onPvpMatch(m) {
    const P = S.pvp;
    if (!P || P.battleId || !m) return;
    if (typeof BattleSessionCtor !== 'function') {
      toast('BattleSession 不可用，无法启动 PVP 服务端战斗', 'error');
      P.gateway?.cancel?.(P.sessionId);
      P.gateway?.cancel?.(P.botId);
      S.pvp = null;
      stopTimers();
      go('menu');
      return;
    }
    const myIsA = m.a?.playerId === P.sessionId || m.a?.id === P.sessionId;
    P.battleId = m.battleId;
    P.mySide = myIsA ? 'A' : 'B';
    P.clientVersion = 0;
    P.status = 'MATCHED';
    P.queueSize = 0; // 配对成功后队列已清空，避免残留排队人数
    const mine = myIsA ? m.a : m.b;
    const theirs = myIsA ? m.b : m.a;
    // 注意：不保存 m.masterSeed，直接转交 BattleSession 构造与服务端 addSession
    const session = new BattleSessionCtor({
      cfg: C,
      buildA: myIsA ? P.buildSnapshot : P.oppBuild,
      buildB: myIsA ? P.oppBuild : P.buildSnapshot,
      masterSeed: m.masterSeed,
      battleId: m.battleId,
      mode: 'PVP',
      difficulty: '进阶'
    });
    session.start();
    // 仅本机服务端持有权威 session 引用，用于按内核编排跳过不可行动单位；不下发任何客户端状态
    P.localSession = session;
    P.server.addSession({
      battleId: m.battleId, session,
      sessionIds: { A: myIsA ? P.sessionId : P.botId, B: myIsA ? P.botId : P.sessionId }
    });
    P.matchInfo = {
      ownEffectivePower: mine?.effectivePower ?? P.ownPower,
      opponentEffectivePower: theirs?.effectivePower ?? P.oppPower,
      powerDiff: mine?.powerDiff ?? 0,
      firstMoverSide: m.firstMoverSide || null,
      firstMoverIsMe: (m.firstMoverSide === P.mySide),
      tolerance: m.tolerance,
      reason: m.reason,
      crossRank: Boolean(m.crossRank),
      moraleBuff: Boolean(mine?.moraleBuff),
      losingStreakProtection: Boolean(mine?.losingStreakProtection),
      acceptableDiff: mine?.acceptablePowerDiff ?? P.acceptableDiff
    };
    // 战前公示：双方有效战力/差距/先后手（master_seed 不下发）
    toast(`PVP 配对成功：先后手 ${P.matchInfo.firstMoverIsMe ? '我方先手' : '对方先手'}，有效战力差 ${pct(P.matchInfo.powerDiff)}`, 'success');
    applyPvpResponse(sendPvp('HEARTBEAT', { battleId: m.battleId, lastVersion: 0, includeSnapshot: true }));
    if (S.view === 'pvp') render(); // 重建工具栏（含断线/重连）并挂载 PVP 战斗视图
  }
  function mountPvpBattleView() {
    const mount = stageEl?.querySelector('#yx-pvp-battle-mount');
    const P = S.pvp;
    if (!mount || !P?.battleId) return;
    const opts = {
      mount, cfg: C,
      onCommand: cmd => handlePvpCommand(cmd),
      onFinish: () => finalizePvp(),
      onToast: toast
    };
    if (typeof createBattleView === 'function') guard('初始化 PVP 战斗视图', () => { S.battleView = createBattleView(opts); });
    if (!S.battleView) S.battleView = createFallbackBattleView(opts);
    const res = sendPvp('HEARTBEAT', { battleId: P.battleId, lastVersion: P.clientVersion, includeSnapshot: true });
    applyPvpResponse(res);
    updatePvpPanel();
  }
  function pvpTick() {
    const P = S.pvp;
    if (!P) return;
    try {
      P.waitedSec = Math.max(0, (nowMs() - P.joinedAt) / 1000);
      // 服务端时钟与匹配网关须在排队阶段亦持续推进，否则队列永不收敛
      P.server.tick(180);
      const st = P.gateway.stats();
      P.queueSize = st.queueSize;
      const waiting = st.waiting?.find(w => w.playerId === P.sessionId);
      if (waiting) P.acceptableDiff = num(waiting.acceptablePowerDiff, P.acceptableDiff);
      if (!P.battleId) {
        const hb = sendPvp('HEARTBEAT', { lastVersion: P.clientVersion, includeSnapshot: false });
        applyPvpResponse(hb);
        if (S.view === 'pvp') updatePvpQueueInfo();
        else if (S.view !== 'result') updatePvpStatus();
        return;
      }
      if (P.finalized) return;
      if (S.view === 'pvp' && !S.battleView) mountPvpBattleView();
      const delta = sendPvp('HEARTBEAT', { battleId: P.battleId, lastVersion: P.clientVersion, includeSnapshot: true });
      applyPvpResponse(delta);
      if (P.disconnected) {
        if (P.disconnectAt && nowMs() - P.disconnectAt > 30000) {
          toast('断线超过 30 秒，服务端已按规则判负', 'error');
          finalizePvp();
        }
        updatePvpStatus();
        return;
      }
      // 按视图类型和倍速每 tick 推进多令：降级视图加速、注入 M24 时保留可观察节奏
      const maxActions = Math.max(1, Math.round((S.fallbackBattle ? 10 : 3) * num(P.speed, 1)));
      for (let i = 0; i < maxActions; i += 1) {
        const snap = P.server.getSession(P.battleId);
        if (snap?.result) { finalizePvp(); return; }
        const before = num(snap?.stateVersion, 0);
        pumpPvp(snap);
        const after = num(P.server.getSession(P.battleId)?.stateVersion, 0);
        if (after <= before || P.disconnected) break;
      }
      const last = sendPvp('HEARTBEAT', { battleId: P.battleId, lastVersion: P.clientVersion, includeSnapshot: true });
      applyPvpResponse(last);
      if (P.server.getSession?.(P.battleId)?.result) finalizePvp();
      updatePvpStatus();
    } catch (err) { fail('推进 PVP 同步', err); }
  }
  function pumpPvp(snap) {
    const P = S.pvp;
    let s = snap?.snapshot;
    if (!s || !P?.battleId) return;
    const interact = s.interact || null;
    if (interact) {
      if (interact.ownerSide === P.mySide) {
        if (P.interactChoiceSent === interact.id) return;
        if (P.autoPilot || num(interact.remainingMs) <= 3500) {
          const target = interact.legalTargets?.[0] || null;
          P.interactChoiceSent = interact.id;
          applyPvpResponse(sendPvp('INTERACT_CHOICE', {
            battleId: P.battleId, choice: target, targetIds: target ? [target] : [], abandon: !target
          }));
        } else {
          showPvpInteract(interact);
        }
      } else {
        // 服务端模拟对手的交互仲裁（同样经协议信封提交）
        const key = `bot:${interact.id}`;
        if (P.interactChoiceSent === key) return;
        P.interactChoiceSent = key;
        const target = interact.legalTargets?.[0] || null;
        applyPvpResponse(sendPvp('INTERACT_CHOICE', {
          battleId: P.battleId, choice: target, targetIds: target ? [target] : [], abandon: !target
        }, 'bot'));
      }
      return;
    }
    P.interactChoiceSent = null;
    let head = s.queue?.[0] || null;
    if (!head) return;
    let actor = (s.units || []).find(u => u.id === head);
    // 轮到该单位前若已倒地/沉睡，COMMAND 会被内核拒绝；按编排器推进队列后再出令
    let skipped = 0;
    while (actor && actor.status !== 'STANDING' && skipped++ < 20) {
      const sess = P.localSession;
      if (typeof sess?._advance !== 'function') return;
      guard('推进 PVP 行动队列', () => sess._advance());
      P.server.tick(0);
      const fresh = P.server.getSession(P.battleId);
      if (fresh?.result || fresh?.interact) return;
      const nextHead = fresh?.snapshot?.queue?.[0] || null;
      if (!nextHead || nextHead === head) return;
      head = nextHead;
      actor = (fresh.snapshot.units || []).find(u => u.id === head);
      s = fresh.snapshot;
    }
    if (!actor || actor.status !== 'STANDING') return;
    const isMyTurn = actor.side === P.mySide;
    if (isMyTurn && !P.autoPilot && !P.manualCommand) return;
    let cmd = null;
    if (isMyTurn && P.manualCommand) { cmd = P.manualCommand; P.manualCommand = null; }
    else cmd = decideFor(s, actor, '进阶');
    if (!cmd) return;
    // 客户端仅提交决策：出令方为本人时走客户端信封，否则由服务端模拟对手提交
    applyPvpResponse(sendPvp('SUBMIT_ACTION', { battleId: P.battleId, command: cmd }, isMyTurn ? 'client' : 'bot'));
    P.server.tick(0);
  }
  function handlePvpCommand(cmd) {
    const P = S.pvp;
    if (!P?.battleId || P.finalized) return;
    if (cmd?.type === 'AUTOPILOT') { P.autoPilot = !P.autoPilot; toast(`PVP 自动出令已${P.autoPilot ? '开启' : '关闭'}`, 'info'); updatePvpStatus(); return; }
    if (cmd?.type === 'INTERACT_CHOICE' || cmd?.type === 'INTERACT_TIMEOUT') {
      const choice = cmd.type === 'INTERACT_TIMEOUT' ? null : (cmd.choice ?? cmd.targetIds?.[0] ?? null);
      P.interactChoiceSent = null;
      applyPvpResponse(sendPvp('INTERACT_CHOICE', { battleId: P.battleId, choice, targetIds: choice ? [choice] : [], abandon: !choice }));
      return;
    }
    P.autoPilot = false;
    P.manualCommand = cmd;
  }
  function showPvpInteract(interact) {
    const box = stageEl?.querySelector('#yx-pvp-interact');
    if (!box) return;
    box.innerHTML = `<div class="yx-interact-card"><b>交互法宝「玄冰鉴」· 战斗时钟挂起</b>
      <div>合格目标：${esc((interact.legalTargets || []).join('、'))} · 剩余 ${fmt(Math.max(0, interact.remainingMs) / 1000, 1)} 秒（超时视为放弃，不判负）</div>
      <div>${(interact.legalTargets || []).map(t => `<button class="yx-btn yx-btn-gold yx-btn-sm" data-act="pvp-interact" data-target="${esc(t)}">冰封 ${esc(t)}</button>`).join('')}
      <button class="yx-btn yx-btn-sm" data-act="pvp-interact" data-target="abandon">放弃</button></div></div>`;
  }
  function finalizePvp() {
    const P = S.pvp;
    if (!P || P.finalized || !P.battleId) return;
    const info = P.server.getSession?.(P.battleId);
    const result = info?.result;
    if (!result) return;
    P.finalized = true;
    // 客户端仅持有服务端广播的增量 events[]（已剥离 master_seed），与实时日志同源
    const events = (P.clientEvents || []).length
      ? P.clientEvents
      : (info.snapshot?.log || []);
    const fakeState = {
      battleId: P.battleId,
      seed: null, masterSeed: null, // PVP 绝不下发 master_seed
      round: num(info.snapshot?.round),
      stateVersion: num(info.stateVersion),
      units: info.snapshot?.units || [],
      flags: { mode: 'PVP', difficulty: '进阶' },
      log: Array.isArray(events) && events.length
        ? events
        : (Array.from({ length: num(info.stateVersion) }, (_, i) => ({
          eventId: i + 1, type: 'LOG', stateVersion: i + 1, round: 0, actionSeq: 0, payload: { source: 'PVP_DELTA' }, rollLogs: []
        }))),
      result
    };
    P.extraMeta = {
      opponentEffectivePower: P.matchInfo?.opponentEffectivePower,
      moraleBuff: P.matchInfo?.moraleBuff
    };
    S.activeBattle = {
      kind: 'PVP', state: fakeState, difficulty: '进阶', playerSide: P.mySide,
      buildA: P.mySide === 'A' ? P.buildSnapshot : P.oppBuild,
      buildB: P.mySide === 'A' ? P.oppBuild : P.buildSnapshot,
      extraMeta: P.extraMeta, finalized: false, running: false
    };
    if (pvpTimer) { clearInterval(pvpTimer); pvpTimer = null; }
    finalizeBattle();
    // 只保留协议信息，丢弃服务端私密引用
    S.pvp = null;
  }
  function updatePvpPanel() {
    updatePvpQueueInfo();
    updatePvpStatus();
  }
  function updatePvpQueueInfo() {
    const box = stageEl?.querySelector('#yx-pvp-info');
    const P = S.pvp;
    if (!box || !P) return;
    box.innerHTML = `<div class="yx-pvp-metrics">
      <div><span>队列人数</span><b>${fmt(P.queueSize)}</b></div>
      <div><span>等待秒数</span><b>${fmt(P.waitedSec, 1)}s</b></div>
      <div><span>可接受战力差</span><b>${pct(P.acceptableDiff)}</b></div>
      <div><span>我方有效战力</span><b>${fmt(P.ownPower)}</b></div>
      <div><span>加成来源</span><b>${esc(P.bonusSources.map(x => x.name).join('、') || '无')}</b></div>
      <div><span>状态版本</span><b>v${fmt(P.clientVersion)}</b></div>
    </div>`;
  }
  function updatePvpStatus() {
    const bar = stageEl?.querySelector('#yx-pvp-status');
    const P = S.pvp;
    if (!bar || !P) return;
    const m = P.matchInfo;
    const snap = P.battleId ? P.server?.getSession?.(P.battleId) : null;
    bar.innerHTML = P.battleId
      ? `<div class="yx-pvp-metrics">
          <div><span>双方有效战力</span><b>我 ${fmt(m?.ownEffectivePower)} / 敌 ${fmt(m?.opponentEffectivePower)}</b></div>
          <div><span>战力差</span><b>${pct(m?.powerDiff || 0)}</b></div>
          <div><span>先后手</span><b>${m?.firstMoverIsMe ? '我方先手' : '对方先手'}</b></div>
          <div><span>协议</span><b>seq ${fmt(P.seq)} · stateVersion v${fmt(P.clientVersion)}</b></div>
          <div><span>master_seed</span><b class="yx-gold">仅驻留服务端（不下发）</b></div>
          <div><span>服务端状态</span><b>${esc(snap?.interact ? 'INTERACT_PENDING（挂起 10s）' : P.disconnected ? 'RECONNECTING（30s 窗口）' : 'ACTIVE')}</b></div>
        </div>`
      : '<div class="yx-note">正在匹配本机服务端模拟对手（同段位 ±8% 起，每 3 秒放宽 4%，上限 ±40%；15 秒后跨段；队列仅剩两人无视战力差）</div>';
  }
  function renderPvp() {
    const P = S.pvp;
    return `<section class="yx-card yx-panel">
      <div class="yx-panel-head"><div><h2>实时 PVP 匹配 · 服务端权威</h2>
        <p>本机服务端运行 BattleSession 裁定全部状态变化；客户端仅提交 Command 与渲染 events[]，master_seed 绝不下发。</p></div>
        <div class="yx-panel-actions"><button class="yx-btn yx-btn-gold" data-act="pvp-start">${P ? '重新匹配' : '开始匹配'}</button>
        <button class="yx-btn yx-btn-danger" data-act="pvp-cancel">取消匹配</button>
        <button class="yx-btn" data-act="nav" data-view="menu">返回主菜单</button></div></div>
      <div id="yx-pvp-info">${P ? '' : '<div class="yx-placeholder">点击「开始匹配」加入服务端队列；队列展示等待秒数、人数、有效战力差与可接受战力差。</div>'}</div>
      <div id="yx-pvp-status" class="yx-pvp-status"></div>
      ${P ? `<div class="yx-pvp-toolbar">
        <button class="yx-btn yx-btn-sm ${P.autoPilot ? 'is-on' : ''}" data-act="pvp-auto">${P.autoPilot ? '自动出令：开' : '手动出令（点击技能/防御/药瓶）'}</button>
        <button class="yx-btn yx-btn-sm" data-act="speed" data-speed="1">1x</button><button class="yx-btn yx-btn-sm" data-act="speed" data-speed="2">2x</button>
        ${P.battleId ? `<button class="yx-btn yx-btn-sm" data-act="pvp-disconnect">模拟断线</button><button class="yx-btn yx-btn-sm yx-btn-gold" data-act="pvp-reconnect">重连补增量</button>` : ''}
        <span class="yx-note">7.5 协议：ClientRequest(msgId/sessionId/seq/type/payload/clientTs) → ServerResponse(msgId/seq/stateVersion/events/serverTs)；seq 严格递增去重，仅渲染最新版本增量。</span>
      </div>` : ''}
      <div id="yx-pvp-interact"></div>
      <div id="yx-pvp-battle-mount" class="yx-pvp-battle-mount"></div>
    </section>`;
  }

  // ---------- 云墟秘境（7.1） ----------
  function startSandbox() {
    const build = currentBuild('single');
    if (!build) { go('team'); return; }
    if (typeof R.createSandboxRun !== 'function') { toast('秘境模块 createSandboxRun 不可用', 'error'); return; }
    const t = getTickets();
    setBusy(true, '正在开启云墟秘境…');
    try {
      const used = progression?.consumeTicket?.({ demo: true, weekKey: t.weekKey });
      if (used && used.ok === false) throw new Error(used.error);
      const run = R.createSandboxRun({ cfg: C, build: clone(build), rng: makeRng('sandbox'), demo: true });
      S.sandbox = { run, build: clone(build), lastResolve: null, finished: false, roomClosed: false };
      S.view = 'sandbox';
      render();
      toast(used?.desc || '已进入云墟秘境（Demo 不消耗挑战券）', 'success');
    } catch (err) { fail('进入云墟秘境', err); }
    finally { setBusy(false); }
  }
  function sandboxNextRoom() {
    const SB = S.sandbox;
    if (!SB) return;
    setBusy(true, '正在生成房间…');
    try {
      const room = SB.run.nextRoom();
      if (!room) {
        SB.finished = true;
        SB.roomClosed = true;
        SB.run.state.exit();
        toast('秘境 5 层已通关，本局祝福已清空', 'success');
      } else {
        SB.roomClosed = false;
        SB.lastResolve = null;
      }
      render();
    } catch (err) { fail('生成秘境房间', err); }
    finally { setBusy(false); }
  }
  function sandboxResolve(choice) {
    const SB = S.sandbox;
    if (!SB?.run?.room || SB.roomClosed) return;
    setBusy(true, '正在结算房间…');
    try {
      const room = SB.run.room;
      if (room.hasBattle) {
        // 战斗层：先选定 3 选 1 祝福并开战，战斗结束后统一 resolveRoom 归档祝福与掉落
        SB.pendingBattleChoice = { victory: true, blessingId: typeof choice === 'string' ? choice : null };
        startSandboxBattle(room);
        return;
      }
      SB.lastResolve = guard('结算秘境房间', () => SB.run.resolveRoom(choice), null);
      SB.roomClosed = true;
      render();
    } catch (err) { fail('结算秘境房间', err); }
    finally { setBusy(false); }
  }
  function startSandboxBattle(room) {
    const SB = S.sandbox;
    const battleId = newId('SB');
    const masterSeed = newId('seed');
    const waveCfg = SB.run.getWaveConfig();
    const extraMp = (waveCfg.blessings || []).reduce((s, b) => s + num(b.params?.extraMpPerRound), 0);
    try {
      const session = new BattleSessionCtor({
        cfg: battleCfgWith(extraMp), buildA: clone(SB.build), buildB: clone(room.enemyBuild || SB.build),
        masterSeed, battleId, mode: 'SANDBOX',
        difficulty: room.type === 'Boss' ? '论道' : room.type === '精英' ? '进阶' : '切磋',
        waveConfig: waveCfg
      });
      session.start();
      const ctx = { room, waveConfig: waveCfg };
      applySandboxToSession(session, ctx);
      const B = {
        kind: 'SANDBOX', session, state: session.state, difficulty: room.aiAccuracy?.value >= 1 ? '论道' : room.type === '精英' ? '进阶' : '切磋',
        waveConfig: waveCfg, sandboxCtx: ctx, buildA: clone(SB.build), buildB: clone(room.enemyBuild),
        extraMeta: { floor: room.floor }, lastVersion: 0, autoPilot: false, manualCommand: null,
        interactDeadline: null, running: false, finalized: false, startedAt: nowMs(), speed: 1, playerSide: 'A'
      };
      S.activeBattle = B;
      S.view = 'prebattle';
      render();
    } catch (err) { fail('开启秘境战斗', err); }
  }
  function sandboxAfterBattle(win) {
    const SB = S.sandbox;
    if (!SB) return;
    const room = SB.run.room;
    if (!room) { go('sandbox'); return; }
    const fallbackBlessing = room?.blessingChoices?.[0]?.id || null;
    const choice = {
      victory: Boolean(win),
      blessingId: SB.pendingBattleChoice?.blessingId || fallbackBlessing
    };
    try {
      SB.lastResolve = SB.run.resolveRoom(choice);
      SB.roomClosed = true;
      S.activeBattle = null;
      go('sandbox');
    } catch (err) { fail('归档秘境祝福与掉落', err); }
  }
  function renderSandbox() {
    const SB = S.sandbox;
    if (!SB) return `<section class="yx-card yx-panel"><div class="yx-panel-head"><h2>云墟秘境 · 5 层闯关</h2>
      <button class="yx-btn" data-act="nav" data-view="menu">返回主菜单</button></div>
      <p>消耗 1 张秘境挑战券（Demo 阶段不消耗）；普通/精英/事件/休息/Boss 选房，战斗层 3 选 1 祝福，事件房 2 选 1，掉落归档，祝福仅本局生效。</p>
      <button class="yx-btn yx-btn-gold" data-act="sandbox-start">进入秘境</button></section>`;
    const run = SB.run;
    const st = run.state;
    const room = st.room;
    const blessings = run.getBlessings?.() || st.blessingOrder.map(id => st.blessings[id]).filter(Boolean);
    const drops = run.getDrops?.() || [];
    const archiveHtml = `<div class="yx-grid-2">
      <div class="yx-card yx-inner-card"><h3>本局祝福（仅本局生效，退出清空）</h3>
        ${blessings.length ? `<ul>${blessings.map(b => `<li>${esc(b.name)} <small>×${fmt(b.stacks)} · ${esc(b.category)} · ${esc(b.effect || '')}</small></li>`).join('')}</ul>` : '<div class="yx-note">尚未选择祝福</div>'}
        <div class="yx-note">本局增益：攻击 +${pct(st.runEffects?.attackBonus)} · 速度 +${pct(st.runEffects?.speedBonus)} · 回复 MP ${fmt(st.playerMpRestore)}</div></div>
      <div class="yx-card yx-inner-card"><h3>掉落归档（秘境专属仅秘境掉落）</h3>
        ${drops.length ? `<ul>${drops.map(d => `<li>${esc(d.name || d.text || d.type)} <small>${esc(d.qualityName || d.category || '')} · 第${fmt(d.floor)}层</small></li>`).join('')}</ul>` : '<div class="yx-note">暂无掉落</div>'}</div>
    </div>`;
    let main = '';
    if (SB.finished || st.ended) {
      main = `<div class="yx-card yx-inner-card"><h3>秘境已结束</h3><p>共完成 ${fmt(st.completedLayers)} 层，获得 ${fmt(drops.length)} 件掉落归档；本局祝福已清空。</p>
        <button class="yx-btn yx-btn-gold" data-act="sandbox-again">再开一局</button><button class="yx-btn" data-act="nav" data-view="menu">返回主菜单</button></div>`;
    } else if (!room) {
      main = `<div class="yx-card yx-inner-card"><h3>准备进入第 ${fmt(st.currentLayer)} / ${fmt(st.floorLimit)} 层</h3>
        <p>第 1 层不出精英与休息房，第 5 层固定 Boss；层级系数逐层上升，Boss 本体 2.6 覆盖层级系数。</p>
        <button class="yx-btn yx-btn-gold" data-act="sandbox-next">选房 / 进入下一层</button></div>`;
    } else if (!SB.roomClosed) {
      const roster = (room.enemyRoster || []).map(r => `<span class="yx-tag">${esc(r.name)}·${esc(elName(r.element))}${r.isBoss ? '·BOSS(2.6)' : ''}${r.isElite ? '·精英(×1.3)' : ''}</span>`).join('');
      if (room.type === '事件') {
        main = `<div class="yx-card yx-inner-card"><h3>第 ${fmt(room.floor)} 层 · 事件房「${esc(room.event?.name || room.name)}」</h3>
          <p>${esc(room.event?.effect || '')}</p>
          <div class="yx-choice-row">${(room.eventChoices || []).map(o => `<button class="yx-choice" data-act="sandbox-choice" data-choice="${esc(o.key)}"><b>选项 ${esc(o.key)}</b><span>${esc(o.text || o.desc || '')}</span></button>`).join('')}</div></div>`;
      } else if (room.type === '休息') {
        main = `<div class="yx-card yx-inner-card"><h3>第 ${fmt(room.floor)} 层 · 休息房</h3>
          <p>全体回复 ${pct(room.restHeal?.healHpRatio)} 最大气血（本局限 1 次）。</p>
          <button class="yx-btn yx-btn-gold" data-act="sandbox-choice" data-choice="REST">休整并继续</button></div>`;
      } else {
        main = `<div class="yx-card yx-inner-card"><h3>第 ${fmt(room.floor)} 层 · ${esc(room.type)}房</h3>
          <div class="yx-note">层级气血/攻防系数 ×${fmt(room.coefficients?.hpAtkDefCoef, 2)} · 速度系数 ×${fmt(room.coefficients?.speedCoef, 2)} · 掉落：${esc(room.dropsPreview?.text || '')} · AI 准确率 ${pct(room.aiAccuracy?.value)}</div>
          <div class="yx-tag-row">${roster}</div>
          <h4>战前祝福 3 选 1（选定后进入战斗）</h4>
          <div class="yx-choice-row">${(room.blessingChoices || []).map(b => `<button class="yx-choice" data-act="sandbox-choice" data-choice="${esc(b.id)}"><b>${esc(b.name)} · ${esc(b.category)}</b><span>${esc(b.effect || b.desc || '')}</span><small>${b.stackable ? `可叠加，上限 ${fmt(b.stacksMax)}` : '不可叠加'} · 仅本局生效</small></button>`).join('')}</div></div>`;
      }
    } else {
      const r = SB.lastResolve;
      main = `<div class="yx-card yx-inner-card"><h3>第 ${fmt(r?.floor ?? st.currentLayer - 1)} 层结算</h3>
        <p>房间类型 ${esc(r?.roomType || '')} · 祝福 ${esc((r?.blessings || []).map(b => b.name).join('、') || '无')} · 回复 ${pct(r?.healed)} · 掉落 ${fmt((r?.drops || []).length)} 件</p>
        <button class="yx-btn yx-btn-gold" data-act="sandbox-next">进入第 ${fmt(st.currentLayer)} 层</button></div>`;
    }
    return `<section class="yx-card yx-panel">
      <div class="yx-panel-head"><div><h2>云墟秘境 · 第 ${fmt(st.currentLayer)} / ${fmt(st.floorLimit)} 层</h2>
        <p>挑战券 ${fmt(getTickets().count)}/${fmt(getTickets().weeklyLimit)}（Demo 不消耗）；祝福仅本局生效。</p></div>
        <button class="yx-btn yx-btn-ghost" data-act="sandbox-exit">退出秘境</button></div>
      ${main}${archiveHtml}
    </section>`;
  }

  // ---------- 灵波公示 / BP（7.2 / 7.3） ----------
  function renderWaves() {
    const w = getWeekly();
    const draft = S.draft?.state;
    const sectLabel = id => `${sectName(C, id)}(${id})`;
    const waveCard = x => x ? `<div class="yx-card yx-inner-card"><span class="yx-tag">${esc(x.category)} · ${esc(x.code)}</span>
      <h3>${esc(x.name)}</h3><p>${esc(x.effectText || x.effect || '')}</p><p class="yx-note">${esc(x.desc || '')}</p></div>` : '';
    return `<section class="yx-card yx-panel">
      <div class="yx-panel-head"><div><h2>灵波动荡与征召 BP</h2>
        <p>每周从正向/混乱/限定各随机 1 条（周日 24:00 轮换），匹配前公示，进入战斗后不可更换；按 P → C → L 顺序结算。</p></div>
        <button class="yx-btn yx-btn-gold" data-act="wave-start">进入本周灵波对战</button></div>
      ${w ? `<div class="yx-wave-head"><span>本周 ${esc(w.weekKey)}</span><span>五行克制反转：${w.invertFiveElements ? '是' : '否'}</span>
        <span>生效规则：${esc((w.waveConfig?.codes || []).join(' → '))}</span></div>
        <div class="yx-wave-grid">${waveCard(w.p)}${waveCard(w.c)}${waveCard(w.l)}</div>
        <details class="yx-disclosure-box"><summary>公示与冲突裁决全文（${fmt(w.desc?.length || 0)} 条）</summary>
          ${(w.desc || []).map(d => `<div>${esc(d)}</div>`).join('')}</details>` : '<div class="yx-placeholder">周常灵波公示暂不可用</div>'}
      <div class="yx-bp">
        <div class="yx-panel-head"><div><h3>7.3 PVP 征召 BP 演练</h3><p>双方轮流禁用 1 门派，再依次交替各选 5 名角色；禁用门派不可选。</p></div>
          <button class="yx-btn yx-btn-jade" data-act="draft-start">${draft ? '重新征召' : '开始征召 BP'}</button></div>
        ${draft ? `<div class="yx-bp-state">
          <div><b>阶段</b>：${draft.done ? '已完成' : draft.phase === 'BAN' ? '禁用门派' : '选择角色'} · 当前 ${esc(draft.turnSide === 'A' ? '甲方（我方）' : draft.turnSide === 'B' ? '乙方（对手）' : '无')}</div>
          <div class="yx-note">${esc(draft.prompt || '')}</div>
          <div><b>已禁用</b>：${esc((draft.banned || []).map(sectLabel).join('、') || '无')} ｜ <b>可选用</b>：${esc((draft.availableSects || []).map(sectLabel).join('、'))}</div>
          <div><b>甲方已选</b>：${esc((draft.picks?.A || []).map(sectName.bind(null, C)).join('、') || '无')} ｜ <b>乙方已选</b>：${esc((draft.picks?.B || []).map(sectName.bind(null, C)).join('、') || '无')}</div>
          ${!draft.done ? `<div class="yx-tag-row">${SECT_IDS.map(id => {
            const banned = draft.banned.includes(id);
            return `<button class="yx-btn yx-btn-sm ${banned ? 'is-disabled' : ''}" ${banned ? 'disabled' : ''} data-act="draft-${draft.phase === 'BAN' ? 'ban' : 'pick'}" data-sect="${id}">${draft.phase === 'BAN' ? '禁用' : '征召'} ${esc(sectName(C, id))}</button>`;
          }).join('')}</div>` : '<div class="yx-note">征召完成：已完成双方禁用与 5+5 征召。</div>'}
        </div>` : '<div class="yx-note">点击「开始征召 BP」进入禁用与选人流程。</div>'}
      </div>
    </section>`;
  }

  // ---------- 养成经济（6.1 / 6.2） ----------
  function renderEconomy() {
    const eco = getEconomy();
    const profile = getProfile();
    const build = S.build || getActiveBuild('single') || {};
    const qRows = eco.qualityUnlockPrices || [];
    const prices = eco.petLevelUp?.prices || [];
    const shop = eco.arenaShop?.items || [];
    const heroIdx = clamp(num(S.economyHeroIdx, 0), 0, Math.max(0, (build.heroSlots || []).length - 1));
    const eqSlotKeys = Object.keys(build.heroSlots?.[heroIdx]?.equipment || {});
    const eqSlot = S.economyEquipSlot || eqSlotKeys[0] || 'weapon';
    const equip = build.heroSlots?.[heroIdx]?.equipment?.[eqSlot] || null;
    const preview = S.reforgePreview;
    return `<section class="yx-card yx-panel">
      <div class="yx-panel-head"><div><h2>养成经济</h2>
        <p>声望（PVE）用于品质解锁、灵宠升级、加点重置、装备淬炼；竞技点（PVP）仅兑换非数值奖励；所有价格与算式公示。</p></div>
        <button class="yx-btn" data-act="nav" data-view="menu">返回主菜单</button></div>
      <div class="yx-grid-2">
        <div class="yx-card yx-inner-card"><h3>声望 · 装备品质解锁（6.1）</h3>
          <div class="yx-note">当前声望 ${fmt(profile.reputation)} · 已永久解锁：${esc((eco.qualityUnlockNames || []).join('、'))}</div>
          <div class="yx-row-list">${qRows.map(q => {
            const unlocked = (eco.qualityUnlocks || []).includes(q.quality);
            return `<div class="yx-row"><span>${esc(q.name)} <small>系数 ${fmt(q.qualityCoef, 1)} · 副词条 ${fmt(q.affixCount)}</small></span>
              <button class="yx-btn yx-btn-sm ${unlocked ? 'is-disabled' : 'yx-btn-gold'}" ${unlocked || num(q.price) === 0 ? 'disabled' : ''} data-act="buy-quality" data-quality="${esc(q.quality)}">${unlocked || num(q.price) === 0 ? '已解锁' : `${fmt(q.price)} 声望解锁`}</button></div>`;
          }).join('')}</div>
        </div>
        <div class="yx-card yx-inner-card"><h3>声望 · 灵宠升级（差异化成长）</h3>
          <div class="yx-note">升六维不增加 30 点自由加点上限，最高 ${fmt(eco.petLevelUp?.maxLevel)} 级。</div>
          <div class="yx-row-list">${(C.pets || []).map(p => {
            const lv = num(profile.petLevels?.[p.id], 1);
            const priceRow = prices.find(r => num(r.from) === lv);
            return `<div class="yx-row"><span>${esc(p.name)} <small>${esc(elName(p.element))} · 当前 ${fmt(lv)} 级</small></span>
              <button class="yx-btn yx-btn-sm ${!priceRow ? 'is-disabled' : 'yx-btn-gold'}" ${!priceRow ? 'disabled' : ''} data-act="pet-upgrade" data-pet="${esc(p.id)}">${priceRow ? `${fmt(priceRow.price)} 声望 → ${fmt(priceRow.to)} 级` : '已满级'}</button></div>`;
          }).join('')}</div>
        </div>
        <div class="yx-card yx-inner-card"><h3>声望 · 加点重置（首次免费）</h3>
          <p class="yx-note">人物 ${fmt(eco.attributeReset?.hero)} 声望/次、灵宠 ${fmt(eco.attributeReset?.pet)} 声望/次；各类型首次免费；重置后重新分配全部点数。</p>
          <div class="yx-inline-form">
            <label>模式 <select data-act="econ-set" data-key="resetMode"><option value="single" ${S.resetMode === 'pvp' ? '' : 'selected'}>单人预设</option><option value="pvp" ${S.resetMode === 'pvp' ? 'selected' : ''}>PVP 预设</option></select></label>
            <label>槽位 <input type="number" min="1" max="5" value="${fmt(S.resetSlot || 1)}" data-act="econ-set" data-key="resetSlot"></label>
            <label>类型 <select data-act="econ-set" data-key="resetKind"><option value="all">全部</option><option value="hero">人物</option><option value="pet">灵宠</option></select></label>
            <label>序号 <input type="number" min="0" max="4" value="${fmt(S.resetIdx || 0)}" data-act="econ-set" data-key="resetIdx"></label>
            <button class="yx-btn yx-btn-gold yx-btn-sm" data-act="reset-points">执行重置</button>
          </div>
        </div>
        <div class="yx-card yx-inner-card"><h3>声望 · 装备淬炼预览（确认后才扣声望）</h3>
          <div class="yx-inline-form">
            <label>人物 <select data-act="econ-set" data-key="econHeroIdx">${(build.heroSlots || []).map((h, i) => `<option value="${i}" ${i === heroIdx ? 'selected' : ''}>${esc(h.name)}</option>`).join('')}</select></label>
            <label>部位 <select data-act="econ-set" data-key="econEquipSlot">${eqSlotKeys.map(k => `<option value="${esc(k)}" ${k === eqSlot ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select></label>
            <label>锁定 <select data-act="econ-set" data-key="econLock"><option value="">不锁</option>${(equip?.affixes || []).map((a, i) => `<option value="${i}" ${String(S.econLock) === String(i) ? 'selected' : ''}>副词条 ${i + 1}（${esc(a.stat)}）</option>`).join('')}</select></label>
            <button class="yx-btn yx-btn-sm" data-act="reforge-preview">预览淬炼</button>
          </div>
          ${preview ? `<div class="yx-reforge"><div>${esc(preview.desc)}</div>
            <div>原评分 ${fmt(preview.before?.score, 2)} → 新评分 ${fmt(preview.after?.score, 2)} · ${esc(preview.priceFormula)}</div>
            <button class="yx-btn yx-btn-gold yx-btn-sm" data-act="reforge-confirm" ${preview.canAfford ? '' : 'disabled'}>确认淬炼并扣 ${fmt(preview.price)} 声望</button></div>` : '<div class="yx-note">先预览副词条与价格，确认后才扣除声望。</div>'}
        </div>
      </div>
      <div class="yx-card yx-inner-card"><h3>竞技点兑换（6.2 · 仅非数值奖励）</h3>
        <p class="yx-note">当前竞技点 ${fmt(profile.arenaPoints)} · 挑战券 ${fmt(getTickets().count)}/${fmt(getTickets().weeklyLimit)} · 每周 5 张（300 点）</p>
        <div class="yx-row-list">${shop.map((s, i) => `<div class="yx-row"><span>${esc(s.category)}·${esc(s.rarity)}｜<b>${esc(s.item)}</b> <small>限购 ${esc(s.limit)}</small></span>
          <button class="yx-btn yx-btn-sm yx-btn-jade" data-act="buy-shop" data-idx="${i}">${fmt(s.price)} 竞技点兑换</button></div>`).join('')}
          <div class="yx-row"><span>秘境挑战券 ×${fmt(getTickets().enterCost || 1)} <small>每周限购 ${fmt(getTickets().weeklyLimit)} 张</small></span>
            <button class="yx-btn yx-btn-sm yx-btn-jade" data-act="buy-ticket">${fmt(getTickets().priceArenaPoints)} 竞技点兑换</button></div></div>
      </div>
      <details><summary>收支流水（最近 ${fmt((profile.ledger || []).length)} 条）</summary>
        <div class="yx-ledger">${(profile.ledger || []).slice(-40).reverse().map(l => `<div>${esc(l.desc || l.reason || '')}</div>`).join('') || '<div class="yx-note">暂无流水</div>'}</div></details>
    </section>`;
  }

  // ---------- 存档弹窗 ----------
  function showSaveModal(kind) {
    S.saveModal = kind;
    renderModal();
  }
  function closeModal() { S.saveModal = null; if (modalEl) modalEl.innerHTML = ''; }
  function renderModal() {
    if (!modalEl) return;
    if (!S.saveModal) { modalEl.innerHTML = ''; return; }
    const kind = S.saveModal;
    const title = { export: '存档导出', import: '存档导入（支持旧版单宠自动迁移）', reset: '重置存档' }[kind] || '存档管理';
    modalEl.innerHTML = `<div class="yx-modal-mask" data-act="modal-mask"><div class="yx-modal" role="dialog" aria-modal="true">
      <div class="yx-modal-head"><h3>${esc(title)}</h3><button class="yx-btn yx-btn-sm" data-act="modal-close">关闭</button></div>
      ${kind === 'export' ? `<textarea class="yx-textarea" readonly id="yx-save-text">${esc(progression?.exportSave?.() || '{}')}</textarea>
        <div class="yx-card-actions"><button class="yx-btn yx-btn-gold" data-act="save-download">下载 .json 存档</button>
        <button class="yx-btn" data-act="save-copy">复制存档文本</button></div>` : ''}
      ${kind === 'import' ? `<p class="yx-note">粘贴存档 JSON 或选择本地 .json 文件；旧版单宠存档将自动迁移为每角色一只。</p>
        <textarea class="yx-textarea" id="yx-save-text" placeholder="在此粘贴存档 JSON…"></textarea>
        <input type="file" accept=".json,application/json" id="yx-save-file">
        <div class="yx-card-actions"><button class="yx-btn yx-btn-gold" data-act="save-do-import">执行导入</button></div>` : ''}
      ${kind === 'reset' ? `<p>确认清空当前声望/竞技点/段位/预设/流水并恢复初始存档？此操作不可撤销，建议先导出备份。</p>
        <div class="yx-card-actions"><button class="yx-btn yx-btn-danger" data-act="save-do-reset">确认重置</button>
        <button class="yx-btn" data-act="modal-close">取消</button></div>` : ''}
    </div></div>`;
  }

  // ---------- 事件委托 ----------
  async function onClick(ev) {
    const t = ev.target.closest('[data-act]');
    if (!t || t.disabled) return;
    const act = t.dataset.act;
    try {
      switch (act) {
        case 'nav': go(t.dataset.view); break;
        case 'difficulty': S.difficulty = t.dataset.difficulty; render(); break;
        case 'single-start': startSingle(); break;
        case 'wave-start': startWaveBattle(); break;
        case 'pvp-start': startPvp(); break;
        case 'pvp-cancel': {
          const P = S.pvp;
          if (P) {
            applyPvpResponse(sendPvp('CANCEL_QUEUE', {}));
            P.gateway?.cancel?.(P.sessionId);
            P.gateway?.cancel?.(P.botId);
            S.pvp = null;
            stopTimers();
            toast('已取消 PVP 匹配', 'info');
          }
          renderStageInto();
          break;
        }
        case 'pvp-auto': if (S.pvp) { S.pvp.autoPilot = !S.pvp.autoPilot; updatePvpPanelOnly(); } break;
        case 'pvp-disconnect': {
          const P = S.pvp;
          if (P?.battleId) {
            P.disconnected = true;
            P.disconnectAt = nowMs();
            applyPvpResponse(sendPvp('DISCONNECT', {}));
            toast('已模拟断线：30 秒内可重连补发增量事件', 'warn');
            updatePvpPanelOnly();
          }
          break;
        }
        case 'pvp-reconnect': {
          const P = S.pvp;
          if (P?.battleId) {
            P.disconnected = false;
            P.disconnectAt = null;
            applyPvpResponse(sendPvp('RECONNECT', { battleId: P.battleId, lastVersion: P.clientVersion }));
            toast(`重连成功：补发 stateVersion > v${fmt(P.clientVersion)} 的增量事件`, 'success');
            updatePvpPanelOnly();
          }
          break;
        }
        case 'pvp-interact': {
          const P = S.pvp;
          const target = t.dataset.target === 'abandon' ? null : t.dataset.target;
          if (P) {
            P.interactChoiceSent = null;
            applyPvpResponse(sendPvp('INTERACT_CHOICE', { battleId: P.battleId, choice: target, targetIds: target ? [target] : [], abandon: !target }));
            const box = stageEl?.querySelector('#yx-pvp-interact');
            if (box) box.innerHTML = '';
          }
          break;
        }
        case 'sandbox-start': startSandbox(); break;
        case 'sandbox-next': sandboxNextRoom(); break;
        case 'sandbox-choice': sandboxResolve(t.dataset.choice); break;
        case 'sandbox-continue': sandboxAfterBattle(S.lastResult?.settlement?.lastBattle?.outcome === 'WIN'); break;
        case 'sandbox-again': startSandbox(); break;
        case 'sandbox-exit': {
          if (S.sandbox?.run?.state?.exit) S.sandbox.run.state.exit();
          S.sandbox = null;
          toast('已退出秘境，本局祝福与临时增益已清空', 'info');
          go('menu');
          break;
        }
        case 'draft-start': {
          if (typeof R.createDraftSession !== 'function') { toast('征召 BP 模块不可用', 'error'); break; }
          S.draft = R.createDraftSession({ cfg: C, rng: makeRng('draft') });
          render();
          break;
        }
        case 'draft-ban': case 'draft-pick': {
          if (!S.draft) break;
          const fn = act === 'draft-ban' ? S.draft.ban : S.draft.pick;
          const r = guard('执行征召操作', () => fn(t.dataset.sect), null);
          if (r && r.ok === false) toast(r.error, 'warn');
          render();
          break;
        }
        case 'prebattle-back': {
          const B = S.activeBattle;
          S.activeBattle = null;
          if (B?.kind === 'SANDBOX' && S.sandbox) { S.sandbox.roomClosed = false; go('sandbox'); }
          else go(S.difficulty ? 'single' : 'menu');
          break;
        }
        case 'battle-begin': {
          const B = S.activeBattle;
          if (!B) { go('menu'); break; }
          S.view = 'battle';
          render();
          break;
        }
        case 'battle-quit': {
          if (S.activeBattle) { S.activeBattle.running = false; S.activeBattle.finalized = true; }
          if (S.activeBattle?.kind === 'SANDBOX' && S.sandbox) {
            S.activeBattle = null;
            S.sandbox.roomClosed = false;
            go('sandbox');
          } else { S.activeBattle = null; go('menu'); }
          toast('已退出本局（未计入结算奖励）', 'warn');
          break;
        }
        case 'toggle-auto': {
          const B = S.activeBattle;
          if (B) { B.autoPilot = !B.autoPilot; updateBattleHud(); pump(); }
          break;
        }
        case 'speed': {
          const x = num(t.dataset.speed, 1) || 1;
          if (S.activeBattle) S.activeBattle.speed = x;
          if (S.pvp) S.pvp.speed = x;
          guard('调整倍速', () => S.battleView?.setSpeed?.(x));
          if (S.view === 'battle') updateBattleHud();
          break;
        }
        case 'result-rematch': {
          const kind = S.lastResult?.kind;
          if (kind === 'SANDBOX') startSandbox();
          else if (kind === 'PVP') startPvp();
          else if (kind === 'WAVE') startWaveBattle();
          else startSingle();
          break;
        }
        case 'result-replay': openReplay(S.lastResult?.timeline, S.lastResult?.settlement?.lastBattle || {}); break;
        case 'replay-play': {
          if (!S.replayArchive?.events?.length) { toast('无可回放事件', 'warn'); break; }
          openReplay({ events: clone(S.replayArchive.events), maxVersion: S.replayArchive.lastBattle?.stateVersion || 0, rounds: S.replayArchive.rounds || 0 }, S.replayArchive.lastBattle || {});
          break;
        }
        case 'replay-restart': {
          if (S.replayData?.timeline) {
            guard('重播回放', () => S.battleView?.showReplay?.(S.replayData.timeline));
          }
          break;
        }
        case 'replay-formula': {
          const box = stageEl?.querySelector('#yx-replay-formula-box');
          if (box) box.open = true;
          break;
        }
        case 'buy-quality': {
          const r = progression?.buy?.({ type: 'quality', quality: t.dataset.quality });
          if (r) toast(r.ok === false ? r.error : r.desc, r.ok ? 'success' : 'warn');
          render();
          break;
        }
        case 'pet-upgrade': {
          const r = progression?.upgradePet?.(t.dataset.pet);
          if (r) toast(r.ok === false ? r.error : r.desc, r.ok ? 'success' : 'warn');
          render();
          break;
        }
        case 'reset-points': {
          const slot = Math.max(1, Math.floor(num(S.resetSlot, 1)));
          const r = progression?.resetPoints?.({ mode: S.resetMode || 'single', slot, kind: S.resetKind || 'all', index: Math.floor(num(S.resetIdx, 0)) });
          if (r) toast(r.ok === false ? r.error : r.desc, r.ok ? 'success' : 'warn');
          render();
          break;
        }
        case 'reforge-preview': {
          const build = S.build || getActiveBuild('single') || {};
          const heroIdx = clamp(num(S.economyHeroIdx, 0), 0, Math.max(0, (build.heroSlots || []).length - 1));
          const eq = build.heroSlots?.[heroIdx]?.equipment?.[S.economyEquipSlot || 'weapon'];
          const lock = S.econLock === '' || S.econLock == null ? null : Number(S.econLock);
          const r = progression?.reforgePreview?.(eq, lock, makeRng('reforge'));
          if (r?.ok) { S.reforgePreview = r; toast(r.desc, 'success'); }
          else toast(r?.error || '淬炼预览失败，请确认装备与锁定序号', 'warn');
          render();
          break;
        }
        case 'reforge-confirm': {
          const p = S.reforgePreview;
          if (!p?.ok) break;
          const paid = progression?.spend?.('reputation', p.price, `装备淬炼（${p.qualityName}）`);
          if (paid?.ok === false) { toast(paid.error, 'warn'); break; }
          const build = S.build || getActiveBuild('single') || {};
          const heroIdx = clamp(num(S.economyHeroIdx, 0), 0, Math.max(0, (build.heroSlots || []).length - 1));
          const slot = S.economyEquipSlot || 'weapon';
          if (build.heroSlots?.[heroIdx]?.equipment?.[slot]) build.heroSlots[heroIdx].equipment[slot] = clone(p.equip);
          S.build = build;
          S.reforgePreview = null;
          const saved = snapshotOf(build, 'single', Math.max(1, (getProfile().activePreset?.single ?? 0) + 1));
          toast(`${paid.desc}；淬炼结果已写入构筑${saved?.ok ? '并保存预设' : ''}`, 'success');
          render();
          break;
        }
        case 'buy-shop': {
          const items = getEconomy().arenaShop?.items || [];
          const item = items[num(t.dataset.idx, -1)];
          const r = item ? progression?.buy?.(item) : { ok: false, error: '兑换物不存在' };
          if (r) toast(r.ok === false ? r.error : r.desc, r.ok ? 'success' : 'warn');
          render();
          break;
        }
        case 'buy-ticket': {
          const r = progression?.buy?.('ticket');
          if (r) toast(r.ok === false ? r.error : r.desc, r.ok ? 'success' : 'warn');
          render();
          break;
        }
        case 'save-export': showSaveModal('export'); break;
        case 'save-import': showSaveModal('import'); break;
        case 'save-reset': showSaveModal('reset'); break;
        case 'modal-close': closeModal(); break;
        case 'modal-mask': if (ev.target === t) closeModal(); break;
        case 'save-copy': {
          const txt = modalEl?.querySelector('#yx-save-text')?.value || '';
          try { await navigator.clipboard?.writeText(txt); toast('存档文本已复制到剪贴板', 'success'); }
          catch { toast('剪贴板不可用，请手动选中文本复制', 'warn'); }
          break;
        }
        case 'save-download': {
          const txt = modalEl?.querySelector('#yx-save-text')?.value || '';
          const blob = new Blob([txt], { type: 'application/json;charset=utf-8' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = `yunxu-arena-save-${new Date().toISOString().slice(0, 10)}.json`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 1000);
          toast('存档文件已下载', 'success');
          break;
        }
        case 'save-do-import': {
          const txt = modalEl?.querySelector('#yx-save-text')?.value?.trim() || '';
          if (!txt) { toast('请先粘贴存档文本或选择文件', 'warn'); break; }
          const r = progression?.importSave?.(txt);
          if (r?.ok) { toast(r.desc || '存档导入成功', 'success'); closeModal(); S.history = readHistory(); render(); }
          else toast(r?.error || '存档导入失败', 'error');
          break;
        }
        case 'save-do-reset': {
          const r = progression?.importSave?.('{}');
          localDel(STORAGE_REPLAY);
          localDel(STORAGE_LAST);
          localDel(STORAGE_HISTORY);
          S.lastBattle = null;
          S.replayArchive = null;
          S.history = [];
          S.build = null;
          closeModal();
          toast(r?.ok ? '存档已重置为初始状态（建议先导出备份）' : '存档重置失败', r?.ok ? 'success' : 'error');
          go('menu');
          break;
        }
        default: break;
      }
    } catch (err) { fail('执行操作', err); }
  }
  function onChange(ev) {
    const t = ev.target.closest('[data-act="econ-set"]');
    if (!t) {
      if (ev.target.id === 'yx-save-file') {
        const file = ev.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => { const box = modalEl?.querySelector('#yx-save-text'); if (box) box.value = String(reader.result || ''); };
        reader.onerror = () => toast('读取存档文件失败', 'error');
        reader.readAsText(file, 'utf-8');
      }
      return;
    }
    const key = t.dataset.key;
    const val = t.type === 'number' ? num(t.value, 1) : t.value;
    if (key === 'econHeroIdx') { S.economyHeroIdx = val; S.econLock = ''; S.reforgePreview = null; }
    else if (key === 'econEquipSlot') { S.economyEquipSlot = val; S.econLock = ''; S.reforgePreview = null; }
    else S[key] = val;
    render();
  }
  function renderStageInto() {
    if (S.view === 'pvp') render();
    else if (stageEl) stageEl.innerHTML = `${renderNav()}<main class="yx-main">${renderStage()}</main>`;
  }
  function updatePvpPanelOnly() {
    updatePvpQueueInfo();
    updatePvpStatus();
    const bar = stageEl?.querySelector('.yx-pvp-toolbar');
    if (bar && S.pvp) {
      const btn = bar.querySelector('[data-act="pvp-auto"]');
      if (btn) { btn.textContent = S.pvp.autoPilot ? '自动出令：开' : '自动出令：关'; btn.classList.toggle('is-on', S.pvp.autoPilot); }
    }
  }

  // ---------- 启动 ----------
  function bindGlobal() {
    shellEl.addEventListener('click', onClick);
    shellEl.addEventListener('change', onChange);
    modalEl?.addEventListener('change', onChange);
    globalThis.addEventListener?.('beforeunload', () => {
      try {
        if (S.lastBattle) localSet(STORAGE_LAST, JSON.stringify(S.lastBattle));
        if (S.replayArchive) localSet(STORAGE_REPLAY, JSON.stringify(S.replayArchive));
        if (S.pvp?.battleId && !S.pvp.finalized) sendPvp('DISCONNECT', {});
      } catch { /* beforeunload 兜底不抛错 */ }
    });
    globalThis.addEventListener?.('error', e => fail('页面异常', e.error || e.message));
    globalThis.addEventListener?.('unhandledrejection', e => fail('异步异常', e.reason));
  }

  function start() {
    if (booted) return;
    booted = true;
    const container = typeof root === 'string' ? document.querySelector(root) : root;
    if (!container) { console.error('[云墟仙战] 未找到挂载根节点'); return; }
    container.innerHTML = `<div class="yx-shell" data-view="menu">
      <header class="yx-topbar"></header>
      <div class="yx-workspace">
        <div class="yx-stage"></div>
      </div>
      <div class="yx-toast-stack"></div>
      <div class="yx-modal-root"></div>
    </div>`;
    shellEl = container.querySelector('.yx-shell');
    topbarEl = container.querySelector('.yx-topbar');
    stageEl = container.querySelector('.yx-stage');
    toastEl = container.querySelector('.yx-toast-stack');
    modalEl = container.querySelector('.yx-modal-root');
    S.history = readHistory();
    S.replayArchive = readArchive();
    S.lastBattle = S.replayArchive?.lastBattle || (() => {
      try { const raw = localGet(STORAGE_LAST); return raw ? JSON.parse(raw) : getProfile().lastBattle; } catch { return getProfile().lastBattle; }
    })();
    bindGlobal();
    render();
    void loadRuntimeFallbacks(R, ctor => { BattleSessionCtor = ctor; }).then(() => {
      if (S.view === 'menu') render();
    }).catch(err => fail('加载运行时模块', err));
  }

  return { start };
}
