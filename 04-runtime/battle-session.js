// 04-runtime/battle-session.js — M16：唯一战斗编排者（单人/PVP 共用）
// 唯一权威：docs/00-需求原文.md §4.1–4.7 / §5.1 / §7.4、00-contracts/{hooks,types,ids,core-services,dsl-spec,runtime-api}.md
// 铁律：纯 ESM；只编排调用 M06–M14，禁止复制任何规则公式；禁 Math.random / Date.now / IO。
// 说明：M13 的 Hook 索引按全局收集且不含「持有者归属过滤」，为避免跨单位误触发规则，
//       18 个 Hook 点均按 hooks.md 严格顺序调用 dsl.runHook（以作用域上下文执行声明式条目），
//       权威数值与状态变更由 M08–M12 在对应 Hook 点通过 CoreServices 注入完成。
import { createBattleState, emitEvent } from '../00-contracts/types.js';
import { createContext, assertServices } from '../00-contracts/core-services.js';
import { stableGroupOrder } from '../00-contracts/ids.js';
import * as derive from '../02-core/derive.js';
import { createRngManager, deriveSeed } from '../02-core/rng.js';
import { startRound, buildActionQueue } from '../02-core/turn-order.js';
import { resolveAction, basicAttackSkill, HERO_BASIC_ATTACK_ID } from '../02-core/targeting.js';
import { calcDamage } from '../02-core/calc-damage.js';
import {
  rollStatusAttach, resolveReactions as resolveReactionsCore,
  freezeConvert, reflectDamage, tickStatuses
} from '../02-core/status-reactions.js';
import {
  gainFromAction as gainFromActionCore, gainFromDamage as gainFromDamageCore,
  applyHpDelta, castUltimate, tickDownedRecovery, checkWipeAndRoundCap, syncOverflowHold,
  transitionState
} from '../02-core/lifecycle.js';
import { createDslExecutor } from '../02-core/effect-dsl.js';

// M14 决策层：按 runtime-api.md 约定签名 decideCommand(state, actor, cfg, rng, difficulty)
// 若 M14 尚未交付，则降级为空指令（由 M09.resolveAction 裁定合法普攻/目标，零规则复制）
let decideCommand = null;
try {
  const ai = await import('../03-decision/ai.js');
  if (typeof ai?.decideCommand === 'function') decideCommand = ai.decideCommand;
} catch {
  decideCommand = null;
}

const HOOK_ORDER = Object.freeze([
  'ON_BATTLE_INIT', 'ON_ROUND_START', 'BUILD_ACTION_QUEUE', 'ON_COMMAND',
  'RESOLVE_TARGET', 'PRE_DAMAGE', 'CALC_DAMAGE', 'APPLY_SHIELD',
  'ON_HP_LOSS', 'ON_STATUS_ATTACH', 'ON_ELEMENT_REACTION', 'ON_FREEZE_CONVERT',
  'ON_REFLECT', 'ON_ACTION_DONE', 'ON_TURN_END', 'ON_DOWNED',
  'CHECK_WIN', 'ON_BATTLE_END'
]);
const POST_DAMAGE_HOOKS = Object.freeze(HOOK_ORDER.slice(7, 13));

const stableStringify = v => {
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${stableStringify(v[k])}`).join(',')}}`;
  }
  return JSON.stringify(v) ?? 'null';
};

/** 确定性状态摘要（FNV-1a 64，仅用于 Golden Replay 比对，非规则公式） */
function computeStateHash(state) {
  const parts = [state.battleId, state.seed, state.round, state.actionSeq,
    state.result?.winner ?? '', state.result?.endReason ?? ''];
  for (const u of stableGroupOrder(state.units || [])) {
    parts.push([
      u.id, u.hp, u.maxHp, u.mp, u.spirit, u.rp, u.speed, u.status,
      u.negativeHp, u.downedGain, u.guardSlot?.value ?? 0, u.shield?.amount ?? 0,
      stableStringify(u.statuses || []), stableStringify(u.marks || {}),
      stableStringify(u.skillUses || {}), stableStringify(u.artifactUses || {})
    ].join('|'));
  }
  let h = 0xcbf29ce484222325n;
  const mask = 0xffffffffffffffffn;
  const text = parts.join('\n');
  for (let i = 0; i < text.length; i++) {
    h ^= BigInt(text.charCodeAt(i));
    h = (h * 0x100000001b3n) & mask;
  }
  return h.toString(16).padStart(16, '0');
}

export class BattleSession {
  constructor({ cfg, buildA, buildB, masterSeed, battleId, mode = 'SINGLE',
    difficulty = '进阶', waveConfig = null, sideA = 'A', sideB = 'B' } = {}) {
    if (!cfg) throw new Error('BattleSession: cfg 必填');
    if (masterSeed === undefined || masterSeed === null) throw new Error('BattleSession: masterSeed 必填');
    this.cfg = cfg;
    this.buildA = buildA;
    this.buildB = buildB;
    this.masterSeed = masterSeed;
    this.battleId = battleId ?? 'battle-0';
    this.mode = mode;
    this.difficulty = difficulty;
    this.waveConfig = waveConfig;
    this.sideA = sideA;
    this.sideB = sideB;
    this.state = null;
    this.rng = createRngManager({ masterSeed: this.masterSeed, battleId: this.battleId });
    this.dsl = createDslExecutor({ cfg, rng: this.rng });
    this.hookCount = HOOK_ORDER.reduce((n, h) => n + (this.dsl.allHooks[h]?.length || 0), 0);
    this.decideCommand = decideCommand;
    this.services = assertServices(this._createServices());
    this._skillIndex = new Map();
    for (const s of [...(cfg['hero-skills'] || []), ...(cfg['pet-skills'] || [])]) {
      if (s?.id) this._skillIndex.set(s.id, s);
    }
    // 3.3 普攻不属于 31 技能池，独立注册保证必中且按对应攻击 100% 结算
    this._skillIndex.set(HERO_BASIC_ATTACK_ID, basicAttackSkill({ kind: 'HERO' }, cfg));
    this._pnpIndex = new Map();
    for (const p of (cfg.artifacts || [])) this._pnpIndex.set(p.id, p);
    this._pvpCommandQueue = [];
    this._interactSeq = 0;
  }

  _createServices() {
    const self = this;
    const fullCtx = ctx => ({
      ...(ctx || {}),
      state: self.state,
      rng: self.rng,
      config: self.cfg,
      services: self.services
    });
    return {
      calcDamage(ctx, dryRun = false) {
        const c = fullCtx(ctx);
        const raw = c.meta?.rawDamageOverride;
        // M11 的 DOT / 反应 / 反噬伤害经 CoreServices 转发：以 M10 dryRun 暴露的
        // 有效攻击力换算技能倍率后交 M10 实算（不复制任何伤害公式）
        if (raw != null && !dryRun) {
          const st = self.state;
          const isDot = Boolean(c.meta?.isDot || c.meta?.eventType === 'DOT');
          const prevMods = st?.flags?.pendingMods;
          const prevIsDot = st?.flags?.isDot;
          if (st?.flags && c.target && c.target.status === 'STANDING') {
            if (!st.flags.pendingMods || typeof st.flags.pendingMods !== 'object') st.flags.pendingMods = {};
            if (isDot) st.flags.isDot = 1;
            try {
              // DOT / 反应 / 反噬伤害的受击期修正（灵宠「厚土」DOT 减伤等）：与直伤同走 PRE_DAMAGE
              self._runHook('PRE_DAMAGE', {
                actor: c.actor || c.target, target: c.target,
                meta: { ...(c.meta || {}), isDot, eventType: c.meta?.eventType || (isDot ? 'DOT' : 'REACTION') }
              });
            } finally {
              if (isDot) { if (prevIsDot === undefined) delete st.flags.isDot; else st.flags.isDot = prevIsDot; }
            }
          }
          try {
            const dry = calcDamage(c, true);
            const hits = Math.max(1, Number(c.meta?.hits || 1));
            const multiplier = dry.effAtk > 0 ? Number(raw) / (dry.effAtk * hits) : 0;
            return calcDamage({
              ...c,
              meta: {
                ...c.meta,
                skill: {},
                multiplier,
                hits,
                forceHit: true,
                noCrit: true,
                elementMultiplier: c.meta?.ignoreElement !== false ? 1 : c.meta?.elementMultiplier,
                ignoreDefenseRatio: c.meta?.ignoreDefense ? 1 : c.meta?.ignoreDefenseRatio
              }
            }, false);
          } finally {
            if (st?.flags) {
              if (prevMods === undefined) delete st.flags.pendingMods;
              else st.flags.pendingMods = prevMods;
            }
          }
        }
        return calcDamage(c, dryRun);
      },
      applyDamage(ctx, amount, meta = {}) {
        return applyHpDelta(fullCtx(ctx), -Math.abs(Number(amount) || 0), meta);
      },
      attachStatus(ctx, statusId, stacks, turns, meta = {}) {
        const c = fullCtx(ctx);
        if (!c.target || !statusId) return null;
        const ok = rollStatusAttach(c, statusId, meta.chance ?? 1, {
          stacks, turns,
          sourceId: meta.sourceId ?? c.actor?.id ?? null,
          ...meta
        });
        return ok ? (c.target.statuses.find(s => s.statusId === statusId) || null) : null;
      },
      resolveReactions(ctx, statusId) {
        return resolveReactionsCore(fullCtx(ctx), statusId);
      },
      gainFromAction(unit) {
        return gainFromActionCore(unit, self.cfg, self.state);
      },
      gainFromDamage(unit, amount) {
        return gainFromDamageCore(unit, amount, self.cfg, self.state);
      },
      emit(type, payload = {}, extra = {}) {
        const drained = self.rng.drainLogs();
        const rollLogs = drained.length ? drained : (extra.rollLogs || []);
        return emitEvent(self.state, type, payload, { ...extra, rollLogs });
      }
    };
  }

  _unit(id) {
    return (this.state?.units || []).find(u => u.id === id) || null;
  }

  _ownerOf(unit) {
    if (!unit) return null;
    if (unit.ownerId) return this._unit(unit.ownerId);
    if (unit.kind === 'PET') return this._unit(`${unit.side}${unit.groupIndex - 5}`);
    return this._unit(`${unit.side}${unit.groupIndex + 5}`);
  }

