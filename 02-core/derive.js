// 02-core/derive.js — M07：属性派生、装备/法宝评分、战力与有效战力、战前构筑校验、战斗单位生成
// 唯一权威：docs/00-需求原文.md 2.3 / 3.1 / 3.2 / 3.5 / 3.6；00-contracts/precedence.md（R3/R6/R11）；
//          00-contracts/core-api.md；00-contracts/types.js；01-config/*.json。
// 铁律：纯 ESM；只 import 00-contracts/*；禁止非确定性随机、系统时钟与 IO；数值全部来自 cfg。
// 3.6 战力公式的排版系数以 R3 嵌套代码块为唯一口径（JSON 未单列该公式），集中登记于 POWER_FORMULA。

import { createUnitState } from '../00-contracts/types.js';
import { unitId, stableGroupOrder } from '../00-contracts/ids.js';

/** 3.6 / R3 唯一生效公式系数（结构常量，非玩法可调数值） */
const POWER_FORMULA = Object.freeze({
  hero: Object.freeze({
    maxHp: 0.08, atkPhys: 1.2, atkMag: 1.2, defPhys: 0.6, defMag: 0.6, speed: 1.0,
    skill: 10, equipmentScore: 1, artifactScore: 1, healCoeff: 20,
    healPerRound: 0.3, revive: 0.08
  }),
  pet: Object.freeze({
    maxHp: 0.06, attack: 1.0, speed: 0.8, skill: 3, base: 15, teamFactor: 0.8
  }),
  bondOrCoopCoef: 0.02
});
/** 3.3 每角色携带 4 技能（JSON 未单列该数量） */
const HERO_SKILL_COUNT = 4;
const CN_TO_POINT_KEY = Object.freeze({ 力: 'li', 灵: 'ling', 体: 'ti', 敏: 'min', 耐: 'nai' });
const FORBIDDEN_COOP_NAMES = ['亡语联动'];
const FORBIDDEN_COOP_IDS = ['coop_06', 'coop_deathrattle', 'coop_wangyu'];

function isObj(v) { return Boolean(v) && typeof v === 'object' && !Array.isArray(v); }
function num(v, fallback = 0) { const n = Number(v); return Number.isFinite(n) ? n : fallback; }
function asArray(v) { return Array.isArray(v) ? v : (isObj(v) && Array.isArray(v.items) ? v.items : []); }
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function roundN(v, p = 2) { const f = 10 ** p; return Math.round(num(v) * f) / f; }
function sum(list) { return list.reduce((s, v) => s + v, 0); }

/** 归一化 cfg：约定为「文件名(去 .json) -> 解析后的 JSON」字典 */
function cfgOf(cfg) {
  const root = isObj(cfg?.CONFIG) ? cfg.CONFIG : (isObj(cfg?.cfg) ? cfg.cfg : (isObj(cfg) ? cfg : {}));
  return {
    root,
    attributes: root.attributes || {},
    constants: root.constants || root,
    equipment: root.equipment || {},
    sets: asArray(root.sets),
    artifacts: asArray(root.artifacts),
    bonds: asArray(root.bonds),
    cooperations: asArray(root.cooperations || root.coops),
    pets: asArray(root.pets),
    sects: asArray(root.sects),
    daoyun: asArray(root.daoyun),
    statuses: asArray(root.statuses),
    reactions: asArray(root.reactions),
    waves: asArray(root.waves),
    blessings: asArray(root.blessings),
    events: asArray(root.events),
    elements: root.elements || {},
    potions: asArray(root.potions),
    heroSkills: asArray(root['hero-skills'] || root.heroSkills),
    petSkills: asArray(root['pet-skills'] || root.petSkills),
    catalog: root['id-catalog'] || root.idCatalog || {},
    economy: root.economy || {},
    matchmaking: root.matchmaking || {}
  };
}

function effectivePoints(points) {
  const p = isObj(points) ? points : {};
  return {
    li: num(p.li ?? p['力'] ?? p.str, 0),
    ling: num(p.ling ?? p['灵'] ?? p.int, 0),
    ti: num(p.ti ?? p['体'] ?? p.con, 0),
    min: num(p.min ?? p['敏'] ?? p.agi, 0),
    nai: num(p.nai ?? p['耐'] ?? p.end, 0)
  };
}

function pointTotal(points) { return sum(Object.values(points)); }

/** 纯确定性哈希替代 rand(0.85,1.15)：不使用非确定性随机源，同一装备与副词条恒得同一掷骰 */
function deterministicRoll(seedText, min, max) {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    h ^= seedText.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  return min + (max - min) * ((h >>> 0) / 4294967296);
}

function applyStatOp(stats, op) {
  if (!isObj(op) || op.op !== 'MOD_STAT' || !op.stat) return;
  const key = op.stat === 'hp' ? 'maxHp' : op.stat;
  const before = num(stats[key], 0);
  const value = num(op.value, 0);
  const mode = op.mode || 'add';
  if (mode === 'mul' || mode === 'multiply') stats[key] = before * (1 + value);
  else if (mode === 'set') stats[key] = value;
  else stats[key] = before + value;
}

function qualityDefOf(C, quality) {
  return C.equipment.qualities.find(q => q.quality === quality || q.name === quality) || null;
}
function slotDefOf(C, slot) {
  return C.equipment.slots.find(s => s.slot === slot || s.name === slot) || null;
}
function affixBaseOf(C, stat) {
  if (C.equipment.AFFIX_BASE && C.equipment.AFFIX_BASE[stat] != null) return num(C.equipment.AFFIX_BASE[stat], 0);
  const row = (C.equipment.affixStats || []).find(a => a.stat === stat);
  return num(row?.base, 0);
}
function normalizeAffixes(affixes) {
  if (Array.isArray(affixes)) return affixes.filter(isObj);
  if (isObj(affixes)) return Object.entries(affixes).map(([stat, v]) => isObj(v) ? { stat, ...v } : { stat, value: v });
  return [];
}
function resolveSetId(piece, slot, C) {
  if (piece.setSetId || piece.setId || piece.set) return piece.setSetId || piece.setId || piece.set;
  if (piece.setName) {
    const tag = String(piece.setName).replace(/套$/, '');
    const found = C.sets.find(s => s.name === piece.setName || String(s.name).replace(/套$/, '') === tag);
    if (found) return found.id;
  }
  if (piece.name) {
    for (const s of C.sets) {
      if (s.equipmentNames && s.equipmentNames[slot] === piece.name) return s.id;
    }
  }
  return null;
}

