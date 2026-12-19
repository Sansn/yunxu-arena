// M21 05-meta/settlement.js — 结算、战报、回放时间线与附录 C 节奏埋点
// 唯一权威：docs/00-需求原文.md §5（结算、逐项算式日志、5.1 确定性随机与回放）、§6.1/6.2、
//           §7.1/7.2、附录 C；00-contracts/{types.js,ids.js,runtime-api.md}；
//           01-config/{economy.json,pacing.json,index.js}；04-runtime/battle-session.js（getEvents/getSnapshot）。
// 铁律：只写所有权路径内文件；纯 ESM；禁 Math.random / Date.now / IO；不修改传入 state。
// 说明：时间戳由调用方通过 meta.timestamp 注入（本模块禁用宿主时钟）；lastBattle 为纯可序列化对象，
//       调用方可立即写入 localStorage，并以 beforeunload 兜底。

import { parseUnitId, stableGroupOrder } from '../00-contracts/ids.js';

const DEFAULT_CONTROL_IDS = Object.freeze(['stun', 'freeze', 'confusion', 'taunt']);
const DEFAULT_CONTROL_NAMES = Object.freeze(['眩晕', '冰封', '混乱', '嘲讽']);
const MVP_WEIGHTS = Object.freeze({
  damage: 1, heal: 1.2, taken: 0.35, knockdowns: 120,
  controls: 60, revives: 100, hits: 10, crits: 15
});
const MVP_FORMULA_TEXT = 'score = 伤害×1 + 治疗×1.2 + 承伤×0.35 + 击倒×120 + 控制×60 + 复活×100 + 命中×10 + 暴击×15（同分按编组序号升序）';
const OUTCOME_CN = Object.freeze({ WIN: '胜', LOSE: '负', DRAW: '平', ONGOING: '进行中' });
const END_REASON_CN = Object.freeze({
  WIPE: '全灭', BUTIANYU_COMEBACK: '补天玉阻止后反胜',
  ROUND_CAP: '100 回合判定', SURRENDER: '投降', ONGOING: '进行中'
});

