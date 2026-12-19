// M12 02-core/lifecycle.js — 4.6 资源边界 / 4.7 倒地负血胜负 / 3.4 蓄灵·灵契沉睡·献祭·续契
// 纯 ESM；只允许 import 00-contracts/*；禁止 Math.random / Date.now / I/O / 内核互 import。
import { UNIT_STATES, stableGroupOrder } from '../00-contracts/ids.js';
import { emitEvent } from '../00-contracts/types.js';

// 以下默认值仅在调用方未提供 cfg 时回退，正常路径全部取自 01-config/constants.json（配置驱动）。
const FALLBACK_RP = Object.freeze({
  actionGain: 15, softCap: 100, ultCost: 100, hardCap: 200, overflowCap: 200,
  overflowStepRp: 20, overflowStepBonus: 0.05, overflowBonusMax: 0.30, overflowPerRound: 0.05,
  hitPercentFactor: 100, hitCap: 75, hitGain: 10, shieldAbsorbGain: 0,
  defendActionGain: 15, defendGain: 10
});
const FALLBACK_PET = Object.freeze({
  softCap: 100, hardCap: 200, rageSymbiosisSyncRatio: 0.3,
  rageSymbiosisSyncRatioWithPassive: 0.36, rageSymbiosisChargeAmount: 20,
  rageSymbiosisPerBattleUses: 2, rageSymbiosisMinRp: 100
});
const FALLBACK_DOWNED = Object.freeze({
  sequence: [0.1, 0.15, 0.2, 0.25, 0.3], sequenceAfterRound5: 0.3,
  damageReduction: [0.7, 0.5, 0.3], deathLine: -0.5,
  reviveSeq: ['STANDING', 'DOWNED', 'DEAD', 'SEVERED', 'DORMANT']
});
const FALLBACK_BUTIANYU = Object.freeze({
  artifactId: 'butianyu', revivePct: 0.2, healPctPerRound: 0.1, healRounds: 3,
  usesPerBattle: 1, heroOnly: true, blocksWipe: true
});
const FALLBACK_RENEW = Object.freeze({
  tickPctMaxHp: 0.1, tickPctMaxMp: 0.1, tickThresholdPct: 0.3, maxSuccessfulTicks: 5,
  returnPctPerSuccessfulTick: 0.2, interruptReturnPctPerSuccessfulTick: 0.2,
  ownerDeathAutoInterruptReturnPctPerSuccessfulTick: 0.1
});
const FALLBACK_SACRIFICE = Object.freeze({ dormantRounds: 2, returnPctMaxHp: 0.5 });

const COOP_SYMBIOSIS = 'coop_04';
const PASSIVE_SHOURUI = 'pet_metal_06';
const MATRIX_ROW_BY_EVENT = Object.freeze({
  DIRECT: '技能直伤（命中）',
  SKILL: '技能直伤（命中）',
  DOT: 'DOT（藤毒/灼烧）',
  REACTION: '元素反应伤害',
  REFLECT: '反噬/反弹伤害',
  DOWNED_AUTO: '倒地自动负血递增',
  SELF_DAMAGE: '自损（燃血/焚心）'
});

// ---------- 配置读取 ----------
function section(cfg, key) {
  return cfg?.constants?.[key] ?? cfg?.[key] ?? {};
}
function num(v, fallback) {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}
function stateOf(ctxOrState) {
  return ctxOrState?.state ?? (Array.isArray(ctxOrState?.units) ? ctxOrState : ctxOrState?.state ?? null);
}
function targetOf(ctx) {
  return ctx?.target ?? ctx?.unit ?? null;
}
function actorOf(ctx) {
  return ctx?.actor ?? null;
}
function cfgOf(ctx, cfg) {
  return cfg ?? ctx?.config ?? ctx?.state?.config ?? {};
}
function flagsOf(state) {
  if (state?.flags && typeof state.flags === 'object') return state.flags;
  return null;
}

/** 通过 services.emit 公示；无 services 时回退到 types.js 的 emitEvent，保证纯函数可独立自测。 */
function emit(ctxOrState, type, payload = {}, extra = {}) {
  const services = ctxOrState?.services ?? ctxOrState?.state?.services ?? null;
  if (services && typeof services.emit === 'function') {
    return services.emit(type, payload, extra);
  }
  const state = stateOf(ctxOrState);
  if (state && Array.isArray(state.log) && typeof state.eventSeq === 'number') {
    return emitEvent(state, type, payload, extra);
  }
  return null;
}

function emitRp(ctxOrState, unit, amount, label, extra = {}) {
  if (!amount) return;
  emit(ctxOrState, 'RP_GAIN', {
    unitId: unit.id, amount, rp: unit.rp, source: label
  }, { actorId: extra.actorId ?? unit.id, targetIds: [unit.id] });
}

// ---------- 溢出满 200 保留回合（R7 口径，仅影响大招加成，与灵宠蓄势层无关） ----------
function holdKey(unit) { return `rpOverflowHold:${unit.id}`; }
function holdRoundKey(unit) { return `rpOverflowRound:${unit.id}`; }
function getHoldRounds(state, unit) {
  const flags = flagsOf(state);
  if (!flags) return num(unit?.skillUses?.rpOverflowHoldRounds, 0);
  return num(flags[holdKey(unit)], num(unit?.skillUses?.rpOverflowHoldRounds, 0));
}
function setHoldRounds(state, unit, value) {
  const flags = flagsOf(state);
  if (flags) {
    flags[holdKey(unit)] = value;
    flags[holdRoundKey(unit)] = -1;
  }
  if (unit?.skillUses) unit.skillUses.rpOverflowHoldRounds = value;
}
export function syncOverflowHold(state, unit, cfg) {
  const flags = flagsOf(state);
  if (!flags || !unit) return;
  const hard = num(section(cfg, 'rp').hardCap, FALLBACK_RP.hardCap);
  const last = num(flags[holdRoundKey(unit)], -1);
  const round = num(state.round, 0);
  if (unit.rp >= hard && round > last) {
    flags[holdKey(unit)] = getHoldRounds(state, unit) + 1;
    flags[holdRoundKey(unit)] = round;
    if (unit.skillUses) unit.skillUses.rpOverflowHoldRounds = flags[holdKey(unit)];
  } else if (unit.rp < hard) {
    // 未满 200 时不再累计保留回合；只有释放大招（castUltimate）显式清零保留计数
    flags[holdRoundKey(unit)] = round;
  }
}

