// M17 04-runtime/mode-sandbox.js — 云墟秘境（7.1）闯关编排
// 唯一权威：docs/00-需求原文.md 7.1 / 附录 B.3 / B.5；00-contracts/precedence.md（R12）；
//           00-contracts/{ids.js,types.js,runtime-api.md}；01-config/{pacing.json,blessings.json,events.json,sets.json}。
// 铁律：纯 ESM；只写本所有权路径；禁止 Math.random / Date.now / IO；所有随机走传入 rng。

import { QUALITIES, RNG_STREAMS, SECT_IDS, unitId } from '../00-contracts/ids.js';
import { createUnitState } from '../00-contracts/types.js';
import { deriveHeroAttributes, derivePetAttributes, validateBuild } from '../02-core/derive.js';

// 5.1 指定灵波/模式随机流 RNG_MODE；00-contracts/ids.js 已冻结 11 条流时回退至 RNG_EFFECT
const RNG_MODE = RNG_STREAMS.includes('RNG_MODE') ? 'RNG_MODE' : 'RNG_EFFECT';
const RNG_LOOT = 'RNG_LOOT';

// ---------- 纯辅助（无宿主随机、无时钟、无 IO） ----------
const clone = value => JSON.parse(JSON.stringify(value));
const num = (v, fallback = 0) => { const n = Number(v); return Number.isFinite(n) ? n : fallback; };
const roundN = (v, p = 2) => { const f = 10 ** p; return Math.round(num(v) * f) / f; };
const asArray = v => Array.isArray(v) ? v : [];
const CN_TO_POINT_KEY = Object.freeze({ 力: 'li', 灵: 'ling', 体: 'ti', 敏: 'min', 耐: 'nai' });