/** 3.5 装备主属性/副词条/评分：全部取自 cfg.equipment，副词条掷骰取自条目 rand 或确定性哈希 */
function computeEquipmentDetail(piece, C, fallbackSlot = null) {
  const slot = piece.slot || piece.part || piece.position || fallbackSlot;
  const sd = slotDefOf(C, slot);
  const qd = qualityDefOf(C, piece.quality) || C.equipment.qualities[0] || {};
  const mainCoef = num(qd.mainCoef, 1);
  const mainValue = num(piece.mainValue, Math.max(1, Math.round(num(sd?.mainStatBase, 0) * mainCoef)));
  const rollCfg = C.equipment.affixRoll || {};
  const rollMin = num(rollCfg.min, 0.85);
  const rollMax = num(rollCfg.max, 1.15);
  const weight = num(C.equipment.formulas?.scoreWeight, 0.6);
  const affixes = normalizeAffixes(piece.affixes).map((a, idx) => {
    const stat = a.stat || a.key || a.attr;
    const base = affixBaseOf(C, stat);
    const rawRand = a.rand != null ? a.rand : (Array.isArray(piece.rolls) ? piece.rolls[idx] : undefined);
    const rand = rawRand != null
      ? clamp(num(rawRand, 1), rollMin, rollMax)
      : deterministicRoll(`${piece.id || ''}|${slot}|${piece.quality}|${stat}|${idx}`, rollMin, rollMax);
    const value = num(a.value, Math.max(1, Math.round(base * mainCoef * rand)));
    return { stat, value, rand: roundN(rand, 4), formula: `max(1, round(${base} × ${mainCoef} × ${roundN(rand, 4)}))` };
  });
  const affixSum = sum(affixes.map(a => a.value));
  const score = roundN(mainValue + affixSum * weight);
  return {
    slot: sd?.slot || slot,
    slotName: sd?.name || slot,
    quality: qd.quality || piece.quality,
    qualityName: qd.name || piece.quality,
    mainStat: piece.mainStat ?? null,
    mainValue,
    mainFormula: `max(1, round(${num(sd?.mainStatBase, 0)} × ${mainCoef}))`,
    affixes,
    affixSum,
    score,
    scoreFormula: `${mainValue} + Σ副词条 × ${weight}`,
    setId: resolveSetId(piece, sd?.slot || slot, C)
  };
}

function normalizeEquipment(equipment, C) {
  const pairs = [];
  if (Array.isArray(equipment)) {
    for (const item of equipment) if (isObj(item)) pairs.push({ key: item.slot || item.part || item.position, piece: item });
  } else if (isObj(equipment)) {
    for (const [key, piece] of Object.entries(equipment)) if (isObj(piece)) pairs.push({ key, piece });
  }
  return pairs.map(({ key, piece }) => computeEquipmentDetail(piece, C, key));
}

/** 3.5 套装 2/4/6 件档位统计：同套取已达最高档，通用/秘境各自独立 */
function collectSetTiers(items, C) {
  const counts = new Map();
  for (const it of items) if (it.setId) counts.set(it.setId, (counts.get(it.setId) || 0) + 1);
  const tiers = [];
  const statOps = [];
  const powerCoefs = [];
  const setCounts = {};
  for (const setId of [...counts.keys()].sort()) {
    const count = counts.get(setId);
    const def = C.sets.find(s => s.id === setId);
    if (!def) continue;
    const reached = asArray(def.triggerPieces).filter(p => count >= p);
    const tier = reached.length ? Math.max(...reached) : 0;
    const powerBonus = tier ? num(def.powerBonus?.[String(tier)], 0) : 0;
    // ON_BATTLE_INIT 的 MOD_STAT：取已达到的最高档；若最高档未声明 ON_BATTLE_INIT 属性（秘境套装 4/6 件为独立机制），
    // 则沿用不高于该档位的最高 ON_BATTLE_INIT 属性（如 2 件的常驻属性仍生效）
    let ops = [];
    if (tier) {
      const initHooks = (def.hooks || []).filter(h => h.hook === 'ON_BATTLE_INIT' && count >= num(h.pieces, 2));
      const topPieces = initHooks.reduce((mx, h) => Math.max(mx, num(h.pieces, 0)), 0);
      const atTop = initHooks.filter(h => num(h.pieces, 0) === topPieces);
      const withOps = atTop.flatMap(h => asArray(h.ops)).filter(o => o.op === 'MOD_STAT');
      ops = withOps.length ? withOps : initHooks.filter(h => num(h.pieces, 0) === Math.max(...initHooks.map(x => num(x.pieces, 0)))).flatMap(h => asArray(h.ops)).filter(o => o.op === 'MOD_STAT');
    }
    statOps.push(...ops);
    setCounts[setId] = {
      setId, name: def.name, category: def.category || null,
      count, tier, powerBonus, effects: tier ? (def.effects?.[String(tier)] || null) : null
    };
    if (tier) {
      tiers.push(setCounts[setId]);
      if (powerBonus) powerCoefs.push({ source: `${def.name}${tier}件`, category: 'set', value: powerBonus, setId });
    }
  }
  return { tiers, statOps, powerCoefs, setCounts };
}

/** 3.6 / 3.5 法宝评分：S = Σattr×1.0 + V_effect + Σk_j + R_base；以珍品基准分值公示 */
export function computeArtifactScore(artifactId, cfg) {
  const C = cfgOf(cfg);
  let id = artifactId;
  let quality = 'zhen';
  if (isObj(artifactId)) {
    id = artifactId.id || artifactId.artifactId;
    quality = artifactId.quality || quality;
  } else if (typeof artifactId === 'string') {
    const m = /^(.+?)[@:_](fan|liang|zhen|ji|xian)$/.exec(artifactId);
    if (m) { id = m[1]; quality = m[2]; }
  }
  const def = C.artifacts.find(a => a.id === id || a.name === id);
  if (!def || !isObj(def.score)) return 0;
  const sc = def.score;
  const rBase = sc.rBase || {};
  const k = sc.kModifiers || {};
  const cooldownTurns = num((def.limits || {}).cooldownTurns, 0);
  const kSum = num(k.activeInteraction, 0) + num(k.perBattleOnce, 0) + num(k.cooldownPerTurn, 0) * cooldownTurns;
  const attrsSum = sum(asArray(def.attrs || def.attributes || []).map(a => num(typeof a === 'number' ? a : a.value, 0)));
  const computed = attrsSum + num(sc.vEffect, 0) + kSum + num(rBase[quality], 0);
  const zhenBaseline = num(sc.zhenBaseline, computed);
  if (quality === 'zhen') return roundN(zhenBaseline);
  if (quality === 'xian') return roundN(zhenBaseline + num(sc.xianBonus, 0));
  return roundN(zhenBaseline - num(rBase.zhen, 0) + num(rBase[quality], 0));
}

/** 3.5 装备评分 = 主属性 + Σ(副词条 × 0.6) */
export function computeEquipmentScore(equip, cfg) {
  const C = cfgOf(cfg);
  if (!isObj(equip)) return 0;
  return computeEquipmentDetail(equip, C, equip.slot).score;
}

function realmList(C) {
  return [...asArray(C.attributes.realms)].sort((a, b) => num(a.minAllocatedPoints, 0) - num(b.minAllocatedPoints, 0));
}
function realmByPoints(allocated, C) {
  const list = realmList(C);
  let hit = null;
  for (const r of list) if (allocated >= num(r.minAllocatedPoints, Infinity)) hit = r;
  return hit;
}
function realmByKey(key, C) {
  if (!key) return null;
  return realmList(C).find(r => r.key === key || r.name === key) || null;
}
function realmRank(key, C) {
  const idx = realmList(C).findIndex(r => r.key === key);
  return idx < 0 ? -1 : idx;
}
function passiveOps(passive) {
  const ops = [];
  if (!isObj(passive)) return ops;
  const stats = [...asArray(passive.stats)];
  // 境界配置同时声明 stat/stats 与 ON_BATTLE_INIT 钩子（同一加成两种写法）：按 stat 去重，避免双算
  const covered = new Set();
  for (const h of asArray(passive.hooks)) {
    if (h.hook !== 'ON_BATTLE_INIT') continue;
    for (const o of asArray(h.ops)) {
      if (o.op !== 'MOD_STAT') continue;
      ops.push(o);
      covered.add(o.stat);
    }
  }
  if (passive.stat) stats.push(passive.stat);
  for (const stat of stats) {
    if (!stat || covered.has(stat)) continue;
    covered.add(stat);
    ops.push({ op: 'MOD_STAT', stat, mode: passive.mode || 'add', value: num(passive.value, 0) });
  }
  return ops;
}
/** 境界被动中需在结算期生效的加成（化神：大招伤害 +15%，PRE_DAMAGE hook 声明） */
function realmUltDamage(realmDef) {
  let total = 0;
  for (const h of asArray(realmDef?.passive?.hooks)) {
    if (h.hook !== 'PRE_DAMAGE') continue;
    for (const o of asArray(h.ops)) {
      if (o.op === 'MOD_STAT' && o.stat === 'ultDamage') total += num(o.value, 0);
    }
  }
  return total;
}
function getLendCount(slot) {
  if (!isObj(slot)) return 0;
  const v = slot.lendCount ?? slot.lentTimes ?? slot.lendTimes ?? slot.borrowOutCount ?? slot.lent;
  if (typeof v === 'number') return Math.max(0, Math.floor(v));
  if (isObj(v)) return Math.max(0, Math.floor(num(v.times ?? v.count, 0)));
  if (Array.isArray(v)) return v.length;
  return 0;
}
function borrowInExtraPoints(C, borrowed) {
  if (!isObj(borrowed)) return 0;
  if (borrowed.includedInPoints === true || borrowed.includedInPoints == null && borrowed.points == null && borrowed.times == null && borrowed.count == null) return 0;
  if (borrowed.points != null && borrowed.includedInPoints !== true) return num(borrowed.points, 0);
  const times = num(borrowed.times ?? borrowed.count, 0);
  return times * num(C.attributes.borrow?.inGain, 0);
}