// ---------- 3.4 怒气共生 ----------
function coopIdOf(pet, state) {
  if (!pet) return null;
  if (pet.coopId) return pet.coopId;
  if (pet.coop) return pet.coop;
  const flags = flagsOf(state);
  if (flags) {
    if (flags.coops?.[pet.id]) return flags.coops[pet.id];
    if (flags[`coop:${pet.id}`]) return flags[`coop:${pet.id}`];
  }
  const snap = state?.buildSnapshots?.[pet.id];
  return snap?.coopId ?? snap?.coop ?? null;
}
function ownerOfPet(pet, state) {
  if (!pet || !state || pet.kind !== 'PET') return null;
  const ownerId = `${pet.side}${Number(pet.groupIndex) - 5}`;
  return state.units.find(u => u.id === ownerId) ?? null;
}
function symbiosisPetOf(hero, state) {
  if (!hero || hero.kind !== 'HERO' || !state) return null;
  const petId = `${hero.side}${Number(hero.groupIndex) + 5}`;
  const pet = state.units.find(u => u.id === petId);
  if (!pet || pet.status !== 'STANDING') return null;
  if (coopIdOf(pet, state) !== COOP_SYMBIOSIS) return null;
  return pet;
}
function chargeUsesOf(pet) {
  return num(pet?.skillUses?.['coop_04_charge'], 0);
}
/** 灵宠满 RP（≥100）为主人充能 20，每局 2 次后自身清零；不再反向同步，避免递归。 */
function trySymbiosisCharge(pet, state, cfg) {
  if (!pet || pet.status !== 'STANDING' || !state) return 0;
  if (coopIdOf(pet, state) !== COOP_SYMBIOSIS) return 0;
  const dog = section(cfg, 'rp').petCapDogma ?? {};
  const threshold = num(dog.rageSymbiosisMinRp, FALLBACK_PET.rageSymbiosisMinRp);
  const amount = num(dog.rageSymbiosisChargeAmount, FALLBACK_PET.rageSymbiosisChargeAmount);
  const maxUses = num(dog.rageSymbiosisPerBattleUses, FALLBACK_PET.rageSymbiosisPerBattleUses);
  if (pet.rp < threshold || chargeUsesOf(pet) >= maxUses) return 0;
  const owner = ownerOfPet(pet, state);
  if (!owner || owner.status !== 'STANDING') return 0;
  const hard = num(section(cfg, 'rp').hardCap, FALLBACK_RP.hardCap);
  const before = owner.rp;
  owner.rp = Math.min(before + amount, Math.min(hard, num(owner.maxRp, hard)));
  const gained = owner.rp - before;
  pet.rp = 0;
  if (!pet.skillUses) pet.skillUses = {};
  pet.skillUses['coop_04_charge'] = chargeUsesOf(pet) + 1;
  emitRp({ state }, owner, gained, '怒气共生充能', { actorId: pet.id });
  emitRp({ state }, pet, 0, '怒气共生充能后清零');
  emit({ state }, 'LOG', {
    source: '怒气共生', petId: pet.id, ownerId: owner.id, amount: gained,
    uses: pet.skillUses['coop_04_charge'], petRp: pet.rp
  }, { actorId: pet.id, targetIds: [owner.id] });
  return gained;
}
/** 主人获 RP 时灵宠同步获 30%（「守锐」被动 36%），同步增益上限为灵宠 softCap 100。 */
function syncRageSymbiosis(hero, gained, state, cfg) {
  if (!gained || !hero || hero.kind !== 'HERO' || !state) return 0;
  const pet = symbiosisPetOf(hero, state);
  if (!pet) return 0;
  const dog = section(cfg, 'rp').petCapDogma ?? {};
  const hasShourui = Array.isArray(pet.skillIds) && pet.skillIds.includes(PASSIVE_SHOURUI);
  const ratio = num(hasShourui
    ? dog.rageSymbiosisSyncRatioWithPassive
    : dog.rageSymbiosisSyncRatio, hasShourui
    ? FALLBACK_PET.rageSymbiosisSyncRatioWithPassive
    : FALLBACK_PET.rageSymbiosisSyncRatio);
  const petSoft = num(dog.softCap, FALLBACK_PET.softCap);
  const before = pet.rp;
  const raw = gained * ratio;
  pet.rp = Math.min(before + raw, petSoft, num(pet.maxRp, petSoft));
  const delta = pet.rp - before;
  if (delta > 0) emitRp({ state }, pet, delta, '怒气共生同步', { actorId: hero.id });
  return delta;
}

// ---------- 4.6 RP 核心边界 ----------
function gainOutOfAction(unit, amount, cfg, state = null, opts = {}) {
  const rpCfg = section(cfg, 'rp');
  const hard = num(rpCfg.hardCap, FALLBACK_RP.hardCap);
  const cap = Math.min(hard, num(unit.maxRp, hard));
  const before = unit.rp;
  unit.rp = Math.max(0, Math.min(before + amount, cap));
  syncOverflowHold(state, unit, cfg);
  const gained = unit.rp - before;
  if (gained !== 0 && opts.emit !== false) {
    emitRp({ state }, unit, gained, opts.label ?? '行动外 RP');
  }
  if (opts.sync !== false && unit.kind === 'HERO') {
    syncRageSymbiosis(unit, gained, state, cfg);
  }
  return unit.rp;
}

/**
 * 完成行动 +15；≥100 不再增加（95→100 截尾，105→105）；混乱代打 0 不计。
 * 可选第三参 state 用于怒气共生同步与公示，不影响 (unit,cfg) 契约。
 */
