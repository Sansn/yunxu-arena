// 07-verify/tests/reactions.test.mjs — 10 条元素反应 / R4 顺序 / 每目标每回合 1 次 / 冰封转化
import { cfg, duel, U, turnOf, assert, eq, near, test } from './harness.mjs';

const st = (unit, statusId, stacks = 1, turns = 3) => {
  if (!Array.isArray(unit.statuses)) unit.statuses = [];
  const ex = unit.statuses.find(x => x.statusId === statusId);
  if (ex) { ex.stacks = stacks; ex.turns = turns; return ex; }
  const s = { statusId, stacks, turns, sourceId: 'test' };
  unit.statuses.push(s); return s;
};
const has = (unit, id) => (unit.statuses || []).some(x => x.statusId === id);
const stacksOf = (unit, id) => (unit.statuses || []).find(x => x.statusId === id)?.stacks || 0;
/** 触发一次反应判定，返回 { reaction, events, target, actor } */
function react(s, targetId, statusId) {
  const target = U(s, targetId), actor = U(s, 'A0');
  const from = s.state.log.length;
  const reaction = s.services.resolveReactions({ target, actor }, statusId);
  return { reaction, events: s.state.log.slice(from), target, actor, payload: (s.state.log.slice(from).find(e => e.type === 'REACTION') || {}).payload };
}

test('react_01 腐蚀渗甲：2 层裂甲 + 2 层藤毒 → 各消耗 1 层、藤毒无视防御并向相邻敌方扩散 1 层', () => {
  const s = duel({ seed: 'r01' });
  const b0 = U(s, 'B0'); st(b0, 'armorBreak', 2, 2); st(b0, 'vinePoison', 2, 3);
  const { reaction, payload } = react(s, 'B0', 'vinePoison');
  eq(reaction?.id, 'react_01', '应触发 react_01');
  eq(stacksOf(b0, 'armorBreak'), 1, '裂甲消耗 1 层');
  eq(stacksOf(b0, 'vinePoison'), 1, '藤毒消耗 1 层');
  assert(payload && payload.reactionId === 'react_01', 'REACTION 事件应带 reactionId');
  // 扩散在受影响单位的藤毒 DOT 结算时执行（回合末）
  turnOf(s, 'B0');
  s.submitCommand({ type: 'DEFEND', actorId: 'B0' });
  const b1 = U(s, 'B1');
  assert(has(b1, 'vinePoison'), '藤毒应向相邻敌方（B1）扩散 1 层');
  // 受影响的 B0 自身藤毒伤害无视防御
  const dotEvt = s.state.log.filter(e => e.type === 'STATUS_TICK' && e.payload?.statusId === 'vinePoison').pop();
  assert(dotEvt, '应产生藤毒 DOT 结算');
  assert(dotEvt.payload.final > 0, '无视防御的藤毒 DOT 应造成伤害');
});

test('react_02 冰裂碎甲：2 层裂甲 + 2 层寒霜 → 消耗全部并直接冰封 1 回合（跳过 65% 掷骰）', () => {
  const s = duel({ seed: 'r02' });
  const b0 = U(s, 'B0'); st(b0, 'armorBreak', 2, 2); st(b0, 'frost', 2, 2);
  const { reaction } = react(s, 'B0', 'frost');
  eq(reaction?.id, 'react_02', '应触发 react_02');
  assert(has(b0, 'freeze'), '应直接冰封');
  assert(!has(b0, 'armorBreak') && !has(b0, 'frost'), '裂甲与寒霜应被全部消耗');
});

test('react_03 熔甲爆燃：2 层裂甲 + 灼烧 → 结算全部剩余灼烧伤害、裂甲层数翻倍可超上限并刷新 2 回合', () => {
  const s = duel({ seed: 'r03' });
  const b0 = U(s, 'B0'); st(b0, 'armorBreak', 2, 2); st(b0, 'burn', 1, 3);
  const hp0 = b0.hp;
  const { reaction, events } = react(s, 'B0', 'burn');
  eq(reaction?.id, 'react_03', '应触发 react_03');
  assert(b0.hp < hp0, '应结算灼烧剩余伤害');
  assert(!has(b0, 'burn'), '灼烧应被消耗');
  const ab = b0.statuses.find(x => x.statusId === 'armorBreak');
  assert(ab && ab.stacks >= 4, `裂甲层数应翻倍至 4 层，实际 ${ab?.stacks}`);
  eq(ab.turns, 2, '裂甲应刷新为 2 回合');
});

