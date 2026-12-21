// 07-verify/tests/meta-rounds.test.mjs — 境界被动/实时升降境/healCoeff、100 回合三级判定、补天玉顺序、RP200 保留
import { cfg, assert, eq, near, test } from './harness.mjs';
import { deriveHeroAttributes } from '../../02-core/derive.js';
import { checkWipeAndRoundCap, syncOverflowHold, castUltimate } from '../../02-core/lifecycle.js';

const pts = (li = 0, ling = 0, ti = 0, min = 0, nai = 0) => ({ li, ling, ti, min, nai });
const mkState = (units, round = 1, extraFlags = {}) => ({
  round, units, flags: { ...extraFlags }, log: [], eventSeq: 0, config: cfg
});
const mkUnit = (id, side, status = 'STANDING', extra = {}) => ({
  id, side, kind: 'HERO', status, hp: 100, maxHp: 100, groupIndex: 0,
  negativeHp: 0, downedGain: 0, rp: 0, skillUses: {}, ...extra
});

test('境界被动：每满 10 点触发，战力加成系数上限 +50%', () => {
  const rc = cfg.attributes.realmConfig;
  const realms = cfg.attributes.realms;
  eq(realms.length, rc.realmCount, '境界档数应与配置一致');
  eq(rc.stepPoints, 10, '每 10 点分配触发一次境界');
  eq(rc.powerBonusCap, 0.5, '有效战力加成系数上限应为 +50%');
  const thresholds = [10, 20, 30, 40, 50, 60, 70, 80];
  for (let i = 0; i < realms.length; i++) {
    const r = realms[i];
    eq(r.minAllocatedPoints, thresholds[i], `${r.key} 触发点数应为 ${thresholds[i]}`);
    const snap = deriveHeroAttributes({ points: pts(thresholds[i], 0, 0, 0, 0), sectId: 'lingxiao' }, cfg);
    eq(snap.realm, r.key, `${thresholds[i]} 点应判定为 ${r.key}`);
    eq(snap.powerCoef, Number(r.powerCoef), `${r.key} 战力系数应取配置值`);
    assert(snap.passive && snap.passive.name === r.passive.name, `${r.key} 应带原境界被动`);
    eq(snap.bonusCoefs.filter(b => b.category === 'realm').length, 1, `${r.key} 境界系数只计一次`);
  }
  // 借入点数使有效分配跨档：按已分配（含借入）实时判定
  const borrowed = deriveHeroAttributes({
    points: pts(10, 0, 0, 0, 0), borrowed: { points: 10 }, sectId: 'lingxiao'
  }, cfg);
  eq(borrowed.allocatedPoints, 20, '有效分配应计入借入点数');
  eq(borrowed.realm, 'zhuji', '含借入 20 点应实时升为筑基');
});

test('R6 回改：注入掉境界按已分配点数实时降境，不保留原境界被动与战力系数', () => {
  const huashen = cfg.attributes.realms.find(r => r.key === 'huashen');
  const lianqi = cfg.attributes.realms.find(r => r.key === 'lianqi');
  const snap = deriveHeroAttributes({
    points: pts(10, 0, 0, 0, 0), realm: 'huashen', lendCount: 1, sectId: 'lingxiao'
  }, cfg);
  eq(snap.computedRealm, 'lianqi', '按当前分配应降为炼气');
  eq(snap.retainedRealm, false, '注入掉境不得保留原境界');
  eq(snap.realm, 'lianqi', '境界应实时取降境后的结果');
  eq(snap.powerCoef, Number(lianqi.powerCoef), '战力系数应取降境后的境界');
  eq(snap.passive?.name, lianqi.passive.name, '被动应取降境后的境界');
  assert(snap.powerCoef !== Number(huashen.powerCoef), '不得保留原境界战力系数');
  assert(snap.passive?.name !== huashen.passive.name, '不得保留原境界被动');
});