export function gainFromAction(unit, cfg, state = null) {
  const rpCfg = section(cfg, 'rp');
  const gain = num(unit?.kind === 'HERO' ? rpCfg.defendActionGain : rpCfg.actionGain,
    FALLBACK_RP.actionGain);
  const soft = num(rpCfg.softCap, FALLBACK_RP.softCap);
  const hard = num(rpCfg.hardCap, FALLBACK_RP.hardCap);
  if (!unit) return 0;
  const before = unit.rp;
  if (before >= soft) {
    syncOverflowHold(state, unit, cfg);
    return before;
  }
  unit.rp = Math.min(before + gain, soft, Math.min(hard, num(unit.maxRp, hard)));
  syncOverflowHold(state, unit, cfg);
  const delta = unit.rp - before;
  emitRp({ state, services: state?.services }, unit, delta, unit.defendFlag
    ? '防御行动 +15' : '行动 +15');
  if (unit.kind === 'HERO') syncRageSymbiosis(unit, delta, state, cfg);
  else if (unit.kind === 'PET') trySymbiosisCharge(unit, state, cfg);
  return unit.rp;
}

/**
 * 受击 RP =（本次实际扣除生命值 / 最大生命值）×100，单次上限 +75，硬上限 200；
 * 仅此部分可溢出；防御态受击额外 +10；护盾吸收部分由 applyHpDelta 排除在 amount 之外。
 */
export function gainFromDamage(unit, amount, cfg, state = null, meta = {}) {
  if (!unit || !amount || amount <= 0) return unit?.rp ?? 0;
  const rpCfg = section(cfg, 'rp');
  const factor = num(rpCfg.hitPercentFactor, FALLBACK_RP.hitPercentFactor);
  const hitCap = num(rpCfg.hitCap, FALLBACK_RP.hitCap);
  const hard = num(rpCfg.hardCap, FALLBACK_RP.hardCap);
  const maxHp = num(unit.maxHp, 1);
  const pct = amount / maxHp;
  let gain = Math.min(Math.max(0, pct * factor), hitCap);
  if (unit.defendFlag && meta.defendBonus !== false) {
    gain += num(rpCfg.defendGain, FALLBACK_RP.defendGain);
  }
  const before = unit.rp;
  unit.rp = Math.min(before + gain, Math.min(hard, num(unit.maxRp, hard)));
  syncOverflowHold(state, unit, cfg);
  const delta = unit.rp - before;
  emitRp({ state, services: state?.services ?? meta.services }, unit, delta,
    meta.noHitRp ? '行动外 RP' : '受击 +' + Number(gain.toFixed(6)), meta.extra);
  if (unit.kind === 'HERO') syncRageSymbiosis(unit, delta, state, cfg);
  else if (unit.kind === 'PET') trySymbiosisCharge(unit, state, cfg);
  return unit.rp;
}

/**
 * 大招：满 100 RP 释放，固定消耗 100、溢出结转不清零；
 * 溢出每 20 RP +5%，满 200 后每保留 1 回合再 +5%，合计上限 +30%（R7：释放后保留回合数清零）。
 */
export function castUltimate(ctx) {
  const actor = actorOf(ctx);
  const cfg = cfgOf(ctx);
  const state = stateOf(ctx);
  const rpCfg = section(cfg, 'rp');
  const cost = num(rpCfg.ultCost, FALLBACK_RP.ultCost);
  if (!actor || actor.rp < cost) {
    return { ok: false, overflow: 0 };
  }
  const overflow = actor.rp - cost;
  actor.rp = overflow;
  const step = num(rpCfg.overflowStepRp, FALLBACK_RP.overflowStepRp);
  const stepBonus = num(rpCfg.overflowStepBonus, FALLBACK_RP.overflowStepBonus);
  const maxBonus = num(rpCfg.overflowBonusMax, FALLBACK_RP.overflowBonusMax);
  const perRound = num(rpCfg.overflowPerRound, FALLBACK_RP.overflowPerRound);
  const holdRounds = getHoldRounds(state, actor);
  const overflowBonus = Math.min(Math.floor(overflow / step) * stepBonus, maxBonus);
  const holdBonus = Math.min(holdRounds * perRound, Math.max(0, maxBonus - overflowBonus));
  const bonus = Math.min(overflowBonus + holdBonus, maxBonus);
  setHoldRounds(state, actor, 0);
  if (ctx?.meta && typeof ctx.meta === 'object') {
    ctx.meta.ultimateBonus = bonus;
    ctx.meta.ultimateOverflow = overflow;
    ctx.meta.ultimateOverflowHoldRounds = holdRounds;
  }
  emit(ctx, 'LOG', {
    source: '大招溢出', actorId: actor.id, cost, overflow, overflowBonus,
    holdRounds, holdBonus, bonus, rpAfter: actor.rp
  }, { actorId: actor.id, targetIds: [actor.id] });
  return { ok: true, overflow };
}

