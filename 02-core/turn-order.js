// 02-core/turn-order.js — M08：回合开始与行动序列（纯 ESM，严格确定性）
// 依据：docs/00-需求原文.md 4.1/4.2/5.1、00-contracts/*、01-config/constants.json & statuses.json
// 禁止 import 00-contracts 以外文件；禁止 Math.random / Date.now / IO。
import { evalExpr } from '../00-contracts/expr.js';
import { stableGroupOrder } from '../00-contracts/ids.js';
import { emitEvent } from '../00-contracts/types.js';

const HOOK_QUEUE = 'BUILD_ACTION_QUEUE';
const RNG_STREAM = 'RNG_ACTION';
const TIE_THRESHOLD = 0.5;
const TIE_REASON = '同速排序';
const SPEED_PRECISION = 1e6;
const DEFAULT_EXCLUDE_STATUSES = ['stun', 'freeze'];
// 4.4 寒霜每层速度 −8%、上限 3 层；3.4 疾行速度 +20%（仅在 cfg 未提供对应定义时兜底）
const FROST_PER_STACK_FALLBACK = 0.08;
const FROST_STACK_CAP_FALLBACK = 3;
const HASTE_BONUS_FALLBACK = 0.2;
const HASTE_STATUS_IDS = ['haste', 'speedUp', 'speedBonus', 'jixing', 'pet_common_09'];

// 同速掷骰结果按 state + round 缓存，保证同一回合重复调用 buildActionQueue 幂等
const tieRollCache = new WeakMap();

function listOf(cfg, key) {
  const v = cfg?.[key];
  return Array.isArray(v) ? v : [];
}

function drainRollLogs(rng) {
  return typeof rng?.drainLogs === 'function' ? (rng.drainLogs() || []) : [];
}

/** 清空本回合「每目标每时点」触发记录容器（若由编排器挂载），不新增契约字段 */
function resetRoundTriggerRecords(state) {
  const flags = state.flags || {};
  const containers = [
    state.oncePer, state.triggerRecords, state.roundTriggerRecords,
    flags.oncePer, flags.triggerRecords, flags.oncePerTurn, flags.oncePerTargetTurn
  ];
  for (const c of containers) {
    if (c && typeof c === 'object' && !Array.isArray(c)) {
      for (const k of Object.keys(c)) delete c[k];
    }
  }
  for (const u of state.units || []) {
    if (u.oncePer && typeof u.oncePer === 'object' && !Array.isArray(u.oncePer)) {
      for (const k of Object.keys(u.oncePer)) delete u.oncePer[k];
    }
  }
}

export function startRound(state, cfg, rng) {
  state.round = (state.round || 0) + 1;
  state.phase = 'ROUND_START';
  resetRoundTriggerRecords(state);
  // 100 回合硬上限与判负由 M12 checkWipeAndRoundCap 裁定，本模块不判负
  return emitEvent(state, 'ROUND_START', {
    round: state.round,
    phase: state.phase
  }, { rollLogs: drainRollLogs(rng) });
}

/** 从 cfg 汇总 BUILD_ACTION_QUEUE 阶段的速度修正定义（配置驱动，禁止内核魔法数字） */
function collectSpeedDefs(cfg) {
  const defs = new Map();
  const register = (id, hooks) => {
    if (!id) return;
    const ops = [];
    for (const h of hooks || []) {
      if (h.hook !== HOOK_QUEUE) continue;
      for (const op of h.ops || []) {
        if (op.op === 'MOD_STAT' && (op.stat === 'speed' || op.stat === 'speedBonus')) ops.push(op);
      }
    }
    if (ops.length) defs.set(id, { ops, stacksMax: null });
  };
  for (const s of listOf(cfg, 'statuses')) register(s.id, s.hooks);
  for (const key of ['pet-skills', 'hero-skills']) {
    for (const s of listOf(cfg, key)) {
      const hooks = (s.hooks || []).filter(h => h.hook === HOOK_QUEUE);
      if (!hooks.length) continue;
      register(s.id, hooks);
      if (s.name === '疾行') {
        defs.set('__haste__', { ops: hooks.flatMap(h => (h.ops || []).filter(o => o.op === 'MOD_STAT' && o.stat === 'speedBonus')), stacksMax: null });
      }
    }
  }
  for (const s of listOf(cfg, 'statuses')) {
    if (s.id === 'frost' && s.stacksMax != null && defs.has('frost')) defs.get('frost').stacksMax = s.stacksMax;
  }
  return defs;
}

function cappedEvalUnit(unit, statusId, stacksMax) {
  if (stacksMax == null) return unit;
  return {
    ...unit,
    statuses: (unit.statuses || []).map(s => (
      s.statusId === statusId ? { ...s, stacks: Math.min(s.stacks ?? 1, stacksMax) } : s
    ))
  };
}

function readModifier(op, evalUnit, state) {
  if (op.expr != null) return Number(evalExpr(op.expr, { state, actor: evalUnit, target: evalUnit }));
  return Number(op.value ?? 0);
}

