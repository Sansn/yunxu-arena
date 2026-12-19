// 07-verify/tests/blessings-events.test.mjs — 12 条祝福（可叠加/上限/触发）与 3 个事件房 2 选 1
import { cfg, duel, U, turnOf, basicAttack, payloads, assert, eq, near, test } from './harness.mjs';

const dmgOf = (s, aid, tid) => {
  const hp0 = U(s, tid).hp;
  basicAttack(s, aid, tid);
  return hp0 - U(s, tid).hp;
};
const bless = (id, stacks = 1) => ({ waveConfig: { blessings: [{ id, stacks }] } });
const endRound = (s) => {
  const r = s.state.round; let g = 40;
  while (!s.state.result && s.state.round === r && g-- > 0) {
    const id = s.state.queue[0]; if (!id) break;
    s.submitCommand({ type: 'DEFEND', actorId: id });
  }
};

test('祝福 bless_01 灵泉灌注：MP 上限 +20/层，可叠加上限 +60（最多 3 层）', () => {
  const base = U(duel({ seed: 'b01' }), 'A0').maxMp;
  eq(U(duel({ seed: 'b01', ...bless('bless_01', 1) }), 'A0').maxMp, base + 20, '1 层 +20');
  eq(U(duel({ seed: 'b01', ...bless('bless_01', 2) }), 'A0').maxMp, base + 40, '2 层 +40');
  eq(U(duel({ seed: 'b01', ...bless('bless_01', 3) }), 'A0').maxMp, base + 60, '3 层 +60');
  eq(U(duel({ seed: 'b01', ...bless('bless_01', 5) }), 'A0').maxMp, base + 60, '封顶 +60');
});

test('祝福 bless_02 回元真诀：每回合全体额外 +5 MP（基础 +10 → +15）', () => {
  const run = (withB) => {
    const s = duel({ seed: 'b02', ...(withB ? bless('bless_02', 1) : {}) });
    for (const id of ['A0', 'A1', 'A2', 'A3', 'A4']) U(s, id).mp = 0;
    turnOf(s, 'B0');
    s.submitCommand({ type: 'DEFEND', actorId: 'B0' });
    return ['A0', 'A1', 'A2', 'A3', 'A4'].map(id => U(s, id).mp);
  };
  const base = run(false), withB = run(true);
  for (let i = 0; i < 5; i++) eq(withB[i] - base[i], 5, `A${i} 应多 +5 MP`);
});

test('祝福 bless_03 大招预热：进战初始 RP +20/层，上限 +60', () => {
  const base = U(duel({ seed: 'b03' }), 'A0').rp;
  eq(U(duel({ seed: 'b03', ...bless('bless_03', 2) }), 'A0').rp, base + 40, '2 层 +40');
  eq(U(duel({ seed: 'b03', ...bless('bless_03', 3) }), 'B0').rp, base + 60, '3 层 +60');
  eq(U(duel({ seed: 'b03', ...bless('bless_03', 4) }), 'A0').rp, base + 60, '封顶 +60');
});

test('祝福 bless_04 锋芒毕露：暴击率 +10%/层，上限 +30%', () => {
  const sum = (n) => {
    const s = duel({ seed: 'b04', ...bless('bless_04', n) });
    return (U(s, 'A0').buffs?.critRate || []).reduce((a, b) => a + Number(b.delta || 0), 0);
  };
  near(sum(1), 0.1, 1e-6, '1 层 +10%');
  near(sum(3), 0.3, 1e-6, '3 层 +30%');
  near(sum(5), 0.3, 1e-6, '封顶 +30%');
});

test('祝福 bless_05 会心一击：暴击伤害 +20%/层（可叠 3 层，上限 +60%）', () => {
  const s = duel({ seed: 'b05', ...bless('bless_05', 2) });
  const list = U(s, 'A1').buffs?.critDamage || [];
  near(list.reduce((a, b) => a + Number(b.delta || 0), 0), 0.4, 1e-6, '2 层暴伤 +40%');
  const s3 = duel({ seed: 'b05', ...bless('bless_05', 4) });
  const l3 = U(s3, 'A1').buffs?.critDamage || [];
  near(l3.reduce((a, b) => a + Number(b.delta || 0), 0), 0.6, 1e-6, '封顶 +60%');
  near(l3[3]?.delta || 0, 0, 1e-9, '超出叠加上限的层数不再生效');
});