// ---------- 4.3 护盾交互矩阵（不 import M10/M11） ----------
function shieldMatrixRow(cfg, eventType) {
  const matrix = section(cfg, 'combat').shieldMatrix ?? [];
  const name = MATRIX_ROW_BY_EVENT[eventType] ?? MATRIX_ROW_BY_EVENT.DIRECT;
  const row = matrix.find(r => r.event === name);
  if (row) {
    return {
      absorb: row.absorb === true,
      hitRp: row.hitRp !== false,
      reflect: row.reflect === true,
      name
    };
  }
  const noAbsorb = eventType === 'DOWNED_AUTO' || eventType === 'SELF_DAMAGE';
  return {
    absorb: !noAbsorb,
    hitRp: !(noAbsorb || eventType === 'DOT' || eventType === 'REACTION'),
    reflect: eventType === 'DIRECT' || eventType === 'REFLECT',
    name
  };
}
function resolveShield(ctx, target, rawAmount, meta, cfg, row) {
  const services = ctx?.services;
  const shield = target.shield;
  if (!shield || !row.absorb || meta.bypassShield === true || rawAmount <= 0) {
    return { absorbed: 0, hpLoss: rawAmount, broken: false };
  }
  // 羁绊「大地庇护」：仅阻挡外部伤害造成的负血加深，不阻挡 DOT/反应/倒地自动递增/自损
  if (shield.externalOnly && !['DIRECT', 'SKILL', 'REFLECT'].includes(meta.eventType ?? 'DIRECT')) {
    return { absorbed: 0, hpLoss: rawAmount, broken: false };
  }
  if (services && typeof services.shieldInteraction === 'function') {
    const res = services.shieldInteraction(meta.eventType ?? 'DIRECT', shield, rawAmount);
    const absorbed = Math.min(num(res?.absorbed, 0), rawAmount);
    if (shield) shield.amount = Math.max(0, num(shield.amount, 0) - absorbed);
    return { absorbed, hpLoss: Math.max(0, rawAmount - absorbed), broken: shield.amount <= 0 };
  }
  const absorbed = Math.min(Math.max(0, num(shield.amount, 0)), rawAmount);
  shield.amount = Math.max(0, num(shield.amount, 0) - absorbed);
  return { absorbed, hpLoss: rawAmount - absorbed, broken: shield.amount <= 0 };
}
function downedDamageReduction(unit, cfg) {
  const dr = section(cfg, 'downed').damageReduction ?? FALLBACK_DOWNED.damageReduction;
  const idx = Math.min(Math.max(num(unit.downedGain, 0), 0), dr.length - 1);
  return num(dr[idx], FALLBACK_DOWNED.damageReduction[2]);
}

/**
 * 统一气血变动入口。delta>0 治疗、delta<0 伤害。
 * 返回 { hpDelta, absorbed, rpGain }：hpDelta 为实际气血变化（负值为扣血）。
 * 护盾吸收部分不产受击 RP；DOT/元素反应/倒地自动负血递增/自损不产受击 RP。
 */