  /** 事件房 ON_BATTLE_INIT 附带结算：随机祝福（同局已选不再出现、可叠加按层数上限）与秘境套装部件解锁 */
  _applyEventGrants(flags) {
    const evts = Array.isArray(flags.events) ? flags.events : [];
    if (!evts.length || flags.eventChoice == null) return;
    const defs = Array.isArray(this.cfg?.events) ? this.cfg.events : [];
    const bdefs = Array.isArray(this.cfg?.blessings) ? this.cfg.blessings : [];
    const pickBlessing = pool => {
      const list = (Array.isArray(pool) ? pool : []).map(id => bdefs.find(b => b.id === id)).filter(Boolean)
        .filter(b => {
          const stacks = Number(flags.blessingStacks?.[b.id] || 0);
          if (stacks <= 0) return !(flags.blessings || []).includes(b.id);
          if (b.stackable === false) return false;
          return stacks < Number(b.stacksMax ?? 3);
        });
      if (!list.length) return null;
      const r = this.rng?.roll ? this.rng.roll('RNG_LOOT', 1, { tag: '事件祝福', pool: list.map(b => b.id) }) : null;
      const roll = Number(r?.roll);
      const idx = Number.isFinite(roll) ? Math.min(list.length - 1, Math.floor(roll * list.length)) : 0;
      return list[Math.max(0, idx)];
    };
    for (const eid of evts) {
      const def = defs.find(e => e.id === eid);
      if (!def) continue;
      const opt = (def.options || []).find(o => String(o.key) === String(flags.eventChoice))
        || (flags.eventChoice === 'A' ? def.params?.optionA : flags.eventChoice === 'B' ? def.params?.optionB : null);
      if (!opt) continue;
      if (Array.isArray(opt.blessingPool) && opt.blessingPool.length) {
        const count = Math.max(1, Number(opt.blessingCount || 1));
        const got = [];
        for (let i = 0; i < count; i++) {
          const b = pickBlessing(opt.blessingPool);
          if (!b) break;
          if (!Array.isArray(flags.blessings)) flags.blessings = [];
          if (!flags.blessings.includes(b.id)) flags.blessings.push(b.id);
          if (!flags.blessingStacks || typeof flags.blessingStacks !== 'object') flags.blessingStacks = {};
          flags.blessingStacks[b.id] = Number(flags.blessingStacks[b.id] || 0) + 1;
          got.push(b.id);
        }
        flags.eventBlessings = got;
      }
      if (opt.unlockSecretSetPiece) {
        const pieces = Number(opt.pieces ?? 2);
        flags.unlockedSecretSetPieces = Number(flags.unlockedSecretSetPieces || 0) + pieces;
        flags.unlockedSecretSetCount = Number(flags.unlockedSecretSetCount || 0) + 1;
      }
    }
  }

  _runHook(hookName, opts = {}) {
    const ctx = createContext({
      state: this.state,
      rng: this.rng, config: this.cfg,
      actor: opts.actor ?? null, target: opts.target ?? null,
      attacker: opts.attacker ?? opts.actor ?? null,
      services: this.services,
      hook: hookName, meta: opts.meta || {},
      executionScope: opts.scope || {}
    });
    ctx.owner = opts.owner ?? (opts.actor
      ? (opts.actor.kind === 'PET' ? this._ownerOf(opts.actor) : opts.actor) : null);
    return this.dsl.runHook(hookName, ctx);
  }

  // ---------- 回合级/行动级结算标记位维护（配置 hooks 的 when.expr 读取） ----------
  /** 回合/行动级临时标记：每回合行动开始时清除，避免跨行动残留 */
  _clearTransientFlags() {
    // 行动/时点级标记：每次行动开始清除；dodgeSucceeded 需保留到下一次攻击（由 consumeFlag 消耗），不在此列
    const keys = [
      'isCrit', 'isCritDirect', 'isUltimate', 'isPet', 'isChaosSubstitute', 'isDot',
      'cleanseSkill', 'targetKilled', 'shieldBroken', 'revived', 'controlHit', 'healSucceeded',
      'ownerJianyiStack', 'ownerUltimateCast', 'ownerHealCast',
      'ownerFreezeSuccess', 'ownerBurnAttached', 'ownerVinePoisonAttached', 'ownerCrit',
      'ownerDodgeSuccess', 'crossedBelow25', 'pendingInteract', 'substituteSkipActor',
      'onlyBasicAttackQueued', 'chaosRedirect', 'ownerInterruptRenewal', 'ownerDeadInterruptRenewal',
      'lastStandingHero', 'lastStandingHeroDowned', 'lastDownedHeroId', 'interactChosen',
      'formSwitchRequested', 'sacrificeTriggered', 'rpGainedFromAction', 'isRevive',
      'preferOwnerAttacker', 'lastHitDodged'
    ];
    const s = this.state;
    if (s?.flags) for (const k of keys) { if (s.flags[k] !== undefined) delete s.flags[k]; }
    for (const u of s?.units || []) {
      if (!u.flags || typeof u.flags !== 'object') continue;
      for (const k of keys) { if (u.flags[k] !== undefined) delete u.flags[k]; }
    }
  }

  /** 与状态/形态/归属相关的持续标记，每回合开始按当前状态同步 */
  _syncDerivedFlags() {
    const s = this.state;
    if (!s) return;
    for (const u of s.units) {
      if (!u.flags || typeof u.flags !== 'object') u.flags = {};
      const hasTaunt = (u.statuses || []).some(st => st && st.statusId === 'taunt' && (st.turns == null || st.turns > 0));
      if (hasTaunt && u.kind === 'HERO') u.flags.ownerTauntActive = 1;
      else if (u.flags.ownerTauntActive !== undefined) delete u.flags.ownerTauntActive;
      if (u.kind === 'HERO') {
        if (u.tauntImmune) u.flags.tauntImmune = 1; else if (u.flags.tauntImmune !== undefined) delete u.flags.tauntImmune;
        // 回春葫芦等：本方存在 0 < 气血 < 50% 的存活友方时置位
        const hasLow = s.units.some(o => o && o.side === u.side && o.status === 'STANDING'
          && o.hp > 0 && o.hp / Math.max(1, o.maxHp) < 0.5);
        if (u.status === 'STANDING' && hasLow) u.flags.lowestAllyAbove0Below50 = 1;
        else if (u.flags.lowestAllyAbove0Below50 !== undefined) delete u.flags.lowestAllyAbove0Below50;
      }
      if (u.kind === 'PET') {
        const owner = this._ownerOf(u);
        if (owner && owner.status !== 'STANDING') u.flags.ownerDowned = 1;
        else if (u.flags.ownerDowned !== undefined) delete u.flags.ownerDowned;
        if (u.status === 'DORMANT') {
          u.flags.petDormant = 1;
          const left = u.skillUses && u.skillUses.dormantRounds != null
            ? u.skillUses.dormantRounds
            : Number(this.cfg?.constants?.downed?.sacrificeDormant?.dormantRounds ?? 2);
          u.flags.dormantRounds = Math.max(0, Number(left) || 0);
        } else {
          if (u.flags.petDormant !== undefined) delete u.flags.petDormant;
          if (u.flags.dormantRounds !== undefined) delete u.flags.dormantRounds;
        }
        if (u.coopId === 'coop_05') {
          if (u.flags.petForm !== 'GUARD' && u.flags.petForm !== 'COMBAT') u.flags.petForm = 'GUARD';
        } else if (u.flags.petForm !== undefined) {
          delete u.flags.petForm;
        }
        if (u.coopId === 'coop_04' && Array.isArray(u.skillIds) && u.skillIds.includes('pet_metal_06')) {
          u.flags.coop_nuqiGongsheng = 1;
        } else if (u.flags.coop_nuqiGongsheng !== undefined) {
          delete u.flags.coop_nuqiGongsheng;
        }
        const ownerDead = Boolean(owner && owner.status !== 'STANDING');
        // 主人阵亡后，灵契断绝/沉睡的灵宠在回合末自动中断续契（10%/成功回合；至少 10%）
        if (u.coopId === 'coop_02' && ownerDead && (u.status === 'SEVERED' || u.status === 'DORMANT')) {
          u.flags.ownerDeadInterruptRenewal = 1;
        } else if (u.flags.ownerDeadInterruptRenewal !== undefined) {
          delete u.flags.ownerDeadInterruptRenewal;
        }
      }
    }
  }

  /** 读取标记位（state.flags 优先，其次相关单位 flags） */
  _flagOn(key, ...units) {
    const s = this.state;
    if (!s) return 0;
    if (s.flags && s.flags[key] !== undefined) return s.flags[key];
    for (const u of units) {
      if (u?.flags && u.flags[key] !== undefined) return u.flags[key];
    }
    return 0;
  }

  /** 主人对应的灵宠（不限存活；用于关系判定） */
  _petOf(hero) {
    if (!hero || hero.kind !== 'HERO') return null;
    return (this.state?.units || []).find(u => u.kind === 'PET' && u.side === hero.side
      && Number(u.groupIndex) === Number(hero.groupIndex) + 5) || null;
  }

  /** 技能自带 attachStatus 成功附着后的标记同步（与 DSL ADD_STATUS 同口径） */
  _markAttachFlags(actor, statusId, target) {
    if (!actor || !statusId) return;
    const hero = actor.kind === 'HERO' ? actor : this._ownerOf(actor);
    const pet = actor.kind === 'PET' ? actor : this._petOf(actor);
    const setOn = (u, k, v = 1) => {
      if (!u) return;
      if (!u.flags || typeof u.flags !== 'object') u.flags = {};
      u.flags[k] = v;
    };
    if (statusId === 'freeze') { setOn(hero, 'ownerFreezeSuccess'); setOn(pet, 'ownerFreezeSuccess'); }
    if (statusId === 'burn') { setOn(hero, 'ownerBurnAttached'); setOn(pet, 'ownerBurnAttached'); }
    if (statusId === 'vinePoison') { setOn(hero, 'ownerVinePoisonAttached'); setOn(pet, 'ownerVinePoisonAttached'); }
    if (['stun', 'freeze', 'confusion', 'taunt'].includes(statusId)) {
      // 控制命中：记在施法者与其主人身上（机关木鸢「机关芯」等读取）
      setOn(actor, 'controlHit');
      setOn(hero, 'controlHit');
    }
  }

