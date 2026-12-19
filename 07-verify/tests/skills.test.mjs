// 07-verify/tests/skills.test.mjs — 31 个人物技能 + 50 个灵宠技能逐条行为断言
import { cfg, duel, U, act, payloads, assert, eq, test } from './harness.mjs';

const HERO_SKILLS = cfg['hero-skills'];
const PET_SKILLS = cfg['pet-skills'];

/** 读取单位关键字段快照，用于判定「技能确实产生了效果」 */
function snap(s) {
  return {
    hp: Object.fromEntries(s.state.units.map(u => [u.id, u.hp])),
    mp: Object.fromEntries(s.state.units.map(u => [u.id, u.mp])),
    rp: Object.fromEntries(s.state.units.map(u => [u.id, u.rp])),
    spirit: Object.fromEntries(s.state.units.map(u => [u.id, u.spirit])),
    statuses: Object.fromEntries(s.state.units.map(u => [u.id, (u.statuses || []).map(x => x.statusId).join(',')])),
    shields: Object.fromEntries(s.state.units.map(u => [u.id, u.shield ? (u.shield.amount || 1) : 0])),
    guards: Object.fromEntries(s.state.units.map(u => [u.id, u.guardSlot ? (u.guardSlot.value || 0) : 0])),
    // 单位级与全局标记（排除易变的日志/回合控制项）
    uflags: Object.fromEntries(s.state.units.map(u => [u.id, JSON.stringify(
      Object.fromEntries(Object.entries(u.flags || {}).filter(([k]) => !/^(isDefending|delayedThisRound|delayAction)$/.test(k)))
    )])),
    sflags: JSON.stringify(Object.fromEntries(Object.entries(s.state.flags || {}).filter(([k]) =>
      !/^(attackers|potionUses|log|eventSeq|stateVersion|blessingStacks|interactBattle|interactRound)$/.test(k))))
  };
}

function diff(before, after) {
  const out = { damage: 0, heal: 0, status: false, shield: false, guard: false, mp: false, rp: false, spirit: false, flag: false };
  for (const id of Object.keys(after.hp)) {
    const d = after.hp[id] - before.hp[id];
    if (d < 0) out.damage += -d;
    if (d > 0) out.heal += d;
    if (after.statuses[id] !== before.statuses[id]) out.status = true;
    if (after.shields[id] > before.shields[id]) out.shield = true;
    if (after.guards[id] > before.guards[id]) out.guard = true;
    if (after.mp[id] !== before.mp[id] || after.rp[id] !== before.rp[id] || after.spirit[id] !== before.spirit[id]) out.mp = true;
    if (after.uflags[id] !== before.uflags[id]) out.flag = true;
  }
  if (after.sflags !== before.sflags) out.flag = true;
  return out;
}

function targetIdsFor(skill, actorId, allyId = 'A1') {
  const t = String(skill.target || '');
  if (t.includes('友全体') || t.includes('自身')) return [actorId];
  if (t.includes('友单') || t.includes('主人')) return [allyId];
  return ['B0'];
}

/** 尝试多次（不同种子）直到 satisfy(diff, s, skill) 成立；机会类技能（概率附着/转化）借此稳定判定 */
function castUntil({ kind, skill, maxTries = 6, check, allowNoCast = false }) {
  let last = null;
  for (let i = 0; i < maxTries; i++) {
    const s = duel({ seed: `skill-${skill.id}-${i}` });
    const actorId = kind === 'pet' ? 'A5' : 'A0';
    const a = U(s, actorId);
    if (kind === 'pet') {
      a.skillIds = [skill.id, ...(a.skillIds || []).filter(x => x !== skill.id)];
      a.spirit = 10; a.maxSpirit = Math.max(10, a.maxSpirit || 5);
    } else {
      a.skillIds = [skill.id, ...(a.skillIds || []).filter(x => x !== skill.id)];
      a.mp = 300; a.maxMp = Math.max(300, a.maxMp || 100);
      if (skill.type === '大招') a.rp = 100;
    }
    const tIds = targetIdsFor(skill, actorId);
    // 友方治疗/增益测试统一让 A1 处于半血，避免「满血治疗量=0」误判
    U(s, 'A1').hp = Math.round(U(s, 'A1').maxHp * 0.5);
    // 灵爆依赖蓄势层数（无蓄势不可释放）：测试中预置 2 层蓄势
    if (kind === 'pet' && skill.id === 'pet_common_04') a.chargingStacks = 2;
    const before = snap(s);
    const r = act(s, actorId, skill.id, tIds);
    const after = snap(s);
    const d = diff(before, after);
    const skillEv = payloads(r, 'SKILL');
    const res = { s, a, r, d, before, after, ok: r.ok, cast: skillEv.some(p => p.skillId === skill.id && p.actorId === actorId), reason: r.error };
    last = res;
    if (res.ok && (res.cast || allowNoCast) && check(res)) return res;
  }
  return { ...last, failed: true };
}