function num(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}
function isObj(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}
function asArray(v) {
  return Array.isArray(v) ? v : (isObj(v) && Array.isArray(v.items) ? v.items : []);
}
function roundN(v, p = 2) {
  const f = 10 ** p;
  return Math.round(num(v) * f) / f;
}
function eventsOf(state) {
  return Array.isArray(state?.log) ? state.log : [];
}
function unitOf(state, id) {
  if (!id || !Array.isArray(state?.units)) return null;
  return state.units.find(u => u.id === id) || null;
}
function nameOf(state, id) {
  const u = unitOf(state, id);
  if (u?.name) return u.name;
  return state?.buildSnapshots?.[id]?.name || id || '未知';
}
function sideOf(state, id) {
  const u = unitOf(state, id);
  if (u?.side) return u.side;
  if (state?.buildSnapshots?.[id]?.side) return state.buildSnapshots[id].side;
  try { return parseUnitId(id).side; } catch { return null; }
}
function isEnemy(state, a, b) {
  const sa = sideOf(state, a);
  const sb = sideOf(state, b);
  return Boolean(sa && sb && sa !== sb);
}
function controlMatcher(cfg) {
  const rows = asArray(cfg?.statuses);
  const ids = new Set(DEFAULT_CONTROL_IDS);
  const names = new Set(DEFAULT_CONTROL_NAMES);
  for (const s of rows) {
    if (!s?.id) continue;
    if (ids.has(s.id) || names.has(s.name)) {
      ids.add(s.id);
      if (s.name) names.add(s.name);
    }
  }
  return id => ids.has(id) || names.has(id);
}
function actionKey(ev) {
  return `${ev.round}:${ev.actionSeq}:${ev.actorId}`;
}
function targetIdOf(ev) {
  return ev.payload?.unitId ?? ev.payload?.targetId
    ?? (Array.isArray(ev.targetIds) ? ev.targetIds[0] : null) ?? null;
}
function actorIdOf(ev) {
  return ev.actorId ?? ev.payload?.actorId ?? null;
}
function canonicalDamage(ev) {
  const p = ev.payload || {};
  return p.hpBefore !== undefined || p.hpDelta !== undefined || p.hpLoss !== undefined;
}
function damageAmountOf(ev) {
  const p = ev.payload || {};
  if (p.hpLoss !== undefined || p.hpDelta !== undefined) {
    const loss = p.hpLoss !== undefined ? Math.abs(num(p.hpLoss)) : Math.abs(num(p.hpDelta));
    return loss + Math.max(0, num(p.absorbed));
  }
  return Math.max(0, num(p.amount));
}
function healAmountOf(ev) {
  const p = ev.payload || {};
  if (p.hpDelta !== undefined) return Math.max(0, num(p.hpDelta));
  return Math.max(0, num(p.amount ?? p.heal));
}
function hasCrit(ev) {
  const p = ev.payload || {};
  if (p.crit === true || p.isCrit === true || p.isCritDirect === true) return true;
  return asArray(ev.rollLogs).some(r =>
    (r?.stream === 'RNG_CRIT' || r?.tag === 'CRIT') && r?.hit === true);
}
function outcomeOf(meta, state, playerSide) {
  const raw = meta?.result != null ? String(meta.result) : '';
  const explicit = raw.toUpperCase();
  const otherSide = playerSide === 'A' ? 'B' : 'A';
  if (explicit) {
    if (['WIN', 'WINNER', 'VICTORY', '胜', '胜利', String(playerSide).toUpperCase()].includes(explicit)) return 'WIN';
    if (['LOSE', 'LOSS', 'DEFEAT', '负', '失败', String(otherSide).toUpperCase()].includes(explicit)) return 'LOSE';
    if (['DRAW', 'TIE', '平', '平局'].includes(explicit)) return 'DRAW';
  }
  const winner = state?.result?.winner ?? meta?.winner ?? null;
  if (!winner || winner === 'DRAW') return winner === 'DRAW' ? 'DRAW' : 'ONGOING';
  return winner === playerSide ? 'WIN' : 'LOSE';
}
function modeOf(meta, state) {
  const m = String(meta?.mode ?? state?.flags?.mode ?? 'SINGLE').toUpperCase();
  if (m === 'WAVE' || m === '灵波') return 'WAVE';
  return m;
}
function endReasonOf(state, meta) {
  if (meta?.endReason) return String(meta.endReason);
  const result = state?.result;
  if (result?.endReason === 'WIPE' && state?.flags?.butianyuTriggered
    && state?.flags?.butianyuSide === result.winner) return 'BUTIANYU_COMEBACK';
  return result?.endReason ?? 'ONGOING';
}
function sideStats() {
  return {
    damage: 0, heal: 0, taken: 0, knockdowns: 0, controls: 0,
    revives: 0, hits: 0, crits: 0, deaths: 0
  };
}
function newUnitStats(u) {
  return {
    unitId: u.id, side: u.side, kind: u.kind ?? null,
    name: u.name || stateNameFallback(u), sectId: u.sectId ?? null, element: u.element ?? null,
    damage: 0, heal: 0, taken: 0, knockdowns: 0, controls: 0, revives: 0,
    hits: 0, crits: 0, kills: 0, deaths: 0,
    best: { value: 0, round: 0, kind: null }
  };
}
function stateNameFallback(u) {
  return `${u.id}`;
}