  /** 解析技能 attachStatus 条目的实际承受者（支持 敌全体/主目标/自身/自身与气血最低友方 等声明） */
  _attachRecipients(actor, target, a, skill) {
    const s = this.state;
    if (!a) return target ? [target] : [actor];
    const enemies = () => s.units.filter(u => u && u.status === 'STANDING' && u.side !== actor.side);
    const allies = () => s.units.filter(u => u && u.status === 'STANDING' && u.side === actor.side);
    const lowestAlly = (excludeId) => {
      const list = allies().filter(u => u.id !== excludeId)
        .sort((x, y) => (x.hp / Math.max(1, x.maxHp)) - (y.hp / Math.max(1, y.maxHp)) || x.groupIndex - y.groupIndex);
      return list.length ? [list[0]] : [];
    };
    const raw = String(a.target || '').trim();
    if (raw) {
      if (/^(敌全体|敌方全体|敌全|allEnemies|enemyAll)$/i.test(raw)) return enemies();
      if (/^(敌单|主目标|mainTarget|target)$/i.test(raw)) return target ? [target] : [];
      if (/^(自身与气血最低友方|selfAndAllyLowestHpPercentStanding)$/i.test(raw)) {
        return [...new Set([actor, ...lowestAlly(actor.id)])];
      }
      if (/^(自身|self|SELF)$/i.test(raw)) return [actor];
      if (/^(友全体|友方全体|allAllies|allyAll)$/i.test(raw)) return allies();
      if (/^(气血最低友方|友单|最低友方|lowestStandingAlly)$/i.test(raw)) {
        return (target && target.side === actor.side) ? [target] : lowestAlly(actor.id);
      }
      return target ? [target] : [];
    }
    // 未声明目标：默认与技能主目标一致；敌对技能夹带的守势/护盾（自身防御增益）归施法者自身
    const enemySkill = /^敌/.test(String(skill?.target || ''));
    if (enemySkill && (a.statusId === 'guard' || a.statusId === 'shield')) return [actor];
    if (target) return [target];
    return [actor];
  }

  /** 每回合法宝自动触发标记：持有法宝的站立单位视为已自动施放法宝（供 bond_07 机关联动） */
  _applyArtifactCastFlags(round) {
    const s = this.state;
    if (!s) return;
    for (const u of s.units) {
      if (u.status !== 'STANDING' || !u.artifactId) continue;
      if (!u.flags || typeof u.flags !== 'object') u.flags = {};
      u.flags.ownerArtifactCast = 1;
      s.flags[`artifactCastRound:${u.id}`] = round;
    }
  }

  /** 标记置位（写入 state.flags 与相关单位） */
  _mark(key, value = 1, unit = null) {
    const s = this.state;
    if (!s) return;
    s.flags[key] = value;
    if (unit) {
      if (!unit.flags || typeof unit.flags !== 'object') unit.flags = {};
      unit.flags[key] = value;
    }
  }

  _fillRollLogs(fromSeq) {
    const logs = this.state.log;
    for (let i = fromSeq; i < logs.length; i++) {
      if (!logs[i].rollLogs || logs[i].rollLogs.length === 0) {
        logs[i].rollLogs = this.rng.drainLogs();
      }
    }
  }

  _snapshotUnit(u) {
    return {
      id: u.id, side: u.side, kind: u.kind, name: u.name, sectId: u.sectId,
      element: u.element, hp: u.maxHp, mp: u.maxMp, speed: u.speed,
      skillIds: [...u.skillIds], artifactId: u.artifactId,
      coopId: u.coopId ?? null, bondId: u.bondId ?? null
    };
  }

  start() {
    const units = derive.buildBattleUnits(this.buildA, this.buildB, this.cfg);
    const seed = deriveSeed(this.masterSeed, this.battleId, 'RNG_INIT');
    const waveFlags = this.waveConfig?.flags || {};
    const waveCodes = Array.isArray(this.waveConfig?.codes)
      ? [...this.waveConfig.codes]
      : (Array.isArray(waveFlags.activeWaves) ? [...waveFlags.activeWaves] : []);
    const codesUpper = waveCodes.map(c => String(c).toUpperCase());
    const flags = {
      ...waveFlags,
      invertFiveElements: Boolean(waveFlags.invertFiveElements) || codesUpper.includes('C5'),
      mode: this.mode, sideA: this.sideA, sideB: this.sideB,
      difficulty: this.difficulty,
      ...(waveCodes.length ? { activeWaves: waveCodes } : {})
    };
    // 灵波规则标志自洽：未携带 settlement flags 时按生效 code 补齐（与 mode-wave 结算口径一致）
    if (codesUpper.includes('L1')) flags.onlyBasicAttack = true;
    if (codesUpper.includes('L3')) flags.disableReviveAndPotion = true;
    if (codesUpper.includes('L4')) flags.shieldDisabled = true;
    if (codesUpper.includes('L5')) { flags.disableStatusAttach = true; flags.disableElementReaction = true; }
    if (codesUpper.includes('L2')) flags.queueByGroupIndex = true;
    // 秘境/灵波祝福：可叠加祝福写入本局层数，DSL runHook 按层数重复执行
    const blessList = Array.isArray(this.waveConfig?.blessings) ? this.waveConfig.blessings : [];
    if (blessList.length) {
      const ids = [];
      const stacks = {};
      for (const b of blessList) {
        const id = typeof b === 'string' ? b : (b?.id || b?.blessingId);
        if (!id) continue;
        ids.push(id);
        stacks[id] = Math.max(1, Number(typeof b === 'object' ? (b.stacks ?? b.layers ?? 1) : 1) || 1);
      }
      flags.blessings = ids;
      flags.blessingStacks = stacks;
    } else if (Array.isArray(waveFlags.blessings)) {
      flags.blessings = [...waveFlags.blessings];
      flags.blessingStacks = { ...(waveFlags.blessingStacks || {}) };
    }
    // 事件房选项：events 可为 ID 数组或对象数组；eventChoice 为 'A'/'B'
    const evRaw = Array.isArray(this.waveConfig?.events) ? this.waveConfig.events
      : (Array.isArray(waveFlags.events) ? waveFlags.events : []);
    if (evRaw.length) {
      flags.events = evRaw.map(e => (typeof e === 'string' ? e : (e?.id || e?.eventId))).filter(Boolean);
    }
    const chosen = this.waveConfig?.eventChoice ?? waveFlags.eventChoice ?? this.waveConfig?.eventChoices?.[0] ?? null;
    if (chosen != null) flags.eventChoice = chosen;
    // R6：借出修为掉境界的修士保留原境界被动（derive 已写入 retainedRealm）
    if (units.some(u => u.retainedRealm)) flags.realmDowngradedByBorrow = 1;
    this.state = createBattleState({
      battleId: this.battleId, seed, masterSeed: this.masterSeed,
      units, flags, waveConfig: this.waveConfig,
      buildSnapshots: Object.fromEntries(units.map(u => [u.id, this._snapshotUnit(u)]))
    });
    for (const u of this.state.units) if (!u.flags || typeof u.flags !== 'object') u.flags = {};
    if (!this.state.flags.potionUses || typeof this.state.flags.potionUses !== 'object') {
      this.state.flags.potionUses = { A: {}, B: {} };
    }
    this._applyEventGrants(this.state.flags);
    this._firedArtifacts = new Set();
    this.state.phase = 'INIT';
    this.services.emit('BATTLE_START', {
      battleId: this.battleId, seed, masterSeed: this.masterSeed,
      mode: this.mode, difficulty: this.difficulty,
      unitCount: units.length, sideA: this.sideA, sideB: this.sideB
    });
    // H00 ON_BATTLE_INIT：以第 1 回合上下文执行（慑魂铃 state.round==1 / 追风套首回合）
    const prevRound = this.state.round;
    try {
      this.state.round = 1;
      this._runHook('ON_BATTLE_INIT', { meta: { round: 1 } });
    } finally {
      this.state.round = prevRound;
    }
    this._clearTransientFlags();
    this._syncDerivedFlags();
    this._startRound();
    if (this.mode === 'SINGLE') this._autoAdvance();
    return this.state;
  }

  /** H01 ON_ROUND_START → H02 BUILD_ACTION_QUEUE（M08.startRound/buildActionQueue） */
  _startRound() {
    const s = this.state;
    if (s.result) return;
    startRound(s, this.cfg, this.rng);
    // 本回合受击来源登记（供 allAttackers / 岩盾共守等回合级判定）
    s.flags.attackers = {};
    // R7：RP 满 200 后每保留 1 回合额外 +5% 大招加成（按回合累计，释放大招时清零）
    {
      const hardRp = Number(this.cfg?.constants?.rp?.hardCap ?? 200);
      for (const u of s.units) {
        if (Number(u.rp || 0) >= hardRp) syncOverflowHold(s, u, this.cfg);
      }
    }
    // 持续回合增益到期结算（MOD_STAT turns>0）：撤销状态命中/抵抗加成并移除过期条目
    for (const u of s.units) {
      if (!u.buffs || typeof u.buffs !== 'object') continue;
      for (const key of Object.keys(u.buffs)) {
        const list = u.buffs[key];
        if (!Array.isArray(list)) continue;
        const alive = [];
        for (const b of list) {
          const turns = Number(b.turns || 0);
          const applied = Number(b.appliedRound || 0);
          if (turns > 0 && s.round > applied + turns - 1) {
            if (key === 'statusHit') u.statusHitBonus = Number(u.statusHitBonus || 0) - Number(b.delta || 0);
            if (key === 'statusResist') u.statusResistBonus = Number(u.statusResistBonus || 0) - Number(b.delta || 0);
            if (key === 'critRate') u.critRate = Math.max(0, Number(u.critRate || 0) - Number(b.delta || 0));
          } else alive.push(b);
        }
        if (alive.length) u.buffs[key] = alive; else delete u.buffs[key];
      }
    }
    // 4.7：主人阵亡→灵宠自动中断续契（×10%，至少按 1 个成功回合计）先于本回合结算
    for (const u of stableGroupOrder(s.units)) {
      if (u.kind !== 'PET' || u.coopId !== 'coop_02') continue;
      const owner = this._ownerOf(u);
      if (!owner || owner.status === 'STANDING') continue;
      const ticks = Math.max(1, Number(u.skillUses?.renewalTicks || 0));
      if (u.status === 'SEVERED') {
        if (!u.flags) u.flags = {};
        u.flags.renewPct = ticks * 0.1;
        s.flags[`renewPct:${u.id}`] = ticks * 0.1;
        transitionState(s, u, 'STANDING');
      } else if (u.status === 'DORMANT') {
        if (!u.flags) u.flags = {};
        s.flags[`dormantReturnPct:${u.id}`] = ticks * 0.1;
        transitionState(s, u, 'SEVERED');
      }
    }
    // 4.7：倒地负血递增 / 沉睡计时 / 续契扣血 / 补天玉后续回复严格每回合一次（非每行动一次）
    for (const u of stableGroupOrder(s.units)) {
      if (u.status === 'STANDING' || u.status === 'DOWNED' || u.status === 'DORMANT' || u.status === 'SEVERED') {
        tickDownedRecovery(s, u, this.cfg);
      }
    }
    this._clearTransientFlags();
    this._syncDerivedFlags();
    this._applyArtifactCastFlags(s.round);
    this._runHook('ON_ROUND_START', { meta: { round: s.round } });
    this._runHook('BUILD_ACTION_QUEUE', { meta: { round: s.round } });
    buildActionQueue(s, this.cfg, this.rng);
    // 延迟标记仅在生成当回合行动序列时生效，用后清除避免下回合残留
    if (Array.isArray(s.flags.delayUnitIds)) s.flags.delayUnitIds = [];
    for (const u of s.units) {
      if (u.flags) {
        delete u.flags.delayAction; delete u.flags.delayed; delete u.flags.delayActionRequested;
        delete u.flags.delayedThisRound;
      }
    }
    s.phase = 'ACTION';
    this._fillRollLogs(s.log.length);
  }

