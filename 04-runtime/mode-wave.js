// M18 04-runtime/mode-wave.js — 灵波动荡（7.2）与 PVP 征召 BP（7.3）适配器
// 唯一权威：docs/00-需求原文.md 7.2 / 7.3；00-contracts/{ids.js,runtime-api.md,precedence.md}；
//           01-config/{waves.json,constants.json,economy.json,sects.json,matchmaking.json}。
// 铁律：纯 ESM；只写本所有权路径；禁止 Math.random / Date.now / IO；所有随机走传入 rng；
//       一切规则数值来自 cfg，信息透明（1.2）面向玩家中文公示。

import { SECT_IDS } from '../00-contracts/ids.js';

const CATEGORIES = Object.freeze(['正向', '混乱', '限定']);
const CATEGORY_CODE = Object.freeze({ 正向: 'P', 混乱: 'C', 限定: 'L' });
// 每周轮换步长与 5 条/类互质，配合 dateKey 确定性哈希保证周周轮换且不依赖宿主时钟
const ROTATION_STEP = Object.freeze({ 正向: 1, 混乱: 2, 限定: 3 });
const DRAFT_SIDES = Object.freeze(['A', 'B']);
const SIDE_CN = Object.freeze({ A: '甲方', B: '乙方' });
// 仅用于 UI 计时提示的默认展示秒数（非战斗数值），cfg.draft / cfg.matchmaking.draft 可覆盖
const DEFAULT_DRAFT_TIMER = Object.freeze({ banSeconds: 15, pickSeconds: 20 });

const num = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const mod = (a, n) => ((a % n) + n) % n;
const asArray = v => Array.isArray(v) ? v : [];
const clone = value => JSON.parse(JSON.stringify(value));
const isObj = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

// ---------- 确定性字符串哈希与纯算术 ISO 周序（无 Date.now / Date 对象） ----------
function fnv1a32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    h ^= String(str).charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Howard Hinnant 纯整数历法：公历 -> 1970-01-01 起天数 */
function daysFromCivil(y, m, d) {
  const yy = y - (m <= 2 ? 1 : 0);
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/** 1970-01-01 起天数 -> 公历 {y,m,d} */
function civilFromDays(z) {
  const shifted = z + 719468;
  const era = Math.floor(shifted / 146097);
  const doe = shifted - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp + (mp < 10 ? 3 : -9);
  return { y: y + (m <= 2 ? 1 : 0), m, d };
}

/** 周内星期：周一 = 0 ... 周日 = 6 */
const isoDow = days => mod(days + 3, 7);
/** ISO 周序号：以周一计，每过一个 ISO 周 +1 */
const weekOrdinalFromMonday = monday => Math.round((monday + 3) / 7);

function isoWeekInfo(year, week) {
  const jan4 = daysFromCivil(year, 1, 4);
  const w1Monday = jan4 - isoDow(jan4);
  const monday = w1Monday + (week - 1) * 7;
  const thursdayYear = civilFromDays(monday + 3).y;
  return {
    weekKey: `${thursdayYear}-W${String(week).padStart(2, '0')}`,
    ordinal: weekOrdinalFromMonday(monday),
    hashSalt: String(thursdayYear)
  };
}

/** dateKey -> { weekKey, ordinal, hashSalt }；支持 YYYY-MM-DD / YYYY-Www，其余任意字符串走确定性哈希 */
function resolveWeek(dateKey) {
  const key = String(dateKey ?? '');
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (m) {
    const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      const days = daysFromCivil(y, mo, d);
      const monday = days - isoDow(days);
      const jan4 = daysFromCivil(civilFromDays(monday + 3).y, 1, 4);
      const w1Monday = jan4 - isoDow(jan4);
      const week = Math.floor((monday - w1Monday) / 7) + 1;
      return isoWeekInfo(civilFromDays(monday + 3).y, week);
    }
  }
  m = /^(\d{4})-W(\d{2})$/i.exec(key);
  if (m) {
    const year = Number(m[1]), week = Number(m[2]);
    if (week >= 1 && week <= 53) return isoWeekInfo(year, week);
  }
  const salt = key || 'UNSPECIFIED';
  return { weekKey: salt, ordinal: fnv1a32(salt) % 1000003, hashSalt: salt };
}