/** 从 state.log（唯一事实源）逐事件汇总分角色统计、高光候选与附录 C 埋点 */
function analyzeEvents(state, cfg) {
  const log = eventsOf(state);
  const isControl = controlMatcher(cfg);
  const units = stableGroupOrder(state?.units || []);
  const byId = {};
  const ensure = id => {
    if (!id) return null;
    if (!byId[id]) {
      const u = unitOf(state, id);
      byId[id] = u
        ? newUnitStats(u)
        : newUnitStats({ id, side: sideOf(state, id), name: nameOf(state, id) });
    }
    return byId[id];
  };
  for (const u of units) ensure(u.id);

  const bySide = { A: sideStats(), B: sideStats() };
  const damageByRound = {};
  const skillNames = {};
  const lastAttacker = {};
  const canonicalSeen = {};
  const dormantSeen = new Set();
  const telemetry = {
    battleId: state?.battleId ?? null,
    mode: null,
    rounds: num(state?.result?.rounds, num(state?.round, 0)),
    roundCount: num(state?.result?.rounds, num(state?.round, 0)),
    durationSec: null,
    endReason: endReasonOf(state, {}),
    totalDamage: 0, totalHeal: 0,
    statusCount: 0, reactionCount: 0, downCount: 0,
    deathCount: 0, reviveCount: 0, sleepCount: 0, negativeHpDeaths: 0,
    critCount: 0, avgDamagePerRound: 0,
    damageByRound, eventCount: log.length,
    maxVersion: num(state?.stateVersion, 0)
  };
  const highlightPool = { DAMAGE: [], REACTION: [], DOWNED: [], REVIVE: [], INTERACT_RESOLVE: [] };
  const markBest = (s, value, round, kind) => {
    if (value > s.best.value) s.best = { value: roundN(value), round: num(round), kind };
  };

  for (const ev of log) {
    const type = ev?.type;
    const p = ev?.payload || {};
    const round = num(ev?.round, 0);
    const actorId = actorIdOf(ev);
    const targetId = targetIdOf(ev);
    const seq = num(ev?.stateVersion, 0);
    if (seq > telemetry.maxVersion) telemetry.maxVersion = seq;
    if (telemetry.endReason === 'ONGOING' && type === 'BATTLE_END' && p.endReason) {
      telemetry.endReason = String(p.endReason);
    }

    if (type === 'SKILL' && actorId) {
      if (p.skillName || p.skillId) skillNames[actionKey(ev)] = p.skillName || p.skillId;
      continue;
    }

    if (type === 'DAMAGE' && targetId) {
      const canon = canonicalDamage(ev);
      const dupKey = `${round}:${ev.actionSeq}:${actorId}:${targetId}`;
      if (!canon && canonicalSeen[dupKey]) continue;
      const amount = damageAmountOf(ev);
      if (amount <= 0) continue;
      if (canon) canonicalSeen[dupKey] = true;
      const attackerId = actorId || lastAttacker[targetId]?.actorId || targetId;
      const attacker = ensure(attackerId);
      const victim = ensure(targetId);
      if (attacker) {
        attacker.damage += amount;
        if (!actorId || isEnemy(state, attackerId, targetId)) {
          attacker.hits += 1;
          if (hasCrit(ev)) attacker.crits += 1;
          if (bySide[attacker.side]) {
            bySide[attacker.side].damage += amount;
            bySide[attacker.side].hits += 1;
            if (hasCrit(ev)) bySide[attacker.side].crits += 1;
          }
        }
        markBest(attacker, amount, round, 'DAMAGE');
      }
      if (victim) {
        victim.taken += amount;
        if (bySide[victim.side]) bySide[victim.side].taken += amount;
      }
      if (actorId && isEnemy(state, actorId, targetId)) {
        lastAttacker[targetId] = { actorId, round, actionSeq: ev.actionSeq };
      }
      telemetry.totalDamage += amount;
      damageByRound[round] = roundN(num(damageByRound[round]) + amount);
      if (hasCrit(ev)) telemetry.critCount += 1;
      if (highlightPool.DAMAGE.length < 12 || amount >= 100) {
        highlightPool.DAMAGE.push({ ev, amount, actorId: attackerId, targetId });
      }
      continue;
    }

    if (type === 'HEAL' && targetId) {
      const canon = p.hpBefore !== undefined || p.hpDelta !== undefined;
      const dupKey = `H:${round}:${ev.actionSeq}:${actorId}:${targetId}`;
      if (!canon && canonicalSeen[dupKey]) continue;
      const amount = healAmountOf(ev);
      if (amount <= 0) continue;
      if (canon) canonicalSeen[dupKey] = true;
      const healer = ensure(actorId || targetId);
      if (healer) {
        healer.heal += amount;
        if (bySide[healer.side]) bySide[healer.side].heal += amount;
        markBest(healer, amount * 1.2, round, 'HEAL');
      }
      telemetry.totalHeal += amount;
      continue;
    }

    if (type === 'DOWNED' && targetId) {
      const victim = ensure(targetId);
      const credited = actorId && isEnemy(state, actorId, targetId)
        ? actorId
        : (lastAttacker[targetId]?.round === round ? lastAttacker[targetId].actorId : null);
      const attacker = ensure(credited);
      if (victim) markBest(victim, 120, round, 'DOWNED');
      if (attacker) {
        attacker.knockdowns += 1;
        markBest(attacker, 120, round, 'DOWNED');
        if (bySide[attacker.side]) bySide[attacker.side].knockdowns += 1;
      }
      telemetry.downCount += 1;
      highlightPool.DOWNED.push({ ev, attackerId: credited, targetId });
      continue;
    }

    if (type === 'DEAD' && targetId) {
      const victim = ensure(targetId);
      const killerId = lastAttacker[targetId]?.actorId ?? null;
      if (victim) {
        victim.deaths += 1;
        if (bySide[victim.side]) bySide[victim.side].deaths += 1;
      }
      const killer = ensure(killerId);
      if (killer) killer.kills += 1;
      const maxHp = num(unitOf(state, targetId)?.maxHp, 1);
      if (Math.abs(num(p.negativeHp)) / maxHp >= 0.5
        || num(p.deathLine, 0) <= -0.5
        || num(p.hp) / maxHp <= -0.5) telemetry.negativeHpDeaths += 1;
      telemetry.deathCount += 1;
      continue;
    }

    if (type === 'REVIVE' && targetId) {
      const actor = actorId && actorId !== targetId ? actorId : targetId;
      const reviver = ensure(actor);
      const target = ensure(targetId);
      if (reviver) {
        reviver.revives += 1;
        markBest(reviver, 100, round, 'REVIVE');
        if (bySide[reviver.side]) bySide[reviver.side].revives += 1;
      }
      if (target) markBest(target, 100, round, 'REVIVE');
      telemetry.reviveCount += 1;
      highlightPool.REVIVE.push({ ev, actorId: actor, targetId });
      continue;
    }

    if (type === 'DORMANT' && targetId && p.rounds != null && !dormantSeen.has(targetId)) {
      dormantSeen.add(targetId);
      telemetry.sleepCount += 1;
      continue;
    }

    if (type === 'STATUS_ADD' && targetId) {
      telemetry.statusCount += 1;
      const statusId = p.statusId ?? p.status ?? null;
      const adderId = p.actorId ?? actorId ?? null;
      if (isControl(statusId) || isControl(p.statusName)) {
        const adder = ensure(adderId);
        const target = ensure(targetId);
        if (adder && isEnemy(state, adderId, targetId)) {
          adder.controls += 1;
          markBest(adder, 60, round, 'CONTROL');
          if (bySide[adder.side]) bySide[adder.side].controls += 1;
        }
        if (target) markBest(target, 60, round, 'CONTROLLED');
      }
      continue;
    }

    if (type === 'REACTION') {
      telemetry.reactionCount += 1;
      highlightPool.REACTION.push({ ev, actorId: p.actorId ?? actorId, targetId: p.targetId ?? targetId });
      continue;
    }

    if (type === 'INTERACT_RESOLVE') {
      highlightPool.INTERACT_RESOLVE.push({
        ev, actorId: p.ownerId ?? actorId, targetId: p.targetId ?? targetId
      });
      continue;
    }
  }

  telemetry.totalDamage = roundN(telemetry.totalDamage);
  telemetry.totalHeal = roundN(telemetry.totalHeal);
  telemetry.avgDamagePerRound = telemetry.rounds > 0
    ? roundN(telemetry.totalDamage / telemetry.rounds) : 0;

  const unitsOut = units.length ? units.map(u => byId[u.id]) : Object.values(byId);
  for (const s of unitsOut) {
    for (const k of ['damage', 'heal', 'taken', 'knockdowns', 'controls', 'revives', 'hits', 'crits', 'kills', 'deaths']) {
      s[k] = roundN(s[k]);
    }
  }
  return { units: unitsOut, bySide, telemetry, highlightPool, skillNames, log };
}