/** 3.1 七条派生式，取自 cfg.attributes.derivation */
function deriveBaseStats(points, C) {
  const stats = {};
  for (const rule of asArray(C.attributes.derivation)) {
    const terms = sum(asArray(rule.terms).map(t => num(points[CN_TO_POINT_KEY[t.attribute]], 0) * num(t.coefficient, 0)));
    stats[rule.key] = num(rule.base, 0) + terms;
  }
  return stats;
}

/** 3.6 预估每回合治疗量：角色已装备治疗技能的单次回复均值 × 治疗系数 */
function estimateHealPerRound(skillIds, atkMag, healCoeff, C) {
  const byId = new Map(C.heroSkills.map(s => [s.id, s]));
  const values = [];
  for (const sid of asArray(skillIds)) {
    const skill = byId.get(sid);
    if (!skill) continue;
    const healOps = (skill.hooks || []).flatMap(h => asArray(h.ops))
      .filter(o => o.op === 'HEAL' && o.healCoeff === true && o.basis === 'atkMag' && o.multiplier != null);
    if (healOps.length) values.push(atkMag * num(healOps[0].multiplier, 0));
  }
  if (!values.length) return 0;
  return (sum(values) / values.length) * healCoeff;
}

/** 角色属性快照（R6 借点掉境界保留原境界被动与战力加成系数） */
export function deriveHeroAttributes(slot, cfg) {
  const C = cfgOf(cfg);
  const s = isObj(slot) ? slot : {};
  const points = effectivePoints(s.points);
  const rc = C.attributes.realmConfig || {};
  const allocated = pointTotal(points) + borrowInExtraPoints(C, s.borrowed);
  const computedRealm = realmByPoints(allocated, C);
  const originalRealm = realmByKey(s.realm ?? s.originalRealm, C);
  const lendCount = getLendCount(s);
  const keepOriginal = Boolean(
    (lendCount > 0 || s.retainedRealm === true)
    && originalRealm && rc.keepOriginalPassiveOnBorrowOut !== false
    && rc.keepOriginalPowerCoefOnBorrowOut !== false
    && realmRank(originalRealm.key, C) > realmRank(computedRealm?.key, C)
  );
  const realmDef = keepOriginal ? originalRealm : computedRealm;

  const base = deriveBaseStats(points, C);
  const stats = { ...base };
  for (const op of passiveOps(realmDef?.passive)) applyStatOp(stats, op);

  const items = normalizeEquipment(s.equipment, C);
  const setInfo = collectSetTiers(items, C);
  for (const op of setInfo.statOps) applyStatOp(stats, op);

  const healCfg = C.attributes.healCoeff || {};
  const healCoeff = num(healCfg.base, 1) + points.ling * num(healCfg.perSpirit, 0.02)
    + sum(setInfo.statOps.filter(o => o.stat === 'healCoeff' && (o.mode === 'add' || !o.mode)).map(o => num(o.value, 0)));
  const combat = C.constants.combat || {};
  // 非 3.1 基础属性键（暴击率/暴伤/治疗增效/状态命中/状态抵抗）：汇总境界被动 + 套装 statOps（均只进派生一次）
  const extraOps = [...passiveOps(realmDef?.passive), ...setInfo.statOps];
  const extraSum = names => {
    let add = 0, mul = 1;
    for (const o of extraOps) {
      if (!names.includes(o.stat)) continue;
      const v = num(o.value, 0);
      if (o.mode === 'mul' || o.mode === 'multiply') mul *= (Math.abs(v) >= 0.5 ? v : 1 + v);
      else if (o.mode == null || o.mode === 'add') add += v;
    }
    return add + (mul - 1);
  };
  const extraSet = names => {
    const last = extraOps.filter(o => names.includes(o.stat) && o.mode === 'set').pop();
    return last ? num(last.value, 0) : null;
  };
  const critRateDerived = extraSet(['critRate']) ?? (num(combat.critRate, 0.05) + extraSum(['critRate']));
  const critDamageBonus = extraSum(['critDamage', 'critMult', 'critDamageBonus']);
  const healEffectBonus = extraSum(['healEffect']);
  const statusHitDerived = num(combat.statusHitBase, 0) + extraSum(['statusHit']);
  const statusResistDerived = num(combat.statusResistBase, 0) + extraSum(['statusResist']);
  const spiritCfg = C.constants.rp?.spirit || {};
  const rpCfg = C.constants.rp || {};
  const sectDef = C.sects.find(x => x.id === s.sectId) || null;
  const skillIds = asArray(s.skills);
  const artifactId = s.artifactId ?? null;
  const equipmentScore = roundN(sum(items.map(i => i.score)));
  const artifactScore = computeArtifactScore(artifactId, C.root);
  const estimatedHeal = estimateHealPerRound(skillIds, stats.atkMag, healCoeff, C);
  const reviveTarget = C.constants.downed?.reviveTarget || {};
  const reviveCount = num(reviveTarget.reviveMaxPerHeroPerBattle, 0);
  const bonusCoefs = [];
  if (realmDef && num(realmDef.powerCoef, 0)) {
    bonusCoefs.push({ source: `境界「${realmDef.name}」`, category: 'realm', value: num(realmDef.powerCoef, 0), unitId: s.id || null });
  }
  bonusCoefs.push(...setInfo.powerCoefs.map(b => ({ ...b, unitId: s.id || null })));
  const attrKeys = Object.keys(base);
  const rounded = {};
  for (const k of attrKeys) rounded[k] = Math.round(num(stats[k], 0));

  return {
    kind: 'HERO', id: s.id || null, side: s.side || null, groupIndex: s.groupIndex ?? null,
    name: s.name || sectDef?.name || null, sectId: s.sectId || 'common', subSectId: s.subSectId ?? null,
    daoyunId: s.daoyunId ?? resolveDaoyunId(s.sectId, s.subSectId, C), element: sectDef?.element || 'none',
    points, allocatedPoints: allocated,
    realm: realmDef?.key || null, realmName: realmDef?.name || null,
    computedRealm: computedRealm?.key || null, originalRealm: originalRealm?.key || null,
    retainedRealm: keepOriginal, powerCoef: num(realmDef?.powerCoef, 0),
    passive: realmDef?.passive || null,
    borrowed: s.borrowed || null, lendCount,
    base: Object.fromEntries(attrKeys.map(k => [k, roundN(base[k], 4)])),
    setStats: Object.fromEntries(attrKeys.map(k => [k, roundN(stats[k] - base[k], 4)])),
    setCounts: setInfo.setCounts, activeSets: setInfo.tiers,
    equipment: items, equipmentScore,
    artifactId, artifactScore,
    maxHp: rounded.maxHp, maxMp: rounded.maxMp, mp: rounded.maxMp,
    spirit: num(spiritCfg.cap, 5), maxSpirit: num(spiritCfg.cap, 5),
    atkPhys: rounded.atkPhys, atkMag: rounded.atkMag,
    defPhys: rounded.defPhys, defMag: rounded.defMag, speed: rounded.speed,
    healCoeff: roundN(healCoeff, 4),
    critRate: roundN(critRateDerived, 4), dodgeRate: num(combat.dodge, 0.03),
    critDamageBonus: roundN(critDamageBonus, 4), healEffect: roundN(healEffectBonus, 4),
    statusHit: roundN(statusHitDerived, 4), statusResist: roundN(statusResistDerived, 4),
    damageReduction: 0, ultDamage: roundN(realmUltDamage(realmDef), 4),
    rp: num(rpCfg.initial, 0), maxRp: num(rpCfg.hardCap, 200),
    skillIds: [...skillIds], skillCount: skillIds.length,
    estimatedHealPerRound: roundN(estimatedHeal, 4),
    reviveCount, revivePct: num(reviveTarget.reviveSkillPct, 0),
    bonusCoefs,
    formulas: [
      ...asArray(C.attributes.derivation).map(r => `${r.name} = ${r.formula}`),
      `治疗系数 = ${num(healCfg.base, 1)} + 灵 × ${num(healCfg.perSpirit, 0.02)}（含借入有效灵点数）${sum(setInfo.statOps.filter(o => o.stat === 'healCoeff').map(o => num(o.value, 0))) ? ' + 套装治疗系数加成' : ''}`
    ]
  };
}

