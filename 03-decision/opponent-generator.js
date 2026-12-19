// M15 03-decision/opponent-generator.js — 单人对手生成（2.2 / 3.6 / 1.2 / R15）
// 唯一权威：docs/00-需求原文.md 2.2「单人」/ 3.6 / 1.2；00-contracts/ids.js；
//          00-contracts/core-api.md；00-contracts/runtime-api.md；00-contracts/precedence.md（R15）；
//          01-config/index.js（CONFIG）与 01-config/matchmaking.json。
// 铁律：纯 ESM；只写本所有权路径；禁止 Math.random / Date.now / IO；全部数值来自 cfg。
// 战力计算直接复用 M07 derive.js，保证生成端与校验端公式零漂移。

import { ELEMENT_CN } from '../00-contracts/ids.js';
import {
  deriveHeroAttributes,
  derivePetAttributes,
  computePower,
  computeArtifactScore
} from '../02-core/derive.js';

/** 3.3 每角色携带 4 技能、3.4 每宠携带 5 技能（与 M07 一致的结构常量） */
const HERO_SKILL_COUNT = 4;
const PET_SKILL_COUNT = 5;
const CN_TO_POINT = Object.freeze({ 力: 'li', 灵: 'ling', 体: 'ti', 敏: 'min', 耐: 'nai' });
const POINT_KEYS = Object.freeze(['li', 'ling', 'ti', 'min', 'nai']);

function isObj(v) { return Boolean(v) && typeof v === 'object' && !Array.isArray(v); }
function num(v, fallback = 0) { const n = Number(v); return Number.isFinite(n) ? n : fallback; }
function asArray(v) { return Array.isArray(v) ? v : (isObj(v) && Array.isArray(v.items) ? v.items : []); }
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function roundN(v, p = 4) { const f = 10 ** p; return Math.round(num(v) * f) / f; }
function sum(list) { return list.reduce((s, v) => s + v, 0); }
function normalize(weights) {
  const total = sum(weights);
  return total > 0 ? weights.map(w => w / total) : weights.map(() => 1 / Math.max(1, weights.length));
}

/** 兼容 CONFIG 直接传入或包在 {CONFIG} 中，以及驼峰命名的等价键 */
function cfgOf(cfg) {
  const root = isObj(cfg?.CONFIG) ? cfg.CONFIG : (isObj(cfg) ? cfg : {});
  return {
    root,
    five: root.constants?.fiveElements || root.elements || {},
    attributes: root.attributes || {},
    equipment: root.equipment || {},
    sets: asArray(root.sets),
    artifacts: asArray(root.artifacts),
    bonds: asArray(root.bonds),
    cooperations: asArray(root.cooperations || root.coops),
    pets: asArray(root.pets),
    sects: asArray(root.sects),
    potions: asArray(root.potions),
    heroSkills: asArray(root['hero-skills'] || root.heroSkills),
    petSkills: asArray(root['pet-skills'] || root.petSkills),
    matchmaking: root.matchmaking || {}
  };
}

/** 统一消费传入 rng（M06 RngManager 的 RNG_MATCH 流或任意 nextUnit 源） */
function createDice(rng) {
  if (!rng) throw new Error('generateOpponent: rng 必填');
  let unit;
  if (typeof rng.stream === 'function') {
    const s = rng.stream('RNG_MATCH');
    if (s && typeof s.nextUnit === 'function') unit = () => s.nextUnit();
  }
  if (!unit && typeof rng.nextUnit === 'function') unit = () => rng.nextUnit();
  if (!unit && typeof rng.nextFloat === 'function') unit = () => rng.nextFloat(0, 1);
  if (!unit && typeof rng.random === 'function') unit = () => rng.random();
  if (!unit) throw new Error('generateOpponent: rng 需提供 RNG_MATCH 流或 nextUnit()');
  const next = () => clamp(unit(), 0, 1 - Number.EPSILON);

  function pickWeighted(weights) {
    const p = normalize(weights);
    const r = next();
    let acc = 0;
    for (let i = 0; i < p.length; i += 1) {
      acc += p[i];
      if (r < acc) return i;
    }
    return p.length - 1;
  }
  function sampleMulti(weights, n) {
    const out = [];
    for (let i = 0; i < n; i += 1) out.push(pickWeighted(weights));
    return out;
  }
  function sampleDistinct(weights, k) {
    const remain = weights.map((w, i) => ({ w: Math.max(0, num(w, 0)), i }));
    const out = [];
    for (let j = 0; j < k && remain.length > 0; j += 1) {
      const pick = pickWeighted(remain.map(x => x.w));
      out.push(remain[pick].i);
      remain.splice(pick, 1);
    }
    return out;
  }
  return {
    next,
    range: (a, b) => a + next() * (b - a),
    int: n => Math.max(0, Math.min(n - 1, Math.floor(next() * n))),
    pickWeighted,
    sampleMulti,
    sampleDistinct
  };
}

/** 4.3 / 4.5 / R15 五行克制系数：与 calc-damage.computeElementMultiplier 同口径 */
function elementCoef(attacker, defender, five, invert) {
  const chain = asArray(five.chain);
  const neutral = num(five.neutral, 1);
  if (!attacker || !defender || attacker === 'none' || defender === 'none' || chain.length < 2) return neutral;
  const cycle = chain[chain.length - 1] === chain[0] ? chain.slice(0, -1) : chain;
  const ia = cycle.indexOf(attacker);
  const id = cycle.indexOf(defender);
  if (ia < 0 || id < 0) return neutral;
  const counter = num(invert ? five.invertAdvantage : five.advantage, 1);
  const countered = num(invert ? five.invertDisadvantage : five.disadvantage, 1);
  if (cycle[(ia + 1) % cycle.length] === defender) return counter;
  if (cycle[(id + 1) % cycle.length] === attacker) return countered;
  return neutral;
}