export function applyHpDelta(ctx, delta, meta = {}) {
  const target = targetOf(ctx);
  if (!target || !delta) return { hpDelta: 0, absorbed: 0, rpGain: 0 };
  const cfg = cfgOf(ctx);
  const state = stateOf(ctx);
  const downCfg = section(cfg, 'downed');
  const eventType = meta.eventType ?? meta.type ?? 'DIRECT';
  const row = shieldMatrixRow(cfg, eventType);
  const hpBefore = target.hp;
  const rpBefore = target.rp;
  let absorbed = 0;
  let hpDelta = 0;
  let rpGain = 0;

  if (delta < 0) {
    let rawDamage = -delta;
    // 承伤链接（由 PRE_DAMAGE / ON_HP_LOSS 的 LIFELINK 登记）：
    // (1) 灵宠「护主」：主人受单体攻击时由灵宠分担 share 比例伤害（每回合 1 次）
    // (2) 羁绊「藤萝共生」：灵宠受击时主人转移自身当前气血 10% 为灵宠承伤（每回合 1 次）
    if (eventType === 'DIRECT' && meta.coverDone !== true) {
      const flagsC = flagsOf(state);
      const roundNow = num(state?.round, 0);
      if (target.kind === 'HERO' && flagsC) {
        const rec = flagsC.lifelink?.[target.id];
        const usedKey = `lifelinkCoverRound:${target.id}`;
        if (rec && rec.mode === 'cover' && rec.petId && rawDamage > 0
          && num(flagsC[usedKey], -1) !== roundNow) {
          const pet = (state.units || []).find(u => u.id === rec.petId);
          if (pet && pet !== target && pet.status === 'STANDING') {
            const share = Math.min(1, Math.max(0, num(rec.share, 0.5)));
            const coverAmt = Math.round(rawDamage * share);
            if (coverAmt > 0) {
              rawDamage -= coverAmt;
              flagsC[usedKey] = roundNow;
              applyHpDelta(
                { ...ctx, target: pet, meta: { eventType: 'DIRECT', coverDone: true, source: '护主' } },
                -coverAmt,
                { eventType: 'DIRECT', coverDone: true, source: '护主' }
              );
            }
          }
          delete flagsC.lifelink[target.id];
        }
      }
      if (target.kind === 'PET' && flagsC) {
        const rec = flagsC.lifelink?.[`pet:${target.id}`];
        const usedKey = `lifelinkPetCoverRound:${target.id}`;
        if (rec && rec.mode === 'bondCover' && rawDamage > 0 && num(flagsC[usedKey], -1) !== roundNow) {
          const hero = (state.units || []).find(u => u.id === rec.heroId);
          if (hero && hero !== target && hero.status === 'STANDING' && num(hero.hp, 0) > 0) {
            const pay = Math.min(rawDamage, Math.round(num(hero.hp, 0) * num(rec.shareCurrentHp, 0.1)));
            if (pay > 0) {
              rawDamage -= pay;
              flagsC[usedKey] = roundNow;
              applyHpDelta(
                { ...ctx, target: hero, meta: { eventType: 'SELF_DAMAGE', source: '藤萝共生', lifelinkResolved: true } },
                -pay,
                { eventType: 'SELF_DAMAGE', source: '藤萝共生', noHitRp: true, noReflect: true }
              );
            }
          }
          delete flagsC.lifelink[`pet:${target.id}`];
        }
      }
    }
    // 倒地受伤害梯度减伤（第1回合 −70%、第2回合 −50%、第3回合起 −30%）
    if (target.status === 'DOWNED' && meta.downedReductionApplied !== true
      && meta.applyDownedReduction !== false && eventType !== 'DOWNED_AUTO'
      && eventType !== 'SELF_DAMAGE') {
      const reduction = downedDamageReduction(target, cfg);
      const minDamage = num(section(cfg, 'combat').minDamage, 1);
      rawDamage = Math.max(minDamage, Math.round(rawDamage * (1 - reduction)));
    }
    const s = resolveShield(ctx, target, rawDamage, meta, cfg, row);
    absorbed = s.absorbed;
    const hpLoss = s.hpLoss;
    target.hp = num(target.hp, 0) - hpLoss;
    hpDelta = hpLoss === 0 ? 0 : -hpLoss;
    if (s.broken && target.shield) {
      const brokenShield = target.shield;
      target.shield = null;
      const f = flagsOf(state);
      if (f) f.shieldBroken = 1;
      if (!target.flags || typeof target.flags !== 'object') target.flags = {};
      target.flags.shieldBroken = 1;
      emit(ctx, 'SHIELD', { unitId: target.id, broken: true, absorbed, sourceId: brokenShield.sourceId ?? null },
        { actorId: actorOf(ctx)?.id ?? target.id, targetIds: [target.id] });
    } else if (absorbed > 0) {
      emit(ctx, 'SHIELD', { unitId: target.id, broken: false, absorbed, remaining: target.shield?.amount ?? 0 },
        { actorId: actorOf(ctx)?.id ?? target.id, targetIds: [target.id] });
    }
    // 负血累计与阵亡/断绝转换
    if (target.hp < 0) target.negativeHp = -target.hp;
    else target.negativeHp = 0;
    // 协战「魂链共损」：一方出现溢出伤害（气血 <0）时，另一方承担 share 比例的过量伤害
    if (target.hp < 0 && meta.lifelinkResolved !== true) {
      const flags = flagsOf(state);
      const links = flags?.lifelinkOverflow;
      if (links && typeof links === 'object') {
        let other = null;
        let share = 0;
        const rec = links[target.id];
        if (rec && rec.petId) {
          other = (state?.units || []).find(u => u.id === rec.petId) || null;
          share = num(rec.share, 0.3);
        } else {
          for (const [ownerId, r] of Object.entries(links)) {
            if (r && r.petId === target.id) {
              other = (state?.units || []).find(u => u.id === ownerId) || null;
              share = num(r.share, 0.3);
              break;
            }
          }
        }
        const overflow = -target.hp;
        if (other && other !== target && other.status === 'STANDING' && overflow > 0 && share > 0) {
          const key = `lifelinkOverflowRound:${target.id}`;
          if (num(flags[key], -1) !== num(state?.round, 0)) {
            flags[key] = num(state?.round, 0);
            applyHpDelta(
              { ...ctx, target: other, meta: { eventType: 'REACTION', lifelinkResolved: true, noReflect: true, source: 'LIFELINK' } },
              -(overflow * share),
              { eventType: 'REACTION', lifelinkResolved: true, noHitRp: true, source: 'LIFELINK' }
            );
          }
        }
      }
    }
    if (target.kind === 'PET' && target.hp <= 0 && target.status === 'STANDING') {
      transitionState(state, target, 'SEVERED');
    } else if (target.kind === 'HERO') {
      if (target.hp <= 0 && target.status === 'STANDING') {
        transitionState(state, target, 'DOWNED');
      }
      const deathLine = num(downCfg.deathLine, FALLBACK_DOWNED.deathLine);
      if (target.status === 'DOWNED' && target.hp / num(target.maxHp, 1) <= deathLine) {
        transitionState(state, target, 'DEAD');
      }
    }
    // 受击 RP：仅实际掉血部分且矩阵允许时产生
    const allowRp = (row.hitRp || meta.hitRp === true) && meta.noHitRp !== true
      && meta.bypassShield !== true && eventType !== 'DOWNED_AUTO' && eventType !== 'SELF_DAMAGE';
    if (allowRp && hpLoss > 0) {
      const before = target.rp;
      gainFromDamage(target, hpLoss, cfg, state, { defendBonus: meta.defendBonus, extra: meta.extra });
      rpGain = target.rp - before;
    } else if (absorbed > 0 && hpLoss === 0) {
      emit(ctx, 'LOG', {
        source: '护盾吸收', unitId: target.id, absorbed, hpLoss: 0, rpGain: 0,
        desc: '不掉血、不产 RP'
      }, { actorId: actorOf(ctx)?.id ?? target.id, targetIds: [target.id] });
    }
  } else {
    // 治疗：普通治疗不拉负血；扶起/复苏类按 meta.revivePct 处理
    const maxHp = num(target.maxHp, 1);
    if (meta.revivePct != null && (target.status === 'DOWNED' || target.status === 'SEVERED' || target.status === 'DORMANT')) {
      const ratio = num(meta.revivePct, 0);
      target.hp = Math.round(maxHp * ratio);
      target.negativeHp = 0;
      hpDelta = target.hp - hpBefore;
      transitionState(state, target, 'STANDING');
    } else if (target.status === 'STANDING') {
      target.hp = Math.min(maxHp, target.hp + delta);
      hpDelta = target.hp - hpBefore;
    }
  }
  syncOverflowHold(state, target, cfg);
  emit(ctx, delta < 0 ? 'DAMAGE' : 'HEAL', {
    unitId: target.id, eventType, hpBefore, hpAfter: target.hp, hpDelta,
    absorbed, hpLoss: delta < 0 && hpDelta !== 0 ? -hpDelta : 0, rpGain,
    negativeHp: target.negativeHp, status: target.status,
    source: meta.source ?? null
  }, { actorId: actorOf(ctx)?.id ?? target.id, targetIds: [target.id] });
  return { hpDelta, absorbed, rpGain };
}

