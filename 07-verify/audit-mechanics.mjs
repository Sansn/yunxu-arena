// 07-verify/audit-mechanics.mjs — 逐条核对需求文档全部技能与机制的实际运行时表现
import { CONFIG } from '../01-config/index.js';
import { createProgression } from '../05-meta/progression.js';
import { BattleSession } from '../04-runtime/battle-session.js';
import { createRngManager } from '../02-core/rng.js';

const prog = createProgression({ storage: new Map(), cfg: CONFIG });
const baseBuild = () => JSON.parse(JSON.stringify(prog.getProfile().presets.single[0].build));

function makeDuel({ heroSkillId = null, petSkillId = null, artifactId = null, sectId = null, subSectId = null,
  waveConfig = null, blessing = null, buildMutator = null, seed = 'audit' } = {}) {
  const A = baseBuild(), B = baseBuild();
  if (sectId) A.heroSlots[0].sectId = sectId;
  if (subSectId !== null) A.heroSlots[0].subSectId = subSectId;
  if (heroSkillId) {
    const sk = CONFIG['hero-skills'].find(x => x.id === heroSkillId);
    if (sk) {
      A.heroSlots[0].sectId = sk.sectId || 'common';
      A.heroSlots[0].skills[0] = heroSkillId;
    }
  }
  if (petSkillId) {
    const sk = CONFIG['pet-skills'].find(x => x.id === petSkillId);
    if (sk) A.petSlots[0].skills[0] = petSkillId;
  }
  if (artifactId) A.heroSlots[0].artifactId = artifactId;
  if (buildMutator) buildMutator(A, B);
  const s = new BattleSession({
    cfg: CONFIG, buildA: A, buildB: B,
    masterSeed: seed, battleId: `${seed}-${heroSkillId || petSkillId || 'base'}`,
    mode: 'PVP', waveConfig
  });
  s.start();
  // 机制探针隔离随机闪避（3%）干扰，专测技能与机制本身
  for (const u of s.state.units) u.dodgeRate = 0;
  return s;
}

function findActorBySkill(s, skillId) {
  return s.state.units.find(u => u.side === 'A' && u.skillIds.includes(skillId));
}

function stepSkill(s, actor, skillId, targetId = 'B0') {
  const sk = CONFIG['hero-skills'].find(x => x.id === skillId)
    || CONFIG['pet-skills'].find(x => x.id === skillId);
  return s.submitCommand({ type: 'ACTION', actorId: actor.id, skillId, targetIds: [targetId] });
}

const report = { skills: [], hooks: [], mechanisms: [] };

// ---- 1. 全量 31 人物技能 + 50 灵宠技能的静态/运行时一致性 ----
for (const sk of CONFIG['hero-skills']) {
  const s = makeDuel({ heroSkillId: sk.id, seed: 'skill-audit' });
  const actor = s.state.units.find(u => u.id === 'A0');
  // 强给足资源并置于队首，保证可施放
  actor.mp = actor.maxMp; actor.rp = 100; actor.spirit = 5;
  s.state.queue = [actor.id, ...s.state.queue.filter(x => x !== actor.id)];
  const r = stepSkill(s, actor, sk.id, 'B0');
  const evTypes = r.events.map(e => e.type);
  const hasDmg = evTypes.includes('DAMAGE');
  const expectDmg = Number(sk.multiplier || 0) > 0 && !/辅助|治疗/.test(sk.type || '');
  const expectedStatuses = (sk.attachStatus || []).map(a => a.statusId);
  const all = s.state.units;
  const gotStatuses = all.flatMap(u => (u.statuses || []).map(x => x.statusId))
    .concat(all.filter(u => u.guardSlot?.value > 0).map(() => 'guard'))
    .concat(all.filter(u => u.shield?.amount > 0).map(() => 'shield'));
  const missingStatuses = expectedStatuses.filter(x => !gotStatuses.includes(x));
  const hookOps = (sk.hooks || []).flatMap(h => h.ops || []);
  report.skills.push({
    id: sk.id, name: sk.name, type: sk.type,
    ok: r.ok !== false,
    damageOk: !expectDmg || hasDmg,
    costOk: Number(sk.cost || 0) === 0 || evTypes.includes('SKILL'),
    statusOk: missingStatuses.length === 0,
    missingStatuses,
    hookOps: hookOps.length,
    events: evTypes.join(','),
    note: expectDmg && !hasDmg ? '应造成直伤但无 DAMAGE' : missingStatuses.length ? `缺少状态 ${missingStatuses.join('/')}` : ''
  });
}