/** 敌方对己方五行克制系数均值：全体 10×10 均值 + 同编组序号 10 对均值 */
function fiveElementMeans(heroElements, petElements, playerElements, five, invert) {
  const enemy = [...heroElements, ...petElements];
  const player = playerElements;
  if (!enemy.length || !player.length) return { allPairs: 1, slotWise: 1, objective: 1 };
  let allSum = 0;
  for (let i = 0; i < enemy.length; i += 1) {
    for (let j = 0; j < player.length; j += 1) {
      allSum += elementCoef(enemy[i], player[j], five, invert);
    }
  }
  const allPairs = allSum / (enemy.length * player.length);
  let slotSum = 0;
  const pairs = Math.min(enemy.length, player.length);
  for (let i = 0; i < pairs; i += 1) slotSum += elementCoef(enemy[i], player[i], five, invert);
  const slotWise = pairs > 0 ? slotSum / pairs : 1;
  return { allPairs, slotWise, objective: Math.min(allPairs, slotWise) };
}

function playerElementsOf(playerBuild, C) {
  const sectEl = new Map(C.sects.map(s => [s.id, s.element || 'none']));
  const petEl = new Map(C.pets.map(p => [p.id, p.element || 'none']));
  const heroes = asArray(playerBuild?.heroSlots).map(s => sectEl.get(s?.sectId) || 'none');
  const pets = asArray(playerBuild?.petSlots).map(s => petEl.get(s?.petId) || 'none');
  return { heroes, pets, all: [...heroes, ...pets] };
}

/** 玩家队伍有效战力 P（与 M07 完全同一计算路径） */
function playerPowerOf(playerBuild, profile, cfg, C) {
  if (isObj(playerBuild) && asArray(playerBuild.heroSlots).length === num(C.root.constants?.group?.heroPerSide, 5)) {
    const heroes = asArray(playerBuild.heroSlots).map(s => deriveHeroAttributes(s, C.root));
    const pets = asArray(playerBuild.petSlots).map(s => derivePetAttributes(s, C.root));
    const bonusCoefs = [
      ...heroes.flatMap(h => asArray(h.bonusCoefs)),
      ...pets.flatMap(p => asArray(p.bonusCoefs))
    ];
    const snap = { heroes, pets, potions: asArray(playerBuild.potions), bonusCoefs };
    return computePower(snap, C.root);
  }
  const fallback = num(profile?.power ?? profile?.P ?? playerBuild?.effectivePower ?? playerBuild?.power, 0);
  return { power: fallback, effectivePower: fallback };
}

/** 2.2 Profile(L,E,W) 与胜负/连胜对 W 的动态调整，D 公式严格按配置系数 */
function parseDynamicProfile(profile, sdd) {
  const p = isObj(profile) ? profile : {};
  const lCfg = sdd.profile?.L || {};
  const Lmin = num(lCfg.min, 1);
  const Lmax = num(lCfg.max, 10);
  const Lbar = (Lmin + Lmax) / 2;
  const L = clamp(num(p.L ?? p.level ?? p.levelTier, Lbar), Lmin, Lmax);
  const E = clamp(num(p.E ?? p.equipmentPercentile ?? p.equipScorePercentile, 0.5), 0, 1);
  const Wdef = num(sdd.profile?.W?.default, 0.5);
  const window = num(sdd.profile?.W?.window, 20); // 「近 20 场胜率」

  const results = asArray(p.recentResults);
  let W = num(p.W ?? p.winRate, NaN);
  if (results.length > 0) {
    const tail = results.slice(-window);
    const score = sum(tail.map(r => (String(r).toLowerCase() === 'win' || r === '胜' ? 1
      : (String(r).toLowerCase() === 'lose' || r === '负' ? 0 : 0.5))));
    W = score / tail.length;
  } else if (p.wins != null || p.losses != null) {
    const wins = num(p.wins, 0);
    const losses = num(p.losses, 0);
    if (wins + losses > 0) W = wins / (wins + losses);
  }
  if (!Number.isFinite(W)) W = Wdef;
  W = clamp(W, 0, 1);

  // 连胜/连败与最近一场胜负折算为近 window 场的增量胜率，仍进入 D 的 W 项
  let streak = 0;
  if (p.winStreak != null || p.loseStreak != null) {
    streak = num(p.winStreak, 0) - num(p.loseStreak, 0);
  } else if (p.streak != null) {
    streak = num(p.streak, 0);
  } else if (p.lastResult != null) {
    const r = String(p.lastResult).toLowerCase();
    streak = r === 'win' || r === '胜' ? 1 : (r === 'lose' || r === '负' ? -1 : 0);
  }
  const streakDelta = streak / window;
  const Weff = clamp(W + streakDelta, 0, 1);

  const f = sdd.difficultyFormula || {};
  const D = clamp(
    1 + num(f.L_coef, 0.10) * (L - Lbar) / Lbar
      + num(f.E_coef, 0.08) * (E - num(f.E_baseline, 0.5))
      + num(f.W_coef, 0.12) * (Weff - num(f.W_baseline, 0.5)),
    num(f.clampMin, 0.85), num(f.clampMax, 1.15)
  );
  return {
    L, Lbar, E, W, Weff, streak, streakDelta, D,
    formula: 'D = clamp(1 + 0.10·(L−L̄)/L̄ + 0.08·(E−0.5) + 0.12·(W_eff−0.5), 0.85, 1.15)；W_eff = clamp(W + (连胜−连败)/20, 0, 1)'
  };
}

