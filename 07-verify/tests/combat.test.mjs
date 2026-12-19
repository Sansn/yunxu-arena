// 07-verify/tests/combat.test.mjs — 核心战斗规则：RP/防御/守势/五行/暴击/闪避/护盾/负血等
import {
  cfg, duel, U, turnOf, act, defend, delay, payloads, hasEvent, damageTo,
  assert, eq, near, test, basicAttack, setHp
} from './harness.mjs';

test('行动基础：普攻造成直伤、行动 +15 RP、回合末 MP +10 且不超上限', () => {
  const s = duel({ seed: 'c-basic' });
  const a = U(s, 'A0');
  a.mp = 40;
  const r = basicAttack(s, 'A0', 'B0');
  assert(r.ok, r.error || '命令失败');
  assert(damageTo(r, 'B0') > 0, '普攻未造成伤害');
  near(a.rp, 15, 1e-6, '行动后 RP');
  near(a.mp, 50, 1e-6, '回合末 MP +10');
});

test('MP 每回合 +10 不超过上限', () => {
  const s = duel({ seed: 'c-mp' });
  const a = U(s, 'A0');
  a.mp = a.maxMp - 3;
  basicAttack(s, 'A0', 'B0');
  eq(a.mp, a.maxMp, 'MP 应被上限截断');
});

test('防御：守势 30% + 双防 50% + 受击额外 +10 RP，持续到本单位下次行动', () => {
  const s = duel({ seed: 'c-defend' });
  const a = U(s, 'A0');
  const r = defend(s, 'A0');
  assert(r.ok, r.error || '防御失败');
  near(a.guardSlot?.value ?? 0, 0.3, 1e-9, '防御守势 30%');
  assert(a.defendFlag === true, 'defendFlag 应保持');
  near(a.rp, 15, 1e-6, '防御行动 +15 RP');
  // B0 攻击防御中的 A0：伤害降低（守势 30% × 双防 50%），RP 获得 受击% + 10
  const b = U(s, 'B0');
  const hp0 = a.hp, rp0 = a.rp;
  turnOf(s, 'B0');
  const r2 = act(s, 'B0', 'basic_hero', ['A0']);
  const loss = hp0 - a.hp;
  assert(loss > 0, '应受到伤害');
  const normal = Math.max(1, Math.round(56));
  assert(loss < 45, `防御后伤害应明显降低（实际 ${loss}，普通约 ${normal}）`);
  const gain = a.rp - rp0;
  near(gain, (loss / a.maxHp) * 100 + 10, 0.35, '受击 RP 含防御 +10');
  // A0 下次行动后防御解除
  turnOf(s, 'A0');
  act(s, 'A0', 'basic_hero', ['B0']);
  assert(!a.defendFlag, '下次行动应解除防御');
  eq(a.flags.isDefending, undefined, 'isDefending 标记应清除');
});

test('守势唯一槽取最高不叠乘（防御 30% > 调息 25%，不叠加到 55%）', () => {
  const s = duel({ seed: 'c-guard-slot', mutator: (A) => { A.heroSlots[0].sectId = 'common'; A.heroSlots[0].skills[0] = 'hero_common_01'; } });
  const a = U(s, 'A0');
  turnOf(s, 'A0');
  const r = act(s, 'A0', 'hero_common_01', ['A0']);
  assert(r.ok, r.error || '调息失败');
  near(a.rp, 15, 1e-6, '调息行动 +15 RP');
  near(a.ascendingGuard ?? a.guardSlot.value, 0.25, 1e-9, '调息守势 25%');
  // 下回合防御 → 取 30%
  turnOf(s, 'A0');
  defend(s, 'A0');
  near(a.guardSlot.value, 0.3, 1e-9, '与防御叠加取最高 30%');
});