// ---------- 传入 rng 的安全适配（无宿主随机；不消耗 rng 用于周轮换） ----------
function safeRoll(rng, stream, threshold, meta) {
  try {
    if (rng && typeof rng.roll === 'function') {
      const rec = rng.roll(stream, threshold, meta);
      if (isObj(rec)) return {
        stream, threshold, roll: num(rec.roll), hit: Boolean(rec.hit),
        phase: meta?.phase ?? null, side: meta?.side ?? null
      };
      return { stream, threshold, roll: num(rec), hit: num(rec) <= threshold, phase: meta?.phase ?? null };
    }
    let u = null;
    if (rng && typeof rng.stream === 'function') {
      const s = rng.stream(stream);
      if (s && typeof s.nextUnit === 'function') u = Number(s.nextUnit());
    }
    if (u === null && rng && typeof rng.nextUnit === 'function') u = Number(rng.nextUnit());
    if (u === null && typeof rng === 'function') u = Number(rng());
    if (u === null || !Number.isFinite(u)) return null;
    return { stream, threshold, roll: u, hit: u <= threshold, phase: meta?.phase ?? null, side: meta?.side ?? null };
  } catch {
    return null;
  }
}

// ---------- 灵波池与周轮换 ----------
function buildPools(cfg) {
  const pools = Object.fromEntries(CATEGORIES.map(c => [c, []]));
  for (const w of asArray(cfg?.waves)) {
    if (!isObj(w) || !CATEGORIES.includes(w.category)) continue;
    pools[w.category].push(w);
  }
  for (const c of CATEGORIES) {
    pools[c].sort((a, b) => String(a.code).localeCompare(String(b.code), 'en')
      || String(a.id).localeCompare(String(b.id), 'en'));
  }
  return pools;
}

function pickWeeklyWave(pool, category, hashSalt, ordinal) {
  if (!pool.length) throw new Error(`灵波配置缺少「${category}」类条目`);
  // 年度/周标识字符串确定性哈希决定起始相位，ISO 周序驱动逐周轮换（步长与池长互质）
  const phase = fnv1a32(`wave|${hashSalt}|${category}|${CATEGORY_CODE[category]}`) % pool.length;
  return pool[mod(phase + ordinal * ROTATION_STEP[category], pool.length)];
}

/** 为单条灵波构造面向 DSL / BattleSession 的可执行副本 */
function makeWaveEntry(wave, category, dateKey, weekKey, aggregate) {
  const params = clone(wave.params || {});
  const hooks = clone(asArray(wave.hooks));
  const flags = {};
  if (wave.code === 'C5') flags.invertFiveElements = true;
  if (wave.code === 'L1') flags.onlyBasicAttack = true;
  if (wave.code === 'L2') flags.queueByGroupIndex = true;
  if (wave.code === 'L3') flags.disableReviveAndPotion = true;
  if (wave.code === 'L4') flags.shieldDisabled = true;
  if (wave.code === 'L5') {
    flags.disableStatusAttach = true;
    flags.disableElementReaction = true;
  }
  return {
    id: wave.id,
    code: wave.code,
    category,
    name: wave.name,
    desc: wave.desc,
    effectText: wave.effect ?? wave.effectText ?? '',
    effect: wave.effect ?? '',
    settlement: wave.settlement ?? '',
    conflictOrder: wave.conflictOrder ?? 'P -> C -> L',
    conflicts: clone(asArray(wave.conflicts)),
    ruling: wave.ruling ?? null,
    params,
    hooks,
    rotation: wave.rotation ?? '',
    source: '01-config/waves.json',
    // 每条均携带 waveConfig：codes/flags/waves/hooks 直接注入 BattleSession 与 Effect DSL
    waveConfig: {
      ...aggregate,
      activeCode: wave.code,
      flags: { ...aggregate.flags, ...flags },
      hooks: clone(asArray(aggregate.hooks))
    }
  };
}

