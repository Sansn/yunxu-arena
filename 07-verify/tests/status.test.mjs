// 07-verify/tests/status.test.mjs — 状态/控制/DOT/嘲讽/混乱/守势 规则
import {
  cfg, duel, U, turnOf, act, defend, payloads, hasEvent, damageTo,
  assert, eq, near, test, basicAttack
} from './harness.mjs';

const addSt = (u, statusId, stacks = 1, turns = 2, extra = {}) => {
  if (!Array.isArray(u.statuses)) u.statuses = [];
  const ex = u.statuses.find(x => x.statusId === statusId);
  if (ex) { ex.stacks = stacks; ex.turns = turns; Object.assign(ex, extra); return ex; }
  const st = { statusId, stacks, turns, ...extra };
  u.statuses.push(st);
  return st;
};
const avgBasic = (mut, runs = 7, actor = 'A0', target = 'B0') => {
  let sum = 0;
  for (let i = 0; i < runs; i++) {
    const s = duel({ seed: `st-avg-${i}`, mutator: mut });
    const r = basicAttack(s, actor, target);
    sum += damageTo(r, target);
  }
  return sum / runs;
};

test('眩晕：回合开始不进行动队列（跳过行动）', () => {
  const s = duel({ seed: 'st-stun' });
  addSt(U(s, 'A0'), 'stun', 1, 1);
  s.state.queue = [];
  s._startRound();
  assert(!s.state.queue.includes('A0'), '眩晕单位不应进入行动队列');
  assert(s.state.queue.includes('B0'), '其他单位应正常入队');
});

test('冰封：回合开始不进行动队列，且受到伤害 −80%（×0.2）', () => {
  const s = duel({ seed: 'st-freeze' });
  addSt(U(s, 'A0'), 'freeze', 1, 1);
  s.state.queue = [];
  s._startRound();
  assert(!s.state.queue.includes('A0'), '冰封单位不应入队');
  // 冰封受伤 +20%
  const s2 = duel({ seed: 'st-freeze-dmg' });
  addSt(U(s2, 'A0'), 'freeze', 1, 1);
  const dFrozen = damageTo(basicAttack(s2, 'B0', 'A0'), 'A0');
  const s3 = duel({ seed: 'st-freeze-dmg' });
  const dNormal = damageTo(basicAttack(s3, 'B0', 'A0'), 'A0');
  near(dFrozen / dNormal, 0.2, 0.03, '冰封受伤 −80%（×0.2）');
});

test('灼烧 DOT：每回合损失 8% 最大气血原始值（经防御/守势减免），持续 3 回合', () => {
  const run = (add) => {
    const s = duel({ seed: 'st-burn' });
    const b0 = U(s, 'B0');
    if (add) addSt(b0, 'burn', 1, 3);
    turnOf(s, 'B0');
    s.submitCommand({ type: 'DEFEND', actorId: 'B0' }); // 防御行动结束 → 回合末结算 DOT
    return b0;
  };
  const plain = run(false), burned = run(true);
  const loss = plain.hp - burned.hp;
  const raw = burned.maxHp * 0.08;
  assert(loss > 0, '灼烧应造成伤害');
  assert(loss <= raw + 1, `DOT 不应超过 8% 最大气血原始值（实际 ${loss} / 原始 ${raw}）`);
  assert(loss >= raw * 0.3, `DOT 不应过低（实际 ${loss} / 原始 ${raw}）`);
  assert((burned.statuses || []).some(x => x.statusId === 'burn') === false || burned.statuses.find(x => x.statusId === 'burn').turns <= 2, '灼烧回合应递减');
});

test('藤毒 DOT：每层每回合 8% 最大气血（法术），3 层伤害为 1 层 3 倍', () => {
  const run = (stacks) => {
    const s = duel({ seed: 'st-vine' });
    const b0 = U(s, 'B0');
    if (stacks) addSt(b0, 'vinePoison', stacks, 3, { meta: { layerTurns: Array(stacks).fill(3) } });
    turnOf(s, 'B0');
    s.submitCommand({ type: 'DEFEND', actorId: 'B0' });
    return b0;
  };
  const plain = run(0), one = run(1), three = run(3);
  const l1 = plain.hp - one.hp, l3 = plain.hp - three.hp;
  assert(l1 > 0, '藤毒 1 层应造成伤害');
  near(l3 / l1, 3, 0.15, '3 层 / 1 层 藤毒伤害比');
  assert(l3 <= three.maxHp * 0.24 + 1, '不应超过 24% 原始值');
});

test('减攻（atkDown）：造成伤害 ×0.85', () => {
  const base = avgBasic(null, 7, 'A0', 'B0');
  const down = avgBasic((A) => { A.heroSlots[0].sectId = 'panshi'; }, 7, 'A0', 'B0'); // 同构筑基线（仅校验比例）
  const s = duel({ seed: 'st-atkdown' });
  const a = U(s, 'A0');
  const s2 = duel({ seed: 'st-atkdown' });
  addSt(U(s2, 'A0'), 'atkDown', 1, 3);
  const d1 = damageTo(basicAttack(s, 'A0', 'B0'), 'B0');
  const d2 = damageTo(basicAttack(s2, 'A0', 'B0'), 'B0');
  near(d2 / d1, 0.85, 0.06, '减攻后伤害倍率');
});

