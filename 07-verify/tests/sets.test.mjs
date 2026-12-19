// 07-verify/tests/sets.test.mjs — 11 套装（4 通用 + 7 秘境）2/4/6 件档位与专属机制
import { cfg, duel, U, turnOf, basicAttack, payloads, assert, eq, near, test } from './harness.mjs';
import { freezeConvert } from '../../02-core/status-reactions.js';
import { createRngManager } from '../../02-core/rng.js';

const SLOTS = ['weapon', 'head', 'robe', 'boots', 'jade', 'bracelet'];
/** A0 穿戴 n 件 setName 套装；opts.both 则 B0 也穿同套 */
function mkSet(setName, n, { seed = 'set', both = false, petId = null, mutator = null } = {}) {
  return duel({
    seed,
    mutator: (A, B) => {
      const wear = h => { for (let i = 0; i < 6; i++) { if (i < n) h.equipment[SLOTS[i]].setName = setName; else delete h.equipment[SLOTS[i]].setName; } };
      wear(A.heroSlots[0]);
      if (both) wear(B.heroSlots[0]);
      if (mutator) mutator(A, B);
    }
  });
}
const addSt = (u, statusId, stacks = 1, turns = 3) => {
  u.statuses = u.statuses || [];
  const ex = u.statuses.find(x => x.statusId === statusId);
  if (ex) { ex.stacks = stacks; ex.turns = turns; return ex; }
  const rec = { statusId, stacks, turns, sourceId: 'test' };
  u.statuses.push(rec); return rec;
};

/* ---------------- 通用 4 套 ---------------- */

test('套装 淬锋套：2/4/6 件取最高档（物攻 +8/12/18%，暴击率 4/6 件 +4%/+6%）；6 件对裂甲目标伤害 +5%', () => {
  const u = n => U(mkSet('淬锋套', n, { seed: 'cui' }), 'A0');
  const [u0, u2, u4, u6] = [u(0), u(2), u(4), u(6)];
  assert(u2.atkPhys > u0.atkPhys && u4.atkPhys > u2.atkPhys && u6.atkPhys > u4.atkPhys, '物攻应随档位提高');
  near(u4.atkPhys / u0.atkPhys, 1.12, 0.02, '4 件物攻 +12%');
  near(u6.atkPhys / u0.atkPhys, 1.18, 0.02, '6 件物攻 +18%');
  near(u4.critRate, 0.09, 1e-6, '4 件暴击率 +4%');
  near(u6.critRate, 0.11, 1e-6, '6 件暴击率 +6%');
  // 6 件：对带裂甲目标伤害 +5%
  const run = (withBreak) => {
    const s = mkSet('淬锋套', 6, { seed: 'cui-cmp' });
    const b0 = U(s, 'B0');
    if (withBreak) addSt(b0, 'armorBreak', 1, 3);
    const hp0 = b0.hp;
    basicAttack(s, 'A0', 'B0');
    return hp0 - b0.hp;
  };
  const dB = run(true), dN = run(false);
  assert(dB > dN, `对裂甲目标伤害应提高：${dB} vs ${dN}`);
});

test('套装 蕴灵套：6 件法攻 +18%、治疗系数 +0.15、MP 上限 +15', () => {
  const s0 = mkSet('蕴灵套', 0, { seed: 'yun' }), s6 = mkSet('蕴灵套', 6, { seed: 'yun' });
  const a0 = U(s0, 'A0'), a6 = U(s6, 'A0');
  near(a6.atkMag / a0.atkMag, 1.18, 0.02, '法攻 +18%');
  near(a6.maxMp - a0.maxMp, 15, 1, 'MP 上限 +15');
  near(a6.healCoeff - a0.healCoeff, 0.15, 0.01, '治疗系数 +0.15');
});