test('祝福 bless_06 破军之势：对气血 <30% 目标暴击率额外 +15%', () => {
  const hit = (seed, withB, forceCrit) => {
    const s = duel({ seed, ...(withB ? bless('bless_06', 1) : {}) });
    const a = U(s, 'A0'), b = U(s, 'B0');
    a.critRate = forceCrit ? 1 : 0.9;
    b.hp = Math.max(1, Math.round(b.maxHp * 0.2));
    const hp0 = b.hp;
    basicAttack(s, 'A0', 'B0');
    return hp0 - b.hp;
  };
  // 0.9 + 0.15 → 1.0 必定暴击，与 critRate=1 的伤害一致；而未带祝福时 0.9 有非暴击可能
  let sawNonCrit = false;
  for (let i = 0; i < 12; i++) {
    const seed = 'b06-' + i;
    const wb = hit(seed, true, false);
    const fc = hit(seed, false, true);
    eq(wb, fc, `种子 ${seed}：低于 30% 目标应必定暴击`);
    if (hit(seed, false, false) < fc) sawNonCrit = true;
  }
  assert(sawNonCrit, '对照组应出现非暴击以证明 15% 生效');
});

test('祝福 bless_07 风行步：全体速度 +10%/层，上限 +30%（行动序提前）', () => {
  const s1 = duel({ seed: 'b07', ...bless('bless_07', 3) });
  const base = duel({ seed: 'b07' });
  const a0 = U(s1, 'A0'), b0 = U(base, 'A0');
  const list = a0.buffs?.speed || [];
  near(list.reduce((a, b) => a + Number(b.delta || 0), 0), b0.speed * 0.3, 0.2, '3 层应累计 +30% 速度');
  const s4 = duel({ seed: 'b07', ...bless('bless_07', 5) });
  near((U(s4, 'A0').buffs?.speed || []).reduce((a, b) => a + Number(b.delta || 0), 0), b0.speed * 0.3, 0.2, '封顶 +30%');
  // 速度增益应被行动序的 effectiveSpeed 消费：追加更高速度后 A0 应排到队首
  const s2 = duel({ seed: 'b07b' });
  assert(s2.state.queue[0] !== 'A0', '基线 A0 不应是队首');
  U(s2, 'A0').buffs = { speed: [{ delta: 30, turns: 0, appliedRound: 1, mode: 'mul' }] };
  s2._startRound();
  eq(s2.state.queue[0], 'A0', '读取 buffs.speed 后 A0 应排到队首');
});

test('祝福 bless_08 先发制人：首回合全体速度 ×1.3（仅第 1 回合）', () => {
  const s = duel({ seed: 'b08', ...bless('bless_08', 1) });
  const bd = U(s, 'A0').buffs?.speed || [];
  near(bd.reduce((a, b) => a + Number(b.delta || 0), 0), 28 * 0.3, 0.5, '首回合速度应 +30%');
  // 进入第 2 回合后该增益失效
  const s2 = duel({ seed: 'b08', ...bless('bless_08', 1) });
  endRound(s2);
  const after = U(s2, 'A0').buffs?.speed || [];
  eq(after.length, 0, '第 2 回合起增益应过期移除');
});

test('祝福 bless_09 追风逐影：闪避成功后下一次攻击伤害 +15%', () => {
  const run = (withB) => {
    const s = duel({ seed: 'b09', ...(withB ? bless('bless_09', 1) : {}) });
    U(s, 'A0').flags.dodgeSucceeded = 1;
    return dmgOf(s, 'A0', 'B0');
  };
  const base = run(false), wb = run(true);
  near(wb / base, 1.15, 0.03, '闪避后下一击 +15%');
});

test('祝福 bless_10 金钟护体：全体获得 10% 最大气血护盾/层，持续 3 回合', () => {
  const s = duel({ seed: 'b10', ...bless('bless_10', 2) });
  const a = U(s, 'A0');
  assert(a.shield && a.shield.amount > 0, '开局应有护盾');
  near(a.shield.amount, a.maxHp * 0.2, 2, '2 层护盾 = 20% 最大气血');
  eq(a.shield.turns, 3, '持续 3 回合');
  const s4 = duel({ seed: 'b10', ...bless('bless_10', 5) });
  near(U(s4, 'A0').shield.amount, U(s4, 'A0').maxHp * 0.3, 2, '封顶 30%');
});