/** 灵宠属性快照：品种基础 + 两段差异化成长（逐回合取整）+ 30 点加点（灵只加 2 法攻，不提供 MP） */
export function derivePetAttributes(slot, cfg) {
  const C = cfgOf(cfg);
  const s = isObj(slot) ? slot : {};
  const petDef = C.pets.find(p => p.id === s.petId || p.name === s.petId) || null;
  const levelCap = num(C.attributes.pointGain?.petLevelCap, num(C.economy.reputationPrices?.petLevelUp?.maxLevel, 5));
  const level = clamp(Math.round(num(s.level, 1)), 1, levelCap);
  const points = effectivePoints(s.points);
  const growth = petDef?.growth || {};
  const baseStats = petDef?.baseStats || {};
  const grown = {};
  for (const key of Object.keys(baseStats)) {
    let v = num(baseStats[key], 0);
    for (let lv = 2; lv <= level; lv += 1) {
      const seg = lv <= 3 ? (growth.levels_1_3 || {}) : (growth.levels_4_5 || {});
      v = Math.round(v * (1 + num(seg[key], 0)));
    }
    grown[key] = v;
  }
  const stats = {
    maxHp: num(grown.hp, 0), atkPhys: num(grown.atkPhys, 0), atkMag: num(grown.atkMag, 0),
    defPhys: num(grown.defPhys, 0), defMag: num(grown.defMag, 0), speed: num(grown.speed, 0)
  };
  const perPoint = asArray(C.attributes.attributeMeta?.perPoint);
  const spiritOnlyMag = C.attributes.petAttributes?.spiritGivesMp === false;
  for (const cn of asArray(C.attributes.attributeMeta?.order)) {
    const row = perPoint.find(p => p.attribute === cn);
    const gains = isObj(row?.gains) ? row.gains : {};
    const entries = cn === '灵' && spiritOnlyMag
      ? [['atkMag', num(C.attributes.petAttributes.spiritGivesMagAtk, 2)]]
      : Object.entries(gains);
    for (const [stat, coef] of entries) {
      const key = stat === 'hp' ? 'maxHp' : stat;
      if (stats[key] == null) continue;
      stats[key] += num(points[CN_TO_POINT_KEY[cn]], 0) * num(coef, 0);
    }
  }
  const combat = C.constants.combat || {};
  const spiritCfg = C.constants.rp?.spirit || {};
  const rpCfg = C.constants.rp || {};
  const skillIds = asArray(s.skills);
  const bonusCoefs = [];
  const bondIds = asArray(s.bondIds ?? (s.bondId != null ? [s.bondId] : []));
  const coopIds = asArray(s.coopIds ?? (s.coopId != null ? [s.coopId] : []));
  const bondId = s.bondId ?? bondIds[0] ?? null;
  const coopId = s.coopId ?? coopIds[0] ?? null;
  const bondDef = C.bonds.find(b => b.id === bondId);
  const coopDef = C.cooperations.find(c => c.id === coopId);
  const bondActive = isBondActive(s, bondDef, C);
  if (bondActive) bonusCoefs.push({ source: `羁绊「${bondDef.name}」`, category: 'bond', value: POWER_FORMULA.bondOrCoopCoef });
  if (coopDef && !isForbiddenCoop(coopDef)) {
    bonusCoefs.push({ source: `协战「${coopDef.name}」`, category: 'coop', value: POWER_FORMULA.bondOrCoopCoef });
  }
  return {
    kind: 'PET', id: s.id || null, side: s.side || null, groupIndex: s.groupIndex ?? null,
    name: s.name || petDef?.name || null, petId: s.petId || null, level,
    element: petDef?.element || 'none', role: petDef?.role || null,
    points, allocatedPoints: pointTotal(points),
    bondId, bondIds, coopId,
    bondActive, uniquePassive: petDef?.uniquePassive || null,
    base: Object.fromEntries(Object.keys(stats).map(k => [k, Math.round(num(grown[k === 'maxHp' ? 'hp' : k], 0))])),
    setStats: {}, setCounts: {}, activeSets: [],
    equipment: [], equipmentScore: 0, artifactId: null, artifactScore: 0,
    maxHp: Math.round(stats.maxHp), maxMp: 0, mp: 0,
    spirit: num(spiritCfg.initial, 3), maxSpirit: num(spiritCfg.cap, 5),
    atkPhys: Math.round(stats.atkPhys), atkMag: Math.round(stats.atkMag),
    defPhys: Math.round(stats.defPhys), defMag: Math.round(stats.defMag), speed: Math.round(stats.speed),
    attack: Math.round(Math.max(stats.atkPhys, stats.atkMag)),
    healCoeff: num(C.attributes.healCoeff?.base, 1),
    critRate: num(combat.critRate, 0.05), dodgeRate: num(combat.dodge, 0.03),
    damageReduction: 0, ultDamage: 0,
    rp: num(rpCfg.initial, 0), maxRp: num(rpCfg.hardCap, 200),
    skillIds: [...skillIds], skillCount: skillIds.length,
    bonusCoefs
  };
}

function isForbiddenCoop(coop) {
  if (!coop) return false;
  if (FORBIDDEN_COOP_IDS.includes(coop.id)) return true;
  return FORBIDDEN_COOP_NAMES.some(n => String(coop.name || '').includes(n));
}
function resolveDaoyunId(sectId, subSectId, C) {
  if (!sectId || !subSectId || sectId === subSectId) return null;
  const hit = asArray(C.daoyun).find(d => d.mainSect === sectId && d.subSect === subSectId);
  return hit ? hit.id : null;
}

