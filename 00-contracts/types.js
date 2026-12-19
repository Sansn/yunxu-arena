// 00-contracts/types.js — 全项目唯一状态/命令/事件结构（全体模块只读，禁止另造字段）
import { EVENT_TYPES, stableGroupOrder } from './ids.js';

export const PROTO_VERSION = '1.0.0';

export function createUnitState({
  id, side, kind, groupIndex, name, sectId = 'common', element = 'none',
  hp = 1000, mp = 100, spirit = 5, speed = 100,
  atkPhys = 100, atkMag = 100, defPhys = 50, defMag = 50, healCoeff = 1,
  critRate = 0.05, dodgeRate = 0.03, damageReduction = 0,
  skillIds = [], artifactId = null, potionIds = []
}) {
  return {
    id, side, kind, groupIndex, name, sectId, element,
    hp, maxHp: hp, mp, maxMp: mp, spirit, maxSpirit: spirit,
    rp: 0, maxRp: 200, speed,
    atkPhys, atkMag, defPhys, defMag, healCoeff,
    critRate, dodgeRate, damageReduction,
    statuses: [],               // {statusId, stacks, turns, sourceId, dotBase?, meta?}
    guardSlot: null,            // { value, turns, sourceId } 唯一槽取最高不叠乘
    shield: null,               // { amount, turns, sourceId }
    skillIds,
    skillUses: {},              // 每局次数限制
    status: 'STANDING',         // STANDING|DOWNED|DEAD|SEVERED|DORMANT
    negativeHp: 0,
    downedGain: 0,              // 倒地后每回合自动增量序列索引
    isAttacking: false,         // 连续攻击技能标记（赤焰炎宗）
    defendFlag: false,
    tauntSource: null,
    chargingStacks: 0,          // 3.4 蓄灵质押 0..3
    elementShift: null,         // { turns, uses } 五行易行
    artifactId, artifactUses: {},
    potionIds, potionUses: {},
    activeAura: 0,              // 战意层数
    marks: {}                   // 剑意 等目标标记: { targetId: stacks }
  };
}

export function createBattleState({ battleId = 'battle-0', seed = '0', masterSeed = null,
  units = [], flags = {}, waveConfig = null, buildSnapshots = {} } = {}) {
  return {
    battleId, seed, masterSeed, protoVersion: PROTO_VERSION,
    round: 0, actionSeq: 0, eventSeq: 0, stateVersion: 0,
    phase: 'INIT',
    units: stableGroupOrder(units),
    queue: [],                  // 当前回合行动队列 unitId[]
    pendingInteractions: [],    // 交互法宝挂起请求
    flags: { invertFiveElements: false, ...flags },
    waveConfig,                 // 秘境/灵波/祝福上下文（只读配置副本）
    buildSnapshots,             // 战前属性快照（公示用）
    log: [],                    // events[] 唯一事实源，实时日志与回放共用
    result: null                // { winner:'A'|'B'|'DRAW', endReason, rounds, stats }
  };
}

/** 唯一事件构造器：保证事件编号与 stateVersion 单调，事件写入 log 即事实 */
export function emitEvent(state, type, payload = {}, extra = {}) {
  if (!EVENT_TYPES.includes(type)) throw new Error(`未登记事件类型: ${type}`);
  state.eventSeq += 1;
  state.stateVersion += 1;
  const ev = {
    eventId: state.eventSeq,
    type,
    stateVersion: state.stateVersion,
    round: state.round,
    actionSeq: state.actionSeq,
    actorId: extra.actorId || null,
    targetIds: extra.targetIds || [],
    payload,
    rollLogs: extra.rollLogs || []
  };
  state.log.push(ev);
  return ev;
}

/** 命令结构：客户端仅提交决策，所有状态变更由内核裁定 */
export function makeCommand({ type = 'ACTION', actorId, skillId = null, targetIds = [], potionId = null, choice = null, seq = 0 }) {
  return { type, actorId, skillId, targetIds, potionId, choice, seq };
}