/** 由逐事件统计挑选 MVP：默认取胜方最高分，平局/未完成则全场地比较 */
function pickMvp(analysis, winnerSide) {
  const pool = analysis.units.filter(u => !winnerSide || u.side === winnerSide);
  const candidates = pool.length ? pool : analysis.units;
  let best = null;
  let bestScore = -Infinity;
  for (const s of candidates) {
    const score = roundN(
      s.damage * MVP_WEIGHTS.damage
      + s.heal * MVP_WEIGHTS.heal
      + s.taken * MVP_WEIGHTS.taken
      + s.knockdowns * MVP_WEIGHTS.knockdowns
      + s.controls * MVP_WEIGHTS.controls
      + s.revives * MVP_WEIGHTS.revives
      + s.hits * MVP_WEIGHTS.hits
      + s.crits * MVP_WEIGHTS.crits
    );
    // 稳定遍历序（stableGroupOrder / 编组序号升序）保证同分确定性
    if (score > bestScore + 1e-9) {
      bestScore = score;
      best = {
        unitId: s.unitId, name: s.name, side: s.side, kind: s.kind,
        score, keyRound: s.best?.round ?? 0, keyEvent: s.best?.kind ?? null,
        damage: s.damage, heal: s.heal, taken: s.taken,
        knockdowns: s.knockdowns, controls: s.controls, revives: s.revives,
        hits: s.hits, crits: s.crits
      };
    }
  }
  return best;
}