/** 门派权重：5 门派各 baseEach；W>0.6 时克制玩家主修者 ×1.3 后归一 */
function sectWeights(C, sdd, playerSectId, W, invert) {
  const sw = sdd.samplingWeights?.sect || {};
  const sects = C.sects.filter(s => s.id !== 'common');
  const weights = sects.map(() => num(sw.baseEach, 0.20));
  if (W > num(sw.counterMainSectBoostWhenWHigherThan, 0.6)) {
    const mainEl = C.sects.find(s => s.id === playerSectId)?.element || 'none';
    let best = -1;
    let bestCoef = -Infinity;
    sects.forEach((s, i) => {
      const c = elementCoef(s.element || 'none', mainEl, C.five, invert);
      if (c > bestCoef) { bestCoef = c; best = i; }
    });
    if (best >= 0 && bestCoef > num(C.five.neutral, 1)) {
      weights[best] *= num(sw.counterMainSectMultiplier, 1.3);
      return { ids: sects.map(s => s.id), weights: normalize(weights), boostedIndex: best, boostedSectId: sects[best].id };
    }
  }
  return { ids: sects.map(s => s.id), weights: normalize(weights), boostedIndex: -1, boostedSectId: null };
}

/** 灵宠权重：9 品种按玩家携带反频加权 */
function petWeights(C, playerPetIds) {
  const pets = C.pets;
  const n = Math.max(1, asArray(playerPetIds).length);
  const counts = new Map();
  for (const id of asArray(playerPetIds)) counts.set(id, (counts.get(id) || 0) + 1);
  return {
    ids: pets.map(p => p.id),
    weights: normalize(pets.map(p => 1 / (1 + (counts.get(p.id) || 0) / n)))
  };
}

/** 装备品质权重：凡/良/珍/极/仙按配置，随 L 上移，仙品仅秘境档（单人不取） */
function equipmentWeights(C, sdd, L, Lbar) {
  const ew = sdd.samplingWeights?.equipment || {};
  const qualities = C.equipment.qualities || [];
  const center = (qualities.length - 1) / 2;
  const shift = clamp((L - Lbar) / Lbar, -1, 1);
  const weights = qualities.map((q, i) => {
    const base = num(ew[q.name] ?? ew[q.quality], 0);
    if (q.quality === 'xian' && ew.xianOnlyInSandboxTier !== false) return 0;
    return Math.max(0, base * (1 + shift * (i - center) / Math.max(1, center)));
  });
  return {
    qualities: qualities.map(q => q.quality),
    weights: normalize(weights),
    xianExcluded: true
  };
}

/** 法宝权重：按 M07 评分分档，高 D 偏高分（Multi(n,p_vec)） */
function artifactWeights(C, D, dMax) {
  const ids = C.artifacts.map(a => a.id);
  const scores = ids.map(id => Math.max(1, computeArtifactScore(id, C.root)));
  const tilt = clamp((D - 1) / Math.max(1e-6, dMax - 1), -1, 1);
  const exponent = 1 + tilt; // D=1 → 正比于评分；高 D → 偏置高分；低 D → 趋近均匀
  return { ids, scores, weights: normalize(scores.map(s => Math.pow(s, exponent))), exponent };
}

function heroSkillPool(C, sectId) {
  return C.heroSkills.filter(s => s.sectId === sectId || s.sectId === 'common').map(s => s.id);
}
function petSkillPool(C, element) {
  return C.petSkills.filter(s => s.elementOrCommon === 'common' || s.elementOrCommon === element).map(s => s.id);
}

/** 技能镜像玩家谱系 + 20% 扰动（不重复、均取自合法池） */
function pickSkills(dice, candidateIds, playerSkillIds, perturbation, count) {
  const freq = new Map();
  for (const sid of asArray(playerSkillIds)) freq.set(sid, (freq.get(sid) || 0) + 1);
  const total = Math.max(1, asArray(playerSkillIds).length);
  const weights = candidateIds.map(id => (1 - perturbation) * (freq.get(id) || 0) / total
    + perturbation / Math.max(1, candidateIds.length));
  return dice.sampleDistinct(weights, Math.min(count, candidateIds.length))
    .map(idx => candidateIds[idx]);
}

function heroBasePoints(C, sectId) {
  const alloc = C.sects.find(s => s.id === sectId)?.statBias?.recommendedAllocation || {};
  const pts = { li: 0, ling: 0, ti: 0, min: 0, nai: 0 };
  for (const [cn, key] of Object.entries(CN_TO_POINT)) pts[key] = num(alloc[cn], 0);
  const free = num(C.attributes.pointGain?.freePoints, 50);
  if (sum(Object.values(pts)) !== free) {
    // 配置缺省时按均分补齐，保证合法 50 点
    const diff = free - sum(Object.values(pts));
    pts.ti += diff;
  }
  return pts;
}