/** 按 7.2 P → C → L 顺序结算三条规则与冲突优先级 */
function settleWeeklyWaves(p, c, l, cfg, weekKey) {
  const guardCfg = cfg?.constants?.combat?.guardSlot || {};
  const guardValues = Object.values(guardCfg.values || {}).map(v => num(v)).filter(Number.isFinite);
  const rpCfg = cfg?.constants?.rp || {};
  const economy = cfg?.economy?.waveMode || {};
  const five = cfg?.constants?.fiveElements || {};

  const effective = {
    damageMultiplier: 1,
    guardSlot: null,
    actionRp: { mode: 'fixed', value: num(rpCfg.actionGain, 15), source: 'constants.rp.actionGain' },
    speedRule: { mode: 'normal', multiplier: 1, source: 'constants' },
    extraMpPerRound: 0,
    fullHealEveryRounds: null,
    rpSet: null,
    misdirectChance: null,
    statSwap: null,
    revive: null,
    ultDamageRandomVariance: null,
    onlyBasicAttack: false,
    disableReviveAndPotion: false,
    shieldDisabled: false,
    disableStatusAttach: false,
    disableElementReaction: false,
    invertFiveElements: Boolean(cfg?.constants?.flags?.invertFiveElements),
    fiveElementsCoef: {
      advantage: num(five.advantage, 1.25),
      disadvantage: num(five.disadvantage, 0.8)
    },
    activeWaves: [p.code, c.code, l.code]
  };
  const conflicts = [];
  const steps = [];

  // ---- 1. P（正向）----
  const pParams = p.params || {};
  switch (p.code) {
    case 'P1':
      effective.fullHealEveryRounds = num(pParams.intervalRounds);
      effective.rpSet = num(pParams.rpSet);
      break;
    case 'P2':
      effective.damageMultiplier *= 1 + num(pParams.damageBonus);
      break;
    case 'P3': {
      const reduction = num(pParams.damageTakenReduction);
      const maxGuard = Math.max(reduction, ...guardValues, 0);
      effective.guardSlot = {
        p3Reduction: reduction,
        stacking: pParams.stacking || 'maxWithGuardSlot',
        guardCandidates: [...guardValues],
        value: maxGuard,
        takeHighestOnly: guardCfg.takeHighestOnly !== false,
        duration: num(guardCfg.duration),
        ruling: 'R9'
      };
      break;
    }
    case 'P4':
      effective.actionRp = {
        mode: 'fixed', value: num(pParams.actionRpGain),
        replaces: num(pParams.replaces, num(rpCfg.actionGain, 15)),
        hitRpUnchanged: pParams.hitRpUnchanged !== false, source: p.code
      };
      break;
    case 'P5':
      effective.speedRule = { mode: 'multiplier', multiplier: 1 + num(pParams.speedBonus), source: p.code };
      effective.extraMpPerRound = num(pParams.extraMpPerRound);
      break;
    default:
      break;
  }
  steps.push({ order: 'P', code: p.code, name: p.name, category: '正向', effectText: p.effectText });

  // ---- 2. C（混乱）----
  const cParams = c.params || {};
  switch (c.code) {
    case 'C1':
      effective.misdirectChance = num(cParams.chance);
      break;
    case 'C2':
      effective.statSwap = {
        phys: clone(asArray(cParams.physSwap)),
        mag: clone(asArray(cParams.magSwap)),
        timing: cParams.timing || 'ON_BATTLE_INIT'
      };
      break;
    case 'C3':
      effective.revive = {
        count: num(cParams.reviveCount),
        hpRatio: num(cParams.hpRatio),
        eligibleStates: clone(asArray(cParams.eligibleStates)),
        rngStream: cParams.rngStream || 'RNG_EFFECT'
      };
      break;
    case 'C4':
      effective.actionRp = {
        mode: 'random', min: num(cParams.actionRpMin), max: num(cParams.actionRpMax),
        replaces: num(rpCfg.actionGain, 15), source: c.code
      };
      if (p.code === 'P4') {
        conflicts.push({
          codes: [p.code, c.code], winner: c.code,
          reason: 'P4 与 C4 均改写行动获得 RP；按 P → C → L 顺序由 C 阶段最后判定为准，C4 随机 0–30 覆盖 P4 固定 +25。'
        });
      }
      if (l.code === 'L1') {
        conflicts.push({
          codes: [c.code, l.code], winner: l.code,
          reason: 'C4 大招随机浮动与 L1 仅用普攻并存；L1 最后判定且禁用类规则优先于技能释放，L1 阶段无法释放大招。'
        });
      }
      break;
    case 'C5':
      effective.invertFiveElements = true;
      effective.fiveElementsCoef = {
        advantage: num(cParams.counterCoef, num(five.invertAdvantage, 0.8)),
        disadvantage: num(cParams.counteredCoef, num(five.invertDisadvantage, 1.25))
      };
      break;
    default:
      break;
  }
  steps.push({ order: 'C', code: c.code, name: c.name, category: '混乱', effectText: c.effectText });

  // ---- 3. L（限定，最后判定；禁用类优先）----
  const lParams = l.params || {};
  switch (l.code) {
    case 'L1':
      effective.onlyBasicAttack = true;
      effective.disabledActions = clone(asArray(lParams.disabled));
      break;
    case 'L2':
      if (p.code === 'P5') {
        conflicts.push({
          codes: [p.code, l.code], winner: l.code,
          reason: 'P5 速度 +20% 与 L2 强制全体同速冲突；P → C → L 顺序中 L2 最后判定，统一取双方速度平均值。'
        });
      }
      effective.speedRule = { mode: 'equalAverage', queueOrder: lParams.queueOrder || 'GROUP_INDEX_ASC', source: l.code };
      break;
    case 'L3':
      effective.disableReviveAndPotion = true;
      effective.allowedRecovery = lParams.allowedRecovery || 'NORMAL_HEAL_30PCT';
      break;
    case 'L4':
      effective.damageMultiplier *= num(lParams.damageMultiplier, 2);
      effective.shieldDisabled = Boolean(lParams.shieldDisabled);
      effective.maxHpRatio = num(lParams.maxHpRatio, 1);
      if (p.code === 'P2') {
        conflicts.push({
          codes: [p.code, l.code], winner: 'MULTIPLY',
          reason: 'P2 与 L4 均为数值乘区，按 7.2 通则乘算叠加（不取最高），合计伤害倍率 ×' + effective.damageMultiplier + '。'
        });
      }
      if (p.code === 'P3') {
        conflicts.push({
          codes: [p.code, l.code], winner: 'COEXIST',
          reason: 'L4 禁用护盾、P3 为守势唯一槽减伤（R9 取最高不叠乘）；二者分别约束护盾与守势，按 P → C → L 同时生效。'
        });
      }
      break;
    case 'L5':
      effective.disableStatusAttach = true;
      effective.disableElementReaction = true;
      effective.retained = clone(asArray(lParams.retained));
      if (c.code === 'C5') {
        conflicts.push({
          codes: [c.code, l.code], winner: 'COEXIST',
          reason: 'L5 禁用元素反应与状态附着但保留五行克制；C5 反转的五行克制系数仍生效，生成端与战斗端共用 flags.invertFiveElements（R15）。'
        });
      }
      break;
    default:
      break;
  }
  steps.push({ order: 'L', code: l.code, name: l.name, category: '限定', effectText: l.effectText });

  const flags = {
    invertFiveElements: effective.invertFiveElements,
    activeWaves: [...effective.activeWaves]
  };
  if (effective.onlyBasicAttack) flags.onlyBasicAttack = true;
  if (effective.speedRule.mode === 'equalAverage') flags.queueByGroupIndex = true;
  if (effective.disableReviveAndPotion) flags.disableReviveAndPotion = true;
  if (effective.shieldDisabled) flags.shieldDisabled = true;
  if (effective.disableStatusAttach) flags.disableStatusAttach = true;
  if (effective.disableElementReaction) flags.disableElementReaction = true;

  const settlementNotice = typeof economy.win === 'number' && typeof economy.lose === 'number'
    ? `娱乐模式结算：不计段位、不计竞技点，声望按 PVE 口径胜 +${economy.win}／负 ${economy.lose}（01-config/economy.json waveMode）。`
    : (p.settlement || '娱乐模式结算：不计段位，声望按 PVE 口径结算，不计竞技点。');

  return {
    order: ['P', 'C', 'L'],
    conflictOrder: 'P -> C -> L',
    weekKey,
    steps,
    effective,
    conflicts,
    flags,
    notices: [
      `【本周灵波动荡公示｜${weekKey}】正向 ${p.code}「${p.name}」、混乱 ${c.code}「${c.name}」、限定 ${l.code}「${l.name}」；按 P → C → L 顺序结算，匹配前公示，进入战斗后不可更换。`,
      `[正向·${p.code} ${p.name}] ${p.effectText}；${p.desc}`,
      `[混乱·${c.code} ${c.name}] ${c.effectText}；${c.desc}`,
      `[限定·${l.code} ${l.name}] ${l.effectText}；${l.desc}`,
      '冲突裁决口径：按 7.2「P → C → L」顺序结算；数值增益／减益乘算叠加，控制类以最后判定为准；限定类禁用规则优先于技能释放。',
      ...(effective.guardSlot
        ? [`R9 特例公示：P3「${p.name}」受到伤害 −${effective.guardSlot.p3Reduction * 100}% 与守势唯一槽取最高不叠乘（当前守势来源最高 ${Math.max(...effective.guardSlot.guardCandidates) * 100}%，槽位上限 ${effective.guardSlot.value * 100}%）。`]
        : []),
      ...(effective.invertFiveElements
        ? [`R15 公示：本周五行克制反转（克制 ×${effective.fiveElementsCoef.advantage}、被克 ×${effective.fiveElementsCoef.disadvantage}），配队界面与生成端五行混编约束同步标注；flags.invertFiveElements = true，生成端与战斗端共用同一标志。`]
        : ['本周无五行克制反转，flags.invertFiveElements = false。']),
      ...conflicts.map((x, i) => `冲突结算 ${i + 1}（${x.codes.join(' vs ')}，生效：${x.winner}）：${x.reason}`),
      settlementNotice,
      '数值沿用 4.3 伤害基准、4.4 控制命中、4.6 RP、4.7 回合上限；全部机制与数值在配队面板及战斗日志公开。'
    ]
  };
}