/** 6.1／6.2／2.2／7.1／7.2 结算产出；难度只改 AI 决策准确率，不改数值 */
function computeRewards(state, cfg, meta, analysis, outcome, mode) {
  const eco = cfg?.economy || {};
  const pacing = cfg?.pacing || {};
  const repCfg = eco.reputation || {};
  const settlementCfg = eco.settlement || {};
  const apCfg = eco.arenaPoints || {};
  const apFormula = apCfg.formula || {};
  const rankCfg = apCfg.rankPoints || {};
  const buffs = apCfg.pvpBuffs || {};
  const gain = repCfg.gain || settlementCfg.reputation || { win: 30, lose: -10 };
  const ecoOutcome = (mode === 'PVP') ? outcome : (outcome === 'DRAW' ? 'LOSE' : outcome);

  // 声望：PVE 胜 +30／负 −10（4.7 单人平局按挑战方负）；PVP 不计；秘境独立不与擂台声望强耦合
  let reputation = 0;
  let repFormula = 'PVP 不计声望（6.1）';
  if (mode === 'SINGLE' || mode === 'WAVE') {
    const table = mode === 'WAVE'
      ? (repCfg.waveMode || gain)
      : gain;
    reputation = num(ecoOutcome === 'WIN' ? table.win : table.lose, ecoOutcome === 'WIN' ? 30 : -10);
    repFormula = `声望 ${ecoOutcome === 'WIN' ? '胜 +' + num(table.win, 30) : '负 ' + num(table.lose, -10)}（${mode === 'WAVE' ? '7.2 灵波按 PVE 口径' : '6.1／5'}）`;
  } else if (mode === 'SANDBOX') {
    repFormula = '云墟秘境独立 PVE 闯关，不与擂台声望强耦合（7.1）';
  }

  // 竞技点与段位胜点：仅 PVP；灵波动荡不计竞技点与段位
  let arenaPoints = 0;
  let rankPoints = 0;
  const apBreakdown = { applicable: false };
  if (mode === 'PVP') {
    const base = num(apFormula.base?.[ecoOutcome], { WIN: 40, LOSE: 15, DRAW: 20 }[ecoOutcome] ?? 0);
    const ownPower = num(meta?.ownEffectivePower ?? state?.buildSnapshots?.effectivePower, 0);
    const oppPower = num(meta?.opponentEffectivePower, ownPower);
    const rawDiff = ownPower > 0 ? Math.max(0, (oppPower - ownPower) / ownPower) : 0;
    const cap = num(apFormula.powerDiffCap, 0.20);
    const diff = Math.min(rawDiff, cap);
    const factor = num(apFormula.powerDiffFactor, 0.5);
    const rank = meta?.rank ?? meta?.rankName ?? state?.flags?.rank ?? '仙尊';
    const rankCoef = num(apFormula.rankCoefficients?.[rank], 1);
    const streak = num(meta?.loseStreak ?? meta?.lossStreak, 0);
    const threshold = num(buffs.losingStreakProtection?.streakThreshold, 3);
    const moraleBuff = Boolean(meta?.moraleBuff ?? state?.flags?.moraleBuff);
    const protection = (!moraleBuff && streak >= threshold)
      ? num(buffs.losingStreakProtection?.extraArenaPoints, 20) : 0;
    const baseAfterDiff = base * (1 + diff * factor);
    arenaPoints = Math.round(baseAfterDiff * rankCoef) + protection;
    rankPoints = num(rankCfg[ecoOutcome], { WIN: 20, LOSE: -15, DRAW: 0 }[ecoOutcome] ?? 0);
    apBreakdown.applicable = true;
    apBreakdown.base = base;
    apBreakdown.powerDiffRaw = roundN(rawDiff, 4);
    apBreakdown.powerDiffCapped = roundN(diff, 4);
    apBreakdown.powerDiffMultiplier = roundN(1 + diff * factor, 4);
    apBreakdown.rank = rank;
    apBreakdown.rankCoefficient = rankCoef;
    apBreakdown.loseStreak = streak;
    apBreakdown.moraleBuff = moraleBuff;
    apBreakdown.losingStreakProtectionBonus = protection;
    apBreakdown.formula = '(胜40/负15/平20) × (1 + min(战力差,20%)×0.5) × 段位系数 + 连败保护20（战意互斥）';
  }

  // 掉落：全部来自配置，不引入宿主随机
  const drops = [];
  const dropNotes = [];
  if (mode === 'SINGLE' || mode === 'WAVE') {
    for (const potion of asArray(cfg?.potions)) {
      if (potion?.id) {
        drops.push({ type: 'potion', id: potion.id, name: potion.name || potion.id, source: 'PVE 结算补充（3.5）' });
      }
    }
    dropNotes.push('药瓶消耗后通过 PVE 结算补充，不进入声望数值体系（3.5／6.1）');
    if (mode === 'WAVE') dropNotes.push('灵波动荡不计段位与竞技点（7.2）');
  } else if (mode === 'SANDBOX') {
    const floor = num(meta?.floor ?? state?.waveConfig?.floor, 1);
    const floors = asArray(pacing.floorCoefficients);
    const row = floors.find(r => num(r.floor) === floor) || floors[0] || null;
    if (row) {
      drops.push({
        type: 'sandbox_floor_drops', floor: num(row.floor, floor),
        text: row.drops || null,
        hpAtkDefCoef: num(row.hpAtkDefCoef, 1), speedCoef: num(row.speedCoef, 1),
        source: '7.1 秘境层级掉落'
      });
    }
    const blessings = asArray(meta?.blessings ?? state?.waveConfig?.blessings);
    for (const b of blessings) {
      drops.push({
        type: 'blessing',
        id: b?.id ?? b?.blessingId ?? null,
        name: b?.name ?? (typeof b === 'string' ? b : null),
        source: '7.1 战斗层 3 选 1 祝福（仅本局生效）'
      });
    }
    dropNotes.push('秘境专属套装仅秘境掉落、不可声望直购（B.3／6.3）');
  } else {
    dropNotes.push('PVP 不产出数值掉落；竞技点仅兑换外观、限定法宝外观、灵宠皮肤与挑战券（6.2）');
  }

  const notes = [repFormula, ...dropNotes, '难度仅改变 AI 决策准确率（切磋70%／进阶90%／论道100%），不改数值（1.2）'];
  if (mode === 'PVP' && apBreakdown.protection > 0) {
    notes.push('连败 ≥3 局且未触发战意 buff，额外 +20 竞技点（2.2）');
  }
  return {
    mode, outcome, ecoOutcome,
    reputation, arenaPoints, rankPoints, drops,
    breakdown: {
      reputation: { amount: reputation, formula: repFormula },
      arenaPoints: apBreakdown,
      rankPoints: { amount: rankPoints, win: num(rankCfg.win, 20), lose: num(rankCfg.lose, -15) },
      drops: { count: drops.length, notes: dropNotes }
    },
    notes,
    difficultyOnlyAffectsAiAccuracy: true
  };
}