  _advance() {
    const s = this.state;
    if (s.result || s.pendingInteractions.length) return;
    if (s.queue.length) s.queue.shift();
    if (!s.queue.length) this._startRound();
  }

  _autoAdvance() {
    const s = this.state;
    let guard = 0;
    while (!s.result && !s.pendingInteractions.length && s.queue.length
      && this._unit(s.queue[0])?.side === this.sideB && guard < 1000) {
      guard += 1;
      const actor = this._unit(s.queue[0]);
      const cmd = this.decideCommand
        ? this.decideCommand(s, actor, this.cfg, this.rng, this.difficulty)
        : {};
      this._executeTurn(actor, cmd);
      if (!s.result && !s.pendingInteractions.length) this._advance();
    }
  }

  /** 气血变动后的攻击者记录（供 allAttackers / 岩盾共守「对主人出手者」使用） */
  _addAttacker(targetId, actorId) {
    const s = this.state;
    if (!s || !targetId || !actorId) return;
    if (!s.flags.attackers || typeof s.flags.attackers !== 'object') s.flags.attackers = {};
    const list = Array.isArray(s.flags.attackers[targetId]) ? s.flags.attackers[targetId] : [];
    if (!list.includes(actorId)) list.push(actorId);
    s.flags.attackers[targetId] = list;
  }

  /** 主人/灵宠双写 owner* 标记（不写 state.flags，避免敌我串味） */
  _markOwner(source, key, value = 1) {
    if (!source || !key) return;
    const hero = source.kind === 'HERO' ? source : this._ownerOf(source);
    const pet = hero ? this._petOf(hero) : (source.kind === 'PET' ? source : null);
    for (const u of [hero, pet]) {
      if (!u) continue;
      if (!u.flags || typeof u.flags !== 'object') u.flags = {};
      u.flags[key] = value;
    }
  }

  /** 闪避成功：写闪避标记（追风逐影 / 跃云）并触发灵动身法反击 */
  _onDodge(attacker, target) {
    const s = this.state;
    if (!s || !target) return;
    if (!target.flags || typeof target.flags !== 'object') target.flags = {};
    target.flags.dodgeSucceeded = 1;
    target.dodgeSuccess = 1;
    this.services.emit('LOG', {
      source: '闪避', unitId: target.id, attackerId: attacker?.id || null,
      desc: `${target.name || target.id} 闪避成功`
    }, { actorId: attacker?.id || target.id, targetIds: [target.id] });
    // 羁绊「灵动身法」（bond_06）：主人闪避成功后灵宠立即对攻击者反击，不占行动轮次（每回合 1 次）
    if (target.kind === 'HERO' && attacker) {
      const pet = this._petOf(target);
      if (pet && pet.status === 'STANDING' && pet.bondId === 'bond_06') {
        const key = `bond06UsedRound:${pet.id}`;
        if (Number(s.flags[key] ?? -1) !== s.round) {
          s.flags[key] = s.round;
          if (!Array.isArray(s.flags.freeAttackRequests)) s.flags.freeAttackRequests = [];
          s.flags.freeAttackRequests.push({
            unitId: pet.id, targetId: attacker.id, skillId: null, sourceId: 'bond_06'
          });
        }
      }
    }
  }

  /**
   * 协战「魂链共损」：主人被控制（眩晕/冰封/混乱）时，灵宠 50% 概率替其承担控制，每回合 1 次。
   * 命中后把控制状态从主人转移到灵宠身上。
   */
  _tryControlSubstitute(unit) {
    const s = this.state;
    if (!s || !unit || unit.kind !== 'HERO' || unit.status !== 'STANDING') return false;
    const pet = this._petOf(unit);
    if (!pet || pet.status !== 'STANDING' || pet.coopId !== 'coop_01') return false;
    const ctrl = (unit.statuses || []).find(st => st && ['stun', 'freeze', 'confusion'].includes(st.statusId)
      && (st.turns == null || st.turns > 0));
    if (!ctrl) return false;
    const key = `controlSubstituteRound:${unit.id}`;
    if (Number(s.flags[key] ?? -1) === s.round) return false;
    let hit = false;
    let roll = null;
    try {
      if (typeof this.rng?.roll === 'function') {
        roll = this.rng.roll('RNG_EFFECT', 0.5, { tag: '魂链共损-替主承控', sourceId: 'coop_01' });
        hit = Boolean(roll?.hit);
      } else hit = true;
    } catch { hit = false; }
    if (!hit) return false;
    s.flags[key] = s.round;
    unit.statuses = (unit.statuses || []).filter(st => st !== ctrl);
    if (!Array.isArray(pet.statuses)) pet.statuses = [];
    const exist = pet.statuses.find(st => st && st.statusId === ctrl.statusId);
    if (exist) {
      exist.stacks = Math.max(Number(exist.stacks) || 1, Number(ctrl.stacks) || 1);
      exist.turns = Math.max(Number(exist.turns) || 1, Number(ctrl.turns) || 1);
    } else {
      pet.statuses.push({ ...ctrl, sourceId: 'coop_01' });
    }
    this.services.emit('LOG', {
      source: '魂链共损', unitId: pet.id, ownerId: unit.id, statusId: ctrl.statusId,
      desc: `魂链共损：${pet.name || pet.id} 替主人承担 ${ctrl.statusId}`,
      roll: roll?.roll ?? null, threshold: 0.5
    }, { actorId: pet.id, targetIds: [pet.id] });
    return true;
  }

  /** 动作外即时打击：免费攻击请求（协战斩击/反击），不占用行动队列、不产行动 RP */
  _drainFreeAttacks(depth = 0) {
    const s = this.state;
    if (!s || s.result || s.pendingInteractions.length || depth > 6) return;
    let guard = 0;
    while (guard < 12) {
      guard += 1;
      const list = Array.isArray(s.flags.freeAttackRequests) ? s.flags.freeAttackRequests : [];
      if (!list.length) break;
      const req = list.shift();
      if (!list.length) delete s.flags.freeAttackRequests;
      if (!req) continue;
      const unit = this._unit(req.unitId);
      const target = req.targetId ? this._unit(req.targetId) : null;
      if (!unit || unit.status !== 'STANDING' || !target || target.status !== 'STANDING') continue;
      const skill = (req.skillId && this._skillIndex.get(req.skillId)) || basicAttackSkill(unit, this.cfg);
      this.services.emit('LOG', {
        source: '免费攻击', unitId: unit.id, targetId: target.id, skillId: skill?.id || null,
        sourceId: req.sourceId || null,
        desc: `免费攻击：${unit.name || unit.id} 对 ${target.name || target.id} 触发 ${skill?.name || skill?.id || '普攻'}`
      }, { actorId: unit.id, targetIds: [target.id] });
      const fScope = {
        skillId: skill?.id || null, skillType: skill?.type || '普攻',
        attachedStatusIds: [], actualDamageDealt: 0, reactionId: null, statusId: null,
        rpGainedFromAction: 0, activeAttack: true, freeAttack: true
      };
      this._strike(unit, skill, target.id, {
        free: true, meta: { freeAttack: true, sourceId: req.sourceId || null }, scope: fScope,
        checkInteract: true
      });
      if (s.result || s.pendingInteractions.length) break;
    }
  }

  /** 消费声明式请求队列：额外行动（机关联动）/ 形态切换（协战）/ 免费攻击（协战羁绊） */
  _consumeQueuedActions() {
    const s = this.state;
    if (!s) return;
    // 机关联动（bond_07）：主人释放法宝后灵宠立即获得 1 次额外行动（每局最多 2 次，排在当前行动者之后）
    if (Array.isArray(s.flags.extraActionRequests) && s.flags.extraActionRequests.length) {
      const extra = s.flags.extraActionRequests.splice(0);
      delete s.flags.extraActionRequests;
      for (const r of extra) {
        const u = this._unit(r?.unitId);
        if (!u || u.status !== 'STANDING') continue;
        const key = `extraActionUsed:${u.id}:${r.sourceId || ''}`;
        if (Number(s.flags[key] || 0) >= 2) continue;
        s.flags[key] = Number(s.flags[key] || 0) + 1;
        if (!s.queue.includes(u.id)) {
          s.queue.splice(s.queue.length ? 1 : 0, 0, u.id);
        }
        this.services.emit('LOG', {
          source: '机关联动', unitId: u.id, sourceId: r.sourceId || 'bond_07',
          desc: `机关联动：${u.name || u.id} 获得 1 次额外行动（每局最多 2 次）`
        }, { actorId: u.id, targetIds: [u.id] });
      }
    }
    // 形态切换（coop_05）：守护 GUARD ↔ 作战 COMBAT（消耗主人 1 次行动，由 ON_COMMAND 钩子登记）
    if (Array.isArray(s.flags.formSwitchRequests) && s.flags.formSwitchRequests.length) {
      const forms = s.flags.formSwitchRequests.splice(0);
      delete s.flags.formSwitchRequests;
      for (const r of forms) {
        const hero = this._unit(r?.unitId);
        const pet = hero ? this._petOf(hero) : (r?.unitId ? this._unit(r.unitId) : null);
        if (!pet || pet.coopId !== 'coop_05') continue;
        if (!pet.flags || typeof pet.flags !== 'object') pet.flags = {};
        const cur = pet.flags.petForm === 'COMBAT' ? 'COMBAT' : 'GUARD';
        const next = cur === 'COMBAT' ? 'GUARD' : 'COMBAT';
        pet.flags.petForm = next;
        if (pet.flags.formSwitchRequested !== undefined) delete pet.flags.formSwitchRequested;
        this.services.emit('LOG', {
          source: '形态切换', unitId: pet.id, from: cur, to: next,
          desc: `形态切换：${pet.name || pet.id} ${cur} → ${next}`
        }, { actorId: hero?.id || pet.id, targetIds: [pet.id] });
      }
    }
    // 技能代发请求：未在行动阶段消费的残留清理（避免跨行动误用）
    if (Array.isArray(s.flags.substituteActionRequests)) delete s.flags.substituteActionRequests;
    // 免费攻击（剑意同鸣 / 寒汐共振 / 灵动身法）
    this._drainFreeAttacks();
  }

