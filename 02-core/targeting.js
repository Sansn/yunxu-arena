// 02-core/targeting.js — M09：4.2 行动与目标选择优先级
// 唯一权威：docs/00-需求原文.md §4.2 / §4.4 / §8、00-contracts/{ids,types,precedence}.md
// 纯 ESM，仅 import 00-contracts/*；禁止 Math.random / Date.now / IO。
//
// 优先级链（4.2）：防御解嘲 > 眩晕/冰封跳过 > 混乱代打 > 嘲讽锁定 > 常规选目标
// 返回值 { actor, skill, targetIds, skipped, skipReason }：
//   - actor / skill 为规范 ID 字符串（无技能时 skill=null）；
//   - skipped=true 仅表示行动被剥夺（stun / freeze / no_target），不获得行动 RP（4.6）；
//   - 防御为有效行动但不发起攻击：skipped=false, skill=null, targetIds=[], skipReason='defend'；
//   - 混乱代打为有效代打但不耗 MP、不触发被动与 RP：skipReason='confusion'。

import {
  UNIT_STATES,
  heroSkillId,
  petSkillId,
  adjacentUnitIds,
  stableGroupOrder
} from '../00-contracts/ids.js';
import { emitEvent } from '../00-contracts/types.js';

const STANDING = UNIT_STATES[0]; // 'STANDING'

/** 目标字段归一化（配置中文值与契约 ASCII 别名兼容） */
const NORMALIZED_TARGETS = Object.freeze({
  '敌单': 'enemySingle', 'enemySingle': 'enemySingle', 'enemy_single': 'enemySingle', 'singleEnemy': 'enemySingle',
  '敌全体': 'enemyAll', 'enemyAll': 'enemyAll', 'enemy_all': 'enemyAll', 'allEnemies': 'enemyAll',
  '友单': 'allySingle', 'allySingle': 'allySingle', 'ally_single': 'allySingle', 'singleAlly': 'allySingle',
  '友全体': 'allyAll', 'allyAll': 'allyAll', 'ally_all': 'allyAll', 'allAllies': 'allyAll',
  '自身': 'self', 'self': 'self',
  '主人': 'owner', 'owner': 'owner',
  '相邻': 'adjacent', 'adjacent': 'adjacent'
});
const ALL_GROUP_TARGETS = new Set(['enemyAll', 'allyAll']);

const COST_LABEL = Object.freeze({ mp: 'MP', spirit: '灵力', rp: 'RP' });

/** cfg 索引缓存（仅按规范 ID 直接 get，不遍历键序） */
const skillIndexCache = new WeakMap();

function asArray(v) {
  return Array.isArray(v) ? v : [];
}

function collectSkills(cfg) {
  const out = [];
  if (Array.isArray(cfg)) return cfg;
  if (!cfg || typeof cfg !== 'object') return out;
  const buckets = [
    cfg['hero-skills'], cfg['pet-skills'], cfg.skills,
    cfg.heroSkills, cfg.petSkills, cfg.hero_skills, cfg.pet_skills
  ];
  for (const b of buckets) {
    if (Array.isArray(b)) out.push(...b);
    else if (b && typeof b === 'object') {
      if (b.id || b.skillId) out.push(b);
      else for (const v of Object.values(b)) if (v && typeof v === 'object' && (v.id || v.skillId)) out.push(v);
    }
  }
  return out;
}

function getSkillIndex(cfg) {
  if (!cfg || typeof cfg !== 'object') return new Map();
  let idx = skillIndexCache.get(cfg);
  if (!idx) {
    idx = new Map();
    for (const s of collectSkills(cfg)) {
      const id = s && (s.id || s.skillId || s.key);
      if (id != null) idx.set(id, s);
    }
    skillIndexCache.set(cfg, idx);
  }
  return idx;
}

function getSkillDef(cfg, id) {
  if (id == null) return null;
  return getSkillIndex(cfg).get(id) || null;
}

export const HERO_BASIC_ATTACK_ID = 'basic_hero';
export const PET_BASIC_ATTACK_ID = 'pet_common_01';

function basicAttackId(actor) {
  return actor.kind === 'PET' ? PET_BASIC_ATTACK_ID : HERO_BASIC_ATTACK_ID;
}

function isBasicAttackId(actor, id) {
  return id === basicAttackId(actor);
}