/** 3.6 战力/点收益排序下的点数调档：高战力向低战力或反向转移，保持总点数与非负整数 */
const HERO_POWER_ASC = Object.freeze(['min', 'nai', 'li', 'ling', 'ti']);
function heroPointsWithShift(base, shift) {
  const pts = { ...base };
  const free = sum(Object.values(base));
  const cap = Math.floor(free * 0.8);
  const n = Math.round(clamp(shift, -1, 1) * cap);
  if (n > 0) {
    let left = n;
    for (let i = 0; i < HERO_POWER_ASC.length - 1 && left > 0; i += 1) {
      const low = HERO_POWER_ASC[i];
      const take = Math.min(left, Math.max(0, pts[low] - 1));
      pts[low] -= take;
      pts.ti += take;
      left -= take;
    }
  } else if (n < 0) {
    let left = -n;
    for (let i = HERO_POWER_ASC.length - 1; i > 0 && left > 0; i -= 1) {
      const high = HERO_POWER_ASC[i];
      const take = Math.min(left, Math.max(0, pts[high] - 1));
      pts[high] -= take;
      pts.min += take;
      left -= take;
    }
  }
  return pts;
}

/** 灵宠 30 点调档：攻(力/灵)与体(气血)互转，与人物调档同向单调 */
function petPointsWithShift(base, petDef, shift) {
  const pts = { ...base };
  const free = sum(Object.values(base));
  const atkKey = (petDef?.role || '').includes('法') || num(petDef?.baseStats?.atkMag, 0) > num(petDef?.baseStats?.atkPhys, 0)
    ? 'ling' : 'li';
  const n = Math.round(clamp(shift, -1, 1) * free);
  if (n > 0) {
    const take = Math.min(n, Math.max(0, pts.ti - 1));
    pts.ti -= take;
    pts[atkKey] += take;
  } else if (n < 0) {
    const take = Math.min(-n, Math.max(0, pts[atkKey] - 1));
    pts[atkKey] -= take;
    pts.ti += take;
  }
  return pts;
}

function petBasePoints(petDef) {
  const rec = petDef?.recommendedPoints || {};
  const alias = { str: 'li', int: 'ling', con: 'ti', agi: 'min', end: 'nai' };
  const pts = { li: 0, ling: 0, ti: 0, min: 0, nai: 0 };
  for (const [k, v] of Object.entries(rec)) {
    const key = alias[k] || CN_TO_POINT[k] || k;
    if (POINT_KEYS.includes(key)) pts[key] = num(v, 0);
  }
  const free = num(petDef?.freePoints ?? 30, 30);
  const diff = free - sum(Object.values(pts));
  if (diff !== 0) pts.ti = Math.max(0, pts.ti + diff);
  return pts;
}

/** 属性加点、技能、装备、法宝均按 5 类权重抽样，生成可复现的蓝图 */
function sampleBlueprint(dice, C, sdd, playerBuild, W, D, L, Lbar, invert) {
  const playerSectId = asArray(playerBuild?.heroSlots)[0]?.sectId || null;
  const sw = sectWeights(C, sdd, playerSectId, W, invert);
  const pw = petWeights(C, asArray(playerBuild?.petSlots).map(s => s.petId));
  const ew = equipmentWeights(C, sdd, L, Lbar);
  const aw = artifactWeights(C, D, num(sdd.difficultyFormula?.clampMax, 1.15));
  const perturbation = num(sdd.samplingWeights?.skills?.perturbation, 0.20);
  const heroCarry = num(sdd.samplingWeights?.skills?.skillsPerHero, 4);
  const playerHeroSkills = asArray(playerBuild?.heroSlots).flatMap(s => asArray(s?.skills));
  const playerPetSkills = asArray(playerBuild?.petSlots).flatMap(s => asArray(s?.skills));
  const slots = asArray(C.equipment.slots);
  const affixBase = C.equipment.AFFIX_BASE || {};
  const affixPool = asArray(C.equipment.affixStats).map(a => a.stat);
  const rollMin = num(C.equipment.affixRoll?.min, 0.85);
  const rollMax = num(C.equipment.affixRoll?.max, 1.15);
  const commonSets = C.sets.filter(s => s.category === 'common').map(s => s.id);
  const setPieceCounts = [0, ...new Set(C.sets
    .filter(s => commonSets.includes(s.id))
    .flatMap(s => asArray(s.triggerPieces)))].sort((x, y) => x - y);

  const heroSectIdx = dice.sampleMulti(sw.weights, num(C.root.constants?.group?.heroPerSide, 5));
  const petIdx = dice.sampleMulti(pw.weights, num(C.root.constants?.group?.petPerSide, 5));
  const artifactIdx = dice.sampleMulti(aw.weights, num(C.root.constants?.group?.heroPerSide, 5));
  const qualityIdx = dice.sampleMulti(ew.weights, heroSectIdx.length * slots.length);
  const setIdx = dice.sampleMulti(commonSets.map(() => 1 / Math.max(1, commonSets.length)), heroSectIdx.length);
  const setPieces = heroSectIdx.map(() => setPieceCounts[dice.int(setPieceCounts.length)]);

  const heroes = heroSectIdx.map((si, hi) => {
    const sectId = sw.ids[si];
    return {
      sectId,
      points: heroBasePoints(C, sectId),
      skills: pickSkills(dice, heroSkillPool(C, sectId), playerHeroSkills, perturbation, heroCarry),
      artifactId: aw.ids[artifactIdx[hi]],
      setId: commonSets.length ? commonSets[setIdx[hi]] : null,
      setPieceCount: setPieces[hi],
      pieces: slots.map((slot, sl) => {
        const affixes = [];
        for (let k = 0; k < 4; k += 1) {
          const pool = asArray(slot.affixPool).length ? asArray(slot.affixPool) : affixPool;
          // 副词条按 3.5 AFFIX_BASE 权重抽样（配置驱动，与 equipment.json 一致）
          const stat = pool[dice.pickWeighted(pool.map(st => num(affixBase[st], 0)))];
          affixes.push({ stat, rand: dice.range(rollMin, rollMax) });
        }
        return {
          slot: slot.slot,
          mainStat: slot.slot === 'weapon' ? 'atkPhys' : null,
          baseQualityIdx: qualityIdx[hi * slots.length + sl],
          phase: dice.next(),
          affixes
        };
      })
    };
  });

  const bondsByPet = new Map();
  for (const b of C.bonds) {
    const pid = b.activationCondition?.petId;
    if (pid && !bondsByPet.has(pid)) bondsByPet.set(pid, b.id);
  }
  const coopIds = C.cooperations.map(c => c.id);
  const levelCap = num(C.attributes.pointGain?.petLevelCap, num(C.economy?.reputationPrices?.petLevelUp?.maxLevel, 5));
  const Lmin = num(sdd.profile?.L?.min, 1);
  const Lmax = num(sdd.profile?.L?.max, 10);
  const baseLevel = clamp(Math.round(1 + (L - Lmin) / Math.max(1, Lmax - Lmin) * (levelCap - 1)), 1, levelCap);
  const pets = petIdx.map(pi => {
    const petId = pw.ids[pi];
    const petDef = C.pets.find(p => p.id === petId);
    return {
      petId,
      level: baseLevel,
      points: petBasePoints(petDef),
      skills: pickSkills(dice, petSkillPool(C, petDef?.element || 'none'), playerPetSkills, perturbation,
        num(petDef?.carrySkillCount, 5)),
      bondId: bondsByPet.get(petId) || null,
      coopId: coopIds.length ? coopIds[dice.int(coopIds.length)] : null
    };
  });

  return {
    heroes, pets, sw, pw, ew, aw,
    playerSectId,
    weights: {
      sect: Object.fromEntries(sw.ids.map((id, i) => [id, roundN(sw.weights[i])])),
      pet: Object.fromEntries(pw.ids.map((id, i) => [id, roundN(pw.weights[i])])),
      equipment: Object.fromEntries(ew.qualities.map((q, i) => [q, roundN(ew.weights[i])])),
      artifact: Object.fromEntries(aw.ids.map((id, i) => [id, roundN(aw.weights[i])])),
      skills: { mirrorPlayerSpectrum: true, perturbation, skillsPerHero: heroCarry }
    }
  };
}

