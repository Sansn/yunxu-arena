// 02-core/effect-dsl.js — M13 Effect DSL 解释器（18 Hook + 27 原子 Op）
// 只依赖 00-contracts/*；纯 ESM；不含 Math.random / Date.now / IO。
// 所有门派/套装/道韵/羁绊/协战/反应/灵波特例均来自 cfg.hooks，内核零硬编码分支。
import { HOOKS, OPS, PRIORITY_CLASS } from '../00-contracts/dsl-spec.js';
import { evalExpr } from '../00-contracts/expr.js';
import { EVENT_TYPES, adjacentUnitIds } from '../00-contracts/ids.js';
import { emitEvent } from '../00-contracts/types.js';

const HOOK_SET = new Set(HOOKS);
const OP_SET = new Set(OPS);
// 3.4：仅三类受「每类每目标每时点最多触发 1 次」约束，OTHER 互不冲突可同时生效
const ARBITRATED_CLASSES = new Set(['DEFENSE_IMMUNE', 'SHIELD', 'DAMAGE_MOD']);
// 3.4：资源竞争（每回合仅 1 次额外行动）按编组序号先到先得
const EXTRA_ACTION_OPS = new Set(['EXTRA_ACTION']);
const POSITIVE_STATUSES = new Set(['shield', 'taunt', 'guard']);
const STATUS_ADD_OPS = new Set(['ADD_STATUS', 'STACK_STATUS', 'REFRESH_STATUS']);
const DAMAGE_MOD_STATS = new Set([
  'damageBonus', 'damageDealt', 'outgoingDamageMultiplier', 'damageMultiplier',
  'incomingDamageMultiplier', 'damageReduction', 'damageTaken', 'damageTakenBonus', 'critRate', 'critDamage',
  'critMult', 'critDamageBonus', 'critDamageTaken', 'ignoreDefense', 'ignoreDefenseRatio',
  'atkPhys', 'atkMag', 'defPhys', 'defMag', 'speed',
  'ultDamage', 'dotDamageReduction', 'healEffect', 'healReceivedBonus', 'healReceivedMultiplier',
  'incomingCritDirectMultiplier'
]);
// 可执行来源：constants/attributes/elements/statuses/events 中的 hooks 是规则文档化或由
// M10/M11 专用路径实现，若纳入通用执行会造成重复结算（如行动 RP 翻倍、站立单位被扣负血）
const SOURCE_ORDER = [
  'hero-skills', 'pet-skills', 'sects', 'daoyun', 'pets', 'bonds',
  'cooperations', 'sets', 'artifacts', 'potions', 'reactions',
  'waves', 'blessings', 'events'
];
// 单位配置中引用规范来源 ID 的通用字段名（非门派/套装特判）
const OWNER_REF_KEYS = [
  'artifactId', 'potionIds', 'skillIds', 'bondId', 'coopId',
  'daoyunId', 'setIds', 'sectId', 'subSectId', 'uniquePassiveId'
];

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const num = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

/** 静态收集 cfg 全部来源的 hooks，按 priorityClass 降序、owner 编组序号升序、收集序升序 */
function buildHookIndex(cfg) {
  const allHooks = Object.fromEntries(HOOKS.map(h => [h, []]));
  const root = isObj(cfg?.CONFIG) ? cfg.CONFIG : cfg;
  if (!isObj(root)) return allHooks;
  const sourceKeys = SOURCE_ORDER.filter(k => isObj(root[k]) || Array.isArray(root[k]));
  let collectSeq = 0;
  const collect = (node, source, path, owner, lastId = null) => {
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) collect(node[i], source, `${path}[${i}]`, owner, lastId);
      return;
    }
    if (!isObj(node)) return;
    const nextOwner = (node.id || node.name) ? node : owner;
    const idForHooks = node.id || lastId || source;
    if (Array.isArray(node.hooks)) {
      for (let i = 0; i < node.hooks.length; i++) {
        const raw = node.hooks[i];
        if (!isObj(raw) || !HOOK_SET.has(raw.hook)) continue;
        allHooks[raw.hook].push({
          ...raw,
          source,
          sourceId: String(idForHooks),
          path: `${path}.hooks[${i}]`,
          ownerGroupIndex: Number.isInteger(nextOwner?.groupIndex) ? nextOwner.groupIndex : -1,
          priority: PRIORITY_CLASS[raw.priorityClass] ?? 0,
          collectSeq: collectSeq++
        });
      }
    }
    for (const k of Object.keys(node)) {
      if (k === 'hooks') continue;
      collect(node[k], source, `${path}.${k}`, nextOwner, idForHooks);
    }
  };
  for (const source of sourceKeys) collect(root[source], source, source, null);
  for (const hook of HOOKS) {
    allHooks[hook].sort((a, b) => b.priority - a.priority
      || a.ownerGroupIndex - b.ownerGroupIndex
      || a.collectSeq - b.collectSeq);
  }
  return allHooks;
}

/** 运行时按编组序号解析条目归属（全局规则为 -1，优先于单位规则） */
function resolveOwnerGroupIndex(entry, ctx, unitBySource) {
  if (Number.isInteger(ctx.owner?.groupIndex) && unitBySource.has(entry.sourceId)) return ctx.owner.groupIndex;
  const u = unitBySource.get(entry.sourceId);
  if (u) return u.groupIndex;
  if (Number.isInteger(ctx.actor?.groupIndex)) return ctx.actor.groupIndex;
  return entry.ownerGroupIndex;
}

const GLOBAL_SOURCES = new Set(['waves', 'blessings', 'events', 'elements', 'constants', 'attributes']);
const ROUND_WIDE_HOOKS = new Set(['ON_BATTLE_INIT', 'ON_ROUND_START', 'BUILD_ACTION_QUEUE', 'CHECK_WIN', 'ON_BATTLE_END']);
const DEFENSIVE_HOOKS = new Set(['APPLY_SHIELD', 'ON_HP_LOSS', 'ON_REFLECT']);
const PET_LINK_SOURCES = new Set(['pets', 'bonds', 'cooperations']);

function petOfHero(hero, units) {
  if (!hero || hero.kind !== 'HERO') return null;
  return (units || []).find(u => u && u.side === hero.side && u.kind === 'PET' && Number(u.groupIndex) === Number(hero.groupIndex) + 5) || null;
}
function flagsObj(c) {
  if (!c.state) c.state = {};
  if (!isObj(c.state.flags)) c.state.flags = {};
  return c.state.flags;
}
/** 结算期标记位的归属单位：owner* 记在主人（HEXO）身上，其余记在当前施法者身上 */
function flagHost(c, key) {
  if (typeof key === 'string' && key.startsWith('owner')) {
    if (c.actor?.kind === 'HERO') return c.actor;
    if (c.owner?.kind === 'HERO') return c.owner;
    if (c.target?.kind === 'HERO') return c.target;
  }
  return c.actor || c.owner || c.target || null;
}
function setRuntimeFlag(c, key, value) {
  if (!key) return;
  const host = flagHost(c, key);
  if (host) {
    if (!isObj(host.flags)) host.flags = {};
    host.flags[key] = value;
  }
  // 非 owner* 的回合级标记同时镜像到 state.flags，供跨作用域读取；owner* 仅记在主人身上避免双方串味
  if (!(typeof key === 'string' && key.startsWith('owner'))) flagsObj(c)[key] = value;
}
function queueFlag(c, key, item) {
  const f = flagsObj(c);
  if (!Array.isArray(f[key])) f[key] = [];
  f[key].push(item);
}
const scopeOf = ctx => ctx?.executionScope || ctx?.meta?.executionScope || ctx?.meta || {};

/** 套装已穿戴件数：setCounts 条目为 {count,tier,...} 对象或数字，缺省返回 null（无信息） */
function setPiecesOf(unit, sid) {
  const v = unit?.setCounts?.[sid];
  if (v == null) return null;
  if (isObj(v)) return num(v.count ?? v.pieces ?? 0, 0);
  return num(v, 0);
}

function entryHasSource(entry, unit) {
  const sid = entry.sourceId || '';
  switch (entry.source) {
    case 'sects': return unit.sectId === sid;
    case 'daoyun': return unit.daoyunId === sid;
    case 'pets': return unit.uniquePassiveId === sid || unit.name === entry.name || unit.petId === sid;
    case 'bonds': return unit.bondId === sid;
    case 'cooperations': return unit.coopId === sid;
    case 'artifacts': return unit.artifactId === sid;
    case 'sets': return (setPiecesOf(unit, sid) ?? 0) >= num(entry.pieces, 2);
    case 'hero-skills': case 'pet-skills': return Array.isArray(unit.skillIds) && unit.skillIds.includes(sid);
    default: return false;
  }
}

/** 来源归属：条目在当前作用域是否活跃 */
function entryActive(entry, ctx) {
  const sid = entry.sourceId || '';
  const sc = scopeOf(ctx);
  const units = ctx.state?.units || [];
  switch (entry.source) {
    case 'waves': {
      // 周常灵波以 code（P1/C2/L3）登记于 activeWaves，规则条目 sourceId 为 wave_p1 形式：双向匹配
      const active = ctx.state?.flags?.activeWaves || [];
      const code = String(sid).replace(/^wave_/i, '').toUpperCase();
      return active.includes(sid) || active.includes(entry.waveId) || active.includes(code)
        || (entry.code ? active.includes(entry.code) : false);
    }
    case 'blessings': return (ctx.state?.flags?.blessings || []).includes(sid);
    case 'events': return (ctx.state?.flags?.events || []).includes(sid);
    case 'reactions': return !sc.reactionId || sc.reactionId === sid || sc.reactionName === entry.name;
    case 'statuses': return !sc.statusId || sc.statusId === sid || (sc.activeStatusIds || []).includes(sid);
    case 'potions': return sc.potionId === sid;
    case 'hero-skills': case 'pet-skills': {
      if (sc.skillId) return sc.skillId === sid;
      return Boolean(ctx.actor?.skillIds?.includes(sid));
    }
    case 'sects': return units.filter(u => u.status === 'STANDING').some(u => u.sectId === sid);
    case 'daoyun': return units.filter(u => u.status === 'STANDING').some(u => u.daoyunId === sid);
    case 'pets': return units.filter(u => u.status === 'STANDING').some(u => entryHasSource(entry, u));
    case 'bonds': return units.filter(u => u.status === 'STANDING').some(u => u.bondId === sid);
    case 'cooperations': return units.filter(u => u.status === 'STANDING').some(u => u.coopId === sid);
    case 'sets': return units.filter(u => u.status === 'STANDING').some(u => (setPiecesOf(u, sid) ?? 0) >= num(entry.pieces, 2));
    case 'artifacts': return units.filter(u => u.status === 'STANDING').some(u => u.artifactId === sid);
    default: return true;
  }
}

/** 返回该条目的作用主体单位；空数组代表全局作用域（仅 GLOBAL_SOURCES 允许） */
function ownerUnitsFor(entry, ctx, hookName) {
  const sc = scopeOf(ctx);
  const sid = entry.sourceId || '';
  const units = ctx.state?.units || [];
  if (GLOBAL_SOURCES.has(entry.source)) return [];
  if (entry.source === 'potions') return ctx.actor ? [ctx.actor] : [];
  if (entry.source === 'reactions' || entry.source === 'statuses') {
    return ctx.target ? [ctx.target] : [];
  }
  if (entry.source === 'hero-skills' || entry.source === 'pet-skills') {
    if (sc.skillId === sid) return ctx.actor ? [ctx.actor] : [];
    if (ROUND_WIDE_HOOKS.has(hookName) && !ctx.actor) {
      return units.filter(u => u.status === 'STANDING' && entryHasSource(entry, u));
    }
    const inAtkPhase = hookName === 'PRE_DAMAGE' || hookName === 'CALC_DAMAGE';
    if (inAtkPhase) {
      const out = [];
      const push = u => { if (u && entryHasSource(entry, u) && !out.includes(u)) out.push(u); };
      push(ctx.actor);
      if (ctx.target?.kind === 'PET') push(ctx.target);
      else if (ctx.target?.kind === 'HERO' && hookName === 'PRE_DAMAGE') push(petOfHero(ctx.target, units));
      return out;
    }
    if (DEFENSIVE_HOOKS.has(hookName)) {
      // 受击/护盾类：仅受击方自身携带该技能/被动时生效
      if (ctx.target && entryHasSource(entry, ctx.target)) return [ctx.target];
      return [];
    }
    // 其它行动期钩子：仅当前行动者自身携带时以行动者为主体触发
    if (ctx.actor && entryHasSource(entry, ctx.actor)) return [ctx.actor];
    return [];
  }
  // 协战由灵宠携带，但「主人获 RP 时同步」等效果在主人行动结束时触发
  if (entry.source === 'cooperations' && hookName === 'ON_ACTION_DONE' && ctx.actor?.kind === 'HERO') {
    const pet = units.find(u => u.side === ctx.actor.side && u.kind === 'PET'
      && u.groupIndex === ctx.actor.groupIndex + 5 && u.coopId === sid && u.status === 'STANDING');
    return pet ? [pet] : [];
  }
  // 灵宠被动 / 羁绊 / 协战：灵宠携带，主人行动或受击时以该宠为主体触发
  if (PET_LINK_SOURCES.has(entry.source)) {
    const matches = units.filter(u => u && u.status === 'STANDING' && entryHasSource(entry, u));
    if (!matches.length) return [];
    const has = u => Boolean(u && entryHasSource(entry, u));
    if (hookName === 'ON_DOWNED') {
      const hero = units.find(u => u && u.id === ctx.state?.flags?.lastDownedHeroId);
      const p = hero ? petOfHero(hero, units) : null;
      if (has(p)) return [p];
    }
    if (entry.source === 'pets' && ctx.target?.kind === 'PET' && has(ctx.target)) return [ctx.target];
    const attackHooks = hookName === 'PRE_DAMAGE' || hookName === 'CALC_DAMAGE';
    if (attackHooks) {
      const out = [];
      const push = u => { if (u && has(u) && !out.includes(u)) out.push(u); };
      if (has(ctx.actor)) push(ctx.actor);
      if (ctx.actor?.kind === 'HERO') push(petOfHero(ctx.actor, units));
      if (has(ctx.target)) push(ctx.target);
      if (ctx.target?.kind === 'HERO') push(petOfHero(ctx.target, units));
      return out;
    }
    if (DEFENSIVE_HOOKS.has(hookName)) {
      if (has(ctx.target)) return [ctx.target];
      if (ctx.target?.kind === 'HERO') { const p = petOfHero(ctx.target, units); if (has(p)) return [p]; }
      if (has(ctx.actor)) return [ctx.actor];
      if (ctx.actor?.kind === 'HERO') { const p = petOfHero(ctx.actor, units); if (has(p)) return [p]; }
      return [];
    }
    if (ROUND_WIDE_HOOKS.has(hookName)) return matches;
    if (has(ctx.actor)) return [ctx.actor];
    if (ctx.actor?.kind === 'HERO') { const p = petOfHero(ctx.actor, units); if (has(p)) return [p]; }
    if (ctx.target && has(ctx.target)) return [ctx.target];
    return [];
  }
  const matches = units.filter(u => u.status === 'STANDING' && entryHasSource(entry, u));
  if (!matches.length) return [];
  // 攻击结算期：攻方持有（增伤类）与守方持有（减伤/反噬类，如离火镜）分别结算
  if (hookName === 'PRE_DAMAGE' || hookName === 'CALC_DAMAGE') {
    if (ctx.actor && entryHasSource(entry, ctx.actor)) return [ctx.actor];
    if (ctx.target && entryHasSource(entry, ctx.target)) return [ctx.target];
    return [];
  }
  // 受击/护盾类钩子的主体是受击方（炽炎护体、冰棱甲、火盾、磐岩守心套等）
  if (DEFENSIVE_HOOKS.has(hookName)) {
    if (ctx.target && entryHasSource(entry, ctx.target)) return [ctx.target];
    if (ctx.actor && entryHasSource(entry, ctx.actor)) return [ctx.actor];
    return [];
  }
  // 回合级/全局级钩子允许所有持有者分别结算（雷音鼓、慑魂铃、套装开局、补天玉等）
  if (ROUND_WIDE_HOOKS.has(hookName)) return matches;
  // 当前行动者拥有该来源时，只以其为主体触发（避免同门派双方互相触发）
  if (ctx.actor && entryHasSource(entry, ctx.actor)) return [ctx.actor];
  if (ctx.actor?.kind === 'PET') {
    const o = ownerOf(ctx.actor, ctx.state);
    if (o && entryHasSource(entry, o)) return [o];
  }
  return [];
}