/**
 * 7.2 每周三条灵波：按 dateKey 字符串确定性哈希 + ISO 周序轮换，不使用 Date.now / Math.random。
 * @param {string} dateKey 形如 '2026-12-18' / '2026-W51' 或任意周标识字符串
 * @param {object} cfg 规范化配置字典（须含 cfg.waves）
 * @param {object} [rng] 契约保留参数：周轮换由 dateKey 确定性哈希决定，本函数不执行任何随机抽取，
 *                       故不消耗传入 rng；任何随机均由调用方通过传入 rng 显式驱动。
 */
export function getWeeklyWaves(dateKey, cfg, _rng) {
  const pools = buildPools(cfg);
  const { weekKey, ordinal, hashSalt } = resolveWeek(dateKey);
  const pRaw = pickWeeklyWave(pools['正向'], '正向', hashSalt, ordinal);
  const cRaw = pickWeeklyWave(pools['混乱'], '混乱', hashSalt, ordinal);
  const lRaw = pickWeeklyWave(pools['限定'], '限定', hashSalt, ordinal);

  const settlement = settleWeeklyWaves(
    { ...pRaw, effectText: pRaw.effect ?? pRaw.effectText ?? '' },
    { ...cRaw, effectText: cRaw.effect ?? cRaw.effectText ?? '' },
    { ...lRaw, effectText: lRaw.effect ?? lRaw.effectText ?? '' },
    cfg, weekKey
  );
  const flags = settlement.flags;
  const hooks = [
    ...clone(asArray(pRaw.hooks)),
    ...clone(asArray(cRaw.hooks)),
    ...clone(asArray(lRaw.hooks))
  ];
  const waveList = [pRaw, cRaw, lRaw].map(w => ({
    id: w.id, code: w.code, category: w.category, name: w.name,
    desc: w.desc, effectText: w.effect ?? w.effectText ?? '',
    params: clone(w.params || {}), hooks: clone(asArray(w.hooks))
  }));
  const aggregate = {
    dateKey: String(dateKey ?? ''),
    weekKey,
    weekOrdinal: ordinal,
    codes: [pRaw.code, cRaw.code, lRaw.code],
    categories: ['正向', '混乱', '限定'],
    conflictOrder: 'P -> C -> L',
    flags: { ...flags },
    hooks,
    waves: waveList,
    settlement: {
      order: settlement.order,
      steps: settlement.steps,
      effective: settlement.effective,
      conflicts: settlement.conflicts
    },
    desc: [...settlement.notices],
    source: '7.2 灵波动荡 / 01-config/waves.json'
  };

  const p = makeWaveEntry(pRaw, '正向', dateKey, weekKey, aggregate);
  const c = makeWaveEntry(cRaw, '混乱', dateKey, weekKey, aggregate);
  const l = makeWaveEntry(lRaw, '限定', dateKey, weekKey, aggregate);

  return {
    p,
    c,
    l,
    invertFiveElements: Boolean(flags.invertFiveElements),
    desc: [...settlement.notices],
    dateKey: aggregate.dateKey,
    weekKey,
    weekOrdinal: ordinal,
    flags: { ...flags },
    waveConfig: aggregate,
    settlement: {
      order: settlement.order,
      conflictOrder: settlement.conflictOrder,
      steps: settlement.steps,
      effective: settlement.effective,
      conflicts: settlement.conflicts,
      notices: [...settlement.notices]
    }
  };
}

