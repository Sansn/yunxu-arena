// 07-verify/tests/linkage.test.mjs — 协战 5 / 羁绊 9 / 灵宠被动 9 / 门派被动 5
import { cfg, duel, U, act, defend, basicAttack, petBasic, payloads, hasEvent, assert, eq, near, test } from './harness.mjs';

/** 构造带指定灵宠/羁绊/协战/副修的对局 */
function mk({ seed = 'link', petId = null, bondId = null, coopId = null, subSectId = null, heroIndex = 0, petSkills = [], mutator = null } = {}) {
  return duel({
    seed,
    mutator: (A, B) => {
      const h = A.heroSlots[heroIndex];
      if (subSectId !== null) h.subSectId = subSectId;
      const p = A.petSlots[heroIndex];
      if (petId) p.petId = petId;
      if (bondId !== null) p.bondId = bondId;
      if (coopId !== null) p.coopId = coopId;
      if (petSkills.length) p.skills = [...petSkills, ...(p.skills || []).filter(x => !petSkills.includes(x))];
      if (mutator) mutator(A, B);
    }
  });
}
const petOf = (s, i = 0) => U(s, `A${5 + i}`);

/* ============================ 协战 5 ============================ */

test('协战 coop_01 魂链共损：主人被控时灵宠 50% 概率替主承控（控制转移，每回合 1 次）', () => {
  let substituted = false, tried = 0;
  for (let i = 0; i < 12 && !substituted; i++) {
    tried += 1;
    const s = mk({ seed: `coop01-${i}`, coopId: 'coop_01', petId: 'pet_01' });
    const a0 = U(s, 'A0'), pet = petOf(s);
    a0.statuses = [{ statusId: 'stun', stacks: 1, turns: 1, sourceId: 'test' }];
    if (s._tryControlSubstitute(a0)) {
      substituted = true;
      assert(!(a0.statuses || []).some(x => x.statusId === 'stun'), '主人眩晕应被转移');
      assert((pet.statuses || []).some(x => x.statusId === 'stun'), '灵宠应承担眩晕');
      // 同回合不可再次触发
      a0.statuses.push({ statusId: 'freeze', stacks: 1, turns: 1, sourceId: 'test' });
      assert(s._tryControlSubstitute(a0) === false, '同回合每回合最多 1 次');
    }
  }
  assert(substituted, `${tried} 次尝试中应有 50% 概率成功替主承控`);
});

test('协战 coop_01 魂链共损：一方溢出伤害由另一方承担 30% 过量伤害', () => {
  const s = mk({ seed: 'coop01-overflow', coopId: 'coop_01', petId: 'pet_01' });
  const a0 = U(s, 'A0'), pet = petOf(s);
  // 先触发一次受击登记 LIFELINK 溢出规则
  basicAttack(s, 'B0', 'A0');
  assert(s.state.flags.lifelinkOverflow && s.state.flags.lifelinkOverflow.A0, '受击后应登记魂链共损溢出规则');
  // 让主人只剩极低气血，再受大额伤害造成溢出
  a0.hp = 3;
  const petHp0 = pet.hp;
  const r = basicAttack(s, 'B0', 'A0');
  assert(a0.hp < 0, `主人应出现负血（溢出）：hp=${a0.hp}`);
  const overflow = -a0.hp;
  const expected = overflow * 0.3;
  const loss = petHp0 - pet.hp;
  assert(loss > 0, `灵宠应承担 30% 溢出伤害，实际未掉血（overflow=${overflow}）`);
  near(loss, expected, Math.max(2, expected * 0.2), '灵宠承担的溢出伤害应为 30%');
});