function collectOwnerUnits(state) {
  const map = new Map();
  for (const u of state?.units || []) {
    if (!isObj(u)) continue;
    for (const k of OWNER_REF_KEYS) {
      const v = u[k];
      if (typeof v === 'string' && v && !map.has(v)) map.set(v, u);
      if (Array.isArray(v)) for (const id of v) if (typeof id === 'string' && !map.has(id)) map.set(id, u);
    }
  }
  return map;
}

/** 安全求值：异常一律降级为 fallback（when.expr 异常视为 false） */
function safeEval(src, evalCtx, fallback = 0) {
  if (src == null || src === '') return fallback;
  try {
    const v = evalExpr(src, evalCtx);
    return v === undefined ? fallback : v;
  } catch {
    return fallback;
  }
}

function makeEvalCtx(ctx) {
  const evalCtx = Object.create(ctx);
  Object.defineProperties(evalCtx, {
    round: { value: ctx.state?.round ?? ctx.round ?? 0, enumerable: true },
    actionSeq: { value: ctx.state?.actionSeq ?? ctx.actionSeq ?? 0, enumerable: true },
    flags: { value: ctx.state.flags, enumerable: true }
  });
  return evalCtx;
}

function ensureContext(ctx) {
  const c = ctx || {};
  if (!isObj(c.state)) c.state = {};
  if (!isObj(c.state.flags)) c.state.flags = {};
  if (!isObj(c.services)) c.services = {};
  return c;
}

/** 写入临时相邻存活字段（表达式 adjacentAlive() / state.adjacentAlive 使用） */
function setAdjacentAlive(ctx) {
  const prev = Object.prototype.hasOwnProperty.call(ctx.state, 'adjacentAlive')
    ? { exists: true, value: ctx.state.adjacentAlive }
    : { exists: false };
  const anchorId = ctx.target?.id || ctx.actor?.id || ctx.owner?.id;
  let ids = [];
  if (anchorId && Array.isArray(ctx.state.units)) {
    try { ids = adjacentUnitIds(ctx.state, anchorId); } catch { ids = []; }
  }
  ctx.state.adjacentAlive = ids;
  return () => {
    if (prev.exists) ctx.state.adjacentAlive = prev.value;
    else delete ctx.state.adjacentAlive;
  };
}

/** 公示事件：优先委托 services.emit，事件类型未登记时降级为 LOG，绝不崩溃 */
function emitPublic(ctx, type, payload = {}, extra = {}) {
  const services = ctx.services || {};
  const fullExtra = {
    actorId: extra.actorId ?? ctx.actor?.id ?? null,
    targetIds: extra.targetIds ?? (ctx.target?.id ? [ctx.target.id] : []),
    ...extra
  };
  const tryEmit = t => {
    try { return services.emit(t, payload, fullExtra); } catch { return null; }
  };
  if (typeof services.emit === 'function') {
    const ev = tryEmit(type);
    if (ev !== null) return ev;
    if (type !== 'LOG') {
      const log = tryEmit('LOG');
      if (log !== null) return log;
    }
  }
  if (ctx.state) {
    const safe = EVENT_TYPES.includes(type) ? type : 'LOG';
    const p = safe === type ? payload : { event: type, ...payload };
    try {
      return emitEvent(ctx.state, safe, p, {
        actorId: fullExtra.actorId,
        targetIds: fullExtra.targetIds,
        rollLogs: fullExtra.rollLogs || []
      });
    } catch { return null; }
  }
  return null;
}

/** 确定性掷骰：rng.roll(stream, threshold, meta) 或 rng.stream(name).next() */
function rollChance(ctx, executorRng, chance, op, evalCtx) {
  if (chance == null || chance >= 1) return { hit: true, rollLogs: [] };
  if (chance <= 0) return { hit: false, rollLogs: [] };
  const rng = ctx.rng || executorRng;
  const stream = op.rngStream || 'RNG_EFFECT';
  const meta = { sourceId: op.sourceId ?? null, op: op.op };
  if (typeof rng?.roll === 'function') {
    try {
      const r = rng.roll(stream, chance, meta);
      return { hit: !!r?.hit, rollLogs: r ? [r] : [] };
    } catch { /* 降级到 stream */ }
  }
  const next = typeof rng?.stream === 'function'
    ? (() => { try { return Number(rng.stream(stream).next()); } catch { return null; } })()
    : (typeof rng?.next === 'function' ? Number(rng.next()) : null);
  if (next == null || !Number.isFinite(next)) return { hit: false, rollLogs: [] };
  const roll = next >= 0n || next >= 1 ? (typeof next === 'bigint' ? Number(next % (1n << 64n)) / Number(1n << 64n) : (next > 1 ? next / 4294967296 : next)) : 0;
  const log = { stream, threshold: chance, roll, hit: roll <= chance, ...meta };
  return { hit: log.hit, rollLogs: [log] };
}

function pickDeterministic(items, ctx, executorRng, op, evalCtx) {
  if (!items?.length) return null;
  if (op.choice != null) return items.includes(op.choice) ? op.choice : items[0];
  const rng = ctx.rng || executorRng;
  if (typeof rng?.roll === 'function') {
    for (let i = 0; i < items.length; i++) {
      try {
        if (rng.roll(op.rngStream || 'RNG_EFFECT', 1 / (items.length - i), { pick: items[i] })?.hit) return items[i];
      } catch { break; }
    }
  }
  return items[0];
}

function valueOf(op, keys, evalCtx, fallback = 0) {
  for (const k of keys) {
    if (typeof op[k] === 'string') return safeEval(op[k], evalCtx, fallback);
    if (op[k] != null) return num(op[k], fallback);
  }
  return fallback;
}

function ownerOf(unit, state) {
  if (!unit || !state?.units) return null;
  if (unit.ownerId) return state.units.find(u => u.id === unit.ownerId) || null;
  if (unit.kind === 'PET' || unit.groupIndex >= 5) {
    return state.units.find(u => u.side === unit.side && u.groupIndex === unit.groupIndex - 5) || null;
  }
  return state.units.find(u => u.side === unit.side && u.groupIndex === unit.groupIndex + 5) || null;
}

function livingUnits(state, side) {
  return (state?.units || []).filter(u => u && (!side || u.side === side) && u.status === 'STANDING')
    .sort((a, b) => a.groupIndex - b.groupIndex);
}

/** 当前回合数（标志到期/冷却统一取 state.round） */
function curRound(c) { return num(c?.state?.round, 0); }

/** 从确定性 RNG 取 [0,1) 随机小数（用于随机选目标/复活单位），不消费全局随机 */
function pickRoll(c, executorRng, op = {}) {
  const rng = c.rng || executorRng;
  const stream = op.rngStream || 'RNG_EFFECT';
  if (typeof rng?.roll === 'function') {
    try {
      const r = rng.roll(stream, 1, { tag: op.tag || 'PICK' });
      if (r && Number.isFinite(Number(r.roll))) return Math.max(0, Math.min(0.999999999, Number(r.roll)));
    } catch { /* fall through */ }
  }
  if (typeof rng?.stream === 'function') {
    try {
      const st = rng.stream(stream);
      const v = typeof st?.nextUnit === 'function' ? Number(st.nextUnit()) : Number(st?.next?.());
      if (Number.isFinite(v)) return Math.max(0, Math.min(0.999999999, v >= 1 ? v / 4294967296 : v));
    } catch { /* fall through */ }
  }
  return 0;
}

/** 目标级表达式变量（stacks('x') / mark('x') 等辅助函数按目标单位读取） */
function tCtxVars(evalCtx, c, u) {
  return {
    target: u, actor: c.actor, owner: c.owner, state: c.state,
    services: c.services, round: evalCtx?.round ?? c.state?.round ?? 0
  };
}

function sideOf(ctx, target) {
  return target?.side || ctx.actor?.side || ctx.owner?.side || '*';
}

