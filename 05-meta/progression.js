// M22 05-meta/progression.js — 配队预设、存档迁移与养成经济
// 唯一权威：docs/00-需求原文.md 2.1 / 3.4 / 3.5 / 6.1 / 6.2 / 6.3 / 7.1 / 7.5；
//           00-contracts/{ids.js,types.js,runtime-api.md,precedence.md}；
//           01-config/{economy.json,equipment.json,sets.json,potions.json}；02-core/derive.js（validateBuild）。
// 铁律：纯 ESM；只写本所有权路径；禁用宿主随机与系统时钟及 IO；随机走传入 rng，时间由调用方传入或 storage 记录。

import { PROTO_VERSION } from '../00-contracts/types.js';
import { validateBuild } from '../02-core/derive.js';

// 结构性常量（2.1／3.3／3.4：预设槽与技能携带数，非玩法可调数值；价格与数值一律取自 cfg）
const PRESET_SLOT_COUNT = 5;
const HERO_SKILL_CARRY = 4;
const PET_SKILL_CARRY = 5;
const STORAGE_KEY = 'yunxu-arena:progression';
const LEDGER_LIMIT = 200;
const POINT_KEYS = Object.freeze(['li', 'ling', 'ti', 'min', 'nai']);
const CN_TO_POINT_KEY = Object.freeze({ 力: 'li', 灵: 'ling', 体: 'ti', 敏: 'min', 耐: 'nai' });
const DEFAULT_HERO_LINEUP = Object.freeze([
  { name: '云小霄', sectId: 'lingxiao', petId: 'pet_01' },
  { name: '叶灵儿', sectId: 'qingteng', petId: 'pet_02' },
  { name: '沈听潮', sectId: 'canglan', petId: 'pet_03' },
  { name: '炎小炽', sectId: 'chiyan', petId: 'pet_04' },
  { name: '石小坚', sectId: 'panshi', petId: 'pet_05' }
]);

// ---------- 纯辅助 ----------
const clone = v => JSON.parse(JSON.stringify(v));
const isObj = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const num = (v, fallback = 0) => { const n = Number(v); return Number.isFinite(n) ? n : fallback; };
const asArray = v => Array.isArray(v) ? v : [];
const roundN = (v, p = 2) => { const f = 10 ** p; return Math.round(num(v) * f) / f; };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function cfgOf(cfg) {
  const root = isObj(cfg) ? (isObj(cfg.CONFIG) ? cfg.CONFIG : (isObj(cfg.cfg) ? cfg.cfg : cfg)) : {};
  return {
    root,
    economy: root.economy || {},
    equipment: root.equipment || {},
    attributes: root.attributes || {},
    constants: root.constants || {},
    matchmaking: root.matchmaking || {}
  };
}

/** localStorage 缺省使用内存 Map，保证 Node 可测 */
function makeStorage(storage) {
  if (storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function') {
    return {
      get: k => storage.getItem(k),
      set: (k, v) => storage.setItem(k, v)
    };
  }
  if (storage instanceof Map || (storage && typeof storage.get === 'function' && typeof storage.set === 'function')) {
    return {
      get: k => { const v = storage.get(k); return v == null ? null : String(v); },
      set: (k, v) => storage.set(k, String(v))
    };
  }
  if (isObj(storage)) {
    return { get: k => storage[k] == null ? null : String(storage[k]), set: (k, v) => { storage[k] = String(v); } };
  }
  const mem = new Map();
  return { get: k => mem.has(k) ? mem.get(k) : null, set: (k, v) => mem.set(k, String(v)) };
}

function rankOrderOf(C) {
  const fromMatch = asArray(C.matchmaking?.pvpQueue?.rankOrder);
  const fromEconomy = Object.keys(C.economy?.arenaPoints?.formula?.rankCoefficients || {});
  return fromMatch.length ? fromMatch : fromEconomy;
}

function qualityRowsOf(C) {
  const names = asArray(C.economy?.reputationPrices?.qualityUnlock);
  if (names.length) return names.map(r => ({
    quality: r.quality, name: r.name || r.quality, price: num(r.price, 0),
    qualityCoef: num(r.qualityCoef, 1), affixCount: num(r.affixCount, 0), effectText: r.effectText
  }));
  return asArray(C.equipment?.qualities).map(q => ({
    quality: q.quality, name: q.name || q.quality, price: num(q.unlockReputation, 0),
    qualityCoef: num(q.mainCoef, 1), affixCount: num(q.affixCount, 0), effectText: q.desc
  }));
}

function qualityCoefOf(C, quality) {
  const coeffs = C.economy?.reputationPrices?.qualityCoefficients || {};
  const row = asArray(C.equipment?.qualities).find(q => q.quality === quality || q.name === quality);
  const byName = qualityRowsOf(C).find(r => r.quality === quality || r.name === quality);
  if (row && Number.isFinite(Number(coeffs[row.name]))) return Number(coeffs[row.name]);
  return num(row?.mainCoef, num(byName?.qualityCoef, 1));
}

function currencyMeta(C, kind) {
  const k = String(kind || '');
  if (k === 'reputation' || k === '声望') return { field: 'reputation', name: C.economy?.reputation?.currency || '声望', unit: '' };
  if (k === 'arenaPoints' || k === 'arena' || k === '竞技点' || k === '竞技点数') {
    return { field: 'arenaPoints', name: C.economy?.arenaPoints?.currency || '竞技点', unit: '' };
  }
  if (k === 'rankPoints' || k === '段位胜点' || k === '胜点') {
    return { field: 'rankPoints', name: C.economy?.arenaPoints?.rankPoints?.name || '段位胜点', unit: '' };
  }
  return null;
}

function zeroPoints() { return { li: 0, ling: 0, ti: 0, min: 0, nai: 0 }; }

function pointsFromAllocation(allocation) {
  const out = zeroPoints();
  for (const [cn, val] of Object.entries(allocation || {})) {
    const key = CN_TO_POINT_KEY[cn] || cn;
    if (POINT_KEYS.includes(key)) out[key] = num(val, 0);
  }
  return out;
}

function pointsFromRecommended(rec) {
  if (!rec) return zeroPoints();
  if (rec.allocation) return pointsFromAllocation(rec.allocation);
  const order = asArray(CN_TO_POINT_KEY ? ['力', '灵', '体', '敏', '耐'] : []);
  const vec = asArray(rec.vector);
  const out = zeroPoints();
  vec.forEach((v, i) => { const key = CN_TO_POINT_KEY[order[i]]; if (key) out[key] = num(v, 0); });
  return out;
}