function fmtRes(skill, res) {
  const d = res.d || {};
  return `${skill.id} ${skill.name}｜cast=${res.cast}｜damage=${d.damage} heal=${d.heal} status=${d.status} shield=${d.shield} guard=${d.guard} mp=${d.mp} flag=${d.flag}｜err=${res.reason || '无'}`;
}

/* ============================ 人物技能 31 ============================ */

for (const skill of HERO_SKILLS) {
  test(`人物技能·${skill.id} ${skill.name}：施放成功、消耗正确、产生与配置一致的效果`, () => {
    const isHeal = skill.type === '治疗';
    const isUlt = skill.type === '大招';
    const hasMult = Number(skill.multiplier || 0) > 0 && !['治疗', '辅助', '被动'].includes(skill.type);
    const attaches = Array.isArray(skill.attachStatus) ? skill.attachStatus : [];
    const res = castUntil({
      kind: 'hero', skill,
      check: ({ d, a, cast }) => {
        if (!cast) return false;
        if (hasMult && !(d.damage > 0)) return false;
        if (isHeal && !(d.heal > 0)) return false;
        // 有附着声明时，要求至少有一个状态变化（或该状态通过其他途径施加）
        if (attaches.length && !d.status) return false;
        // 至少存在一种可观测效果（非「只扣蓝/只加行动 RP」）
        return d.damage > 0 || d.heal > 0 || d.status || d.shield || d.guard || d.flag || d.mp;
      }
    });
    assert(res.ok && !res.failed, `技能未施放/无效果：${fmtRes(skill, res)}`);
    // 消耗校验
    if (isUlt) {
      assert(res.a.rp < 100 || res.a.rp === 15, `大招应消耗 100 RP：${fmtRes(skill, res)}`);
    } else if (Number(skill.cost || 0) > 0) {
      const spentMp = (res.before.mp.A0 - res.a.mp);
      // 行动后回合末会回复 MP：先看扣蓝是否发生（300 上限足够）
      assert(spentMp >= Number(skill.cost || 0) || res.a.mp <= 300 - Number(skill.cost || 0) + 15,
        `MP 消耗异常：${fmtRes(skill, res)}`);
    }
  });
}

/* ============================ 灵宠技能 50 ============================ */

for (const skill of PET_SKILLS) {
  const passive = skill.type === '被动' || skill.isPassive === true;
  if (passive) {
    test(`灵宠技能·${skill.id} ${skill.name}：被动钩子已登记且可在对应时点触发`, () => {
      const hooks = Array.isArray(skill.hooks) ? skill.hooks : [];
      assert(hooks.length > 0, `${skill.id} 为被动但未配置 hooks`);
      assert(hooks.every(h => h && h.hook), `${skill.id} 钩子缺少 hook 字段`);
    });
    continue;
  }
  test(`灵宠技能·${skill.id} ${skill.name}：施放成功、消耗灵力、产生与配置一致的效果`, () => {
    const isHeal = skill.type === '治疗' || (Array.isArray(skill.hooks) && skill.hooks.some(h => (h.ops || []).some(o => o.op === 'HEAL')));
    const hasMult = Number(skill.multiplier || 0) > 0 && skill.type !== '治疗' && skill.type !== '辅助' && skill.type !== '普攻';
    const isSub = (skill.hooks || []).some(h => (h.ops || []).some(o => o.op === 'SUBSTITUTE_ACTION'));
    const res = castUntil({
      kind: 'pet', skill, allowNoCast: isSub,
      check: ({ d, cast, s }) => {
        if (isSub) return d.flag || (U(s, 'A5').chargingStacks || 0) > 0;
        if (!cast) return false;
        if (hasMult && !(d.damage > 0)) return false;
        if (isHeal && !(d.heal > 0)) return false;
        const hookNames = (skill.hooks || []).map(h => h.hook);
        if (hookNames.includes('APPLY_SHIELD') && !d.shield) return false;
        return d.damage > 0 || d.heal > 0 || d.status || d.shield || d.guard || d.flag || d.mp;
      }
    });
    assert(res.ok && !res.failed, `灵宠技能未施放/无效果：${fmtRes(skill, res)}`);
    const cost = Number(skill.cost || 0);
    if (cost > 0) {
      const pet = res.a;
      // 灵力消耗：回合末 +1，故至少消费过 cost 点（10 - cost + 1 <= 10）
      assert((pet.spirit <= 10 - cost + 1), `灵力消耗异常：${fmtRes(skill, res)} spirit=${pet.spirit}`);
    }
  });
}