/** 3.3 31 技能池中「调息」为辅助技能，普攻独立为 basic_hero（100% 对应攻击、必中、0 消耗）；灵宠普攻为灵爪击 */
export function basicAttackSkill(actor, cfg) {
  const id = basicAttackId(actor);
  if (actor.kind === 'PET') {
    const found = getSkillDef(cfg, id);
    if (found && isEnemySingleSpec(found)) return found;
  }
  return {
    id,
    name: actor.kind === 'PET' ? '灵爪击' : '门派普攻',
    side: actor.kind === 'PET' ? 'pet' : 'hero',
    type: '普攻',
    target: '敌单',
    cost: 0,
    costType: actor.kind === 'PET' ? 'spirit' : 'mp',
    multiplier: 1,
    hits: 1,
    guaranteedHit: true,
    isPassive: false,
    activeCast: true
  };
}

function isEnemySingleSpec(skill) {
  return (NORMALIZED_TARGETS[skill?.target] || NORMALIZED_TARGETS[skill?.targetType]) === 'enemySingle';
}

function effectiveTarget(actor, skill) {
  if (!skill) return null;
  if (isBasicAttackId(actor, skill.id || skill.skillId)) return 'enemySingle';
  return NORMALIZED_TARGETS[skill.target] || NORMALIZED_TARGETS[skill.targetType] || null;
}

function isStanding(u) {
  return Boolean(u && u.status === STANDING && (u.hp == null || u.hp > 0));
}

function hasActiveStatus(unit, statusId) {
  return asArray(unit?.statuses).some(s =>
    s && s.statusId === statusId && (s.turns == null || s.turns > 0));
}

function getActor(state, actor) {
  if (actor && typeof actor === 'object') return actor;
  const units = asArray(state?.units);
  return units.find(u => u.id === actor) || null;
}

function ownerOf(actor) {
  if (actor.ownerId) return actor.ownerId;
  if (actor.kind === 'PET' && Number(actor.groupIndex) >= 5) {
    return `${actor.side}${Number(actor.groupIndex) - 5}`;
  }
  return null;
}

/** 通过唯一事件构造器公示 LOG（5.1 实时日志与回放同源） */
function logTargeting(state, payload, extra = {}) {
  if (!state || !Array.isArray(state.log)) return;
  if (typeof state.eventSeq !== 'number') state.eventSeq = 0;
  if (typeof state.stateVersion !== 'number') state.stateVersion = 0;
  emitEvent(state, 'LOG', { category: 'TARGETING', ...payload }, extra);
}

function makeResult(actorId, skill, targetIds, skipped, skipReason) {
  const id = typeof skill === 'string' ? skill : (skill?.id || skill?.skillId || null);
  return {
    actor: actorId,
    skill: id,
    targetIds: Array.isArray(targetIds) ? [...targetIds] : [],
    skipped: Boolean(skipped),
    skipReason: skipReason || null
  };
}

function checkCastable(actor, skill) {
  if (!skill) return { ok: false, reason: '技能不存在' };
  if (skill.isPassive === true || skill.activeCast === false || skill.type === '被动') {
    return { ok: false, reason: '被动技能不可主动释放' };
  }
  if (skill.perBattleLimit != null &&
      Number(actor.skillUses?.[skill.id || skill.skillId] || 0) >= Number(skill.perBattleLimit)) {
    return { ok: false, reason: '技能每局次数已用尽' };
  }
  if (skill.requiresChargingStacks && Number(actor.chargingStacks || 0) < 1) {
    return { ok: false, reason: '蓄势层数不足' };
  }
  const costType = skill.costType || (actor.kind === 'PET' ? 'spirit' : 'mp');
  const cost = Number(skill.cost || 0);
  if (cost > 0) {
    const current = costType === 'rp' ? actor.rp : costType === 'spirit' ? actor.spirit : actor.mp;
    if (!(Number(current) >= cost)) {
      return { ok: false, reason: `${COST_LABEL[costType] || costType}不足` };
    }
  }
  return { ok: true, reason: null };
}

function fallbackBasic(actor, cfg, state, fromSkillId, reason) {
  const basic = basicAttackSkill(actor, cfg);
  logTargeting(state, {
    reason: 'SKILL_FALLBACK',
    actorId: actor.id,
    skillId: fromSkillId || null,
    fallbackSkillId: basic.id,
    detail: reason,
    text: `${actor.name || actor.id}：${reason}，回退普攻 ${basic.id}（4.2）`
  }, { actorId: actor.id });
  return basic;
}