/** 五行混编约束：抽样后硬过滤，以同权重分布内的单位替换修正 */
function enforceFiveElements(blueprint, playerElements, C, five, invert, minMean) {
  const sectEl = new Map(C.sects.map(s => [s.id, s.element || 'none']));
  const petEl = new Map(C.pets.map(p => [p.id, p.element || 'none']));
  let cur = fiveElementMeans(
    blueprint.heroes.map(h => sectEl.get(h.sectId) || 'none'),
    blueprint.pets.map(p => petEl.get(p.petId) || 'none'),
    playerElements, five, invert
  );
  let replacements = 0;
  const maxIter = (blueprint.heroes.length + blueprint.pets.length) * 2;

  for (let iter = 0; iter < maxIter && cur.objective < minMean; iter += 1) {
    let best = null;
    // 人物候选：同一门派权重向量内的替换
    for (let hi = 0; hi < blueprint.heroes.length; hi += 1) {
      const curEl = sectEl.get(blueprint.heroes[hi].sectId) || 'none';
      for (let ci = 0; ci < blueprint.sw.ids.length; ci += 1) {
        const candId = blueprint.sw.ids[ci];
        if (candId === blueprint.heroes[hi].sectId) continue;
        const hEls = blueprint.heroes.map(h => sectEl.get(h.sectId) || 'none');
        hEls[hi] = sectEl.get(candId) || 'none';
        const m = fiveElementMeans(hEls, blueprint.pets.map(p => petEl.get(p.petId) || 'none'),
          playerElements, five, invert);
        if (!best || m.objective > best.mean.objective + 1e-9) best = { kind: 'hero', i: hi, candId, curEl, mean: m, weight: blueprint.sw.weights[ci] };
      }
    }
    // 灵宠候选：同一品种权重向量内的替换
    for (let pi = 0; pi < blueprint.pets.length; pi += 1) {
      const curEl = petEl.get(blueprint.pets[pi].petId) || 'none';
      for (let ci = 0; ci < blueprint.pw.ids.length; ci += 1) {
        const candId = blueprint.pw.ids[ci];
        if (candId === blueprint.pets[pi].petId) continue;
        const pEls = blueprint.pets.map(p => petEl.get(p.petId) || 'none');
        pEls[pi] = petEl.get(candId) || 'none';
        const m = fiveElementMeans(blueprint.heroes.map(h => sectEl.get(h.sectId) || 'none'),
          pEls, playerElements, five, invert);
        if (!best || m.objective > best.mean.objective + 1e-9) best = { kind: 'pet', i: pi, candId, curEl, mean: m, weight: blueprint.pw.weights[ci] };
      }
    }
    if (!best || best.mean.objective <= cur.objective + 1e-9) break;
    if (best.kind === 'hero') {
      const h = blueprint.heroes[best.i];
      h.sectId = best.candId;
      h.points = heroBasePoints(C, best.candId);
      h.skills = h.skills.map(sid => C.heroSkills.some(s => s.id === sid && (s.sectId === best.candId || s.sectId === 'common'))
        ? sid : heroSkillPool(C, best.candId)[0]).filter(Boolean);
      // 避免门派替换后技能重复
      const pool = heroSkillPool(C, best.candId);
      const seen = new Set();
      h.skills = h.skills.filter(sid => !seen.has(sid) && seen.add(sid));
      while (h.skills.length < HERO_SKILL_COUNT) {
        const nextSkill = pool.find(sid => !seen.has(sid));
        if (!nextSkill) break;
        h.skills.push(nextSkill);
        seen.add(nextSkill);
      }
    } else {
      const p = blueprint.pets[best.i];
      const petDef = C.pets.find(x => x.id === best.candId);
      p.petId = best.candId;
      p.points = petBasePoints(petDef);
      const pool = petSkillPool(C, petDef?.element || 'none');
      const seen = new Set();
      p.skills = p.skills.filter(sid => pool.includes(sid) && !seen.has(sid) && seen.add(sid));
      for (const sid of pool) {
        if (p.skills.length >= num(petDef?.carrySkillCount, PET_SKILL_COUNT)) break;
        if (!seen.has(sid)) { p.skills.push(sid); seen.add(sid); }
      }
      const bond = C.bonds.find(b => b.activationCondition?.petId === best.candId);
      p.bondId = bond ? bond.id : null;
    }
    cur = best.mean;
    replacements += 1;
  }
  return { mean: cur, replacements };
}