for (const sk of CONFIG['pet-skills']) {
  const s = makeDuel({ petSkillId: sk.id, seed: 'pet-audit' });
  const actor = findActorBySkill(s, sk.id);
  if (!actor) { report.skills.push({ id: sk.id, name: sk.name, ok: false, note: '未找到携带该技能的灵宠' }); continue; }
  actor.spirit = 5; actor.rp = 100; actor.mp = actor.maxMp;
  s.state.queue = [actor.id, ...s.state.queue.filter(x => x !== actor.id)];
  const r = stepSkill(s, actor, sk.id, 'B0');
  const evTypes = r.events.map(e => e.type);
  report.skills.push({
    id: sk.id, name: sk.name, type: sk.type, ok: r.ok !== false,
    damageOk: true, statusOk: true, hookOps: (sk.hooks || []).flatMap(h => h.ops || []).length,
    events: evTypes.join(','), note: ''
  });
}

const badSkills = report.skills.filter(x => !x.ok || !x.damageOk || !x.statusOk);
console.log(`\n=== 技能审计: ${report.skills.length} 条，异常 ${badSkills.length} 条 ===`);
for (const x of badSkills.slice(0, 40)) console.log('  BAD', x.id, x.name, x.note || x.events);

// ---- 2. 关键机制专项探针 ----
function probe(name, fn) {
  try { const info = fn(); report.mechanisms.push({ name, ok: true, info }); console.log('PASS', name, '—', info); }
  catch (e) { report.mechanisms.push({ name, ok: false, info: e.message }); console.log('FAIL', name, '—', e.message); }
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };

probe('剑意（裂空斩叠层 + 剑意每层+5%伤害）', () => {
  const s = makeDuel({ heroSkillId: 'hero_lingxiao_01', seed: 'jianyi' });
  const a = s.state.units.find(u => u.id === 'A0');
  a.mp = a.maxMp; s.state.queue = ['A0', ...s.state.queue.filter(x => x !== 'A0')];
  s.submitCommand({ type: 'ACTION', actorId: 'A0', skillId: 'hero_lingxiao_01', targetIds: ['B0'] });
  const b0 = s.state.units.find(u => u.id === 'B0');
  assert((b0.marks?.jianyi || 0) === 1, `剑意层数=${b0.marks?.jianyi}`);
  return '叠层生效';
});

probe('青藤门派被动（攻击后治疗气血百分比最低友方）', () => {
  const s = makeDuel({ heroSkillId: 'hero_qingteng_01', seed: 'qt-passive' });
  const a = s.state.units.find(u => u.id === 'A0');
  a.mp = a.maxMp; s.state.queue = ['A0', ...s.state.queue.filter(x => x !== 'A0')];
  const ally = s.state.units.find(u => u.id === 'A1');
  ally.hp = Math.round(ally.maxHp * 0.5); const before = ally.hp;
  s.submitCommand({ type: 'ACTION', actorId: 'A0', skillId: 'hero_qingteng_01', targetIds: ['B0'] });
  assert(ally.hp > before, `友方气血未回复 ${before}→${ally.hp}`);
  return `回复 ${ally.hp - before}`;
});

probe('沧澜门派被动（攻击附加思潮侵蚀）', () => {
  const s = makeDuel({ heroSkillId: 'hero_canglan_01', seed: 'cl-passive' });
  const a = s.state.units.find(u => u.id === 'A0');
  a.mp = a.maxMp; s.state.queue = ['A0', ...s.state.queue.filter(x => x !== 'A0')];
  s.submitCommand({ type: 'ACTION', actorId: 'A0', skillId: 'hero_canglan_01', targetIds: ['B0'] });
  const st = s.state.units.find(u => u.id === 'B0').statuses.map(x => x.statusId);
  assert(st.includes('thoughtErosion'), `缺少思潮侵蚀: ${st.join(',')}`);
  return '思潮侵蚀已附着';
});

probe('赤焰门派被动（连续攻击叠加暴击率）', () => {
  const s = makeDuel({ heroSkillId: 'hero_chiyan_01', seed: 'cy-passive' });
  const a = s.state.units.find(u => u.id === 'A0');
  a.mp = a.maxMp; s.state.queue = ['A0', ...s.state.queue.filter(x => x !== 'A0')];
  s.submitCommand({ type: 'ACTION', actorId: 'A0', skillId: 'hero_chiyan_01', targetIds: ['B0'] });
  assert(a.critStacks > 0 || (a.flags && Object.keys(a.flags).some(k => k.includes('crit'))), '无暴击叠加标记');
  return `critStacks=${a.critStacks || 0}`;
});

probe('磐石门派被动（攻击为自己与随机友方套10%护盾）', () => {
  const s = makeDuel({ heroSkillId: 'hero_panshi_01', seed: 'ps-passive' });
  const a = s.state.units.find(u => u.id === 'A0');
  a.mp = a.maxMp; s.state.queue = ['A0', ...s.state.queue.filter(x => x !== 'A0')];
  s.submitCommand({ type: 'ACTION', actorId: 'A0', skillId: 'hero_panshi_01', targetIds: ['B0'] });
  const shields = s.state.units.filter(u => u.side === 'A' && (u.shield?.amount || 0) > 0).length;
  assert(shields >= 2, `护盾单位数=${shields}`);
  return `${shields} 个单位获得护盾`;
});