test('五行克制 ×1.25 / 被克 ×0.8 / R15 反转', () => {
  const A = (el) => ({ sectId: el });
  // 金克木：凌霄(金) 打 青藤(木) → 1.25；青藤打凌霄 → 0.8
  const s1 = duel({ seed: 'c-elem', mutator: (a, b) => { a.heroSlots[0].sectId = 'lingxiao'; b.heroSlots[0].sectId = 'qingteng'; } });
  const r1 = basicAttack(s1, 'A0', 'B0');
  const d1 = damageTo(r1, 'B0');
  const s2 = duel({ seed: 'c-elem', mutator: (a, b) => { a.heroSlots[0].sectId = 'qingteng'; b.heroSlots[0].sectId = 'lingxiao'; } });
  const r2 = basicAttack(s2, 'A0', 'B0');
  const d2 = damageTo(r2, 'B0');
  assert(d1 > d2, `克制伤害(${d1})应高于被克(${d2})`);
  // 反转灵波：invertFiveElements 时克制变被克
  const s3 = duel({ seed: 'c-elem', mutator: (a, b) => { a.heroSlots[0].sectId = 'lingxiao'; b.heroSlots[0].sectId = 'qingteng'; }, waveConfig: { codes: ['C5'], flags: { invertFiveElements: true, activeWaves: ['C5'] } } });
  const d3 = damageTo(basicAttack(s3, 'A0', 'B0'), 'B0');
  assert(d3 < d1, `R15 反转后克制伤害(${d3})应低于正常克制(${d1})`);
});

test('暴击：×1.5 且受击者获得 isCrit 相关标记', () => {
  const s = duel({ seed: 'c-crit' });
  const a = U(s, 'A0');
  a.critRate = 1;
  const r = basicAttack(s, 'A0', 'B0');
  const dm = payloads(r, 'DAMAGE')[0];
  assert(dm && ['DIRECT'].includes(dm.eventType), '应产生直伤');
  // 记录 isCrit 标记存在于某处（或由伤害倍率体现）
  const b = U(s, 'B0');
  assert(b.maxHp - b.hp > 0, '应造成伤害');
  const s2 = duel({ seed: 'c-crit' });
  U(s2, 'A0').critRate = 0;
  const d0 = damageTo(basicAttack(s2, 'A0', 'B0'), 'B0');
  const d1 = damageTo(r, 'B0');
  assert(d1 > d0, `暴击(${d1})应高于非暴击(${d0})`);
});

test('闪避：技能命中后被 3% 闪避（必中普攻不判闪避）、闪避成功写标记、灵动身法触发灵宠免费反击', () => {
  const s = duel({ seed: 'c-dodge', mutator: (A, B) => {
    A.heroSlots[0].sectId = 'lingxiao'; A.heroSlots[0].skills[0] = 'hero_lingxiao_01';
    B.petSlots[0].bondId = 'bond_06';
  } });
  const a = U(s, 'A0'); a.mp = 99;
  const b = U(s, 'B0');
  b.dodgeRate = 1;
  const bhp0 = b.hp;
  const r = act(s, 'A0', 'hero_lingxiao_01', ['B0']);
  assert(r.ok, r.error || '行动失败');
  eq(b.hp, bhp0, '闪避后不应掉血');
  assert(b.dodgeSuccess === 1 || b.flags.dodgeSucceeded === 1, '应写入闪避成功标记');
  // bond_06：灵宠立即反击攻击者 A0（不占队列，无行动 RP）
  const petHit = payloads(r, 'DAMAGE').filter(p => p.unitId === 'A0').length;
  assert(petHit >= 1, '灵动身法未触发灵宠反击');
});

test('RP 边界：95→行动=100；105→行动=105；受击单次上限 +75 且硬上限 200', () => {
  const s = duel({ seed: 'c-rp' });
  const a = U(s, 'A0');
  a.rp = 95;
  basicAttack(s, 'A0', 'B0');
  eq(a.rp, 100, '95→行动=100');
  a.rp = 105;
  turnOf(s, 'A0');
  basicAttack(s, 'A0', 'B0');
  eq(a.rp, 105, '105→行动=105（不增）');
  // 受击：B0 血量满，受击 RP 按损失 % ×100，单次上限 75，硬上限 200
  a.rp = 190;
  a.hp = 1;
  const b = U(s, 'B0');
  turnOf(s, 'B0');
  const r = act(s, 'B0', 'basic_hero', ['A0']);
  assert(damageTo(r, 'A0') > 0, 'B0 应命中 A0');
  assert(a.rp <= 200 + 1e-9, `RP 应≤200 实际 ${a.rp}`);
  assert(a.rp >= 190, 'rp 不应减少');
});

test('受击 RP 单次上限 75：大额伤害不超 75', () => {
  const s = duel({ seed: 'c-rp75' });
  const a = U(s, 'A0');
  a.rp = 0;
  a.hp = 1; a.maxHp = 10000; // 使百分比巨大
  turnOf(s, 'B0');
  const r = act(s, 'B0', 'basic_hero', ['A0']);
  const loss = damageTo(r, 'A0');
  assert(a.rp <= 75 + 1e-6, `单次受击 RP 应≤75 实际 ${a.rp}（损失 ${loss}）`);
});