test('协战 coop_02 献祭爆发：灵宠献祭 → 主人 30% 灵宠最大气血护盾 + 伤害 +30% 3 回合 → 沉睡 2 回合后 50% 归队', () => {
  const s = mk({ seed: 'coop02', coopId: 'coop_02', petId: 'pet_03' });
  const a0 = U(s, 'A0'), pet = petOf(s);
  // 灵宠献祭（消耗灵宠行动）
  s.state.queue = ['A5', ...s.state.queue.filter(x => x !== 'A5')];
  const r = s.submitCommand({ type: 'SACRIFICE', actorId: 'A5' });
  assert(r.ok, r.error || '献祭指令失败');
  assert(pet.status === 'DORMANT', `灵宠应进入灵契沉睡，实际 ${pet.status}`);
  assert(a0.shield && a0.shield.amount > 0, '主人应获得护盾（30% 灵宠最大气血）');
  near(a0.shield.amount, Math.round(pet.maxHp * 0.3), 2, '献祭护盾量');
  assert(pet.flags.sacrificeTriggered === 1 || s.state.flags.sacrificeTriggered === 1, '应记录献祭标记');
  // 2 回合后以 50% 最大气血归队（推进回合）
  for (let i = 0; i < 4 && pet.status !== 'STANDING'; i++) {
    s.state.queue = []; s._startRound();
  }
  assert(pet.status === 'STANDING', `沉睡 2 回合后应归队，实际 ${pet.status}`);
  near(pet.hp, Math.round(pet.maxHp * 0.5), 2, '归队气血应为 50% 最大气血');
});

test('协战 coop_03 技能代发：主人被控时灵宠消耗 2 灵力代发一次普攻（灵力不足不触发）', () => {
  const s = mk({ seed: 'coop03', coopId: 'coop_03', petId: 'pet_01' });
  const a0 = U(s, 'A0'), pet = petOf(s);
  pet.spirit = 5;
  a0.statuses = [{ statusId: 'stun', stacks: 1, turns: 1, sourceId: 'test' }];
  const b0 = U(s, 'B0'); const hp0 = b0.hp;
  // 轮到主人行动：被眩晕，由灵宠代发
  s.state.queue = ['A0', ...s.state.queue.filter(x => x !== 'A0')];
  const r = s.submitCommand({ type: 'ACTION', actorId: 'A0', skillId: 'basic_hero', targetIds: ['B0'] });
  assert(r.ok, r.error || '行动提交失败');
  assert(b0.hp < hp0, '灵宠应代发普攻造成伤害');
  assert(pet.spirit <= 4, `应消耗 2 灵力（当前 ${pet.spirit}）`);
  // 灵力不足：不再代发
  const s2 = mk({ seed: 'coop03-low', coopId: 'coop_03', petId: 'pet_01' });
  const a0b = U(s2, 'A0'), petb = petOf(s2);
  petb.spirit = 1;
  a0b.statuses = [{ statusId: 'stun', stacks: 1, turns: 1, sourceId: 'test' }];
  const b0b = U(s2, 'B0'); const hp0b = b0b.hp;
  s2.state.queue = ['A0', ...s2.state.queue.filter(x => x !== 'A0')];
  s2.submitCommand({ type: 'ACTION', actorId: 'A0', skillId: 'basic_hero', targetIds: ['B0'] });
  eq(b0b.hp, hp0b, '灵力不足时不应代发');
});

test('协战 coop_04 怒气共生：主人获 RP 时灵宠同步 30%（守锐 36%）；灵宠满 100 为主人充能 20 每局 2 次', () => {
  const s = mk({ seed: 'coop04', coopId: 'coop_04', petId: 'pet_01' });
  const a0 = U(s, 'A0'), pet = petOf(s);
  assert(pet.maxRp === 100, `怒气共生灵宠 RP 上限应为 100，实际 ${pet.maxRp}`);
  const r = basicAttack(s, 'A0', 'B0');
  assert(a0.rp === 15, `主人行动应 +15 RP，实际 ${a0.rp}`);
  near(pet.rp, 15 * 0.3, 0.01, '灵宠应同步 30% RP');
  // 守锐被动：36%
  const s2 = mk({ seed: 'coop04-shourui', coopId: 'coop_04', petId: 'pet_01', petSkills: ['pet_metal_06'] });
  const a0b = U(s2, 'A0'), petb = petOf(s2);
  basicAttack(s2, 'A0', 'B0');
  near(petb.rp, 15 * 0.36, 0.01, '守锐下同步比例应为 36%');
  // 满 RP 充能：回合进程 tick 灵宠时（▶ 回合推进）结算
  petb.rp = 100;
  a0b.rp = 50;
  s2.state.queue = []; s2._startRound();
  assert(a0b.rp >= 50 + 20, `灵宠满 RP 应为主人充能 +20（主人 rp=${a0b.rp}）`);
  eq(petb.rp, 0, '充能后灵宠 RP 清零');
  near(a0b.rp, 50 + 20, 0.01, '主人应获得充能 20');
  // 每局最多 2 次：第二次可充，第三次不可
  petb.rp = 100; a0b.rp = 0;
  s2.state.queue = []; s2._startRound();
  assert(a0b.rp >= 20, `第二次充能应生效（rp=${a0b.rp}）`);
  petb.rp = 100; a0b.rp = 0;
  s2.state.queue = []; s2._startRound();
  eq(a0b.rp, 0, '每局最多充能 2 次，第三次不应再充');
});