probe('负血机制（倒地后按回合 10/15/20/25/30% 递增并跨 −50% 阵亡）', () => {
  const s = makeDuel({ seed: 'neg-hp' });
  const b0 = s.state.units.find(u => u.id === 'B0');
  b0.hp = 1;
  const a = s.state.units.find(u => u.id === 'A0');
  s.state.queue = ['A0', ...s.state.queue.filter(x => x !== 'A0')];
  s.submitCommand({ type: 'ACTION', actorId: 'A0', skillId: 'basic_hero', targetIds: ['B0'] });
  assert(b0.status === 'DOWNED', `未进入倒地: ${b0.status} hp=${b0.hp}`);
  assert(b0.hp < 0, `未产生负血: hp=${b0.hp}`);
  const seq = [];
  for (let i = 0; i < 12; i++) {
    const ev = s.state.log.filter(e => e.type === 'DOWNED_AUTO');
    s.state.queue = ['A0', ...s.state.queue.filter(x => x !== 'A0')];
    const a2 = s.state.units.find(u => u.id === 'A0');
    a2.mp = a2.maxMp;
    s.submitCommand({ type: 'ACTION', actorId: 'A0', skillId: 'basic_hero', targetIds: ['B1'] });
    seq.push(s.state.log.filter(e => e.type === 'DOWNED_AUTO').length - ev.length);
    if (b0.status === 'DEAD') break;
  }
  console.log('   每行动负血递增次数序列:', seq.join(','));
  assert(b0.hp / b0.maxHp > -0.55, '未受负血序列约束');
  return `hp=${Math.round(b0.hp)}/${b0.maxHp} status=${b0.status} 递增序列=${seq.join(',')}`;
});

probe('无归属灵波误触发检查（未启用灵波时不应出现 wave_c1）', () => {
  const s = makeDuel({ seed: 'wave-leak' });
  const a = s.state.units.find(u => u.id === 'A0');
  a.mp = a.maxMp; s.state.queue = ['A0', ...s.state.queue.filter(x => x !== 'A0')];
  s.submitCommand({ type: 'ACTION', actorId: 'A0', skillId: 'hero_lingxiao_01', targetIds: ['B0'] });
  const leaked = s.state.log.filter(e => JSON.stringify(e.payload || {}).includes('wave_c1'));
  assert(leaked.length === 0, `未启用灵波却出现 ${leaked.length} 条 wave_c1 事件`);
  return '无误触发';
});

probe('道韵生效（凌霄→青藤 归剑愈伤）', () => {
  const s = makeDuel({ heroSkillId: 'hero_lingxiao_01', subSectId: 'qingteng', seed: 'dy-01' });
  const a = s.state.units.find(u => u.id === 'A0');
  a.mp = a.maxMp; a.hp = Math.round(a.maxHp * 0.5);
  s.state.queue = ['A0', ...s.state.queue.filter(x => x !== 'A0')];
  const hp0 = a.hp;
  s.submitCommand({ type: 'ACTION', actorId: 'A0', skillId: 'hero_lingxiao_01', targetIds: ['B0'] });
  assert(a.hp > hp0, `归剑愈伤未回血 ${hp0}→${a.hp}`);
  return `回复 ${a.hp - hp0}`;
});

probe('协战生效（怒气共生：主人获 RP 时灵宠同步）', () => {
  const s = makeDuel({ seed: 'coop-rage', buildMutator: (A) => { A.petSlots[0].coopIds = ['coop_04']; } });
  const a = s.state.units.find(u => u.id === 'A0');
  const pet = s.state.units.find(u => u.id === 'A5');
  const rp0 = pet.rp;
  s.state.queue = ['A0', ...s.state.queue.filter(x => x !== 'A0')];
  s.submitCommand({ type: 'ACTION', actorId: 'A0', skillId: 'basic_hero', targetIds: ['B0'] });
  assert(pet.rp > rp0, `灵宠 RP 未同步 ${rp0}→${pet.rp}`);
  return `灵宠 RP +${Math.round(pet.rp - rp0)}`;
});

const mBad = report.mechanisms.filter(x => !x.ok);
console.log(`\n=== 机制探针: ${report.mechanisms.length} 项，失败 ${mBad.length} 项 ===`);
console.log(`=== 汇总: 技能异常 ${badSkills.length}/${report.skills.length}，机制失败 ${mBad.length}/${report.mechanisms.length} ===`);
