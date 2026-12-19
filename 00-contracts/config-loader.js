// 00-contracts/config-loader.js — 配置加载与引用完整性校验（纯函数，双端共用）
export const CONFIG_FILES = Object.freeze([
  'constants.json', 'attributes.json', 'sects.json', 'daoyun.json',
  'hero-skills.json', 'pets.json', 'pet-skills.json', 'bonds.json',
  'cooperations.json', 'equipment.json', 'sets.json', 'artifacts.json',
  'potions.json', 'statuses.json', 'elements.json', 'reactions.json',
  'waves.json', 'blessings.json', 'events.json', 'economy.json',
  'matchmaking.json', 'pacing.json'
]);

/**
 * 校验规范化配置对象。cfg 为「文件名(去 .json) -> 解析后的 JSON」字典。
 * 返回 { ok, errors[], refs }；任何错误都会让构建与测试门禁失败。
 */
export function validateConfig(cfg) {
  const errors = [];
  const missing = CONFIG_FILES.filter(f => !cfg[f.replace(/\.json$/, '')]);
  if (missing.length) errors.push(`缺少配置文件: ${missing.join(', ')}`);
  const get = k => cfg[k] || [];
  const listOf = k => Array.isArray(get(k)) ? get(k) : (get(k)?.items || []);

  const ids = new Map();
  const addId = (ns, id, where) => {
    if (!id) { errors.push(`${where} 缺少规范 id`); return; }
    const key = `${ns}:${id}`;
    if (ids.has(key)) errors.push(`重复规范 ID ${key}（${ids.get(key)} 与 ${where}）`);
    ids.set(key, where);
  };

  const statuses = listOf('statuses');
  const heroSkills = listOf('hero-skills');
  const petSkills = listOf('pet-skills');
  const sects = listOf('sects');
  const daoyun = listOf('daoyun');
  const pets = listOf('pets');
  const bonds = listOf('bonds');
  const coops = listOf('cooperations');
  const sets = listOf('sets');
  const artifacts = listOf('artifacts');
  const potions = listOf('potions');
  const reactions = listOf('reactions');

  if (statuses.length !== 14) errors.push(`状态数应为 14，实际 ${statuses.length}`);
  if (heroSkills.length !== 31) errors.push(`人物技能数应为 31，实际 ${heroSkills.length}`);
  if (petSkills.length !== 50) errors.push(`灵宠技能数应为 50，实际 ${petSkills.length}`);
  if (daoyun.length !== 20) errors.push(`道韵组合数应为 20，实际 ${daoyun.length}`);
  if (pets.length !== 9) errors.push(`灵宠品种数应为 9，实际 ${pets.length}`);
  if (sets.length !== 11) errors.push(`套装数应为 11（通用4+秘境7），实际 ${sets.length}`);
  if (artifacts.length !== 6) errors.push(`法宝数应为 6，实际 ${artifacts.length}`);

  for (const s of statuses) addId('status', s.id, 'statuses');
  for (const s of heroSkills) addId('skill', s.id, 'hero-skills');
  for (const s of petSkills) addId('skill', s.id, 'pet-skills');
  for (const s of sects) addId('sect', s.id, 'sects');
  for (const s of daoyun) addId('daoyun', s.id, 'daoyun');
  for (const s of pets) addId('pet', s.id, 'pets');
  for (const s of bonds) addId('bond', s.id, 'bonds');
  for (const s of coops) addId('coop', s.id, 'cooperations');
  for (const s of sets) addId('set', s.id, 'sets');
  for (const s of artifacts) addId('artifact', s.id, 'artifacts');
  for (const s of potions) addId('potion', s.id, 'potions');
  for (const s of reactions) addId('reaction', s.id, 'reactions');

  // 引用完整性：所有 Hook 条目中的 statusId / skillId 必须存在
  const checkHooks = (owner, hooks) => {
    for (const h of hooks || []) {
      for (const op of h.ops || []) {
        if (op.statusId && !ids.has(`status:${op.statusId}`)) errors.push(`${owner} 引用未知状态 ${op.statusId}`);
        if (op.skillId && !ids.has(`skill:${op.skillId}`)) errors.push(`${owner} 引用未知技能 ${op.skillId}`);
      }
    }
  };
  for (const arr of [heroSkills, petSkills, daoyun, bonds, coops, sets, artifacts, reactions, listOf('waves'), listOf('blessings')]) {
    for (const item of arr) checkHooks(item.id || item.name || '未知来源', item.hooks);
  }

  // 7.1 非 Boss 单位禁止填 bossCoef
  const bossRules = get('pacing')?.bossRules || [];
  for (const r of bossRules) {
    if (!r.isBoss && r.bossCoef != null) errors.push(`非 Boss 单位 ${r.id || r.name} 不得配置 bossCoef`);
  }
  return { ok: errors.length === 0, errors, ids: [...ids.keys()] };
}

export function freezeConfig(cfg) {
  const deep = v => {
    if (v && typeof v === 'object' && !Object.isFrozen(v)) {
      for (const k of Object.keys(v)) v[k] = deep(v[k]);
      Object.freeze(v);
    }
    return v;
  };
  return deep(cfg);
}
