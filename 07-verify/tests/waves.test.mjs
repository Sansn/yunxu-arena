// 07-verify/tests/waves.test.mjs — 15 条灵波（正向 P1-P3/P4-P5、混乱 C1-C5、限定 L1-L7）与周常三条生效
import { cfg, duel, U, turnOf, basicAttack, payloads, assert, eq, near, test } from './harness.mjs';
import { getWeeklyWaves } from '../../04-runtime/mode-wave.js';

const wv = (code, extraFlags = null) => ({ waveConfig: { codes: [code], ...(extraFlags ? { flags: extraFlags } : {}) } });
const dmgOf = (s, aid, tid) => {
  const hp0 = U(s, tid).hp;
  basicAttack(s, aid, tid);
  return hp0 - U(s, tid).hp;
};
const submit = (s, cmd) => {
  s.state.queue = [cmd.actorId, ...s.state.queue.filter(x => x !== cmd.actorId)];
  return s.submitCommand(cmd);
};

test('灵波 P1 灵气充盈：每 5 回合开始全体回满气血并 RP=100', () => {
  const s = duel({ seed: 'p1', ...wv('P1') });
  s.state.round = 4;
  const a = U(s, 'A0'), b = U(s, 'B0');
  a.hp = 10; a.rp = 0; b.hp = 5; b.rp = 30;
  s._startRound();
  eq(s.state.round, 5, '应为第 5 回合');
  eq(a.hp, a.maxHp, 'A0 回满气血');
  eq(b.hp, b.maxHp, 'B0 回满气血');
  eq(a.rp, 100, 'RP 重置为 100');
  eq(b.rp, 100, 'RP 重置为 100');
  // 非 5 的倍数回合不触发
  const s2 = duel({ seed: 'p1b', ...wv('P1') });
  s2.state.round = 2; const a2 = U(s2, 'A0'); a2.hp = 10; a2.rp = 0; s2._startRound();
  eq(s2.state.round, 3); assert(a2.hp < a2.maxHp && a2.rp === 0, '第 3 回合不触发 P1');
});

test('灵波 P2 战意昂扬：全体伤害 +20%（与基准同种子乘算）', () => {
  const base = dmgOf(duel({ seed: 'p2' }), 'A0', 'B0');
  const w = dmgOf(duel({ seed: 'p2', ...wv('P2') }), 'A0', 'B0');
  near(w / base, 1.2, 0.03, '伤害应 ×1.2');
});

test('灵波 P3 铜皮铁骨：受到伤害 −15%，与防御守势 30% 取最高不叠乘', () => {
  const base = dmgOf(duel({ seed: 'p3' }), 'A0', 'B0');
  const w = dmgOf(duel({ seed: 'p3', ...wv('P3') }), 'A0', 'B0');
  near(w / base, 0.85, 0.03, '受伤应 ×0.85');
  const s = duel({ seed: 'p3d', ...wv('P3') });
  submit(s, { type: 'DEFEND', actorId: 'B0' });
  near(U(s, 'B0').guardSlot.value, 0.3, 1e-6, '守势槽应取较高者 30% 而非 15% 或 45%');
});

test('灵波 C1 错乱指引：每次攻击 30% 概率改打敌我全体合法目标中随机一个', () => {
  let redirect = 0, total = 0;
  for (let i = 0; i < 30; i++) {
    const s = duel({ seed: 'c1-' + i, ...wv('C1') });
    const b0 = U(s, 'B0'), hp0 = b0.hp;
    const r = basicAttack(s, 'A0', 'B0');
    total++;
    if (b0.hp === hp0) {
      redirect++;
      const hit = payloads(r, 'DAMAGE').filter(p => p.hpLoss > 0 || p.absorbed > 0).map(p => p.unitId);
      assert(hit.length === 1 && hit[0] !== 'B0', '改打目标应为其他合法单位');
    }
    // 掷骰日志记录 RNG_EFFECT 流
  }
  assert(redirect > 0 && redirect < total, `30 次中应有部分改打（实际 ${redirect}/${total}）`);
});

test('灵波 C2 攻防倒置：物攻↔物防、法攻↔法防 数值互换', () => {
  const base = duel({ seed: 'c2' });
  const s = duel({ seed: 'c2', ...wv('C2') });
  const a = U(s, 'A0'), a0 = U(base, 'A0');
  eq(a.atkPhys, a0.defPhys, '物攻 = 原物防');
  eq(a.defPhys, a0.atkPhys, '物防 = 原物攻');
  eq(a.atkMag, a0.defMag, '法攻 = 原法防');
  eq(a.defMag, a0.atkMag, '法防 = 原法攻');
});