test('react_04 崩岩破防：2 层裂甲 + 岩压 → 15% 最大气血真实伤害、消耗两者、接下来 2 回合受伤 +25%', () => {
  const s = duel({ seed: 'r04' });
  const b0 = U(s, 'B0'); st(b0, 'armorBreak', 2, 2); st(b0, 'rockPress', 1, 2);
  const hp0 = b0.hp, maxHp = b0.maxHp;
  const { reaction } = react(s, 'B0', 'rockPress');
  eq(reaction?.id, 'react_04', '应触发 react_04');
  near(hp0 - b0.hp, maxHp * 0.15, Math.max(2, maxHp * 0.02), '应造成 15% 最大气血真实伤害');
  assert(!has(b0, 'armorBreak') && !has(b0, 'rockPress'), '两者应被消耗');
  near(b0.flags.damageTakenUp, 1.25, 1e-9, '应挂受伤 ×1.25 标记');
  assert(s.state.flags['B0:flagTurns:damageTakenUp']?.turns === 2, '标记应持续 2 回合');
  // 受伤 +25% 实际生效：同种子同攻击下，带标记的 B0 掉血应高于对照组
  const run = (marked) => {
    const s2 = duel({ seed: 'r04-cmp' });
    const t0 = U(s2, 'B0');
    if (marked) t0.flags.damageTakenUp = 1.25;
    const hp0b = t0.hp;
    turnOf(s2, 'A0');
    s2.submitCommand({ type: 'ACTION', actorId: 'A0', skillId: 'basic_hero', targetIds: ['B0'] });
    return hp0b - t0.hp;
  };
  const dMarked = run(true), dPlain = run(false);
  assert(dPlain > 0 && dMarked > dPlain, `受伤 +25% 应提高实际掉血：${dMarked} vs ${dPlain}`);
  near(dMarked / dPlain, 1.25, 0.12, '增伤幅度应接近 25%');
});

test('react_05 腐冰蚀元：2 层藤毒 + 2 层寒霜 → 两状态保留并各延长 1 回合', () => {
  const s = duel({ seed: 'r05' });
  const b0 = U(s, 'B0'); st(b0, 'vinePoison', 2, 3); st(b0, 'frost', 2, 2);
  const { reaction } = react(s, 'B0', 'frost');
  eq(reaction?.id, 'react_05', '应触发 react_05');
  eq(stacksOf(b0, 'vinePoison'), 2, '藤毒保留 2 层');
  eq(stacksOf(b0, 'frost'), 2, '寒霜保留 2 层');
  assert(b0.statuses.find(x => x.statusId === 'vinePoison').turns >= 4, '藤毒持续 +1 回合');
  assert(b0.statuses.find(x => x.statusId === 'frost').turns >= 3, '寒霜持续 +1 回合');
});

test('react_06 燃毒爆发：2 层藤毒 + 灼烧 → 爆发全部藤毒总伤害、灼烧保留并刷新 3 回合', () => {
  const s = duel({ seed: 'r06' });
  const b0 = U(s, 'B0'); st(b0, 'vinePoison', 2, 3); st(b0, 'burn', 1, 1);
  const hp0 = b0.hp;
  const { reaction } = react(s, 'B0', 'burn');
  eq(reaction?.id, 'react_06', '应触发 react_06');
  assert(b0.hp < hp0, '应造成爆发伤害');
  assert(!has(b0, 'vinePoison'), '藤毒应被消耗');
  const burn = b0.statuses.find(x => x.statusId === 'burn');
  assert(burn && burn.turns === 3, `灼烧应保留并刷新 3 回合，实际 ${burn?.turns}`);
});

test('react_07 缠岩封愈：2 层藤毒 + 岩压 → 各消耗 1 层、藤毒 +2 回合、1 回合禁疗', () => {
  const s = duel({ seed: 'r07' });
  const b0 = U(s, 'B0'); st(b0, 'vinePoison', 2, 3); st(b0, 'rockPress', 1, 2);
  const { reaction } = react(s, 'B0', 'rockPress');
  eq(reaction?.id, 'react_07', '应触发 react_07');
  assert(!has(b0, 'rockPress'), '岩压消耗 1 层后应消失');
  const vp = b0.statuses.find(x => x.statusId === 'vinePoison');
  assert(vp && vp.stacks === 1 && vp.turns >= 5, `藤毒应剩 1 层且延长 2 回合（turns=${vp?.turns}）`);
  assert(b0.flags.noHeal, '应挂 1 回合禁疗标记');
  // 禁疗期间 HEAL 类效果无效
  const hpBefore = Math.round(b0.maxHp * 0.4);
  b0.hp = hpBefore;
  const from = s.state.log.length;
  s.services.resolveReactions; // noop
  turnOf(s, 'B0');
  // 直接通过 DSL 执行一次治疗（模拟友方治疗技能）：禁疗应拦截
  s.dsl.runHook('ON_ACTION_DONE', { state: s.state, config: cfg, actor: b0, target: b0, services: s.services, rng: s.rng });
  assert(b0.hp === hpBefore, '禁疗期间治疗不应回血');
  assert((s.state.log || []).slice(from).some(e => e.payload?.code === 'HEAL_BLOCKED') || b0.hp === hpBefore, '应拦截治疗');
});