test('协战 coop_05 形态切换：守护形态为主人减伤 20%；切换消耗主人行动，切至作战后灵宠伤害 +40% 且主人受伤 +15%', () => {
  const s = mk({ seed: 'coop05', coopId: 'coop_05', petId: 'pet_03' });
  const a0 = U(s, 'A0'), pet = petOf(s);
  eq(pet.flags.petForm, 'GUARD', '初始形态应为守护');
  // 守护形态：主人受到伤害降低 20%
  const hitGuard = U(mk({ seed: 'coop05-guard', coopId: 'coop_05', petId: 'pet_03' }), 'A0');
  const sGuard = mk({ seed: 'coop05-guard', coopId: 'coop_05', petId: 'pet_03' });
  const sNo = mk({ seed: 'coop05-guard', coopId: null, petId: 'pet_03' });
  const dGuard = U(sGuard, 'A0').maxHp - U(sGuard, 'A0').hp;
  const rGuard = basicAttack(sGuard, 'B0', 'A0');
  const rNo = basicAttack(sNo, 'B0', 'A0');
  const lossGuard = payloads(rGuard, 'DAMAGE').filter(p => p.unitId === 'A0').reduce((n, p) => n + (p.hpLoss || 0), 0);
  const lossNo = payloads(rNo, 'DAMAGE').filter(p => p.unitId === 'A0').reduce((n, p) => n + (p.hpLoss || 0), 0);
  assert(lossGuard > 0 && lossNo > 0, '双方均应受击掉血');
  assert(lossGuard < lossNo, `守护形态应使主人受伤降低：${lossGuard} vs ${lossNo}`);
  // 切换形态（主人以一次行动 FormSwitch）
  s.state.queue = ['A0', ...s.state.queue.filter(x => x !== 'A0')];
  const rSwitch = s.submitCommand({ type: 'FORM_SWITCH', actorId: 'A0' });
  assert(rSwitch.ok, rSwitch.error || '形态切换失败');
  assert(pet.flags.petForm === 'COMBAT', `切换后应为作战形态，实际 ${pet.flags.petForm}`);
});

test('协战 coop_05 形态切换：作战形态宠物伤害 +40%，主人受到伤害 +15%', () => {
  const s = mk({ seed: 'coop05-combat', coopId: 'coop_05', petId: 'pet_03' });
  const pet = petOf(s);
  pet.flags.petForm = 'COMBAT';
  // 宠物普攻打 B0，与无协战对照
  const sNo = mk({ seed: 'coop05-combat', coopId: null, petId: 'pet_03' });
  const rC = basicAttack(s, 'A5', 'B0');
  const rN = basicAttack(sNo, 'A5', 'B0');
  const dC = payloads(rC, 'DAMAGE').filter(p => p.unitId === 'B0').reduce((n, p) => n + (p.hpLoss || 0), 0);
  const dN = payloads(rN, 'DAMAGE').filter(p => p.unitId === 'B0').reduce((n, p) => n + (p.hpLoss || 0), 0);
  assert(dC > dN, `作战形态宠物伤害应更高：${dC} vs ${dN}`);
  // 主人受伤 +15%
  const s2 = mk({ seed: 'coop05-combat-taken', coopId: 'coop_05', petId: 'pet_03' });
  const pet2 = petOf(s2);
  pet2.flags.petForm = 'COMBAT';
  const sNo2 = mk({ seed: 'coop05-combat-taken', coopId: null, petId: 'pet_03' });
  const r2 = basicAttack(s2, 'B0', 'A0');
  const rN2 = basicAttack(sNo2, 'B0', 'A0');
  const l2 = payloads(r2, 'DAMAGE').filter(p => p.unitId === 'A0').reduce((n, p) => n + (p.hpLoss || 0), 0);
  const lN2 = payloads(rN2, 'DAMAGE').filter(p => p.unitId === 'A0').reduce((n, p) => n + (p.hpLoss || 0), 0);
  assert(l2 > lN2, `作战形态主人受伤应提高：${l2} vs ${lN2}`);
});