test('套装 磐岳套：6 件气血 +22%、双防 +12%，受击额外获得 3 RP', () => {
  const s0 = mkSet('磐岳套', 0, { seed: 'pan' }), s6 = mkSet('磐岳套', 6, { seed: 'pan' });
  const a0 = U(s0, 'A0'), a6 = U(s6, 'A0');
  near(a6.maxHp / a0.maxHp, 1.22, 0.03, '气血 +22%');
  assert(a6.defPhys > a0.defPhys && a6.defMag > a0.defMag, '双防应提高');
  near(a6.defPhys / a0.defPhys, 1.12, 0.07, '物防 +12%');
  near(a6.defMag / a0.defMag, 1.12, 0.07, '法防 +12%');
  // 受击 RP +3：对比实际 RP 与「损失气血占最大气血比例 ×100（封顶 75）」的基准差
  const hit = (s) => {
    const t = U(s, 'A0'); t.rp = 0;
    const r = basicAttack(s, 'B0', 'A0');
    const d = payloads(r, 'DAMAGE').filter(p => p.unitId === 'A0').reduce((n, p) => n + (p.hpLoss || 0), 0);
    const expected = Math.min(75, (d / t.maxHp) * 100);
    return { rp: t.rp, expected };
  };
  const h6 = hit(mkSet('磐岳套', 6, { seed: 'pan-hit' }));
  const h0 = hit(mkSet('磐岳套', 0, { seed: 'pan-hit' }));
  near(h6.rp - h6.expected, 3, 1.2, '6 件受击 RP 应额外 +3');
  near(h0.rp - h0.expected, 0, 1.2, '无套装受击 RP 应等于气血比例基准');
});

test('套装 追风套：6 件速度 +18%、状态命中 +10%，首回合行动额外 +5 RP', () => {
  const s0 = mkSet('追风套', 0, { seed: 'zhui' }), s6 = mkSet('追风套', 6, { seed: 'zhui' });
  const a0 = U(s0, 'A0'), a6 = U(s6, 'A0');
  near(a6.speed / a0.speed, 1.18, 0.03, '速度 +18%');
  near(a6.statusHit - a0.statusHit, 0.10, 0.001, '状态命中 +10%');
  // 首回合行动 RP：6 件 A0 行动后应为 20（15+5）；对照 0 件为 15
  const act = (setName) => {
    const s = mkSet(setName, 6, { seed: 'zhui-rp' });
    const t = U(s, 'A0'); t.rp = 0;
    basicAttack(s, 'A0', 'B0');
    return t.rp;
  };
  const rp6 = act('追风套'), rpOther = act('磐岳套');
  near(rp6 - rpOther, 5, 1.0, '首回合行动 RP 应额外 +5');
});

/* ---------------- 秘境 7 套 ---------------- */

test('套装 霄河剑影套：2 件物攻 +8%；4 件攻击 30% 概率附加裂甲；6 件每层剑意额外 +1% 伤害', () => {
  const a0 = U(mkSet('霄河剑影套', 0, { seed: 'xiao' }), 'A0'), a2 = U(mkSet('霄河剑影套', 2, { seed: 'xiao' }), 'A0');
  near(a2.atkPhys / a0.atkPhys, 1.08, 0.02, '2 件物攻 +8%');
  // 4 件：多次攻击内至少触发一次裂甲
  let triggered = false;
  for (let i = 0; i < 12 && !triggered; i++) {
    const s = mkSet('霄河剑影套', 4, { seed: `xiao-4-${i}` });
    const b0 = U(s, 'B0');
    basicAttack(s, 'A0', 'B0');
    triggered = (b0.statuses || []).some(x => x.statusId === 'armorBreak');
  }
  assert(triggered, '4 件 30% 概率附加裂甲应在多次攻击内触发');
  // 6 件：目标带 5 层剑意时伤害高于不带
  const dmg = (marks) => {
    const s = mkSet('霄河剑影套', 6, { seed: 'xiao-6' });
    const b0 = U(s, 'B0'); b0.marks = { jianyi: marks };
    const hp0 = b0.hp;
    basicAttack(s, 'A0', 'B0');
    return hp0 - b0.hp;
  };
  const d5 = dmg(5), d0 = dmg(0);
  assert(d5 > d0, `6 件每层剑意应提高伤害：${d5} vs ${d0}`);
  // 6 件 ON_COMMAND：切换目标时剑意减半不清零
  const s6 = mkSet('霄河剑影套', 6, { seed: 'xiao-cmd' });
  const a6 = U(s6, 'A0');
  const b0 = U(s6, 'B0'), b1 = U(s6, 'B1');
  b0.marks = { jianyi: 5 };
  a6.boundMarkTargets = { jianyi: 'B0' };
  s6.dsl.runHook('ON_COMMAND', { state: s6.state, config: cfg, actor: a6, target: b1, services: s6.services, rng: s6.rng });
  assert(b0.marks.jianyi <= 2 && b0.marks.jianyi >= 2, `旧目标剑意应向下取整减半为 2，实际 ${b0.marks.jianyi}`);
});

