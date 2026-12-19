// 07-verify/tests/resource-potion-artifact.test.mjs — 大招溢出 / 行动序列 / 药瓶 / 法宝
import {
  cfg, duel, U, turnOf, act, defend, delay, potion, payloads, hasEvent, damageTo,
  assert, eq, near, test, basicAttack
} from './harness.mjs';

const ULT = 'hero_lingxiao_05';
function ultDuel(seed, rp, mut = null) {
  const s = duel({ seed, mutator: (A, B) => {
    A.heroSlots[0].sectId = 'lingxiao';
    if (!A.heroSlots[0].skills.includes(ULT)) A.heroSlots[0].skills[3] = ULT;
    if (mut) mut(A, B);
  } });
  const a = U(s, 'A0');
  a.rp = rp;
  return s;
}
const totalDmgB = (r) => ['B0', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9']
  .reduce((sum, id) => sum + damageTo(r, id), 0);
const avgUlt = (rp, setup = null, runs = 5) => {
  let sum = 0;
  for (let i = 0; i < runs; i++) {
    const s = ultDuel(`ult-${i}`, rp);
    U(s, 'A0').critRate = 0;
    if (setup) setup(s);
    turnOf(s, 'A0');
    const r = act(s, 'A0', ULT, ['B0']);
    assert(r.ok, r.error || '大招失败');
    sum += totalDmgB(r);
  }
  return sum / runs;
};

test('大招：满 100 释放、固定扣 100、溢出结转（120→剩 20）并 +5% 伤害', () => {
  const s = ultDuel('ult-base', 120);
  const a = U(s, 'A0');
  const r = act(s, 'A0', ULT, ['B0']);
  assert(r.ok, r.error || '大招失败');
  eq(a.rp, 35, '溢出 20 结转 + 行动 +15 = 35');
  const logs = payloads(r, 'LOG').filter(p => p.source === '大招溢出');
  assert(logs.length === 1, '应有一条大招溢出日志');
  near(logs[0].overflowBonus, 0.05, 1e-9, '溢出 20 → +5%');
  const base = avgUlt(100), ov = avgUlt(120);
  near(ov / base, 1.05, 0.03, '120 RP 大招伤害倍率');
});

test('大招溢出：200 RP → 溢出 100 → +25%；满 200 保留 1 回合再 +5%（合计 +30% 上限）', () => {
  const base = avgUlt(100);
  const ov200 = avgUlt(200);
  near(ov200 / base, 1.25, 0.04, '200 RP 大招倍率');
  const withHold = avgUlt(200, (s) => {
    U(s, 'A0').rp = 200;
    s.state.queue = [];
    s._startRound();
  });
  near(withHold / base, 1.30, 0.04, '保留 1 回合后 +30% 上限');
});

test('大招释放后清零保留回合计数；RP 不足 100 时大招回退普攻', () => {
  const s = ultDuel('ult-reset', 200);
  const a = U(s, 'A0');
  s.state.queue = []; s._startRound();
  assert((s.state.flags['rpOverflowHold:A0'] || 0) >= 1, '回合开始应累计保留回合');
  act(s, 'A0', ULT, ['B0']);
  eq(s.state.flags['rpOverflowHold:A0'], 0, '释放后保留回合应清零');
  const s2 = ultDuel('ult-low', 50);
  turnOf(s2, 'A0');
  const r2 = act(s2, 'A0', ULT, ['B0']);
  const sk = payloads(r2, 'SKILL')[0];
  assert(sk && sk.skillId !== ULT, 'RP 不足应回退普攻，不应释放大招');
  assert(!payloads(r2, 'LOG').some(p => p.source === '大招溢出'), '不应结算大招溢出');
  eq(U(s2, 'A0').rp, 65, '未释放大招不扣 100，仅普攻行动 +15');
});

test('延迟行动：延迟本身不耗行动，未延迟者按速度降序；延迟者本回合末按速度升序行动，下回合恢复', () => {
  const s = duel({ seed: 'order-delay' });
  const a0 = U(s, 'A0'), a4 = U(s, 'A4');
  // A4(速度16) 比 A0(速度28) 慢：两者都延迟后，延迟段按速度升序 → A4 在 A0 前
  const r0 = delay(s, 'A0');
  assert(r0.ok, r0.error || '延迟失败');
  eq(a0.rp, 0, '延迟选择本身不发放行动 RP（实际行动时才结算）');
  const r4 = delay(s, 'A4');
  assert(r4.ok, r4.error || 'A4 延迟失败');
  const q = s.state.queue;
  const i4 = q.indexOf('A4'), i0 = q.indexOf('A0');
  assert(i4 >= 0 && i0 >= 0, `延迟者应在队列内：${q.join(',')}`);
  assert(i4 < i0, `延迟段应按速度升序（A4 先于 A0）：${q.join(',')}`);
  // 非延迟者仍按速度降序排在延迟者之前（A2 速度34 领头）
  eq(q[0], 'A2', '未延迟者领队应为最快单位 A2');
  // 延迟者在回合末（队尾）实际执行行动时照常 +15 RP
  const before = q.length;
  s.state.queue = [q[q.length - 1]]; // 仅执行最后一名延迟者
  const lastId = q[q.length - 1];
  const res = s.submitCommand({ type: 'ACTION', actorId: lastId, skillId: 'basic_hero', targetIds: [lastId === 'A0' ? 'B0' : 'B0'] });
  assert(res.ok, res.error || '延迟者应能在延迟段正常行动');
  eq(U(s, lastId).rp, 15, '延迟段实际行动 +15 RP');
  assert(before > 0, 'queue 非空');
});

test('药瓶·回元丹：回复 40% 最大气血 × 目标治疗系数；同队每瓶每局 1 次', () => {
  const s = duel({ seed: 'pot-heal' });
  const a1 = U(s, 'A1');
  a1.hp = 100;
  const r = potion(s, 'A0', 'huiyuan', ['A1']);
  assert(r.ok, r.error || '用药失败');
  const expect = Math.min(a1.maxHp, 100 + Math.round(a1.maxHp * 0.4 * a1.healCoeff));
  near(a1.hp, expect, 2, '回元丹治疗量');
  // 同队第二次使用（换人）应视为用尽
  const a2 = U(s, 'A2'); a2.hp = 100;
  turnOf(s, 'A1');
  const r2 = potion(s, 'A1', 'huiyuan', ['A2']);
  eq(payloads(r2, 'POTION').length, 0, '本队回元丹已用尽，不应再触发药瓶结算');
  assert(payloads(r2, 'LOG').some(p => p.code === 'POTION_EXHAUSTED'), '应记录药瓶用尽');
});

test('药瓶·回元丹不可作用于倒地友方；清浊散清除全部负面状态、保留增益；怒焰丹 +30 RP 且可越过 100', () => {
  const s = duel({ seed: 'pot-misc' });
  const a1 = U(s, 'A1');
  a1.statuses = [{ statusId: 'DOWNED' }];
  a1.status = 'DOWNED'; a1.hp = -20; a1.negativeHp = 20;
  const before = a1.hp;
  turnOf(s, 'A0');
  const rBad = potion(s, 'A0', 'huiyuan', ['A1']);
  eq(a1.hp, before, '倒地友方不应被回元丹治疗');
  eq(a1.status, 'DOWNED', '回元丹不扶起倒地');
  // 清浊散
  const a2 = U(s, 'A2');
  a2.statuses = [
    { statusId: 'stun', stacks: 1, turns: 1 }, { statusId: 'freeze', stacks: 1, turns: 1 },
    { statusId: 'confusion', stacks: 1, turns: 1 }, { statusId: 'burn', stacks: 1, turns: 3 },
    { statusId: 'guard', stacks: 1, turns: 2, value: 0.25 }
  ];
  a2.guardSlot = { value: 0.25, turns: 2 };
  turnOf(s, 'A0');
  const rQ = potion(s, 'A0', 'qingzhuo', ['A2']);
  const ids = (a2.statuses || []).map(x => x.statusId);
  for (const neg of ['stun', 'freeze', 'confusion', 'burn']) assert(!ids.includes(neg), `清浊散未清除 ${neg}`);
  assert(ids.includes('guard'), '清浊散不应清除守势增益');
  // 怒焰丹
  const a3 = U(s, 'A3'); a3.rp = 95;
  turnOf(s, 'A0');
  const rN = potion(s, 'A0', 'nuyan', ['A3']);
  assert(rN.ok, rN.error || '怒焰丹失败');
  eq(a3.rp, 125, '怒焰丹行动外 +30 RP 可越过 100 软上限');
});

test('L3 无援之境：禁用复苏与药瓶', () => {
  const s = duel({ seed: 'pot-l3', waveConfig: { codes: ['L3'], flags: { activeWaves: ['L3'], disableReviveAndPotion: true } } });
  const a1 = U(s, 'A1'); a1.hp = 100;
  const r = potion(s, 'A0', 'huiyuan', ['A1']);
  eq(a1.hp, 100, 'L3 下药瓶不应生效');
  assert(payloads(r, 'LOG').some(p => p.code === 'POTION_DISABLED'), '应记录药瓶禁用');
});

test('法宝·补天玉：最后站立人物倒地时在全灭判负前扶起至 20%，随后 3 回合每回合回 10%，每场 1 次', () => {
  const s = duel({ seed: 'art-butianyu' });
  // 清空 A 方所有单位的存活能力：只留 A0 站立，其余倒地
  for (const id of ['A1', 'A2', 'A3', 'A4']) { const u = U(s, id); u.status = 'DOWNED'; u.hp = -5; u.negativeHp = 5; }
  for (const id of ['A5', 'A6', 'A7', 'A8', 'A9']) { const u = U(s, id); u.status = 'SEVERED'; u.hp = 0; }
  const a0 = U(s, 'A0');
  a0.hp = 1;
  const r = basicAttack(s, 'B0', 'A0');
  assert(a0.status === 'STANDING', `补天玉应扶起最后站立人物，实际 ${a0.status} hp=${a0.hp}`);
  near(a0.hp, Math.round(a0.maxHp * 0.2), 2, '扶起至 20% 最大气血');
  const revived = payloads(r, 'REVIVE').find(p => p.unitId === 'A0' && p.source === '补天玉');
  assert(revived, '应产生补天玉 REVIVE 事件');
  eq((a0.artifactUses || {}).butianyu, 1, '每场 1 次使用计数');
  // 3 回合每回合 +10%
  const hp1 = a0.hp;
  s.state.queue = []; s._startRound();
  near(a0.hp - hp1, a0.maxHp * 0.1, 1.5, '第 1 回合补天玉回复 10%');

  s.state.queue = []; s._startRound();
  near(a0.hp - hp1, a0.maxHp * 0.2, 1.5, '第 2 回合补天玉回复 10%');
  s.state.queue = []; s._startRound();
  const hp3 = a0.hp;
  s.state.queue = []; s._startRound();
  eq(a0.hp, hp3, '3 回合后不再回复');
});

test('法宝·雷音鼓：每 3 回合开始对敌方全体造成 60% 法攻伤害', () => {
  const s = duel({ seed: 'art-leiyin', mutator: (A) => { A.heroSlots[0].artifactId = 'leiyingu'; } });
  const hpB = ['B0', 'B1', 'B2', 'B3', 'B4'].map(id => U(s, id).hp);
  s.state.queue = []; s._startRound(); // round 2
  eq(U(s, 'B0').hp, hpB[0], '非 3 倍数回合不应触发');
  s.state.queue = []; s._startRound(); // round 3
  let hit = 0;
  ['B0', 'B1', 'B2', 'B3', 'B4'].forEach((id, i) => { if (U(s, id).hp < hpB[i]) hit += 1; });
  eq(hit, 5, '第 3 回合应对敌方 5 名人物全部造成伤害');
});

test('法宝·慑魂铃：第 1 回合敌方全体获得减攻 15% 持续 3 回合', () => {
  const s = duel({ seed: 'art-shehun', mutator: (A) => { A.heroSlots[0].artifactId = 'shehunling'; } });
  for (const id of ['B0', 'B1', 'B2', 'B3', 'B4']) {
    const st = (U(s, id).statuses || []).find(x => x.statusId === 'atkDown');
    assert(st, `${id} 应获得 atkDown`);
    eq(st.turns, 3, 'atkDown 持续 3 回合');
  }
});

test('法宝·回春葫芦：友方存在 0<气血<50% 时回合开始治疗最低者（40% 法攻），2 回合冷却', () => {
  const s = duel({ seed: 'art-hulu', mutator: (A) => { A.heroSlots[0].artifactId = 'huichunhulu'; } });
  const a1 = U(s, 'A1');
  a1.hp = Math.round(a1.maxHp * 0.3);
  const hp0 = a1.hp;
  s.state.queue = []; s._startRound(); // round 2
  assert(a1.hp > hp0, `回春葫芦应治疗最低友方 ${hp0}→${a1.hp}`);
  const heal1 = a1.hp - hp0;
  const hp1 = a1.hp;
  s.state.queue = []; s._startRound(); // round 3：冷却中（2 回合 CD）
  eq(a1.hp, hp1, '冷却期内不应再次治疗');
});

test('法宝·离火镜：受击 30% 概率反弹 50% 伤害', () => {
  let reflected = 0;
  for (let i = 0; i < 20 && !reflected; i++) {
    const s = duel({ seed: `art-mirror-${i}`, mutator: (A, B) => { B.heroSlots[0].artifactId = 'lihuojing'; } });
    const a0 = U(s, 'A0');
    const r = basicAttack(s, 'A0', 'B0');
    if (payloads(r, 'DAMAGE').some(p => p.unitId === 'A0')) reflected += 1;
  }
  assert(reflected > 0, '20 次受击中应至少触发一次离火镜反弹');
});