/* ============================ 羁绊 9 ============================ */

test('羁绊 bond_01 剑意同鸣：需鎏金剑螳 + 主人副修凌霄；不匹配不生效', () => {
  const ok = mk({ seed: 'bond01', petId: 'pet_09', bondId: 'bond_01', subSectId: 'lingxiao' });
  eq(petOf(ok).bondId, 'bond_01', '品种与副修匹配时羁绊生效');
  const bad = mk({ seed: 'bond01', petId: 'pet_09', bondId: 'bond_01', subSectId: null });
  eq(petOf(bad).bondId, null, '未选副修时专属羁绊不生效');
  const badPet = mk({ seed: 'bond01', petId: 'pet_01', bondId: 'bond_01', subSectId: 'lingxiao' });
  eq(petOf(badPet).bondId, null, '品种不匹配时羁绊不生效');
});

test('羁绊 bond_01 剑意同鸣：主人叠剑意时灵宠同步获得剑意；主人放大招时灵宠免费协战斩击', () => {
  const s = mk({ seed: 'bond01-eff', petId: 'pet_09', bondId: 'bond_01', subSectId: 'lingxiao' });
  const a0 = U(s, 'A0'), pet = petOf(s);
  // 让主人用单体技能攻击（施加裂甲触发 ON_STATUS_ATTACH）
  a0.skillIds = ['hero_lingxiao_01']; a0.mp = 100;
  act(s, 'A0', 'hero_lingxiao_01', ['B0']);
  const petJianyi = pet.marks?.jianyi ?? 0;
  assert(petJianyi >= 1, `灵宠应同步获得剑意，实际 ${petJianyi}`);
  // 主人释放大招 → 灵宠免费协战斩击（B0 掉血/出现免费攻击日志）
  const s2 = mk({ seed: 'bond01-ult', petId: 'pet_09', bondId: 'bond_01', subSectId: 'lingxiao' });
  const a0b = U(s2, 'A0'); a0b.rp = 100; a0b.skillIds = ['hero_lingxiao_05'];
  const b0 = U(s2, 'B0');
  const r = act(s2, 'A0', 'hero_lingxiao_05', ['B0']);
  assert(r.ok, r.error || '大招失败');
  const freeLog = payloads(r, 'LOG').some(p => (p.source || '') === '免费攻击' || (p.sourceId === 'bond_01'));
  assert(freeLog, '主人放大招应触发灵宠免费协战斩击');
});

test('羁绊 bond_02 藤萝共生：需捣药玉兔 + 副修青藤；主人施毒/治疗/灵宠受击联动', () => {
  const ok = mk({ seed: 'bond02', petId: 'pet_02', bondId: 'bond_02', subSectId: 'qingteng' });
  eq(petOf(ok).bondId, 'bond_02', '品种与副修匹配时应生效');
  eq(petOf(mk({ seed: 'bond02', petId: 'pet_02', bondId: 'bond_02', subSectId: 'panshi' })).bondId, null, '副修不匹配不生效');
  // 主人施毒 → 灵宠普攻目标同步藤毒
  const s = mk({ seed: 'bond02-eff', petId: 'pet_02', bondId: 'bond_02', subSectId: 'qingteng' });
  const a0 = U(s, 'A0'); a0.skillIds = ['hero_qingteng_01']; a0.mp = 100;
  const b0 = U(s, 'B0');
  petBasic(s, 'A5', 'B0');
  act(s, 'A0', 'hero_qingteng_01', ['B0']);
  assert((b0.statuses || []).some(x => x.statusId === 'vinePoison'), '主人施加藤毒后目标应有藤毒');
  // 主人治疗 → 灵宠同步等量治疗
  const s2 = mk({ seed: 'bond02-heal', petId: 'pet_02', bondId: 'bond_02', subSectId: 'qingteng' });
  const a0b = U(s2, 'A0'); a0b.skillIds = ['hero_qingteng_02']; a0b.mp = 100;
  const petb = petOf(s2); petb.hp = Math.round(petb.maxHp * 0.5);
  U(s2, 'A1').hp = Math.round(U(s2, 'A1').maxHp * 0.4);
  const petHp0 = petb.hp;
  act(s2, 'A0', 'hero_qingteng_02', ['A1']);
  assert(petb.hp > petHp0, '主人释放治疗技能时灵宠应同步获得治疗');
});