test('套装 青萝缠心套：2 件治疗增效 +10%；4 件藤毒叠加上限 4 层且附着时向相邻扩散；6 件扶起倒地者时给 1 层回春', () => {
  const a0 = U(mkSet('青萝缠心套', 0, { seed: 'qing' }), 'A0'), a2 = U(mkSet('青萝缠心套', 2, { seed: 'qing' }), 'A0');
  near(a2.healEffect - a0.healEffect, 0.1, 1e-6, '2 件治疗增效 +10%');
  // 4 件：藤毒可叠到 4 层
  const s4 = mkSet('青萝缠心套', 4, { seed: 'qing-4' });
  const a4 = U(s4, 'A0'), b4 = U(s4, 'B0');
  for (let i = 0; i < 4; i++) s4.services.attachStatus({ actor: a4, target: b4 }, 'vinePoison', 1, 3, { chance: 1, autoSucceed: true });
  const vp = (b4.statuses || []).find(x => x.statusId === 'vinePoison');
  eq(vp?.stacks, 4, '4 件藤毒上限应提升到 4 层');
  // 4 件：附着藤毒时向相邻目标（B1）扩散 1 层
  s4.dsl.runHook('ON_STATUS_ATTACH', { state: s4.state, config: cfg, actor: a4, target: b4, services: s4.services, rng: s4.rng });
  const b1 = U(s4, 'B1');
  assert((b1.statuses || []).some(x => x.statusId === 'vinePoison'), '藤毒应向相邻目标扩散');
  // 6 件：扶起倒地单位时目标获得 1 层回春
  const s6 = mkSet('青萝缠心套', 6, { seed: 'qing-6' });
  const a6 = U(s6, 'A0'), b6 = U(s6, 'B0');
  a6.flags.revived = 1;
  s6.dsl.runHook('ON_DOWNED', { state: s6.state, config: cfg, actor: a6, target: b6, services: s6.services, rng: s6.rng, meta: { revived: true } });
  const markOk = num => num != null;
  assert(markOk(b6.marks?.rejuvenation) || markOk(a6.marks?.rejuvenation), '应给倒地目标 1 层回春标记');
});

test('套装 寒汐凝冰套：2 件状态命中 +15%；4 件寒霜 ≥2 层时冰封转化必定成功；6 件冰封 50% 延长 1 回合', () => {
  const s0 = mkSet('寒汐凝冰套', 0, { seed: 'han' }), s4 = mkSet('寒汐凝冰套', 4, { seed: 'han' });
  near(U(s4, 'A0').statusHit - U(s0, 'A0').statusHit, 0.15, 1e-6, '2 件状态命中 +15%');
  // 4 件：清理状态阻力后，100% 转化（多次都成功）
  const s = mkSet('寒汐凝冰套', 4, { seed: 'han-conv' });
  const a0 = U(s, 'A0'), b0 = U(s, 'B0');
  addSt(b0, 'frost', 2, null);
  let all = true;
  for (let i = 0; i < 4; i++) {
    const rng = createRngManager({ masterSeed: `han-${i}`, battleId: `han-${i}` });
    const ok = freezeConvert({ state: s.state, config: cfg, rng, actor: a0, target: b0 }, b0);
    if (!ok) all = false;
    // 清理以重复测试
    b0.statuses = b0.statuses.filter(x => x.statusId !== 'freeze');
    if (!(b0.statuses || []).some(x => x.statusId === 'frost')) addSt(b0, 'frost', 2, null);
  }
  assert(all, '4 件寒汐凝冰套应使冰封转化必定成功');
  // 6 件：冰封目标 50% 概率延长 1 回合
  let extended = false;
  for (let i = 0; i < 10 && !extended; i++) {
    const s6 = mkSet('寒汐凝冰套', 6, { seed: `han6-${i}` });
    const t = U(s6, 'B0');
    addSt(t, 'freeze', 1, 1);
    const hp0 = U(s6, 'A0').hp;
    s6.dsl.runHook('ON_STATUS_ATTACH', { state: s6.state, config: cfg, actor: U(s6, 'A0'), target: t, services: s6.services, rng: s6.rng });
    const fz = (t.statuses || []).find(x => x.statusId === 'freeze');
    if (fz && fz.turns === 2) extended = true;
  }
  assert(extended, '6 件 50% 概率应能将冰封延长 1 回合');
});