function resolveOpTargets(op, ctx, evalCtx, executorRng, meta = {}) {
  const raw = op.target || op.targetScope;
  const units = ctx.state?.units || [];
  const actor = ctx.actor;
  const target = ctx.target;
  const side = sideOf(ctx, actor);
  const enemySide = side === 'A' ? 'B' : side === 'B' ? 'A' : null;
  const self = actor ? [actor] : [];
  const main = target ? [target] : [];
  const lowestAlly = (excludeId = null) => {
    const list = livingUnits(ctx.state, side).filter(u => u.id !== excludeId);
    list.sort((a, b) => (a.hp / Math.max(1, a.maxHp)) - (b.hp / Math.max(1, b.maxHp)) || a.groupIndex - b.groupIndex);
    return list;
  };
  let out = [];
  switch (raw) {
    case 'self': case 'SELF': out = self; break;
    case 'allySingle': case 'chosenAlly': {
      if (target && (!side || target.side === side)) out = main;
      else out = lowestAlly().slice(0, 1);
      break;
    }
    case 'target': case 'mainTarget': case 'ownerTarget':
      out = target ? main : (actor ? self : []); break;
    case 'allyAll': case 'allAllies': out = livingUnits(ctx.state, side); break;
    case 'allEnemies': case 'enemyAll': case 'enemy_all': out = livingUnits(ctx.state, enemySide); break;
    case '敌全体': case '敌方全体': case '敌全': out = livingUnits(ctx.state, enemySide); break;
    case '敌单': case '主目标': out = target ? main : []; break;
    case '自身': out = self; break;
    case 'ownerAndSelf': case '自身与主人': {
      // 灵宠来源效果同时作用于灵宠与其主人（如羁绊「追猎本能」主人与灵宠攻击均生效）
      const o = actor?.kind === 'PET' ? ownerOf(actor, ctx.state) : (actor ? petOfHero(actor, units) : null);
      out = [...new Set([...self, ...(o ? [o] : [])])];
      break;
    }
    case '友全体': case '友方全体': out = livingUnits(ctx.state, side); break;
    case '友单': out = (target && target.side === side) ? main : lowestAlly(actor?.id).slice(0, 1); break;
    case '气血最低友方': case '最低友方': out = lowestAlly(actor?.id).slice(0, 1); break;
    case '自身与气血最低友方': out = [...new Set([...self, ...lowestAlly(actor?.id).slice(0, 1)])]; break;
    case 'owner': {
      // 灵宠视角的「主人」：由当前作用主体（actor）的真实主人决定
      let o = null;
      if (actor?.kind === 'PET') o = ownerOf(actor, ctx.state);
      else if (actor?.kind === 'HERO') o = actor;
      if (!o && ctx.owner && ctx.owner.kind === 'HERO') o = ctx.owner;
      out = o ? [o] : [];
      break;
    }
    case 'pet': {
      const p = actor?.kind === 'PET' ? actor
        : (actor ? petOfHero(actor, units)
          : (ownerOf(actor || target, ctx.state) ? petOfHero(ownerOf(actor || target, ctx.state), units) : null));
      out = p ? [p] : [];
      break;
    }
    case 'attacker': case 'ATTACKER':
      out = ctx.attacker ? [ctx.attacker] : (target ? main : []); break;
    case 'allAttackers': case 'attackers': {
      const ids = ctx.attackers || ctx.state?.flags?.attackers?.[target?.id] || [];
      const list = ids.map(id => units.find(u => u.id === id)).filter(Boolean);
      out = list.length ? list : (ctx.attacker ? [ctx.attacker] : []);
      break;
    }
    case 'allyLowestHpPercentStanding': case 'lowestStandingAlly':
      out = lowestAlly().slice(0, 1); break;
    case 'selfAndRandomAlly': {
      const others = livingUnits(ctx.state, side).filter(u => u.id !== actor?.id);
      const pick = others.length ? pickDeterministic(others, ctx, executorRng, op, evalCtx) : null;
      out = [...self, ...(pick ? [pick] : [])];
      break;
    }
    case 'selfAndAllyLowestHpPercentStanding': {
      const extra = lowestAlly(actor?.id).slice(0, 1);
      out = [...self, ...extra];
      break;
    }
    case 'ALL_UNITS': out = units.filter(u => u && u.status === 'STANDING').sort((a, b) => a.groupIndex - b.groupIndex); break;
    case 'ALL_HEROES': out = units.filter(u => u && u.status === 'STANDING' && u.kind === 'HERO')
      .sort((a, b) => a.groupIndex - b.groupIndex); break;
    case 'highestSpeedEnemy': {
      const list = livingUnits(ctx.state, enemySide);
      list.sort((a, b) => b.speed - a.speed || a.groupIndex - b.groupIndex);
      out = list.slice(0, 1);
      break;
    }
    case 'ADJACENT_ENEMIES': case 'adjacent': case '周围敌方': case 'adjacentEnemies': {
      const anchorId = target?.id || actor?.id;
      try {
        out = adjacentUnitIds(ctx.state, anchorId).map(id => units.find(u => u.id === id)).filter(Boolean);
      } catch { out = []; }
      if ((raw === 'ADJACENT_ENEMIES' || raw === '周围敌方' || raw === 'adjacentEnemies') && enemySide) {
        out = out.filter(u => u.side === enemySide);
      }
      break;
    }
    case undefined: case null: {
      // 全局规则（如祝福 ON_BATTLE_INIT / ON_ROUND_START 无 actor/target 上下文）默认作用于全体存活单位
      if (!actor && !target) {
        out = units.filter(u => u && u.status === 'STANDING');
        break;
      }
      // 默认目标：攻击结算期的输出类修正（MOD_STAT/标记）作用于施法者本人；
      // 受击类效果（护盾/守势/伤害/治疗）作用于受击方；其余按 op 语义
      const inDamagePhase = ['PRE_DAMAGE', 'CALC_DAMAGE', 'APPLY_SHIELD', 'ON_HP_LOSS'].includes(meta.hook);
      if (op.op === 'MOD_STAT' && ['downPerStack', 'increaseByStatusStacks'].includes(op.mode)) {
        out = target ? main : [];
      } else if (inDamagePhase && actor && target) {
        if (op.op === 'MOD_STAT' || op.op === 'REFLECT') out = self;
        else if (op.op === 'SET_FLAG' && op.turns == null && !String(op.key || op.flag || '').startsWith('owner')) out = self;
        else out = main;
      } else if (op.op === 'MOD_STAT' || op.op === 'SET_GUARD' || op.op === 'GAIN_MP' || op.op === 'GAIN_RP' || op.op === 'GAIN_SPIRIT') {
        out = actor ? self : (target ? main : []);
      } else if (op.op === 'HEAL' || op.op === 'SHIELD' || op.op === 'CLEANSE' || op.op === 'REMOVE_STATUS') {
        out = target ? main : self;
      } else if (op.op === 'REFLECT') {
        out = self;
      } else {
        out = target ? main : self;
      }
      break;
    }
    default:
      out = target ? main : self;
  }
  if (op.targetCount != null) out = out.slice(0, Math.max(0, num(op.targetCount, out.length)));
  if (op.all === false && out.length > 1) out = out.slice(0, 1);
  return [...new Set(out)];
}

function findStatus(unit, statusId) {
  return (unit?.statuses || []).find(s => s && s.statusId === statusId) || null;
}

function mutateStatus(unit, op, action, evalCtx, sourceId) {
  if (!unit || !op.statusId) return null;
  if (!Array.isArray(unit.statuses)) unit.statuses = [];
  const stacks = Math.max(0, Math.round(num(valueOf(op, ['stacks', 'stacksExpr', 'value'], evalCtx, 1), 1)));
  const turns = Math.max(0, num(valueOf(op, ['turns', 'duration', 'extendTurns'], evalCtx, 1), 1));
  const maxStacks = num(op.maxStacks ?? op.stacksMax, 3);
  let st = findStatus(unit, op.statusId);
  if (action === 'REMOVE') {
    if (!st) return null;
    if (op.mode === 'ALL' || op.mode === 'KEEP_ONE') {
      const keep = op.mode === 'KEEP_ONE' ? Math.max(0, num(op.keepStacks, 1)) : 0;
      const left = Math.max(keep, (st.stacks || 1) - Math.max(1, stacks));
      if (left <= 0) unit.statuses = unit.statuses.filter(s => s !== st);
      else st.stacks = left;
    } else {
      st.stacks = (st.stacks || 1) - Math.max(1, stacks);
      if (st.stacks <= 0) unit.statuses = unit.statuses.filter(s => s !== st);
    }
    return { statusId: op.statusId, removed: true };
  }
  if (action === 'REFRESH') {
    if (!st) {
      st = { statusId: op.statusId, stacks: Math.max(1, stacks), turns, sourceId };
      unit.statuses.push(st);
    } else {
      st.turns = (op.extendTurns != null ? (st.turns || 0) : 0) + turns;
      if (op.stacks != null || op.stacksExpr != null) st.stacks = op.allowExceedMax
        ? (st.stacks || 0) + stacks
        : Math.min(maxStacks, (st.stacks || 0) + stacks);
    }
    return st;
  }
  // ADD / STACK
  if (!st) {
    st = { statusId: op.statusId, stacks: Math.max(1, stacks), turns, sourceId };
    unit.statuses.push(st);
  } else {
    st.stacks = op.allowExceedMax ? (st.stacks || 0) + stacks : Math.min(maxStacks, (st.stacks || 0) + stacks);
    if (turns > 0) st.turns = Math.max(st.turns || 0, turns);
  }
  if (op.dotBase != null) st.dotBase = num(op.dotBase, 0);
  return st;
}

const POSITIVE_STATUS_SET = new Set(['shield', 'taunt', 'guard']);

/** op 级守卫条件（whenMarkAtLeast / whenStatus / whenNoNegativeStatus / whenCrit / duringBuff） */
function opGuardOk(op, c, evalCtx) {
  if (op.whenMarkAtLeast) {
    const w = op.whenMarkAtLeast;
    const markId = w.markId || w.mark || 'jianyi';
    const stacks = num(w.stacks, 1);
    const holder = c.target?.marks?.[markId] != null ? c.target : (c.actor || c.target);
    if (num(holder?.marks?.[markId], 0) < stacks) return false;
  }
  if (op.whenStatus != null) {
    const list = Array.isArray(op.whenStatus) ? op.whenStatus : [op.whenStatus];
    const hosts = [c.target, c.actor].filter(Boolean);
    const ok = list.some(id => hosts.some(u => (u.statuses || []).some(st => st.statusId === id && (st.turns == null || st.turns > 0))));
    if (!ok) return false;
  }
  const holding = id => {
    const list = (c.target?.statuses || []).concat(c.actor?.statuses || []);
    return list.some(st => st && st.statusId === id && (st.turns == null || st.turns > 0));
  };
  if (op.whenNoNegativeStatus) {
    const u = c.target || c.actor;
    if (u && (u.statuses || []).some(st => !POSITIVE_STATUS_SET.has(st.statusId))) return false;
  }
  if (op.whenHasStatus != null) {
    const list = Array.isArray(op.whenHasStatus) ? op.whenHasStatus : [op.whenHasStatus];
    if (!list.some(id => holding(id))) return false;
  }
  if (op.whenCrit) {
    if (!scopeOf(c).lastCrit) return false;
  }
  if (op.whenSkillType != null) {
    const st = scopeOf(c).skillType;
    if (op.whenSkillType === '治疗') { if (st !== '治疗') return false; }
    else if (st !== op.whenSkillType) return false;
  }
  if (op.whenReaction != null) {
    if (scopeOf(c).reactionName !== op.whenReaction) return false;
  }
  if (op.onFreezeEnd) {
    if (!holding('freeze')) return false;
  }
  if (op.excludeArtifactFreeze) {
    const u = c.target || c.actor;
    if (u?.flags?.freezeFromArtifact) return false;
  }
  if (op.onFreezeBreak) {
    const sc = scopeOf(c);
    if (!(sc.freezeBroken || holding('freeze'))) return false;
  }
  if (op.onShieldBreak) {
    const sc = scopeOf(c);
    if (!(sc.shieldBroken || flagsObj(c).shieldBroken)) return false;
  }
  if (op.onTauntEnd) {
    const u = c.target || c.actor;
    const taunt = (u?.statuses || []).find(st => st.statusId === 'taunt');
    if (!taunt || (taunt.turns != null && taunt.turns > 1)) return false;
  }
  if (op.trigger === 'crit' && !scopeOf(c).lastCrit) return false;
  if (op.duringBuff) {
    const u = c.actor;
    const arr = u?.buffs?.[op.duringBuff];
    const round = c.state?.round ?? 0;
    const active = Array.isArray(arr) && arr.some(b => !b.turns || round <= num(b.appliedRound, 0) + num(b.turns, 1) - 1);
    if (!active) return false;
  }
  return true;
}

/**
 * 执行原子 Op 列表。优先委托 ctx.services，其余直接修改 ctx.actor / ctx.target 并 emit 公示。
 * 未识别 op 记录告警（WARN 公示）但不崩溃。
 */