function isBondActive(petSlot, bondDef, C) {
  if (!isObj(petSlot) || !bondDef) return false;
  const cond = bondDef.activationCondition || {};
  if (cond.petId && cond.petId !== petSlot.petId) return false;
  if (bondDef.isExclusive) {
    const sect = petSlot.subSectId ?? petSlot.ownerSectId ?? petSlot.sectId;
    const allowed = asArray(cond.subSectIds);
    if (allowed.length && sect && !allowed.includes(sect)) return false;
  }
  return true;
}

function buildSnapshot(build, cfg) {
  const C = cfgOf(cfg);
  const b = isObj(build) ? build : {};
  const heroes = asArray(b.heroSlots).map((slot, i) => ({
    ...deriveHeroAttributes(slot, C.root),
    id: unitId('A', i), side: 'A', groupIndex: i,
    name: slot?.name || `${C.sects.find(s => s.id === slot?.sectId)?.name || '人物'}${i + 1}`
  }));
  const pets = asArray(b.petSlots).map((slot, i) => ({
    ...derivePetAttributes(slot, C.root),
    id: unitId('A', (C.constants.group?.heroPerSide ?? 5) + i), side: 'A',
    groupIndex: (C.constants.group?.heroPerSide ?? 5) + i,
    name: slot?.name || C.pets.find(p => p.id === slot?.petId)?.name || `灵宠${i + 1}`
  }));
  const bonusCoefs = [
    ...heroes.flatMap(h => (h.bonusCoefs || []).map(c => ({ ...c, unitId: c.unitId || h.id }))),
    ...pets.flatMap(p => (p.bonusCoefs || []).map(c => ({ ...c, unitId: c.unitId || p.id })))
  ];
  const snapshot = { heroes, pets, potions: asArray(b.potions), bonusCoefs, name: b.name || null, presetId: b.presetId || null };
  const powerResult = computePower(snapshot, C.root);
  return { ...snapshot, ...powerResult };
}

/** 3.6 战力与有效战力：breakdown 逐项公示（含系数来源与上限截断） */
export function computePower(snapshot, cfg) {
  const C = cfgOf(cfg);
  const root = isObj(snapshot) ? snapshot : {};
  const heroes = root.kind === 'HERO' ? [root] : asArray(root.heroes);
  const pets = root.kind === 'PET' ? [root] : asArray(root.pets);
  const ph = POWER_FORMULA.hero;
  const pp = POWER_FORMULA.pet;
  const breakdown = [];
  const add = (row) => breakdown.push(row);
  const idOf = unit => unit.id ?? (unit.side != null && unit.groupIndex != null ? unitId(unit.side, unit.groupIndex) : null);
  const row = (unit, key, name, value, formula) => ({
    unitId: idOf(unit), side: unit.side ?? null, kind: unit.kind ?? null,
    group: 'power', key, name, value: roundN(value, 4), formula
  });

  let heroPower = 0;
  for (const h of heroes) {
    const terms = [
      ['maxHp', '气血', num(h.maxHp, 0) * ph.maxHp, `气血 ${num(h.maxHp, 0)} × ${ph.maxHp}`],
      ['atkPhys', '物攻', num(h.atkPhys, 0) * ph.atkPhys, `物攻 ${num(h.atkPhys, 0)} × ${ph.atkPhys}`],
      ['atkMag', '法攻', num(h.atkMag, 0) * ph.atkMag, `法攻 ${num(h.atkMag, 0)} × ${ph.atkMag}`],
      ['defPhys', '物防', num(h.defPhys, 0) * ph.defPhys, `物防 ${num(h.defPhys, 0)} × ${ph.defPhys}`],
      ['defMag', '法防', num(h.defMag, 0) * ph.defMag, `法防 ${num(h.defMag, 0)} × ${ph.defMag}`],
      ['speed', '速度', num(h.speed, 0) * ph.speed, `速度 ${num(h.speed, 0)} × ${ph.speed}`],
      ['skills', '已装备技能数', num(h.skillCount ?? asArray(h.skillIds).length, 0) * ph.skill, `技能数 × ${ph.skill}`],
      ['equipmentScore', '装备评分', num(h.equipmentScore, 0) * ph.equipmentScore, `装备评分 × ${ph.equipmentScore}`],
      ['artifactScore', '法宝评分', num(h.artifactScore, 0) * ph.artifactScore, `法宝评分 × ${ph.artifactScore}`],
      ['healCoeff', '治疗系数', num(h.healCoeff, 0) * ph.healCoeff, `治疗系数 × ${ph.healCoeff}`],
      ['healPerRound', '预估每回合治疗量', num(h.estimatedHealPerRound, 0) * ph.healPerRound, `预估每回合治疗量 × ${ph.healPerRound}`],
      ['revive', '复苏折算', num(h.maxHp, 0) * num(h.revivePct, num(C.constants.downed?.reviveTarget?.reviveSkillPct, 0)) * num(h.reviveCount, num(C.constants.downed?.reviveTarget?.reviveMaxPerHeroPerBattle, 0)) * ph.revive, `最大气血 × ${num(h.revivePct, 0.5)} × 每局次数 × ${ph.revive}`]
    ];
    for (const [key, name, value, formula] of terms) add(row(h, key, name, value, formula));
    const subtotal = sum(terms.map(t => t[2]));
    heroPower += subtotal;
    add({ ...row(h, 'heroSubtotal', '角色战力小计', subtotal, 'Σ角色各项'), group: 'subtotal' });
  }

  let petPower = 0;
  for (const p of pets) {
    const attack = num(p.attack, Math.max(num(p.atkPhys, 0), num(p.atkMag, 0)));
    const terms = [
      ['maxHp', '气血', num(p.maxHp, 0) * pp.maxHp, `气血 ${num(p.maxHp, 0)} × ${pp.maxHp}`],
      ['attack', '攻击', attack * pp.attack, `攻击(max(物攻,法攻)) ${attack} × ${pp.attack}`],
      ['speed', '速度', num(p.speed, 0) * pp.speed, `速度 ${num(p.speed, 0)} × ${pp.speed}`],
      ['skills', '技能数', num(p.skillCount ?? asArray(p.skillIds).length, 0) * pp.skill, `技能数 × ${pp.skill}`],
      ['base', '基础分', pp.base, `固定加分 ${pp.base}`]
    ];
    for (const [key, name, value, formula] of terms) add(row(p, key, name, value, formula));
    const subtotal = sum(terms.map(t => t[2]));
    petPower += subtotal;
    add({ ...row(p, 'petSubtotal', '宠物战力小计', subtotal, 'Σ宠物各项'), group: 'subtotal' });
  }

  const petTeamPower = petPower * pp.teamFactor;
  const power = heroPower + petTeamPower;
  add({ scope: 'TEAM', group: 'total', key: 'petTeamPower', name: '宠物战力折算', value: roundN(petTeamPower, 4), formula: `Σ宠物战力 × ${pp.teamFactor}` });
  add({ scope: 'TEAM', group: 'total', key: 'displayPower', name: '队伍显示战力', value: roundN(power, 4), formula: 'Σ角色战力 + 宠物战力 × 0.8' });

  const rawCoefs = Array.isArray(root.bonusCoefs) ? root.bonusCoefs : [
    ...heroes.flatMap(h => asArray(h.bonusCoefs)),
    ...pets.flatMap(p => asArray(p.bonusCoefs))
  ];
  const cap = num(C.attributes.realmConfig?.powerBonusCap, 0.5);
  const bonusTotal = sum(rawCoefs.map(b => num(b?.value, 0)));
  const bonusApplied = Math.min(bonusTotal, cap);
  for (const b of rawCoefs) {
    add({
      scope: 'TEAM', group: 'bonus', key: 'bonus', name: b.source || '战力加成',
      value: roundN(num(b.value, 0), 4), category: b.category || null, unitId: b.unitId || null,
      formula: '有效战力加成系数'
    });
  }
  const clipped = Math.max(0, bonusTotal - bonusApplied);
  add({ scope: 'TEAM', group: 'bonus', key: 'bonusCap', name: '加成上限截断', value: roundN(-clipped, 4), formula: `加成上限 +${cap * 100}%` });
  const effectivePower = power * (1 + bonusApplied);
  add({ scope: 'TEAM', group: 'total', key: 'effectivePower', name: '有效战力', value: roundN(effectivePower, 4), formula: '队伍显示战力 × (1 + 加成系数之和)' });

  return {
    power: roundN(power),
    effectivePower: roundN(effectivePower),
    breakdown,
    heroPower: roundN(heroPower),
    petPower: roundN(petPower),
    bonusCoefs: rawCoefs,
    bonusTotal: roundN(bonusTotal, 4),
    bonusApplied: roundN(bonusApplied, 4),
    bonusCap: cap
  };
}