  /**
   * 单次打击结算：H05 PRE_DAMAGE → H06 CALC_DAMAGE → 附着 → H07–H12 → R4 顺序。
   * opts: { meta, scope, ultimateBonus, preUltRp, isUltimate, free, checkInteract }
   */
  _strike(actor, skill, targetId, opts = {}) {
    const s = this.state;
    const target = this._unit(targetId);
    if (!actor || !target || !['STANDING', 'DOWNED'].includes(target.status) || s.result) return null;
    const scope = opts.scope || {};
    const baseMeta = opts.meta || {};
    const hpBefore = target.hp;
    const pctBefore = hpBefore / Math.max(1, target.maxHp);
    const statusBefore = target.status;
    if (!s.flags.pendingMods || typeof s.flags.pendingMods !== 'object') s.flags.pendingMods = {};
    else s.flags.pendingMods = {};
    scope.attachedStatusIds = [];
    scope.reactionId = null;
    scope.statusId = null;
    scope.lastCrit = false;
    const hookOpts = (extra = {}) => ({
      actor, target, attacker: actor,
      meta: { ...baseMeta, ...(extra.meta || {}) },
      scope
    });
    const stepTag = opts.free ? 'FREE_ATTACK' : 'ACTION';
    // H05 PRE_DAMAGE → H06 CALC_DAMAGE
    this._runHook('PRE_DAMAGE', hookOpts({ meta: { step: stepTag } }));
    this._runHook('CALC_DAMAGE', hookOpts({ meta: { step: stepTag } }));
    const dmgMeta = {
      ...baseMeta,
      skill, skillId: skill?.id || baseMeta.skillId || null,
      eventType: baseMeta.eventType || 'DIRECT', noReflect: true,
      actorId: actor.id, targetId: target.id, round: s.round, actionSeq: s.actionSeq,
      phase: stepTag,
      ultimateBonus: Number(opts.ultimateBonus ?? baseMeta.ultimateBonus ?? 0),
      isUltimate: Boolean(baseMeta.isUltimate || opts.isUltimate || skill?.type === '大招'),
      preUltRp: opts.preUltRp ?? baseMeta.preUltRp,
      freeAttack: Boolean(opts.free)
    };
    const dmgCtx = createContext({
      state: s, rng: this.rng, config: this.cfg,
      actor, target, attacker: actor, services: this.services, meta: dmgMeta
    });
    // 治疗/辅助/被动技能即便填有倍率（治疗量系数）也不造成直伤，不掷命中/闪避
    const hasDirectDamage = Number(skill?.multiplier || 0) > 0
      && !['治疗', '辅助', '被动'].includes(skill?.type);
    const result = hasDirectDamage
      ? calcDamage(dmgCtx, false)
      : { final: 0, hpLoss: 0, absorbed: 0, isCrit: false, dodged: false, hit: true, breakdown: [] };
    // 闪避：记录闪避标记（追风逐影 / 跃云）与灵动身法反击，本次打击终止
    if (hasDirectDamage && result.dodged) {
      scope.dodged = true;
      this._onDodge(actor, target);
      delete s.flags.pendingMods;
      return { dodged: true, result, target };
    }
    if (hasDirectDamage && !(Number(result.final) > 0)) {
      delete s.flags.pendingMods;
      return { result, target, missed: true };
    }
    // 暴击标记（狐火 pet_04 / 焚焰同心 bond_04 / 灼烧 isCritDirect）
    const isCrit = Boolean(result.isCrit);
    scope.lastCrit = isCrit;
    if (isCrit) {
      this._mark('isCrit', 1, actor);
      if (actor.kind === 'HERO') this._markOwner(actor, 'ownerCrit', 1);
    } else {
      if (s.flags.isCrit !== undefined) delete s.flags.isCrit;
      if (actor.flags?.isCrit !== undefined) delete actor.flags.isCrit;
      if (actor.flags?.ownerCrit !== undefined) delete actor.flags.ownerCrit;
      if (actor.kind === 'HERO') {
        const p = this._petOf(actor);
        if (p?.flags?.ownerCrit !== undefined) delete p.flags.ownerCrit;
      }
    }
    // 状态附着（4.3：命中/闪避之后、伤害入账之前；以配置 attachStatus 为权威）
    const attaches = Array.isArray(skill?.attachStatus) ? skill.attachStatus : [];
    const chance = Number(skill?.statusChance ?? 1);
    let attached = false;
    const casterCoeff = Number.isFinite(Number(actor?.healCoeff)) ? Number(actor.healCoeff) : 1;
    for (const a of attaches) {
      const recipients = this._attachRecipients(actor, target, a, skill);
      for (const rcpt of recipients) {
        const shieldAmount = a.shieldAmount != null ? Number(a.shieldAmount)
          : (a.ratio != null ? Math.max(0, Math.round(Number(rcpt.maxHp || 0) * Number(a.ratio) * casterCoeff)) : undefined);
        const ok = this.services.attachStatus({ ...dmgCtx, target: rcpt }, a.statusId, a.stacks ?? 1, a.turns, {
          chance, sourceId: skill?.id || null, source: 'SKILL',
          maxStacks: a.maxStacks, guardValue: a.value, shieldAmount
        });
        if (ok) {
          attached = true;
          if (!scope.attachedStatusIds.includes(a.statusId)) scope.attachedStatusIds.push(a.statusId);
          this._markAttachFlags(actor, a.statusId, rcpt);
        }
      }
    }
    scope.statusId = attaches[0]?.statusId || null;

    // H07 APPLY_SHIELD（护盾生成与吸收优先于伤害）
    this._runHook('APPLY_SHIELD', hookOpts());
    const hpLossAbs = Math.abs(Number(result.hpLoss ?? result.final) || 0);
    if (hasDirectDamage && result.final > 0) {
      this._addAttacker(target.id, actor.id);
      this.services.applyDamage(dmgCtx, result.final, {
        eventType: 'DIRECT', source: skill?.id || null, isCrit,
        ultimate: dmgMeta.isUltimate
      });
      // 目标由站立转为倒地/阵亡/沉睡/断绝：击杀标记与最后倒地英雄记录
      if (statusBefore === 'STANDING' && target.status !== 'STANDING') {
        this._mark('targetKilled', 1, actor);
        if (target.kind === 'HERO') s.flags.lastDownedHeroId = target.id;
      }
      // 玄冰鉴「落入」判定：气血由 ≥25% 穿越至 <25% 且仍存活
      const pctAfter = target.hp / Math.max(1, target.maxHp);
      if (target.hp > 0 && pctBefore >= 0.25 && pctAfter < 0.25) {
        s.flags.crossedBelow25 = 1;
        if (!target.flags || typeof target.flags !== 'object') target.flags = {};
        target.flags.crossedBelow25 = 1;
      }
      scope.actualDamageDealt = Number(scope.actualDamageDealt || 0) + hpLossAbs;
    }

    // H08 ON_HP_LOSS → H09 ON_STATUS_ATTACH（含魂链共损「替主承控」）
    this._runHook('ON_HP_LOSS', hookOpts());
    this._tryControlSubstitute(target);
    this._runHook('ON_STATUS_ATTACH', hookOpts());

    // R4 顺序：附着 → 反应判定/结算 → 冰封转化 → 二次反噬
    if (attached) {
      const reacted = attaches.find(a => (target.statuses || []).some(x => x && x.statusId === a.statusId));
      if (reacted) {
        scope.reactionId = `react:${reacted.statusId}`;
        this.services.resolveReactions(dmgCtx, reacted.statusId);
        this._runHook('ON_ELEMENT_REACTION', hookOpts());
      }
    }
    freezeConvert(dmgCtx, target);
    this._runHook('ON_FREEZE_CONVERT', hookOpts());
    this._tryControlSubstitute(target);
    if (hasDirectDamage && this._reflectCapable(target)) {
      const amount = Math.max(1, hpLossAbs || Math.abs(Number(result.final) || 0) || 1);
      // 反噬/反弹链由 _strike 统一发起：解除 dmgMeta.noReflect（该标记仅用于阻止 calcDamage 内部重复触发）
      reflectDamage({ ...dmgCtx, meta: { ...dmgMeta, noReflect: false } }, amount, 0);
    }
    this._runHook('ON_REFLECT', hookOpts());
    if (opts.checkInteract !== false) {
      this._checkInteractiveArtifacts(actor, target, hpBefore, target.hp, baseMeta);
    }
    delete s.flags.pendingMods;
    return { result, target, attached };
  }