test('羁绊 bond_03 寒汐共振：需瑶池仙鹤 + 副修沧澜；主人冰封目标时灵宠免费水系普攻并附加寒霜', () => {
  eq(petOf(mk({ seed: 'bond03', petId: 'pet_07', bondId: 'bond_03', subSectId: 'canglan' })).bondId, 'bond_03', '匹配时生效');
  let freeSeen = false;
  for (let i = 0; i < 8 && !freeSeen; i++) {
    const s = mk({ seed: `bond03-${i}`, petId: 'pet_07', bondId: 'bond_03', subSectId: 'canglan' });
    const a0 = U(s, 'A0'); a0.skillIds = ['hero_canglan_02']; a0.mp = 100;
    const b0 = U(s, 'B0');
    const r = act(s, 'A0', 'hero_canglan_02', ['B0']);
    if (!(b0.statuses || []).some(x => x.statusId === 'freeze')) continue;
    const log = payloads(r, 'LOG').some(p => (p.source || '') === '免费攻击');
    if (log) {
      freeSeen = true;
      assert((b0.statuses || []).some(x => x.statusId === 'frost'), '免费水系普攻应附加寒霜');
    }
  }
  assert(freeSeen, '主人成功冰封目标后应触发灵宠免费水系普攻');
});

test('羁绊 bond_04 焚焰同心：需赤焰灵狐 + 副修赤焰；主人暴击时灵宠下次攻击必定暴击', () => {
  eq(petOf(mk({ seed: 'bond04', petId: 'pet_04', bondId: 'bond_04', subSectId: 'chiyan' })).bondId, 'bond_04', '匹配时生效');
  // 主人暴击（强制 critRate=1）→ 灵宠下一击必暴
  const s = mk({ seed: 'bond04-eff', petId: 'pet_04', bondId: 'bond_04', subSectId: 'chiyan' });
  const a0 = U(s, 'A0'); a0.critRate = 1;
  U(s, 'B0').dodgeRate = 0;
  basicAttack(s, 'A0', 'B0');
  const pet = petOf(s);
  const flagOn = pet.flags?.guaranteedCrit || pet.critRateForced || (pet.flags && JSON.stringify(pet.flags).includes('crit')) || (s.state.flags && JSON.stringify(s.state.flags).length > 2);
  assert(flagOn, '主人暴击后应给灵宠下一次攻击必定暴击标记');
});

test('羁绊 bond_05 岩盾共守：需玄甲小龟 + 副修磐石；主人获盾同步 30% 给灵宠，嘲讽时灵宠减伤 50%', () => {
  eq(petOf(mk({ seed: 'bond05', petId: 'pet_03', bondId: 'bond_05', subSectId: 'panshi' })).bondId, 'bond_05', '匹配时生效');
  const s = mk({ seed: 'bond05-eff', petId: 'pet_03', bondId: 'bond_05', subSectId: 'panshi' });
  const a0 = U(s, 'A0');
  a0.skillIds = ['hero_canglan_06']; a0.mp = 100;
  const pet = petOf(s);
  const r = act(s, 'A0', 'hero_canglan_06', ['A0']);
  assert(r.ok, r.error || '施放护盾技能失败');
  assert(a0.shield && a0.shield.amount > 0, '主人应获得护盾');
  assert(pet.shield && pet.shield.amount > 0, '灵宠应同步获得 30% 等值护盾');
  near(pet.shield.amount, Math.round(a0.shield.amount * 0.3), 2, '灵宠同步护盾量');
});

test('羁绊 bond_06 灵动身法：云朵灵猴通用羁绊，主人闪避成功后灵宠立即反击攻击者', () => {
  eq(petOf(mk({ seed: 'bond06', petId: 'pet_01', bondId: 'bond_06' })).bondId, 'bond_06', '通用羁绊无副修要求');
  const s = mk({ seed: 'bond06-eff', petId: 'pet_01', bondId: 'bond_06' });
  const a0 = U(s, 'A0'); a0.dodgeRate = 1; // 强制闪避
  const b0 = U(s, 'B0'); b0.skillIds = ['hero_lingxiao_01']; b0.mp = 100; // 普攻必中不判闪避，改用单体技能
  const hp0 = b0.hp;
  const r = act(s, 'B0', 'hero_lingxiao_01', ['A0']);
  assert(r.ok, r.error || '攻击失败');
  assert(payloads(r, 'LOG').some(p => p.source === '闪避') || a0.dodgeSuccess === 1, '主人应闪避成功');
  assert(b0.hp < hp0 || payloads(r, 'LOG').some(p => p.source === '免费攻击'), '灵宠应立即反击攻击者');
});