// ---------- 7.3 PVP 征召 BP ----------
function readDraftTimer(cfg) {
  const src = cfg?.draft?.timer || cfg?.matchmaking?.draft?.timer
    || cfg?.matchmaking?.bp?.timer || cfg?.draft || cfg?.matchmaking?.draft || {};
  const banSeconds = num(src.banSeconds ?? src.banTimeoutSec, DEFAULT_DRAFT_TIMER.banSeconds);
  const pickSeconds = num(src.pickSeconds ?? src.pickTimeoutSec, DEFAULT_DRAFT_TIMER.pickSeconds);
  return {
    banSeconds,
    pickSeconds,
    configured: Boolean(src.banSeconds || src.banTimeoutSec || src.pickSeconds || src.pickTimeoutSec),
    configPath: configuredPath(cfg),
    source: '7.3 BP 计时提示（UI 展示，cfg.draft.timer 可覆盖；非战斗数值）'
  };
}
function configuredPath(cfg) {
  if (cfg?.draft?.timer || cfg?.draft?.banSeconds || cfg?.draft?.pickSeconds) return 'cfg.draft.timer';
  if (cfg?.matchmaking?.draft?.timer || cfg?.matchmaking?.draft?.banSeconds) return 'cfg.matchmaking.draft.timer';
  if (cfg?.matchmaking?.bp?.timer) return 'cfg.matchmaking.bp.timer';
  return 'DEFAULT_DRAFT_TIMER';
}