/** 依据 events[] 构造中文高光时刻（DAMAGE／REACTION／DOWNED／REVIVE／INTERACT_RESOLVE） */
function collectHighlights(analysis, state, cfg, limit = 24) {
  const { log, skillNames, highlightPool } = analysis;
  const byVersion = new Map();
  const add = (ev, text, tags = []) => {
    if (!ev || !text) return;
    const key = num(ev.stateVersion, num(ev.eventId, 0));
    const item = {
      type: ev.type,
      round: num(ev.round, 0),
      stateVersion: num(ev.stateVersion, 0),
      eventId: num(ev.eventId, 0),
      actorId: actorIdOf(ev),
      targetId: targetIdOf(ev),
      text, tags
    };
    if (!byVersion.has(key) || byVersion.get(key).text.length < text.length) byVersion.set(key, item);
  };

  const topDamage = [...highlightPool.DAMAGE]
    .sort((a, b) => b.amount - a.amount || a.ev.stateVersion - b.ev.stateVersion)
    .slice(0, 8);
  for (const h of topDamage) {
    const ev = h.ev;
    const p = ev.payload || {};
    const tags = [];
    if (hasCrit(ev)) tags.push('暴击');
    if (p.eventType === 'DOT' || p.statusId) tags.push('DOT');
    else if (p.eventType === 'REACTION') tags.push('元素反应');
    else if (p.eventType === 'REFLECT' || p.isReflect === true) tags.push('反噬');
    else if (p.eventType === 'DOWNED_AUTO') tags.push('负血递增');
    if (num(p.absorbed) > 0) tags.push('护盾吸收');
    if (p.trueDamage === true) tags.push('真实伤害');
    const skill = skillNames[actionKey(ev)] || p.source || null;
    const tagText = tags.length ? `（${tags.join('／')}）` : '';
    const skillText = skill ? `：${skill}` : '';
    add(ev, `[第${num(ev.round)}回合] ${nameOf(state, h.actorId)} → ${nameOf(state, h.targetId)}${skillText}，造成 ${roundN(h.amount)} 点伤害${tagText}`, tags);
  }

  for (const h of highlightPool.REACTION.slice(0, 6)) {
    const p = h.ev.payload || {};
    const name = p.name || p.reactionId || '元素反应';
    add(h.ev, `[第${num(h.ev.round)}回合] 元素反应「${name}」：${nameOf(state, h.targetId)}（触发者 ${nameOf(state, h.actorId)}）`, ['元素反应']);
  }
  for (const h of highlightPool.DOWNED.slice(0, 6)) {
    const killer = h.attackerId ? `，击倒者 ${nameOf(state, h.attackerId)}` : '';
    add(h.ev, `[第${num(h.ev.round)}回合] ${nameOf(state, h.targetId)} 倒地${killer}`, ['倒地']);
  }
  for (const h of highlightPool.REVIVE.slice(0, 6)) {
    const p = h.ev.payload || {};
    const healer = h.actorId && h.actorId !== h.targetId ? `，扶起者 ${nameOf(state, h.actorId)}` : '';
    const hp = p.hp !== undefined ? `，气血 ${roundN(p.hp)}` : '';
    add(h.ev, `[第${num(h.ev.round)}回合] ${nameOf(state, h.targetId)} 复活${healer}${hp}`, ['复活']);
  }
  for (const h of highlightPool.INTERACT_RESOLVE.slice(0, 6)) {
    const p = h.ev.payload || {};
    const artifact = asArray(cfg?.artifacts).find(a => a.id === p.artifactId);
    const artName = artifact?.name || p.artifactId || '交互法宝';
    const result = p.accepted
      ? `冰封 ${nameOf(state, p.targetId)}`
      : (p.abandoned === false ? '未生效' : '放弃选择（不判负）');
    add(h.ev, `[第${num(h.ev.round)}回合] 交互法宝「${artName}」：${nameOf(state, h.actorId)} ${result}`, ['交互法宝']);
  }

  return [...byVersion.values()]
    .sort((a, b) => a.stateVersion - b.stateVersion || a.eventId - b.eventId)
    .slice(0, limit);
}