// ---------- 4.7 补天玉检查（R13：倒地结算 → 补天玉检查 → 全灭判负） ----------
function findButianyuCandidate(sideUnits, butCfg) {
  const heroes = sideUnits.filter(u => u.kind === 'HERO');
  if (!heroes.length) return null;
  // 仅「最后站立人物倒地」：该方已无 STANDING 人物
  if (heroes.some(u => u.status === 'STANDING')) return null;
  const candidates = heroes
    .filter(u => u.status === 'DOWNED' && u.artifactId === butCfg.artifactId
      && num(u.artifactUses?.[butCfg.artifactId], 0) < butCfg.usesPerBattle)
    .sort((a, b) => (num(a.downedGain, 0) - num(b.downedGain, 0)) || (a.groupIndex - b.groupIndex));
  return candidates[0] ?? null;
}
/** 幂等：触发后置 artifactUses.butianyu，阻止全灭判负并挂 3 回合每回合 10% 回复。 */
function checkButianyu(state, cfg) {
  if (!state) return false;
  const butCfg = { ...FALLBACK_BUTIANYU, ...(section(cfg, 'downed').butianyuRevive ?? {}) };
  const flags = flagsOf(state);
  let anyTriggered = false;
  for (const side of ['A', 'B']) {
    // 每方各自结算：一方已触发不阻断另一方的补天玉（各角色每场 1 次，由 artifactUses 计数）
    if (flags && flags[`butianyuTriggered:${side}`]) continue;
    const sideUnits = stableGroupOrder(state.units.filter(u => u.side === side));
    const hero = findButianyuCandidate(sideUnits, butCfg);
    if (!hero) continue;
    hero.hp = Math.round(num(hero.maxHp, 1) * butCfg.revivePct);
    hero.negativeHp = 0;
    hero.downedGain = 0;
    if (!hero.artifactUses) hero.artifactUses = {};
    hero.artifactUses[butCfg.artifactId] = num(hero.artifactUses[butCfg.artifactId], 0) + 1;
    if (!hero.skillUses) hero.skillUses = {};
    hero.skillUses.butianyuRegenTurns = butCfg.healRounds;
    hero.status = 'STANDING';
    if (flags) {
      flags[`butianyuTriggered:${side}`] = true;
      flags.butianyuTriggered = true;
      flags.butianyuSide = side;
      flags.revived = side === 'A' ? 1 : 0;
    }
    emit({ state }, 'REVIVE', {
      unitId: hero.id, source: '补天玉', hp: hero.hp, hpRatio: butCfg.revivePct,
      healPctPerRound: butCfg.healPctPerRound, healRounds: butCfg.healRounds,
      blocksWipe: butCfg.blocksWipe
    }, { actorId: hero.id, targetIds: [hero.id] });
    anyTriggered = true;
  }
  return anyTriggered;
}

// ---------- 4.7 状态转换 5×5 矩阵 ----------
const VALID_TRANSITIONS = Object.freeze({
  STANDING: ['DOWNED', 'SEVERED', 'DORMANT'],
  DOWNED: ['STANDING', 'DEAD'],
  DEAD: [],
  SEVERED: ['STANDING'],
  DORMANT: ['STANDING', 'SEVERED']
});
function setStanding(unit, hp, reason, clearDebuffs = false) {
  unit.status = 'STANDING';
  unit.hp = Math.max(1, Math.round(hp));
  unit.negativeHp = 0;
  unit.downedGain = 0;
  if (clearDebuffs && Array.isArray(unit.statuses)) unit.statuses = [];
}
/**
 * 5 状态矩阵转换（行=源，列=目标）。非法转换返回 false 并公示 LOG。
 * DORMANT→SEVERED 按 4.7 矩阵解释为「主人阵亡→自动中断续契×10% 归队」（R14）。
 */
export function transitionState(state, unit, nextState) {
  if (!unit || !UNIT_STATES.includes(nextState)) return false;
  const from = unit.status;
  if (!VALID_TRANSITIONS[from]?.includes(nextState)) {
    emit({ state }, 'LOG', {
      source: '状态转换拒绝', unitId: unit?.id ?? null, from, to: nextState,
      desc: `4.7 状态矩阵禁止 ${from} → ${nextState}`
    }, { targetIds: unit ? [unit.id] : [] });
    return false;
  }
  const flags = flagsOf(state);
  const downCfg = section(state?.config ?? state?.waveConfig, 'downed');
  const renew = downCfg.renewal ?? {};
  const sacrifice = downCfg.sacrificeDormant ?? {};
  const butCfg = downCfg.butianyuRevive ?? {};
  let changed = false;

  if (from === 'STANDING' && nextState === 'DOWNED') {
    unit.status = 'DOWNED';
    unit.downedGain = 0;
    unit.negativeHp = Math.max(0, -num(unit.hp, 0));
    emit({ state }, 'DOWNED', { unitId: unit.id, hp: unit.hp, negativeHp: unit.negativeHp },
      { targetIds: [unit.id] });
    changed = true;
  } else if (from === 'STANDING' && nextState === 'SEVERED') {
    unit.hp = 0;
    unit.negativeHp = 0;
    unit.status = 'SEVERED';
    emit({ state }, 'SEVERED', { unitId: unit.id, desc: '灵宠气血归零，灵契断绝，不走负血' },
      { targetIds: [unit.id] });
    changed = true;
  } else if (from === 'STANDING' && nextState === 'DORMANT') {
    unit.status = 'DORMANT';
    unit.hp = 0;
    unit.negativeHp = 0;
    if (!unit.skillUses) unit.skillUses = {};
    unit.skillUses.dormantRounds = num(sacrifice.dormantRounds, FALLBACK_SACRIFICE.dormantRounds);
    emit({ state }, 'DORMANT', {
      unitId: unit.id, rounds: unit.skillUses.dormantRounds,
      isAlive: false, countsInWipe: true, triggersDeathrattle: false,
      desc: '献祭爆发→灵契沉睡；不触发任何亡语'
    }, { targetIds: [unit.id] });
    changed = true;
  } else if (from === 'DOWNED' && nextState === 'STANDING') {
    const pct = num(flags?.[`revivePct:${unit.id}`], undefined)
      ?? num(flags?.revivePct, num(butCfg.revivePct, FALLBACK_BUTIANYU.revivePct));
    setStanding(unit, num(unit.maxHp, 1) * pct, '扶起');
    if (flags) flags.revived = 1;
    emit({ state }, 'REVIVE', {
      unitId: unit.id, hpRatio: pct, hp: unit.hp,
      clearNegativeHp: true, desc: '复苏50%/补天玉20%+3回合10%/普通治疗30%/续契'
    }, { targetIds: [unit.id] });
    changed = true;
  } else if (from === 'DOWNED' && nextState === 'DEAD') {
    unit.status = 'DEAD';
    unit.negativeHp = Math.max(0, -num(unit.hp, 0));
    emit({ state }, 'DEAD', {
      unitId: unit.id, hp: unit.hp, negativeHp: unit.negativeHp, deathLine: num(downCfg.deathLine, -0.5)
    }, { targetIds: [unit.id] });
    changed = true;
  } else if (from === 'SEVERED' && nextState === 'STANDING') {
    const ticks = num(unit.skillUses?.renewalTicks, 0);
    const ratio = num(flags?.[`renewPct:${unit.id}`], ticks * num(renew.returnPctPerSuccessfulTick,
      FALLBACK_RENEW.returnPctPerSuccessfulTick));
    setStanding(unit, num(unit.maxHp, 1) * ratio, '燃血续契归队');
    if (flags) {
      delete flags[`renewalActive:${unit.id}`];
      delete flags[`renewPct:${unit.id}`];
      flags.revived = 1;
    }
    emit({ state }, 'REVIVE', {
      unitId: unit.id, hpRatio: ratio, hp: unit.hp, successfulTicks: ticks,
      desc: '燃血续契：已扣成功回合数 ×20% 最大气血归队'
    }, { targetIds: [unit.id] });
    changed = true;
  } else if (from === 'DORMANT' && nextState === 'STANDING') {
    const ratio = num(flags?.[`dormantReturnPct:${unit.id}`],
      num(sacrifice.returnPctMaxHp, FALLBACK_SACRIFICE.returnPctMaxHp));
    setStanding(unit, num(unit.maxHp, 1) * ratio, '灵契沉睡归队', true);
    if (!unit.skillUses) unit.skillUses = {};
    delete unit.skillUses.dormantRounds;
    if (flags) {
      delete flags[`dormantReturnPct:${unit.id}`];
      flags.revived = 1;
    }
    emit({ state }, 'REVIVE', {
      unitId: unit.id, hpRatio: ratio, hp: unit.hp, clearDebuffs: true,
      desc: '2回合后50%归队 / 中断续契×20% / 主人阵亡中断×10%'
    }, { targetIds: [unit.id] });
    changed = true;
  } else if (from === 'DORMANT' && nextState === 'SEVERED') {
    // R14 / 4.7 矩阵：主人阵亡→自动「中断续契」×10% 归队（不视为彻底退场）
    const ticks = num(unit.skillUses?.renewalTicks, 0);
    const ratio = num(flags?.[`dormantReturnPct:${unit.id}`],
      Math.max(ticks, 1) * num(renew.ownerDeathAutoInterruptReturnPctPerSuccessfulTick,
        FALLBACK_RENEW.ownerDeathAutoInterruptReturnPctPerSuccessfulTick));
    setStanding(unit, num(unit.maxHp, 1) * ratio, '主人阵亡自动中断续契', true);
    if (!unit.skillUses) unit.skillUses = {};
    delete unit.skillUses.dormantRounds;
    if (flags) flags.revived = 1;
    emit({ state }, 'REVIVE', {
      unitId: unit.id, hpRatio: ratio, hp: unit.hp, clearDebuffs: true,
      desc: '主人阵亡→自动中断续契，按已扣成功回合数 ×10% 归队'
    }, { targetIds: [unit.id] });
    changed = true;
  }
  return changed;
}