test('灵波 C3 死者复生：回合末随机复活 1 个阵亡/断绝单位并恢复 50% 气血', () => {
  const s = duel({ seed: 'c3', ...wv('C3') });
  const dead = U(s, 'B0');
  dead.status = 'DEAD'; dead.hp = 0;
  submit(s, { type: 'DEFEND', actorId: 'A0' });
  eq(dead.status, 'STANDING', '阵亡单位应被复活');
  near(dead.hp, Math.round(dead.maxHp * 0.5), 1, '恢复 50% 最大气血');
  // 每回合只触发 1 次
  const s2 = duel({ seed: 'c3b', ...wv('C3') });
  U(s2, 'B0').status = 'DEAD'; U(s2, 'B1').status = 'SEVERED';
  submit(s2, { type: 'DEFEND', actorId: 'A0' });
  const revived = ['B0', 'B1'].filter(id => U(s2, id).status === 'STANDING').length;
  eq(revived, 1, '每回合最多复活 1 个');
});

test('灵波 C4 怒气失控：行动 RP 改为随机 0–30（取代 +15 而非叠加）', () => {
  const rps = new Set();
  for (let i = 0; i < 12; i++) {
    const s = duel({ seed: 'c4-' + i, ...wv('C4') });
    submit(s, { type: 'DEFEND', actorId: 'A0' });
    const rp = U(s, 'A0').rp;
    assert(rp >= 0 && rp <= 30, `行动 RP 应在 0–30，实际 ${rp}`);
    rps.add(rp);
  }
  assert(rps.size >= 3, '随机 RP 应有多样取值');
});

test('灵波 C5 五行颠倒：克制 ×1.25/1.25 反转（金→木由克制变被克）', () => {
  const normal = dmgOf(duel({ seed: 'c5' }), 'A0', 'B1'); // 金攻木，克制 ×1.25
  const inv = dmgOf(duel({ seed: 'c5', ...wv('C5', { invertFiveElements: true }) }), 'A0', 'B1');
  eq(duel({ seed: 'c5', ...wv('C5', { invertFiveElements: true }) }).state.flags.invertFiveElements, true, '标志应生效');
  assert(inv < normal, `反转后金→木应变为被克：${inv} vs ${normal}`);
  near(normal / inv, (1.25 / 0.8), 0.08, '克制/被克比值约 1.5625');
});

test('灵波 L1 仅用普攻：非普攻技能/药瓶指令改为普攻并置位标记', () => {
  const s = duel({ seed: 'l1', ...wv('L1') });
  const b = U(s, 'B0'), hp0 = b.hp;
  const r = submit(s, { type: 'ACTION', actorId: 'A0', skillId: 'hero_lingxiao_04', targetIds: ['B0'] });
  eq(s.state.flags.onlyBasicAttack, true, '应置 onlyBasicAttack 标记');
  const sk = payloads(r, 'SKILL')[0];
  eq(sk?.skillId, 'basic_hero', '大招指令应被替换为普攻');
  assert(b.hp < hp0, '应造成普攻伤害');
  // 药瓶亦被替换为普攻
  const s2 = duel({ seed: 'l1p', ...wv('L1') });
  U(s2, 'A0').hp = 10;
  submit(s2, { type: 'POTION', actorId: 'A0', potionId: 'huiyuan', targetIds: ['A0'] });
  eq(U(s2, 'A0').hp, 10, '药瓶被禁用（改为普攻，不回复）');
});

test('灵波 L2 同速对决：全体速度取双方平均值，行动序按编组序号循环', () => {
  const base = duel({ seed: 'l2' });
  const s = duel({ seed: 'l2', ...wv('L2') });
  const avg = base.state.units.reduce((x, u) => x + u.speed, 0) / base.state.units.length;
  // 速度已平均化 → 队列按编组序号循环（A0,A1,...）
  eq(s.state.queue[0], 'A0', '队列首位应为 A0');
  eq(s.state.queue[1], 'A1', '队列按编组序号');
  assert(avg > 0 && s.state.queue.length === base.state.queue.length, '队列人数一致');
});

test('灵波 L3 无援之境：禁用复苏与药瓶', () => {
  const s = duel({ seed: 'l3', ...wv('L3') });
  const a = U(s, 'A0'); a.hp = 10;
  const r = submit(s, { type: 'POTION', actorId: 'A0', potionId: 'huiyuan', targetIds: ['A0'] });
  eq(s.state.flags.disableReviveAndPotion, true, '应置禁用标记');
  eq(a.hp, 10, '药瓶不应生效');
  assert(payloads(r, 'LOG').some(x => x.code === 'POTION_DISABLED'), '应记录 POTION_DISABLED');
});