test('灵脉池新增三境：60/70/80 被动与系数生效（含借入跨档）', () => {
  const s60 = deriveHeroAttributes({ points: pts(60, 0, 0, 0, 0), sectId: 'lingxiao' }, cfg);
  eq(s60.realm, 'lianxu', '60 点应进入炼虚');
  near(s60.critDamageBonus, 0.08, 1e-9, '炼虚应 +8% 暴击伤害');
  const s70 = deriveHeroAttributes({ points: pts(70, 0, 0, 0, 0), sectId: 'lingxiao' }, cfg);
  eq(s70.realm, 'heti', '70 点应进入合体');
  near(s70.healEffect, 0.10, 1e-9, '合体应 +10% 治疗增效');
  const s80 = deriveHeroAttributes({ points: pts(50, 0, 0, 0, 0), borrowed: { points: 30 }, sectId: 'lingxiao' }, cfg);
  eq(s80.realm, 'dacheng', '50 自有点 + 30 借入应进入大乘');
  near(s80.statusHit - Number(cfg.constants.combat.statusHitBase ?? 0), 0.06, 1e-9, '大乘应 +6% 状态命中');
  near(s80.statusResist - Number(cfg.constants.combat.statusResistBase ?? 0), 0.06, 1e-9, '大乘应 +6% 状态抵抗');
  assert(s80.powerCoef <= Number(cfg.attributes.realmConfig.powerBonusCap), '战力系数不得超过上限');
});

test('治疗系数：base + 灵有效点数×perSpirit，且随借入灵点提升', () => {
  const hc = cfg.attributes.healCoeff;
  const base = Number(hc.base ?? 1);
  const per = Number(hc.perSpirit ?? 0.02);
  const plain = deriveHeroAttributes({ points: pts(0, 0, 0, 0, 0), sectId: 'lingxiao' }, cfg);
  near(plain.healCoeff, base, 1e-6, '零灵点应为基础治疗系数');
  const ten = deriveHeroAttributes({ points: pts(0, 10, 0, 0, 0), sectId: 'lingxiao' }, cfg);
  near(ten.healCoeff, base + 10 * per, 1e-6, '10 灵点应 +10×perSpirit');
  const extra = deriveHeroAttributes({ points: pts(0, 20, 0, 0, 0), sectId: 'lingxiao' }, cfg);
  near(extra.healCoeff, base + 20 * per, 1e-6, '20 灵点应 +20×perSpirit');
  assert(extra.formulas.some(f => f.includes('治疗系数')), '应公示治疗系数公式');
});

test('100 回合三级判定：①存活数 ②气血百分比之和 ③平局；DORMANT/SEVERED 不计存活但计入全灭', () => {
  // ① 存活单位数多者胜
  const s1 = mkState([
    mkUnit('A0', 'A', 'STANDING', { hp: 1 }), mkUnit('A1', 'A', 'STANDING', { hp: 1 }),
    mkUnit('A2', 'A', 'STANDING', { hp: 1 }),
    mkUnit('B0', 'B', 'STANDING'), mkUnit('B1', 'B', 'DOWNED')
  ], 100);
  eq(checkWipeAndRoundCap(s1, cfg), 'A', '存活数 3:1 应判 A 胜（第 1 级）');
  const log1 = s1.log.find(e => e.payload?.source === '100回合三级判定');
  eq(log1?.payload?.step, 1, '应记录第 1 级判定');

  // ② 存活数相同，按当前气血百分比之和
  const s2 = mkState([
    mkUnit('A0', 'A', 'STANDING', { hp: 80, maxHp: 100 }),
    mkUnit('A1', 'A', 'STANDING', { hp: 60, maxHp: 100 }),
    mkUnit('B0', 'B', 'STANDING', { hp: 90, maxHp: 100 }),
    mkUnit('B1', 'B', 'STANDING', { hp: 40, maxHp: 100 })
  ], 100);
  eq(checkWipeAndRoundCap(s2, cfg), 'A', '百分比和 1.40:1.30 应判 A 胜（第 2 级）');

  // ③ 仍相同判平局
  const s3 = mkState([
    mkUnit('A0', 'A', 'STANDING', { hp: 70, maxHp: 100 }),
    mkUnit('B0', 'B', 'STANDING', { hp: 70, maxHp: 100 })
  ], 100);
  eq(checkWipeAndRoundCap(s3, cfg), 'DRAW', '完全相同应判平局（第 3 级）');

  // DORMANT 不计存活但计入全灭分母（全 DORMANT 一方直接判负，不进入回合上限判定）
  const s4 = mkState([
    mkUnit('A0', 'A', 'STANDING'),
    mkUnit('B0', 'B', 'DORMANT'), mkUnit('B1', 'B', 'SEVERED')
  ], 99);
  eq(checkWipeAndRoundCap(s4, cfg), 'A', 'B 全 DORMANT/SEVERED 应判全灭负于 A');
});