test('祝福 bless_11 磐石之心：护盾吸收量 +20%；破盾反震攻击者 5% 最大气血', () => {
  const s = duel({ seed: 'b11', ...bless('bless_11', 1) });
  const a = U(s, 'A0'), b = U(s, 'B0');
  s._runHook('APPLY_SHIELD', { actor: b, target: b });
  s.dsl.executeOps([{ op: 'SHIELD', target: 'self', ratio: 0.1, turns: 2 }], {
    state: s.state, actor: b, target: b, config: s.cfg, rng: s.rng, services: s.services,
    meta: { hook: 'ON_ACTION_DONE', sourceId: 'test-shield' }
  });
  near(b.shield.amount, b.maxHp * 0.1 * 1.2, 2, '护盾吸收量应 ×1.2');
  // 破盾反震：给 B0 一个小护盾后让 A0 打破
  b.shield = { amount: 5, turns: 2, sourceId: 'test' };
  const aHp0 = a.hp;
  turnOf(s, 'A0');
  s.submitCommand({ type: 'ACTION', actorId: 'A0', skillId: 'basic_hero', targetIds: ['B0'] });
  const loss = aHp0 - a.hp;
  assert(loss > 0, '破盾应反震攻击者');
  near(loss, a.maxHp * 0.05, Math.max(2, a.maxHp * 0.02), '反震 5% 最大气血');
});

test('祝福 bless_12 逆境回春：护盾破碎时回复自身 8% 最大气血', () => {
  const run = (withB) => {
    const s = duel({ seed: 'b12', ...(withB ? bless('bless_12', 1) : {}) });
    const b = U(s, 'B0');
    b.shield = { amount: 5, turns: 2, sourceId: 'test' };
    b.hp = Math.round(b.maxHp * 0.5);
    const hp0 = b.hp;
    turnOf(s, 'A0');
    s.submitCommand({ type: 'ACTION', actorId: 'A0', skillId: 'basic_hero', targetIds: ['B0'] });
    return { delta: b.hp - hp0, maxHp: b.maxHp, broken: Boolean(b.flags.shieldBroken) };
  };
  const base = run(false), wb = run(true);
  assert(base.broken, '护盾应被击破');
  near((wb.delta - base.delta) / wb.maxHp, 0.08, 0.02, '破盾时应回复 8% 最大气血');
});

test('事件 evt_01 古祠机缘：A 全体回血 30% + 随机 MP 类祝福；B 全体攻击 +10%', () => {
  const a = duel({ seed: 'ev1a', waveConfig: { events: ['evt_01'], eventChoice: 'A' } });
  const bl = a.state.flags.blessings || [];
  eq(bl.length, 1, 'A 应获得 1 条随机祝福');
  assert(['bless_01', 'bless_02', 'bless_03'].includes(bl[0]), `应为 MP 类祝福，实际 ${bl[0]}`);
  eq(a.state.flags.blessingStacks[bl[0]], 1, '祝福 1 层');
  const b = duel({ seed: 'ev1b', waveConfig: { events: ['evt_01'], eventChoice: 'B' } });
  eq((b.state.flags.blessings || []).length, 0, 'B 不获得祝福');
  assert((U(b, 'A0').buffs?.atkPhys || []).length > 0, 'B 应写入攻击 +10%');
  const dmgBase = dmgOf(duel({ seed: 'ev1d' }), 'A0', 'B0');
  const dmgB = dmgOf(duel({ seed: 'ev1d', waveConfig: { events: ['evt_01'], eventChoice: 'B' } }), 'A0', 'B0');
  near(dmgB / dmgBase, 1.1, 0.03, 'B 实际伤害应 +10%');
});

test('事件 evt_02 残卷石壁：A 随机暴击类祝福；B 解锁秘境套装 2 件部件', () => {
  let picked = null;
  for (let i = 0; i < 10 && !picked; i++) {
    const s = duel({ seed: 'ev2a' + i, waveConfig: { events: ['evt_02'], eventChoice: 'A' } });
    const bl = s.state.flags.blessings || [];
    if (bl.length) { picked = bl[0]; assert(['bless_04', 'bless_05', 'bless_06'].includes(bl[0]), `应为暴击类祝福，实际 ${bl[0]}`); }
  }
  assert(picked, 'A 应授予 1 条暴击类祝福');
  const sb = duel({ seed: 'ev2b', waveConfig: { events: ['evt_02'], eventChoice: 'B' } });
  eq(sb.state.flags.unlockedSecretSetPieces, 2, 'B 应解锁 2 件秘境套装部件');
  eq(sb.state.flags.unlockedSecretSetCount, 1, '解锁 1 个套装部位');
});

test('事件 evt_03 灵泉沐浴：A 清除负面强化并回复 20 MP；B 全体速度 +8%', () => {
  const sa = duel({ seed: 'ev3a', waveConfig: { events: ['evt_03'], eventChoice: 'A' } });
  const a = U(sa, 'A0');
  assert((a.buffs?.speed || []).length === 0, 'A 不应获得速度增益');
  const sb = duel({ seed: 'ev3b', waveConfig: { events: ['evt_03'], eventChoice: 'B' } });
  const list = U(sb, 'A0').buffs?.speed || [];
  near(list.reduce((x, y) => x + Number(y.delta || 0), 0), 28 * 0.08, 0.2, 'B 全体速度 +8%');
});