test('灵波 L4 一击必杀：伤害 ×2 且护盾禁用', () => {
  const base = dmgOf(duel({ seed: 'l4' }), 'A0', 'B0');
  const s = duel({ seed: 'l4', ...wv('L4') });
  eq(s.state.flags.shieldDisabled, true, '应禁用护盾');
  const w = dmgOf(s, 'A0', 'B0');
  near(w / base, 2, 0.15, '伤害应 ×2');
  // 护盾类 op 被跳过
  const b = U(s, 'B0');
  s.dsl.executeOps([{ op: 'SHIELD', target: 'self', ratio: 0.2, turns: 2 }], {
    state: s.state, actor: b, target: b, config: s.cfg, rng: s.rng, services: s.services,
    meta: { hook: 'ON_ACTION_DONE', sourceId: 'test' }
  });
  assert(!b.shield || !b.shield.amount, '护盾不应生成');
});

test('灵波 L5 纯粹五行：禁用状态附着与元素反应', () => {
  const base = duel({ seed: 'l5' });
  submit(base, { type: 'ACTION', actorId: 'A0', skillId: 'hero_lingxiao_04', targetIds: ['B0'] });
  assert((U(base, 'B0').statuses || []).some(x => x.statusId === 'armorBreak'), '对照组应附加裂甲');
  const s = duel({ seed: 'l5', ...wv('L5') });
  const r = submit(s, { type: 'ACTION', actorId: 'A0', skillId: 'hero_lingxiao_04', targetIds: ['B0'] });
  eq(s.state.flags.disableStatusAttach, true, '应禁用状态附着');
  assert(!(U(s, 'B0').statuses || []).length, '不应附加任何状态');
  s._runHook('ON_ELEMENT_REACTION', { actor: U(s, 'A0'), target: U(s, 'B0') });
  eq(s.state.flags.disableElementReaction, true, '应禁用元素反应');
});

test('灵波 L6 怒火连天：行动 RP 由 +15 提升为 +25（受击 RP 不变）', () => {
  const s = duel({ seed: 'l6', ...wv('L6') });
  submit(s, { type: 'DEFEND', actorId: 'A0' });
  eq(U(s, 'A0').rp, 25, '行动后 RP 应为 25');
  const base = duel({ seed: 'l6' });
  submit(base, { type: 'DEFEND', actorId: 'A0' });
  eq(U(base, 'A0').rp, 15, '基线为 15');
});

test('灵波 L7 疾风骤雨：全体速度 +20%，每回合额外 +5 MP', () => {
  const s = duel({ seed: 'l7', ...wv('L7') });
  const list = U(s, 'A0').buffs?.speed || [];
  near(list.reduce((a, b) => a + Number(b.delta || 0), 0), 28 * 0.2, 0.3, '速度 +20%');
  const run = (withW) => {
    const x = duel({ seed: 'l7m', ...(withW ? wv('L7') : {}) });
    U(x, 'A0').mp = 0;
    submit(x, { type: 'DEFEND', actorId: 'A0' });
    return U(x, 'A0').mp;
  };
  eq(run(true) - run(false), 5, '每回合额外 +5 MP');
});

test('周常三条灵波：正向/混乱/限定各取 1 条，冲突按 P→C→L 结算，公示文案完整', () => {
  const wk = getWeeklyWaves('2026-12-18', cfg);
  eq(wk.waveConfig.codes.length, 3, '应生效三条');
  eq(wk.waveConfig.codes[0][0], 'P');
  eq(wk.waveConfig.codes[1][0], 'C');
  eq(wk.waveConfig.codes[2][0], 'L');
  eq(wk.waveConfig.conflictOrder, 'P -> C -> L');
  assert(Array.isArray(wk.desc) && wk.desc.length > 0, '应输出公示说明');
  // 三条同时注入战斗应生效且不报错
  const s = duel({ seed: 'wk', waveConfig: wk.waveConfig });
  eq((s.state.flags.activeWaves || []).length, 3, '战斗应激活三条灵波');
  // 同 dateKey 确定性一致
  const wk2 = getWeeklyWaves('2026-12-18', cfg);
  eq(JSON.stringify(wk.waveConfig.codes), JSON.stringify(wk2.waveConfig.codes), '同周结果确定');
});