test('套装 焚炎燎原套：2 件暴击率 +8%；4 件暴击 40% 概率使灼烧翻倍；6 件击杀目标后对敌方全体附加灼烧', () => {
  const s0 = mkSet('焚炎燎原套', 0, { seed: 'fen' }), s2 = mkSet('焚炎燎原套', 2, { seed: 'fen' });
  near(U(s2, 'A0').critRate - U(s0, 'A0').critRate, 0.08, 1e-6, '2 件暴击率 +8%');
  // 4 件：灼烧层数翻倍（多次尝试）
  let doubled = false;
  for (let i = 0; i < 12 && !doubled; i++) {
    const s = mkSet('焚炎燎原套', 4, { seed: `fen4-${i}` });
    const b0 = U(s, 'B0'); addSt(b0, 'burn', 1, 3);
    s.state.flags.isCrit = 1;
    s.dsl.runHook('ON_HP_LOSS', { state: s.state, config: cfg, actor: U(s, 'A0'), target: b0, services: s.services, rng: s.rng, executionScope: { lastCrit: true }, meta: { isCrit: true } });
    delete s.state.flags.isCrit;
    const burn = (b0.statuses || []).find(x => x.statusId === 'burn');
    if (burn && burn.stacks >= 2) doubled = true;
  }
  assert(doubled, '4 件暴击时 40% 概率应使灼烧层数翻倍');
  // 6 件：击杀后敌方全体灼烧
  let allBurned = false;
  for (let i = 0; i < 8 && !allBurned; i++) {
    const s = mkSet('焚炎燎原套', 6, { seed: `fen6-${i}` });
    const a0 = U(s, 'A0'); a0.flags.targetKilled = 1;
    s.dsl.runHook('ON_ACTION_DONE', { state: s.state, config: cfg, actor: a0, target: U(s, 'B0'), services: s.services, rng: s.rng });
    const enemies = ['B0', 'B1', 'B2', 'B3', 'B4'].map(id => U(s, id));
    allBurned = enemies.every(e => (e.statuses || []).some(x => x.statusId === 'burn'));
  }
  assert(allBurned, '6 件击杀后应对敌方全体附加灼烧');
});

test('套装 磐岩守心套：2 件气血 +12%；4 件护盾破碎反震攻击者 10% 最大气血；6 件嘲讽期间减伤 20% 且回合末回复 5% 气血', () => {
  const s0 = mkSet('磐岩守心套', 0, { seed: 'pan2' }), s2 = mkSet('磐岩守心套', 2, { seed: 'pan2' });
  near(U(s2, 'A0').maxHp / U(s0, 'A0').maxHp, 1.12, 0.03, '2 件气血 +12%');
  // 6 件减伤 + 回合末回血
  const s6 = mkSet('磐岩守心套', 6, { seed: 'pan6' });
  const a6 = U(s6, 'A0'), b6 = U(s6, 'B0');
  addSt(a6, 'taunt', 1, 2);
  const dmgRun = (withTaunt) => {
    const s = mkSet('磐岩守心套', 6, { seed: 'pan6-cmp' });
    const t = U(s, 'A0');
    if (withTaunt) addSt(t, 'taunt', 1, 2);
    const hp0 = t.hp;
    basicAttack(s, 'B0', 'A0');
    return hp0 - t.hp;
  };
  const dT = dmgRun(true), dN = dmgRun(false);
  assert(dT < dN, `嘲讽期间 6 件应减伤：${dT} vs ${dN}`);
  a6.hp = Math.round(a6.maxHp * 0.5);
  const hpBefore = a6.hp;
  s6.dsl.runHook('ON_TURN_END', { state: s6.state, config: cfg, actor: a6, target: a6, services: s6.services, rng: s6.rng });
  assert(a6.hp > hpBefore, `6 件嘲讽期间回合末应回复 5% 气血：${hpBefore} → ${a6.hp}`);
  // 4 件：护盾破碎反震攻击者 10% 最大气血
  const s4 = mkSet('磐岩守心套', 4, { seed: 'pan4' });
  const a4 = U(s4, 'A0'), b4 = U(s4, 'B0');
  a4.flags.shieldBroken = 1;
  const bHp0 = b4.hp;
  s4.dsl.runHook('APPLY_SHIELD', { state: s4.state, config: cfg, actor: a4, target: a4, attacker: b4, services: s4.services, rng: s4.rng });
  assert(b4.hp < bHp0, '4 件护盾破碎应反震攻击者');
  near(bHp0 - b4.hp, Math.round(b4.maxHp * 0.1), Math.max(3, b4.maxHp * 0.03), '反震量约为攻击者 10% 最大气血');
});