function slotCountOf(C) {
  return Math.max(1, Math.floor(num(C.economy?.presets?.slotCount, PRESET_SLOT_COUNT)));
}

function modeName(mode) { return mode === 'pvp' ? 'PVP' : '单人'; }
function buildValidateSource(mode) { return mode === 'pvp' ? 'PVP' : 'SINGLE'; }

function defaultSlotName(mode, index) {
  return `${modeName(mode)}预设 ${index + 1}`;
}

function parseSlot(slot, defaultMode = 'single', count = PRESET_SLOT_COUNT) {
  let mode = defaultMode;
  let raw = slot;
  if (isObj(slot)) {
    mode = slot.mode || defaultMode;
    raw = slot.index ?? slot.slot ?? slot.slotNo;
  } else if (typeof slot === 'string') {
    const m = /^(single|solo|pvp|单人)\s*[:#\-]?\s*(\d+)$/i.exec(slot.trim());
    if (m) {
      mode = /^pvp$/i.test(m[1]) ? 'pvp' : 'single';
      raw = Number(m[2]);
    } else if (/^\d+$/.test(slot.trim())) {
      raw = Number(slot.trim());
    } else {
      return null;
    }
  }
  mode = /^pvp$/i.test(String(mode)) || mode === 'PVP' ? 'pvp' : 'single';
  if (!Number.isInteger(raw) || raw < 0 || raw > count) return null;
  // 预设槽按 1..N 编号；兼容 0 表示首槽
  const index = raw === 0 ? 0 : raw - 1;
  if (index < 0 || index >= count) return null;
  return { mode, index, slotNo: index + 1, name: defaultSlotName(mode, index) };
}

/** 2.1 默认初始队伍（5 人物 + 5 灵宠，凡品，推荐加点，4 药瓶） */
function makeDefaultBuild(C, mode = 'single') {
  const heroSkills = asArray(C.root['hero-skills']);
  const petSkills = asArray(C.root['pet-skills']);
  const pets = asArray(C.root.pets);
  const sects = asArray(C.root.sects);
  const artifacts = asArray(C.root.artifacts);
  const potions = asArray(C.root.potions);
  const slotDefs = asArray(C.equipment?.slots);
  const fanDef = asArray(C.equipment?.qualities).find(q => num(q.unlockReputation, 0) === 0) || asArray(C.equipment?.qualities)[0];
  const qCoef = num(fanDef?.mainCoef, 1);
  const qKey = fanDef?.quality || 'fan';

  const equipment = {};
  for (const sd of slotDefs) {
    equipment[sd.slot] = {
      slot: sd.slot,
      quality: qKey,
      mainStat: sd.mainStat ?? null,
      mainValue: Math.max(1, Math.round(num(sd.mainStatBase, 0) * qCoef)),
      affixes: []
    };
  }

  const recommendedHeroes = asArray(C.attributes?.recommendedPoints?.heroes);
  const heroSlots = DEFAULT_HERO_LINEUP.map((spec, i) => {
    const rec = recommendedHeroes.find(r => r.sectId === spec.sectId);
    const sectSkills = heroSkills.filter(s => s.sectId === spec.sectId).map(s => s.id);
    return {
      name: spec.name,
      sectId: spec.sectId,
      subSectId: null,
      realm: asArray(C.attributes?.realms)[0]?.key || 'lianqi',
      points: rec ? pointsFromRecommended(rec) : zeroPoints(),
      skills: sectSkills.slice(0, Math.max(0, Math.floor(num(C.root.catalog?.heroSkillCarry, HERO_SKILL_CARRY)))),
      equipment: clone(equipment),
      artifactId: artifacts.length ? artifacts[0].id : null
    };
  });

  const petCarry = num(pets[0]?.carrySkillCount, PET_SKILL_CARRY);
  const petRecommended = asArray(C.attributes?.recommendedPoints?.pets);
  const petExtra = C.attributes?.recommendedPoints?.petExtra || {};
  const petSlots = DEFAULT_HERO_LINEUP.map(spec => {
    const pet = pets.find(p => p.id === spec.petId) || pets[0] || {};
    const pool = petSkills.filter(s => s.sectOrElement === pet.element || s.sectOrElement === 'common');
    const basics = pool.filter(s => s.type === '普攻').map(s => s.id);
    const actives = pool.filter(s => s.type !== '普攻' && !s.isPassive).map(s => s.id);
    const skills = [...new Set([...basics, ...actives, ...petSkills.map(s => s.id)])].slice(0, petCarry);
    let rec;
    if (pet.id === 'pet_05' && petExtra.vector) rec = petExtra;
    else if (pet.recommendedPoints) {
      const rp = pet.recommendedPoints;
      rec = { allocation: { 力: rp.str, 灵: rp.int, 体: rp.con, 敏: rp.agi, 耐: rp.end } };
    } else {
      const role = /攻击|爆发|输出/.test(pet.role || '') ? 'attack' : (/守护|坦克|嘲讽/.test(pet.role || '') ? 'guard' : 'support');
      rec = petRecommended.find(p => p.key === role);
    }
    return {
      name: pet.name || spec.petId,
      petId: pet.id || spec.petId,
      level: 1,
      points: pointsFromRecommended(rec),
      skills,
      bondId: null,
      coopId: null
    };
  });

  const potionIds = potions.flatMap(p => Array(Math.max(0, Math.floor(num(p.count, num(p.limits?.perTeam, 0))))).fill(p.id));
  return {
    name: defaultSlotName(mode, 0),
    presetId: `${mode}-1`,
    source: mode === 'pvp' ? 'SERVER_TEMPLATE' : 'LOCAL',
    localSave: mode !== 'pvp',
    heroSlots,
    petSlots,
    potions: potionIds
  };
}

function makePresetList(C, mode) {
  const count = slotCountOf(C);
  const list = [];
  for (let i = 0; i < count; i += 1) {
    const name = defaultSlotName(mode, i);
    const build = makeDefaultBuild(C, mode);
    build.name = name;
    build.presetId = `${mode}-${i + 1}`;
    list.push({ name, build });
  }
  return list;
}

function makeDefaultProfile(C) {
  const qr = qualityRowsOf(C);
  const ranks = rankOrderOf(C);
  return {
    protoVersion: PROTO_VERSION,
    reputation: 0,
    arenaPoints: 0,
    rankPoints: 0,
    rank: ranks[0] || '修士',
    qualityUnlocks: qr.length ? [qr[0].quality] : ['fan'],
    petLevels: {},
    resetCounts: { hero: 0, pet: 0 },
    tickets: {
      count: num(C.economy?.arenaPoints?.shop?.challengeTicket?.weeklyLimit, PRESET_SLOT_COUNT),
      weekKey: null
    },
    shopPurchases: { seasonKey: 'default-season', counts: {} },
    presets: { single: makePresetList(C, 'single'), pvp: makePresetList(C, 'pvp') },
    activePreset: { single: 0, pvp: 0, mode: 'single' },
    lastBattle: null,
    ledger: []
  };
}

/** 规范化存档：补齐 5 预设槽、货币与统计字段，不静默丢弃任何已存构筑 */
function normalizeProfile(raw, C) {
  const base = makeDefaultProfile(C);
  if (!isObj(raw)) return base;
  const count = slotCountOf(C);
  const out = {
    ...base,
    protoVersion: PROTO_VERSION,
    reputation: num(raw.reputation ?? raw.声望, 0),
    arenaPoints: num(raw.arenaPoints ?? raw.arenaPointsTotal ?? raw.竞技点, 0),
    rankPoints: num(raw.rankPoints ?? raw.段位胜点, 0),
    rank: asArray(rankOrderOf(C)).includes(raw.rank) ? raw.rank : (raw.段位 && rankOrderOf(C).includes(raw.段位) ? raw.段位 : base.rank),
    qualityUnlocks: [...new Set([base.qualityUnlocks[0], ...asArray(raw.qualityUnlocks).map(q => {
      const hit = qualityRowsOf(C).find(r => r.quality === q || r.name === q);
      return hit ? hit.quality : null;
    }).filter(Boolean)])],
    petLevels: isObj(raw.petLevels) ? clone(raw.petLevels) : {},
    resetCounts: { hero: num(raw.resetCounts?.hero, 0), pet: num(raw.resetCounts?.pet, 0) },
    tickets: {
      count: num(raw.tickets?.count ?? raw.challengeTickets, num(C.economy?.arenaPoints?.shop?.challengeTicket?.weeklyLimit, PRESET_SLOT_COUNT)),
      weekKey: typeof raw.tickets?.weekKey === 'string' ? raw.tickets.weekKey : (typeof raw.ticketWeek === 'string' ? raw.ticketWeek : null)
    },
    shopPurchases: isObj(raw.shopPurchases) ? {
      seasonKey: String(raw.shopPurchases.seasonKey || 'default-season'),
      counts: isObj(raw.shopPurchases.counts) ? clone(raw.shopPurchases.counts) : {}
    } : base.shopPurchases,
    activePreset: {
      single: clamp(Math.floor(num(raw.activePreset?.single ?? raw.activeSingle, 0)), 0, count - 1),
      pvp: clamp(Math.floor(num(raw.activePreset?.pvp ?? raw.activePvp, 0)), 0, count - 1),
      mode: ['single', 'pvp'].includes(raw.activePreset?.mode) ? raw.activePreset.mode : 'single'
    },
    lastBattle: isObj(raw.lastBattle) ? clone(raw.lastBattle) : null,
    ledger: asArray(raw.ledger).slice(-LEDGER_LIMIT).map(e => isObj(e) ? clone(e) : null).filter(Boolean)
  };
  const rawPresets = isObj(raw.presets) ? raw.presets : {};
  for (const mode of ['single', 'pvp']) {
    const candidates = Array.isArray(rawPresets[mode]) ? rawPresets[mode]
      : (mode === 'single' ? asArray(raw.presets) : []);
    for (let i = 0; i < count; i += 1) {
      const entry = candidates[i];
      if (isObj(entry) && isObj(entry.build)) {
        out.presets[mode][i] = {
          name: String(entry.name || entry.build.name || defaultSlotName(mode, i)),
          build: clone(entry.build)
        };
      }
    }
  }
  return out;
}

/** ISO 周键：仅由调用方传入的 weekKey / now（ISO 文本或毫秒戳）计算，不读取系统时钟 */
function weekKeyOf(input) {
  if (input == null) return null;
  if (typeof input === 'string' && /^\d{4}-W\d{2}$/.test(input.trim())) return input.trim();
  let d = null;
  if (typeof input === 'number' && Number.isFinite(input)) d = new Date(input);
  else if (typeof input === 'string') d = new Date(input);
  else if (input instanceof Date) d = input;
  if (!d || Number.isNaN(d.getTime())) return null;
  const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((date - yearStart) / 86400000) + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** 从传入 rng 提取 [0,1) 确定性随机数（兼容 createRngManager / xoshiro / 函数） */
function makeRandom(rng) {
  if (!rng || (typeof rng.stream !== 'function' && typeof rng.roll !== 'function'
    && typeof rng.nextUnit !== 'function' && typeof rng !== 'function')) {
    throw new Error('reforgePreview: 必须传入确定性 rng');
  }
  function unitRand(stream = 'RNG_LOOT') {
    if (typeof rng.stream === 'function') {
      const s = rng.stream(stream);
      if (s && typeof s.nextUnit === 'function') return s.nextUnit();
    }
    if (typeof rng.roll === 'function') {
      const r = rng.roll(stream, 1, { phase: 'reforge' });
      return typeof r === 'number' ? r : num(r?.roll, 0);
    }
    if (typeof rng.nextUnit === 'function') return rng.nextUnit();
    return Number(rng());
  }
  return unitRand;
}

export function createProgression({ storage, cfg } = {}) {
  const C = cfgOf(cfg);
  const store = makeStorage(storage);
  const slotCount = slotCountOf(C);
  const ranks = rankOrderOf(C);
  const qualityRows = qualityRowsOf(C);
  const ticketCfg = C.economy?.arenaPoints?.shop?.challengeTicket || {};

  function persist() {
    store.set(STORAGE_KEY, JSON.stringify(profile));
  }

  function load() {
    try {
      const text = store.get(STORAGE_KEY);
      if (!text) return makeDefaultProfile(C);
      const parsed = JSON.parse(text);
      if (!isObj(parsed)) return makeDefaultProfile(C);
      if (parsed.protoVersion && String(parsed.protoVersion).split('.')[0] !== String(PROTO_VERSION).split('.')[0]) {
        return makeDefaultProfile(C);
      }
      return normalizeProfile(parsed, C);
    } catch {
      return makeDefaultProfile(C);
    }
  }

  let profile = load();
  if (!store.get(STORAGE_KEY)) persist();

  function pushLedger(entry) {
    profile.ledger.push(entry);
    if (profile.ledger.length > LEDGER_LIMIT) profile.ledger.splice(0, profile.ledger.length - LEDGER_LIMIT);
  }

  function refreshWeek(input) {
    const key = weekKeyOf(input);
    if (key && profile.tickets.weekKey !== key) {
      profile.tickets.weekKey = key;
      profile.tickets.count = num(ticketCfg.weeklyLimit, 0);
      pushLedger({
        kind: 'tickets', delta: profile.tickets.count, balance: profile.tickets.count,
        reason: `每周刷新（${key}）`,
        desc: `每周刷新：秘境挑战券恢复至 ${profile.tickets.count} 张（每周上限 ${ticketCfg.weeklyLimit} 张）`
      });
      persist();
    }
    return key || profile.tickets.weekKey;
  }

  function validationReputation() {
    const unlockedPrices = profile.qualityUnlocks.map(q => num(qualityRows.find(r => r.quality === q)?.price, 0));
    return Math.max(profile.reputation, 0, ...unlockedPrices);
  }

  function validateCandidate(build, mode) {
    return validateBuild({ ...clone(build), reputation: validationReputation() }, buildValidateSource(mode), C.root);
  }

  function getProfile() {
    return clone(profile);
  }

  function savePreset(slot, build) {
    const spec = parseSlot(slot, 'single', slotCount);
    if (!spec) return { ok: false, error: `预设槽非法：须为单人/PVP 的 1～${slotCount} 槽` };
    if (!isObj(build) || !Array.isArray(build.heroSlots) || !Array.isArray(build.petSlots)) {
      return { ok: false, error: '构筑格式非法：须包含 heroSlots 与 petSlots 数组，未保存' };
    }
    const name = String(build.name || defaultSlotName(spec.mode, spec.index));
    const saved = clone(build);
    saved.name = name;
    if (spec.mode === 'pvp') {
      saved.localSave = false;
      if (saved.source === 'LOCAL') saved.source = 'SERVER_TEMPLATE';
    }
    profile.presets[spec.mode][spec.index] = { name, build: saved };
    const validation = validateCandidate(saved, spec.mode);
    const desc = validation.valid
      ? `已保存${modeName(spec.mode)}预设 ${spec.slotNo}「${name}」，构筑校验通过`
      : `已保存${modeName(spec.mode)}预设 ${spec.slotNo}「${name}」，但存在 ${validation.errors.length} 项非法将阻止切换：${validation.errors.join('；')}`;
    persist();
    return { ok: true, slot: { mode: spec.mode, index: spec.index, slotNo: spec.slotNo, name }, validation, desc };
  }

  function switchPreset(slot) {
    const spec = parseSlot(slot, 'single', slotCount);
    if (!spec) return { ok: false, error: `预设槽非法：须为单人/PVP 的 1～${slotCount} 槽` };
    const entry = profile.presets[spec.mode]?.[spec.index];
    if (!entry || !isObj(entry.build)) {
      return { ok: false, error: `${modeName(spec.mode)}预设 ${spec.slotNo} 为空，无法切换` };
    }
    const validation = validateCandidate(entry.build, spec.mode);
    if (!validation.valid) {
      const error = `${modeName(spec.mode)}预设 ${spec.slotNo}「${entry.name}」校验不通过，阻止切换：${validation.errors.join('；')}`;
      return { ok: false, valid: false, error, errors: validation.errors, warnings: validation.warnings, desc: error };
    }
    profile.activePreset[spec.mode] = spec.index;
    profile.activePreset.mode = spec.mode;
    persist();
    const desc = `已切换至${modeName(spec.mode)}预设 ${spec.slotNo}「${entry.name}」，构筑校验通过`;
    return { ok: true, valid: true, build: clone(entry.build), validation, desc };
  }

  function exportSave() {
    return JSON.stringify({ ...clone(profile), protoVersion: PROTO_VERSION });
  }

  function importSave(text) {
    let raw = text;
    if (typeof text === 'string') {
      try { raw = JSON.parse(text); }
      catch (err) { return { ok: false, error: `存档文本解析失败：${err.message}` }; }
    }
    if (!isObj(raw)) return { ok: false, error: '存档格式非法：须为 JSON 对象或存档文本' };
    if (raw.protoVersion && String(raw.protoVersion).split('.')[0] !== String(PROTO_VERSION).split('.')[0]) {
      return { ok: false, error: `存档 protoVersion「${raw.protoVersion}」与当前「${PROTO_VERSION}」不兼容，请升级客户端，不静默降级` };
    }
    const legacy = isLegacySinglePet(raw);
    if (legacy || (raw.protoVersion && String(raw.protoVersion).split('.')[0] === '0')) {
      return migrate(raw);
    }
    profile = normalizeProfile(raw, C);
    persist();
    const desc = `存档导入成功：protoVersion ${PROTO_VERSION}，单人/PVP 各 ${slotCount} 个预设槽已载入`;
    return { ok: true, migrated: false, profile: getProfile(), desc };
  }

  /** 旧版单宠存档识别：单 pet 字段或 pets 数组长度 ≤1 */
  function isLegacySinglePet(raw) {
    if (!isObj(raw)) return false;
    if (raw.legacySinglePet === true || raw.singlePet === true) return true;
    if (raw.pet != null || raw.petSlot != null || raw.legacyPet != null || raw.singlePet != null && isObj(raw.singlePet)) return true;
    if (Array.isArray(raw.pets) && raw.pets.length <= 1) return true;
    return false;
  }

  /** 2.1 旧版单宠自动迁移为每角色一只（每槽 5 只灵宠） */
  function migrate(raw) {
    let legacy = raw;
    if (typeof raw === 'string') {
      try { legacy = JSON.parse(raw); }
      catch (err) { return { ok: false, error: `旧版存档解析失败：${err.message}` }; }
    }
    if (!isObj(legacy)) return { ok: false, error: '旧版存档格式非法：须为对象或 JSON 文本' };
    const next = normalizeProfile(legacy, C);
    const pets = asArray(C.root.pets);
    const petSkills = asArray(C.root['pet-skills']);
    const coops = asArray(C.root.cooperations).map(c => c.id).filter(id => id !== 'coop_06' && !String(id).includes('wangyu'));
    const petCarry = num(pets[0]?.carrySkillCount, PET_SKILL_CARRY);
    const maxLevel = num(C.economy?.reputationPrices?.petLevelUp?.maxLevel, 1);
    const petFree = num(C.attributes?.petAttributes?.freePoints, 0);

    const legacyPet = isObj(legacy.pet) ? legacy.pet
      : (isObj(legacy.singlePet) ? legacy.singlePet
        : (isObj(legacy.legacyPet) ? legacy.legacyPet
          : (Array.isArray(legacy.pets) ? legacy.pets[0] : null)));

    function normalizePet(base, index) {
      const source = isObj(base) ? base : {};
      let petDef = pets.find(p => p.id === source.petId || p.name === source.petId || p.name === source.name);
      if (!petDef) petDef = pets.find(p => p.id === legacyPet?.petId || p.name === legacyPet?.petId || p.name === legacyPet?.name) || pets[index % Math.max(1, pets.length)];
      const pool = petSkills.filter(s => s.sectOrElement === petDef?.element || s.sectOrElement === 'common').map(s => s.id);
      const fallback = petSkills.map(s => s.id);
      let skills = asArray(source.skills).filter(sid => typeof sid === 'string' && sid.startsWith('pet_') && petSkills.some(s => s.id === sid));
      skills = [...new Set(skills)].slice(0, petCarry);
      if (skills.length < petCarry) skills = [...new Set([...skills, ...pool, ...fallback])].slice(0, petCarry);
      let points = isObj(source.points) ? pointsFromAllocation(source.points) : zeroPoints();
      if (POINT_KEYS.reduce((s, k) => s + points[k], 0) === 0) {
        const rp = petDef?.recommendedPoints;
        points = rp ? { li: num(rp.str), ling: num(rp.int), ti: num(rp.con), min: num(rp.agi), nai: num(rp.end) } : zeroPoints();
      }
      const total = POINT_KEYS.reduce((s, k) => s + points[k], 0);
      if (total > petFree) points = zeroPoints();
      return {
        name: String(source.name || petDef?.name || `灵宠${index + 1}`),
        petId: petDef?.id,
        level: clamp(Math.floor(num(source.level, num(next.petLevels[petDef?.id], 1))), 1, maxLevel),
        points,
        skills,
        bondId: source.bondId ?? null,
        coopId: coops.includes(source.coopId) ? source.coopId : null
      };
    }

    let expanded = 0;
    const perSlot = num(C.constants?.group?.petPerSide, slotCount);
    for (const mode of ['single', 'pvp']) {
      for (const entry of next.presets[mode]) {
        const oldPets = asArray(entry.build.petSlots);
        const one = legacyPet || oldPets[0] || null;
        entry.build.petSlots = Array.from({ length: perSlot }, (_, i) => normalizePet(one, i));
        expanded = entry.build.petSlots.length;
      }
    }
    if (legacyPet) {
      const petDef = pets.find(p => p.id === legacyPet.petId || p.name === legacyPet.petId || p.name === legacyPet.name);
      if (petDef) next.petLevels[petDef.id] = clamp(Math.floor(num(legacyPet.level, num(next.petLevels[petDef.id], 1))), 1, maxLevel);
    }
    next.protoVersion = PROTO_VERSION;
    profile = next;
    const desc = `旧版单宠存档已自动迁移：原有 1 只灵宠「${legacyPet?.name || pets[0]?.name || '灵宠'}」按每角色一只扩展为每槽 ${expanded} 只，protoVersion 升级至 ${PROTO_VERSION}，30 点自由加点上限不变`;
    pushLedger({ kind: 'migrate', delta: 0, balance: profile.reputation, reason: '旧版单宠存档迁移', desc });
    persist();
    return { ok: true, migrated: true, profile: getProfile(), desc };
  }

  function spend(kind, amount, reason = '支出') {
    const meta = currencyMeta(C, kind);
    if (!meta) return { ok: false, error: `不支持支出项目「${kind}」（段位须通过 grant 设置，挑战券请使用 consumeTicket）` };
    const value = num(amount, NaN);
    if (!Number.isFinite(value) || value <= 0) return { ok: false, error: `支出数量非法：${String(amount)}` };
    const before = num(profile[meta.field], 0);
    if (before < value) {
      const error = `${meta.name}不足：需要 ${value}，当前 ${before}（${reason}）`;
      return { ok: false, error, desc: error };
    }
    const after = roundN(before - value, 4);
    profile[meta.field] = after;
    const desc = `支出 ${meta.name} ${value}：${reason}；余额 ${meta.name} ${after}`;
    pushLedger({ kind: meta.field, delta: -value, balance: after, reason: String(reason), desc });
    persist();
    return { ok: true, kind: meta.field, amount: value, before, after, balance: after, desc };
  }

  function grant(kind, amount, reason = '获得') {
    if (kind === 'rank' || kind === '段位') {
      const target = String(amount || '');
      if (!ranks.includes(target)) return { ok: false, error: `段位「${target}」非法，可选：${ranks.join('／')}` };
      const before = profile.rank;
      profile.rank = target;
      const desc = `段位变动：${before} → ${target}（段位胜点 ${profile.rankPoints}）；${reason}`;
      pushLedger({ kind: 'rank', delta: 0, balance: profile.rankPoints, reason: String(reason), desc });
      persist();
      return { ok: true, kind: 'rank', before, after: target, balance: profile.rankPoints, desc };
    }
    if (kind === 'tickets' || kind === '挑战券' || kind === '秘境挑战券') {
      const weeklyLimit = num(ticketCfg.weeklyLimit, 0);
      const value = Math.max(0, Math.floor(num(amount, 0)));
      const before = profile.tickets.count;
      const after = Math.min(weeklyLimit, before + value);
      profile.tickets.count = after;
      const desc = `获得 秘境挑战券 ${after - before} 张：${reason}；本周 ${after}/${weeklyLimit} 张`;
      pushLedger({ kind: 'tickets', delta: after - before, balance: after, reason: String(reason), desc });
      persist();
      return { ok: true, kind: 'tickets', amount: after - before, before, after, balance: after, desc };
    }
    const meta = currencyMeta(C, kind);
    if (!meta) return { ok: false, error: `不支持发放项目「${kind}」` };
    const value = num(amount, NaN);
    if (!Number.isFinite(value) || value === 0) return { ok: false, error: `发放数量非法：${String(amount)}` };
    const before = num(profile[meta.field], 0);
    const after = roundN(before + value, 4);
    profile[meta.field] = after;
    const verb = value > 0 ? '获得' : '扣除';
    const desc = `${verb} ${meta.name} ${Math.abs(value)}：${reason}；余额 ${meta.name} ${after}`;
    pushLedger({ kind: meta.field, delta: value, balance: after, reason: String(reason), desc });
    persist();
    return { ok: true, kind: meta.field, amount: value, before, after, balance: after, desc };
  }

  function findShopItem(item) {
    const items = asArray(C.economy?.arenaPoints?.shop?.items);
    if (isObj(item)) {
      return items.find(s => (item.id && s.id === item.id)
        || (item.item && s.item === item.item)
        || (item.category && s.category === item.category && item.rarity && s.rarity === item.rarity)
        || (item.name && (s.item === item.name || s.name === item.name))) || null;
    }
    const key = String(item || '');
    return items.find(s => s.item === key || s.name === key || s.id === key || String(s.item).includes(key)) || null;
  }

  function buy(item) {
    const ticketItem = ticketCfg.name || '秘境挑战券';
    if (item === 'ticket' || item === 'tickets' || item === ticketItem || isObj(item) && item.type === 'ticket') {
      const weeklyLimit = num(ticketCfg.weeklyLimit, 0);
      const price = num(ticketCfg.priceArenaPoints, 0);
      if (profile.tickets.count >= weeklyLimit) {
        return { ok: false, error: `本周秘境挑战券已达上限 ${weeklyLimit} 张，无法继续兑换` };
      }
      const paid = spend('arenaPoints', price, `兑换${ticketItem} ×${num(ticketCfg.enterCost, 0)}`);
      if (!paid.ok) return paid;
      profile.tickets.count += 1;
      const desc = `${paid.desc}；${ticketItem} +1（本周 ${profile.tickets.count}/${weeklyLimit} 张，Demo 阶段进入不消耗）`;
      pushLedger({ kind: 'tickets', delta: 1, balance: profile.tickets.count, reason: `竞技点兑换${ticketItem}`, desc });
      persist();
      return { ok: true, category: '秘境挑战券', item: ticketItem, price, costKind: 'arenaPoints', tickets: profile.tickets.count, desc };
    }

    // 声望品质解锁（6.1）
    const qr = isObj(item) && (item.quality || item.type === 'quality' || item.type === 'equipmentQuality')
      ? qualityRows.find(r => r.quality === (item.quality || item.id) || r.name === (item.quality || item.name))
      : qualityRows.find(r => r.name === String(item) || r.quality === String(item));
    if (qr && !findShopItem(item)) {
      if (profile.qualityUnlocks.includes(qr.quality)) {
        return { ok: false, error: `装备品质「${qr.name}」已永久解锁，无需重复购买` };
      }
      const paid = spend('reputation', qr.price, `永久解锁装备品质「${qr.name}」`);
      if (!paid.ok) return paid;
      profile.qualityUnlocks.push(qr.quality);
      persist();
      const desc = `${paid.desc}；装备品质「${qr.name}」已永久解锁（副词条上限 ${qr.affixCount} 条）`;
      return { ok: true, category: '装备解锁', item: qr.name, quality: qr.quality, price: qr.price, costKind: 'reputation', desc };
    }

    // 竞技点兑换表（6.2）
    const shop = findShopItem(item);
    if (!shop) return { ok: false, error: `兑换物「${typeof item === 'string' ? item : JSON.stringify(item)}」不在 6.1／6.2 价格表中` };
    const price = num(shop.price, 0);
    const limit = String(shop.limit || '不限');
    const key = shop.id || shop.item;
    const seasonMatch = /每赛季\s*(\d+)/.exec(limit);
    if (seasonMatch) {
      const bought = num(profile.shopPurchases.counts[key], 0);
      if (bought >= Number(seasonMatch[1])) {
        return { ok: false, error: `兑换物「${shop.item}」${limit}，本赛季已达限购` };
      }
    }
    const paid = spend('arenaPoints', price, `兑换「${shop.item}」（${shop.category}·${shop.rarity}）`);
    if (!paid.ok) return paid;
    profile.shopPurchases.counts[key] = num(profile.shopPurchases.counts[key], 0) + 1;
    persist();
    const desc = `${paid.desc}；「${shop.item}」即时到账（限购：${limit}）`;
    return { ok: true, category: shop.category, rarity: shop.rarity, item: shop.item, price, costKind: 'arenaPoints', desc };
  }

  function upgradePet(petId) {
    const petDef = asArray(C.root.pets).find(p => p.id === petId || p.name === petId);
    if (!petDef) return { ok: false, error: `灵宠「${petId}」不存在于配置表` };
    const up = C.economy?.reputationPrices?.petLevelUp || {};
    const maxLevel = num(up.maxLevel, 1);
    const freePoints = num(up.freeAllocationPoints, num(C.attributes?.petAttributes?.freePoints, 0));
    const fromLevel = clamp(Math.floor(num(profile.petLevels[petDef.id], 1)), 1, maxLevel);
    if (fromLevel >= maxLevel) return { ok: false, error: `灵宠「${petDef.name}」已达最高 ${maxLevel} 级` };
    const priceRow = asArray(up.prices).find(r => num(r.from) === fromLevel);
    if (!priceRow) return { ok: false, error: `缺少 ${fromLevel}→${fromLevel + 1} 级的声望价格配置` };
    const price = num(priceRow.price, NaN);
    const paid = spend('reputation', price, `灵宠「${petDef.name}」升级 ${fromLevel}→${priceRow.to} 级`);
    if (!paid.ok) return paid;
    profile.petLevels[petDef.id] = num(priceRow.to);
    persist();
    const desc = `${paid.desc}；六维按品种差异化成长率提升，${freePoints} 点自由加点上限不变`;
    return { ok: true, petId: petDef.id, name: petDef.name, fromLevel, toLevel: num(priceRow.to), price, freeAllocationPoints: freePoints, desc };
  }

  /** 6.1 属性重置（首次免费；重置后重新分配全部点数） */
  function resetPoints(slot, opts = {}) {
    const cfgOpt = isObj(slot) ? slot : opts;
    const spec = parseSlot(isObj(slot) ? (slot.slot ?? slot.index) : slot, cfgOpt.mode || 'single', slotCount);
    if (!spec) return { ok: false, error: `预设槽非法：须为单人/PVP 的 1～${slotCount} 槽` };
    const entry = profile.presets[spec.mode]?.[spec.index];
    if (!entry || !isObj(entry.build)) return { ok: false, error: `${modeName(spec.mode)}预设 ${spec.slotNo} 为空，无法重置加点` };
    const kind = String(cfgOpt.kind || 'all').toLowerCase();
    if (!['hero', 'pet', 'all'].includes(kind)) return { ok: false, error: `重置类型「${kind}」非法：须为 hero / pet / all` };
    const resetCfg = C.economy?.reputationPrices?.attributeReset || {};
    const firstFree = resetCfg.firstFree !== false;
    const heroPrice = num(resetCfg.hero, num(C.attributes?.pointGain?.resetCostHero, 0));
    const petPrice = num(resetCfg.pet, num(C.attributes?.pointGain?.resetCostPet, 0));
    const targets = [];
    if (kind === 'hero' || kind === 'all') {
      const idx = cfgOpt.index == null ? 0 : Math.floor(num(cfgOpt.index, 0));
      const list = kind === 'all' ? asArray(entry.build.heroSlots) : [entry.build.heroSlots?.[idx]];
      list.forEach((h, i) => { if (isObj(h)) targets.push({ kind: 'hero', index: kind === 'all' ? i : idx, unit: h }); });
    }
    if (kind === 'pet' || kind === 'all') {
      const idx = cfgOpt.index == null ? 0 : Math.floor(num(cfgOpt.index, 0));
      const list = kind === 'all' ? asArray(entry.build.petSlots) : [entry.build.petSlots?.[idx]];
      list.forEach((p, i) => { if (isObj(p)) targets.push({ kind: 'pet', index: kind === 'all' ? i : idx, unit: p }); });
    }
    if (!targets.length) return { ok: false, error: '目标加点槽位不存在' };
    // 6.1「30／15 每次」：逐单位计费，人物与灵宠各自首次免费
    const charges = [];
    let totalCost = 0;
    const freeUsed = { hero: false, pet: false };
    for (const t of targets) {
      const price = num(t.kind === 'hero' ? heroPrice : petPrice, 0);
      const free = firstFree && num(profile.resetCounts[t.kind], 0) === 0 && !freeUsed[t.kind];
      if (free) freeUsed[t.kind] = true;
      else totalCost += price;
      charges.push({ kind: t.kind, index: t.index, price, free });
    }
    if (profile.reputation < totalCost) {
      return { ok: false, error: `声望不足：本次重置需 ${totalCost}，当前 ${profile.reputation}` };
    }
    const ledgerLines = [];
    for (const ch of charges) {
      const label = `${ch.kind === 'hero' ? '人物' : '灵宠'}属性重置（${modeName(spec.mode)}预设 ${spec.slotNo} #${ch.index + 1}）`;
      if (ch.free) {
        const line = `首次免费：${label}`;
        ledgerLines.push(line);
        pushLedger({ kind: 'reset', delta: 0, balance: profile.reputation, reason: '首次属性重置', desc: line });
      } else {
        ledgerLines.push(spend('reputation', ch.price, label).desc);
      }
      profile.resetCounts[ch.kind] = num(profile.resetCounts[ch.kind], 0) + 1;
    }
    for (const t of targets) t.unit.points = zeroPoints();
    persist();
    return {
      ok: true, mode: spec.mode, slotNo: spec.slotNo, kind,
      resetCount: targets.length, cost: totalCost, charges,
      desc: `已重置${modeName(spec.mode)}预设 ${spec.slotNo} 的 ${targets.length} 项加点，需重新分配全部点数；${ledgerLines.join('；')}`
    };
  }

  /** 3.5 / 6.1 装备淬炼预览（可锁 1 条；按 3.5 公式预览副词条；确认后才扣声望） */
  function reforgePreview(equip, lockedIdx, rng) {
    if (!isObj(equip)) return { ok: false, error: '装备格式非法：须为对象' };
    const unitRand = makeRandom(rng);
    const reforgeCfg = C.economy?.reputationPrices?.equipmentReforge || {};
    const temperCfg = C.equipment?.tempering || {};
    const basePrice = num(reforgeCfg.basePrice, num(temperCfg.baseCost, 0));
    const lockExtra = num(reforgeCfg.lockedAffixExtra, num(temperCfg.lockExtraCost, 0));
    const maxLocked = Math.max(0, Math.floor(num(reforgeCfg.maxLockedAffixes, num(temperCfg.lockMax, 1))));
    const qRows = asArray(C.equipment?.qualities);
    const qDef = qRows.find(q => q.quality === equip.quality || q.name === equip.quality) || qRows[0] || {};
    const qCoef = qualityCoefOf(C, qDef.quality || equip.quality);
    const qName = qDef.name || String(equip.quality || '');
    const affixCount = Math.max(0, Math.floor(num(qDef.affixCount, asArray(equip.affixes).length)));
    const rollCfg = C.equipment?.affixRoll || {};
    const rollMin = num(rollCfg.min, 0);
    const rollMax = num(rollCfg.max, 1);
    const scoreWeight = num(C.equipment?.formulas?.scoreWeight, 0);
    const affixBase = C.equipment?.AFFIX_BASE || {};
    const slotDef = asArray(C.equipment?.slots).find(s => s.slot === (equip.slot || equip.part || equip.position));
    const pool = asArray(slotDef?.affixPool);
    const statPool = pool.length ? pool : asArray(C.equipment?.affixStats).map(a => a.stat);
    const mainValue = num(equip.mainValue, Math.max(1, Math.round(num(slotDef?.mainStatBase, 0) * qCoef)));

    const oldAffixes = asArray(equip.affixes).map(a => ({ stat: a.stat || a.key, value: num(a.value, 0), rand: a.rand }));
    const oldScore = roundN(mainValue + oldAffixes.reduce((s, a) => s + a.value * scoreWeight, 0));

    let locks = lockedIdx == null ? [] : (Array.isArray(lockedIdx) ? lockedIdx : [lockedIdx]);
    locks = locks.filter(v => v !== null && v !== undefined && v !== '');
    if (locks.length > maxLocked) {
      return { ok: false, error: `装备淬炼仅可锁 ${maxLocked} 条副词条，当前锁定 ${locks.length} 条` };
    }
    const lockedSet = new Set();
    for (const idx of locks) {
      const n = Math.floor(num(idx, NaN));
      if (!Number.isInteger(n) || n < 0 || n >= oldAffixes.length) {
        return { ok: false, error: `锁定的副词条序号「${idx}」无效（副词条 ${oldAffixes.length} 条）` };
      }
      lockedSet.add(n);
    }
    const price = roundN(basePrice * qCoef + (lockedSet.size > 0 ? lockExtra : 0), 4);
    const priceFormula = `${basePrice} × ${qCoef}${lockedSet.size > 0 ? ` + ${lockExtra}（锁定 ${lockedSet.size} 条）` : ''} = ${price}`;

    const newAffixes = [];
    const usedStats = new Set();
    for (let i = 0; i < affixCount; i += 1) {
      if (lockedSet.has(i)) {
        const kept = oldAffixes[i];
        newAffixes.push({ ...kept, locked: true, formula: kept.formula || `保留原副词条「${kept.stat}」= ${kept.value}` });
        usedStats.add(kept.stat);
        continue;
      }
      const candidates = statPool.filter(s => !usedStats.has(s));
      const pickPool = candidates.length ? candidates : statPool;
      const stat = pickPool.length
        ? pickPool[Math.min(pickPool.length - 1, Math.floor(unitRand('RNG_LOOT') * pickPool.length))]
        : oldAffixes[i]?.stat;
      const rand = roundN(rollMin + unitRand('RNG_LOOT') * (rollMax - rollMin), 4);
      const base = num(affixBase[stat], 0);
      const value = Math.max(1, Math.round(base * qCoef * rand));
      usedStats.add(stat);
      newAffixes.push({
        stat,
        value,
        rand,
        locked: false,
        formula: `max(1, round(${base} × ${qCoef} × ${rand})) = ${value}`
      });
    }
    const newScore = roundN(mainValue + newAffixes.reduce((s, a) => s + a.value * scoreWeight, 0));
    const nextEquip = {
      ...clone(equip),
      quality: qDef.quality || equip.quality,
      mainValue,
      affixes: newAffixes.map(({ locked, ...rest }) => rest)
    };
    const desc = `装备淬炼预览：品质「${qName}」，副词条 ${newAffixes.length} 条${lockedSet.size ? `（锁定 ${lockedSet.size} 条）` : ''}；评分 ${oldScore} → ${newScore}；需声望 ${price}（${priceFormula}，确认后才扣除）`;
    return {
      ok: true,
      equip: nextEquip,
      before: { affixes: oldAffixes, score: oldScore },
      after: { affixes: newAffixes, score: newScore },
      price,
      priceFormula,
      qualityName: qName,
      lockedIdx: [...lockedSet].sort((a, b) => a - b),
      canAfford: profile.reputation >= price,
      desc
    };
  }

  function getTickets(weekKey) {
    const key = refreshWeek(weekKey);
    const weeklyLimit = num(ticketCfg.weeklyLimit, 0);
    return {
      count: profile.tickets.count,
      weeklyLimit,
      weekKey: key,
      enterCost: num(ticketCfg.enterCost, 0),
      demoCost: num(ticketCfg.demoCost, 0),
      priceArenaPoints: num(ticketCfg.priceArenaPoints, 0),
      desc: `秘境挑战券本周剩余 ${profile.tickets.count}/${weeklyLimit} 张${key ? `（周期 ${key}）` : ''}；进入秘境消耗 ${num(ticketCfg.enterCost, 0)} 张，Demo 阶段消耗 ${num(ticketCfg.demoCost, 0)} 张`
    };
  }

  /** 7.1 Demo 阶段不消耗挑战券；非 Demo 每进入消耗 1 张 */
  function consumeTicket(opts = {}) {
    const options = isObj(opts) ? opts : { demo: Boolean(opts) };
    const demo = options.demo !== false;
    const weekKey = refreshWeek(options.weekKey);
    const weeklyLimit = num(ticketCfg.weeklyLimit, 0);
    const cost = demo ? num(ticketCfg.demoCost, 0) : num(ticketCfg.enterCost, 0);
    if (cost > profile.tickets.count) {
      const error = `秘境挑战券不足：进入需 ${cost} 张，本周剩余 ${profile.tickets.count}/${weeklyLimit} 张`;
      return { ok: false, error, desc: error };
    }
    if (cost > 0) profile.tickets.count -= cost;
    const desc = demo
      ? `Demo 阶段进入云墟秘境，不消耗秘境挑战券（消耗 ${cost} 张，本周剩余 ${profile.tickets.count}/${weeklyLimit} 张）`
      : `消耗 秘境挑战券 ${cost} 张：进入云墟秘境（本周剩余 ${profile.tickets.count}/${weeklyLimit} 张）`;
    if (cost > 0) pushLedger({ kind: 'tickets', delta: -cost, balance: profile.tickets.count, reason: '进入云墟秘境', desc });
    persist();
    return { ok: true, demo, cost, count: profile.tickets.count, weeklyLimit, weekKey, desc };
  }

  function getEconomy() {
    const reforgeCfg = C.economy?.reputationPrices?.equipmentReforge || {};
    const resetCfg = C.economy?.reputationPrices?.attributeReset || {};
    const petUp = C.economy?.reputationPrices?.petLevelUp || {};
    return {
      protoVersion: PROTO_VERSION,
      reputation: profile.reputation,
      arenaPoints: profile.arenaPoints,
      rankPoints: profile.rankPoints,
      rank: profile.rank,
      rankOrder: [...ranks],
      rankCoefficients: clone(C.economy?.arenaPoints?.formula?.rankCoefficients || {}),
      rankPointGain: clone(C.economy?.arenaPoints?.rankPoints || {}),
      qualityUnlocks: [...profile.qualityUnlocks],
      qualityUnlockNames: profile.qualityUnlocks.map(q => qualityRows.find(r => r.quality === q)?.name || q),
      qualityUnlockPrices: qualityRows.map(r => ({ quality: r.quality, name: r.name, price: r.price, qualityCoef: r.qualityCoef, affixCount: r.affixCount })),
      petLevelUp: {
        maxLevel: num(petUp.maxLevel, 1),
        freeAllocationPoints: num(petUp.freeAllocationPoints, num(C.attributes?.petAttributes?.freePoints, 0)),
        prices: clone(asArray(petUp.prices))
      },
      petLevels: clone(profile.petLevels),
      attributeReset: { firstFree: resetCfg.firstFree !== false, hero: num(resetCfg.hero, 0), pet: num(resetCfg.pet, 0), resetCounts: clone(profile.resetCounts) },
      equipmentReforge: {
        basePrice: num(reforgeCfg.basePrice, num(C.equipment?.tempering?.baseCost, 0)),
        lockedAffixExtra: num(reforgeCfg.lockedAffixExtra, num(C.equipment?.tempering?.lockExtraCost, 0)),
        maxLockedAffixes: Math.floor(num(reforgeCfg.maxLockedAffixes, num(C.equipment?.tempering?.lockMax, 1))),
        qualityCoefficients: clone(C.economy?.reputationPrices?.qualityCoefficients || {}),
        previewBeforeDeduct: reforgeCfg.previewBeforeDeduct !== false
      },
      arenaShop: clone(C.economy?.arenaPoints?.shop || {}),
      tickets: getTickets(),
      presetSlots: slotCount,
      desc: '声望（PVE）用于装备解锁、灵宠升级、属性重置与装备淬炼；竞技点（PVP）仅兑换外观／限定外观／灵宠皮肤／挑战券等非数值奖励；每周 5 张秘境挑战券，Demo 阶段进入不消耗；灵宠升级不增加 30 点自由加点上限'
    };
  }

  return {
    getProfile, savePreset, switchPreset, exportSave, importSave, migrate,
    spend, grant, buy, upgradePet, resetPoints, reforgePreview,
    getTickets, consumeTicket, getEconomy
  };
}
