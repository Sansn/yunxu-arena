// 00-contracts/ids.js — 规范 ID 与确定性遍历序（全体模块只读）
// 规则：所有规则对象使用 ASCII 规范 ID，中文仅出现在 name/desc 字段。
export const SIDES = Object.freeze(['A', 'B']);
export const UNIT_KINDS = Object.freeze(['HERO', 'PET']);
export const ELEMENTS = Object.freeze(['metal', 'water', 'wood', 'fire', 'earth', 'none']);
export const ELEMENT_CN = Object.freeze({ metal: '金', water: '水', wood: '木', fire: '火', earth: '土', none: '无' });
export const SECT_IDS = Object.freeze(['lingxiao', 'qingteng', 'canglan', 'chiyan', 'panshi']);
export const QUALITIES = Object.freeze(['fan', 'liang', 'zhen', 'ji', 'xian']);
export const EQUIP_SLOTS = Object.freeze(['weapon', 'head', 'robe', 'boots', 'jade', 'bracelet']);
export const REALMS = Object.freeze(['lianqi', 'zhuji', 'jindan', 'yuanying', 'huashen']);
export const UNIT_STATES = Object.freeze(['STANDING', 'DOWNED', 'DEAD', 'SEVERED', 'DORMANT']);
export const RNG_STREAMS = Object.freeze([
  'RNG_INIT', 'RNG_ACTION', 'RNG_CRIT', 'RNG_VARIANCE', 'RNG_STATUS',
  'RNG_ELEMENT', 'RNG_AI', 'RNG_MATCH', 'RNG_LOOT', 'RNG_REFLECT', 'RNG_EFFECT'
]);
export const EVENT_TYPES = Object.freeze([
  'BATTLE_START', 'ROUND_START', 'QUEUE', 'ACTION_START', 'SKILL', 'POTION',
  'DAMAGE', 'HEAL', 'SHIELD', 'STATUS_ADD', 'STATUS_TICK', 'REACTION',
  'RP_GAIN', 'MP_GAIN', 'REFLECT', 'DOWNED', 'DEAD', 'REVIVE', 'SEVERED',
  'DORMANT', 'INTERACT_REQUEST', 'INTERACT_RESOLVE', 'LOG', 'BATTLE_END'
]);

/** 编组序号：每方 0..4 人物，5..9 灵宠；全战场 A0..A9, B0..B9，严格升序即固定遍历序 */
export function unitId(side, groupIndex) {
  return `${side}${groupIndex}`;
}
export function parseUnitId(id) {
  const m = /^([AB])(\d)$/.exec(id);
  if (!m) throw new Error(`非法 unitId: ${id}`);
  return { side: m[1], groupIndex: Number(m[2]) };
}
export function heroSkillId(sectId, idx) {
  return `hero_${sectId}_${String(idx).padStart(2, '0')}`;
}
export function petSkillId(element, idx) {
  return `pet_${element === 'common' ? 'common' : element}_${String(idx).padStart(2, '0')}`;
}
/** 8章唯一定义：相邻单位 = 编组序号 ±1 的存活单位，无存活者不再向外寻找 */
export function adjacentUnitIds(state, targetId) {
  const { side, groupIndex } = parseUnitId(targetId);
  const out = [];
  for (const g of [groupIndex - 1, groupIndex + 1]) {
    if (g < 0 || g > 9) continue;
    const u = state.units.find(x => x.id === unitId(side, g));
    if (u && u.status === 'STANDING') out.push(u.id);
  }
  return out;
}
/** 永远按编组序稳定排序，禁止依赖 Map/Set/对象键序 */
export function stableGroupOrder(units) {
  return [...units].sort((a, b) => (a.side === b.side ? a.groupIndex - b.groupIndex : (a.side === 'A' ? -1 : 1)));
}