function makeRandom(rng) {
  if (!rng || (typeof rng.stream !== 'function' && typeof rng.roll !== 'function'
    && typeof rng.nextUnit !== 'function' && typeof rng !== 'function')) {
    throw new Error('createSandboxRun: 必须传入确定性 rng');
  }
  function unitRand(stream = RNG_MODE) {
    if (typeof rng.stream === 'function') {
      const s = rng.stream(stream);
      if (s && typeof s.nextUnit === 'function') return s.nextUnit();
    }
    if (typeof rng.roll === 'function') {
      const r = rng.roll(stream, 1, { phase: 'sandbox' });
      return typeof r === 'number' ? r : num(r?.roll, 0);
    }
    if (typeof rng.nextUnit === 'function') return rng.nextUnit();
    return Number(rng());
  }
  return {
    unitRand,
    int(stream, min, max) {
      return min + Math.floor(unitRand(stream) * (max - min + 1));
    },
    pick(stream, list) {
      if (!list.length) return null;
      return list[Math.min(list.length - 1, Math.floor(unitRand(stream) * list.length))];
    },
    weighted(stream, rows, weightOf) {
      const total = rows.reduce((s, r) => s + Math.max(0, num(weightOf(r), 0)), 0);
      if (total <= 0) return null;
      let cursor = unitRand(stream) * total;
      for (const r of rows) {
        cursor -= Math.max(0, num(weightOf(r), 0));
        if (cursor <= 0) return r;
      }
      return rows[rows.length - 1] || null;
    },
    shuffle(stream, list) {
      const out = [...list];
      for (let i = out.length - 1; i > 0; i -= 1) {
        const j = Math.floor(unitRand(stream) * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    }
  };
}

/** 由 pacing.floorCoefficients.drops 文本解析层级掉落表（配置驱动，不写死品质） */
function parseFloorDrops(dropsText, cfg) {
  const text = String(dropsText || '');
  const qualities = asArray(cfg.equipment?.qualities)
    .filter(q => text.includes(q.name))
    .map(q => q.quality);
  const pieceMatch = /秘境专属套装\s*(\d+)\s*件/.exec(text);
  return {
    generic: text.includes('通用装备'),
    qualities: qualities.length ? qualities : ['fan'],
    secretSetPieces: pieceMatch ? Number(pieceMatch[1]) : 0,
    text
  };
}

/** 每层允许的装备品质（来自该层掉落文本，通用/良/珍/极/仙） */
function qualityPoolForLayer(dropInfo, cfg) {
  const ordered = asArray(cfg.equipment?.qualities).map(q => q.quality).filter(q => QUALITIES.includes(q));
  return ordered.filter(q => dropInfo.qualities.includes(q));
}

/** 秘境专属套装按 B.3 dropScene 分组，仅秘境掉落 */
function secretSetsForScene(cfg, scene) {
  return asArray(cfg.sets).filter(s => s.secretOnly === true && s.dropScene === scene);
}

/** 生成能通过 M07 validateBuild 的完整 10 单位敌方 Build（5 人物 + 5 灵宠） */
function generateEnemyBuild(layer, roomType, random, cfg) {
  const heroSkills = asArray(cfg['hero-skills']);
  const petSkills = asArray(cfg['pet-skills']);
  const pets = asArray(cfg.pets);
  const realms = asArray(cfg.attributes?.realms);
  const recommendedHeroes = asArray(cfg.attributes?.recommendedPoints?.heroes);
  const qDefs = asArray(cfg.equipment?.qualities);
  const slots = asArray(cfg.equipment?.slots);
  const affixStats = asArray(cfg.equipment?.affixStats).map(a => a.stat);
  const affixRoll = cfg.equipment?.affixRoll || {};
  const rollMin = num(affixRoll.min, 0.85);
  const rollMax = num(affixRoll.max, 1.15);
  const artifacts = asArray(cfg.artifacts).map(a => a.id);
  const coops = asArray(cfg.cooperations).map(c => c.id)
    .filter(id => !/亡语联动|deathrattle/.test(id) && id !== 'coop_06');
  const dropInfo = parseFloorDrops(getFloorCoef(cfg, layer).drops, cfg);
  const qualityKeys = qualityPoolForLayer(dropInfo, cfg);
  const maxQuality = qualityKeys[qualityKeys.length - 1] || 'fan';
  const maxReputation = num(qDefs.find(q => q.quality === maxQuality)?.unlockReputation, 0);
  const isEliteRoom = roomType === '精英';
  const isBossRoom = roomType === 'Boss';

  function makeAffixes(quality) {
    const qd = qDefs.find(q => q.quality === quality);
    const count = num(qd?.affixCount, 0);
    const pool = affixStats.length ? affixStats : ['hp', 'atkPhys', 'atkMag', 'defPhys', 'defMag', 'speed'];
    const chosen = random.shuffle(RNG_MODE, pool).slice(0, count);
    return chosen.map(stat => ({
      stat,
      rand: roundN(rollMin + random.unitRand(RNG_MODE) * (rollMax - rollMin), 4)
    }));
  }

  function makeEquipment() {
    const equipment = {};
    for (const sd of slots) {
      const q = random.pick(RNG_MODE, qualityKeys) || 'fan';
      equipment[sd.slot] = {
        slot: sd.slot,
        quality: q,
        mainStat: sd.mainStat ?? null,
        affixes: makeAffixes(q)
      };
    }
    return equipment;
  }

  const heroSlots = SECT_IDS.map((sectId, i) => {
    const rec = recommendedHeroes.find(h => h.sectId === sectId);
    const points = rec ? Object.fromEntries(Object.entries(rec.allocation).map(([cn, v]) => [CN_TO_POINT_KEY[cn] || cn, v]))
      : { li: 10, ling: 10, ti: 10, min: 10, nai: 10 };
    const sectSkillPool = heroSkills.filter(s => s.sectId === sectId);
    const primary = sectSkillPool.find(s => s.id === `hero_${sectId}_01`);
    const others = random.shuffle(RNG_MODE, sectSkillPool.filter(s => s !== primary));
    // 3.3 每角色携带 4 技能；精英额外保证携带 1 个对应门派核心机制（hero_<sect>_01）
    const skills = (isEliteRoom && primary ? [primary.id] : [])
      .concat(others.map(s => s.id))
      .slice(0, 4);
    return {
      name: `${cfg.sects.find(s => s.id === sectId)?.name || sectId}修士${i + 1}`,
      sectId,
      subSectId: null,
      realm: realms[Math.min(layer - 1, realms.length - 1)]?.key || 'lianqi',
      points,
      skills,
      equipment: makeEquipment(),
      artifactId: artifacts.length ? random.pick(RNG_MODE, artifacts) : null
    };
  });

  const petPerSide = num(cfg.constants?.group?.petPerSide, 5);
  const selectedPets = random.shuffle(RNG_MODE, pets).slice(0, petPerSide);
  const petSlots = selectedPets.map((pet, i) => {
    const elementPool = petSkills.filter(s => s.sectOrElement === pet.element || s.sectOrElement === 'common');
    const basics = elementPool.filter(s => s.type === '普攻');
    const actives = random.shuffle(RNG_MODE, elementPool.filter(s => !s.isPassive && s.type !== '普攻'));
    const passives = random.shuffle(RNG_MODE, elementPool.filter(s => s.isPassive));
    const chosen = [
      ...basics.slice(0, 1),
      ...actives,
      ...passives
    ].slice(0, num(pet.carrySkillCount, 5));
    const fallback = random.shuffle(RNG_MODE, petSkills).map(s => s.id);
    const skills = [...new Set([...chosen.map(s => s.id), ...fallback])].slice(0, num(pet.carrySkillCount, 5));
    const recPts = pet.recommendedPoints || {};
    const points = {
      li: num(recPts.str, 0), ling: num(recPts.int, 0), ti: num(recPts.con, 0),
      min: num(recPts.agi, 0), nai: num(recPts.end, 0)
    };
    return {
      name: `${pet.name}${i + 1}`,
      petId: pet.id,
      level: Math.min(layer, num(cfg.attributes?.pointGain?.petLevelCap, 5)),
      points,
      skills,
      coopId: coops.length ? random.pick(RNG_MODE, coops) : null,
      bondId: null
    };
  });

  const potions = [];
  for (const p of asArray(cfg.potions)) {
    for (let k = 0; k < num(p.count, num(p.limits?.perTeam, 0)); k += 1) potions.push(p.id);
  }

  const build = {
    name: `秘境第${layer}层${roomType}敌方`,
    presetId: `sandbox_enemy_${layer}_${roomType}`,
    reputation: maxReputation,
    heroSlots,
    petSlots,
    potions
  };
  const result = validateBuild(build, 'SANDBOX', cfg);
  if (!result.valid) {
    throw new Error(`秘境敌方 Build 未通过 M07 校验: ${result.errors.join('; ')}`);
  }
  return { build, validation: result };
}

function getFloorCoef(cfg, layer) {
  const list = asArray(cfg.pacing?.floorCoefficients);
  return list.find(c => c.floor === layer) || list[list.length - 1] || { hpAtkDefCoef: 1, speedCoef: 1, drops: '' };
}

/** 按层级系数（精英再×1.3、Boss 2.6 覆盖）生成实际参战 UnitState 与公示 descriptor */
function buildEnemyUnits({ layer, roomType, enemyBuild, rosterSpec, cfg, random }) {
  const heroPerSide = num(cfg.constants?.group?.heroPerSide, 5);
  const baseCoef = getFloorCoef(cfg, layer);
  const eliteRules = cfg.pacing?.eliteRules || {};
  const eliteMult = num(eliteRules.hpAtkDefMultiplier, 1.3);
  const bossRule = asArray(cfg.pacing?.bossRules).find(r => r.isBoss === true);
  const bossCoef = num(bossRule?.bossCoef, 2.6);
  const bossMinionRule = asArray(cfg.pacing?.bossRules).find(r => r.id === 'boss_minion');
  const bossSummonRule = asArray(cfg.pacing?.bossRules).find(r => r.id === 'boss_phase2_minion');
  const accuracy = cfg.pacing?.aiAccuracy || {};

  const descriptors = [];
  const units = [];

  for (const spec of rosterSpec) {
    const isHero = spec.kind === 'HERO';
    const idx = spec.groupIndex - heroPerSide; // 0..4 同时定位 heroSlots / petSlots 槽位
    const snap = isHero
      ? deriveHeroAttributes(enemyBuild.heroSlots[idx], cfg)
      : derivePetAttributes(enemyBuild.petSlots[idx], cfg);

    let hpAtkDefCoef = num(baseCoef.hpAtkDefCoef, 1);
    let speedCoef = num(baseCoef.speedCoef, 1);
    let unitBossCoef = null;
    let aiAccuracy = num(accuracy.normal, 0.70);
    if (spec.isBoss) {
      // R12：bossCoef = 2.6 覆盖层级系数，不叠乘
      hpAtkDefCoef = bossCoef;
      speedCoef = num(bossRule?.speedCoef, baseCoef.speedCoef);
      unitBossCoef = bossCoef;
      aiAccuracy = num(accuracy.boss, 1.00);
    } else if (roomType === 'Boss') {
      hpAtkDefCoef = num(bossMinionRule?.hpAtkDefCoef, num(baseCoef.hpAtkDefCoef, 2.0));
      speedCoef = num(bossMinionRule?.speedCoef, baseCoef.speedCoef);
      aiAccuracy = num(accuracy.normal, 0.70);
    } else if (spec.isElite) {
      hpAtkDefCoef *= eliteMult;
      aiAccuracy = num(accuracy.elite, 0.90);
    }
    // R12：非 Boss 单位填写 bossCoef 须在校验期报错
    if (!spec.isBoss && (unitBossCoef != null || spec.bossCoef != null)) {
      throw new Error(`R12 校验失败：非 Boss 单位 ${spec.id} 不得填写 bossCoef`);
    }

    const descriptor = {
      id: spec.id,
      side: 'B',
      kind: spec.kind,
      groupIndex: spec.groupIndex,
      name: spec.isBoss ? `秘境之主·${snap.name}` : (spec.isElite ? `精英·${snap.name}` : snap.name),
      sectId: snap.sectId || null,
      element: snap.element,
      isElite: Boolean(spec.isElite),
      isBoss: Boolean(spec.isBoss),
      bossCoef: unitBossCoef,
      hpAtkDefCoef: roundN(hpAtkDefCoef, 4),
      speedCoef: roundN(speedCoef, 4),
      aiAccuracy,
      focusFire: Boolean(spec.isBoss && accuracy.bossFocusFireCoordination)
    };
    const scaleHp = Math.round(num(snap.maxHp, 0) * hpAtkDefCoef);
    const unit = createUnitState({
      id: spec.id,
      side: 'B',
      kind: spec.kind,
      groupIndex: spec.groupIndex,
      name: descriptor.name,
      sectId: descriptor.sectId || 'common',
      element: descriptor.element,
      hp: scaleHp,
      mp: num(snap.maxMp, isHero ? 100 : 0),
      spirit: num(snap.spirit, 5),
      speed: Math.round(num(snap.speed, 0) * speedCoef),
      atkPhys: Math.round(num(snap.atkPhys, 0) * hpAtkDefCoef),
      atkMag: Math.round(num(snap.atkMag, 0) * hpAtkDefCoef),
      defPhys: Math.round(num(snap.defPhys, 0) * hpAtkDefCoef),
      defMag: Math.round(num(snap.defMag, 0) * hpAtkDefCoef),
      healCoeff: num(snap.healCoeff, 1),
      skillIds: [...asArray(snap.skillIds)],
      artifactId: snap.artifactId || null,
      potionIds: [...asArray(enemyBuild.potions)]
    });
    unit.maxSpirit = num(snap.maxSpirit, 5);
    descriptor.base = {
      maxHp: num(snap.maxHp, 0), atkPhys: num(snap.atkPhys, 0), atkMag: num(snap.atkMag, 0),
      defPhys: num(snap.defPhys, 0), defMag: num(snap.defMag, 0), speed: num(snap.speed, 0)
    };
    descriptors.push(descriptor);
    units.push(unit);
  }
  return { descriptors, units, eliteMult, bossCoef, baseCoef, accuracy };
}

/** 生成 Boss 两阶段配置（读条、50% 转阶段阈值、2 只 2.0 系数 50% 气血召唤小怪） */
function buildBossPhases(cfg, enemyBuild, random) {
  const phases = cfg.pacing?.bossPhases || {};
  const p1 = phases.phase1 || {};
  const p2 = phases.phase2 || {};
  const summonRule = asArray(cfg.pacing?.bossRules).find(r => r.id === 'boss_phase2_minion') || {};
  const heroPerSide = num(cfg.constants?.group?.heroPerSide, 5);
  const baseCoef = getFloorCoef(cfg, 5);
  const summonCoef = num(summonRule.hpAtkDefCoef, num(p2.summonHpAtkDefCoef, 2.0));
  const summonHpRatio = num(summonRule.hpRatio, num(p2.summonHpRatio, 0.5));
  const speedCoef = num(baseCoef.speedCoef, 1.2);
  const summonCount = num(p2.summonCount, 2);
  const templates = [];

  for (let k = 0; k < summonCount; k += 1) {
    const petSlot = enemyBuild.petSlots[(k + 1) % enemyBuild.petSlots.length];
    const petSnap = derivePetAttributes(petSlot, cfg);
    const minionHp = Math.round(Math.round(num(petSnap.maxHp, 0) * summonCoef) * summonHpRatio);
    const selector = {
      id: null,
      side: 'B',
      kind: 'PET',
      groupIndex: heroPerSide + ((k + 1) % Math.max(1, enemyBuild.petSlots.length)),
      slot: 'boss_phase2_minion',
      groupSlot: k + 1
    };
    const built = buildEnemyUnits({
      layer: 5,
      roomType: 'Boss',
      enemyBuild,
      rosterSpec: [selector],
      cfg,
      random
    });
    const unit = built.units[0];
    unit.id = null;
    unit.hp = minionHp;
    unit.maxHp = minionHp;
    const desc = built.descriptors[0];
    desc.id = null;
    desc.isSummon = true;
    desc.hpRatio = summonHpRatio;
    desc.summonNoRevive = p2.summonNoRevive !== false;
    desc.bossCoef = null;
    templates.push({ descriptor: desc, unit });
  }

  return {
    name: phases.name || 'Boss 两阶段读条与转阶段阈值',
    phase: 1,
    phaseThreshold: num(p2.hpThreshold, num(asArray(cfg.pacing?.bossRules).find(r => r.isBoss)?.phaseThreshold, 0.5)),
    triggerOnce: p2.triggerOnce !== false,
    triggered: false,
    consumeBossActionOnSwitchRound: p2.consumeBossActionOnSwitchRound === true,
    applyBurstBuffImmediately: p2.applyBurstBuffImmediately !== false,
    showCastBarAndVfx: p2.showCastBarAndVfx !== false,
    phase1: {
      name: p1.name || '阶段一',
      hpRange: [...asArray(p1.hpRange)],
      aoeEveryRounds: num(p1.aoeEveryRounds, 3),
      aoeMultiplier: num(p1.aoeMultiplier, 0.90),
      castBar: {
        name: '全体 AOE 读条',
        everyRounds: num(p1.aoeEveryRounds, 3),
        multiplier: num(p1.aoeMultiplier, 0.90),
        channelRounds: 1
      }
    },
    phase2: {
      name: p2.name || '阶段二',
      hpThreshold: num(p2.hpThreshold, 0.5),
      damageBonus: num(p2.damageBonus, 0.30),
      speedBonus: num(p2.speedBonus, 0.15),
      summonCount,
      summonHpAtkDefCoef: summonCoef,
      summonHpRatio,
      summonNoRevive: p2.summonNoRevive !== false,
      summonTemplates: templates,
      castBar: {
        name: '狂暴转阶段读条',
        threshold: num(p2.hpThreshold, 0.5),
        consumeAction: p2.consumeBossActionOnSwitchRound === true,
        show: p2.showCastBarAndVfx !== false
      }
    }
  };
}

/** 选 3–5 人宠混编或 Boss+2 小怪的编组序号 */
function makeRosterSpec(layer, roomType, random, cfg) {
  const heroPerSide = num(cfg.constants?.group?.heroPerSide, 5);
  const petPerSide = num(cfg.constants?.group?.petPerSide, 5);
  const heroIds = Array.from({ length: heroPerSide }, (_, i) => unitId('B', i));
  const petIds = Array.from({ length: petPerSide }, (_, i) => unitId('B', heroPerSide + i));

  if (roomType === 'Boss') {
    const minions = random.shuffle(RNG_MODE, [...heroIds.slice(1), ...petIds]).slice(0, 2);
    return [
      { id: heroIds[0], side: 'B', kind: 'HERO', groupIndex: 0, isBoss: true, isElite: false },
      ...minions.map(id => ({
        id, side: 'B', kind: Number(id.slice(1)) < heroPerSide ? 'HERO' : 'PET',
        groupIndex: Number(id.slice(1)), isBoss: false, isElite: false
      }))
    ];
  }

  const total = random.int(RNG_MODE, 3, 5);
  const heroCount = Math.min(heroPerSide, Math.max(1, Math.min(total - 1, random.int(RNG_MODE, 1, total - 1))));
  const petCount = total - heroCount;
  const chosenHeroes = random.shuffle(RNG_MODE, heroIds).slice(0, heroCount);
  const chosenPets = random.shuffle(RNG_MODE, petIds).slice(0, petCount);
  const all = [
    ...chosenHeroes.map(id => ({ id, side: 'B', kind: 'HERO', groupIndex: Number(id.slice(1)) })),
    ...chosenPets.map(id => ({ id, side: 'B', kind: 'PET', groupIndex: Number(id.slice(1)) }))
  ];
  if (roomType === '精英') {
    while (all.length < 4) {
      const spare = random.shuffle(RNG_MODE, [...heroIds, ...petIds].filter(id => !all.some(u => u.id === id)))[0];
      if (!spare) break;
      all.push({ id: spare, side: 'B', kind: Number(spare.slice(1)) < heroPerSide ? 'HERO' : 'PET', groupIndex: Number(spare.slice(1)) });
    }
    const eliteIdx = random.int(RNG_MODE, 0, Math.min(all.length, 5) - 1);
    all[eliteIdx].isElite = true;
  }
  return all.map(u => ({ ...u, isBoss: false, isElite: Boolean(u.isElite) }));
}

/** 祝福池筛选：同局已选不再出现（去重）、达到叠加上限剔除 */
function eligibleBlessings(cfg, state, category = null, poolIds = null) {
  const all = asArray(cfg.blessings);
  return all.filter(b => {
    if (category && b.category !== category) return false;
    if (poolIds && !poolIds.includes(b.id)) return false;
    if (b.battleOnly === false && cfg.pacing?.sandbox?.blessingsBattleOnly !== false) return false;
    if (state.blessings[b.id]) return false; // 同局已选不再出现（去重）
    return 0 < num(b.stacksMax, b.stackable ? 3 : 1); // 达到叠加上限后从池中剔除
  });
}

function drawBlessingChoices(cfg, state, random, count = 3, category = null, poolIds = null) {
  const pool = eligibleBlessings(cfg, state, category, poolIds);
  return random.shuffle(RNG_MODE, pool).slice(0, count).map(b => clone(b));
}

function grantBlessing(cfg, state, blessing, source, floor) {
  if (!blessing) return null;
  const stacksMax = num(blessing.stacksMax, blessing.stackable ? 3 : 1);
  const current = state.blessings[blessing.id];
  if (current && current.stacks >= stacksMax) return null; // 叠加上限
  const stacks = (current?.stacks || 0) + 1;
  state.blessings[blessing.id] = { ...clone(blessing), stacks, source, battleOnly: blessing.battleOnly !== false };
  if (!current) state.blessingOrder.push(blessing.id);
  state.blessingHistory.push({ floor, id: blessing.id, name: blessing.name, source, stacks });
  return state.blessings[blessing.id];
}

/** 生成层级掉落：通用装备（凡/良/珍/极/仙）+ 秘境专属套装（仅秘境掉落） */
function generateDrops({ layer, cycle, roomType, dropInfo, cfg, random, choices = {} }) {
  const drops = [];
  const qKeys = qualityPoolForLayer(dropInfo, cfg);
  const quality = choices.quality || random.pick(RNG_LOOT, qKeys) || 'fan';
  const qDef = asArray(cfg.equipment.qualities).find(q => q.quality === quality);
  const slots = asArray(cfg.equipment?.slots);

  if (dropInfo.generic && slots.length) {
    const sd = random.pick(RNG_LOOT, slots);
    drops.push({
      id: `drop_sandbox_f${layer}_c${cycle}_generic`,
      kind: 'equipment',
      category: '通用装备',
      source: 'SANDBOX',
      floor: layer,
      cycle,
      roomType,
      quality,
      qualityName: qDef?.name || quality,
      slot: sd.slot,
      name: `${qDef?.name || quality}${sd.name}`
    });
  }

  const scene = roomType === 'Boss' ? '秘境 Boss 掉落'
    : roomType === '精英' ? '秘境精英层'
      : roomType === '事件' ? '秘境事件房' : '秘境普通层';
  const secretSets = secretSetsForScene(cfg, scene);
  if (dropInfo.secretSetPieces > 0 && secretSets.length) {
    const chosenSet = choices.set || random.pick(RNG_LOOT, secretSets);
    const setName = chosenSet.name.replace(/套$/, '');
    const count = num(choices.pieces, dropInfo.secretSetPieces);
    for (let i = 0; i < count; i += 1) {
      const slotKey = asArray(chosenSet.slots)[i % asArray(chosenSet.slots).length];
      drops.push({
        id: `drop_sandbox_f${layer}_c${cycle}_${chosenSet.id}_${i}`,
        kind: 'secretSetPiece',
        category: '秘境专属套装',
        source: 'SANDBOX',
        secretOnly: true,
        dropScene: scene,
        floor: layer,
        cycle,
        roomType,
        setId: chosenSet.id,
        setName: chosenSet.name,
        slot: slotKey,
        name: `${setName}·${chosenSet.equipmentNames?.[slotKey] || slotKey}`,
        pieces: count
      });
    }
  }
  return drops;
}

/** 事件房 B「残卷石壁」解锁 2 件秘境事件房专属套装部件 */
function eventSetPieceDrops({ layer, cycle, cfg, random }) {
  const secretSets = secretSetsForScene(cfg, '秘境事件房');
  if (!secretSets.length) return [];
  const chosen = random.pick(RNG_LOOT, secretSets);
  const pieces = num(cfg.events?.find(e => e.id === 'evt_02')?.params?.optionB?.pieces, 2);
  return generateDrops({
    layer, cycle, roomType: '事件',
    dropInfo: { generic: false, qualities: [], secretSetPieces: pieces, text: `秘境专属套装 ${pieces} 件` },
    cfg, random, choices: { set: chosen, pieces }
  });
}

function normalizeChoice(choice, options, random, idOf, label) {
  if (choice == null) return random.pick(RNG_MODE, options);
  const key = typeof choice === 'string' || typeof choice === 'number' ? choice
    : (choice.id ?? choice.blessingId ?? choice.choice ?? choice.key ?? choice.index);
  if (typeof key === 'number') return options[key] || null;
  if (key != null) {
    const hit = options.find(o => idOf(o) === key || o.name === key);
    if (hit) return hit;
  }
  throw new Error(`秘境${label}：非法选项 ${String(key)}`);
}

export function createSandboxRun({ cfg, build, rng, demo = true } = {}) {
  const random = makeRandom(rng);
  if (!cfg?.pacing?.sandbox) throw new Error('createSandboxRun: 缺少 cfg.pacing.sandbox 配置');
  // R12 校验期：非 Boss 单位配置 bossCoef 直接报错
  for (const rule of asArray(cfg.pacing.bossRules)) {
    if (!rule.isBoss && rule.bossCoef != null) {
      throw new Error(`R12 校验失败：非 Boss 单位 ${rule.id || rule.name} 不得配置 bossCoef`);
    }
  }
  const sandbox = cfg.pacing.sandbox;
  const floorLoopSize = num(sandbox.floorLoopSize, 5);
  const floorLimitConfigKey = sandbox.floorLimitConfigKey || '秘境层数';
  const floorLimit = demo
    ? num(sandbox.floorCountDemo, floorLoopSize)
    : num(cfg.pacing[floorLimitConfigKey]
      ?? cfg.pacing[sandbox.floorLimitConfigKey]
      ?? sandbox[floorLimitConfigKey]
      ?? sandbox.floorLimit
      ?? cfg.pacing.floorLimit
      ?? floorLoopSize, floorLoopSize);
  const blessingChoiceCount = num(sandbox.blessingChoiceCount, 3);
  const eventChoiceCount = num(sandbox.eventChoiceCount, 2);
  const restCfg = sandbox.restRoom || {};
  const ticketCost = demo ? num(sandbox.demoTicketCost, 0) : num(sandbox.enterTicketCost, 1);

  const playerHp = {};
  const heroPerSide = num(cfg.constants?.group?.heroPerSide, 5);
  asArray(build?.heroSlots).forEach((_, i) => { playerHp[unitId('A', i)] = 1; });
  asArray(build?.petSlots).forEach((_, i) => { playerHp[unitId('A', heroPerSide + i)] = 1; });

  const state = {
    mode: 'SANDBOX',
    demo: Boolean(demo),
    floorLimit,
    floorLoopSize,
    floorLoopRule: '每 5 层一轮循环',
    currentLayer: 1,
    layer: 1,
    cycle: 1,
    completedLayers: 0,
    room: null,
    ended: false,
    blessings: {},            // id -> 祝福定义 + stacks；仅本局生效，退出清空
    blessingOrder: [],
    blessingHistory: [],
    drops: [],
    rooms: [],
    playerHp,
    playerMpRestore: 0,
    runEffects: { attackBonus: 0, speedBonus: 0, debuffEnhancementsCleared: false },
    restHeals: 0,
    ticketCost,
    exit() { // 显式退出清空本局祝福与临时增益
      state.blessings = {};
      state.blessingOrder = [];
      state.runEffects = { attackBonus: 0, speedBonus: 0, debuffEnhancementsCleared: false };
      state.room = null;
      state.ended = true;
    }
  };

  function layerInfo(floor) {
    const cycle = Math.floor((floor - 1) / floorLoopSize) + 1;
    const layer = ((floor - 1) % floorLoopSize) + 1;
    return { floor, cycle, layer };
  }

  function healPlayerTeam(ratio) {
    let healed = 0;
    for (const id of Object.keys(state.playerHp)) {
      const before = state.playerHp[id];
      state.playerHp[id] = Math.min(1, roundN(before + num(ratio, 0), 4));
      healed += state.playerHp[id] - before;
    }
    return roundN(healed / Math.max(1, Object.keys(state.playerHp).length), 4);
  }

  function syncPlayerHp(input) {
    if (!input) return;
    const map = typeof input === 'number' ? null : (input.playerHp || input.hp);
    if (map && typeof map === 'object') {
      for (const [id, v] of Object.entries(map)) {
        if (state.playerHp[id] != null) state.playerHp[id] = Math.min(1, Math.max(0, num(v, state.playerHp[id])));
      }
    } else if (typeof input === 'number' || input.hpRatio != null) {
      const ratio = Math.min(1, Math.max(0, num(input.hpRatio ?? input, 1)));
      for (const id of Object.keys(state.playerHp)) state.playerHp[id] = ratio;
    }
  }

  function generateRoom() {
    const { floor, cycle, layer } = layerInfo(state.currentLayer);
    const weights = asArray(cfg.pacing.roomWeights).filter(w => asArray(w.floors).includes(layer));
    if (!weights.length) throw new Error(`秘境第 ${floor} 层（循环层 ${layer}）无可用房间权重配置`);
    const picked = random.weighted(RNG_MODE, weights, w => w.weight);
    if (!picked) throw new Error(`秘境第 ${floor} 层（循环层 ${layer}）房间权重总和为 0，无法生成房间`);
    const roomType = picked.type;
    const floorCoef = getFloorCoef(cfg, layer);
    const dropInfo = parseFloorDrops(floorCoef.drops, cfg);
    const room = {
      floor,
      cycle,
      layer,
      type: roomType,
      name: picked.name || roomType,
      weight: num(picked.weight, 0),
      hasBattle: ['普通', '精英', 'Boss'].includes(roomType),
      coefficients: {
        floor: layer,
        hpAtkDefCoef: num(floorCoef.hpAtkDefCoef, 1),
        speedCoef: num(floorCoef.speedCoef, 1),
        drops: dropInfo,
        bossCoef: roomType === 'Boss' ? num(asArray(cfg.pacing.bossRules).find(r => r.isBoss)?.bossCoef, 2.6) : null,
        eliteMultiplier: roomType === '精英' ? num(cfg.pacing.eliteRules?.hpAtkDefMultiplier, 1.3) : null
      },
      blessingChoices: [],
      eventChoices: [],
      event: null,
      restHeal: null,
      bossPhases: null,
      enemyBuild: null,
      enemyRoster: [],
      enemyUnits: [],
      aiAccuracy: null,
      dropsPreview: dropInfo,
      resolved: false
    };

    if (roomType === '事件') {
      const events = asArray(cfg.events).filter(e => e.roomType === '事件' && e.hasBattle === false);
      const ev = random.pick(RNG_MODE, events);
      room.event = clone(ev);
      room.eventChoices = asArray(ev?.options).slice(0, eventChoiceCount).map(o => clone(o));
      room.blessingChoices = [];
    } else if (roomType === '休息') {
      room.restHeal = { healHpRatio: num(restCfg.healHpRatio, 0.30), uses: num(restCfg.uses, 1) };
    } else {
      const { build: enemyBuild, validation } = generateEnemyBuild(layer, roomType, random, cfg);
      const rosterSpec = makeRosterSpec(layer, roomType, random, cfg);
      const built = buildEnemyUnits({ layer, roomType, enemyBuild, rosterSpec, cfg, random });
      room.enemyBuild = enemyBuild;
      room.enemyRoster = built.descriptors;
      room.enemyUnits = built.units;
      room.aiAccuracy = {
        normal: num(built.accuracy.normal, 0.70),
        elite: num(built.accuracy.elite, 0.90),
        boss: num(built.accuracy.boss, 1.00),
        bossFocusFireCoordination: built.accuracy.bossFocusFireCoordination === true,
        value: roomType === 'Boss' ? num(built.accuracy.boss, 1.00)
          : roomType === '精英' ? num(built.accuracy.elite, 0.90) : num(built.accuracy.normal, 0.70)
      };
      if (roomType === 'Boss') room.bossPhases = buildBossPhases(cfg, enemyBuild, random);
      room.blessingChoices = drawBlessingChoices(cfg, state, random, blessingChoiceCount);
      room.m07Validation = validation;
    }
    return room;
  }

  function nextRoom() {
    if (state.ended || state.currentLayer > floorLimit) {
      state.ended = true;
      state.room = null;
      return null;
    }
    state.room = generateRoom();
    return state.room;
  }

  function resolveRoom(choice) {
    const room = state.room;
    if (!room) throw new Error('秘境：当前无待结算房间，请先调用 nextRoom()');
    const { floor, cycle, layer } = layerInfo(room.floor);
    const result = {
      floor, cycle, layer,
      roomType: room.type,
      choice: null,
      blessings: [],
      drops: [],
      healed: 0,
      effects: {},
      nextLayer: state.currentLayer + 1,
      ended: false
    };

    if (choice && typeof choice === 'object') syncPlayerHp(choice);

    if (room.type === '事件' && room.event) {
      const opt = normalizeChoice(choice, room.eventChoices, random, o => o.key, '事件房 2 选 1');
      result.choice = opt?.key || null;
      const params = opt?.params || {};
      const eventId = room.event.id;
      if (opt.key === 'A' && eventId === 'evt_01') {
        result.healed = healPlayerTeam(num(params.healHpRatio, 0.30));
        const pool = eligibleBlessings(cfg, state, opt.blessingCategory, opt.blessingPool);
        const pick = random.pick(RNG_MODE, pool);
        if (pick) result.blessings.push(grantBlessing(cfg, state, pick, `事件:${room.event.name}`, floor));
      } else if (opt.key === 'B' && eventId === 'evt_01') {
        state.runEffects.attackBonus = num(params.attackBonus, 0.10);
        result.effects.attackBonus = state.runEffects.attackBonus;
      } else if (opt.key === 'A' && eventId === 'evt_02') {
        const pool = eligibleBlessings(cfg, state, opt.blessingCategory, opt.blessingPool);
        const pick = random.pick(RNG_MODE, pool);
        if (pick) result.blessings.push(grantBlessing(cfg, state, pick, `事件:${room.event.name}`, floor));
      } else if (opt.key === 'B' && eventId === 'evt_02') {
        const drops = eventSetPieceDrops({ layer, cycle, cfg, random });
        state.drops.push(...drops);
        result.drops.push(...drops);
      } else if (opt.key === 'A' && eventId === 'evt_03') {
        state.runEffects.debuffEnhancementsCleared = true;
        state.playerMpRestore = num(params.restoreMp, 20);
        result.effects.mpRestore = state.playerMpRestore;
      } else if (opt.key === 'B' && eventId === 'evt_03') {
        state.runEffects.speedBonus = num(params.speedBonus, 0.08);
        result.effects.speedBonus = state.runEffects.speedBonus;
      }
    } else if (room.type === '休息') {
      const ratio = num(room.restHeal?.healHpRatio, 0.30);
      if (state.restHeals < num(room.restHeal?.uses, 1)) {
        result.healed = healPlayerTeam(ratio);
        state.restHeals += 1;
      }
      result.choice = 'REST';
      result.effects.restHealRatio = ratio;
    } else {
      const victory = !(choice && typeof choice === 'object' && choice.victory === false);
      const picked = normalizeChoice(choice, room.blessingChoices, random, b => b.id, '战斗层 3 选 1 祝福');
      result.choice = picked?.id || null;
      if (picked) result.blessings.push(grantBlessing(cfg, state, picked, `战斗层${floor}`, floor));
      if (victory) {
        const drops = generateDrops({
          layer, cycle, roomType: room.type, dropInfo: room.dropsPreview,
          cfg, random, choices: typeof choice === 'object' && choice?.drop ? choice.drop : {}
        });
        state.drops.push(...drops);
        result.drops.push(...drops);
      }
    }

    result.blessings = result.blessings.filter(Boolean);
    room.resolved = true;
    state.rooms.push({
      floor, cycle, layer, type: room.type,
      choice: result.choice,
      blessings: result.blessings.map(b => b.id),
      drops: result.drops.length,
      healed: result.healed
    });
    state.completedLayers += 1;
    state.currentLayer += 1;
    const next = layerInfo(state.currentLayer);
    state.layer = next.layer;
    state.cycle = next.cycle;
    state.room = null;
    result.nextLayer = state.currentLayer;
    result.ended = state.currentLayer > floorLimit;
    if (result.ended) state.ended = true;
    return result;
  }

  function getDrops() {
    return clone(state.drops);
  }

  function getBlessings() {
    return clone(state.blessingOrder.map(id => state.blessings[id]).filter(Boolean));
  }

  function getWaveConfig() {
    const room = state.room;
    const { floor, cycle, layer } = layerInfo(state.currentLayer);
    const floorCoef = room?.coefficients || (() => {
      const c = getFloorCoef(cfg, layer);
      return { floor: layer, hpAtkDefCoef: num(c.hpAtkDefCoef, 1), speedCoef: num(c.speedCoef, 1), drops: parseFloorDrops(c.drops, cfg) };
    })();
    const blessings = getBlessings();
    const blessingMap = Object.fromEntries(blessings.map(b => [b.id, { stacks: b.stacks, name: b.name, category: b.category, params: b.params, battleOnly: b.battleOnly }]));
    return {
      mode: 'SANDBOX',
      demo: state.demo,
      floor,
      layer,
      cycle,
      floorLoopSize,
      floorLimit,
      battlesPerFloor: num(sandbox.battlesPerFloor, 1),
      ticketsCost: ticketCost,
      roomType: room?.type || null,
      hasBattle: Boolean(room?.hasBattle),
      floorCoef,
      hpAtkDefCoef: floorCoef.hpAtkDefCoef,
      speedCoef: floorCoef.speedCoef,
      eliteMultiplier: num(cfg.pacing.eliteRules?.hpAtkDefMultiplier, 1.3),
      bossCoef: num(asArray(cfg.pacing.bossRules).find(r => r.isBoss)?.bossCoef, 2.6),
      blessingChoiceCount,
      eventChoiceCount,
      blessingsBattleOnly: sandbox.blessingsBattleOnly !== false,
      blessings,
      blessingMap,
      blessingChoices: clone(room?.blessingChoices || []),
      runEffects: clone(state.runEffects),
      playerHp: { ...state.playerHp },
      playerMpRestore: state.playerMpRestore,
      enemyBuild: room?.enemyBuild ? clone(room.enemyBuild) : null,
      enemyRoster: clone(room?.enemyRoster || []),
      enemyUnits: clone(room?.enemyUnits || []),
      aiAccuracy: room?.aiAccuracy ? clone(room.aiAccuracy) : null,
      bossPhases: room?.bossPhases ? clone(room.bossPhases) : null,
      dropsTable: floorCoef.drops
    };
  }

  return {
    get currentLayer() { return state.currentLayer; },
    get room() { return state.room; },
    state,
    nextRoom,
    resolveRoom,
    getDrops,
    getBlessings,
    getWaveConfig
  };
}