/**
 * 合法目标：仅 STANDING 单位；遍历按 00-contracts/ids.js 编组序号升序。
 * 「相邻单位」= 编组序号 ±1 的存活单位，无存活者不再向外寻找（§8 / adjacentUnitIds）。
 */
export function legalTargets(state, actor, skill, cfg) {
  const unit = getActor(state, actor);
  if (!unit || !isStanding(unit)) return [];
  const units = stableGroupOrder(asArray(state?.units));
  const spec = skill ? effectiveTarget(unit, skill) : 'enemySingle';
  if (!spec) return [];

  const pick = list => list.filter(isStanding).map(u => u.id);
  switch (spec) {
    case 'enemySingle':
    case 'enemyAll':
      return pick(units.filter(u => u.side !== unit.side));
    case 'allySingle':
    case 'allyAll':
      return pick(units.filter(u => u.side === unit.side));
    case 'self':
      return isStanding(unit) ? [unit.id] : [];
    case 'owner': {
      const id = ownerOf(unit);
      const owner = id ? units.find(u => u.id === id) : null;
      return isStanding(owner) ? [owner.id] : [];
    }
    case 'adjacent':
      return adjacentUnitIds(state, unit.id);
    default:
      return [];
  }
}

/** 嘲讽锁定：在可行技能中选「最高伤害倍数」的敌方单体技能，无则回退普攻 */
function bestTauntSingleSkill(actor, cfg) {
  const order = asArray(actor.skillIds);
  const rank = new Map();
  order.forEach((id, i) => rank.set(id, i));
  const candidates = order.length > 0
    ? order.map(id => getSkillDef(cfg, id)).filter(Boolean)
    : collectSkills(cfg).filter(s =>
        (actor.kind === 'PET' && s.side === 'pet') || (actor.kind !== 'PET' && s.side === 'hero'));

  let best = null;
  let bestPower = -Infinity;
  let bestOrder = Infinity;
  for (const s of candidates) {
    if (effectiveTarget(actor, s) !== 'enemySingle') continue;
    if (!checkCastable(actor, s).ok) continue;
    const power = (Number(s.multiplier) || 0) * (Number(s.hits) || 1);
    const ord = rank.has(s.id) ? rank.get(s.id) : Infinity;
    if (power > bestPower || (power === bestPower && ord < bestOrder)) {
      best = s;
      bestPower = power;
      bestOrder = ord;
    }
  }
  return best;
}

function chooseDecisionSource(actor, command, aiCommand) {
  const match = c => c && typeof c === 'object' && (!c.actorId || c.actorId === actor.id);
  if (match(command)) return command;
  if (match(aiCommand)) return aiCommand;
  return null;
}