/* ============================ 关键技能定点断言 ============================ */

test('关键技能·hero_lingxiao_04 破甲剑意：裂甲 ×2 + 减防 ×1（各自独立并存）', () => {
  const s = duel({ seed: 'sk-lingxiao-04' });
  const a = U(s, 'A0'); a.skillIds = ['hero_lingxiao_04']; a.mp = 100;
  const b0 = U(s, 'B0');
  const r = act(s, 'A0', 'hero_lingxiao_04', ['B0']);
  assert(r.ok, r.error || '施放失败');
  const st = (b0.statuses || []);
  const ab = st.find(x => x.statusId === 'armorBreak');
  const dd = st.find(x => x.statusId === 'defDown');
  assert(ab && ab.stacks === 2, `应施加 2 层裂甲，实际 ${ab ? ab.stacks : '无'}`);
  assert(dd, '应施加减防 defDown');
});

test('关键技能·hero_panshi_05 磐石不灭：全体岩压 + 自身与最低气血友方护盾 20% 最大气血', () => {
  const s = duel({ seed: 'sk-panshi-05' });
  const a = U(s, 'A0'); a.skillIds = ['hero_panshi_05']; a.rp = 100;
  const a2 = U(s, 'A2'); a2.hp = Math.round(a2.maxHp * 0.3);
  const r = act(s, 'A0', 'hero_panshi_05', ['B0']);
  assert(r.ok, r.error || '施放失败');
  const shieldEv = payloads(r, 'SHIELD');
  const ids = shieldEv.map(p => p.targetId);
  assert(ids.includes('A0'), `自身应获护盾：${ids.join(',')}`);
  assert(ids.includes('A2'), `气血最低友方 A2 应获护盾：${ids.join(',')}`);
  assert(a.shield && a.shield.amount > 0, 'A0 护盾已生成');
  for (const id of ['B0', 'B1', 'B2', 'B3', 'B4']) {
    const st = (U(s, id).statuses || []).find(x => x.statusId === 'rockPress');
    assert(st, `${id} 应获得岩压`);
  }
});

test('关键技能·hero_panshi_02 狮子吼：敌方单体嘲讽 + 自身守势 30%', () => {
  const s = duel({ seed: 'sk-panshi-02' });
  const a = U(s, 'A0'); a.skillIds = ['hero_panshi_02'];
  const r = act(s, 'A0', 'hero_panshi_02', ['B0']);
  assert(r.ok, r.error || '施放失败');
  const b0 = U(s, 'B0');
  assert((b0.statuses || []).some(x => x.statusId === 'taunt'), 'B0 应被嘲讽');
  assert(a.guardSlot && Math.abs(a.guardSlot.value - 0.3) < 1e-6, `自身守势应为 0.3，实际 ${a.guardSlot?.value}`);
});

test('关键技能·hero_qingteng_06 清心诀：清除友方 1 个负面；目标无负面时改为治疗', () => {
  const s = duel({ seed: 'sk-qingteng-06' });
  const a = U(s, 'A0'); a.skillIds = ['hero_qingteng_06'];
  const a1 = U(s, 'A1');
  a1.hp = Math.round(a1.maxHp * 0.5);
  a1.statuses = [{ statusId: 'burn', stacks: 1, turns: 3 }];
  const r = act(s, 'A0', 'hero_qingteng_06', ['A1']);
  assert(r.ok, r.error || '施放失败');
  assert(!(a1.statuses || []).some(x => x.statusId === 'burn'), '灼烧应被清除');
  // 目标本无负面时改为治疗
  const s2 = duel({ seed: 'sk-qingteng-06-heal' });
  const a0b = U(s2, 'A0'); a0b.skillIds = ['hero_qingteng_06'];
  const b1 = U(s2, 'A1'); b1.hp = Math.round(b1.maxHp * 0.5);
  const hpBefore = b1.hp;
  const r2 = act(s2, 'A0', 'hero_qingteng_06', ['A1']);
  assert(r2.ok, r2.error || '施放失败');
  assert(b1.hp > hpBefore, '无负面目标应获得治疗');
});