function executeOpsWithEnv(ops, ctx, meta, executorRng, resourceReg) {
  if (!Array.isArray(ops)) return [];
  const c = ensureContext(ctx);
  const evalCtx = makeEvalCtx(c);
  const results = [];
  const sourceId = meta.sourceId ?? null;

  for (const op of ops) {
    if (!isObj(op)) continue;
    const name = op.op;
    if (!OP_SET.has(name)) {
      emitPublic(c, 'LOG', { level: 'WARN', code: 'UNKNOWN_OP', op: name, sourceId, desc: op.desc || null });
      results.push({ op: name, skipped: true, reason: 'UNKNOWN_OP' });
      continue;
    }
    // 套装 ON_BATTLE_INIT 的 MOD_STAT 已在 M01 属性派生阶段（derive setCounts.statOps）计入基础属性，避免重复结算
    if (meta.source === 'sets' && meta.hook === 'ON_BATTLE_INIT' && name === 'MOD_STAT') {
      results.push({ op: name, skipped: true, reason: 'APPLIED_IN_DERIVE', sourceId });
      continue;
    }
    if (op.disabled === true || (name === 'GAIN_RP' && op.mode === 'carryOverflow')) {
      results.push({ op: name, skipped: true, reason: 'AUTHORITATIVE_CORE' });
      continue;
    }

    // 3.4 资源竞争：额外行动按编组序号先到先得（runHook 已按编组序号升序排列）
    if (EXTRA_ACTION_OPS.has(name) && meta.hook) {
      const side = sideOf(c, c.actor);
      const rk = `extraAction|${c.state.round ?? 0}|${side}`;
      if (resourceReg.has(rk)) {
        emitPublic(c, 'LOG', { level: 'INFO', code: 'RESOURCE_TAKEN', op: name, sourceId, desc: op.desc || null });
        results.push({ op: name, skipped: true, reason: 'RESOURCE_TAKEN' });
        continue;
      }
      resourceReg.set(rk, { op: name, sourceId, hook: meta.hook, round: c.state.round ?? 0, side });
    }

    const isStatusOp = name === 'ADD_STATUS' || name === 'STACK_STATUS' || name === 'REFRESH_STATUS' || name === 'TAUNT';
    // 冷却（回合制）：同来源同语义 op 在冷却期内跳过
    const cdKey = op.cooldown != null || op.cooldownTurns != null
      ? `opCd:${sourceId || ''}:${name}:${op.reactionId || op.statusId || op.stat || op.desc || ''}` : null;
    if (cdKey && isObj(c.state?.flags)) {
      const until = num(c.state.flags[cdKey], 0);
      const roundNow = num(c.state.round, 0);
      if (until > roundNow) { results.push({ op: name, skipped: true, reason: 'COOLDOWN', sourceId }); continue; }
      const cd = num(op.cooldown ?? op.cooldownTurns, 0);
      if (cd > 0) c.state.flags[cdKey] = roundNow + cd;
    }
    const chance = valueOf(op, ['chance'], evalCtx, op.chance != null ? num(op.chance, 1) : 1);
    if (!opGuardOk(op, c, evalCtx)) {
      emitPublic(c, 'LOG', { level: 'INFO', code: 'OP_CONDITION_SKIP', op: name, sourceId, desc: op.desc || null });
      results.push({ op: name, skipped: true, reason: 'CONDITION' });
      continue;
    }
    let roll = { hit: true, rollLogs: [] };
    // REFLECT 只登记反弹能力（概率/倍率写入单位属性），实际掷骰在 reflectDamage 内按 reflectChance 执行
    if (!isStatusOp && name !== 'REFLECT') {
      roll = rollChance(c, executorRng, chance, op, evalCtx);
      if (!roll.hit) {
        emitPublic(c, 'LOG', { level: 'INFO', code: 'CHANCE_MISS', op: name, chance, sourceId, desc: op.desc || null }, { rollLogs: roll.rollLogs });
        results.push({ op: name, skipped: true, reason: 'CHANCE_MISS' });
        continue;
      }
    }
    const extra = roll.rollLogs.length ? { rollLogs: roll.rollLogs } : {};
    let targets = resolveOpTargets(op, c, evalCtx, executorRng, meta);
    // 3.4 每类每目标每时点最多触发 1 次：按「受影响单位 + 同类效果通道」逐目标仲裁
    // （同一灵宠携带的羁绊/协战/被动为不同效果通道时互不抑制，如追猎 +25% 与追猎本能无视防御可叠加）
    if (meta.arb && targets.length) {
      const opSig = name === 'MOD_STAT' ? `stat:${op.stat || ''}`
        : (name === 'ADD_STATUS' || name === 'STACK_STATUS' || name === 'REFRESH_STATUS') ? `${name}:${op.statusId || ''}`
          : name === 'SHIELD' ? 'SHIELD' : `op:${name}`;
      const kept = [];
      for (const u of targets) {
        if (!u) continue;
        const k = `${meta.arb.base}${u.id}|${opSig}|${meta.arb.round}|${meta.arb.actionSeq}`;
        if (meta.arb.reg.has(k)) {
          results.push({ op: name, skipped: true, reason: 'ARBITRATION', targetId: u.id, sourceId });
          continue;
        }
        meta.arb.reg.set(k, { sourceId, hook: meta.arb.hook });
        kept.push(u);
      }
      if (!kept.length) {
        emitPublic(c, 'LOG', { level: 'INFO', code: 'ARBITRATION_SKIPPED', op: name, sourceId, desc: op.desc || null, hook: meta.hook || null });
        continue;
      }
      targets = kept;
    }
    const services = c.services;
    const payload = { op: name, sourceId, desc: op.desc || null, hook: meta.hook || null };
    const sc = () => scopeOf(c);
    let effect = null;

    switch (name) {
      case 'DAMAGE': case 'TRUE_DAMAGE': {
        for (const u of targets) {
          const tCtx = makeEvalCtx({ ...c, target: u });
          const caster = c.actor || c.owner || u;
          const isSelf = (name === 'TRUE_DAMAGE' || name === 'DAMAGE')
            && (op.target === 'self' || op.targetScope === 'self' || (caster?.id && caster.id === u.id && op.target !== 'enemyAll' && op.target !== 'attacker'));
          if (isSelf) {
            let amount = valueOf(op, ['amount', 'value'], evalCtx, 0);
            if (!amount) {
              if (op.basis === 'currentHp') amount = Math.max(0, num(u.hp, 0)) * num(op.ratio, 0.1);
              else if (op.valuePctMaxHp != null) amount = num(u.maxHp, 0) * num(op.valuePctMaxHp, 0);
              else if (op.pctMaxHp != null) amount = num(u.maxHp, 0) * num(op.pctMaxHp, 0) * (op.perStack ? (findStatus(u, op.statusId)?.stacks || 1) : 1);
              else if (op.ratioOfMaxHp != null) amount = num(u.maxHp, 0) * num(op.ratioOfMaxHp, 0);
              else if (op.ratio != null) amount = num(u.maxHp, 0) * num(op.ratio, 0);
            }
            amount = Math.max(0, Math.min(Math.round(amount), Math.max(0, num(u.hp, 0) - num(op.minHp, 0))));
            if (amount <= 0) continue;
            const sCtx = { ...c, target: u, actor: caster };
            if (typeof services.applyDamage === 'function') {
              try {
                effect = services.applyDamage(sCtx, amount, {
                  eventType: 'SELF_DAMAGE', bypassShield: true, noHitRp: true,
                  applyDownedReduction: false, source: sourceId
                });
              } catch { u.hp = Math.max(num(op.minHp, 0), num(u.hp, 0) - amount); }
            } else {
              u.hp = Math.max(num(op.minHp, 0), num(u.hp, 0) - amount);
            }
            emitPublic(c, 'DAMAGE', { ...payload, amount, trueDamage: true, selfInflicted: true, targetId: u.id }, { ...extra, targetIds: [u.id] });
            continue;
          }
          let amount = 0;
          const mult = op.multiplier != null ? num(op.multiplier, 1) : 1;
          if (name === 'DAMAGE') {
            const synth = {
              id: `${sourceId || 'op'}:${name}`, name: op.desc || name,
              multiplier: op.multiplier != null ? num(op.multiplier, 1) : 1, hits: 1,
              damageType: op.damageType || op.attackType || (op.attackStat === 'atkMag' ? 'magic' : op.attackStat === 'atkPhys' ? 'physical' : undefined),
              attackStat: op.attackStat
            };
            const isSettleDot = op.mode === 'SETTLE_ALL_REMAINING_DOT' || op.mode === 'BURST_HALF_REMAINING_DOT';
            if (num(op.multiplier, 0) > 0 && !isSettleDot && op.basis !== 'jianyi' && typeof op.formula !== 'string' && typeof services.calcDamage === 'function') {
              try {
                amount = num(services.calcDamage({
                  ...tCtx, actor: caster, target: u,
                  meta: {
                    ...(c.meta || {}), skill: synth, skillId: synth.id,
                    noCrit: op.noCrit === true, forceHit: true,
                    ignoreFloat: op.ignoreFloat === true,
                    elementMultiplier: op.ignoreElement ? 1 : undefined,
                    ignoreDefenseRatio: op.ignoreDefense ? 1 : undefined,
                    eventType: op.noHitRp ? 'DOT' : 'DIRECT'
                  }
                }, false)?.final, 0);
              } catch { amount = 0; }
            }
            if (!amount) {
              const st = op.statusId ? findStatus(u, op.statusId) : null;
              const stacks = Math.max(0, num(st?.stacks, 0));
              const turns = Math.max(0, num(st?.turns, 0));
              const lvl = Math.max(1, stacks);
              if (typeof op.formula === 'string') {
                const vars = { ...tCtx, atkPhys: num(caster.atkPhys, 0), atkMag: num(caster.atkMag, 0), maxHp: num(u.maxHp, 0), hp: Math.max(0, num(u.hp, 0)), stacks, turns };
                amount = safeEval(op.formula, vars, 0);
              }
              if (!amount && op.mode === 'SETTLE_ALL_REMAINING_DOT') amount = num(u.maxHp, 0) * num(op.pctMaxHp, 0.08) * lvl * Math.max(1, turns);
              if (!amount && op.mode === 'BURST_HALF_REMAINING_DOT') {
                let sumTurns = turns;
                if (Array.isArray(st?.meta?.layerTurns)) sumTurns = st.meta.layerTurns.reduce((s, t) => s + Math.max(0, num(t, 0)), 0);
                amount = num(u.maxHp, 0) * num(op.pctMaxHpPerStack, 0.08) * sumTurns * 0.5;
              }
              if (!amount) amount = valueOf(op, ['amount', 'value'], tCtx, 0);
              if (!amount && op.basis === 'jianyi') amount = num(caster.atkPhys, 0) * mult * Math.max(1, num(caster.marks?.jianyi, 1));
              if (!amount && op.basis === 'damageDealt') amount = num(sc().actualDamageDealt, 0) * num(op.ratio ?? 1, 1);
              if (!amount && op.pctMaxHp != null) amount = num(u.maxHp, 0) * num(op.pctMaxHp, 0) * (op.perStack ? lvl : 1) * mult;
              if (!amount && op.pctMaxHpPerStack != null) amount = num(u.maxHp, 0) * num(op.pctMaxHpPerStack, 0) * lvl * Math.max(1, turns) * 0.5;
              if (!amount && op.valuePctMaxHp != null) amount = num(u.maxHp, 0) * num(op.valuePctMaxHp, 0) * mult;
              if (!amount && op.ratioOfMaxHp != null) amount = num(u.maxHp, 0) * num(op.ratioOfMaxHp, 0) * mult;
              if (!amount && op.ratio != null) amount = num(u.maxHp, 0) * num(op.ratio, 0) * mult;
              if (!amount && op.multiplier != null && op.basis !== 'jianyi') amount = num(caster[op.attackStat || 'atkPhys'], 0) * mult;
            }
          } else {
            amount = valueOf(op, ['amount', 'value'], tCtx, 0);
            if (!amount && typeof op.formula === 'string') {
              const vars = { ...tCtx, atkPhys: num(caster.atkPhys, 0), atkMag: num(caster.atkMag, 0), maxHp: num(u.maxHp, 0), hp: Math.max(0, num(u.hp, 0)) };
              amount = safeEval(op.formula, vars, 0);
            }
            if (!amount) {
              if (op.pctMaxHp != null) amount = num(u.maxHp, 0) * num(op.pctMaxHp, 0) * (op.perStack ? (findStatus(u, op.statusId)?.stacks || 1) : 1) * mult;
              else if (op.pctMaxHpPerStack != null) {
                const st = findStatus(u, op.statusId);
                const r = Math.max(0, num(st?.turns, 0));
                amount = num(u.maxHp, 0) * num(op.pctMaxHpPerStack, 0) * num(st?.stacks, 0) * r * 0.5;
              } else if (op.valuePctMaxHp != null) amount = num(u.maxHp, 0) * num(op.valuePctMaxHp, 0) * (op.perStack ? (findStatus(u, op.statusId)?.stacks || 1) : 1);
              else if (op.ratioOfMaxHp != null) amount = num(u.maxHp, 0) * num(op.ratioOfMaxHp, 0) * mult;
              else if (op.ratio != null) amount = num(u.maxHp, 0) * num(op.ratio, 0) * mult;
              else if (op.of === 'maxHp') amount = num(u.maxHp, 0) * num(op.ratio ?? 0.05, 0.05);
            }
          }
          amount = Math.max(0, Math.round(amount));
          if (amount <= 0) continue;
          const dCtx = { ...c, target: u, actor: caster };
          if (typeof services.applyDamage === 'function') {
            try {
              effect = services.applyDamage(dCtx, amount, {
                ...op, op: name, trueDamage: name === 'TRUE_DAMAGE',
                eventType: op.noHitRp ? 'DOT' : (name === 'TRUE_DAMAGE' ? 'REACTION' : 'DIRECT'),
                bypassShield: op.bypassShield === true || op.noShield === true,
                noHitRp: op.noHitRp === true || op.hitRp === false
              });
            } catch { u.hp = (u.hp ?? 0) - amount; }
          } else {
            u.hp = (u.hp ?? 0) - amount;
          }
        }
        break;
      }
      case 'HEAL': {
        for (const u of targets) {
          const canRevive = op.allowDowned === true || op.reviveDowned === true || op.revivePct != null || op.revive === true;
          if (u.status && u.status !== 'STANDING' && !canRevive) continue;
          if (u.status === 'DEAD' || u.status === 'DORMANT') continue;
          // 缠岩封愈（react_07）：禁疗期间治疗无效（扶起/复苏类除外）
          if (u.flags && u.flags.noHeal && !canRevive) {
            emitPublic(c, 'LOG', { level: 'INFO', code: 'HEAL_BLOCKED', targetId: u.id, sourceId, desc: op.desc || null });
            continue;
          }
          if (op.onlyActiveAttack && !sc().activeAttack) continue;
          const caster = c.actor || c.owner || u;
          const ratio = valueOf(op, ['ratio', 'ratioOfMaxHp', 'pctMaxHp', 'valuePctMaxHp'], evalCtx, 0);
          const mult = num(op.multiplier, 1);
          const basis = op.basis || '';
          const coeffTarget = op.applyTargetHealCoeff ? u : caster;
          const useCoeff = op.applyTargetHealCoeff || op.healCoeff || op.healCoeffScale || op.applyHealCoeff;
          const coeff = useCoeff && !op.ignoreHealCoeff
            ? num(coeffTarget.healCoeff ?? (1 + num(coeffTarget.ling, 0) * 0.02), 1) : 1;
          const healEffect = 1 + num(caster.healEffect, 0) + num(caster.buffs?.healEffect, 0);
          let amount = 0;
          if (op.amount === 'equalToOwnerHeal') {
            amount = num(sc().ownerHealAmount, 0)
              || num(c.state?.flags?.ownerHealAmount?.[c.owner?.id], 0)
              || num(c.state?.flags?.ownerHealAmount?.[c.actor?.id], 0);
          } else amount = valueOf(op, ['amount', 'value'], evalCtx, 0);
          if (!amount && typeof op.formula === 'string') {
            const vars = {
              ...evalCtx,
              atkMag: num(caster.atkMag, 0), atkPhys: num(caster.atkPhys, 0),
              maxHp: num(u.maxHp, 0), lostHp: Math.max(0, num(u.maxHp, 0) - Math.max(0, num(u.hp, 0))),
              hp: Math.max(0, num(u.hp, 0)), ling: num(caster.ling, 0),
              healCoeff: num(caster.healCoeff ?? (1 + num(caster.ling, 0) * 0.02), 1)
            };
            try { amount = num(evalExpr(op.formula, vars), 0); } catch { amount = 0; }
          }
          if (!amount) {
            const m = mult !== 1 ? mult : (ratio || 1);
            if (basis === 'atkMag' || op.attackStat === 'atkMag') amount = num(caster.atkMag, 0) * m * coeff;
            else if (basis === 'atkPhys' || op.attackStat === 'atkPhys') amount = num(caster.atkPhys, 0) * m * coeff;
            else if (basis === 'lostHp') amount = Math.max(0, num(u.maxHp, 0) - Math.max(0, num(u.hp, 0))) * (ratio || mult || 1);
            else if (basis === 'selfMaxHp') amount = num(caster.maxHp, 0) * (ratio || mult || 1);
            else if (basis === 'targetMaxHp' || basis === 'maxHp' || op.of === 'maxHp') amount = num(u.maxHp, 0) * (ratio || mult || 1) * coeff;
            else if (basis === 'actualDamageDealt' || basis === 'damageDealt' || op.perMark) {
              const dealt = num(sc().actualDamageDealt, 0);
              if (op.perMark || op.requireTargetMark) {
                const markId = op.perMark?.markId || op.requireTargetMark || 'jianyi';
                const receiver = c.target || u;
                const stacks = num(receiver?.marks?.[markId] ?? u.marks?.[markId], 0);
                if (op.requireTargetMark && stacks <= 0) continue;
                amount = dealt * stacks * num(op.perMark?.rate ?? 0.05, 0.05);
              } else {
                // 纯「造成伤害的 N% 转化为气血」（猎血追命套 4 件等），无剑意标记乘数
                amount = dealt * (ratio || mult || 0.15);
              }
            } else if (basis === 'convertedVinePoison') amount = num(sc().convertedVinePoison, 0);
            else if (op.valuePctMaxHp != null) amount = num(u.maxHp, 0) * num(op.valuePctMaxHp, 0) * coeff;
            else amount = (ratio || mult) * num(u.maxHp, 0) * coeff;
          } else if (op.amount === 'equalToOwnerHeal') {
            amount *= 1;
          }
          if (op.perMark && !(op.amount === 'equalToOwnerHeal')) {
            const markId = op.perMark.markId || 'jianyi';
            const receiver = c.target || u;
            const stacks = num(receiver?.marks?.[markId] ?? u.marks?.[markId], 0);
            if (op.requireTargetMark && stacks <= 0) continue;
            if (amount === 0) amount = num(sc().actualDamageDealt, 0) * stacks * num(op.perMark.rate ?? 0.05, 0.05);
          }
          // 被治疗加成（清蕙等）与治疗削减（缠岩封愈等）
          amount *= Math.max(0, healEffect);
          if (u.healReceivedMultiplier != null) amount *= num(u.healReceivedMultiplier, 1);
          if (typeof sc().healReceivedMultiplier === 'number' && sc().healReceivedMultiplier === 0) amount = 0;
          amount = Math.max(0, Math.round(amount));
          if (op.revivePct != null && (u.status === 'DOWNED' || u.status === 'SEVERED')) {
            amount = Math.max(amount, Math.round(num(u.maxHp, 0) * num(op.revivePct, 0.3)));
            const sCtx = { ...c, target: u, actor: caster };
            if (typeof services.applyDamage === 'function') {
              try { services.applyDamage(sCtx, amount, { eventType: 'HEAL', revivePct: op.revivePct, source: sourceId }); } catch { /* fallback below */ }
            }
            if (u.status !== 'STANDING') { u.status = 'STANDING'; }
            u.negativeHp = 0; u.downedGain = 0;
            u.hp = Math.min(num(u.maxHp, Infinity), Math.max(1, Math.round(num(u.maxHp, 0) * num(op.revivePct, 0.3))));
            setRuntimeFlag(c, 'revived', 1);
          } else if (canRevive && u.status === 'DOWNED') {
            // 普通治疗扶起（30% 固定），复苏类按 revivePct
            const pct = num(op.revivePct, 0.3);
            amount = Math.max(amount, Math.round(num(u.maxHp, 0) * pct));
            if (typeof services.applyDamage === 'function') {
              try { services.applyDamage({ ...c, target: u, actor: caster }, amount, { eventType: 'HEAL', revivePct: pct, source: sourceId }); } catch { /* ignore */ }
            }
            if (u.status !== 'STANDING') u.status = 'STANDING';
            u.negativeHp = 0; u.downedGain = 0;
            u.hp = Math.min(num(u.maxHp, Infinity), Math.round(num(u.maxHp, 0) * pct));
            setRuntimeFlag(c, 'revived', 1);
          } else if (amount > 0) {
            const before = num(u.hp, 0);
            const nextHp = Math.min(num(u.maxHp, Infinity), before + amount);
            u.hp = nextHp;
            amount = nextHp - before;
            if (amount > 0) {
              // 治疗成功：记录成功标记（灵宠被动「回春」等）与主人治疗量（羁绊同步）
              setRuntimeFlag(c, 'healSucceeded', 1);
              if (c.actor?.kind === 'HERO') {
                if (!isObj(c.state.flags)) c.state.flags = {};
                if (!isObj(c.state.flags.ownerHealAmount)) c.state.flags.ownerHealAmount = {};
                c.state.flags.ownerHealAmount[c.actor.id] = num(c.state.flags.ownerHealAmount[c.actor.id], 0) + amount;
                if (!isObj(c.actor.flags)) c.actor.flags = {};
                c.actor.flags.ownerHealCast = 1;
                sc().ownerHealAmount = num(sc().ownerHealAmount, 0) + amount;
              }
            }
          }
          if (amount <= 0 && !canRevive) continue;
          if (basis === 'convertedVinePoison') delete sc().convertedVinePoison;
          emitPublic(c, 'HEAL', { ...payload, amount, targetId: u.id, hp: u.hp }, { ...extra, targetIds: [u.id] });
          effect = { amount };
        }
        break;
      }
      case 'SHIELD': {
        if (flagsObj(c).shieldDisabled) break;
        for (const u of targets) {
          let ratio = valueOf(op, ['ratio', 'ratioOfMaxHp', 'pctMaxHp'], evalCtx, 0);
          // 可叠加祝福（bless_10 金钟护体）：同来源护盾比例按层数累计并按 cap 封顶
          if (op.cap != null && ratio > 0) {
            if (!isObj(u.capUsed)) u.capUsed = {};
            const ck = `shieldRatio:${sourceId || ''}`;
            const used = num(u.capUsed[ck], 0);
            const allowed = Math.max(0, num(op.cap, ratio) - used);
            const use = Math.min(ratio, allowed);
            if (use <= 0) continue;
            u.capUsed[ck] = used + use;
            ratio = used + use; // 层数累计后的总比例（护盾取 max 合并，第二次须给出累计值）
          }
          const caster = c.actor || u;
          let amount = valueOf(op, ['amount', 'value'], evalCtx, 0);
          if (!amount && op.valuePctPetMaxHp != null) {
            const pet = c.actor?.kind === 'PET' ? c.actor : petOfHero(caster, c.state?.units || []);
            amount = num(pet?.maxHp, 0) * num(op.valuePctPetMaxHp, 0);
          }
          const shieldCoeff = (op.applyTargetHealCoeff || op.healCoeff || op.healCoeffScale || op.settleByHealCoeff) && !op.ignoreHealCoeff
            ? num(caster.healCoeff ?? (1 + num(caster.ling, 0) * 0.02), 1) : 1;
          if (!amount && op.valuePctMaxHp != null) amount = num(u.maxHp, 0) * num(op.valuePctMaxHp, 0) * shieldCoeff;
          if (!amount && ratio) {
            const basis = op.basis || '';
            let baseVal = num(u.maxHp, 0);
            if (basis === 'atkPhys') baseVal = num(caster.atkPhys, 0);
            else if (basis === 'atkMag') baseVal = num(caster.atkMag, 0);
            else if (basis === 'selfMaxHp') baseVal = num(caster.maxHp, 0);
            else if (u.kind === 'PET' && !op.healCoeff) {
              const owner = ownerOf(u, c.state);
              if (owner?.shield?.amount > 0) amount = num(owner.shield.amount, 0) * ratio;
            }
            if (!amount) amount = baseVal * ratio * shieldCoeff;
          }
          if (!amount && (op.basis === 'atkPhys' || op.basis === 'atkMag')) {
            // 仅声明系数时按施法者攻击 × 默认比例（配置缺省时由 cap/ratio 决定；无则跳过）
            amount = 0;
          }
          // 熔岩锢盾：无法获得任何护盾
          if (u.flags?.lavaShieldLock || flagsObj(c).lavaShieldLock || flagsObj(c).blockShield) amount = 0;
          if (op.statusId === 'shield' && (u.flags?.lavaShieldLock || flagsObj(c).blockShield)) amount = 0;
          // bless_11 磐石之心：护盾吸收量 +20%（MOD_STAT shieldAbsorb 倍率）
          const absorbMult = num(u.shieldAbsorb, 0);
          if (absorbMult > 0 && absorbMult !== 1) amount = amount * absorbMult;
          amount = Math.max(0, Math.round(amount));
          if (amount <= 0 && !(op.basis === 'atkPhys' || op.basis === 'atkMag')) {
            if (amount <= 0) continue;
          }
          const cur = u.shield?.amount || 0;
          u.shield = {
            amount: Math.max(cur, amount),
            turns: num(op.turnsAfterRevive ?? op.turns ?? op.duration, 3),
            sourceId, basis: op.basis || 'maxHp',
            externalOnly: op.blocksExternalDamageOnly === true || undefined,
            revivePending: op.turnsAfterRevive != null || undefined
          };
          emitPublic(c, 'SHIELD', { ...payload, amount: u.shield.amount, targetId: u.id }, { ...extra, targetIds: [u.id] });
          effect = u.shield;
        }
        break;
      }
      case 'BREAK_SHIELD': {
        for (const u of targets) {
          const broken = u.shield || null;
          if (!broken) continue;
          u.shield = null;
          setRuntimeFlag(c, 'shieldBroken', 1);
          sc().shieldBroken = true;
          emitPublic(c, 'SHIELD', { ...payload, broken: true, amount: broken?.amount || 0, targetId: u.id }, { ...extra, targetIds: [u.id] });
          effect = broken;
        }
        break;
      }
      case 'REFLECT': {
        for (const u of targets) {
          const ratio = valueOf(op, ['ratio', 'value'], evalCtx, 0.5);
          u.isReflect = true;
          u.reflectRatio = ratio;
          u.reflectMultiplier = ratio;
          u.reflectChance = op.chance != null ? num(op.chance, 1) : 1;
          u.reflectTurns = num(op.turns ?? op.duration, 2);
          emitPublic(c, 'REFLECT', { ...payload, targetId: u.id, ratio, chance: u.reflectChance }, { ...extra, targetIds: [u.id] });
          effect = u;
        }
        break;
      }
      case 'ADD_STATUS': case 'STACK_STATUS': case 'REFRESH_STATUS': {
        if (flagsObj(c).disableStatusAttach || flagsObj(c).noStatusAttach) break;
        for (const u of targets) {
          let st = null;
          const existing = findStatus(u, op.statusId);
          let stacks = op.turns === null ? 1 : valueOf(op, ['stacks', 'stacksExpr'], evalCtx, 1);
          if (op.stacksExpr != null) stacks = Math.max(0, Math.round(safeEval(op.stacksExpr, { ...evalCtx, ...tCtxVars(evalCtx, c, u) }, 0)));
          else if (typeof op.stacks === 'string') stacks = Math.max(0, Math.round(safeEval(op.stacks, { ...evalCtx, ...tCtxVars(evalCtx, c, u) }, 1)));
          if (op.mode === 'double') {
            // 焚炎燎原套 4 件：暴击时使目标灼烧层数翻倍（如 1 层 → 2 层，可超常规上限）
            stacks = existing ? Math.max(1, existing.stacks || 1) * 2 : 2;
          }
          const isExtendRefresh = name === 'REFRESH_STATUS' && op.extendTurns != null && op.stacks == null;
          if (isExtendRefresh) stacks = 0;
          const turns = op.turns === null ? null : valueOf(op, ['turns', 'duration', 'extendTurns'], evalCtx, 1);
          if (typeof services.attachStatus === 'function') {
            try {
              st = services.attachStatus({ ...c, target: u }, op.statusId,
                stacks, turns,
                {
                  ...op, op: name, sourceId,
                  chance: op.chance != null ? num(op.chance, 1) : 1,
                  actorId: c.actor?.id ?? null,
                  stacksMax: op.maxStacks,
                  allowExceedMax: op.allowExceedMax === true || op.mode === 'double',
                  overflow: op.overflow,
                  refreshAll: op.refreshDuration === true || name === 'REFRESH_STATUS' && op.extendTurns != null,
                  extendTurns: op.extendTurns
                });
            } catch { st = null; }
          }
          if (!st) {
            // services 不可用（单测）：按声明式回退
            const ch = rollChance(c, executorRng, op.chance != null ? num(op.chance, 1) : 1, op, evalCtx);
            if (!ch.hit) continue;
            st = mutateStatus(u, { ...op, turns: turns == null ? 1 : turns }, name === 'REFRESH_STATUS' ? 'REFRESH' : 'ADD', evalCtx, sourceId);
          }
          if (st) {
            if (op.statusId === 'freeze') setRuntimeFlag(c, 'ownerFreezeSuccess', 1);
            if (op.statusId === 'burn') setRuntimeFlag(c, 'ownerBurnAttached', 1);
            if (op.statusId === 'vinePoison') setRuntimeFlag(c, 'ownerVinePoisonAttached', 1);
            if (['stun', 'freeze', 'confusion', 'taunt'].includes(op.statusId)) setRuntimeFlag(c, 'controlHit', 1);
            emitPublic(c, 'STATUS_ADD', { ...payload, statusId: op.statusId, targetId: u.id, stacks: st.stacks ?? 0 }, { ...extra, targetIds: [u.id] });
            effect = st;
          }
        }
        break;
      }
      case 'REMOVE_STATUS': case 'CLEANSE': {
        for (const u of targets) {
          if (name === 'CLEANSE') {
            const count = Math.max(0, num(op.count, 1));
            const removeAll = op.all === true;
            const allowedIds = Array.isArray(op.statusIds) ? op.statusIds : null;
            let left = removeAll ? Infinity : count;
            const removed = [];
            // 全部净化（清浊散）：清除所有非增益状态（含混乱/眩晕/冰封/灼烧/藤毒/思潮侵蚀/减攻减防等）；
            // 定量净化（清心诀/归元/清唳等）：最多清除 count 个负面状态
            u.statuses = (u.statuses || []).filter(st => {
              if (!st || POSITIVE_STATUS_SET.has(st.statusId)) return true;
              if (removeAll) { removed.push(st.statusId); return false; }
              if (left > 0 && (!allowedIds || allowedIds.includes(st.statusId))) {
                left -= 1; removed.push(st.statusId); return false;
              }
              return true;
            });
            if (removed.includes('guard')) u.guardSlot = null;
            if (removed.includes('shield')) u.shield = null;
            if (removed.length) setRuntimeFlag(c, 'cleanseSkill', 1);
            emitPublic(c, 'STATUS_TICK', { ...payload, removed, targetId: u.id }, { ...extra, targetIds: [u.id] });
            effect = { removed };
          } else {
            const exist = findStatus(u, op.statusId);
            if (exist) {
              if (op.whenSkillType === '治疗' || sc().skillType === '治疗') {
                if (op.statusId === 'vinePoison') {
                  const turnsLeft = num(exist.turns, Math.max(1, exist.meta?.layerTurns?.length || 1));
                  sc().convertedVinePoison = num(u.maxHp, 0) * 0.08 * Math.max(1, num(op.stacks, 1)) * Math.max(1, turnsLeft);
                }
              }
              const st = mutateStatus(u, op, 'REMOVE', evalCtx, sourceId);
              emitPublic(c, 'STATUS_TICK', { ...payload, statusId: op.statusId, targetId: u.id, removed: !!st }, { ...extra, targetIds: [u.id] });
              effect = st;
            }
          }
        }
        break;
      }
      case 'GAIN_RP': {
        // 协战「怒气共生」同步由 M12.syncRageSymbiosis 统一结算（含守锐 36% 与灵宠软上限），避免双计
        if (op.ratio != null && meta.hook === 'ON_ACTION_DONE' && meta.sourceId === 'coop_04') {
          results.push({ op: name, skipped: true, reason: 'AUTHORITATIVE_CORE' });
          continue;
        }
        for (const u of targets) {
          const soft = num(op.softCap, 100), hard = num(op.hardCap, 200);
          if (op.setTo != null) u.rp = Math.min(hard, Math.max(0, num(op.setTo, 0)));
          else if (op.randomMin != null || op.randomMax != null) {
            // 混乱灵波 C4：行动获得 RP 改为随机 0–30
            if (op.replaces != null) {
              let rnd = 0;
              try { const r = c.rng?.roll ? c.rng.roll(op.rngStream || 'RNG_EFFECT', 1, { tag: 'RP_RANDOM' }) : null; rnd = r ? num(r.roll, 0) : 0.5; } catch { rnd = 0.5; }
              const amt = Math.round(num(op.randomMin, 0) + rnd * (num(op.randomMax, 30) - num(op.randomMin, 0)));
              // 取代核心行动 RP：核心已按基础值（+15）入账，此处先退回基础值再按随机值入账
              const baseGain = num(sc().rpGainedFromAction, 0);
              const prior = Math.max(0, num(u.rp, 0) - baseGain);
              u.rp = Math.min(soft, prior + amt);
              if (isObj(sc())) { sc().rpGainedFromAction = Math.max(0, u.rp - prior); c.state.flags.rpGainedFromAction = sc().rpGainedFromAction; }
              emitPublic(c, 'RP_GAIN', { ...payload, amount: amt, rp: u.rp, targetId: u.id, mode: 'RANDOM_ACTION_GAIN' }, { ...extra, targetIds: [u.id] });
              effect = u.rp;
              continue;
            }
          } else if (op.replaces != null) {
            // 怒火连天 L6：行动 RP 由 +15 提升为 +25（取代而非叠加）
            const gain = num(op.value, 25);
            const baseGain = num(sc().rpGainedFromAction, 0);
            const prior = Math.max(0, num(u.rp, 0) - baseGain);
            const nextRp = Math.min(soft, prior + gain);
            u.rp = nextRp;
            if (isObj(sc())) { sc().rpGainedFromAction = Math.max(0, nextRp - prior); c.state.flags.rpGainedFromAction = sc().rpGainedFromAction; }
            emitPublic(c, 'RP_GAIN', { ...payload, amount: gain, rp: u.rp, targetId: u.id }, { ...extra, targetIds: [u.id] });
            effect = u.rp;
            continue;
          } else {
            let amt = valueOf(op, ['amount', 'value'], evalCtx, 0);
            if (op.ratio != null) amt = num(sc().rpGainedFromAction, 0) * num(op.ratio, 0);
            // 可叠加祝福等来源的累计上限（如 bless_03 初始 RP +20/层，上限 +60）
            if (op.cap != null && !op.outOfAction && !op.ignoreSoftCap) {
              if (!isObj(u.capUsed)) u.capUsed = {};
              const ck = `rp:${sourceId || ''}`;
              const used = num(u.capUsed[ck], 0);
              const allowed = Math.max(0, num(op.cap, amt) - used);
              const use = Math.min(Math.max(0, amt), allowed);
              if (use <= 0) continue;
              u.capUsed[ck] = used + use;
              amt = use;
            }
            const limit = op.outOfAction || op.ignoreSoftCap ? Math.min(hard, op.cap != null ? num(op.cap, hard) : hard) : soft;
            const before = num(u.rp, 0);
            if (op.outOfAction || op.ignoreSoftCap) u.rp = Math.min(limit, Math.max(0, before + amt));
            else u.rp = Math.min(limit, before >= soft ? before : before + amt);
            if (op.outOfAction || op.ignoreSoftCap) setRuntimeFlag(c, 'rpGainedFromAction', Math.max(0, u.rp - before));
          }
          emitPublic(c, 'RP_GAIN', { ...payload, amount: Number((u.rp).toFixed(2)), targetId: u.id }, { ...extra, targetIds: [u.id] });
          effect = u.rp;
        }
        break;
      }
      case 'GAIN_MP': {
        for (const u of targets) {
          const amt = valueOf(op, ['amount', 'value'], evalCtx, 0);
          u.mp = Math.max(0, Math.min(num(u.maxMp, Infinity), num(u.mp, 0) + amt));
          emitPublic(c, 'MP_GAIN', { ...payload, amount: amt, targetId: u.id, mp: u.mp }, { ...extra, targetIds: [u.id] });
          effect = u.mp;
        }
        break;
      }
      case 'GAIN_SPIRIT': {
        for (const u of targets) {
          const amt = valueOf(op, ['value', 'amount'], evalCtx, 1);
          u.spirit = Math.max(0, Math.min(num(u.maxSpirit, Infinity), num(u.spirit, 0) + amt));
          emitPublic(c, 'LOG', { ...payload, amount: amt, resource: 'spirit', targetId: u.id }, { ...extra, targetIds: [u.id] });
          effect = u.spirit;
        }
        break;
      }
      case 'SET_GUARD': {
        for (const u of targets) {
          const val = valueOf(op, ['value', 'amount'], evalCtx, 0.25);
          const turns = num(op.turns ?? op.duration, 2);
          const prevSlot = u.guardSlot && (u.guardSlot.turns == null || u.guardSlot.turns > 0) ? num(u.guardSlot.value, 0) : 0;
          // 4.4 / R11：唯一槽取最高不叠乘；turns=0 表示持续整场
          const useVal = Math.max(prevSlot, val);
          const keepTurns = prevSlot >= val && u.guardSlot ? (u.guardSlot.turns === 0 ? 0 : Math.max(num(u.guardSlot.turns, 0), turns)) : turns;
          u.guardSlot = { value: useVal, turns: keepTurns, sourceId };
          emitPublic(c, 'LOG', { ...payload, guard: u.guardSlot, targetId: u.id }, { ...extra, targetIds: [u.id] });
          effect = u.guardSlot;
        }
        break;
      }
      case 'MOD_STAT': {
        const stat = op.stat;
        if (!stat) break;
        let val = op.expr != null ? safeEval(op.expr, evalCtx, 0)
          : op.valueExpr != null ? safeEval(op.valueExpr, evalCtx, NaN)
            : valueOf(op, ['value', 'amount'], evalCtx, NaN);
        if (op.valueSource === 'AVERAGE_BOTH_SIDES') {
          const all = (c.state?.units || []).filter(x => x.status === 'STANDING');
          val = all.length ? all.reduce((s, x) => s + num(x.speed, 0), 0) / all.length : val;
        }
        const isMul = op.mode === 'mul' || op.mode === 'multiply';
        // 乘区约定：≥0.5 视作字面倍率（1.1=×1.1、0.8=×0.8），<0.5 视作百分比增量（0.08=+8%）
        const factorOf = v => (isMul ? (Math.abs(v) >= 0.5 ? v : 1 + v) : v);
        // 字面倍率型属性（配置写 ×1.25 / ×0.2），统一折算为相对增量 +0.25 / −0.8
        const LITERAL_MULT_STATS = new Set(['incomingDamageMultiplier', 'incomingCritDirectMultiplier']);
        const roundNow = num(c.state?.round, 0);
        for (const u of targets) {
          // 乘区类属性（damageTaken/healEffect 等）以 1 为基准，其余以 0 为基准
          const baseDefault = isMul && u[stat] === undefined ? 1 : 0;
          const old = num(u[stat], baseDefault);
          let delta = 0, next = old, keep = false;
          let writeMode = 'direct';
          // 配置写法差异：C2 攻防倒置以 op.swapWith 声明互换（未写 mode:'swapWith'）
          if (op.swapWith && op.mode !== 'swapWith') {
            const other0 = op.swapWith;
            const o0 = num(u[other0], 0);
            u[other0] = old; u[stat] = o0;
            emitPublic(c, 'LOG', { ...payload, stat, swappedWith: other0, targetId: u.id }, { ...extra, targetIds: [u.id] });
            continue;
          }
          switch (op.mode) {
            case 'swapWith': {
              const other = op.swapWith;
              if (other) {
                const o = num(u[other], 0);
                u[other] = old; u[stat] = o;
                emitPublic(c, 'LOG', { ...payload, stat, swappedWith: other, targetId: u.id }, { ...extra, targetIds: [u.id] });
              }
              continue;
            }
            case 'mul': case 'multiply': next = old * factorOf(val); delta = next - old; break;
            case 'set':
              if (!Number.isFinite(val) && op.ratio != null) next = old * num(op.ratio, 1);
              else next = val;
              delta = next - old; break;
            case 'addPerMark': {
              const markId = op.markId || op.mark || 'jianyi';
              const holder = c.target && c.target.marks?.[markId] != null ? c.target : u;
              delta = num(holder?.marks?.[markId], 0) * val; next = old + delta; break;
            }
            case 'stealFromTarget': {
              const markId = op.perMark?.markId || op.markId || 'jianyi';
              const rate = num(op.perMark?.rate ?? (Number.isFinite(val) ? val : 0.05), 0.05);
              const stacks = num(c.target?.marks?.[markId], 0);
              delta = stacks * rate; next = old + delta;
              if (c.target && typeof c.target.speed === 'number') {
                c.target.speed = Math.max(1, c.target.speed * (1 - delta));
              }
              break;
            }
            case 'valuePerStack': {
              const st = op.statusId ? findStatus(u, op.statusId) : (op.mark ? null : findStatus(u, op.statusId));
              const stacks = st ? (st.stacks || 1) : Math.max(0, num(u.marks?.[op.mark || op.markId || 'jianyi'], 0));
              delta = val * stacks; next = old + delta; break;
            }
            case 'downPerStack': {
              if (!Number.isFinite(val)) { keep = true; break; }
              const host = c.target || u;
              const st = op.statusId ? findStatus(host, op.statusId) : null;
              const stacks = st ? num(st.stacks, 1) : 0;
              delta = -old * val * stacks; next = Math.max(0, old + delta); break;
            }
            case 'increaseByStatusStacks': {
              if (!Number.isFinite(val)) { keep = true; break; }
              const host = c.target || u;
              const stacks = num(findStatus(host, op.statusId)?.stacks, 0);
              delta = val * stacks; next = old + delta; break;
            }
            case 'stackOnConsecutiveAttack': {
              const combatCfg = c.config?.constants?.combat || c.config?.combat || {};
              const perStack = val ?? num(combatCfg.consecutiveCritPerStack, 0.03);
              const maxStacks = num(combatCfg.consecutiveCritMaxStacks, 3);
              const actorUnit = c.actor && c.actor.id === u.id ? u : (c.owner || u);
              if (!isObj(actorUnit.buffs)) actorUnit.buffs = {};
              if (!sc().activeAttack) {
                actorUnit.critStacks = 0;
                actorUnit.buffs.consecutiveCritRate = [];
                delta = 0; next = old; break;
              }
              const prev = num(actorUnit.critStacks, 0);
              const stacks = Math.min(maxStacks, prev + 1);
              actorUnit.critStacks = stacks;
              delta = perStack; next = old + delta; break;
            }
            default: {
              if (!Number.isFinite(val)) { keep = true; break; }
              if (LITERAL_MULT_STATS.has(stat)) {
                delta = val - 1; next = old + delta;
              } else {
                next = old + val; delta = val;
              }
            }
          }
          if (keep) { results.push({ op: name, skipped: true, reason: 'NO_CANONICAL_VALUE', sourceId }); continue; }
          if (op.cap != null && delta > 0 && (op.mode === 'mul' || op.mode === 'multiply')) {
            // 倍率型上限（如 bless_07 速度 +10%/层，上限 +30%）：按相对增量封顶
            if (!isObj(u.capUsed)) u.capUsed = {};
            const ck = `${stat}:${sourceId || op.mode || ''}`;
            const usedRel = num(u.capUsed[ck], 0);
            const rel = old > 0 ? delta / old : 0;
            const allowedRel = Math.max(0, num(op.cap, rel) - usedRel);
            const useRel = Math.min(rel, allowedRel);
            u.capUsed[ck] = usedRel + useRel;
            delta = old * useRel; next = old + delta;
          } else if (op.cap != null && delta > 0) {
            if (stat === 'chargingStacks') {
              // 蓄势为当前层数上限（非累计获取上限），可被消耗后再次叠加
              const capped = Math.min(num(op.cap, 3), old + delta);
              delta = capped - old; next = capped;
            } else {
              if (!isObj(u.capUsed)) u.capUsed = {};
              const ck = `${stat}:${sourceId || op.mode || ''}`;
              const used = num(u.capUsed[ck], 0);
              const allowed = Math.max(0, num(op.cap, delta) - used);
              const use = Math.min(delta, allowed);
              u.capUsed[ck] = used + use;
              delta = use; next = old + use;
            }
          }
          const buffPhase = ['PRE_DAMAGE', 'CALC_DAMAGE'].includes(meta.hook);
          const turnsNow = num(op.turns, 0);
          if (DAMAGE_MOD_STATS.has(stat)) {
            let pDelta = delta;
            if (buffPhase && ['atkPhys', 'atkMag', 'defPhys', 'defMag'].includes(stat)) {
              pDelta = old > 0 ? next / old - 1 : delta;
            }
            if (buffPhase) {
              if (!c.state.flags) c.state.flags = {};
              if (!isObj(c.state.flags.pendingMods)) c.state.flags.pendingMods = {};
              // 结算期临时修正按「受影响单位」分桶，供 calcDamage 的 collectModifiers 逐单位读取
              const bucket = c.state.flags.pendingMods[u.id] || (c.state.flags.pendingMods[u.id] = {});
              bucket[stat] = num(bucket[stat], 0) + pDelta;
            } else {
              if (!isObj(u.buffs)) u.buffs = {};
              const arr = Array.isArray(u.buffs[stat]) ? u.buffs[stat] : (u.buffs[stat] = []);
              arr.push({ delta: pDelta, turns: turnsNow, appliedRound: roundNow, sourceId, mode: op.mode || 'add', base: old });
              if (stat === 'statusHit') u.statusHitBonus = num(u.statusHitBonus, 0) + pDelta;
              if (stat === 'statusResist') u.statusResistBonus = num(u.statusResistBonus, 0) + pDelta;
            }
            next = old + delta;
          } else if ((['speed', 'speedBonus', 'statusHit', 'statusResist'].includes(stat)) && op.turns != null) {
            if (!isObj(u.buffs)) u.buffs = {};
            const arr = Array.isArray(u.buffs[stat]) ? u.buffs[stat] : (u.buffs[stat] = []);
            arr.push({ delta, turns: turnsNow, appliedRound: roundNow, sourceId, mode: op.mode || 'add', base: old });
            if (stat === 'statusHit') u.statusHitBonus = num(u.statusHitBonus, 0) + delta;
            if (stat === 'statusResist') u.statusResistBonus = num(u.statusResistBonus, 0) + delta;
            next = old + delta;
          } else {
            u[stat] = next;
            if (stat === 'maxHp' && delta > 0 && u.status === 'STANDING') u.hp = num(u.hp, 0) + delta;
            if (stat === 'maxMp' && delta > 0) u.mp = num(u.mp, 0) + delta;
            if (stat === 'statusHit') u.statusHitBonus = num(u.statusHitBonus, 0) + delta;
            if (stat === 'statusResist') u.statusResistBonus = num(u.statusResistBonus, 0) + delta;
            if (['healReceivedMultiplier', 'healReceivedBonus', 'ignoreDefenseRatio', 'statusHit', 'statusResist'].includes(stat) && !buffPhase && op.turns == null) {
              // 临时属性：记录以便回合开始清理
              if (isObj(c.state.flags)) {
                if (!Array.isArray(c.state.flags.tempUnitStats)) c.state.flags.tempUnitStats = [];
                c.state.flags.tempUnitStats.push({ unitId: u.id, stat, round: roundNow });
              }
            }
          }
          if (op.consumeMark) {
            const m = op.consumeMark;
            if (isObj(u.marks) && u.marks[m] != null) u.marks[m] = 0;
            if (c.target && isObj(c.target.marks) && c.target.marks[m] != null) c.target.marks[m] = 0;
          }
          if (op.consumeOnNextAttack) {
            if (!isObj(u.buffs)) u.buffs = {};
            if (!Array.isArray(u.buffs.consumeCritNext)) u.buffs.consumeCritNext = [];
            u.buffs.consumeCritNext.push(true);
            if (!isObj(u.flags)) u.flags = {};
            u.flags.critNextAttack = 1;
          }
          if (op.consumeFlag) {
            const fk = op.consumeFlag;
            for (const h of [u, c.actor, c.owner, c.target]) {
              if (h?.flags && h.flags[fk] !== undefined) delete h.flags[fk];
            }
            if (isObj(c.state.flags) && c.state.flags[fk] !== undefined) delete c.state.flags[fk];
          }
          emitPublic(c, 'LOG', { ...payload, stat, value: next, targetId: u.id }, { ...extra, targetIds: [u.id] });
          effect = next;
        }
        break;
      }
      case 'EXTRA_ACTION': case 'FREE_ATTACK': case 'SUBSTITUTE_ACTION': {
        const hook = meta.hook || '';
        for (const u of targets) {
          if (name === 'EXTRA_ACTION') {
            queueFlag(c, 'extraActionRequests', { unitId: u.id, sourceId });
          } else if (name === 'FREE_ATTACK') {
            // 免费攻击由当前作用主体（作用域持有单位）发起，目标为 op 解析出的目标
            queueFlag(c, 'freeAttackRequests', {
              unitId: c.actor?.id || u.id, targetId: u?.id || null,
              skillId: op.skillId || null, sourceId,
              consumeAction: op.consumeAction === true
            });
          } else {
            // SUBSTITUTE_ACTION
            if (op.action === 'skip') {
              setRuntimeFlag(c, 'substituteSkipActor', c.actor?.id || u.id);
              sc().substituteSkip = true;
            } else if (op.action === 'switchForm') {
              sc().substituteFormSwitch = { unitId: u.id, sourceId };
              queueFlag(c, 'formSwitchRequests', { unitId: u.id, sourceId });
            } else if (op.costSpirit != null) {
              queueFlag(c, 'substituteActionRequests', {
                unitId: u.id, petId: c.actor?.id || c.owner?.id || null,
                costSpirit: num(op.costSpirit, 2), sourceId
              });
            } else if (op.targetPool === 'ALL_LEGAL_TARGETS_BOTH_SIDES') {
              sc().chaosRedirect = true;
              setRuntimeFlag(c, 'chaosRedirect', 1);
            } else if (op.actionType === 'BASIC_ATTACK') {
              setRuntimeFlag(c, 'onlyBasicAttackQueued', 1);
            } else {
              sc().substituteAction = op.action || 'skip';
            }
          }
          emitPublic(c, 'LOG', { ...payload, targetId: u?.id ?? null }, extra);
          effect = true;
        }
        if (!targets.length) emitPublic(c, 'LOG', payload, extra);
        break;
      }
      case 'TRANSFORM_ELEMENT': {
        const choices = Array.isArray(op.choices) ? op.choices : [];
        let to = null;
        if (op.to) to = op.to;
        else if (op.choice != null) to = choices.includes(op.choice) ? op.choice : choices[0];
        else {
          // 玩家/AI 指定：优先 scope.elementChoice
          const picked = sc().elementChoice;
          if (picked && (!choices.length || choices.includes(picked))) to = picked;
          else to = pickDeterministic(choices, c, executorRng, op, evalCtx);
        }
        for (const u of targets) {
          const from = u.combatElement || u.element || 'none';
          if (to) {
            const uses = num(u.elementShift?.uses, 0) + 1;
            u.elementShift = { from, to, turns: num(op.turns ?? op.duration, 2), uses, appliedRound: num(c.state?.round, 0) };
            u.combatElement = to;
          }
          emitPublic(c, 'LOG', { ...payload, from, to, targetId: u.id, desc: `${from}→${to}` }, { ...extra, targetIds: [u.id] });
          effect = { from, to };
        }
        break;
      }
      case 'ADD_MARK': {
        for (const u of targets) {
          const markId = op.markId || op.mark || op.stat || 'mark';
          const mk = `addMark|${meta.hook || ''}|${c.state.round ?? 0}|${c.state.actionSeq ?? 0}|${c.actor?.id || ''}|${markId}|${u.id}`;
          if (resourceReg.has(mk)) continue;
          resourceReg.set(mk, { sourceId, hook: meta.hook });
          if (!isObj(u.marks)) u.marks = {};
          // 灵契标记（pet_common_08）：记录归属主人与增伤比例，供 calc-damage 消费（同名标记不叠乘）
          if (op.ownerDamageBonus != null) {
            if (!isObj(u.markOwners)) u.markOwners = {};
            u.markOwners[markId] = { ownerId: c.owner?.id || c.actor?.id || null, bonus: num(op.ownerDamageBonus, 0) };
          }
          const max = op.maxStacks != null ? num(op.maxStacks, 99) : num(c.config?.constants?.combat?.jianyiMaxStacks, 5);
          if (op.action === 'set') {
            u.marks[markId] = Math.min(999, num(op.stacks, 1));
            emitPublic(c, 'LOG', { ...payload, markId, stacks: u.marks[markId], targetId: u.id }, { ...extra, targetIds: [u.id] });
            effect = u.marks[markId]; continue;
          }
          if (op.action === 'clear') {
            u.marks[markId] = 0;
            emitPublic(c, 'LOG', { ...payload, markId, stacks: 0, targetId: u.id }, { ...extra, targetIds: [u.id] });
            effect = 0; continue;
          }
          if (op.mode === 'halveFloorRebind') {
            // 霄河剑影套 6 件：切换目标时剑意不消失，仅层数向下取整减半并立即重新绑定新目标
            const binder = c.actor || c.owner;
            if (binder) {
              const prevId = binder.boundMarkTargets?.[markId] || null;
              if (prevId && prevId !== u.id) {
                const prev = (c.state?.units || []).find(x => x.id === prevId);
                if (prev && isObj(prev.marks) && prev.marks[markId] != null) {
                  prev.marks[markId] = Math.floor(num(prev.marks[markId], 0) / 2);
                }
              }
              if (!binder.boundMarkTargets) binder.boundMarkTargets = {};
              binder.boundMarkTargets[markId] = u.id;
            }
            emitPublic(c, 'LOG', { ...payload, markId, stacks: num(u.marks[markId], 0), targetId: u.id, bound: true }, { ...extra, targetIds: [u.id] });
            effect = num(u.marks[markId], 0);
            continue;
          }
          const add = num(valueOf(op, ['stacks', 'value'], evalCtx, op.action === 'resetOnTargetSwitch' ? 0 : 1), op.action === 'resetOnTargetSwitch' ? 0 : 1);
          if (op.action === 'resetOnTargetSwitch') {
            const binder = c.actor || c.owner;
            if (binder) {
              const prevId = binder.boundMarkTargets?.[markId] || null;
              if (prevId && prevId !== u.id) {
                const prev = (c.state?.units || []).find(x => x.id === prevId);
                if (prev && isObj(prev.marks) && prev.marks[markId] != null) prev.marks[markId] = 0;
              }
              if (!binder.boundMarkTargets) binder.boundMarkTargets = {};
              binder.boundMarkTargets[markId] = u.id;
            }
            if (add > 0) u.marks[markId] = Math.min(max, num(u.marks[markId], 0) + add);
            emitPublic(c, 'LOG', { ...payload, markId, stacks: num(u.marks[markId], 0), targetId: u.id, bound: true }, { ...extra, targetIds: [u.id] });
            effect = num(u.marks[markId], 0);
            continue;
          }
          const prevStacks = num(u.marks[markId], 0);
          u.marks[markId] = Math.min(max, prevStacks + add);
          if (markId === 'jianyi' && u.marks[markId] > prevStacks) {
            setRuntimeFlag(c, 'ownerJianyiStack', 1);
            u.jianyi = u.marks[markId];
          }
          emitPublic(c, 'LOG', { ...payload, markId, stacks: u.marks[markId], targetId: u.id }, { ...extra, targetIds: [u.id] });
          effect = u.marks[markId];
        }
        break;
      }
      case 'SET_FLAG': {
        const key = op.key || op.flag;
        if (key) {
          let val = op.value !== undefined ? op.value : (op.baseValue !== undefined ? op.baseValue : true);
          const turns = op.turns != null ? num(op.turns, 0) : 0;
          if (turns > 0) {
            // 带持续回合：写在宿主单位 flags 上，计时容器与 status-reactions.decTimedFlags 统一
            const host = flagHost(c, key) || c.target || c.actor;
            if (host) {
              if (!isObj(host.flags)) host.flags = {};
              host.flags[key] = val;
              flagsObj(c)[`${host.id}:flagTurns:${key}`] = { turns, value: val };
            }
          } else if (op.scope === 'unit') {
            for (const u of targets) { if (!isObj(u.flags)) u.flags = {}; u.flags[key] = val; }
          } else if (typeof key === 'string' && key.startsWith('owner')) {
            const host = flagHost(c, key);
            if (host) { if (!isObj(host.flags)) host.flags = {}; host.flags[key] = val; }
          } else {
            const hosts = [c.actor, c.owner, c.target].filter(Boolean);
            const existingHost = hosts.find(h => h.flags && Object.prototype.hasOwnProperty.call(h.flags, key));
            if (existingHost) existingHost.flags[key] = val;
            else if (c.actor) { if (!isObj(c.actor.flags)) c.actor.flags = {}; c.actor.flags[key] = val; }
            flagsObj(c)[key] = val;
          }
          emitPublic(c, 'LOG', { ...payload, key, value: val }, extra);
          effect = val;
        }
        break;
      }
      case 'TAUNT': {
        for (const u of targets) {
          u.tauntSource = c.actor?.id ?? null;
          let tst = null;
          if (typeof services.attachStatus === 'function') {
            try {
              tst = services.attachStatus({ ...c, target: u }, 'taunt', 1, num(op.turns ?? op.duration, 2), {
                ...op, op: 'TAUNT', sourceId, chance: op.chance != null ? num(op.chance, 1) : 1, actorId: c.actor?.id ?? null
              });
            } catch { tst = null; }
          }
          if (!tst) {
            const ch = rollChance(c, executorRng, op.chance != null ? num(op.chance, 1) : 1, op, evalCtx);
            if (!ch.hit) continue;
            mutateStatus(u, { ...op, statusId: 'taunt', stacks: 1, turns: num(op.turns ?? op.duration, 2) }, 'ADD', evalCtx, sourceId);
          }
          emitPublic(c, 'STATUS_ADD', { ...payload, statusId: 'taunt', targetId: u.id }, { ...extra, targetIds: [u.id] });
          effect = u.tauntSource;
        }
        break;
      }
      case 'LIFELINK': {
        const f = flagsObj(c);
        const heroOwner = c.owner?.kind === 'HERO' ? c.owner
          : (c.actor?.kind === 'HERO' ? c.actor : ownerOf(c.actor, c.state));
        const petUnit = c.actor?.kind === 'PET' ? c.actor : petOfHero(heroOwner, c.state?.units || []);
        if (op.shareCurrentHp != null) {
          // 羁绊「藤萝共生」：灵宠受击时主人转移自身当前气血的 10% 为灵宠承伤（每回合 1 次）
          if (!isObj(f.lifelink)) f.lifelink = {};
          if (petUnit && heroOwner) {
            f.lifelink[`pet:${petUnit.id}`] = {
              mode: 'bondCover', shareCurrentHp: num(op.shareCurrentHp, 0.1),
              heroId: heroOwner.id, petId: petUnit.id, sourceId
            };
          }
        } else {
          const share = valueOf(op, ['share', 'shareOverflow'], evalCtx, 0.3);
          if (op.shareOverflow != null) {
            // 协战「魂链共损」：一方出现溢出伤害时另一方承担 share
            if (!isObj(f.lifelinkOverflow)) f.lifelinkOverflow = {};
            if (heroOwner) f.lifelinkOverflow[heroOwner.id] = { share, petId: petUnit?.id || null, sourceId };
          } else {
            // 技能「护主」：灵宠替主人承担下一次单体攻击 share 比例伤害
            if (!isObj(f.lifelink)) f.lifelink = {};
            if (heroOwner) {
              f.lifelink[heroOwner.id] = {
                share, sourceId, petId: petUnit?.id || null, mode: 'cover'
              };
            }
          }
        }
        emitPublic(c, 'LOG', { ...payload, share: op.shareCurrentHp != null ? num(op.shareCurrentHp, 0) : valueOf(op, ['share', 'shareOverflow'], evalCtx, 0.3) }, extra);
        effect = f.lifelink;
        break;
      }
      case 'REVIVE': {
        // L3 无援之境：禁用复苏类技能与药瓶；法宝/协战/沉睡归队等机制性复活不受限
        if (flagsObj(c).disableReviveAndPotion
          && ['hero-skills', 'pet-skills', 'potions'].includes(meta.source)) break;
        let pool = [];
        const states = Array.isArray(op.targetPool) ? op.targetPool : null;
        if (states) pool = (c.state?.units || []).filter(u => states.includes(u.status));
        else pool = targets.filter(u => ['DOWNED', 'SEVERED', 'DORMANT', 'DEAD'].includes(u.status) || op.count);
        if (!pool.length) pool = targets;
        let list = pool;
        if (op.count != null) {
          let n = Math.max(0, num(op.count, 1));
          const out = [];
          const avail = [...list];
          while (n > 0 && avail.length) {
            const idx = Math.floor(pickRoll(c, executorRng, op) * avail.length) % avail.length;
            out.push(avail.splice(idx, 1)[0]);
            n -= 1;
          }
          list = out;
        }
        for (const u of list) {
          let ratio = valueOf(op, ['hpRatio', 'ratio', 'ratioOfMaxHp', 'valuePctMaxHp'], evalCtx, 0.3);
          if (typeof op.valuePctMaxHpFormula === 'string') {
            const formula = op.valuePctMaxHpFormula.replace(/successfulRenewalRounds/g, String(num(u.skillUses?.renewalTicks, 0)));
            ratio = safeEval(formula, evalCtx, ratio);
          }
          if (u.status === 'DEAD' || u.status === 'SEVERED' || u.status === 'DORMANT' || u.status === 'DOWNED') {
            u.status = 'STANDING';
            u.negativeHp = 0; u.downedGain = 0;
            u.hp = Math.max(1, Math.round(ratio * num(u.maxHp, 1)));
            if (op.clearDebuffs || op.clearNegativeHp) u.statuses = [];
            if (!isObj(u.skillUses)) u.skillUses = {};
            delete u.skillUses.dormantRounds;
            setRuntimeFlag(c, 'revived', 1);
            emitPublic(c, 'REVIVE', { ...payload, targetId: u.id, hp: u.hp, hpRatio: ratio }, { ...extra, targetIds: [u.id] });
            effect = u.hp;
          }
        }
        break;
      }
      case 'SUMMON': {
        const summon = { sourceId, unitId: op.unitId || null, count: num(op.count, 1), desc: op.desc || null };
        if (!Array.isArray(c.state.summons)) c.state.summons = [];
        c.state.summons.push(summon);
        emitPublic(c, 'LOG', { ...payload, summon }, extra);
        effect = summon;
        break;
      }
      case 'EMIT_EVENT': {
        const evType = op.event || op.type || 'LOG';
        if (String(op.reactionId || '').startsWith('react_') && op.autoTrigger) {
          // 道韵自动触发元素反应：按反应判定/冷却由内核服务完成
          try {
            if (typeof services.resolveReactions === 'function' && !flagsObj(c).disableElementReaction) {
              const ok = services.resolveReactions(c, null);
              emitPublic(c, 'LOG', { ...payload, autoReaction: op.reactionId, triggered: !!ok }, extra);
              effect = ok;
              break;
            }
          } catch { /* ignore */ }
        }
        if (evType === 'DORMANT_COUNTS_IN_WIPE') { effect = true; break; }
        // 交互法宝请求由 BattleSession 统一携带 legalTargets / 倒计时推送，避免重复公示
        if (evType === 'INTERACT_REQUEST') { effect = 'SESSION_HANDLED'; break; }
        // 事件房祝福授予 / 秘境套装部件解锁由 BattleSession / 秘境模式在会话层结算，此处仅记录结果
        if (evType === 'GRANT_RANDOM_BLESSING' || evType === 'UNLOCK_SECRET_SET_PIECE') { effect = evType; break; }
        emitPublic(c, evType === 'REVIVE' ? 'LOG' : evType, { ...payload, eventPayload: op }, extra);
        effect = evType;
        break;
      }
      default:
        emitPublic(c, 'LOG', { level: 'WARN', code: 'UNHANDLED_OP', op: name, sourceId });
    }
    results.push({ op: name, effect, sourceId });
  }
  return results;
}