  /** 单个单位行动：严格按 H03 → H16 顺序编排 M09–M13 */
  _executeTurn(actor, command, aiCommand = null) {
    const s = this.state;
    if (s.result || s.pendingInteractions.length || !actor || actor.status !== 'STANDING') return [];
    const fromSeq = s.eventSeq;
    s.phase = 'ACTION';
    s.actionSeq += 1;
    this._clearTransientFlags();
    this._syncDerivedFlags();

    // 延迟行动（4.1）：不消耗本次行动，将本次行动推迟到本回合末的延迟段（延迟者之间按速度升序）
    if (command && command.type === 'DELAY') {
      if (actor.flags && actor.flags.delayedThisRound) {
        // 每回合仅 1 次行动：已延迟过的单位在延迟段须正常行动（不可再次延迟，按防御兜底）
        command = { ...command, type: 'DEFEND' };
      } else {
        if (!actor.flags || typeof actor.flags !== 'object') actor.flags = {};
        actor.flags.delayedThisRound = 1;
        actor.flags.delayAction = 1;
        if (!Array.isArray(s.flags.delayUnitIds)) s.flags.delayUnitIds = [];
        if (!s.flags.delayUnitIds.includes(actor.id)) s.flags.delayUnitIds.push(actor.id);
        const rest = s.queue.filter(id => id !== actor.id);
        const isDelayed = id => {
          const u = this._unit(id);
          return Boolean(u && (u.flags?.delayAction === true || u.flags?.delayAction === 1
            || (s.flags.delayUnitIds || []).includes(id)));
        };
        let pos = rest.length;
        while (pos > 0 && isDelayed(rest[pos - 1])
          && Number(this._unit(rest[pos - 1])?.speed || 0) > Number(actor.speed || 0)) pos -= 1;
        rest.splice(pos, 0, actor.id);
        // 保留队首占位，由 submitCommand/_autoAdvance 统一 _advance() 弹出
        s.queue = [actor.id, ...rest];
        this.services.emit('LOG', {
          source: '延迟行动', actorId: actor.id, round: s.round,
          delayedIds: [...s.flags.delayUnitIds], queue: [...rest],
          desc: `${actor.name || actor.id} 选择延迟行动（本回合末按速度升序行动）`
        }, { actorId: actor.id, targetIds: [actor.id] });
        this._fillRollLogs(fromSeq);
        return s.log.slice(fromSeq).map(ev => ({ ...ev }));
      }
    }

    // 云朵灵猴「跃云」：自身闪避成功后的下一次行动首击伤害 +20%
    if (actor.dodgeSuccess) {
      if (actor.petId === 'pet_01') {
        if (!actor.flags || typeof actor.flags !== 'object') actor.flags = {};
        actor.flags.yueyunReady = 1;
      }
      actor.dodgeSuccess = 0;
    }

    const cmd = command && typeof command === 'object' ? { ...command } : {};
    const actorId = actor.id;
    const meta = {
      actorId, commandType: cmd.type || 'ACTION', skillId: cmd.skillId || null,
      round: s.round, actionSeq: s.actionSeq
    };
    const scope = {
      skillId: cmd.skillId || null, skillType: null,
      // 药瓶效果统一在药瓶分支按 potTarget 执行一次（避免 ON_COMMAND 钩子对药瓶重复结算）
      potionId: null,
      attachedStatusIds: [], actualDamageDealt: 0, reactionId: null, statusId: null,
      rpGainedFromAction: 0, activeAttack: false
    };
    const hookOpts = (target, extra = {}) => {
      if (extra.scope) Object.assign(scope, extra.scope);
      return {
        actor, target: target || null, attacker: actor,
        meta: { ...meta, ...(extra.meta || {}) }, scope
      };
    };

    // 形态切换（协战 coop_05）/ 献祭爆发（协战 coop_02）：替代常规指令
    const isSwitch = cmd.type === 'FORM_SWITCH' || cmd.type === 'SWITCH_FORM';
    const isSacrifice = cmd.type === 'SACRIFICE';
    if (isSwitch) {
      const hero = actor.kind === 'HERO' ? actor : this._ownerOf(actor);
      const pet = hero ? this._petOf(hero) : null;
      if (!pet || pet.coopId !== 'coop_05' || pet.status !== 'STANDING') return [];
      if (!pet.flags || typeof pet.flags !== 'object') pet.flags = {};
      pet.flags.formSwitchRequested = 1;
      s.flags.formSwitchRequested = 1;
      scope.formSwitchRequested = true;
    }
    if (isSacrifice) {
      if (!(actor.kind === 'PET' && actor.coopId === 'coop_02' && actor.status === 'STANDING')) return [];
      if (!actor.flags || typeof actor.flags !== 'object') actor.flags = {};
      actor.flags.sacrificeTriggered = 1;
      s.flags.sacrificeTriggered = 1;
    }

    // 灵波 L1「仅用普攻」：非普攻指令改为普攻（药瓶/主动技能禁用）
    if (s.flags.onlyBasicAttack === true && !isSwitch && !isSacrifice) {
      const bas = basicAttackSkill(actor, this.cfg);
      if (cmd.type === 'POTION' || cmd.type === 'ACTION') {
        cmd.type = 'ACTION';
        cmd.skillId = bas.id;
        delete cmd.potionId;
      }
    }

    actor.defendFlag = cmd.type === 'DEFEND';
    if (actor.defendFlag) {
      // 4.2 防御：置 isDefending（持续到本单位下一次行动开始）；守势 30% 写入唯一槽（2 回合计时）
      if (!actor.flags || typeof actor.flags !== 'object') actor.flags = {};
      actor.flags.isDefending = 1;
      const guardVal = Number(this.cfg?.constants?.combat?.guardSlot?.values?.defend ?? 0.3);
      const guardDur = Number(this.cfg?.constants?.combat?.guardSlot?.duration ?? 2);
      this.services.attachStatus(createContext({
        state: s, rng: this.rng, config: this.cfg, actor, target: actor,
        services: this.services, meta: { phase: 'ON_COMMAND', source: 'DEFEND' }
      }), 'guard', 1, guardDur, {
        chance: 1, autoSucceed: true, guardValue: guardVal, sourceId: 'defend', source: 'DEFEND', fixedSuccess: true
      });
    } else {
      actor.defendFlag = false;
      if (actor.flags && actor.flags.isDefending !== undefined) delete actor.flags.isDefending;
    }
    if (actor.kind === 'PET') this._mark('isPet', 1, actor);

    // H03 ON_COMMAND（指令阶段：防御解嘲标记、延迟行动标记、蓄灵质押 / 形态切换 / 技能代发请求）
    this._runHook('ON_COMMAND', hookOpts(actor));
    // 灵波 L1：ON_COMMAND 置位 onlyBasicAttack 后，对本次指令即时生效（非普攻/药瓶改为普攻）
    if (s.flags.onlyBasicAttack === true && !isSwitch && !isSacrifice && (cmd.type === 'ACTION' || cmd.type === 'POTION')) {
      const basNow = basicAttackSkill(actor, this.cfg);
      if (cmd.type === 'POTION' || cmd.skillId !== basNow.id) {
        cmd.type = 'ACTION'; cmd.skillId = basNow.id; delete cmd.potionId;
      }
    }
    if (cmd.type === 'DELAY') {
      if (!Array.isArray(s.flags.delayUnitIds)) s.flags.delayUnitIds = [];
      if (!s.flags.delayUnitIds.includes(actorId)) s.flags.delayUnitIds.push(actorId);
    }

    let resolved = null;
    let skill = null;
    let subStrike = null;
    const skipSub = scope.substituteSkip === true || s.flags.substituteSkipActor === actorId;
    if (skipSub || isSwitch || isSacrifice) {
      // 蓄灵质押 / 形态切换 / 献祭爆发：以替代行为占位，不进入常规选目标与攻击
      resolved = {
        actorId, skill: null, targetIds: [],
        skipped: skipSub === true,
        skipReason: isSwitch ? 'formSwitch' : isSacrifice ? 'sacrifice' : 'substitute'
      };
    } else {
      // 协战「技能代发」：主人被控/倒地时消耗灵宠 2 灵力，代发 1 个预设小额技能（普攻）
      let subReq = null;
      if (Array.isArray(s.flags.substituteActionRequests) && s.flags.substituteActionRequests.length) {
        const idx = s.flags.substituteActionRequests.findIndex(r => r && r.unitId === actorId);
        if (idx >= 0) subReq = s.flags.substituteActionRequests.splice(idx, 1)[0];
        if (!s.flags.substituteActionRequests.length) delete s.flags.substituteActionRequests;
      }
      if (subReq) {
        const pet = this._unit(subReq.petId) || this._petOf(actor);
        if (pet && pet.status === 'STANDING') {
          const bas = basicAttackSkill(pet, this.cfg);
          const wanted = (cmd.targetIds || []).map(id => this._unit(id))
            .find(u => u && u.status === 'STANDING' && u.side !== pet.side);
          const auto = stableGroupOrder(s.units).find(u => u.status === 'STANDING' && u.side !== pet.side);
          const tid = wanted?.id || auto?.id || null;
          if (tid) {
            const prevSkillId = scope.skillId;
            const prevSkillType = scope.skillType;
            scope.skillId = bas.id;
            scope.skillType = bas.type;
            this.services.emit('SKILL', {
              actorId: pet.id, skillId: bas.id, skillName: bas.name || null,
              targetIds: [tid], substituteFor: actorId, sourceId: subReq.sourceId || 'coop_03',
              desc: `技能代发：${pet.name || pet.id} 代 ${actor.name || actorId} 施放 ${bas.name || bas.id}`
            }, { actorId: pet.id, targetIds: [tid] });
            subStrike = this._strike(pet, bas, tid, {
              meta: { ...meta, substituteFor: actorId, sourceId: subReq.sourceId || 'coop_03' }, scope
            });
            scope.skillId = prevSkillId;
            scope.skillType = prevSkillType;
          }
        }
        resolved = { actorId, skill: null, targetIds: [], skipped: true, skipReason: 'substitute' };
      }
    }

    if (!resolved) {
      // H04 RESOLVE_TARGET（M09.resolveAction：防御解嘲 > 跳过 > 混乱 > 嘲讽 > 常规）
      resolved = resolveAction(s, actor, cmd, aiCommand, this.cfg, this.rng);
      const primary0 = this._unit(resolved.targetIds[0]) || null;
      scope.skillId = resolved.skill || scope.skillId;
      skill = this._skillIndex.get(resolved.skill) || null;
      scope.skillType = skill?.type || null;
      this._runHook('RESOLVE_TARGET', hookOpts(primary0, { meta: { resolved } }));

      // 混乱灵波 C1「错乱指引」：攻击改为敌我全体合法目标中随机一个
      if (!resolved.skipped && resolved.skipReason !== 'defend' && resolved.targetIds.length
        && (scope.chaosRedirect === true || s.flags.chaosRedirect !== undefined
          || actor.flags?.chaosRedirect !== undefined)) {
        if (s.flags.chaosRedirect !== undefined) delete s.flags.chaosRedirect;
        if (actor.flags?.chaosRedirect !== undefined) delete actor.flags.chaosRedirect;
        scope.chaosRedirect = false;
        const pool = stableGroupOrder(s.units).filter(u => u && u.status === 'STANDING' && u.hp > 0);
        if (pool.length) {
          let ratio = 0.5;
          try {
            const r = this.rng?.roll ? this.rng.roll('RNG_EFFECT', 1, { tag: '错乱指引', sourceId: 'wave_c1' }) : null;
            if (r && Number.isFinite(Number(r.roll))) ratio = Math.min(Math.max(Number(r.roll), 0), 0.999999);
          } catch { ratio = 0.5; }
          const picked = pool[Math.min(pool.length - 1, Math.floor(ratio * pool.length))];
          resolved.targetIds = [picked.id];
          this.services.emit('LOG', {
            source: '错乱指引', actorId, targetId: picked.id,
            desc: `错乱指引：攻击目标改为随机合法目标 ${picked.id}`
          }, { actorId, targetIds: [picked.id] });
        }
      }

      // 羁绊「岩盾共守」：主人嘲讽期间，灵宠优先攻击对主人出手的敌方单位
      const prefer = scope.preferOwnerAttacker === true || s.flags.preferOwnerAttacker !== undefined
        || actor.flags?.preferOwnerAttacker !== undefined;
      if (prefer) {
        if (s.flags.preferOwnerAttacker !== undefined) delete s.flags.preferOwnerAttacker;
        if (actor.flags?.preferOwnerAttacker !== undefined) delete actor.flags.preferOwnerAttacker;
        scope.preferOwnerAttacker = false;
        if (actor.kind === 'PET' && !resolved.skipped && resolved.targetIds.length === 1) {
          const owner = this._ownerOf(actor);
          const atkIds = Array.isArray(s.flags.attackers?.[owner?.id]) ? s.flags.attackers[owner.id] : [];
          const cands = atkIds.map(id => this._unit(id))
            .filter(u => u && u.status === 'STANDING' && u.side !== actor.side);
          if (cands.length && !cands.some(c => c.id === resolved.targetIds[0])) {
            resolved.targetIds = [cands[0].id];
            this.services.emit('LOG', {
              source: '岩盾共守', actorId, targetId: cands[0].id,
              desc: `岩盾共守：灵宠优先攻击对主人出手的 ${cands[0].id}`
            }, { actorId, targetIds: [cands[0].id] });
          }
        }
      }
    }

    const primary = this._unit(resolved.targetIds?.[0]) || null;
    const canAct = !resolved.skipped && !['defend', 'formSwitch', 'sacrifice', 'substitute'].includes(resolved.skipReason);
    let ultimateBonus = 0;
    let preUltRp = null;
    if (canAct && skill) {
      const cost = Number(skill.cost || 0);
      const costType = skill.costType || (actor.kind === 'PET' ? 'spirit' : 'mp');
      if (cost > 0) {
        if (costType === 'mp') actor.mp = Math.max(0, actor.mp - cost);
        else if (costType === 'spirit') actor.spirit = Math.max(0, actor.spirit - cost);
        // RP 消耗固定 100 且溢出结转统一由 castUltimate 结算（4.6），此处不重复扣减
      }
      if (skill.perBattleLimit != null) {
        if (!actor.skillUses) actor.skillUses = {};
        actor.skillUses[skill.id] = Number(actor.skillUses[skill.id] || 0) + 1;
      }
      if (skill.type === '大招') {
        preUltRp = Number(actor.rp || 0);
        this._mark('isUltimate', 1, actor);
        const ultMeta = {};
        castUltimate({ state: s, config: this.cfg, actor, target: primary, services: this.services, meta: ultMeta });
        ultimateBonus = Number(ultMeta.ultimateBonus || 0);
        if (actor.kind === 'HERO') this._markOwner(actor, 'ownerUltimateCast', 1);
      }
    }

    // 药瓶行动：由 M13 原子 Op 执行配置效果（L3 无援之境禁用）
    if (cmd.type === 'POTION' && cmd.potionId && !isSwitch && !isSacrifice && !skipSub) {
      const potion = (this.cfg.potions || []).find(p => p.id === cmd.potionId) || null;
      const ownedIds = Array.isArray(actor.potionIds) ? actor.potionIds : [];
      const available = ownedIds.filter(x => x === potion?.id).length;
      const uses = (s.flags.potionUses && s.flags.potionUses[actor.side]) || {};
      const used = Number(uses[potion?.id] || 0);
      if (s.flags.disableReviveAndPotion) {
        this.services.emit('LOG', {
          level: 'INFO', source: '无援之境', code: 'POTION_DISABLED', actorId,
          desc: '无援之境：禁用复苏与药瓶'
        }, { actorId });
      } else if (!potion || available <= 0) {
        this.services.emit('LOG', {
          level: 'WARN', code: 'POTION_UNAVAILABLE', actorId, potionId: cmd.potionId,
          desc: '未携带该药瓶'
        }, { actorId });
      } else if (used >= available) {
        this.services.emit('LOG', {
          level: 'INFO', code: 'POTION_EXHAUSTED', actorId, potionId: potion.id,
          desc: `本队 ${potion.name} 已用尽（${used}/${available}）`
        }, { actorId });
      } else {
        // 药瓶目标：须为己方存活单位（回元丹等不可作用于倒地/阵亡/断契/沉睡，4.x）
        const wanted = cmd.targetIds?.[0] ? this._unit(cmd.targetIds[0]) : actor;
        const potTarget = (wanted && wanted.side === actor.side && wanted.status === 'STANDING') ? wanted : null;
        if (!potTarget) {
          this.services.emit('LOG', {
            level: 'INFO', code: 'POTION_TARGET_INVALID', actorId, potionId: potion.id,
            desc: `${potion.name} 目标不可用（仅可作用于己方存活单位）`
          }, { actorId });
        } else {
          if (!s.flags.potionUses || typeof s.flags.potionUses !== 'object') s.flags.potionUses = { A: {}, B: {} };
          if (!s.flags.potionUses[actor.side]) s.flags.potionUses[actor.side] = {};
          s.flags.potionUses[actor.side][potion.id] = used + 1;
          if (!actor.potionUses) actor.potionUses = {};
          actor.potionUses[potion.id] = Number(actor.potionUses[potion.id] || 0) + 1;
          const ops = (potion.hooks || []).flatMap(h => h.ops || []);
          scope.potionId = potion.id;
          scope.potionTargetId = potTarget.id;
          const ctx = createContext({
            state: s, rng: this.rng, config: this.cfg, actor, target: potTarget,
            services: this.services, meta: { ...meta, potionId: potion.id }
          });
          this.dsl.executeOps(ops, ctx, { hook: 'ON_COMMAND', sourceId: potion.id, source: 'potions' });
          this.services.emit('POTION', {
            actorId, potionId: potion.id, potionName: potion.name,
            targetIds: [potTarget.id]
          }, { actorId, targetIds: [potTarget.id] });
        }
      }
      resolved.targetIds = [];
    } else if (subStrike) {
      resolved.targetIds = [];
    } else if (!isSwitch && !isSacrifice && !skipSub) {
      this.services.emit('SKILL', {
        actorId, skillId: resolved.skill, skillName: skill?.name || null,
        targetIds: [...resolved.targetIds], skipped: resolved.skipped,
        skipReason: resolved.skipReason, ultimateBonus
      }, { actorId, targetIds: [...resolved.targetIds] });
    }

    // 逐目标结算：H05 PRE_DAMAGE → H06 CALC_DAMAGE → H07–H12 → R4 顺序
    // 多段技能（hits>1）：每段独立掷命中/闪避/暴击并分别入账（4.3 / 剑影连斩 / 双焰斩）
    if (cmd.type !== 'POTION' && !subStrike) {
      const hitCount = Math.max(1, Math.floor(Number(skill?.hits ?? 1) || 1));
      const perHitSkill = hitCount > 1 && skill ? { ...skill, hits: 1 } : skill;
      for (const targetId of (resolved.targetIds || [])) {
        for (let hi = 0; hi < hitCount; hi += 1) {
          if (s.pendingInteractions.length || s.result) break;
          const tgt = this._unit(targetId);
          // 倒地目标可被同一次多段攻击的后续段数继续命中（走倒地梯度减伤）；阵亡/断绝/沉睡则终止
          if (hi > 0 && (!tgt || !['STANDING', 'DOWNED'].includes(tgt.status))) break;
          this._strike(actor, perHitSkill, targetId, {
            meta: { ...meta, hitIndex: hi + 1, hits: hitCount }, scope, ultimateBonus, preUltRp,
            isUltimate: skill?.type === '大招', checkInteract: hi === 0
          });
        }
      }
    }
    delete s.flags.pendingMods;

    // H13 ON_ACTION_DONE（行动 +15；混乱代打/蓄灵跳过/技能代发不计）
    const noActionRp = resolved.skipped === true
      || resolved.skipReason === 'confusion' || resolved.skipReason === 'substitute'
      || scope.substituteSkip === true;
    let rpGainedFromAction = 0;
    if (!noActionRp) {
      const before = actor.rp;
      this.services.gainFromAction(actor);
      rpGainedFromAction = Math.max(0, actor.rp - before);
    }
    scope.activeAttack = Number(skill?.multiplier || 0) > 0 && canAct;
    scope.rpGainedFromAction = rpGainedFromAction;
    this._runHook('ON_ACTION_DONE', hookOpts(primary));
    // 献祭爆发：进入灵契沉睡（可恢复，2 回合后归队）
    if (isSacrifice && actor.status === 'STANDING' && actor.coopId === 'coop_02') {
      transitionState(s, actor, 'DORMANT');
    }

    // 声明式请求队列消费：额外行动（机关联动）/ 形态切换（协战）/ 免费攻击（协战羁绊）
    if (!s.result && !s.pendingInteractions.length) this._consumeQueuedActions();

    // H14 ON_TURN_END（MP+10 / 灵力+1、tickStatuses）
    this._turnEnd(actor);
    this._runHook('ON_TURN_END', hookOpts(primary));

    // H15 ON_DOWNED（负血/沉睡/续契计时已在 _startRound 按回合执行，此处仅触发声明式 Hook）
    this._runHook('ON_DOWNED', hookOpts(primary));

    actor.defendFlag = cmd.type === 'DEFEND' && actor.status === 'STANDING';
    // H16 CHECK_WIN（含 R13 补天玉检查 → 全灭判负 → 100 回合三级判定）
    const winner = checkWipeAndRoundCap(s, this.cfg);
    this._runHook('CHECK_WIN', hookOpts(primary, { meta: { winner } }));
    if (winner) this._finish(winner);

    this._fillRollLogs(fromSeq);
    return s.log.slice(fromSeq).map(ev => ({ ...ev }));
  }