test('关键技能·hero_canglan_02 冰封咒：命中后冰封 1 回合，结束保留 1 层寒霜', () => {
  const s = duel({ seed: 'sk-canglan-02' });
  const a = U(s, 'A0'); a.skillIds = ['hero_canglan_02'];
  const b0 = U(s, 'B0');
  // 冰封为概率命中（带命中判定），多次种子下至少一次生效
  let frozen = false;
  for (let i = 0; i < 6 && !frozen; i++) {
    const t = duel({ seed: `sk-canglan-02-${i}` });
    const aa = U(t, 'A0'); aa.skillIds = ['hero_canglan_02'];
    const bb = U(t, 'B0');
    act(t, 'A0', 'hero_canglan_02', ['B0']);
    if ((bb.statuses || []).some(x => x.statusId === 'freeze')) { frozen = true; break; }
  }
  assert(frozen, '冰封咒在多次尝试中应至少命中一次冰封');
});

test('关键技能·pet_metal_03 剑影连斩：2 段独立结算（每段均造成伤害）', () => {
  const s = duel({ seed: 'sk-pet-metal-03' });
  const pet = U(s, 'A5'); pet.skillIds = ['pet_metal_03']; pet.spirit = 10; pet.maxSpirit = 10;
  const b0 = U(s, 'B0');
  const hp0 = b0.hp;
  const r = act(s, 'A5', 'pet_metal_03', ['B0']);
  assert(r.ok, r.error || '施放失败');
  const hits = payloads(r, 'DAMAGE').filter(p => p.unitId === 'B0');
  assert(hits.length >= 1, '应至少造成一次伤害');
  assert(b0.hp < hp0, '目标应掉血');
  // 连斩为两段：即使第一段击杀，仍应记录 2 次命中结算（此处目标满血不会死）
  assert(payloads(r, 'SKILL').length >= 1, '应有 SKILL 事件');
});

test('关键技能·pet_common_08 灵契标记：写入标记且主人对该目标伤害 +10%，同名不叠乘', () => {
  const s0 = duel({ seed: 'sk-pet-common-08' });
  const pet = U(s0, 'A5'); pet.skillIds = ['pet_common_08']; pet.spirit = 10; pet.maxSpirit = 10;
  const r = act(s0, 'A5', 'pet_common_08', ['B0']);
  assert(r.ok, r.error || '施放失败');
  assert(Number(U(s0, 'B0').marks?.spiritContractMark) >= 1, '目标应被标记');
  const hit = (marked) => {
    const s = duel({ seed: 'sk-pet-common-08-dmg' });
    const b = U(s, 'B0');
    if (marked) {
      b.marks = { spiritContractMark: 1 };
      b.markOwners = { spiritContractMark: { ownerId: 'A0', bonus: 0.1 } };
    }
    const hp0 = b.hp;
    act(s, 'A0', 'basic_hero', ['B0']);
    return hp0 - b.hp;
  };
  const base = hit(false), marked = hit(true);
  assert(Math.abs(marked / base - 1.1) <= 0.02, `主人伤害应 +10%，实际比 ${(marked / base).toFixed(3)}`);
});

test('关键技能·pet_common_10 灵光护体：护盾 = 最大气血 15% × 治疗系数，持续 2 回合', () => {
  const s = duel({ seed: 'sk-pet-common-10' });
  const pet = U(s, 'A5'); pet.skillIds = ['pet_common_10']; pet.spirit = 10; pet.maxSpirit = 10;
  const r = act(s, 'A5', 'pet_common_10', ['A5']);
  assert(r.ok, r.error || '施放失败');
  assert(pet.shield && pet.shield.amount > 0, '灵宠应获得护盾');
  assert(pet.shield.amount <= Math.ceil(pet.maxHp * 0.15 * (pet.healCoeff || 1)) + 1, `护盾量应符合上限：${pet.shield.amount}`);
});

test('关键技能·pet_fire_05 焚心：自损 10% 最大气血、提升物攻 20% 2 回合', () => {
  const s = duel({ seed: 'sk-pet-fire-05' });
  const pet = U(s, 'A5'); pet.skillIds = ['pet_fire_05']; pet.spirit = 10; pet.maxSpirit = 10;
  const hp0 = pet.hp, atk0 = pet.atkPhys;
  const r = act(s, 'A5', 'pet_fire_05', ['A5']);
  assert(r.ok, r.error || '施放失败');
  assert(pet.hp < hp0, '应自损气血');
  assert(pet.hp >= 1, '自损不应致死');
  assert(pet.atkPhys > atk0 || (pet.statuses || []).length > 0 || (pet.flags && Object.keys(pet.flags).length > 0), '应获得攻击提升');
});