export function createDslExecutor({ cfg, rng } = {}) {
  const allHooks = buildHookIndex(cfg);
  const onceReg = new Map();      // oncePer: battle / round / turn / targetTurn
  const classReg = new Map();     // 3.4 每类每目标每时点最多触发 1 次
  const resourceReg = new Map();  // 3.4 资源竞争按编组序号先到先得
  const executeOps = (ops, ctx, meta = {}) => executeOpsWithEnv(ops, ctx, meta, rng, resourceReg);

  /** 套装档位：取已达到的最高档生效（不逐档累加），无 activePieces 信息时不过滤 */
  function tierAllowed(entry, scoped) {
    if (entry.pieces == null) return true;
    let active = setPiecesOf(scoped.actor, entry.sourceId);
    if (active == null) active = setPiecesOf(scoped.owner, entry.sourceId);
    if (active == null && scoped.setPieces) {
      const v = scoped.setPieces[entry.sourceId];
      active = v == null ? null : (isObj(v) ? num(v.count ?? v.pieces ?? 0, 0) : num(v, 0));
    }
    if (active == null) return true;
    return active >= num(entry.pieces);
  }

  function checkWhen(entry, evalCtx, scoped) {
    const when = entry.when;
    if (!when) return true;
    if (when.side && when.side !== 'any') {
      const sides = [scoped.actor?.side, scoped.target?.side, scoped.owner?.side].filter(Boolean);
      if (!sides.includes(when.side)) return false;
    }
    if (when.owner === 'self' && !scoped.actor) return false;
    if (when.owner === 'target' && !scoped.target) return false;
    if (when.expr != null) {
      try { return !!evalExpr(when.expr, evalCtx); } catch { return false; }
    }
    return true;
  }

  function onceKey(entry, hookName, targetId, round, actionSeq, ownerId) {
    const sid = entry.sourceId || entry.source || '';
    // 同来源可在同一钩子下声明多条独立条目（如清心诀 ON_ACTION_DONE 的 CLEANSE 与 HEAL）：
    // 以条目路径区分，避免后者被前者的 oncePer 记录误判为已触发
    const entryKey = entry.path || `${entry.collectSeq ?? ''}`;
    const scopeId = ownerId && ownerId !== targetId ? `${ownerId}>${targetId}` : targetId;
    switch (entry.oncePer) {
      case 'battle': return `battle|${sid}|${entryKey}|${hookName}|${scopeId}`;
      case 'round': return `round|${sid}|${entryKey}|${hookName}|${scopeId}|${round}`;
      case 'turn': return `turn|${sid}|${entryKey}|${hookName}|${scopeId}|${round}|${actionSeq}`;
      case 'targetTurn':
        return `targetTurn|${entryKey}|${hookName}|${targetId}|${round}`;
      default: return null;
    }
  }

  function runHook(hookName, ctx) {
    if (!HOOK_SET.has(hookName)) {
      emitPublic(ensureContext(ctx), 'LOG', { level: 'WARN', code: 'UNKNOWN_HOOK', hook: hookName });
      return [];
    }
    const c = ensureContext(ctx);
    const restoreAdjacent = setAdjacentAlive(c);
    const executed = [];
    try {
      const round = c.state.round ?? 0;
      const actionSeq = c.state.actionSeq ?? 0;
      const unitBySource = collectOwnerUnits(c.state);
      const entries = [...(allHooks[hookName] || [])].sort((a, b) =>
        b.priority - a.priority
        || resolveOwnerGroupIndex(a, c, unitBySource) - resolveOwnerGroupIndex(b, c, unitBySource)
        || a.collectSeq - b.collectSeq);

      for (const entry of entries) {
        if (entry.disabled) continue;
        if (!entryActive(entry, c)) continue;
        // 灵波 PRE_DAMAGE 的 MOD_STAT / SET_GUARD 已由 M06 calc-damage.collectModifiers 静态计入乘区，避免双算；
        // 其余灵波钩子（回合结算/指令/初始化等）由 DSL 统一执行
        if (entry.source === 'waves' && (hookName === 'PRE_DAMAGE' || hookName === 'CALC_DAMAGE')
          && (entry.ops || []).every(op => op.op === 'MOD_STAT' || op.op === 'SET_GUARD')) continue;
        const owners = ownerUnitsFor(entry, c, hookName);
        if (!owners.length && !GLOBAL_SOURCES.has(entry.source)) continue;
        const scopes = owners.length ? owners : [null];
        for (const owner of scopes) {
          // 主体为灵宠时，owner 仍指向其主人（HERO），供 flag('owner*') / target:'owner' 解析
          const ownerMeta = owner && owner.kind === 'PET' ? (ownerOf(owner, c.state) || owner) : owner;
          const scoped = owner ? { ...c, actor: owner, owner: ownerMeta } : c;
          const evalCtx = makeEvalCtx(scoped);
          const targetId = scoped.target?.id || scoped.actor?.id || scoped.owner?.id || '*';
          const ownerId = owner?.id || null;
          if (!checkWhen(entry, evalCtx, scoped)) continue;
          if (!tierAllowed(entry, scoped)) continue;

          const ok = onceKey(entry, hookName, targetId, round, actionSeq, ownerId);
          if (ok && onceReg.has(ok)) continue;

          const cls = entry.priorityClass;
          // 3.4 每类每目标每时点最多 1 次：改为在 executeOpsWithEnv 中按「受影响的每个目标单位 + 效果通道(属性/状态)」逐 op 仲裁，
          // 避免同一灵宠的羁绊/协战/特有被动（或主人变身不同属性）在同一伤害时点被误判为同类互斥
          const arbBase = ARBITRATED_CLASSES.has(cls) ? `class|${hookName}|${cls}|` : null;

          const attached = new Set(scopeOf(scoped).attachedStatusIds || []);
          const ops = attached.size ? (entry.ops || []).filter(op =>
            !(STATUS_ADD_OPS.has(op.op) && attached.has(op.statusId))
            && !(op.op === 'TAUNT' && attached.has('taunt'))
            && !(op.op === 'SET_GUARD' && attached.has('guard'))) : entry.ops;
          if (!ops || !ops.length) continue;

          const stamp = { sourceId: entry.sourceId, hook: hookName, targetId, round, actionSeq, ownerId };
          if (ok) onceReg.set(ok, stamp);

          // 可叠加祝福（stackable）：按本局层数重复结算同一钩子（如暴击率 +10%×层数）
          const repeat = entry.source === 'blessings'
            ? Math.max(1, num(c.state?.flags?.blessingStacks?.[entry.sourceId], 1)) : 1;
          const results = [];
          const arb = arbBase ? { base: arbBase, reg: classReg, round, actionSeq, hook: hookName } : null;
          for (let rep = 0; rep < repeat; rep++) {
            // 可叠加祝福按层数重复执行同一来源效果：仲裁键附带层序号，避免第 2 层起被自身第 1 层判为同类互斥
            const arbRep = arb ? { ...arb, base: `${arb.base}r${rep}|` } : null;
            results.push(...executeOps(ops, scoped, { hook: hookName, sourceId: entry.sourceId, source: entry.source, arb: arbRep }));
          }
          executed.push({
            hook: hookName, sourceId: entry.sourceId, source: entry.source,
            ownerId, priorityClass: cls ?? 'OTHER', ops: results
          });
        }
      }
    } finally {
      restoreAdjacent();
    }
    return executed;
  }

  return { runHook, executeOps, allHooks };
}