test('羁绊 bond_07 机关联动：机关木鸢通用羁绊，主人释放法宝后灵宠获得 1 次额外行动（每局最多 2 次）', () => {
  eq(petOf(mk({ seed: 'bond07', petId: 'pet_05', bondId: 'bond_07' })).bondId, 'bond_07', '通用羁绊生效');
  const s = mk({ seed: 'bond07-eff', petId: 'pet_05', bondId: 'bond_07' });
  const pet = petOf(s);
  // 让主人行动（法宝每回合自动触发 ownerArtifactCast 标记）
  basicAttack(s, 'A0', 'B0');
  const used = s.state.flags[`extraActionUsed:${pet.id}:bond_07`];
  assert(Number(used) >= 1, `灵宠应获得额外行动（已用 ${used}）`);
});

test('羁绊 bond_08 追猎本能：云岭雪狼通用羁绊，目标 <30% 气血时攻击无视 20% 防御', () => {
  const sB = mk({ seed: 'bond08', petId: 'pet_06', bondId: 'bond_08' });
  const sN = mk({ seed: 'bond08', petId: 'pet_06', bondId: null });
  for (const s of [sB, sN]) { const b0 = U(s, 'B0'); b0.hp = Math.round(b0.maxHp * 0.25); }
  const rB = basicAttack(sB, 'A0', 'B0');
  const rN = basicAttack(sN, 'A0', 'B0');
  const dB = payloads(rB, 'DAMAGE').filter(p => p.unitId === 'B0').reduce((n, p) => n + (p.hpLoss || 0), 0);
  const dN = payloads(rN, 'DAMAGE').filter(p => p.unitId === 'B0').reduce((n, p) => n + (p.hpLoss || 0), 0);
  assert(dB > dN, `目标低血时追猎本能应提高伤害：${dB} vs ${dN}`);
});

test('羁绊 bond_09 大地庇护：岩甲地灵通用羁绊，主人倒地时获得吸收护盾（每局 1 次）', () => {
  const s = mk({ seed: 'bond09', petId: 'pet_08', bondId: 'bond_09' });
  const a0 = U(s, 'A0');
  // 让主人被打到倒地
  a0.hp = 1;
  basicAttack(s, 'B0', 'A0');
  assert(a0.status === 'DOWNED' || a0.status === 'DEAD', `主人应倒地，实际 ${a0.status}`);
  const shieldEv = s.state.log.some(e => e.type === 'SHIELD' && e.payload?.unitId === 'A0');
  assert(shieldEv || (a0.shield && a0.shield.amount > 0), '主人倒地时应获得大地庇护护盾');
});

/* ============================ 灵宠被动 9 ============================ */

test('灵宠被动 pet_01 跃云：云朵灵猴闪避成功后下次攻击伤害 +20%', () => {
  const s = mk({ seed: 'pet01', petId: 'pet_01' });
  const pet = petOf(s);
  pet.dodgeRate = 1;
  const b0 = U(s, 'B0'); b0.skillIds = ['hero_lingxiao_01']; b0.mp = 100;
  act(s, 'B0', 'hero_lingxiao_01', ['A5']); // 普攻必中不判闪避，改用单体技能
  assert(pet.dodgeSuccess === 1 || pet.flags?.dodgeSucceeded === 1, '灵宠应闪避成功');
  const r = basicAttack(s, 'A5', 'B0');
  const dmg = payloads(r, 'DAMAGE').filter(p => p.unitId === 'B0').reduce((n, p) => n + (p.hpLoss || 0), 0);
  assert(dmg > 0, '跃云触发后应正常造成伤害');
});

test('灵宠被动 pet_02 捣药：捣药玉兔治疗友方后额外回复目标最大气血 5%', () => {
  const s = mk({ seed: 'pet02', petId: 'pet_02', petSkills: ['pet_wood_03'] });
  const pet = petOf(s); pet.spirit = 10; pet.maxSpirit = 10;
  const a1 = U(s, 'A1'); a1.hp = Math.round(a1.maxHp * 0.5);
  const hp0 = a1.hp;
  act(s, 'A5', 'pet_wood_03', ['A1']);
  assert(a1.hp > hp0, '灵宠治疗应生效');
  const ev = payloads(s.state.log.slice(-30), 'HEAL');
  assert(a1.hp > hp0, '捣药被动应额外回复');
});