// ---------- 4.7 倒地自动负血递增 / 沉睡计时 / 续契扣血 / 补天玉后续回复 ----------
function tickRenewal(state, unit, cfg) {
  const flags = flagsOf(state);
  const renew = { ...FALLBACK_RENEW, ...(section(cfg, 'downed').renewal ?? {}) };
  const active = flags?.[`renewalActive:${unit.id}`] ?? unit.skillUses?.renewalActive;
  if (!active) return null;
  const owner = ownerOfPet(unit, state);
  if (!owner || owner.status !== 'STANDING') return null;
  if (owner.hp / num(owner.maxHp, 1) < renew.tickThresholdPct
    || owner.mp / num(owner.maxMp, 1) < renew.tickThresholdPct) {
    return { skipped: true, reason: '主人气血或法力低于30%，本回合不扣除、不计成功回合' };
  }
  const deltaHp = -(num(owner.maxHp, 1) * renew.tickPctMaxHp);
  const deltaMp = -(num(owner.maxMp, 1) * renew.tickPctMaxMp);
  applyHpDelta({ state, actor: owner, target: owner, meta: { eventType: 'SELF_DAMAGE', source: '燃血续契' } },
    deltaHp, { eventType: 'SELF_DAMAGE', source: '燃血续契' });
  owner.mp = Math.max(0, owner.mp + deltaMp);
  if (!unit.skillUses) unit.skillUses = {};
  unit.skillUses.renewalTicks = num(unit.skillUses.renewalTicks, 0) + 1;
  const ticks = unit.skillUses.renewalTicks;
  emit({ state }, 'STATUS_TICK', {
    unitId: unit.id, ownerId: owner.id, successfulTicks: ticks,
    hpCost: -deltaHp, mpCost: -deltaMp
  }, { actorId: owner.id, targetIds: [unit.id] });
  if (ticks >= renew.maxSuccessfulTicks) {
    if (flags) delete flags[`renewalActive:${unit.id}`];
    delete unit.skillUses.renewalActive;
    transitionState(state, unit, 'STANDING');
  }
  return { successfulTicks: ticks, status: unit.status };
}

/**
 * 倒地每回合自动负血增量与苏醒/阵亡判定；同时承载沉睡 2 回合计时、续契扣血与补天玉后续回复。
 * 倒地自动负血：10/15/20/25/30%（之后 30%），护盾不拦、不产 RP、不触发反噬。
 */