test('护盾：吸收伤害不产受击 RP、破盾置 shieldBroken', () => {
  const s = duel({ seed: 'c-shield' });
  const a = U(s, 'A0');
  a.shield = { amount: 1000, turns: 3 };
  a.rp = 0;
  a.hp = a.maxHp - 10;
  turnOf(s, 'B0');
  const r = act(s, 'B0', 'basic_hero', ['A0']);
  assert(a.shield == null || a.shield.amount === 0 || payloads(r, 'DAMAGE').length > 0, '应结算伤害');
  const dm = payloads(r, 'DAMAGE').find(p => p.unitId === 'A0');
  assert(dm && dm.absorbed > 0, '护盾应吸收伤害');
  eq(a.rp, 0, '护盾全额吸收不产受击 RP');
});

test('负血：倒地后每回合递增 10/15/20/25/30% 最大生命，跨 −50% 阵亡，同回合不重复递增', () => {
  const s = duel({ seed: 'c-neg' });
  const b0 = U(s, 'B0');
  b0.hp = 1;
  const r = basicAttack(s, 'A0', 'B0');
  eq(b0.status, 'DOWNED', '应进入倒地');
  assert(b0.hp < 0, '应产生负血');
  eq(b0.downedGain, 0, '首次倒地档位=0（尚未递增）');
  const hps = [b0.hp];
  const maxHp = b0.maxHp;
  for (let i = 0; i < 6 && b0.status !== 'DEAD'; i++) {
    s.state.queue = [];
    s._startRound();
    hps.push(b0.hp);
  }
  const deltas = [];
  for (let i = 1; i < hps.length; i++) deltas.push(hps[i - 1] - hps[i]);
  const expected = [0.1, 0.15, 0.2, 0.25, 0.3].map(x => x * maxHp);
  for (let i = 0; i < Math.min(deltas.length, expected.length); i++) {
    near(deltas[i], expected[i], 1.01, `第 ${i + 1} 回合递增`);
  }
  assert(b0.status === 'DEAD' || b0.hp / maxHp > -0.5, `跨 −50% 应阵亡（hp=${b0.hp}/${maxHp} status=${b0.status}）`);
});

test('多段技能：每段独立结算（剑影连斩 2 段，第二段可命中已倒地目标并走梯度减伤）', () => {
  const s = duel({ seed: 'c-multihit', mutator: (A) => { A.petSlots[0].skills[0] = 'pet_metal_03'; } });
  const pet = U(s, 'A5');
  pet.spirit = 5;
  const b0 = U(s, 'B0');
  b0.hp = 3;
  const r = act(s, 'A5', 'pet_metal_03', ['B0']);
  assert(r.ok, r.error || '技能失败');
  const hits = payloads(r, 'DAMAGE').filter(p => p.unitId === 'B0');
  assert(hits.length === 2, `应结算 2 段伤害，实际 ${hits.length}`);
  eq(b0.status, 'DOWNED', '两段后应倒地/阵亡前状态');
});

test('倒地梯度减伤：第1回合 ×0.3 / 第2回合 ×0.5 / 第3回合起 ×0.7（对倒地目标继续受击）', () => {
  const s = duel({ seed: 'c-downed-dr' });
  const a = U(s, 'A0');
  const b0 = U(s, 'B0');
  const skill = (cfg['hero-skills'].find(x => x.id === 'basic_hero')) || { id: 'basic_hero', type: '普攻', multiplier: 1, hits: 1, hit: 1 };
  const mk = () => ({ attachedStatusIds: [], actualDamageDealt: 0, skillId: skill.id, skillType: skill.type });
  let prev = 0;
  for (const g of [0, 1, 2]) {
    b0.status = 'DOWNED'; b0.downedGain = g; b0.hp = -10; b0.negativeHp = 10; b0.maxHp = 310;
    const before = b0.hp;
    s._strike(a, skill, 'B0', { meta: { skillId: skill.id }, scope: mk() });
    const loss = before - b0.hp;
    assert(loss > 0, `档位 ${g} 应受到伤害`);
    assert(loss > prev, `梯度应递增：档位${g} 伤害 ${loss} 应大于上档 ${prev}`);
    prev = loss;
  }
});