/**
 * 7.3 BP 征召会话：双方轮流各禁用 1 门派，再依次交替选 5 名角色。
 * 禁用后该门派不可选；选人阶段允许从剩余可用门派中重复征召不同角色（5 门派禁 2 余 3）。
 * 非法操作不抛异常，返回 { ok:false, error, reason, state, done }，error/reason 为中文原因。
 */
export function createDraftSession({ cfg, rng } = {}) {
  const sects = [...SECT_IDS];
  const sectName = id => cfg?.sects?.find?.(s => s.id === id)?.name || id;
  const sideName = side => SIDE_CN[side] || side;
  const picksPerSide = Math.max(1, Math.floor(num(cfg?.constants?.group?.heroPerSide, 5)));
  const maxBansPerSide = Math.max(0, Math.floor((sects.length - 1) / 2));
  const bansPerSide = Math.min(maxBansPerSide, Math.max(0, Math.floor(num(cfg?.draft?.bansPerSide, 1))));
  const timer = readDraftTimer(cfg);

  const roll = safeRoll(rng, 'RNG_MATCH', 0.5, { phase: 'draftFirstSide' });
  const firstSide = roll ? (roll.hit ? 'A' : 'B') : 'A';
  const secondSide = firstSide === 'A' ? 'B' : 'A';

  const state = {
    phase: bansPerSide > 0 ? 'BAN' : 'PICK',
    turnSide: firstSide,
    sides: [...DRAFT_SIDES],
    firstSide,
    banOrder: [],
    bans: { A: [], B: [] },
    banned: [],
    totalSectCount: sects.length,
    availableSects: [...sects],
    availableSectCount: sects.length,
    bansPerSide,
    bannedCount: 0,
    banTargetCount: bansPerSide * DRAFT_SIDES.length,
    picks: { A: [], B: [] },
    pickCounts: { A: 0, B: 0 },
    picksPerSide,
    pickTargetCount: picksPerSide * DRAFT_SIDES.length,
    pickedCount: 0,
    done: false,
    rollLog: roll ? [roll] : [],
    timer,
    desc: []
  };

  function promptText() {
    if (state.done) return `征召完成：甲方与乙方各选定 ${state.picksPerSide} 名角色，禁用门派：${state.banned.map(sectName).join('、') || '无'}。`;
    if (state.phase === 'BAN') {
      return `【${state.timer.configured ? '配置' : '默认'}计时提示 ${state.timer.banSeconds} 秒】${sideName(state.turnSide)}禁用阶段：请从 ${state.availableSectCount} 个可用门派中禁用 1 个；剩余可禁次数 甲方 ${bansPerSide - state.bans.A.length}、乙方 ${bansPerSide - state.bans.B.length}。`;
    }
    return `【${state.timer.configured ? '配置' : '默认'}计时提示 ${state.timer.pickSeconds} 秒】${sideName(state.turnSide)}选人阶段：请从 ${state.availableSectCount} 个未禁用门派中征召第 ${state.pickCounts[state.turnSide] + 1}/${state.picksPerSide} 名角色；进度 甲方 ${state.pickCounts.A}/${state.picksPerSide}、乙方 ${state.pickCounts.B}/${state.picksPerSide}。`;
  }

  function refresh() {
    state.banned = [...state.bans.A, ...state.bans.B];
    state.bannedCount = state.banned.length;
    state.availableSects = sects.filter(id => !state.banned.includes(id));
    state.availableSectCount = state.availableSects.length;
    state.pickCounts = { A: state.picks.A.length, B: state.picks.B.length };
    state.pickedCount = state.pickCounts.A + state.pickCounts.B;
    if (state.bannedCount >= state.banTargetCount) {
      state.phase = 'PICK';
      state.turnSide = state.pickCounts.A === state.pickCounts.B ? secondSide
        : (state.pickCounts.A < state.pickCounts.B ? 'A' : 'B');
    }
    state.done = state.phase === 'PICK'
      && state.pickCounts.A >= state.picksPerSide
      && state.pickCounts.B >= state.picksPerSide;
    state.turnSide = state.done ? null : state.turnSide;
    state.prompt = promptText();
    state.desc = [
      `【7.3 PVP 征召公示】全场 ${state.totalSectCount} 个门派，双方轮流各禁用 ${bansPerSide} 个（共 ${state.banTargetCount} 个），剩余 ${state.availableSectCount} 个可用门派；随后依次交替各选 ${state.picksPerSide} 名角色。`,
      `禁用顺序由 RNG_MATCH 掷骰决定：${sideName(firstSide)}先禁（骰点 ${roll ? roll.roll.toFixed(6) : '未提供 rng，默认甲方先手'} / 阈值 0.5），${sideName(secondSide)}先选。`,
      `已禁用：${state.banned.map(id => `${sectName(id)}(${id})`).join('、') || '无'}；可用门派（${state.availableSectCount}）：${state.availableSects.map(id => `${sectName(id)}(${id})`).join('、') || '无'}。`,
      `甲方已选：${state.picks.A.map(sectName).join('、') || '无'}；乙方已选：${state.picks.B.map(sectName).join('、') || '无'}。`,
      state.prompt,
      `计时提示来源：${state.timer.configPath}（禁用 ${state.timer.banSeconds} 秒／选人 ${state.timer.pickSeconds} 秒）；超时按界面提示自动推进，服务端权威裁定。`
    ];
    return state;
  }

  function reject(error) {
    return { ok: false, error, reason: error, state, done: state.done, desc: [error] };
  }
  function accept(action, sectId, extra = {}) {
    refresh();
    return {
      ok: true, action, sectId, sectName: sectName(sectId), state, done: state.done,
      notice: state.prompt, desc: [...state.desc], ...extra
    };
  }
  function validateSect(sectId) {
    if (!sects.includes(sectId)) {
      return `非法门派 ID：${String(sectId)}；合法门派为 ${sects.map(id => `${sectName(id)}(${id})`).join('、')}`;
    }
    return null;
  }

  function ban(sectId) {
    if (state.done) return reject('征召已完成，不能再禁用门派');
    if (state.phase !== 'BAN') return reject(`当前为选人阶段，禁用已结束；剩余 ${state.availableSectCount} 个可用门派，请执行 pick`);
    const bad = validateSect(sectId);
    if (bad) return reject(bad);
    if (state.banned.includes(sectId)) return reject(`${sectName(sectId)} 已被禁用，不可重复禁用`);
    if (state.bans[state.turnSide].length >= bansPerSide) return reject(`${sideName(state.turnSide)} 已用尽禁用次数`);
    const actor = state.turnSide;
    state.bans[actor].push(sectId);
    state.banOrder.push({ side: actor, sectId });
    state.turnSide = actor === 'A' ? 'B' : 'A';
    return accept('ban', sectId, { side: actor });
  }

  function pick(sectId) {
    if (state.done) return reject('征召已完成，不能再选择角色');
    if (state.phase === 'BAN') return reject(`当前为禁用阶段，请先完成双方门派禁用（还需禁用 ${state.banTargetCount - state.bannedCount} 个）`);
    const bad = validateSect(sectId);
    if (bad) return reject(bad);
    if (state.banned.includes(sectId)) return reject(`${sectName(sectId)} 已被禁用，不能选择该门派角色；可用门派：${state.availableSects.map(sectName).join('、')}`);
    if (state.pickCounts[state.turnSide] >= picksPerSide) return reject(`${sideName(state.turnSide)} 已选满 ${picksPerSide} 名角色`);
    const actor = state.turnSide;
    state.picks[actor].push(sectId);
    state.turnSide = actor === 'A' ? 'B' : 'A';
    return accept('pick', sectId, { side: actor });
  }

  refresh();
  return {
    ban,
    pick,
    state,
    get done() { return state.done; }
  };
}