test('R13 补天玉顺序：最后站立人物倒地时先扶起并阻止全灭判负，每场 1 次，灵宠不适用', () => {
  const s = mkState([
    mkUnit('A0', 'A', 'DOWNED', { hp: -80, negativeHp: -80, artifactId: 'butianyu', maxHp: 1000, groupIndex: 0 }),
    mkUnit('A1', 'A', 'DOWNED', { hp: -20, negativeHp: -20, groupIndex: 1 }),
    mkUnit('B0', 'B', 'STANDING')
  ]);
  eq(checkWipeAndRoundCap(s, cfg), null, '补天玉应先于全灭判负触发并阻止判负');
  const a0 = s.units[0];
  eq(a0.status, 'STANDING', '应脱离倒地');
  eq(a0.hp, Math.round(a0.maxHp * 0.2), '应扶起至 20% 气血');
  eq(a0.negativeHp, 0, '应清除负血');
  eq(a0.skillUses.butianyuRegenTurns, 3, '应标记 3 回合每回合回 10%');
  eq(s.flags.butianyuTriggered, true, '应记录补天玉已触发');
  assert(s.log.some(e => e.type === 'REVIVE' && e.payload?.source === '补天玉'), '应公示补天玉 REVIVE 事件');
  // 每场 1 次：再全灭时不再救援
  a0.status = 'DOWNED'; a0.hp = -500; a0.negativeHp = -500;
  eq(checkWipeAndRoundCap(s, cfg), 'B', '每场 1 次用尽后应正常全灭判负');

  // 灵宠不适用补天玉
  const sp = mkState([
    mkUnit('A0', 'A', 'DOWNED', { kind: 'PET', hp: -80, negativeHp: -80, artifactId: 'butianyu' }),
    mkUnit('B0', 'B', 'STANDING')
  ]);
  eq(checkWipeAndRoundCap(sp, cfg), 'B', '灵宠不得触发补天玉，应正常全灭判负');
});

test('R7 RP200 保留：满 200 每保留 1 回合 +5% 大招加成，上限 +30%，释放后清零', () => {
  const s = mkState([]);
  const u = mkUnit('A0', 'A');
  s.units = [u];
  u.rp = 200;
  syncOverflowHold(s, u, cfg);
  eq(s.flags['rpOverflowHold:A0'] ?? s.flags.rpOverflowHoldRounds ?? u.skillUses.rpOverflowHoldRounds, 1,
    '满 200 第 1 回合应记 1 个保留回合');
  s.round = 2; syncOverflowHold(s, u, cfg);
  s.round = 3; syncOverflowHold(s, u, cfg);
  const meta = { ultimateBonus: 0 };
  const r = castUltimate({ actor: u, state: s, config: cfg, meta });
  eq(r.ok, true, 'RP≥100 应可释放大招');
  eq(u.rp, 100, '固定消耗 100，溢出结转不清零');
  eq(meta.ultimateOverflowHoldRounds, 3, '释放前应累计 3 个保留回合');
  near(meta.ultimateBonus, 0.3, 1e-9, '溢出 +25% 与保留 +15% 合计应封顶 +30%');
  const after = s.flags['rpOverflowHold:A0'] ?? s.flags.rpOverflowHoldRounds ?? u.skillUses.rpOverflowHoldRounds;
  eq(after, 0, '释放后保留回合数应清零');

  // 不满 200 的普通溢出（RP=120）仅得 +5%，无保留加成
  const s2 = mkState([]);
  const u2 = mkUnit('A0', 'A', 'STANDING', { rp: 120 });
  s2.units = [u2];
  const m2 = {};
  castUltimate({ actor: u2, state: s2, config: cfg, meta: m2 });
  eq(u2.rp, 20, '120→大招应结转 20 RP');
  near(m2.ultimateBonus, 0.05, 1e-9, '溢出 20 RP 应 +5%');
});