function affixShiftBound(C) {
  return Math.max(0, num(C.equipment.affixRoll?.max, 1.15) - 1);
}

/** 由蓝图 + 调档旋钮物化为完整合法 Build */
function materialize(blueprint, knobs, C) {
  const q = clamp(knobs.q, -1, 1);
  const a = clamp(knobs.a, -affixShiftBound(C), affixShiftBound(C));
  const p = clamp(knobs.p, -1, 1);
  const qualities = asArray(C.equipment.qualities);
  const maxIdx = Math.max(0, qualities.findIndex(x => x.quality === 'ji')); // 仙品仅秘境档
  const rollMin = num(C.equipment.affixRoll?.min, 0.85);
  const rollMax = num(C.equipment.affixRoll?.max, 1.15);
  const affixBase = C.equipment.AFFIX_BASE || {};
  const levelCap = num(C.attributes.pointGain?.petLevelCap, 5);
  const maxReputation = Math.max(...qualities.filter((_, i) => i <= maxIdx).map(x => num(x.unlockReputation, 0)));

  const heroSlots = blueprint.heroes.map(h => {
    const equipment = {};
    for (const piece of h.pieces) {
      const idx = clamp(Math.floor(piece.baseQualityIdx + q * (maxIdx + 1) + piece.phase), 0, maxIdx);
      const qd = qualities[idx];
      const coef = num(qd.mainCoef, 1);
      const sd = asArray(C.equipment.slots).find(s => s.slot === piece.slot) || {};
      const affixCount = Math.min(num(qd.affixCount, 0), piece.affixes.length);
      const affixes = piece.affixes.slice(0, affixCount).map(af => {
        const rand = clamp(af.rand + a, rollMin, rollMax);
        return {
          stat: af.stat,
          rand: roundN(rand, 4),
          value: Math.max(1, Math.round(num(affixBase[af.stat], 0) * coef * rand))
        };
      });
      const slotNo = asArray(C.equipment.slots).findIndex(s => s.slot === piece.slot);
      // 低档位不激活套装，与装备品质档同向单调，扩大可匹配战力下界
      const inSet = q >= -0.25 && h.setId && slotNo >= 0 && slotNo < h.setPieceCount;
      equipment[piece.slot] = {
        id: `opp_${piece.slot}_${qd.quality}`,
        slot: piece.slot,
        quality: qd.quality,
        mainStat: piece.mainStat,
        affixes,
        ...(inSet ? { setSetId: h.setId } : {})
      };
    }
    return {
      sectId: h.sectId,
      subSectId: null,
      realm: 'huashen',
      points: heroPointsWithShift(h.points, p),
      skills: [...h.skills],
      equipment,
      artifactId: h.artifactId
    };
  });

  const petSlots = blueprint.pets.map(pt => ({
    petId: pt.petId,
    level: clamp(pt.level + Math.round(q * (levelCap - 1) / 2), 1, levelCap),
    points: petPointsWithShift(pt.points, C.pets.find(x => x.id === pt.petId), p),
    skills: [...pt.skills],
    coopId: q >= -0.25 ? pt.coopId : null,
    bondId: q >= -0.25 ? pt.bondId : null
  }));

  const potions = C.potions.length
    ? C.potions.flatMap(pot => Array.from({ length: Math.round(num(pot.count, num(pot.limits?.perTeam, 0))) }, () => pot.id))
    : ['huiyuan', 'qingzhuo', 'qingzhuo', 'nuyan'];

  return {
    name: '单人擂台·AI对手',
    presetId: 'opponent_single',
    reputation: maxReputation,
    heroSlots,
    petSlots,
    potions
  };
}