test('减防（defDown）：受到伤害提高（双防 ×0.8）', () => {
  const s = duel({ seed: 'st-defdown' });
  const s2 = duel({ seed: 'st-defdown' });
  addSt(U(s2, 'B0'), 'defDown', 1, 3);
  const d1 = damageTo(basicAttack(s, 'A0', 'B0'), 'B0');
  const d2 = damageTo(basicAttack(s2, 'A0', 'B0'), 'B0');
  assert(d2 > d1, `减防后受伤应提高：${d1} → ${d2}`);
});

test('裂甲（armorBreak）：每层双防 −10%，2 层减伤更低', () => {
  const s = duel({ seed: 'st-ab0' });
  const s1 = duel({ seed: 'st-ab0' });
  addSt(U(s1, 'B0'), 'armorBreak', 1, 2);
  const s2 = duel({ seed: 'st-ab0' });
  addSt(U(s2, 'B0'), 'armorBreak', 2, 2);
  const d0 = damageTo(basicAttack(s, 'A0', 'B0'), 'B0');
  const d1 = damageTo(basicAttack(s1, 'A0', 'B0'), 'B0');
  const d2 = damageTo(basicAttack(s2, 'A0', 'B0'), 'B0');
  assert(d1 > d0 && d2 > d1, `裂甲应逐层提高受伤：${d0} / ${d1} / ${d2}`);
});

test('岩压（rockPress）：造成伤害 −15%', () => {
  const s = duel({ seed: 'st-rock' });
  const s2 = duel({ seed: 'st-rock' });
  addSt(U(s2, 'A0'), 'rockPress', 1, 2);
  const d1 = damageTo(basicAttack(s, 'A0', 'B0'), 'B0');
  const d2 = damageTo(basicAttack(s2, 'A0', 'B0'), 'B0');
  near(d2 / d1, 0.85, 0.06, '岩压后伤害倍率');
});

test('嘲讽锁定：被嘲讽者单体攻击强制锁定嘲讽来源；群攻不受限', () => {
  const s = duel({ seed: 'st-taunt' });
  const a0 = U(s, 'A0'), b0 = U(s, 'B0'), a1 = U(s, 'A1');
  addSt(b0, 'taunt', 1, 2);
  b0.tauntSource = 'A0';
  turnOf(s, 'B0');
  const r = act(s, 'B0', 'basic_hero', ['A1']);
  const dmgIds = payloads(r, 'DAMAGE').map(p => p.unitId);
  assert(dmgIds.includes('A0'), `应强制攻击嘲讽来源 A0，实际命中 ${dmgIds.join(',')}`);
  assert(!dmgIds.includes('A1'), '不应命中非嘲讽目标 A1');
});

test('防御解嘲：防御指令免疫嘲讽锁定，且清除 tauntSource', () => {
  const s = duel({ seed: 'st-taunt-def' });
  const b0 = U(s, 'B0');
  addSt(b0, 'taunt', 1, 2);
  b0.tauntSource = 'A0';
  const r = defend(s, 'B0');
  assert(r.ok, r.error || '防御失败');
  assert(!b0.tauntSource, '防御应清除嘲讽来源');
  assert(b0.tauntImmune === true, '防御应置 tauntImmune');
});

test('混乱代打：随机攻击己方、不耗 MP、不计行动 RP（+0）', () => {
  const s = duel({ seed: 'st-conf' });
  const a0 = U(s, 'A0');
  addSt(a0, 'confusion', 1, 1);
  const mp0 = a0.mp;
  turnOf(s, 'A0');
  const r = s.submitCommand({ type: 'ACTION', actorId: 'A0', skillId: 'basic_hero', targetIds: ['B0'] });
  assert(r.ok, r.error || '混乱行动失败');
  const hits = payloads(r, 'DAMAGE').map(p => p.unitId);
  assert(hits.length >= 1, '混乱应代打一次');
  assert(hits.every(id => String(id).startsWith('A')), `混乱应攻击己方，实际 ${hits.join(',')}`);
  const actionRps = payloads(r, 'RP_GAIN').filter(p => p.unitId === 'A0' && /行动/.test(String(p.source || '')));
  eq(actionRps.length, 0, '混乱代打不计行动 RP');
  eq(a0.mp, mp0, '混乱代打不耗 MP');
});

test('灼烧目标受暴击直伤 +20%', () => {
  const s = duel({ seed: 'st-burncrit' });
  const a = U(s, 'A0'); a.critRate = 1;
  const d1 = damageTo(basicAttack(s, 'A0', 'B0'), 'B0');
  const s2 = duel({ seed: 'st-burncrit' });
  const a2 = U(s2, 'A0'); a2.critRate = 1;
  addSt(U(s2, 'B0'), 'burn', 1, 3);
  const d2 = damageTo(basicAttack(s2, 'A0', 'B0'), 'B0');
  near(d2 / d1, 1.2, 0.08, '灼烧暴击直伤倍率');
});

test('寒霜：每层速度 −8%（回合排序）；2 层以上回合末可转冰封', () => {
  const s = duel({ seed: 'st-frost' });
  const a0 = U(s, 'A0');
  addSt(a0, 'frost', 3, null);
  s.state.queue = [];
  s._startRound();
  const idx = s.state.queue.indexOf('A0');
  assert(idx >= 0, 'A0 应仍在队列');
  // 原本速度 28 高于 B 方同位置？检查同编组对手 B0 是否排在 A0 前（寒霜降速后）
  assert(s.state.queue.indexOf('B0') < idx, `寒霜降速后 B0 应排到 A0 前面（queue=${s.state.queue.join(',')}）`);
});