/** 来自 unit.statuses 的速度修正；五行易行 elementShift 只影响克制判定，绝不改变速度 */
function effectiveSpeed(unit, state, cfg, speedDefs) {
  const base = Number(unit.speed) || 0;
  let bonusSum = 0;
  let multProduct = 1;
  const statuses = Array.isArray(unit.statuses) ? unit.statuses : [];

  for (const st of statuses) {
    if (!st || (st.stacks != null && st.stacks <= 0)) continue;
    const sid = st.statusId;
    const candidates = [];
    const add = (id, def) => { if (def) candidates.push({ id, def }); };
    add(sid, speedDefs.get(sid));
    if (st.sourceId) add(st.sourceId, speedDefs.get(st.sourceId));
    if (HASTE_STATUS_IDS.includes(sid) && !speedDefs.has(sid)) add('__haste__', speedDefs.get('__haste__'));

    let handled = false;
    for (const { id, def } of candidates) {
      handled = true;
      const eu = cappedEvalUnit(unit, id, def.stacksMax);
      for (const op of def.ops) {
        const val = readModifier(op, eu, state);
        if (!Number.isFinite(val)) continue;
        if (op.stat === 'speedBonus') bonusSum += val;
        else multProduct *= val;
      }
    }
    // cfg 缺省时的规范兜底（4.4 寒霜 / 3.4 疾行）
    if (!handled) {
      if (sid === 'frost') {
        const cap = speedDefs.get('frost')?.stacksMax ?? FROST_STACK_CAP_FALLBACK;
        const n = Math.min(st.stacks ?? 1, cap);
        multProduct *= 1 - FROST_PER_STACK_FALLBACK * n;
      } else if (HASTE_STATUS_IDS.includes(sid)) {
        bonusSum += HASTE_BONUS_FALLBACK;
      }
    }
    // 状态实例上的显式数值修正（供「岩压等来自 unit.statuses 的速度修正」扩展）
    const meta = st.meta || {};
    if (Number.isFinite(Number(st.speedBonus))) bonusSum += Number(st.speedBonus);
    else if (Number.isFinite(Number(meta.speedBonus))) bonusSum += Number(meta.speedBonus);
    if (Number.isFinite(Number(st.speedMult))) multProduct *= Number(st.speedMult);
    else if (Number.isFinite(Number(meta.speedMult))) multProduct *= Number(meta.speedMult);
  }
  // MOD_STAT 写入 unit.buffs 的持续回合速度增益（bless_08 先发制人等）：delta 为相对基础速度的绝对增量
  const baseSpeed = Number(unit.speed) || 0;
  if (unit.buffs && typeof unit.buffs === 'object' && baseSpeed > 0) {
    for (const key of ['speed', 'speedBonus']) {
      const list = Array.isArray(unit.buffs[key]) ? unit.buffs[key] : [];
      for (const e of list) {
        if (!e) continue;
        if (Number(e.turns) > 0 && Number(e.appliedRound) > 0
          && Number(state?.round || 0) >= Number(e.appliedRound) + Number(e.turns)) continue;
        bonusSum += (Number(e.delta) || 0) / baseSpeed;
      }
    }
  }
  // 冻土封身（react_09）：速度 × 配置倍率（默认 0.5）持续期间生效
  if (unit.flags && unit.flags.frozenEarth) {
    const r = (cfg?.reactions || []).find(x => x && x.id === 'react_09');
    multProduct *= Number(r?.special?.speedMultiplier ?? 0.5);
  }
  return Math.round(base * (1 + bonusSum) * multProduct * SPEED_PRECISION) / SPEED_PRECISION;
}

function getExcludeStatuses(cfg) {
  const q = cfg?.constants?.queue;
  return Array.isArray(q?.excludeStatuses) ? q.excludeStatuses : DEFAULT_EXCLUDE_STATUSES;
}

function getSkipReason(unit, cfg) {
  if (unit.status !== 'STANDING') {
    return { code: 'NOT_STANDING', statusId: null, text: `${unit.id} 状态为 ${unit.status}，不进入行动队列` };
  }
  const exclude = getExcludeStatuses(cfg);
  const statuses = Array.isArray(unit.statuses) ? unit.statuses : [];
  const hit = statuses.find(s => exclude.includes(s.statusId) && (s.stacks == null || s.stacks > 0));
  if (!hit) return null;
  const code = hit.statusId === 'stun' ? 'STUN_SKIP' : hit.statusId === 'freeze' ? 'FREEZE_SKIP' : 'STATUS_EXCLUDED';
  const name = hit.statusId === 'stun' ? '眩晕' : hit.statusId === 'freeze' ? '冰封' : hit.statusId;
  return { code, statusId: hit.statusId, text: `${unit.id} ${name}，跳过行动、不进队列（不获得行动 RP）` };
}