/** M21-1：结算并生成可立即持久化的 lastBattle */
export function settleBattle(state, cfg = {}, meta = {}) {
  const analysis = analyzeEvents(state, cfg);
  const mode = modeOf(meta, state);
  const playerSide = meta?.playerSide ?? state?.flags?.sideA ?? 'A';
  const outcome = outcomeOf(meta, state, playerSide);
  const winner = state?.result?.winner ?? meta?.winner ?? null;
  const endReason = endReasonOf(state, meta);
  const mvp = pickMvp(analysis, winner === 'DRAW' ? null : winner);
  const rewards = computeRewards(state, cfg, meta, analysis, outcome, mode);
  const highlights = collectHighlights(analysis, state, cfg);
  const rounds = num(state?.result?.rounds, num(state?.round, 0));

  const stats = {
    ...analysis.telemetry,
    mode,
    playerSide,
    outcome,
    endReason,
    endReasonText: END_REASON_CN[endReason] || endReason,
    durationSec: meta?.durationSec != null ? num(meta.durationSec) : null,
    mvpFormula: MVP_FORMULA_TEXT,
    units: analysis.units,
    bySide: analysis.bySide
  };

  // master_seed 仅驻留服务端（5.1／7.5），PVP 的 lastBattle 不下发
  const lastBattle = {
    battleId: state?.battleId ?? meta?.battleId ?? null,
    mode,
    difficulty: meta?.difficulty ?? state?.flags?.difficulty ?? null,
    protoVersion: state?.protoVersion ?? null,
    seed: state?.seed ?? null,
    masterSeed: mode === 'PVP' ? null : (state?.masterSeed ?? null),
    winner,
    playerSide,
    outcome,
    rounds,
    endReason,
    endReasonText: stats.endReasonText,
    durationSec: stats.durationSec,
    mvp,
    timestamp: meta?.timestamp ?? meta?.endedAt ?? state?.result?.timestamp ?? null,
    stateVersion: num(state?.stateVersion, analysis.telemetry.maxVersion),
    stateHash: state?.flags?.stateHash ?? null,
    stats,
    rewards,
    highlights,
    persist: { immediate: true, beforeunloadFallback: true, storage: 'localStorage' }
  };
  return { lastBattle, rewards, mvp, stats };
}