function buildPower(build, C) {
  const heroes = asArray(build.heroSlots).map(s => deriveHeroAttributes(s, C.root));
  const pets = asArray(build.petSlots).map(s => derivePetAttributes(s, C.root));
  const bonusCoefs = [
    ...heroes.flatMap(h => asArray(h.bonusCoefs).map(c => ({ ...c, unitId: c.unitId || h.id }))),
    ...pets.flatMap(pt => asArray(pt.bonusCoefs).map(c => ({ ...c, unitId: c.unitId || pt.id })))
  ];
  return computePower({ heroes, pets, potions: asArray(build.potions), bonusCoefs, name: build.name }, C.root);
}

/** 单调旋钮求根：在 [lo,hi] 内令 power(knob) 逼近 target */
function searchKnob(lo, hi, evalPower, target, iterations = 16) {
  let bestX = lo;
  let bestVal = evalPower(lo);
  let bestErr = Math.abs(bestVal - target);
  for (const x of [hi, (lo + hi) / 2]) {
    const v = evalPower(x);
    const e = Math.abs(v - target);
    if (e < bestErr) { bestErr = e; bestX = x; bestVal = v; }
  }
  let left = lo;
  let right = hi;
  for (let i = 0; i < iterations; i += 1) {
    const mid = (left + right) / 2;
    const v = evalPower(mid);
    const e = Math.abs(v - target);
    if (e < bestErr) { bestErr = e; bestX = mid; bestVal = v; }
    if (v > target) right = mid; else left = mid;
  }
  return { x: bestX, value: bestVal, error: bestErr };
}

/** 战力逼近 T'：先满足五行约束，再以 ±3% 为目标、冲突时放宽 ±5% */
function tunePower(blueprint, target, tolerances, C) {
  const knobs = { q: 0, a: 0, p: 0 };
  const evalWith = (k) => buildPower(materialize(blueprint, k, C), C).effectivePower;
  let best = { knobs: { ...knobs }, power: evalWith(knobs), error: Infinity };
  const record = (k, v) => {
    const e = Math.abs(v - target);
    if (e < best.error) best = { knobs: { ...k }, power: v, error: e };
  };
  record(knobs, best.power);

  for (let round = 0; round < 3; round += 1) {
    const rQ = searchKnob(-1, 1, x => evalWith({ ...knobs, q: x }), target, 16);
    knobs.q = rQ.x; record(knobs, rQ.value);
    const aBound = affixShiftBound(C);
    const rA = searchKnob(-aBound, aBound, x => evalWith({ ...knobs, a: x }), target, 12);
    knobs.a = rA.x; record(knobs, rA.value);
    const rP = searchKnob(-1, 1, x => evalWith({ ...knobs, p: x }), target, 12);
    knobs.p = rP.x; record(knobs, rP.value);
    if (best.error / target <= tolerances.normal) break;
  }
  const power = buildPower(materialize(blueprint, best.knobs, C), C);
  const error = (power.effectivePower - target) / target;
  const toleranceApplied = Math.abs(error) <= tolerances.normal ? tolerances.normal : tolerances.conflict;
  return { ...best, power, error, toleranceApplied };
}