test('套装 猎血追命套：2 件暴击伤害 +15%；4 件造成伤害 15% 转化为气血；6 件击杀后回复 20% 气血并 +20 RP', () => {
  const s0 = mkSet('猎血追命套', 0, { seed: 'lie' }), s2 = mkSet('猎血追命套', 2, { seed: 'lie' });
  near(U(s2, 'A0').critDamageBonus - U(s0, 'A0').critDamageBonus, 0.15, 1e-6, '2 件暴击伤害 +15%');
  // 4 件：造成伤害后回复 15%
  const s4 = mkSet('猎血追命套', 4, { seed: 'lie4' });
  const a4 = U(s4, 'A0');
  a4.hp = Math.round(a4.maxHp * 0.5);
  const hp0 = a4.hp;
  // 行动作用域记录本次实际造成伤害（由 _strike 写入），ON_ACTION_DONE 按 15% 转化为气血
  const hpB0 = U(s4, 'B0').hp;
  s4.dsl.runHook('ON_HP_LOSS', {
    state: s4.state, config: cfg, actor: a4, target: U(s4, 'B0'),
    services: s4.services, rng: s4.rng, executionScope: { actualDamageDealt: 100 }
  });
  near(a4.hp - hp0, 15, 2, `4 件应回复造成伤害的 15% 气血：${hp0} → ${a4.hp}`);
  // 6 件：击杀 → 回复 20% 最大气血并 +20 RP
  const s6 = mkSet('猎血追命套', 6, { seed: 'lie6' });
  const a6 = U(s6, 'A0');
  a6.hp = Math.round(a6.maxHp * 0.3); a6.rp = 0;
  a6.flags.targetKilled = 1;
  const hpA = a6.hp;
  s6.dsl.runHook('ON_ACTION_DONE', { state: s6.state, config: cfg, actor: a6, target: U(s6, 'B0'), services: s6.services, rng: s6.rng });
  near(a6.hp - hpA, Math.round(a6.maxHp * 0.2), 2, '6 件击杀应回复 20% 最大气血');
  near(a6.rp, 20, 0.01, '6 件击杀应获得 20 RP');
});

test('套装 流云无相套：2 件状态抵抗 +15%；4 件净化技能额外回复 10%；6 件回合开始自动清除自身 1 个负面', () => {
  const s0 = mkSet('流云无相套', 0, { seed: 'liu' }), s2 = mkSet('流云无相套', 2, { seed: 'liu' });
  near(U(s2, 'A0').statusResistBase - U(s0, 'A0').statusResistBase, 0.15, 1e-6, '2 件状态抵抗 +15%');
  // 4 件：带 cleanseSkill 标记时行动结束治疗 10%
  const s4 = mkSet('流云无相套', 4, { seed: 'liu4' });
  const a4 = U(s4, 'A0');
  a4.hp = Math.round(a4.maxHp * 0.5); a4.flags.cleanseSkill = 1;
  const hp4 = a4.hp;
  s4.dsl.runHook('ON_ACTION_DONE', { state: s4.state, config: cfg, actor: a4, target: a4, services: s4.services, rng: s4.rng });
  near(a4.hp - hp4, Math.round(a4.maxHp * 0.1), 2, '4 件净化后应额外回复 10% 最大气血');
  // 6 件：回合开始自动清除 1 个负面
  const s6 = mkSet('流云无相套', 6, { seed: 'liu6' });
  const a6 = U(s6, 'A0');
  addSt(a6, 'atkDown', 1, 2); addSt(a6, 'defDown', 1, 2);
  s6.state.queue = []; s6._startRound();
  const neg = (a6.statuses || []).filter(x => ['atkDown', 'defDown'].includes(x.statusId)).length;
  assert(neg <= 1, `6 件回合开始应清除 1 个负面（剩 ${neg} 个）`);
});