  _reflectCapable(unit) {
    if (!unit) return false;
    if (unit.isReflect === true || unit.reflectChance != null) return true;
    const flags = this.state.flags || {};
    return Boolean(flags.shieldFrostReflect || flags[`${unit.id}:shieldFrostReflect`]);
  }

  _turnEnd(actor) {
    const s = this.state;
    const rpCfg = this.cfg?.constants?.rp || {};
    const mpRegen = Number(rpCfg.mp?.perRoundRegen ?? this.cfg?.constants?.queue?.turnEnd?.mpRegen ?? 0);
    const spiritRegen = Number(rpCfg.spirit?.perRoundRegen ?? 0);
    if (actor.status === 'STANDING') {
      if (actor.kind === 'HERO' && mpRegen > 0) {
        actor.mp = Math.min(actor.maxMp, actor.mp + mpRegen);
        this.services.emit('MP_GAIN', {
          unitId: actor.id, amount: mpRegen, mp: actor.mp, source: 'TURN_END'
        }, { actorId: actor.id, targetIds: [actor.id] });
      } else if (actor.kind === 'PET' && spiritRegen > 0) {
        actor.spirit = Math.min(actor.maxSpirit, actor.spirit + spiritRegen);
        this.services.emit('LOG', {
          source: 'SPIRIT_REGEN', unitId: actor.id, amount: spiritRegen, spirit: actor.spirit
        }, { actorId: actor.id, targetIds: [actor.id] });
      }
    }
    tickStatuses(createContext({
      state: s, rng: this.rng, config: this.cfg,
      actor, target: null, services: this.services,
      meta: { phase: 'ON_TURN_END', unitId: actor?.id ?? null }
    }));
  }