function publicInfoOf(build, power, ctx) {
  const sectName = new Map(C_OR_NAMES(ctx.C.sects));
  const elName = el => ELEMENT_CN[el] || el || '无';
  const heroLineup = build.heroSlots.map((h, i) => ({
    index: i,
    sectId: h.sectId,
    sectName: sectName.get(h.sectId) || h.sectId,
    element: ctx.C.sects.find(s => s.id === h.sectId)?.element || 'none',
    elementCn: elName(ctx.C.sects.find(s => s.id === h.sectId)?.element),
    realm: h.realm,
    points: { ...h.points },
    skills: [...h.skills],
    artifactId: h.artifactId,
    equipmentQualities: Object.fromEntries(Object.entries(h.equipment).map(([k, v]) => [k, v.quality]))
  }));
  const petLineup = build.petSlots.map((p, i) => {
    const def = ctx.C.pets.find(x => x.id === p.petId);
    return {
      index: ctx.heroPerSide + i,
      petId: p.petId,
      name: def?.name || p.petId,
      element: def?.element || 'none',
      elementCn: elName(def?.element),
      level: p.level,
      points: { ...p.points },
      skills: [...p.skills],
      bondId: p.bondId,
      coopId: p.coopId
    };
  });
  return {
    mode: 'SINGLE',
    name: build.name,
    lineup: { heroes: heroLineup, pets: petLineup },
    elements: {
      heroes: heroLineup.map(h => h.element),
      pets: petLineup.map(p => p.element),
      all: [...heroLineup.map(h => h.element), ...petLineup.map(p => p.element)],
      allCn: [...heroLineup.map(h => h.elementCn), ...petLineup.map(p => p.elementCn)],
      invertFiveElements: ctx.invert
    },
    power: {
      playerPower: roundN(ctx.playerP.power, 2),
      playerEffectivePower: roundN(ctx.playerP.effectivePower, 2),
      D: roundN(ctx.dyn.D, 6),
      adjustedPlayerPower: roundN(ctx.dyn.D * ctx.playerP.effectivePower, 2),
      targetEffectivePower: roundN(ctx.Tprime, 2),
      displayPower: power.power,
      effectivePower: power.effectivePower,
      error: roundN(ctx.tuned.error, 6),
      errorPercent: roundN(ctx.tuned.error * 100, 3),
      errorTolerance: ctx.tuned.toleranceApplied,
      fiveElementsConflict: Math.abs(ctx.tuned.error) > ctx.tolerances.normal,
      powerErrorExceeded: Math.abs(ctx.tuned.error) > ctx.tuned.toleranceApplied,
      bonusTotal: power.bonusTotal,
      bonusApplied: power.bonusApplied,
      bonusCap: power.bonusCap,
      breakdown: power.breakdown
    },
    fiveElements: {
      counterCoefMean: roundN(ctx.fe.mean.allPairs, 6),
      slotCounterCoefMean: roundN(ctx.fe.mean.slotWise, 6),
      meanMin: ctx.minMean,
      satisfied: ctx.fe.mean.objective >= ctx.minMean,
      method: ctx.sdd.fiveElementsConstraint?.method || '同权重单位替换',
      replacements: ctx.fe.replacements,
      invertFiveElements: ctx.invert,
      formula: 'mean(敌方五行 → 己方五行的 4.3/4.5 克制系数)，R15 反转时按 invertAdvantage/invertDisadvantage'
    },
    dynamicDifficulty: {
      profile: { L: ctx.dyn.L, E: ctx.dyn.E, W: ctx.dyn.W, W_eff: roundN(ctx.dyn.Weff, 4), streak: ctx.dyn.streak },
      Lbar: ctx.dyn.Lbar,
      D: roundN(ctx.dyn.D, 6),
      formula: ctx.dyn.formula,
      targetFormula: "P' = P × D；T' = P' × random(0.95, 1.05)；ε = (实际有效战力 − T') / T'"
    },
    samplingWeights: {
      ...ctx.blueprint.weights,
      sectBoost: {
        when: 'W > 0.6',
        sectId: ctx.blueprint.sw.boostedSectId,
        multiplier: ctx.sdd.samplingWeights?.sect?.counterMainSectMultiplier,
        playerMainSectId: ctx.blueprint.playerSectId
      },
      equipmentAffixStat: '按 3.5 AFFIX_BASE 加权抽样；仙品仅秘境档，单人生成不取'
    },
    formulas: [
      '3.6 角色战力 = 气血×0.08 + 物攻×1.2 + 法攻×1.2 + (物防+法防)×0.6 + 速度×1.0 + 已装备技能数×10 + 装备评分 + 法宝评分 + 治疗系数×20 + 预估每回合治疗量×0.3 + 复苏折算',
      '3.6 宠物战力 = 气血×0.06 + 攻击×1.0 + 速度×0.8 + 技能数×3 + 15；队伍显示战力 = Σ角色战力 + 宠物战力×0.8',
      '3.6 有效战力 = 队伍显示战力 × (1 + 加成系数之和)，加成上限 +50%',
      '2.2 五行混编约束：敌方对己方五行克制系数均值 ≥ 0.9（同权重单位替换，优先于 ±3% 战力误差，冲突放宽 ±5%）'
    ],
    disclosure: ctx.sdd.preBattleDisclosure || '敌方阵容与五行战前完整公开'
  };
}

function C_OR_NAMES(list) {
  return asArray(list).map(x => [x.id, x.name || x.id]);
}

/**
 * 2.2 单人对手生成：按动态难度与 5 类抽样权重生成合法 Build，并附战前全公开 publicInfo。
 * @param {object} playerBuild 玩家构筑（M07 Build）
 * @param {object} profile {L,E,W,winStreak,loseStreak,streak,lastResult,recentResults,flags:{invertFiveElements}}
 * @param {object} cfg 真实 CONFIG（01-config/index.js）
 * @param {object} rng M06 RngManager 或提供 nextUnit() 的确定性 PRNG
 * @returns {object} Build（含 publicInfo）
 */
export function generateOpponent(playerBuild, profile, cfg, rng) {
  const C = cfgOf(cfg);
  const dice = createDice(rng);
  const sdd = C.matchmaking.soloDynamicDifficulty || {};
  const five = C.five || {};
  const invertFlag = five.invertFlag || 'invertFiveElements';
  const invert = Boolean(
    profile?.flags?.[invertFlag]
    || profile?.flags?.invertFiveElements
    || profile?.[invertFlag]
    || C.root?.flags?.[invertFlag]
    || C.root?.flags?.invertFiveElements
    || C.constants?.flags?.[invertFlag]
    || C.constants?.flags?.invertFiveElements
  );
  const dyn = parseDynamicProfile(profile, sdd);
  const playerP = playerPowerOf(playerBuild, profile, cfg, C);
  const P = num(playerP.effectivePower, 0);
  const targetMin = num(sdd.baseTarget?.randomMin, 0.95);
  const targetMax = num(sdd.baseTarget?.randomMax, 1.05);
  const Tprime = P * dyn.D * dice.range(targetMin, targetMax);
  const tolerances = {
    normal: num(sdd.errorTolerance?.normal, 0.03),
    conflict: num(sdd.errorTolerance?.fiveElementsConflict, 0.05)
  };
  const minMean = num(sdd.fiveElementsConstraint?.counterCoefMeanMin, 0.9);
  const playerSec = playerElementsOf(playerBuild, C);
  const blueprint = sampleBlueprint(dice, C, sdd, playerBuild, playerP, dyn.Weff, dyn.D, dyn.L, dyn.Lbar, invert);
  const fe = enforceFiveElements(blueprint, playerSec.all, C, five, invert, minMean);
  const tuned = tunePower(blueprint, Tprime, tolerances, C);
  const build = materialize(blueprint, tuned.knobs, C);
  build.publicInfo = publicInfoOf(build, tuned.power, {
    C, sdd, invert, playerP, dyn, Tprime, tolerances, fe, tuned, blueprint, minMean
  });
  return build;
}