export function tickDownedRecovery(state, unit, cfg) {
  if (!state || !unit) return null;
  const downCfg = section(cfg ?? state?.config, 'downed');
  const sequence = downCfg.sequence ?? FALLBACK_DOWNED.sequence;
  const after = num(downCfg.sequenceAfterRound5, FALLBACK_DOWNED.sequenceAfterRound5);
  const deathLine = num(downCfg.deathLine, FALLBACK_DOWNED.deathLine);

  if (unit.status === 'DOWNED') {
    const idx = num(unit.downedGain, 0);
    const pct = num(sequence[idx], after);
    const delta = -(num(unit.maxHp, 1) * pct);
    const res = applyHpDelta(
      { state, target: unit, meta: { eventType: 'DOWNED_AUTO', source: '倒地自动负血递增' } },
      delta, { eventType: 'DOWNED_AUTO', bypassShield: true, noHitRp: true, source: '倒地自动负血递增' }
    );
    unit.downedGain = idx + 1;
    if (unit.hp / num(unit.maxHp, 1) <= deathLine && unit.status === 'DOWNED') {
      transitionState(state, unit, 'DEAD');
    }
    return { hpDelta: res.hpDelta, absorbed: 0, rpGain: 0, pct, downedGain: unit.downedGain, status: unit.status };
  }
  if (unit.status === 'DORMANT') {
    if (!unit.skillUses) unit.skillUses = {};
    if (unit.skillUses.dormantRounds == null) {
      unit.skillUses.dormantRounds = num(downCfg.sacrificeDormant?.dormantRounds,
        FALLBACK_SACRIFICE.dormantRounds);
    }
    unit.skillUses.dormantRounds -= 1;
    if (unit.skillUses.dormantRounds <= 0) {
      transitionState(state, unit, 'STANDING');
    } else {
      emit({ state }, 'DORMANT', {
        unitId: unit.id, roundsLeft: unit.skillUses.dormantRounds,
        desc: '灵契沉睡倒计时'
      }, { targetIds: [unit.id] });
    }
    return { dormantRoundsLeft: unit.skillUses.dormantRounds ?? 0, status: unit.status };
  }
  if (unit.status === 'SEVERED') {
    return tickRenewal(state, unit, cfg);
  }
  if (unit.status === 'STANDING') {
    const butCfg = downCfg.butianyuRevive ?? {};
    if (num(unit.skillUses?.butianyuRegenTurns, 0) > 0) {
      const heal = num(unit.maxHp, 1) * num(butCfg.healPctPerRound, FALLBACK_BUTIANYU.healPctPerRound);
      const res = applyHpDelta({ state, target: unit, meta: { eventType: 'HEAL', source: '补天玉回复' } },
        heal, { source: '补天玉回复' });
      unit.skillUses.butianyuRegenTurns -= 1;
      return { hpDelta: res.hpDelta, butianyuRegenTurns: unit.skillUses.butianyuRegenTurns };
    }
    if (unit.kind === 'PET') trySymbiosisCharge(unit, state, cfg);
  }
  return null;
}

// ---------- 4.7 全灭判负与 100 回合三级判定 ----------
function statusSets(cfg) {
  const fields = section(cfg, 'downed').statusFields ?? [];
  const isAlive = new Set(fields.filter(f => f.isAlive === true).map(f => f.status));
  const countsInWipe = new Set(fields.filter(f => f.countsInWipe === true).map(f => f.status));
  if (!isAlive.size) isAlive.add('STANDING');
  if (!countsInWipe.size) UNIT_STATES.forEach(s => countsInWipe.add(s));
  return { isAlive, countsInWipe };
}
function sideUnits(state, side) {
  return stableGroupOrder(state.units.filter(u => u.side === side));
}
function aliveUnitsOf(units, isAlive) {
  return units.filter(u => isAlive.has(u.status) && u.hp > 0);
}
function isSideWiped(units, countsInWipe) {
  return units.length > 0 && units.every(u => countsInWipe.has(u.status) && !(u.status === 'STANDING' && u.hp > 0));
}

/**
 * 严格按 R13：倒地结算 → 补天玉检查 → 全灭判负；再执行 100 回合三级判定。
 * 返回 'A' | 'B' | 'DRAW' | null；is_alive 与 counts_in_wipe 严格分离（Dormant 不计存活但计入全灭分母）。
 */
export function checkWipeAndRoundCap(state, cfg) {
  if (!state || !Array.isArray(state.units)) return null;
  const downCfg = section(cfg ?? state.config, 'downed');
  const { isAlive, countsInWipe } = statusSets(cfg ?? state.config);
  const unitsA = sideUnits(state, 'A');
  const unitsB = sideUnits(state, 'B');

  // R13 补天玉先于全灭判负
  checkButianyu(state, cfg ?? state.config);
  const wipedA = isSideWiped(unitsA, countsInWipe);
  const wipedB = isSideWiped(unitsB, countsInWipe);
  if (wipedA || wipedB) {
    const winner = wipedA && wipedB ? 'DRAW' : (wipedA ? 'B' : 'A');
    emit({ state }, 'LOG', {
      source: '全灭判负', winner, wipedA, wipedB,
      butianyuTriggered: !!flagsOf(state)?.butianyuTriggered
    }, {});
    return winner;
  }

  const roundCap = num(downCfg.roundCapJudgement?.roundCap, 100);
  if (num(state.round, 0) < roundCap) return null;

  const a = aliveUnitsOf(unitsA, isAlive);
  const b = aliveUnitsOf(unitsB, isAlive);
  let winner = 'DRAW';
  let step = 3;
  if (a.length !== b.length) {
    winner = a.length > b.length ? 'A' : 'B';
    step = 1;
  } else {
    const sumHpPct = list => list.reduce((acc, u) => acc + num(u.hp, 0) / num(u.maxHp, 1), 0);
    const pctA = sumHpPct(a);
    const pctB = sumHpPct(b);
    if (Math.abs(pctA - pctB) > 1e-9) {
      winner = pctA > pctB ? 'A' : 'B';
      step = 2;
    }
  }
  emit({ state }, 'LOG', {
    source: '100回合三级判定', winner, step,
    aliveCountA: a.length, aliveCountB: b.length,
    hpPctSumA: a.reduce((acc, u) => acc + num(u.hp, 0) / num(u.maxHp, 1), 0),
    hpPctSumB: b.reduce((acc, u) => acc + num(u.hp, 0) / num(u.maxHp, 1), 0),
    desc: ['存活单位数', '存活单位当前气血百分比之和', '平局'][step - 1]
  }, {});
  return winner;
}