  /** 交互法宝（玄冰鉴）：血量落入阈值时挂起等待 INTERACT_CHOICE，超时交 M20 处理 */
  _checkInteractiveArtifacts(actor, target, hpBefore, hpAfter, meta) {
    const s = this.state;
    if (s.pendingInteractions.length || s.result) return;
    const artifact = (this.cfg.artifacts || []).find(a => a.interaction?.type === 'INTERACT_REQUEST');
    if (!artifact) return;
    const limits = artifact.limits || {};
    const threshold = Number(limits.threshold ?? 0.25);
    if (!(hpBefore / target.maxHp >= threshold && hpAfter / target.maxHp < threshold && hpAfter > 0)) return;
    // 法宝持有者位于「气血落入」单位的敌方阵营（玄冰鉴：敌方落入 25% 时由持有方发起交互）
    const victimSide = target.side;
    const holder = stableGroupOrder(s.units).find(u =>
      u.side !== victimSide && u.status === 'STANDING' && u.artifactId === artifact.id) || null;
    if (!holder) return;
    const side = holder.side;
    const flags = s.flags;
    const battleKey = `interactBattle:${artifact.id}:${side}`;
    const roundKey = `interactRound:${artifact.id}:${side}:${s.round}`;
    if (limits.perBattle != null && Number(flags[battleKey] || 0) >= limits.perBattle) return;
    if (limits.perSidePerRound != null && Number(flags[roundKey] || 0) >= limits.perSidePerRound) return;
    flags[battleKey] = Number(flags[battleKey] || 0) + 1;
    flags[roundKey] = Number(flags[roundKey] || 0) + 1;

    const legal = stableGroupOrder(s.units)
      .filter(u => u.side !== side && u.status === 'STANDING' && u.hp > 0 && u.hp / u.maxHp < threshold)
      .sort((a, b) => b.speed - a.speed || b.atkMag - a.atkMag || a.groupIndex - b.groupIndex)
      .map(u => u.id);
    if (!legal.length) return;

    const spec = this._artifactStatusSpec(artifact.id);
    const applyChoice = chosenId => {
      const chosen = this._unit(chosenId);
      if (!chosen || !legal.includes(chosenId)) return false;
      const ctx = createContext({
        state: s, rng: this.rng, config: this.cfg,
        actor: holder, target: chosen, services: this.services,
        meta: { phase: 'INTERACT_RESOLVE', source: 'ARTIFACT' }
      });
      return Boolean(this.services.attachStatus(ctx, spec.statusId, spec.stacks, spec.turns, {
        chance: 1, autoSucceed: true, fromArtifact: true, fixedSuccess: true,
        noFrostOnExpire: true, sourceId: artifact.id, source: 'ARTIFACT'
      }));
    };

    // AI 持有者不发起玩家请求，按配置优先级自动选择
    if (this.mode === 'SINGLE' && holder.side === this.sideB) {
      const ok = applyChoice(legal[0]);
      this.services.emit('INTERACT_RESOLVE', {
        interactionId: `I${String(++this._interactSeq).padStart(6, '0')}`,
        artifactId: artifact.id, ownerId: holder.id, accepted: ok,
        auto: true, targetId: legal[0], reason: 'AI_AUTO'
      }, { actorId: holder.id, targetIds: [legal[0]] });
      return;
    }

    this._interactSeq += 1;
    const interaction = {
      id: `I${String(this._interactSeq).padStart(6, '0')}`,
      artifactId: artifact.id, ownerId: holder.id, sourceUnitId: target.id,
      legalTargets: [...legal], statusId: spec.statusId, stacks: spec.stacks, turns: spec.turns,
      timeoutSec: Number(this.cfg?.matchmaking?.interactionAndProtocol?.interactTimeoutSec
        ?? artifact.interaction?.deadlineSec ?? 10),
      timeoutAction: artifact.interaction?.timeoutAction || 'ABANDON',
      clockSuspended: artifact.interaction?.clockSuspended !== false,
      round: s.round, actionSeq: s.actionSeq
    };
    s.pendingInteractions.push(interaction);
    s.phase = 'INTERACT_PENDING';
    this.services.emit('INTERACT_REQUEST', {
      ...interaction,
      deadlineTs: null, // 服务端时钟（M20）按 timeoutSec 填充，内核禁 Date.now
      prompt: artifact.interaction?.name || null
    }, { actorId: holder.id, targetIds: [...legal], meta });
  }

  _artifactStatusSpec(artifactId) {
    const artifact = this._pnpIndex.get(artifactId);
    // 交互法宝（玄冰鉴）显式声明冰封规格，避免依赖永不会触发的 ON_COMMAND 钩子
    if (artifact?.limits?.statusSpec || artifact?.interaction?.statusSpec) {
      const spec = artifact.limits?.statusSpec || artifact.interaction?.statusSpec;
      return { statusId: spec.statusId, stacks: Number(spec.stacks ?? 1), turns: Number(spec.turns ?? 1), noFrostOnExpire: spec.noFrostOnExpire !== false };
    }
    for (const h of artifact?.hooks || []) {
      for (const op of h.ops || []) {
        if (op.statusId && (op.op === 'ADD_STATUS' || op.op === 'STACK_STATUS' || op.op === 'REFRESH_STATUS')) {
          return { statusId: op.statusId, stacks: Number(op.stacks ?? 1), turns: Number(op.turns ?? op.duration ?? 1) };
        }
      }
    }
    return { statusId: 'freeze', stacks: 1, turns: 1 };
  }

  _resolvePendingInteraction(command) {
    const s = this.state;
    const pending = s.pendingInteractions.shift() || null;
    if (!pending) return;
    const abandon = command.type === 'INTERACT_TIMEOUT'
      || command.choice === null || command.choice === false || command.choice === 'abandon';
    let targetId = null;
    let accepted = false;
    if (!abandon && command.choice !== undefined && command.choice !== 'abandon') {
      const wanted = Array.isArray(command.targetIds) ? command.targetIds[0] : command.choice;
      targetId = pending.legalTargets.includes(wanted) ? wanted : pending.legalTargets[0];
      const owner = this._unit(pending.ownerId);
      const target = this._unit(targetId);
      if (owner && target) {
        const ctx = createContext({
          state: s, rng: this.rng, config: this.cfg,
          actor: owner, target, services: this.services,
          meta: { phase: 'INTERACT_RESOLVE' }
        });
        accepted = Boolean(this.services.attachStatus(ctx, pending.statusId,
          pending.stacks, pending.turns, {
            chance: 1, autoSucceed: true, fromArtifact: true, fixedSuccess: true,
            noFrostOnExpire: true, sourceId: pending.artifactId, source: 'ARTIFACT'
          }));
      }
    }
    s.phase = 'ACTION';
    this.services.emit('INTERACT_RESOLVE', {
      interactionId: pending.id, artifactId: pending.artifactId,
      ownerId: pending.ownerId, accepted, abandoned: !accepted,
      targetId, reason: abandon ? 'ABANDON' : (accepted ? 'CHOSEN' : 'INVALID_TARGET')
    }, { actorId: pending.ownerId, targetIds: targetId ? [targetId] : [] });
    this._advance();
  }

  /** H16 CHECK_WIN → H17 ON_BATTLE_END */
  _finish(winner) {
    const s = this.state;
    const roundCap = Number(this.cfg?.constants?.downed?.roundCapJudgement?.roundCap ?? 100);
    s.result = {
      winner,
      endReason: s.round >= roundCap ? 'ROUND_CAP' : 'WIPE',
      rounds: s.round,
      stats: {}
    };
    s.phase = 'ENDED';
    // H16
    this._runHook('CHECK_WIN', { meta: { winner } });
    const stateHash = computeStateHash(s);
    // H17
    this._runHook('ON_BATTLE_END', { meta: { winner, stateHash } });
    s.flags.stateHash = stateHash;
    this.services.emit('BATTLE_END', {
      winner, endReason: s.result.endReason, rounds: s.round,
      stateHash, stateVersion: s.stateVersion
    });
    return s.result;
  }

  submitCommand(command) {
    const s = this.state;
    if (!s) return { ok: false, error: '战斗未开始', events: [], state: null };
    if (!command || typeof command !== 'object') return { ok: false, error: '非法命令', events: [], state: s };
    if (s.result) return { ok: false, error: '战斗已结束', events: [], state: s };
    const fromSeq = s.eventSeq;
    if (s.pendingInteractions.length) {
      if (command.type !== 'INTERACT_CHOICE' && command.type !== 'INTERACT_TIMEOUT') {
        return { ok: false, error: '存在待处理交互法宝，需提交 INTERACT_CHOICE', events: [], state: s };
      }
      this._resolvePendingInteraction(command);
      if (this.mode === 'SINGLE') this._autoAdvance();
      return { ok: true, events: s.log.slice(fromSeq).map(ev => ({ ...ev })), state: s };
    }
    if (command.type === 'INTERACT_CHOICE' || command.type === 'INTERACT_TIMEOUT') {
      return { ok: false, error: '当前无待处理交互', events: [], state: s };
    }
    const actorId = command.actorId;
    if (s.phase !== 'ACTION' || s.queue[0] !== actorId) {
      return { ok: false, error: `当前行动单位为 ${s.queue[0] || '无'}，收到 ${actorId || '空'}`, events: [], state: s };
    }
    const actor = this._unit(actorId);
    if (!actor || actor.status !== 'STANDING') {
      return { ok: false, error: '行动单位不可行动', events: [], state: s };
    }
    this._executeTurn(actor, command);
    if (!s.result && !s.pendingInteractions.length) this._advance();
    if (!s.result && this.mode === 'SINGLE') this._autoAdvance();
    return { ok: true, events: s.log.slice(fromSeq).map(ev => ({ ...ev })), state: s };
  }

  runToEnd(maxSteps = 1200) {
    if (!this.state) this.start();
    const s = this.state;
    let steps = 0;
    while (!s.result && steps < maxSteps) {
      steps += 1;
      if (s.pendingInteractions.length) {
        this.submitCommand({ type: 'INTERACT_CHOICE', choice: null });
        continue;
      }
      const actorId = s.queue[0];
      if (!actorId) { this._startRound(); continue; }
      const actor = this._unit(actorId);
      if (!actor || actor.status !== 'STANDING') { this._advance(); continue; }
      let command;
      if (this.mode === 'PVP') {
        command = this._pvpCommandQueue.shift();
        if (!command) break; // PVP 两侧均由 submitCommand 驱动
      } else {
        command = this.decideCommand
          ? this.decideCommand(s, actor, this.cfg, this.rng, this.difficulty)
          : {};
      }
      this._executeTurn(actor, command);
      if (!s.result && !s.pendingInteractions.length) this._advance();
    }
    return s;
  }

  getSnapshot() {
    const s = this.state;
    if (!s) return { stateVersion: 0, round: 0, queue: [], units: [], pendingInteractions: [], result: null };
    return {
      stateVersion: s.stateVersion,
      round: s.round,
      queue: [...s.queue],
      units: JSON.parse(JSON.stringify(s.units)),
      pendingInteractions: JSON.parse(JSON.stringify(s.pendingInteractions)),
      result: s.result ? { ...s.result } : null
    };
  }

  getEvents(sinceVersion = 0) {
    if (!this.state) return [];
    return this.state.log.filter(ev => ev.stateVersion > sinceVersion).map(ev => ({ ...ev }));
  }
}