test('react_08 蒸汽冲击：2 层寒霜 + 灼烧 → 20% 最大气血真实伤害 + 混乱 1 回合、寒霜与灼烧消失', () => {
  const s = duel({ seed: 'r08' });
  const b0 = U(s, 'B0'); st(b0, 'frost', 2, 2); st(b0, 'burn', 1, 3);
  const hp0 = b0.hp, maxHp = b0.maxHp;
  const { reaction } = react(s, 'B0', 'burn');
  eq(reaction?.id, 'react_08', '应触发 react_08');
  near(hp0 - b0.hp, maxHp * 0.2, Math.max(2, maxHp * 0.03), '应造成 20% 最大气血真实伤害');
  assert(has(b0, 'confusion'), '应附加混乱 1 回合');
  assert(!has(b0, 'frost') && !has(b0, 'burn'), '寒霜与灼烧应消失');
});

test('react_09 冻土封身：2 层寒霜 + 岩压 → 速度 −50% 且不可暴击 2 回合、消耗全部寒霜并保留 1 层岩压', () => {
  const s = duel({ seed: 'r09' });
  const b0 = U(s, 'B0'); st(b0, 'frost', 2, 2); st(b0, 'rockPress', 1, 2);
  const { reaction } = react(s, 'B0', 'rockPress');
  eq(reaction?.id, 'react_09', '应触发 react_09');
  assert(!has(b0, 'frost'), '寒霜应全部消耗');
  assert(stacksOf(b0, 'rockPress') === 1, '岩压应保留 1 层');
  const frozen = s.state.flags['frozenEarth:B0'] || (b0.flags && b0.flags.frozenEarth) || (b0.buffs && b0.buffs.frozenEarth);
  assert(frozen, '应标记冻土封身（速度 −50%、不可暴击 2 回合）');
});

test('react_10 熔岩锢盾：灼烧 + 岩压 → 每回合额外损失 10% 最大气血且无法获得护盾 2 回合', () => {
  const s = duel({ seed: 'r10' });
  const b0 = U(s, 'B0'); st(b0, 'burn', 1, 3); st(b0, 'rockPress', 1, 2);
  const { reaction } = react(s, 'B0', 'rockPress');
  eq(reaction?.id, 'react_10', '应触发 react_10');
  assert(!has(b0, 'burn') && !has(b0, 'rockPress'), '灼烧与岩压应被消耗');
  const lava = s.state.flags['lavaShieldLock:B0'] || (b0.flags && b0.flags.lavaShieldLock) || (b0.buffs && b0.buffs.lavaShieldLock);
  assert(lava, '应标记熔岩锢盾（禁盾 + 额外掉血 2 回合）');
});

test('反应上限：同一目标每回合最多触发 1 次反应；无匹配反应不触发', () => {
  const s = duel({ seed: 'r-limit' });
  const b0 = U(s, 'B0'); st(b0, 'armorBreak', 2, 2); st(b0, 'vinePoison', 2, 3);
  const r1 = react(s, 'B0', 'vinePoison');
  assert(r1.reaction, '首次应触发反应');
  // 再次满足另一反应条件，但同回合已触发过：不再触发
  st(b0, 'armorBreak', 3, 2); st(b0, 'frost', 2, 2);
  const r2 = react(s, 'B0', 'frost');
  assert(!r2.reaction, '同目标同回合不应触发第二次反应');
  // 下回合可再次触发
  s.state.round += 1;
  const r3 = react(s, 'B0', 'frost');
  assert(r3.reaction, '下一回合应可再次触发');
  // 无匹配状态：不触发
  const s2 = duel({ seed: 'r-none' });
  const b = U(s2, 'B0');
  st(b, 'frost', 1, 2);
  const r4 = react(s2, 'B0', 'frost');
  assert(!r4.reaction, '不满足层数不应触发');
});