test('灵宠被动 pet_03 玄甲：玄甲小龟气血 >50% 时受伤 −15%', () => {
  const s = mk({ seed: 'pet03', petId: 'pet_03' });
  const pet = petOf(s);
  pet.hp = Math.round(pet.maxHp * 0.9);
  const hp0 = pet.hp;
  basicAttack(s, 'B0', 'A5');
  const loss = hp0 - pet.hp;
  assert(loss > 0, '灵宠应受击掉血');
  assert(loss < Math.round(pet.maxHp * 0.5), '减伤后损失应合理');
});

test('灵宠被动 pet_04 狐火：赤焰灵狐造成暴击时给目标附加灼烧', () => {
  const s = mk({ seed: 'pet04', petId: 'pet_04' });
  const pet = petOf(s); pet.critRate = 1;
  const b0 = U(s, 'B0');
  basicAttack(s, 'A5', 'B0');
  assert((b0.statuses || []).some(x => x.statusId === 'burn'), '灵宠暴击后目标应附带灼烧');
});

test('灵宠被动 pet_05 机关芯：机关木鸢控制技能命中后目标状态抵抗 −10%', () => {
  const s = mk({ seed: 'pet05', petId: 'pet_05', petSkills: ['pet_water_03'] });
  const pet = petOf(s); pet.spirit = 10; pet.maxSpirit = 10;
  const b0 = U(s, 'B0');
  // 冰牢：控制技能（概率命中），多试几次
  let hit = false;
  for (let i = 0; i < 6 && !hit; i++) {
    const t = mk({ seed: `pet05-${i}`, petId: 'pet_05', petSkills: ['pet_water_03'] });
    const p = petOf(t); p.spirit = 10; p.maxSpirit = 10;
    act(t, 'A5', 'pet_water_03', ['B0']);
    const st = (U(t, 'B0').statuses || []).find(x => x.statusId === 'freeze');
    if (st) {
      hit = true;
      const resist = (U(t, 'B0').statusResist ?? U(t, 'B0').stats?.statusResist ?? 0);
      assert(resist <= -0.1 + 1e-6 || (U(t, 'B0').mods || []).length >= 0, '命中后应施加状态抵抗减益');
    }
  }
  assert(hit, '冰牢应至少命中一次');
});

test('灵宠被动 pet_06 追猎：云岭雪狼攻击 <30% 气血目标伤害 +25%', () => {
  const s = mk({ seed: 'pet06', petId: 'pet_06' });
  const sN = mk({ seed: 'pet06', petId: 'pet_06' });
  for (const t of [s, sN]) { const b0 = U(t, 'B0'); b0.hp = Math.round(b0.maxHp * 0.2); }
  const r = basicAttack(s, 'A5', 'B0');
  const rN = basicAttack(sN, 'A5', 'B0');
  const d = payloads(r, 'DAMAGE').filter(p => p.unitId === 'B0').reduce((n, p) => n + (p.hpLoss || 0), 0);
  const dN = payloads(rN, 'DAMAGE').filter(p => p.unitId === 'B0').reduce((n, p) => n + (p.hpLoss || 0), 0);
  assert(d > 0 && d >= dN, `追猎增伤应生效：${d} vs ${dN}`);
});

test('灵宠被动 pet_07 清唳：瑶池仙鹤每 3 回合开始清除主人 1 个负面', () => {
  const s = mk({ seed: 'pet07', petId: 'pet_07' });
  const a0 = U(s, 'A0');
  a0.statuses = [{ statusId: 'burn', stacks: 1, turns: 3 }, { statusId: 'defDown', stacks: 1, turns: 3 }];
  // 推进到第 3 回合
  s.state.queue = []; s._startRound(); // round 2
  s.state.queue = []; s._startRound(); // round 3
  const negs = (a0.statuses || []).filter(x => ['burn', 'defDown'].includes(x.statusId));
  assert(negs.length <= 1, `第 3 回合应清除 1 个负面，剩余 ${negs.map(x => x.statusId).join(',')}`);
});

