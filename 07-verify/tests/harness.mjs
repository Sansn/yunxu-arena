// 07-verify/tests/harness.mjs — 机制/技能测试公共夹具（零依赖）
import { CONFIG } from '../../01-config/index.js';
import { createProgression } from '../../05-meta/progression.js';
import { BattleSession } from '../../04-runtime/battle-session.js';

const prog = createProgression({ storage: new Map(), cfg: CONFIG });
export const cfg = CONFIG;
export const rawBuild = () => JSON.parse(JSON.stringify(prog.getProfile().presets.single[0].build));

/** 默认双人对局（PVP 便于手动控回合）；mutator(A, B) 可改构筑 */
export function duel({ seed = 'test', mutator = null, waveConfig = null, mode = 'PVP', seedB = null } = {}) {
  const A = rawBuild(), B = rawBuild();
  if (mutator) mutator(A, B);
  const s = new BattleSession({
    cfg: CONFIG, buildA: A, buildB: B,
    masterSeed: seed, battleId: `${seed}-${seedB || 'x'}`, mode, waveConfig
  });
  s.start();
  for (const u of s.state.units) u.dodgeRate = 0;   // 隔离 3% 闪避随机
  return s;
}
export const U = (s, id) => s._unit(id);

/** 把指定单位调到队首（仅测试夹具使用，直接操纵队列） */
export function turnOf(s, id) {
  s.state.queue = [id, ...s.state.queue.filter(x => x !== id)];
  return U(s, id);
}
export const act = (s, actorId, skillId, targetIds = ['B0']) => {
  turnOf(s, actorId);
  return s.submitCommand({ type: 'ACTION', actorId, skillId, targetIds });
};
export const defend = (s, actorId) => {
  turnOf(s, actorId);
  return s.submitCommand({ type: 'DEFEND', actorId });
};
export const delay = (s, actorId) => {
  turnOf(s, actorId);
  return s.submitCommand({ type: 'DELAY', actorId });
};
export const potion = (s, actorId, potionId, targetIds = []) => {
  turnOf(s, actorId);
  return s.submitCommand({ type: 'POTION', actorId, potionId, targetIds });
};

/** 事件负载提取 */
export const payloads = (r, type) =>
  ((r && r.events) || []).filter(e => e.type === type).map(e => e.payload || {});
export const hasEvent = (r, type) => ((r && r.events) || []).some(e => e.type === type);
export const damageTo = (r, unitId) => payloads(r, 'DAMAGE')
  .filter(p => p.unitId === unitId).reduce((sum, p) => sum + Number(p.hpLoss || 0), 0);
export const statusIds = unit => (unit.statuses || []).map(x => x.statusId);

/** 微量断言 */
export function assert(cond, msg) { if (!cond) throw new Error(msg); }
export function eq(actual, expected, msg) {
  if (actual !== expected) throw new Error(`${msg || '断言失败'}: 实际 ${actual} ≠ 期望 ${expected}`);
}
export function near(actual, expected, tol, msg) {
  if (!(Math.abs(actual - expected) <= tol)) throw new Error(`${msg || '断言失败'}: 实际 ${actual} ≠ 期望 ${expected}±${tol}`);
}

/** 简易测试注册表 */
const registry = [];
export function test(name, fn) { registry.push({ name, fn }); }
export function getTests() { return registry; }

/** 直接执行一组行动，返回各步事件 */
export function runTurn(s, actorId, fn) {
  turnOf(s, actorId);
  return fn();
}

/** 让单位对目标进行普攻（强制基础技能），返回结果与事件 */
export function basicAttack(s, actorId, targetId) {
  turnOf(s, actorId);
  return act(s, actorId, 'basic_hero', [targetId]);
}
export function petBasic(s, petId, targetId) {
  turnOf(s, petId);
  return act(s, petId, 'pet_common_01', [targetId]);
}

/** 读取/写入高低血量以便造场景 */
export function setHp(s, id, ratio) {
  const u = U(s, id);
  u.hp = Math.max(1, Math.round(u.maxHp * ratio));
  return u;
}

export { BattleSession };