function isDelayedAction(unit, state) {
  if (unit.delayAction === true || unit.isDelayed === true || unit.delayed === true) return true;
  if (unit.actionMode === 'DELAY' || unit.actionMode === 'DELAYED') return true;
  if (unit.actionPhase === 2 || unit.actionPhase === 'DELAY') return true;
  if (unit.flags?.delayAction === true || unit.flags?.delayed === true) return true;
  const marked = state?.flags?.delayUnitIds || state?.delayedUnitIds || state?.delayedActions;
  if (Array.isArray(marked) && marked.includes(unit.id)) return true;
  if (marked && typeof marked === 'object' && marked[unit.id]) return true;
  return false;
}

function getTieRoll(state, rng, unitA, unitB) {
  const key = `${unitA}|${unitB}`;
  let entry = tieRollCache.get(state);
  if (!entry || entry.round !== state.round) {
    entry = { round: state.round, rolls: new Map() };
    tieRollCache.set(state, entry);
  }
  if (entry.rolls.has(key)) return entry.rolls.get(key);
  const r = rng?.roll?.(RNG_STREAM, TIE_THRESHOLD, { reason: TIE_REASON, unitA, unitB });
  const hit = r?.hit != null ? Boolean(r.hit) : Number(r?.roll ?? 1) <= TIE_THRESHOLD;
  entry.rolls.set(key, hit);
  return hit;
}

/** 同速排序：按编组序号稳定遍历，插入排序 + RNG_ACTION 掷骰决定同速先后 */
function sortBySpeedDesc(entries, state, rng, asc = false) {
  const out = [];
  const byGroupIndex = Boolean(state?.flags?.queueByGroupIndex);
  for (const e of entries) {
    if (byGroupIndex) {
      out.push(e);
      continue;
    }
    let i = out.length;
    while (i > 0) {
      const prev = out[i - 1];
      if (asc ? (prev.speed < e.speed) : (prev.speed > e.speed)) break;
      if (prev.speed === e.speed) {
        const unitA = prev.unit.groupIndex <= e.unit.groupIndex ? prev.unit.id : e.unit.id;
        const unitB = prev.unit.groupIndex <= e.unit.groupIndex ? e.unit.id : prev.unit.id;
        // hit（roll<=0.5）保留编组序号在前者，否则新单位插到其前
        if (getTieRoll(state, rng, unitA, unitB)) break;
      }
      i -= 1;
    }
    out.splice(i, 0, e);
  }
  return out;
}

export function buildActionQueue(state, cfg, rng) {
  const speedDefs = collectSpeedDefs(cfg);
  const normal = [];
  const delayed = [];
  const skipped = [];

  for (const unit of stableGroupOrder(state.units || [])) {
    const reason = getSkipReason(unit, cfg);
    if (reason) {
      skipped.push({ unitId: unit.id, ...reason });
      continue;
    }
    const entry = { unit, speed: effectiveSpeed(unit, state, cfg, speedDefs) };
    if (isDelayedAction(unit, state)) delayed.push(entry);
    else normal.push(entry);
  }

  // 4.1：未选「延迟行动」者按速度降序；选延迟者按速度升序；两者分阶段
  const ordered = [...sortBySpeedDesc(normal, state, rng, false), ...sortBySpeedDesc(delayed, state, rng, true)];
  const queue = ordered.map(e => e.unit.id);
  state.queue = queue;

  for (const s of skipped) {
    // 4.1/4.4：控制状态在目标被跳过行动的这一回合消费 1 回合；1 回合控制仅跳过一次
    if (s.statusId === 'stun' || s.statusId === 'freeze') {
      const u = state.units.find(x => x.id === s.unitId);
      if (u && Array.isArray(u.statuses)) {
        const inst = u.statuses.find(x => x.statusId === s.statusId);
        if (inst && inst.turns != null) {
          inst.turns -= 1;
          if (inst.turns <= 0) {
            u.statuses = u.statuses.filter(x => x !== inst);
            emitEvent(state, 'STATUS_TICK', {
              statusId: s.statusId, targetId: u.id, expired: true,
              desc: `${s.statusId === 'stun' ? '眩晕' : '冰封'}结束，本回合跳过行动已结算`
            }, { targetIds: [u.id] });
          }
        }
      }
    }
    emitEvent(state, 'LOG', {
      reason: s.code,
      statusId: s.statusId,
      unitId: s.unitId,
      text: s.text,
      phase: 'BUILD_ACTION_QUEUE'
    }, { actorId: s.unitId, targetIds: [s.unitId] });
  }
  emitEvent(state, 'QUEUE', {
    queue: [...queue],
    normalCount: normal.length,
    delayedCount: delayed.length,
    skipped: skipped.map(s => ({ unitId: s.unitId, reason: s.code, statusId: s.statusId })),
    speeds: ordered.map(e => ({ unitId: e.unit.id, speed: e.speed, delayed: isDelayedAction(e.unit, state) }))
  }, { rollLogs: drainRollLogs(rng) });
  return queue;
}