/** 4.2 两段式行动解析 */
export function resolveAction(state, actor, command, aiCommand, cfg, rng) {
  const unit = getActor(state, actor);
  if (!unit) {
    return makeResult(typeof actor === 'string' ? actor : null, null, [], true, 'no_actor');
  }
  const actorId = unit.id;

  // ===== 阶段 1：行动前置判定 =====
  // 1) 防御标记生效并解嘲：仅免目标锁定；守势 30%、+50% 双防、+10 RP 由 H03/H13 生效
  const isDefend = Boolean(unit.defendFlag || command?.type === 'DEFEND');
  if (isDefend) {
    const hadTaunt = Boolean(unit.tauntSource);
    unit.tauntSource = null;
    unit.tauntImmune = true;
    logTargeting(state, {
      reason: 'DEFEND_TAUNT_IMMUNE',
      actorId,
      hadTauntSource: hadTaunt,
      text: `${unit.name || actorId}：防御生效并解嘲，清除嘲讽目标锁定（仅免目标锁定，4.2）`
    }, { actorId });
  } else {
    unit.tauntImmune = false;
  }

  // 2) 眩晕/冰封跳过行动（与眩晕共存时眩晕优先）；防御不解眩晕/冰封/混乱本身
  if (hasActiveStatus(unit, 'stun')) {
    logTargeting(state, {
      reason: 'SKIP_STUN', actorId,
      text: `${unit.name || actorId}：眩晕，跳过行动、不进队列（4.4）`
    }, { actorId });
    return makeResult(actorId, null, [], true, 'stun');
  }
  if (hasActiveStatus(unit, 'freeze')) {
    logTargeting(state, {
      reason: 'SKIP_FREEZE', actorId,
      text: `${unit.name || actorId}：冰封，跳过行动、不进队列（4.4）`
    }, { actorId });
    return makeResult(actorId, null, [], true, 'freeze');
  }

  // 防御单位本回合不攻击、跳过锁定（仍为有效行动，由 H13 计行动 RP）
  if (isDefend) {
    return makeResult(actorId, null, [], false, 'defend');
  }

  // 3) 混乱代打：rng.roll('RNG_ACTION',1,{reason:'混乱代打'}) 选随机己方 STANDING 单体普攻
  //    不消耗 MP、不触发被动与 RP，结算后视为已行动
  if (hasActiveStatus(unit, 'confusion')) {
    const allies = stableGroupOrder(asArray(state?.units))
      .filter(u => u.side === unit.side && isStanding(u));
    if (allies.length === 0) {
      return makeResult(actorId, null, [], true, 'no_target');
    }
    const rolled = rng?.roll
      ? rng.roll('RNG_ACTION', 1, { reason: '混乱代打', actorId, round: state?.round ?? null })
      : { roll: 0 };
    const raw = Number(rolled?.roll);
    const ratio = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 1) : 0;
    const idx = Math.min(allies.length - 1, Math.floor(ratio * allies.length));
    const target = allies[idx];
    const skill = basicAttackSkill(unit, cfg);
    logTargeting(state, {
      reason: 'CONFUSION_SUBSTITUTE', actorId,
      roll: rolled?.roll ?? null, threshold: rolled?.threshold ?? 1,
      skillId: skill.id, targetId: target.id,
      text: `${unit.name || actorId}：混乱代打，随机攻击己方 ${target.id}（${skill.id}），不耗 MP、不触发被动与 RP（4.2/4.4）`
    }, { actorId, targetIds: [target.id] });
    return makeResult(actorId, skill, [target.id], false, 'confusion');
  }

  // ===== 阶段 2：目标选择 =====
  const cmd = chooseDecisionSource(unit, command, aiCommand);
  const wantedSkillId = cmd?.skillId || cmd?.skill || null;
  let desired = wantedSkillId ? getSkillDef(cfg, wantedSkillId) : null;
  if (!wantedSkillId) desired = basicAttackSkill(unit, cfg);

  // 技能不存在或 MP/灵力/RP 不足 → 回退普攻并在 LOG 公示
  let cast = desired ? checkCastable(unit, desired) : { ok: false, reason: '技能不存在' };
  let skill = desired;
  if (!cast.ok) {
    skill = fallbackBasic(unit, cfg, state, wantedSkillId, cast.reason);
  }

  // 4) 嘲讽锁定：仅约束敌方单体目标选择；群攻/AOE/DOT/自身/友方不受约束
  const src = unit.tauntSource ? asArray(state?.units).find(u => u.id === unit.tauntSource) : null;
  const tauntLocked = !unit.tauntImmune && isStanding(src) && src.side !== unit.side;
  if (tauntLocked && effectiveTarget(unit, skill) === 'enemySingle') {
    const lockedSkill = bestTauntSingleSkill(unit, cfg) || basicAttackSkill(unit, cfg);
    logTargeting(state, {
      reason: 'TAUNT_LOCK', actorId, tauntSource: src.id,
      skillId: lockedSkill.id, targetId: src.id,
      text: `${unit.name || actorId}：受嘲讽锁定，强制以单体技能 ${lockedSkill.id} 攻击 ${src.id}（无单体技能回退普攻，不约束群攻/AOE/DOT，4.2）`
    }, { actorId, targetIds: [src.id] });
    return makeResult(actorId, lockedSkill, [src.id], false, null);
  }

  // 5) 常规选目标：command.targetIds（PVP 玩家指令）或 aiCommand.targetIds（单人 AI）
  const legal = legalTargets(state, unit, skill, cfg);
  if (legal.length === 0) {
    return makeResult(actorId, skill.id, [], true, 'no_target');
  }
  const spec = effectiveTarget(unit, skill);
  let targets;
  if (ALL_GROUP_TARGETS.has(spec)) {
    // 群攻/AOE 覆盖全部合法目标
    targets = legal;
  } else {
    const wanted = asArray(cmd?.targetIds);
    const wantedSet = new Set(wanted);
    targets = legal.filter(id => wantedSet.has(id));
    if (targets.length > 1) targets = targets.slice(0, 1);
    if (targets.length === 0) targets = [legal[0]];
  }
  return makeResult(actorId, skill, targets, false, null);
}