/** M21-2：可渲染的中文战报行、MVP 文案与高光时刻 */
export function formatBattleReport(state, settlement) {
  const s = settlement?.stats ? settlement : settleBattle(state, {});
  const lb = s.lastBattle || {};
  const stats = s.stats || {};
  const units = Array.isArray(stats.units) ? stats.units : [];
  const rows = [...units]
    .sort((a, b) => (b.damage + b.heal * 1.2) - (a.damage + a.heal * 1.2)
      || (a.side === b.side ? 0 : (a.side === 'A' ? -1 : 1)))
    .map(u => {
      const text = `${u.side}${u.kind === 'PET' ? '灵宠' : '人物'} ${u.name}：总伤害 ${u.damage}（命中 ${u.hits}／暴击 ${u.crits}）｜总治疗 ${u.heal}｜承伤 ${u.taken}｜击倒 ${u.knockdowns}｜控制 ${u.controls}｜复活 ${u.revives}`;
      return {
        unitId: u.unitId, side: u.side, kind: u.kind, name: u.name,
        damage: u.damage, heal: u.heal, taken: u.taken,
        hits: u.hits, crits: u.crits, knockdowns: u.knockdowns,
        controls: u.controls, revives: u.revives,
        text
      };
    });

  const mvp = s.mvp ?? lb.mvp ?? null;
  const outcomeText = OUTCOME_CN[lb.outcome ?? stats.outcome] || '未定';
  const title = `云墟仙战·擂台录｜第 ${lb.rounds ?? stats.rounds ?? 0} 回合战报 · ${outcomeText} · MVP ${mvp?.name || '暂无'}`;
  const mvpText = mvp
    ? `MVP：${mvp.name}（${mvp.unitId}）｜关键回合 第 ${mvp.keyRound} 回合｜评分 ${mvp.score}｜总伤害 ${mvp.damage}、总治疗 ${mvp.heal}、承伤 ${mvp.taken}、击倒 ${mvp.knockdowns}、控制 ${mvp.controls}、复活 ${mvp.revives}、命中 ${mvp.hits}、暴击 ${mvp.crits}`
    : 'MVP：暂无';

  let highlights = Array.isArray(lb.highlights) ? lb.highlights : [];
  if (!highlights.length) {
    const analysis = analyzeEvents(state, {});
    highlights = collectHighlights(analysis, state, {});
  }
  return { title, rows, mvpText, highlights };
}

/** M21-3：回放时间线直接引用 state.log，保证实时日志与回放 100% 同源 */
export function buildReplayTimeline(state) {
  const events = eventsOf(state);
  let maxVersion = num(state?.stateVersion, 0);
  for (const ev of events) {
    const v = num(ev?.stateVersion, 0);
    if (v > maxVersion) maxVersion = v;
  }
  return {
    events, // 只读事实源（禁止外部写入）；与 state.log 为同一数组引用
    maxVersion,
    rounds: num(state?.result?.rounds, num(state?.round, 0))
  };
}

/** 按 stateVersion 检索事件（精确匹配；传 fromVersion/toVersion 时按闭区间检索） */
export function getEventsAtVersion(state, version, opts = {}) {
  const log = eventsOf(state);
  if (isObj(opts) && (opts.fromVersion != null || opts.toVersion != null)) {
    const from = num(opts.fromVersion, 0);
    const to = num(opts.toVersion, Infinity);
    return log.filter(ev => num(ev?.stateVersion) >= from && num(ev?.stateVersion) <= to)
      .map(ev => ({ ...ev }));
  }
  const v = num(version, 0);
  return log.filter(ev => num(ev?.stateVersion) === v).map(ev => ({ ...ev }));
}