/** 2.3 / 3.2 / 3.3 / 3.4 / 3.5 / 3.6 构筑校验；错误文案含定位路径供 UI 高亮 */
export function validateBuild(build, source, cfg) {
  const C = cfgOf(cfg);
  const b = isObj(build) ? build : {};
  const errors = [];
  const warnings = [];
  const heroes = asArray(b.heroSlots);
  const pets = asArray(b.petSlots);
  const heroPerSide = num(C.constants.group?.heroPerSide, 5);
  const petPerSide = num(C.constants.group?.petPerSide, 5);
  const heroFree = num(C.attributes.pointGain?.freePoints, 50);
  const petFree = num(C.attributes.petAttributes?.freePoints, 30);
  const heroCarry = num(C.catalog.heroSkillCarry, HERO_SKILL_COUNT);
  const heroSkillIds = new Set(C.heroSkills.length ? C.heroSkills.map(s => s.id) : asArray(C.catalog.heroSkillIds));
  const petSkillIds = new Set(C.petSkills.length ? C.petSkills.map(s => s.id) : asArray(C.catalog.petSkillIds));
  const qualityRows = asArray(C.equipment.qualities);
  const validSlots = new Set(asArray(C.equipment.slots).map(s => s.slot));
  const validRealms = new Set(realmList(C).map(r => r.key));
  const reputation = num(b.reputation ?? b.meta?.reputation ?? b.profile?.reputation ?? C.root.reputation, NaN);
  const idPrefix = `${C.constants.group?.unitIdPrefixSideA || 'A'}`;

  if (heroes.length !== heroPerSide) errors.push(`人物数量必须为 ${heroPerSide}，当前 ${heroes.length}`);
  if (pets.length !== petPerSide) errors.push(`灵宠数量必须为 ${petPerSide}，当前 ${pets.length}`);

  // 借出记录汇总（2.3：借出方可借点数 ≥ 3 × 借出次数）
  const lendTimesByLender = new Map();
  const addLend = (fromIdx, times) => {
    if (!Number.isInteger(fromIdx) || fromIdx < 0 || fromIdx >= heroes.length || times <= 0) return;
    lendTimesByLender.set(fromIdx, (lendTimesByLender.get(fromIdx) || 0) + times);
  };
  for (const rec of [...asArray(b.borrowOut), ...asArray(b.lends), ...asArray(b.lendRecords), ...asArray(b.borrow?.out)]) {
    if (!isObj(rec)) continue;
    addLend(num(rec.fromIndex ?? rec.fromHeroIndex ?? rec.heroIndex ?? rec.ownerIndex, -1), num(rec.times ?? rec.count, 0));
  }
  // 灵脉池：借入总量不得透支池内可用修为，单角色借入次数受上限约束
  const inGain = num(C.attributes.borrow?.inGain, 2);
  const maxBorrowTimes = num(C.attributes.borrow?.maxBorrowTimes, 15);
  const maxBorrowPoints = maxBorrowTimes * inGain;
  if (isObj(b.spiritPool)) {
    const depositTimes = asArray(b.spiritPool.deposits).reduce((n, v) => n + Math.max(0, Math.round(num(v, 0))), 0);
    const poolBorrowTimes = asArray(b.spiritPool.borrows).reduce((n, v) => n + Math.max(0, Math.round(num(v, 0))), 0);
    if (poolBorrowTimes * inGain > depositTimes * inGain) {
      errors.push(`灵脉池借入 ${poolBorrowTimes * inGain} 点超过池内可用 ${depositTimes * inGain} 点`);
    }
    asArray(b.spiritPool.borrows).forEach((v, i) => {
      const bt = Math.max(0, Math.round(num(v, 0)));
      if (bt > maxBorrowTimes) errors.push(`灵脉池第 ${i + 1} 位角色借入 ${bt} 次超过上限 ${maxBorrowTimes} 次`);
    });
  }

  heroes.forEach((slot, i) => {
    const tag = `${idPrefix}${i}`;
    if (!isObj(slot)) {
      errors.push(`${tag} 人物配置缺失或格式错误`);
      return;
    }
    const points = effectivePoints(slot.points);
    const ownPoints = pointTotal(points);
    let selfUsed = ownPoints;
    if (Object.values(points).some(v => v < 0 || !Number.isInteger(v))) errors.push(`${tag} 人物加点必须为非负整数`);
    if (ownPoints < heroFree) warnings.push(`${tag} 人物已分配 ${ownPoints} 点，未达 ${heroFree} 点`);

    const skills = asArray(slot.skills);
    if (skills.length !== heroCarry) errors.push(`${tag} 人物技能数量必须为 ${heroCarry}，当前 ${skills.length}`);
    const seenSkills = new Set();
    for (const sid of skills) {
      if (typeof sid !== 'string' || !sid.startsWith('hero_') || !heroSkillIds.has(sid)) {
        errors.push(`${tag} 人物技能「${sid}」非法：须为 hero_* 且存在于人物技能池`);
      }
      if (seenSkills.has(sid)) errors.push(`${tag} 人物技能「${sid}」重复携带`);
      seenSkills.add(sid);
    }

    const borrowed = slot.borrowed;
    if (isObj(borrowed)) {
      if (borrowed.fromRealm && !validRealms.has(borrowed.fromRealm)) {
        errors.push(`${tag} 借点来源境界「${borrowed.fromRealm}」非法`);
      }
      const times = num(borrowed.times ?? borrowed.count, 0);
      const inPoints = borrowed.points != null ? num(borrowed.points, 0) : times * inGain;
      const included = borrowed.includedInPoints === true || borrowed.points == null && borrowed.times == null && borrowed.count == null;
      if (times > maxBorrowTimes) {
        errors.push(`${tag} 借入 ${times} 次超过上限 ${maxBorrowTimes} 次`);
      }
      if (inPoints > maxBorrowPoints) {
        errors.push(`${tag} 借入 ${inPoints} 点超过上限 ${maxBorrowPoints} 点`);
      }
      if (included) {
        // 借入点已并入五维加点：可分配额度 = 自有点 + 借入点，无独立上限
        const maxAlloc = heroFree + inPoints;
        if (ownPoints > maxAlloc) {
          errors.push(`${tag} 已分配点数 ${ownPoints} 超过额度 ${maxAlloc}（自有点 ${heroFree} + 借入 ${inPoints}）`);
        }
        selfUsed = Math.min(heroFree, ownPoints);
      } else {
        if (ownPoints > heroFree) {
          errors.push(`${tag} 人物已分配点数 ${ownPoints} 超过自有点上限 ${heroFree}`);
        }
        selfUsed = ownPoints;
      }
      if (Number.isInteger(borrowed.fromIndex ?? borrowed.fromHeroIndex ?? borrowed.ownerIndex)) {
        addLend(num(borrowed.fromIndex ?? borrowed.fromHeroIndex ?? borrowed.ownerIndex, -1), times);
      }
    } else if (ownPoints > heroFree) {
      errors.push(`${tag} 人物已分配点数 ${ownPoints} 超过自有点上限 ${heroFree}`);
    }
    const lendCount = getLendCount(slot);
    const maxInjectTimes = num(C.attributes.borrow?.maxInjectTimes, 10);
    if (lendCount > maxInjectTimes) {
      errors.push(`${tag} 灵脉池注入 ${lendCount} 次超过上限 ${maxInjectTimes} 次`);
    }
    if (lendCount > 0) {
      const available = heroFree - selfUsed;
      const need = lendCount * num(C.attributes.borrow?.outCost, 3);
      if (available < need) {
        errors.push(`${tag} 可注入点数 ${available} 不足 ${need}（3 × ${lendCount} 次注入）`);
      }
    }
    if (slot.realm && !validRealms.has(slot.realm)) errors.push(`${tag} 原境界「${slot.realm}」非法`);

    // 装备部位唯一、品质解锁与副词条数量
    const equipment = isObj(slot.equipment) ? Object.entries(slot.equipment).map(([k, v]) => isObj(v) ? { slot: v.slot || k, ...v } : null)
      : asArray(slot.equipment);
    const seenSlots = new Set();
    for (const equip of equipment) {
      if (!isObj(equip)) continue;
      const slotKey = equip.slot || equip.part || equip.position;
      const sd = slotDefOf(C, slotKey);
      if (!sd || !validSlots.has(slotKey)) {
        errors.push(`${tag} 装备部位「${slotKey}」非法`);
      } else if (seenSlots.has(slotKey)) {
        errors.push(`${tag} 装备部位「${sd.name}」重复，部位必须唯一`);
      }
      seenSlots.add(slotKey);
      const qd = qualityDefOf(C, equip.quality);
      if (!qd) {
        errors.push(`${tag} 装备品质「${equip.quality}」非法`);
      } else {
        const need = num(qd.unlockReputation, 0);
        if (Number.isFinite(reputation)) {
          if (reputation < need) errors.push(`${tag} 装备品质「${qd.name}」未解锁（需声望 ${need}，当前 ${reputation}）`);
        } else if (need > 0) {
          warnings.push(`${tag} 未提供声望，无法核验品质「${qd.name}」解锁（需声望 ${need}）`);
        }
        const affixCount = normalizeAffixes(equip.affixes).length;
        if (affixCount > num(qd.affixCount, 0)) {
          errors.push(`${tag} 品质「${qd.name}」副词条上限 ${qd.affixCount} 条，当前 ${affixCount} 条`);
        }
      }
    }
    if (slot.artifactId != null && !C.artifacts.some(a => a.id === slot.artifactId)) {
      errors.push(`${tag} 法宝「${slot.artifactId}」非法`);
    }
  });

  for (const [fromIdx, times] of [...lendTimesByLender.entries()].sort((a, b) => a[0] - b[0])) {
    const lender = heroes[fromIdx];
    if (!isObj(lender)) continue;
    const ownPoints = pointTotal(effectivePoints(lender.points));
    const available = heroFree - ownPoints;
    const need = times * num(C.attributes.borrow?.outCost, 3);
    if (available < need) {
      errors.push(`${idPrefix}${fromIdx} 借出方可借点数 ${available} 不足 3 × ${times} 次借出`);
    }
  }

  pets.forEach((slot, i) => {
    const tag = `${idPrefix}${num(C.constants.group?.heroPerSide, 5) + i}`;
    if (!isObj(slot)) {
      errors.push(`${tag} 灵宠配置缺失或格式错误`);
      return;
    }
    const points = effectivePoints(slot.points);
    const total = pointTotal(points);
    if (total > petFree) errors.push(`${tag} 灵宠加点 ${total} 超过上限 ${petFree}`);
    if (Object.values(points).some(v => v < 0 || !Number.isInteger(v))) errors.push(`${tag} 灵宠加点必须为非负整数`);
    if (total < petFree) warnings.push(`${tag} 灵宠已分配 ${total} 点，未达 ${petFree} 点`);

    const petDef = C.pets.find(p => p.id === slot.petId);
    if (!petDef) errors.push(`${tag} 灵宠品种「${slot.petId}」非法`);
    const petCarry = num(petDef?.carrySkillCount, 5);
    const skills = asArray(slot.skills);
    if (skills.length !== petCarry) errors.push(`${tag} 灵宠技能数量必须为 ${petCarry}，当前 ${skills.length}`);
    const seen = new Set();
    for (const sid of skills) {
      if (typeof sid !== 'string' || !sid.startsWith('pet_') || !petSkillIds.has(sid)) {
        errors.push(`${tag} 灵宠技能「${sid}」非法：须为 pet_* 且存在于灵宠技能池`);
      }
      if (seen.has(sid)) errors.push(`${tag} 灵宠技能「${sid}」重复携带`);
      seen.add(sid);
    }

    // 羁绊 1 + 1：每宠最多 1 个羁绊 + 1 套协战；第 6 套「亡语联动」禁用
    const bonds = asArray(slot.bondIds ?? (slot.bondId != null ? [slot.bondId] : []));
    const coops = asArray(slot.coopIds ?? (slot.coopId != null ? [slot.coopId] : []));
    if (bonds.length > 1) errors.push(`${tag} 羁绊 1+1 违规：单只灵宠最多生效 1 个羁绊，当前 ${bonds.length} 个`);
    if (coops.length > 1) errors.push(`${tag} 羁绊 1+1 违规：单只灵宠最多生效 1 套协战，当前 ${coops.length} 套`);
    for (const bid of bonds) {
      const def = C.bonds.find(x => x.id === bid);
      if (!def) errors.push(`${tag} 羁绊「${bid}」非法`);
      else if (!isBondActive(slot, def, C)) warnings.push(`${tag} 羁绊「${def.name}」与灵宠品种或副修门派不匹配，置灰不生效`);
    }
    for (const cid of coops) {
      const def = C.cooperations.find(x => x.id === cid);
      if (isForbiddenCoop(def) || FORBIDDEN_COOP_IDS.includes(cid) || FORBIDDEN_COOP_NAMES.some(n => String(cid).includes(n))) {
        errors.push(`${tag} 协战「${def?.name || cid}（亡语联动）」已全面禁用，不得列入协战体系选择`);
      } else if (!def) errors.push(`${tag} 协战「${cid}」非法`);
    }
  });

  // 药瓶归属与配额（3.5 每队 4 瓶：回元丹×1、清浊散×2、怒焰丹×1）
  const potionIds = asArray(b.potions);
  const potionValid = new Set(C.potions.length ? C.potions.map(p => p.id) : asArray(C.catalog.potionIds));
  const counts = new Map();
  for (const pid of potionIds) {
    if (!potionValid.has(pid)) errors.push(`药瓶「${pid}」非法`);
    else counts.set(pid, (counts.get(pid) || 0) + 1);
  }
  for (const def of C.potions) {
    const expect = num(def.count, num(def.limits?.perTeam, 0));
    const actual = counts.get(def.id) || 0;
    if (actual > expect) errors.push(`药瓶「${def.name}」超出每队上限 ${expect}，当前 ${actual}`);
    else if (actual < expect) warnings.push(`药瓶「${def.name}」建议携带 ${expect} 瓶，当前 ${actual} 瓶`);
  }

  // PVP：服务端模板资产与有效战力校验
  if (String(source).toUpperCase() === 'PVP') {
    if (b.localSave === true || b.source === 'LOCAL') {
      errors.push('PVP 资产由服务端模板下发，本地存档不得参与 PVP 结算');
    }
    let effectivePower = NaN;
    let bonusTotal = 0;
    const cap = num(C.attributes.realmConfig?.powerBonusCap, 0.5);
    try {
      const snap = buildSnapshot(b, C.root);
      effectivePower = snap.effectivePower;
      bonusTotal = snap.bonusTotal;
    } catch (err) {
      errors.push(`PVP 有效战力计算失败：${err.message}`);
    }
    if (!Number.isFinite(effectivePower) || effectivePower <= 0) {
      errors.push('PVP 有效战力无效，须为正数');
    } else {
      const declared = num(b.effectivePower ?? b.expectedEffectivePower ?? b.template?.effectivePower ?? b.serverTemplate?.effectivePower, NaN);
      const tol = num(C.matchmaking?.pvpQueue?.initialTolerance, 0);
      if (Number.isFinite(declared)) {
        if (Math.abs(declared - effectivePower) / declared > tol) {
          errors.push(`PVP 有效战力与服务端模板不一致（模板 ${roundN(declared)}，计算 ${roundN(effectivePower)}）`);
        }
      } else {
        warnings.push('PVP 未提供服务端模板有效战力，仅校验本地计算结果');
      }
      if (bonusTotal > cap) warnings.push(`有效战力加成系数之和超过上限 +${cap * 100}%，已按上限截断`);
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

/** 由两套合法构筑生成 20 个 UnitState（A0..A9 我方、B0..B9 对方），按 unitId 升序 */
/** 战斗内羁绊生效判定：返回生效的 bondId 或 null（品种不符 / 专属副修不符 / 多通用非法均不生效） */
function resolveBattleBondId(pet, heroSlot, bonds) {
  if (!pet) return null;
  const wanted = asArray(pet.bondIds ?? (pet.bondId ? [pet.bondId] : []));
  if (!wanted.length) return null;
  const sub = heroSlot?.subSectId ?? null;
  const satisfied = [];
  for (const id of wanted) {
    const def = asArray(bonds).find(b => b && b.id === id);
    if (!def) continue;
    const cond = def.activationCondition || {};
    if (cond.petId && cond.petId !== pet.petId) continue;
    if (def.isExclusive) {
      const allowed = asArray(cond.subSectIds);
      if (allowed.length && !(sub && allowed.includes(sub))) continue;
    }
    satisfied.push(def);
  }
  if (!satisfied.length) return null;
  const exclusive = satisfied.find(d => d.isExclusive);
  if (exclusive) return exclusive.id; // 专属优先，通用不生效
  if (satisfied.length > 1) return null; // 1+1 上限：多通用羁绊非法，不生效
  return satisfied[0].id;
}

export function buildBattleUnits(buildA, buildB, cfg) {
  const C = cfgOf(cfg);
  const out = [];
  for (const [side, build] of [[C.constants.group?.unitIdPrefixSideA || 'A', buildA], [C.constants.group?.unitIdPrefixSideB || 'B', buildB]]) {
    const b = isObj(build) ? build : {};
    const snap = buildSnapshot(b, C.root);
    const potionIds = [...asArray(b.potions)];
    const heroPerSide = num(C.constants.group?.heroPerSide, 5);
    const rpCfg = C.constants.rp || {};
    const spiritCfg = rpCfg.spirit || {};

    snap.heroes.forEach((h, i) => {
      const unit = createUnitState({
        id: unitId(side, i), side, kind: 'HERO', groupIndex: i,
        name: h.name, sectId: h.sectId, element: h.element,
        hp: h.maxHp, mp: h.maxMp, spirit: h.spirit, speed: h.speed,
        atkPhys: h.atkPhys, atkMag: h.atkMag, defPhys: h.defPhys, defMag: h.defMag,
        healCoeff: h.healCoeff, critRate: h.critRate, dodgeRate: h.dodgeRate,
        damageReduction: h.damageReduction,
        skillIds: [...h.skillIds], artifactId: h.artifactId, potionIds: [...potionIds]
      });
      unit.maxSpirit = h.maxSpirit;
      unit.rp = num(rpCfg.initial, 0);
      unit.maxRp = num(rpCfg.hardCap, 200);
      unit.subSectId = h.subSectId;
      unit.daoyunId = h.daoyunId;
      unit.critDamageBonus = num(h.critDamageBonus, 0);
      unit.healEffect = num(h.healEffect, 0);
      unit.statusHit = num(h.statusHit, 0);
      unit.statusResistBase = num(h.statusResist, 0);
      unit.realm = h.realm;
      unit.ultDamage = num(h.ultDamage, 0);
      unit.retainedRealm = Boolean(h.retainedRealm);
      unit.setIds = h.activeSets.map(s => s.setId);
      unit.setCounts = h.setCounts;
      unit.setStats = h.setStats;
      unit.equipmentScore = h.equipmentScore;
      unit.estimatedHealPerRound = h.estimatedHealPerRound;
      out.push(unit);
    });

    const coopIdLookup = id => (C.cooperations || []).find(c => c.id === id) || null;
    snap.pets.forEach((p, i) => {
      const groupIndex = heroPerSide + i;
      const unit = createUnitState({
        id: unitId(side, groupIndex), side, kind: 'PET', groupIndex,
        name: p.name, element: p.element,
        hp: p.maxHp, mp: p.maxMp, spirit: p.spirit, speed: p.speed,
        atkPhys: p.atkPhys, atkMag: p.atkMag, defPhys: p.defPhys, defMag: p.defMag,
        healCoeff: p.healCoeff, critRate: p.critRate, dodgeRate: p.dodgeRate,
        damageReduction: p.damageReduction,
        skillIds: [...p.skillIds], artifactId: null, potionIds: [...potionIds]
      });
      unit.maxSpirit = num(spiritCfg.cap, 5);
      unit.rp = num(rpCfg.initial, 0);
      unit.maxRp = num(rpCfg.hardCap, 200);
      // 羁绊生效判定（3.4/B.2）：品种匹配 + 专属羁绊需主人副修门派匹配；专属优先，不满足则不生效
      unit.bondId = resolveBattleBondId(p, asArray(b.heroSlots)[i] || null, C.bonds);
      unit.coopId = p.coopId;
      unit.petId = p.petId;
      // 协战「怒气共生」等对灵宠 RP 上限的约束由配置 limits 提供（默认 100）
      const coopDef = coopIdLookup(p.coopId);
      if (coopDef && coopDef.limits && coopDef.limits.petRpMax != null) {
        unit.maxRp = num(coopDef.limits.petRpMax, unit.maxRp);
      }
      unit.ownerId = unitId(side, i);
      unit.uniquePassiveId = p.uniquePassive?.name || null;
      unit.setIds = [];
      unit.setCounts = {};
      unit.setStats = {};
      unit.critDamageBonus = 0;
      unit.healEffect = 0;
      unit.statusHit = num(C.constants.combat?.statusHitBase, 0);
      unit.statusResistBase = num(C.constants.combat?.statusResistBase, 0);
      out.push(unit);
    });
  }
  return stableGroupOrder(out);
}