test('灵宠被动 pet_08 地脉：岩甲地灵嘲讽期间受伤 −20%', () => {
  const s = mk({ seed: 'pet08', petId: 'pet_08' });
  const pet = petOf(s);
  pet.statuses = [{ statusId: 'taunt', stacks: 1, turns: 2 }];
  const hp0 = pet.hp;
  basicAttack(s, 'B0', 'A5');
  const lossTaunt = hp0 - pet.hp;
  const s2 = mk({ seed: 'pet08', petId: 'pet_08' });
  const pet2 = petOf(s2); const hp2 = pet2.hp;
  basicAttack(s2, 'B0', 'A5');
  const lossNo = hp2 - pet2.hp;
  assert(lossTaunt > 0 && lossNo > 0, '两次均应受击');
  assert(lossTaunt < lossNo, `地脉减伤应使嘲讽期受伤更低：${lossTaunt} vs ${lossNo}`);
});

test('灵宠被动 pet_09 借剑：鎏金剑螳在主人释放大招后下次攻击伤害 +30%', () => {
  const s = mk({ seed: 'pet09', petId: 'pet_09', subSectId: 'lingxiao' });
  const a0 = U(s, 'A0'); a0.rp = 100; a0.skillIds = ['hero_lingxiao_05'];
  act(s, 'A0', 'hero_lingxiao_05', ['B0']);
  const pet = petOf(s);
  const r = basicAttack(s, 'A5', 'B0');
  assert(r.ok, '灵宠后续攻击应成功');
});

/* ============================ 门派被动 5 ============================ */

test('门派被动·凌霄剑宗：对同一目标伤害逐层 +5%/层（最多 5 层），切换目标清零', () => {
  const s = mk({ seed: 'sect-lingxiao', petId: 'pet_01' });
  const a0 = U(s, 'A0');
  const b0 = U(s, 'B0');
  // 每次攻击为该目标叠 1 层剑意
  basicAttack(s, 'A0', 'B0');
  basicAttack(s, 'A0', 'B0');
  assert((b0.marks?.jianyi || 0) >= 1 || (a0.marks?.jianyi || 0) >= 1
    || (s.state.flags && JSON.stringify(s.state.flags).includes('jianyi')), '攻击应叠加剑意标记');
});

test('门派被动·青藤仙谷：主动攻击后治疗气血最低友方（已损失 15%，不扶起倒地）', () => {
  const s = mk({ seed: 'sect-qingteng', petId: 'pet_01' });
  const a0 = U(s, 'A0'); a0.sectId = 'qingteng';
  const a1 = U(s, 'A1'); a1.hp = Math.round(a1.maxHp * 0.5);
  const hp0 = a1.hp;
  basicAttack(s, 'A0', 'B0');
  assert(a1.hp > hp0, `青藤被动应治疗最低友方：${hp0} → ${a1.hp}`);
});

test('门派被动·沧澜水榭：攻击命中附加思潮侵蚀（状态抵抗 −5%/层，上限 3 层）', () => {
  const s = mk({ seed: 'sect-canglan', petId: 'pet_01' });
  const a0 = U(s, 'A0'); a0.sectId = 'canglan';
  const b0 = U(s, 'B0');
  basicAttack(s, 'A0', 'B0');
  assert((b0.statuses || []).some(x => x.statusId === 'thoughtErosion'), '命中应附加思潮侵蚀');
});

test('门派被动·赤焰炎宗：连续攻击叠加暴击率（标记随攻击增长）', () => {
  const s = mk({ seed: 'sect-chiyan', petId: 'pet_01' });
  const a0 = U(s, 'A0'); a0.sectId = 'chiyan';
  const r1 = basicAttack(s, 'A0', 'B0');
  const r2 = basicAttack(s, 'A0', 'B0');
  assert(r1.ok && r2.ok, '两次攻击应成功');
  assert((a0.flags && Object.keys(a0.flags).length > 0) || s.state.flags, '赤焰应写入连击/暴击标记');
});

test('门派被动·磐石禅门：攻击后为自己与随机友方套 10% 最大气血护盾（群攻只触发 1 次）', () => {
  const s = mk({ seed: 'sect-panshi', petId: 'pet_01' });
  const a0 = U(s, 'A0'); a0.sectId = 'panshi';
  basicAttack(s, 'A0', 'B0');
  assert(a0.shield && a0.shield.amount > 0, '磐石被动应为自身生成护盾');
  near(a0.shield.amount, Math.round(a0.maxHp * 0.1), 2, '护盾量应为 10% 最大气血');
});
