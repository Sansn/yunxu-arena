// 06-ui/team-builder/index.js — M23：配队面板（纯 DOM ESM）
// 唯一权威：docs/00-需求原文.md 1.2 / 2.1 / 3.1–3.6；00-contracts/{ids.js,types.js,ui-api.md,precedence.md}；
//          02-core/derive.js（精确导出）；01-config/index.js（CONFIG）。
// 视觉：国风修仙·玄金水墨；所有颜色走 ui-api.md 主题变量；无第三方库、无外部图片。

import { ELEMENT_CN, EQUIP_SLOTS } from '../../00-contracts/ids.js';
import { createRngManager } from '../../02-core/rng.js';

const POINT_KEYS = ['li', 'ling', 'ti', 'min', 'nai'];
const POINT_CN = { li: '力', ling: '灵', ti: '体', min: '敏', nai: '耐' };
const ELEMENT_COLOR = {
  metal: 'var(--gold, #e8c37a)', wood: 'var(--jade, #63dfc4)', water: '#79bde8',
  fire: 'var(--cinnabar, #e0644d)', earth: '#c69a68', none: 'var(--muted, #95a6c4)'
};
const MODE_LABEL = { single: '单人', pvp: 'PVP' };
const SOURCE_CN = '3.1/3.2/3.3/3.4/3.5/3.6/4.3/4.5/4.6/4.7';

function isObj(v) { return Boolean(v) && typeof v === 'object' && !Array.isArray(v); }
function num(v, d = 0) { const n = Number(v); return Number.isFinite(n) ? n : d; }
function asArray(v) { return Array.isArray(v) ? v : (isObj(v) && Array.isArray(v.items) ? v.items : []); }
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function roundN(v, p = 2) { const f = 10 ** p; return Math.round(num(v) * f) / f; }
function clone(v) { return JSON.parse(JSON.stringify(v)); }
function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function pct(v, p = 0) { return `${roundN(num(v) * 100, p)}%`; }
function signedPct(v) { return `${num(v) >= 0 ? '+' : ''}${pct(v)}`; }
function zeroPoints() { return { li: 0, ling: 0, ti: 0, min: 0, nai: 0 }; }
function pointTotal(p) { return POINT_KEYS.reduce((s, k) => s + num(p?.[k], 0), 0); }
function uid(side, i) { return `${side}${i}`; }
function cnAttrOrder(C) { return asArray(C.attributes?.attributeMeta?.order).length ? asArray(C.attributes.attributeMeta.order) : ['力', '灵', '体', '敏', '耐']; }
function cnToKey(cn) { return ({ 力: 'li', 灵: 'ling', 体: 'ti', 敏: 'min', 耐: 'nai' })[cn] || cn; }
function getStatLabel(key) {
  return ({ maxHp: '气血', maxMp: '法力', atkPhys: '物攻', atkMag: '法攻', defPhys: '物防', defMag: '法防', speed: '速度', healCoeff: '治疗系数' })[key] || key;
}
function stableHash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

export function createTeamBuilder({ mount, cfg, progression, derive, onStart, onToast }) {
  if (!mount) throw new Error('createTeamBuilder: mount 必填');
  const C = cfg?.CONFIG || cfg?.cfg || cfg || {};
  const D = derive || {};
  const P = progression || {};

  const heroPerSide = Math.max(0, Math.floor(num(C.constants?.group?.heroPerSide, 5)));
  const petPerSide = Math.max(0, Math.floor(num(C.constants?.group?.petPerSide, 5)));
  const heroFree = num(C.attributes?.pointGain?.freePoints, 50);
  const petFree = num(C.attributes?.petAttributes?.freePoints, num(C.attributes?.pointGain?.petFreePoints, 30));
  const heroCarry = num(C.catalog?.heroSkillCarry, 4);
  const petCarry = num(C.pets?.[0]?.carrySkillCount, 5);
  const slotCount = Math.max(1, Math.floor(num(C.economy?.presets?.slotCount, 5)));
  const borrowOutCost = num(C.attributes?.borrow?.outCost, 3);
  const borrowInGain = num(C.attributes?.borrow?.inGain, 2);
  const maxInjectTimes = num(C.attributes?.borrow?.maxInjectTimes, 10);
  const maxBorrowTimes = Math.max(0, Math.floor(num(C.attributes?.borrow?.maxBorrowTimes, 15)));
  const poolName = '灵脉池';
  const qualityRows = asArray(C.equipment?.qualities);
  const slotRows = asArray(C.equipment?.slots);
  const affixBase = C.equipment?.AFFIX_BASE || {};
  const affixRoll = C.equipment?.affixRoll || {};
  const rollMin = num(affixRoll.min, 0.85);
  const rollMax = num(affixRoll.max, 1.15);
  const sets = asArray(C.sets);
  const artifacts = asArray(C.artifacts);
  const bonds = asArray(C.bonds);
  const coops = asArray(C.cooperations);
  const potions = asArray(C.potions);
  const heroSkills = asArray(C['hero-skills']);
  const petSkills = asArray(C['pet-skills']);
  const sects = asArray(C.sects);
  const pets = asArray(C.pets);
  const daoyunList = asArray(C.daoyun);
  const realms = [...asArray(C.attributes?.realms)].sort((a, b) => num(a.minAllocatedPoints) - num(b.minAllocatedPoints));
  const priorityCfg = C.constants?.effectPriority || {};
  const priorityClasses = priorityCfg.classes || { DEFENSE_IMMUNE: 3, SHIELD: 2, DAMAGE_MOD: 1, OTHER: 0 };

  let profile = {};
  let build = null;
  let mode = 'single';
  let activeSlot = 0;
  let selected = { kind: 'HERO', index: 0 };
  let snapshot = null;
  let validation = { valid: true, errors: [], warnings: [] };
  let switchBlockErrors = [];
  let modal = null; // { type, heroIndex?, slotRow?, lockedIdx?, nonce?, tab? }
  let reforgePreview = null;
  let destroyed = false;

  const root = document.createElement('div');
  root.className = 'tb-root';
  root.innerHTML = '<div class="tb-top" id="tb-top"></div>' +
    '<div class="tb-main">' +
      '<aside class="tb-col tb-col-left"><div class="tb-col-head">编组总览 <span class="tb-sub">5 人物 · 5 灵宠</span></div><div id="tb-roster" class="tb-col-body"></div></aside>' +
      '<section class="tb-col tb-col-mid"><div class="tb-col-head">单位详情 <span class="tb-sub" id="tb-detail-title"></span></div><div id="tb-detail" class="tb-col-body"></div></section>' +
      '<aside class="tb-col tb-col-right"><div class="tb-col-head">实时公示 <span class="tb-sub">1.2 信息透明</span></div><div id="tb-public" class="tb-col-body"></div></aside>' +
    '</div>' +
    '<div class="tb-bottom" id="tb-bottom"></div>' +
    '<div class="tb-tooltip" id="tb-tooltip" hidden></div>' +
    '<div class="tb-overlay" id="tb-overlay" hidden></div>';
  mount.appendChild(root);

  const el = {
    top: root.querySelector('#tb-top'),
    roster: root.querySelector('#tb-roster'),
    detail: root.querySelector('#tb-detail'),
    detailTitle: root.querySelector('#tb-detail-title'),
    pub: root.querySelector('#tb-public'),
    bottom: root.querySelector('#tb-bottom'),
    tip: root.querySelector('#tb-tooltip'),
    overlay: root.querySelector('#tb-overlay')
  };

  // ---------- 只读查询 ----------
  function sectDef(id) { return sects.find(s => s.id === id) || null; }
  function sectName(id) { return sectDef(id)?.name || id || '无'; }
  function sectEl(id) { return sectDef(id)?.element || 'none'; }
  function petDef(id) { return pets.find(p => p.id === id) || null; }
  function petName(id) { return petDef(id)?.name || id || '未知灵宠'; }
  function qualityDef(q) { return qualityRows.find(x => x.quality === q || x.name === q) || qualityRows[0] || {}; }
  function qualityCoef(q) { return num(qualityDef(q).mainCoef, 1); }
  function qualityName(q) { return qualityDef(q).name || q || '凡品'; }
  function setDef(id) { return sets.find(s => s.id === id) || null; }
  function artifactDef(id) { return artifacts.find(a => a.id === id) || null; }
  function bondDef(id) { return bonds.find(b => b.id === id) || null; }
  function coopDef(id) { return coops.find(c => c.id === id) || null; }
  function heroSkillDef(id) { return heroSkills.find(s => s.id === id) || null; }
  function petSkillDef(id) { return petSkills.find(s => s.id === id) || null; }
  function daoyunDef(main, sub) { return daoyunList.find(d => d.mainSect === main && d.subSect === sub) || null; }
  function reputation() { return num(profile.reputation, 0); }
  function qualityUnlocked(q) {
    const qd = qualityDef(q);
    const need = num(qd.unlockReputation, 0);
    if (need <= 0) return true;
    const unlocked = asArray(profile.qualityUnlocks);
    return unlocked.includes(qd.quality) || unlocked.includes(qd.name) || reputation() >= need;
  }
  function toast(msg, kind = 'info') {
    if (typeof onToast === 'function') {
      try { onToast(msg, kind); } catch { /* 不阻断界面 */ }
    }
  }
  function equipRowKey(equipment, i) {
    const e = equipment || {};
    return isObj(e) ? (e[`row${i}`] || null) : (Array.isArray(e) ? e[i] || null : null);
  }
  function slotBase(sd, q) {
    return Math.max(1, Math.round(num(sd?.mainStatBase, 0) * qualityCoef(q)));
  }
  function generateAffixes(piece, sd, q) {
    const qd = qualityDef(q);
    const count = Math.max(0, Math.floor(num(qd.affixCount, 0)));
    const pool = asArray(sd?.affixPool);
    const stats = pool.length ? pool : Object.keys(affixBase);
    const out = [];
    for (let i = 0; i < count; i += 1) {
      const stat = stats[(i + Math.floor(stableHash(`${piece.id || ''}|${q}|${sd?.slot}|${i}`) * stats.length)) % stats.length];
      const rand = roundN(rollMin + stableHash(`${piece.id || ''}|${q}|${stat}|${i}|rand`) * (rollMax - rollMin), 4);
      out.push({ stat, rand });
    }
    return out;
  }
  function makeEquipmentPiece(slotKey, q, setId, idx) {
    const sd = slotRows.find(s => s.slot === slotKey) || slotRows[0] || {};
    const piece = { id: `eq_${slotKey}_${idx}`, slot: sd.slot || slotKey, quality: q, mainStat: null, mainValue: slotBase(sd, q), affixes: [] };
    piece.affixes = generateAffixes(piece, sd, q);
    if (setId) piece.setId = setId;
    return piece;
  }
  function normalizeEquipment(equipment, heroIdx) {
    const entries = [];
    if (Array.isArray(equipment)) equipment.forEach((v, i) => isObj(v) && entries.push({ rawKey: `row${i}`, key: v.slot || v.part || v.position || slotRows[i]?.slot, piece: v }));
    else if (isObj(equipment)) Object.entries(equipment).forEach(([k, v]) => isObj(v) && entries.push({ rawKey: k, key: v.slot || v.part || v.position || k, piece: v }));
    const rowStyle = entries.length > 0 && entries.every((e, i) => e.rawKey === `row${i}`);
    const out = {};
    for (let i = 0; i < slotRows.length; i += 1) {
      const sd = slotRows[i];
      const hit = rowStyle ? entries[i] : (entries.find(e => e.key === sd.slot) || entries[i]);
      const q = hit?.piece?.quality || qualityRows[0]?.quality || 'fan';
      const piece = hit ? clone(hit.piece) : makeEquipmentPiece(sd.slot, q, null, heroIdx);
      piece.slot = piece.slot || sd.slot;
      piece.quality = piece.quality || q;
      piece.mainValue = piece.mainValue != null ? piece.mainValue : slotBase(sd, piece.quality);
      piece.affixes = Array.isArray(piece.affixes) ? piece.affixes : [];
      const maxAffix = num(qualityDef(piece.quality).affixCount, 0);
      if (piece.affixes.length > maxAffix) piece.affixes = piece.affixes.slice(0, maxAffix);
      out[`row${i}`] = piece;
    }
    return out;
  }
  function normalizeBuild(b) {
    const out = clone(b);
    out.heroSlots = asArray(out.heroSlots).slice(0, heroPerSide);
    out.petSlots = asArray(out.petSlots).slice(0, petPerSide);
    out.potions = asArray(out.potions);
    while (out.heroSlots.length < heroPerSide) out.heroSlots.push({
      name: `云墟剑修${out.heroSlots.length + 1}`, sectId: 'lingxiao', subSectId: null,
      realm: realms[realms.length - 1]?.key || 'huashen', points: zeroPoints(),
      skills: [], equipment: {}, artifactId: null
    });
    while (out.petSlots.length < petPerSide) out.petSlots.push({
      name: petName(pets[out.petSlots.length]?.id), petId: pets[out.petSlots.length]?.id || pets[0]?.id,
      level: 1, points: zeroPoints(), skills: [], bondIds: [], coopIds: []
    });
    out.heroSlots.forEach((h, i) => {
      h.points = { ...zeroPoints(), ...(isObj(h.points) ? h.points : {}) };
      h.skills = asArray(h.skills);
      h.equipment = normalizeEquipment(h.equipment, i);
      if (h.subSectId === h.sectId) h.subSectId = null;
      if (h.realm && !realms.some(r => r.key === h.realm)) h.realm = realms[realms.length - 1]?.key || 'huashen';
    });
    out.petSlots.forEach((p) => {
      p.points = { ...zeroPoints(), ...(isObj(p.points) ? p.points : {}) };
      p.skills = asArray(p.skills);
      p.bondIds = asArray(p.bondIds ?? (p.bondId != null ? [p.bondId] : []));
      p.coopIds = asArray(p.coopIds ?? (p.coopId != null ? [p.coopId] : []));
      p.bondId = p.bondIds[0] ?? null;
      p.coopId = p.coopIds[0] ?? null;
      p.level = clamp(Math.round(num(p.level, 1)), 1, num(C.attributes?.pointGain?.petLevelCap, 5));
    });
    const rawPool = isObj(out.spiritPool) ? out.spiritPool : {};
    const deposits = Array.from({ length: out.heroSlots.length }, (_, i) =>
      Math.max(0, Math.round(num(asArray(rawPool.deposits)[i] ?? 0, 0))));
    const borrows = Array.from({ length: out.heroSlots.length }, (_, i) =>
      Math.max(0, Math.round(num(asArray(rawPool.borrows)[i] ?? 0, 0))));
    if (!isObj(out.spiritPool)) {
      // 兼容旧的点对点借点存档：统一迁移到灵脉池，避免重复计入
      if (out.heroSlots.some(h => isObj(h.borrowed) && Number.isInteger(h.borrowed.fromIndex))) {
        out.heroSlots.forEach((h, i) => {
          const br = isObj(h.borrowed) ? h.borrowed : null;
          const times = br ? Math.max(0, Math.round(num(br.times, 0))) : 0;
          if (times > 0) {
            const from = num(br.fromIndex, -1);
            if (from >= 0 && from < deposits.length) deposits[from] += times;
            borrows[i] += times;
          }
        });
      } else {
        for (const rec of asArray(out.borrowOut)) {
          const from = num(rec.fromIndex, -1), times = Math.max(0, Math.round(num(rec.times, 0)));
          if (from >= 0 && from < deposits.length) deposits[from] += times;
        }
      }
    }
    out.spiritPool = { deposits, borrows };
    syncSpiritPool(out);
    // 兼容旧存档中「未借入却分配 80 点」的非法数据：按当前借入额度回收超额加点
    out.heroSlots.forEach((h, i) => clampPoints(h, heroFree + Math.min(maxBorrowTimes, borrows[i]) * borrowInGain));
    return out;
  }
  function syncSpiritPool(b) {
    const n = b.heroSlots.length;
    const raw = isObj(b.spiritPool) ? b.spiritPool : {};
    const deposits = Array.from({ length: n }, (_, i) => Math.max(0, Math.round(num(asArray(raw.deposits)[i] ?? 0, 0))));
    const borrows = Array.from({ length: n }, (_, i) => Math.max(0, Math.round(num(asArray(raw.borrows)[i] ?? 0, 0))));
    b.spiritPool = { deposits, borrows };
    b.borrowOut = [];
    b.heroSlots.forEach((h, i) => {
      h.lendCount = deposits[i];
      delete h.borrowed;
      if (borrows[i] > 0) {
        h.borrowed = { times: borrows[i], points: borrows[i] * borrowInGain, includedInPoints: true, fromPool: true };
      }
      if (deposits[i] > 0) b.borrowOut.push({ fromIndex: i, toIndex: -1, times: deposits[i] });
    });
  }
  function poolTotals(b) {
    const pool = isObj(b?.spiritPool) ? b.spiritPool : {};
    const depositTimes = asArray(pool.deposits).reduce((n, v) => n + Math.max(0, Math.round(num(v, 0))), 0);
    const borrowTimes = asArray(pool.borrows).reduce((n, v) => n + Math.max(0, Math.round(num(v, 0))), 0);
    const supply = depositTimes * borrowInGain;
    const used = borrowTimes * borrowInGain;
    return { depositTimes, borrowTimes, supply, used, balance: supply - used, evaporated: depositTimes * Math.max(0, borrowOutCost - borrowInGain) };
  }
  function heroBorrowTimes(heroIndex) {
    const pool = isObj(build?.spiritPool) ? build.spiritPool : {};
    return Math.min(maxBorrowTimes, Math.max(0, Math.round(num(asArray(pool.borrows)[heroIndex], 0))));
  }
  function heroPointCap(heroIndex) {
    return heroFree + heroBorrowTimes(heroIndex) * borrowInGain;
  }
  function clampPoints(slot, limit) {
    let total = pointTotal(slot.points);
    if (total <= limit) return 0;
    let excess = total - limit;
    for (let k = POINT_KEYS.length - 1; k >= 0 && excess > 0; k -= 1) {
      const key = POINT_KEYS[k];
      const take = Math.min(Math.max(0, num(slot.points[key], 0)), excess);
      slot.points[key] = Math.max(0, num(slot.points[key], 0)) - take;
      excess -= take;
    }
    return total - limit;
  }
  function activePresetBuild(targetMode, idx) {
    const i = clamp(idx, 0, slotCount - 1);
    return profile?.presets?.[targetMode]?.[i]?.build || null;
  }
  function loadInitialBuild() {
    profile = typeof P.getProfile === 'function' ? (P.getProfile() || {}) : {};
    const pm = profile.activePreset?.mode === 'pvp' ? 'pvp' : 'single';
    const pi = clamp(num(profile.activePreset?.[pm], 0), 0, slotCount - 1);
    mode = pm;
    activeSlot = pi;
    const candidates = [activePresetBuild(mode, activeSlot),
      ...(profile?.presets?.[mode] || []).map(e => e?.build),
      ...(profile?.presets?.single || []).map(e => e?.build)];
    for (const cand of candidates) {
      if (!isObj(cand) || !Array.isArray(cand.heroSlots) || !Array.isArray(cand.petSlots)) continue;
      const norm = normalizeBuild(cand);
      const v = validateCandidate(norm);
      if (v.valid) return norm;
    }
    return candidates.find(c => isObj(c) && Array.isArray(c.heroSlots)) ? normalizeBuild(candidates.find(c => isObj(c) && Array.isArray(c.heroSlots))) : null;
  }

  // ---------- 派生与校验 ----------
  function buildSnapshot(b) {
    const heroes = b.heroSlots.map((s, i) => {
      const a = typeof D.deriveHeroAttributes === 'function'
        ? D.deriveHeroAttributes({ ...s, id: uid('A', i), side: 'A', groupIndex: i }, C)
        : {};
      return { ...a, id: uid('A', i), side: 'A', groupIndex: i, kind: 'HERO',
        name: s.name || sectName(s.sectId) + (i + 1), sectId: s.sectId, subSectId: s.subSectId,
        equipment: a.equipment || [], equipmentScore: num(a.equipmentScore, 0), artifactScore: num(a.artifactScore, 0),
        skillCount: asArray(s.skills).length, healCoeff: num(a.healCoeff, 1),
        estimatedHealPerRound: num(a.estimatedHealPerRound, 0), reviveCount: num(a.reviveCount, 0),
        revivePct: num(a.revivePct, 0.5) };
    });
    const pets = b.petSlots.map((s, i) => {
      const idx = heroPerSide + i;
      const a = typeof D.derivePetAttributes === 'function'
        ? D.derivePetAttributes({ ...s, id: uid('A', idx), side: 'A', groupIndex: idx }, C)
        : {};
      const ownerSub = b.heroSlots[i]?.subSectId || null;
      const bondActive = bondStatus(bondDef(s.bondId), s, b.heroSlots[i], b).active;
      return { ...a, id: uid('A', idx), side: 'A', groupIndex: idx, kind: 'PET',
        name: s.name || petName(s.petId), petId: s.petId, ownerSub, bondActive,
        skillCount: asArray(s.skills).length, bonusCoefs: [] };
    });
    const bonusCoefs = [
      ...heroes.flatMap(h => asArray(h.bonusCoefs).map(c => ({ ...c, unitId: c.unitId || h.id }))),
      ...pets.flatMap((p, i) => {
        const list = [];
        const bd = bondDef(b.petSlots[i]?.bondId);
        if (bd && p.bondActive) list.push({ source: `羁绊「${bd.name}」`, category: 'bond', value: 0.02, unitId: p.id });
        const cd = coopDef(b.petSlots[i]?.coopId);
        if (cd && cd.id !== 'coop_06') list.push({ source: `协战「${cd.name}」`, category: 'coop', value: 0.02, unitId: p.id });
        return list;
      })
    ];
    const snap = { heroes, pets, potions: asArray(b.potions), bonusCoefs, name: b.name, presetId: b.presetId };
    const power = typeof D.computePower === 'function' ? D.computePower(snap, C) : { power: 0, effectivePower: 0, breakdown: [] };
    const subtotals = new Map(asArray(power.breakdown)
      .filter(r => r.group === 'subtotal' && r.unitId)
      .map(r => [r.unitId, num(r.value, 0)]));
    heroes.forEach(h => { h.power = { effectivePower: subtotals.get(h.id) || 0 }; });
    pets.forEach(p => { p.power = { effectivePower: subtotals.get(p.id) || 0 }; });
    return { ...snap, ...power };
  }
  function validateCandidate(b) {
    let res = { valid: true, errors: [], warnings: [] };
    try {
      if (typeof D.validateBuild === 'function') {
        res = D.validateBuild({ ...clone(b), reputation: reputation() }, 'SINGLE', C) || res;
      }
    } catch (err) {
      res = { valid: false, errors: [`构筑校验异常：${err.message}`], warnings: [] };
    }
    const errors = [...asArray(res.errors)];
    const warnings = [...asArray(res.warnings)];
    // 额外类别校验：技能门派/五行一致性（3.3 / 3.4）
    b.heroSlots.forEach((h, i) => {
      asArray(h.skills).forEach(sid => {
        const sk = heroSkillDef(sid);
        if (sk && sk.sectId !== 'common' && sk.sectId !== h.sectId) {
          errors.push(`${uid('A', i)} 人物技能「${sk.name}」类别非法：须为本门派「${sectName(h.sectId)}」或通用技能`);
        }
      });
    });
    b.petSlots.forEach((p, i) => {
      const pd = petDef(p.petId);
      asArray(p.skills).forEach(sid => {
        const sk = petSkillDef(sid);
        if (sk && sk.sectOrElement !== 'common' && sk.sectOrElement !== pd?.element) {
          errors.push(`${uid('A', heroPerSide + i)} 灵宠技能「${sk.name}」类别非法：须为「${ELEMENT_CN[pd?.element] || '本'}」系或通用技能`);
        }
      });
    });
    return { valid: errors.length === 0, errors, warnings };
  }
  function recalc() {
    snapshot = buildSnapshot(build);
    validation = validateCandidate(build);
  }
  function errorsForUnit(unitIdStr) {
    return validation.errors.filter(e => e.startsWith(`${unitIdStr} `) || e.includes(`${unitIdStr} `));
  }
  function fieldErrors(unitIdStr, keywords) {
    return errorsForUnit(unitIdStr).filter(e => keywords.some(k => e.includes(k)));
  }

  // ---------- 羁绊/协战判定链（3.4 / Q2 / B.2 / precedence.md） ----------
  function exclusiveBondSatisfied(bd, petSlot, heroSlot) {
    if (!bd || !bd.isExclusive || bd.petId !== petSlot?.petId) return false;
    const allowed = asArray(bd.activationCondition?.subSectIds);
    const sub = heroSlot?.subSectId || null;
    return Boolean(sub && allowed.includes(sub));
  }
  function bondStatus(bd, petSlot, heroSlot, b) {
    if (!bd) return { active: false, reason: '未选羁绊', level: 'none' };
    const petDisplay = petName(petSlot?.petId);
    if (bd.petId !== petSlot?.petId) {
      return { active: false, reason: `品种不匹配：需「${bd.petName}」，当前「${petDisplay}」`, level: 'grey' };
    }
    if (bd.isExclusive) {
      const allowed = asArray(bd.activationCondition?.subSectIds);
      const needSect = bd.sectId ? sectName(bd.sectId) : allowed.map(sectName).join('／');
      const needEl = ELEMENT_CN[bd.subSectElement || sectEl(bd.sectId)] || '';
      const sub = heroSlot?.subSectId || null;
      if (!sub) return { active: false, reason: `门派不匹配：需主人副修「${needSect}」（五行${needEl}），当前未选副修`, level: 'grey' };
      if (!allowed.includes(sub)) return { active: false, reason: `门派不匹配：需主人副修「${needSect}」（五行${needEl}），当前副修「${sectName(sub)}」`, level: 'grey' };
      if (bd.id !== b.petSlots[petIndexIn(b, petSlot)]?.bondId) {
        return { active: false, reason: '超出 1+1 上限：单只灵宠最多 1 专属羁绊 + 1 协战', level: 'grey' };
      }
      return { active: true, reason: '生效中（专属羁绊 · 副修五行匹配）', level: 'on' };
    }
    const exclusive = bonds.find(x => x.isExclusive && x.petId === petSlot?.petId);
    if (exclusiveBondSatisfied(exclusive, petSlot, heroSlot)) {
      return { active: false, reason: '超出 1+1 上限：专属羁绊优先，通用羁绊不生效', level: 'grey' };
    }
    const ids = asArray(b.petSlots[petIndexIn(b, petSlot)]?.bondIds);
    if (ids.length > 1) return { active: false, reason: '超出 1+1 上限：当前携带多个羁绊，不生效且报错', level: 'grey' };
    return { active: true, reason: '生效中（通用羁绊 · 品种适配全门派）', level: 'on' };
  }
  function petIndexIn(b, petSlot) { return Math.max(0, b.petSlots.indexOf(petSlot)); }
  function priorityTip(extra = '') {
    const names = { DEFENSE_IMMUNE: '防御／免疫', SHIELD: '护盾', DAMAGE_MOD: '伤害加成', OTHER: '其他（并行）' };
    const chain = Object.entries(priorityClasses).sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `${names[k] || k}(${v})`).join(' > ');
    return [
      '3.4 羁绊／协战生效与优先级判定链（precedence.md §3）',
      `生效上限：每宠最多 1 专属羁绊 + 1 协战体系；道韵不受此上限约束`,
      `选择：专属羁绊由品种 + 副修门派五行决定；专属优先于通用；协战手动选 1 套，亡语联动已全面禁用`,
      `效果优先级：${chain}`,
      priorityCfg.sameClassTieBreak || '同级按编组序号升序',
      priorityCfg.maxTriggersPerClassPerTargetPerMoment === 1 ? '每类每目标每时点最多触发 1 次' : '',
      priorityCfg.resourceContention || '资源竞争按编组序号先到先得',
      extra
    ].filter(Boolean).join('\n');
  }
  function coopStatus(id) {
    if (!id) return { active: false, reason: '未选协战', level: 'none' };
    if (id === 'coop_06' || String(id).includes('亡语')) {
      return { active: false, reason: '已禁用：第 6 套「亡语联动」全面禁用，任何场合均不触发亡语', level: 'forbidden' };
    }
    return { active: true, reason: '生效中（手动选 1 套）', level: 'on' };
  }

  // ---------- 渲染：顶部 ----------
  function renderTop() {
    const slots = [];
    for (let i = 0; i < slotCount; i += 1) {
      const entry = profile?.presets?.[mode]?.[i];
      slots.push(`<button type="button" class="tb-preset ${i === activeSlot ? 'is-active' : ''}" data-act="preset" data-index="${i}" data-tip="${esc(`切换至${MODE_LABEL[mode]}预设 ${i + 1}「${entry?.name || ''}」；非法目标预设将阻止切换并高亮中文原因`)}">
        <span class="tb-preset-no">${i + 1}</span><span class="tb-preset-name">${esc(entry?.name || `${MODE_LABEL[mode]}预设 ${i + 1}`)}</span></button>`);
    }
    el.top.innerHTML = `
      <div class="tb-brand"><span class="tb-seal">云墟</span><div><div class="tb-title">仙战 · 擂台录</div><div class="tb-subtitle">配队构筑 · 1.2 信息透明</div></div></div>
      <div class="tb-mode-switch">
        <button type="button" class="tb-mode-btn ${mode === 'single' ? 'is-active' : ''}" data-act="switch-mode" data-mode="single" data-tip="单人预设与 PVP 预设独立命名、互不覆盖">单人预设</button>
        <button type="button" class="tb-mode-btn ${mode === 'pvp' ? 'is-active' : ''}" data-act="switch-mode" data-mode="pvp" data-tip="PVP 仅提交构筑选择，服务端模板下发资产，本地存档不参与结算">PVP 预设</button>
      </div>
      <div class="tb-preset-row">${slots.join('')}</div>
      <div class="tb-preset-actions">
        <input class="tb-preset-input" id="tb-preset-name" type="text" maxlength="24" value="${esc(build.name || '')}" data-act="preset-name" title="当前预设名称（单人/PVP 独立命名）" aria-label="当前预设名称">
        <button type="button" class="tb-btn tb-btn-gold" data-act="save-preset" data-tip="保存当前构筑到所选预设槽；含非法项时仍存档但切换将被阻断">保存预设</button>
        <button type="button" class="tb-btn" data-act="import" data-tip="粘贴存档文本或选择本地 .json 文件导入；旧版单宠存档自动迁移">导入</button>
        <button type="button" class="tb-btn" data-act="export" data-tip="导出当前存档文本与 .json 文件">导出</button>
        <button type="button" class="tb-btn" data-act="formula" data-tip="展开全部公式、概率、系数与羁绊判定链">公式总览</button>
      </div>
      <div class="tb-wallet"><span>声望 <b>${reputation()}</b></span><span class="tb-sep">|</span><span>${MODE_LABEL[mode]} · 槽 ${activeSlot + 1}</span></div>`;
  }

  // ---------- 渲染：左侧编组 ----------
  function renderRoster() {
    const heroCards = build.heroSlots.map((s, i) => {
      const snap = snapshot.heroes[i] || {};
      const uidStr = uid('A', i);
      const errs = errorsForUnit(uidStr);
      const isSel = selected.kind === 'HERO' && selected.index === i;
      const elName = sectEl(s.sectId);
      const daoyun = daoyunDef(s.sectId, s.subSectId);
      return `<button type="button" class="tb-unit ${isSel ? 'is-selected' : ''} ${errs.length ? 'is-error' : ''}" data-act="select-unit" data-kind="HERO" data-index="${i}" data-tip="${esc(`${sectName(s.sectId)}｜五行${ELEMENT_CN[elName]}｜${snap.realmName || '未定境界'}｜治疗系数 ${roundN(snap.healCoeff, 2)}${daoyun ? `｜副修道韵「${daoyun.daoyunName}」` : ''}${errs.length ? '\n非法：' + errs.join('；') : ''}`)}">
        <span class="tb-el-badge" style="--el:${ELEMENT_COLOR[elName] || ELEMENT_COLOR.none}">${ELEMENT_CN[elName]}</span>
        <span class="tb-unit-main"><span class="tb-unit-name">${esc(s.name || sectName(s.sectId))}</span><span class="tb-unit-meta">${esc(sectName(s.sectId))}${s.subSectId ? ` · 副修${esc(sectName(s.subSectId))}` : ''} · ${esc(snap.realmName || '炼气')}</span>${errs.length ? `<span class="tb-unit-err">✕ ${esc(errs[0])}</span>` : ''}</span>
        <span class="tb-unit-power"><b>${roundN(snap.power?.effectivePower ?? 0, 0)}</b><small>战力</small></span>
      </button>`;
    }).join('');
    const petCards = build.petSlots.map((s, i) => {
      const idx = heroPerSide + i;
      const snap = snapshot.pets[i] || {};
      const uidStr = uid('A', idx);
      const errs = errorsForUnit(uidStr);
      const isSel = selected.kind === 'PET' && selected.index === i;
      const pd = petDef(s.petId) || {};
      const bd = bondDef(s.bondId);
      const bs = bondStatus(bd, s, build.heroSlots[i], build);
      const cs = coopStatus(s.coopId);
      return `<button type="button" class="tb-unit ${isSel ? 'is-selected' : ''} ${errs.length ? 'is-error' : ''}" data-act="select-unit" data-kind="PET" data-index="${i}" data-tip="${esc(`${petName(s.petId)}｜五行${ELEMENT_CN[pd.element]}·${pd.role || ''}｜Lv.${s.level}｜特有被动「${pd.uniquePassive?.name || '无'}」｜羁绊：${bd?.name || '无'}（${bs.reason}）｜协战：${coopDef(s.coopId)?.name || '无'}（${cs.reason}）${errs.length ? '\n非法：' + errs.join('；') : ''}`)}">
        <span class="tb-el-badge" style="--el:${ELEMENT_COLOR[pd.element] || ELEMENT_COLOR.none}">${ELEMENT_CN[pd.element] || '无'}</span>
        <span class="tb-unit-main"><span class="tb-unit-name">${esc(s.name || petName(s.petId))}</span><span class="tb-unit-meta">${esc(pd.role || '')} · Lv.${s.level}${bd && bs.active ? ` · ${esc(bd.name)}` : ''}</span>${errs.length ? `<span class="tb-unit-err">✕ ${esc(errs[0])}</span>` : ''}</span>
        <span class="tb-unit-power"><b>${roundN(snap.power?.effectivePower ?? 0, 0)}</b><small>战力</small></span>
      </button>`;
    }).join('');
    el.roster.innerHTML = `
      <div class="tb-group-head"><span>人物编组</span><small>5 / ${heroPerSide}</small></div>${heroCards}
      <div class="tb-group-head tb-group-pet"><span>灵宠编组</span><small>5 / ${petPerSide}</small></div>${petCards}`;
    el.detailTitle.textContent = selected.kind === 'HERO'
      ? `${uid('A', selected.index)} ${build.heroSlots[selected.index]?.name || ''}`
      : `${uid('A', heroPerSide + selected.index)} ${petName(build.petSlots[selected.index]?.petId)}`;
  }

  // ---------- 渲染：中部详情（人物） ----------
  function errBox(errs) {
    if (!errs.length) return '';
    return `<div class="tb-err-list">${errs.map(e => `<div class="tb-err-line">✕ ${esc(e)}</div>`).join('')}</div>`;
  }
  function sectionHead(title, tag, tip) {
    return `<div class="tb-sec-head"><h3>${esc(title)}</h3><span class="tb-sec-tag">${esc(tag || '')}</span>${tip ? `<span class="tb-info" data-tip="${esc(tip)}">?</span>` : ''}</div>`;
  }
  function renderHeroDetail() {
    const i = selected.index;
    const s = build.heroSlots[i];
    const uidStr = uid('A', i);
    const snap = snapshot.heroes[i] || {};
    const free = heroFree;
    const own = pointTotal(s.points);
    const borrowIn = isObj(s.borrowed) ? num(s.borrowed.points, num(s.borrowed.times, 0) * borrowInGain) : 0;
    const included = !isObj(s.borrowed) || s.borrowed.includedInPoints !== false;
    const allocated = included ? own : own + borrowIn;
    const selfUsed = included ? Math.min(free, own) : own;
    const dy = daoyunDef(s.sectId, s.subSectId);
    const sect = sectDef(s.sectId) || {};

    // 灵脉池：当前角色的注入/借入次数与池总账；可分配额度 = 自有点 + 借入次数 × 2
    const pool = isObj(build.spiritPool) ? build.spiritPool : { deposits: [], borrows: [] };
    const depositTimes = Math.max(0, Math.round(num(asArray(pool.deposits)[i], 0)));
    const borrowTimes = heroBorrowTimes(i);
    const pointCap = heroPointCap(i);
    const totals = poolTotals(build);
    const maxDeposit = Math.min(maxInjectTimes,
      Math.max(0, Math.floor((free - selfUsed + depositTimes * borrowOutCost) / borrowOutCost)));
    const maxBorrow = Math.min(maxBorrowTimes,
      Math.max(0, Math.floor((totals.balance + borrowTimes * borrowInGain) / borrowInGain)));

    // 加点滑块：借入点并入可分配点数，额度随借入次数动态提升
    const pointRows = POINT_KEYS.map((k, idx) => {
      const cn = cnAttrOrder(C)[idx] || POINT_CN[k];
      const v = num(s.points[k], 0);
      const over = own > pointCap || selfUsed > free;
      return `<label class="tb-point-row">
        <span class="tb-point-name">${esc(cn)}</span>
        <input class="tb-point-range" type="range" min="0" max="${pointCap}" step="1" value="${v}" data-act="point" data-kind="HERO" data-index="${i}" data-key="${k}" aria-label="${esc(cn)}属性加点">
        <input class="tb-point-num" type="number" min="0" max="${pointCap}" step="1" value="${v}" data-act="point-num" data-kind="HERO" data-index="${i}" data-key="${k}">
        <span class="tb-point-gain">${esc(asArray(C.attributes?.attributeMeta?.perPoint).find(p => p.attribute === cn)?.desc || '')}</span>
      </label>`;
    }).join('');
    const poolDir = depositTimes > 0 ? 'out' : borrowTimes > 0 ? 'in' : 'none';
    const shownTimes = poolDir === 'none' ? 1 : (poolDir === 'out' ? depositTimes : borrowTimes);
    const realmNow = realms.find(r => allocated >= num(r.minAllocatedPoints, Infinity)) || realms[0] || {};
    const realmRetained = s.realm && s.realm !== realmNow.key;

    // 技能槽
    const skillGroups = ['common', ...sects.filter(x => x.id !== 'common').map(x => x.id)].map(sid => {
      const list = heroSkills.filter(sk => sk.sectId === sid);
      return `<optgroup label="${esc(sectName(sid))}">${list.map(sk => `<option value="${sk.id}">${esc(sk.name)} · ${esc(sk.type)}·${esc(sk.target)} · ${sk.costType === 'mp' ? sk.cost + ' MP' : sk.cost + ' RP'}</option>`).join('')}</optgroup>`;
    }).join('');
    const skillSlots = Array.from({ length: Math.max(heroCarry, asArray(s.skills).length) }, (_, k) => {
      const sid = s.skills[k] || '';
      const def = heroSkillDef(sid);
      return `<div class="tb-skill-row"><span class="tb-skill-idx">${k + 1}</span>
        <select class="tb-select" data-act="hero-skill" data-index="${i}" data-slot="${k}" data-tip="${esc(def ? `${def.desc}${def.perBattleLimit ? `｜每局限 ${def.perBattleLimit} 次` : ''}` : '')}">
          <option value="">— 空槽 —</option>${skillGroups}
        </select>
        <button type="button" class="tb-mini-btn" data-act="hero-skill-clear" data-index="${i}" data-slot="${k}" title="清空该技能槽">清空</button></div>`;
    }).join('');

    // 装备 6 部位
    const equipRows = slotRows.map((sd, r) => {
      const piece = equipRowKey(s.equipment, r) || {};
      const detail = (snap.equipment || []).find(e => e.slot === piece.slot) || {};
      const qd = qualityDef(piece.quality);
      const partOpts = slotRows.map(x => `<option value="${x.slot}" ${x.slot === piece.slot ? 'selected' : ''}>${esc(x.name)}（基础 ${x.mainStatBase}）</option>`).join('');
      const qualOpts = qualityRows.map(q => `<option value="${q.quality}" ${q.quality === piece.quality ? 'selected' : ''}>${esc(q.name)} · ×${q.mainCoef}${qualityUnlocked(q.quality) ? '' : `（未解锁·需声望${q.unlockReputation}）`}</option>`).join('');
      const setOpts = `<option value="">无套装</option>` + sets.map(set => `<option value="${set.id}" ${set.id === piece.setId ? 'selected' : ''}>${esc(set.name)}${set.category === 'secret' ? '（秘境限定）' : ''}</option>`).join('');
      const affixText = asArray(detail.affixes).length
        ? asArray(detail.affixes).map(a => `${getStatLabel(a.stat)} +${a.value}（${esc(a.formula || '')}）`).join('；')
        : '凡品无副词条';
      return `<div class="tb-equip-row">
        <select class="tb-select tb-sel-part" data-act="equip-part" data-index="${i}" data-row="${r}" aria-label="装备部位">${partOpts}</select>
        <select class="tb-select tb-sel-qual ${qualityUnlocked(piece.quality) ? '' : 'is-illegal'}" data-act="equip-quality" data-index="${i}" data-row="${r}" aria-label="装备品质">${qualOpts}</select>
        <select class="tb-select tb-sel-set" data-act="equip-set" data-index="${i}" data-row="${r}" aria-label="装备套装">${setOpts}</select>
        <span class="tb-equip-score" data-tip="${esc(`主属性 = ${detail.mainFormula || ''} = ${detail.mainValue ?? piece.mainValue}；评分 = ${detail.scoreFormula || ''} = ${detail.score ?? 0}；副词条：${affixText}`)}">主 ${detail.mainValue ?? piece.mainValue} · 评 ${detail.score ?? 0}</span>
        <button type="button" class="tb-btn tb-btn-sm" data-act="reforge-open" data-index="${i}" data-row="${r}" data-tip="${esc(`淬炼重铸副词条（可锁 1 条）。价格 20 × 品质系数${num(qd.mainCoef, 1)}（锁 1 条 +10），预览确认后才扣声望。`)}">淬炼</button>
      </div>`;
    }).join('');
    const activeSets = asArray(snap.activeSets).map(t => `<span class="tb-chip">${esc(t.name)} ${t.tier}件：${esc(t.powerBonus ? signedPct(t.powerBonus) : '')} ${esc(t.effects?.desc || '')}</span>`).join('');

    // 法宝
    const artifactOpts = `<option value="">未佩戴法宝</option>` + artifacts.map(a => `<option value="${a.id}">${esc(a.name)} · 评分 ${typeof D.computeArtifactScore === 'function' ? D.computeArtifactScore(a.id, C) : ''}</option>`).join('');
    const artDef = artifactDef(s.artifactId);

    // 药瓶
    const potionCounts = {};
    asArray(build.potions).forEach(p => { potionCounts[p] = num(potionCounts[p], 0) + 1; });
    const potionRows = potions.map(p => `<div class="tb-potion-row">
      <div><b>${esc(p.name)}</b><div class="tb-sub">${esc(p.effect)}</div></div>
      <div class="tb-stepper"><button type="button" class="tb-mini-btn" data-act="potion-dec" data-id="${p.id}" aria-label="减少${esc(p.name)}">−</button><b>${num(potionCounts[p.id], 0)}</b><button type="button" class="tb-mini-btn" data-act="potion-inc" data-id="${p.id}" aria-label="增加${esc(p.name)}">＋</button></div>
    </div>`).join('');

    return `
      <div class="tb-sec" data-field="identity">
        ${sectionHead('身份与境界', '3.2 / 3.3', '主修门派决定五行与技能；副修道韵改写主修核心机制，代价为主修招牌基础值 −15%（同源取最高不叠乘）')}
        ${errBox(fieldErrors(uidStr, ['门派', '境界', '人物配置']))}
        <div class="tb-form-grid">
          <label>人物名 <input class="tb-input" type="text" value="${esc(s.name || '')}" data-act="hero-name" data-index="${i}" maxlength="16"></label>
          <label>主修门派 <select class="tb-select" data-act="hero-sect" data-index="${i}" data-tip="${esc(`${sect.desc || ''}｜五行${ELEMENT_CN[sect.element] || '无'}｜异常${sect.weakness?.anomaly || '无'}`)}">${sects.filter(x => x.id !== 'common').map(x => `<option value="${x.id}" ${x.id === s.sectId ? 'selected' : ''}>${esc(x.name)} · ${ELEMENT_CN[x.element]}</option>`).join('')}</select></label>
          <label>副修道韵 <select class="tb-select" data-act="hero-subsect" data-index="${i}" data-tip="${esc(dy ? dy.desc : '无副修：主修招牌机制不削弱；副修不提供新技能，改写主修核心机制')}"><option value="">无副修（不削弱）</option>${sects.filter(x => x.id !== 'common' && x.id !== s.sectId).map(x => `<option value="${x.id}" ${x.id === s.subSectId ? 'selected' : ''}>${esc(x.name)} · ${esc(daoyunDef(s.sectId, x.id)?.daoyunName || '')}</option>`).join('')}</select></label>
          <label>原境界 <select class="tb-select" data-act="hero-realm" data-index="${i}" data-tip="注入灵脉池导致掉境界时保留原境界被动与战力加成系数（R6）；境界按已分配（含借入）点数每满 ${C.attributes?.realmConfig?.stepPoints ?? 10} 点实时判定，最高 ${realms[realms.length - 1]?.name || '大乘'}（${realms[realms.length - 1]?.minAllocatedPoints ?? heroFree + maxBorrowTimes * borrowInGain} 点）">${realms.map(r => `<option value="${r.key}" ${r.key === s.realm ? 'selected' : ''}>${esc(r.name)}（≥${r.minAllocatedPoints}点 · ${signedPct(r.powerCoef)}）</option>`).join('')}</select></label>
        </div>
        <div class="tb-daoyun-box">
          <div class="tb-daoyun-line"><span>主修招牌</span><b>${esc(sect.signatureMechanic || sect.passive?.name || '—')}</b></div>
          <div class="tb-daoyun-line"><span>门派被动</span><span>${esc(sect.passive?.name || '—')}：${esc(sect.passive?.desc || '')}</span></div>
          ${dy ? `<div class="tb-daoyun-line tb-nerf"><span>道韵「${esc(dy.daoyunName)}」</span><span>削弱前 ${esc(dy.nerf?.beforeText || '')} → <b>削弱后 ${esc(dy.nerf?.afterText || '')}</b>（${signedPct(dy.nerf?.rate || -0.15)}，仅削主修招牌基础值，不削道韵本身）</span></div>
          <div class="tb-daoyun-desc">${esc(dy.desc || '')}</div>` : '<div class="tb-daoyun-desc">未选副修：主修招牌维持原值，无 −15% 代价。</div>'}
        </div>
      </div>

      <div class="tb-sec" data-field="points">
        ${sectionHead('加点与灵脉池', `已分配 ${allocated} / ${pointCap}`, `每角色 ${free} 点自有点，可分配点数 = 自有点 + 借入点数（随借入次数动态提升，无独立上限；最多借入 ${maxBorrowTimes} 次 × ${borrowInGain} 点 = ${maxBorrowTimes * borrowInGain} 点）；每满 ${C.attributes?.realmConfig?.stepPoints ?? 10} 点触发境界（共 ${realms.length} 境）；未分配自有点可注入${esc(poolName)}（−${borrowOutCost} → 池 +${borrowInGain}，蒸发 ${borrowOutCost - borrowInGain} 点，≤ ${maxInjectTimes} 次），也可从池借入（−${borrowInGain} → +${borrowInGain} 可分配点）`)}
        ${errBox(fieldErrors(uidStr, ['点数', '加点', '借', '境界', '灵脉池']))}
        <div class="tb-point-head"><span>力 / 灵 / 体 / 敏 / 耐</span><span class="${selfUsed > free || allocated > pointCap ? 'tb-bad' : ''}">自有点 ${selfUsed}/${free} · 借入 ${borrowIn}（${borrowTimes}/${maxBorrowTimes} 次） · 可分配 ${allocated}/${pointCap}</span></div>
        <div class="tb-points">${pointRows}</div>
        <div class="tb-row-actions">
          <button type="button" class="tb-btn tb-btn-sm" data-act="apply-recommended" data-kind="HERO" data-index="${i}">套用推荐加点</button>
          <button type="button" class="tb-btn tb-btn-sm" data-act="reset-points" data-kind="HERO" data-index="${i}">一键重置</button>
          <span class="tb-sub">当前境界：${esc(snap.realmName || '未触发')}（被动 ${esc(snap.passive?.name || '无')}）${realmRetained ? ' · 注入掉境界保留原境界' : ''}</span>
        </div>
        <div class="tb-borrow">
          <div class="tb-sub tb-pool-stat">${esc(poolName)}：可用 <b>${totals.balance}</b> 点（累计注入 ${totals.supply} / 借出 ${totals.used} / 蒸发 ${totals.evaporated} 点）｜本角色已注入 ${depositTimes} 次 / 借入 ${borrowTimes} 次，最多可注入 ${maxDeposit} 次、借入 ${maxBorrow} 次</div>
          <label>操作 <select class="tb-select" data-act="borrow-dir" data-index="${i}">
            <option value="none" ${poolDir === 'none' ? 'selected' : ''}>不参与</option>
            <option value="out" ${poolDir === 'out' ? 'selected' : ''}>注入${esc(poolName)}（−${borrowOutCost} 自有点 → 池 +${borrowInGain}）</option>
            <option value="in" ${poolDir === 'in' ? 'selected' : ''}>从${esc(poolName)}借入（池 −${borrowInGain} → +${borrowInGain}）</option>
          </select></label>
          <label>次数 <input class="tb-input tb-input-xs" type="number" min="1" max="${maxBorrowTimes}" value="${shownTimes}" data-act="borrow-times" data-index="${i}" ${poolDir === 'none' ? 'disabled' : ''}></label>
          <button type="button" class="tb-btn tb-btn-sm" data-act="borrow-apply" data-index="${i}">应用</button>
          <div class="tb-sub tb-borrow-note">规则：注入 ≤ ${maxInjectTimes} 次，每次消耗未分配自有点 ${borrowOutCost} 点、池得 ${borrowInGain} 点（蒸发 ${borrowOutCost - borrowInGain} 点）；借入 ≤ ${maxBorrowTimes} 次，每次池 −${borrowInGain} 点、借入方可分配额度 +${borrowInGain} 点（最多 +${maxBorrowTimes * borrowInGain} 点）；可分配点数 = ${free} 自有点 + 借入点数，由借入次数与池内余额限制（池不可透支）；借入点直接计入五维加点与属性派生，境界按已分配（含借入）点数每满 ${C.attributes?.realmConfig?.stepPoints ?? 10} 点实时判定（至 ${realms[realms.length - 1]?.name || '大乘'}），注入掉境界保留原境界被动与战力系数（R6）。</div>
        </div>
      </div>

      <div class="tb-sec" data-field="skills">
        ${sectionHead('技能槽', `${asArray(s.skills).length} / ${heroCarry}`, '人物技能池 31 个（通用调息 1 + 五门派各 6），每角色携带 4 个；大招需 100 RP；技能数量/类别/重复非法将阻断开始')}
        ${errBox(fieldErrors(uidStr, ['技能']))}
        <div class="tb-skills">${skillSlots}</div>
      </div>

      <div class="tb-sec" data-field="equipment">
        ${sectionHead('装备 6 部位 · 品质 · 淬炼', `装备评分 ${snap.equipmentScore || 0}`, '6 部位唯一；主属性 = max(1, round(基础 × 品质系数))；副词条 = max(1, round(AFFIX_BASE × 品质系数 × rand(0.85,1.15)))；评分 = 主属性 + Σ副词条 × 0.6')}
        ${errBox(fieldErrors(uidStr, ['装备', '品质', '副词条', '部位', '声望']))}
        <div class="tb-equip">${equipRows}</div>
        <div class="tb-chip-row">${activeSets || '<span class="tb-sub">未激活套装（2 / 4 / 6 件触发，取最高档，通用与秘境独立结算）</span>'}</div>
      </div>

      <div class="tb-sec" data-field="artifact">
        ${sectionHead('法宝', `评分 ${snap.artifactScore || 0}`, artDef ? `${artDef.desc}｜评分 S = Σattr×1.0 + V_effect + Σk_j + R_base（仙品 +23）` : '每角色 1 个，默认被动触发不占回合')}
        ${errBox(fieldErrors(uidStr, ['法宝']))}
        <select class="tb-select" data-act="hero-artifact" data-index="${i}">${artifactOpts}</select>
        ${artDef ? `<div class="tb-sub tb-artifact-desc">${esc(artDef.trigger || artDef.desc)}</div>` : ''}
      </div>

      <div class="tb-sec" data-field="potions">
        ${sectionHead('药瓶配额', `共 ${asArray(build.potions).length} / 4 瓶`, '每队 4 瓶（回元丹×1／清浊散×2／怒焰丹×1），每瓶每局 1 次，消耗 1 次行动；药瓶不进入声望数值体系')}
        ${errBox(validation.errors.filter(e => e.includes('药瓶')))}
        <div class="tb-potions">${potionRows}</div>
      </div>`;
  }

  // ---------- 渲染：中部详情（灵宠） ----------
  function renderPetDetail() {
    const i = selected.index;
    const s = build.petSlots[i];
    const uidStr = uid('A', heroPerSide + i);
    const snap = snapshot.pets[i] || {};
    const pd = petDef(s.petId) || {};
    const owner = build.heroSlots[i] || {};
    const petFreeNow = petFree;
    const own = pointTotal(s.points);
    const pointRows = POINT_KEYS.map((k, idx) => {
      const cn = cnAttrOrder(C)[idx] || POINT_CN[k];
      const v = num(s.points[k], 0);
      return `<label class="tb-point-row"><span class="tb-point-name">${esc(cn)}</span>
        <input class="tb-point-range" type="range" min="0" max="${petFreeNow + 10}" step="1" value="${v}" data-act="point" data-kind="PET" data-index="${i}" data-key="${k}">
        <input class="tb-point-num" type="number" min="0" max="${petFreeNow + 10}" step="1" value="${v}" data-act="point-num" data-kind="PET" data-index="${i}" data-key="${k}">
        <span class="tb-point-gain">${cn === '灵' ? '灵只提供 +2 法攻，不提供 MP' : esc(asArray(C.attributes?.attributeMeta?.perPoint).find(p => p.attribute === cn)?.desc || '')}</span></label>`;
    }).join('');
    const petSkillGroups = ['common', 'metal', 'wood', 'water', 'fire', 'earth'].map(el => {
      const list = petSkills.filter(sk => sk.sectOrElement === el);
      const label = el === 'common' ? '通用' : ELEMENT_CN[el];
      return `<optgroup label="${label}">${list.map(sk => `<option value="${sk.id}">${esc(sk.name)} · ${esc(sk.type)}${sk.isPassive ? '（被动常驻）' : ` · ${sk.cost}灵力`}</option>`).join('')}</optgroup>`;
    }).join('');
    const skillSlots = Array.from({ length: Math.max(petCarry, asArray(s.skills).length) }, (_, k) => {
      const sid = s.skills[k] || '';
      const def = petSkillDef(sid);
      const pass = def?.isPassive ? '<span class="tb-passive-tag">被动</span>' : '';
      return `<div class="tb-skill-row"><span class="tb-skill-idx">${k + 1}</span>
        <select class="tb-select" data-act="pet-skill" data-index="${i}" data-slot="${k}" data-tip="${esc(def ? `${def.desc}${def.perBattleLimit ? `｜每场限 ${def.perBattleLimit} 次` : ''}` : '')}">
          <option value="">— 空槽 —</option>${petSkillGroups}
        </select>${pass}
        <button type="button" class="tb-mini-btn" data-act="pet-skill-clear" data-index="${i}" data-slot="${k}">清空</button></div>`;
    }).join('');

    const upgradePrices = asArray(C.economy?.reputationPrices?.petLevelUp?.prices);
    let levelCost = 0;
    for (let lv = 1; lv < num(s.level, 1); lv += 1) levelCost += num(upgradePrices.find(p => num(p.from) === lv)?.price, 0);
    const levelOpts = Array.from({ length: clamp(num(C.attributes?.pointGain?.petLevelCap, 5), 1, 5) }, (_, k) => k + 1)
      .map(lv => `<option value="${lv}" ${lv === s.level ? 'selected' : ''}>Lv.${lv}${lv > 1 ? `（累计声望 ${upgradePrices.filter(p => num(p.from) < lv).reduce((a, p) => a + num(p.price), 0)}）` : ''}</option>`).join('');

    // 羁绊列表（全部 9 条，置灰标注原因）
    const bondItems = bonds.map(bd => {
      const st = bondStatus(bd, s, owner, build);
      const selectedBond = asArray(s.bondIds).includes(bd.id);
      const cls = st.active ? 'is-active' : (st.level === 'grey' || st.level === 'forbidden' ? 'is-grey' : '');
      return `<button type="button" class="tb-bond-chip ${cls} ${selectedBond ? 'is-picked' : ''}" data-act="pet-bond" data-index="${i}" data-bond="${bd.id}" data-tip="${esc(`${bd.name}（${bd.type}）｜${bd.desc}\n判定：${st.reason}\n${priorityTip()}`)}">
        <span>${esc(bd.name)}</span><small>${esc(st.reason)}</small></button>`;
    }).join('');
    const extraBond = asArray(s.bondIds).length > 1
      ? `<button type="button" class="tb-btn tb-btn-sm" data-act="bond-clear-extra" data-index="${i}">移除额外羁绊（当前 ${asArray(s.bondIds).length} 条）</button>`
      : `<button type="button" class="tb-btn tb-btn-sm" data-act="bond-add-extra" data-index="${i}">追加第 2 羁绊（演示 1+1 上限）</button>`;
    const coopItems = coops.map(cd => {
      const st = coopStatus(cd.id);
      return `<button type="button" class="tb-bond-chip ${st.active ? 'is-active' : 'is-grey'} ${asArray(s.coopIds).includes(cd.id) ? 'is-picked' : ''}" data-act="pet-coop" data-index="${i}" data-coop="${cd.id}" data-tip="${esc(`${cd.name}｜${cd.desc}\n判定：${st.reason}\n${priorityTip()}`)}">
        <span>${esc(cd.name)}</span><small>${esc(st.reason)}</small></button>`;
    }).join('');
    const forbiddenChip = `<div class="tb-bond-chip is-forbidden" data-tip="${esc('亡语联动｜已全面禁用，任何场合均不触发亡语，不得列入协战体系选择。\n' + priorityTip())}"><span>亡语联动</span><small>已禁用：任何场合均不触发亡语</small></div>`;

    return `
      <div class="tb-sec" data-field="identity">
        ${sectionHead('灵宠品种', `Lv.${s.level} / 5`, '属性 = 品种基础 + 两段差异化成长（1–3/4–5 级，逐回合取整）+ 30 点自由加点；升级不增加加点')}
        ${errBox(fieldErrors(uidStr, ['灵宠配置']))}
        <div class="tb-form-grid">
          <label>灵宠名 <input class="tb-input" type="text" value="${esc(s.name || '')}" data-act="pet-name" data-index="${i}" maxlength="16"></label>
          <label>品种 <select class="tb-select" data-act="pet-breed" data-index="${i}" data-tip="${esc(pd.desc || '')}">${pets.map(p => `<option value="${p.id}" ${p.id === s.petId ? 'selected' : ''}>${esc(p.name)} · ${ELEMENT_CN[p.element]}·${esc(p.role)}</option>`).join('')}</select></label>
          <label>等级 <select class="tb-select" data-act="pet-level" data-index="${i}" data-tip="升级价格 40/80/140/220 声望；累计 ${levelCost} 声望；不增加 30 点加点">${levelOpts}</select></label>
          <div class="tb-readonly">五行 <b style="color:${ELEMENT_COLOR[pd.element] || ELEMENT_COLOR.none}">${ELEMENT_CN[pd.element] || '无'}</b> · ${esc(pd.role || '')}</div>
        </div>
        <div class="tb-daoyun-box"><div class="tb-daoyun-line"><span>特有被动「${esc(pd.uniquePassive?.name || '无')}」</span><span>${esc(pd.uniquePassive?.desc || '')}</span></div>
        <div class="tb-daoyun-desc">自动生效、不可更换、不占 5 技能槽、不受 1 羁绊 + 1 协战上限约束；同类效果取最高不叠乘。${esc(pd.growthCurve || '')}｜推荐：${esc(pd.recommendedPointsText || '')}</div></div>
      </div>

      <div class="tb-sec" data-field="points">
        ${sectionHead('加点', `${own} / ${petFreeNow}`, '30 点自由加点；灵只提供 +2 法攻，不提供 MP；灵宠不设 MP，用灵力（初始 3 / 上限 5 / 每回合 +1）')}
        ${errBox(fieldErrors(uidStr, ['点数', '加点']))}
        <div class="tb-points">${pointRows}</div>
        <div class="tb-row-actions">
          <button type="button" class="tb-btn tb-btn-sm" data-act="apply-recommended" data-kind="PET" data-index="${i}">套用推荐加点</button>
          <button type="button" class="tb-btn tb-btn-sm" data-act="reset-points" data-kind="PET" data-index="${i}">一键重置</button>
          <span class="tb-sub">主人：A${i} ${esc(owner.name || sectName(owner.sectId))} · 副修 ${owner.subSectId ? esc(sectName(owner.subSectId)) : '无'}</span>
        </div>
      </div>

      <div class="tb-sec" data-field="skills">
        ${sectionHead('灵宠技能槽', `${asArray(s.skills).length} / ${petCarry}`, '灵宠技能池 50 个（通用 10 + 五系各 8），每只携带 5 个；被动技能占携带槽、战斗中常驻生效、不主动释放')}
        ${errBox(fieldErrors(uidStr, ['技能']))}
        <div class="tb-skills">${skillSlots}</div>
      </div>

      <div class="tb-sec" data-field="bonds">
        ${sectionHead('羁绊与协战', '1 羁绊 + 1 协战', priorityTip())}
        ${errBox(fieldErrors(uidStr, ['羁绊', '协战']))}
        <div class="tb-bond-status">当前羁绊：${bondDef(s.bondId) ? `${esc(bondDef(s.bondId).name)}（${esc(bondStatus(bondDef(s.bondId), s, owner, build).reason)}）` : '无'}｜协战：${coopDef(s.coopId) ? `${esc(coopDef(s.coopId).name)}（${esc(coopStatus(s.coopId).reason)}）` : '无'}</div>
        <div class="tb-bond-grid">${bondItems}</div>
        <div class="tb-sub tb-tip-note">悬浮任一羁绊/协战查看 3.4 优先级判定链；置灰项不生效且不报错。</div>
        <div class="tb-row-actions">${extraBond}</div>
        <div class="tb-bond-grid tb-coop-grid">${coopItems}${forbiddenChip}</div>
      </div>`;
  }

  function setSelectValues(container) {
    container.querySelectorAll('select[data-act]').forEach(sel => {
      const i = num(sel.dataset.index, 0);
      const k = num(sel.dataset.slot, -1);
      const act = sel.dataset.act;
      let want = '';
      if (act === 'hero-skill') want = build.heroSlots[i]?.skills[k] || '';
      else if (act === 'pet-skill') want = build.petSlots[i]?.skills[k] || '';
      else if (act === 'hero-name') want = build.heroSlots[i]?.name || '';
      if (want) sel.value = want;
    });
  }
  function renderDetail() {
    el.detail.innerHTML = selected.kind === 'HERO' ? renderHeroDetail() : renderPetDetail();
    setSelectValues(el.detail);
  }

  // ---------- 渲染：右侧公示栏 ----------
  function renderPublic() {
    const idx = selected.index;
    const isHero = selected.kind === 'HERO';
    const uidStr = uid('A', isHero ? idx : heroPerSide + idx);
    const snap = isHero ? snapshot.heroes[idx] || {} : snapshot.pets[idx] || {};
    const derivation = asArray(C.attributes?.derivation);
    const statRows = isHero
      ? derivation.map(r => {
        const v = num(snap[r.key], 0);
        const base = num(snap.base?.[r.key], 0);
        const setPart = num(snap.setStats?.[r.key], 0);
        return `<div class="tb-pub-row" data-tip="${esc(`${r.desc}（${r.source || SOURCE_CN}）｜基础派生 ${base}${setPart ? ` + 境界/套装加成 ${roundN(setPart, 2)}` : ''} = 最终 ${roundN(v, 2)}`)}">
          <span>${esc(r.name)}</span><span class="tb-pub-formula">${esc(r.formula)}</span><b>${roundN(v, 2)}${setPart ? ` <small>(+${roundN(setPart, 2)})</small>` : ''}</b></div>`;
      }).join('')
      : [
        ['maxHp', '气血', '品种基础 × 两段成长 + 体 × 16'],
        ['atkPhys', '物攻', '品种基础 × 两段成长 + 力 × 2'],
        ['atkMag', '法攻', '品种基础 × 两段成长 + 灵 × 2'],
        ['defPhys', '物防', '品种基础 × 两段成长 + 耐 × 1.6 + 体 × 0.3'],
        ['defMag', '法防', '品种基础 × 两段成长 + 耐 × 1.2 + 体 × 0.3'],
        ['speed', '速度', '品种基础 × 两段成长 + 敏 × 1.5']
      ].map(([k, name, formula]) => `<div class="tb-pub-row" data-tip="${esc(`${name} = ${formula}（3.4）｜基础 ${snap.base?.[k] ?? 0} + 加点收益`)}"><span>${name}</span><span class="tb-pub-formula">${esc(formula)}</span><b>${roundN(snap[k], 0)}</b></div>`).join('');

    const healBase = num(C.attributes?.healCoeff?.base, 1);
    const healPer = num(C.attributes?.healCoeff?.perSpirit, 0.02);
    const spiritUsed = num(snap.points?.ling, 0);
    const healCoeff = num(snap.healCoeff, 1);
    const healLine = `<div class="tb-heal-box" data-tip="${esc(`治疗系数 = ${healBase} + 灵（借用修为后有效分配点数）× ${healPer} + 套装治疗系数加成；回春/护盾按此系数结算；复苏固定 ${pct(num(C.constants?.downed?.reviveTarget?.reviveSkillPct, 0.5), 0)} 不受系数影响（3.1 / 4.7）`)}">
      <div><span>治疗系数</span><b>${roundN(healCoeff, 3)}</b><small> = ${healBase} + ${spiritUsed} × ${healPer}${healCoeff > healBase + spiritUsed * healPer + 1e-6 ? ' + 套装' : ''}</small></div>
      <div class="tb-sub">预估每回合治疗 ${isHero ? roundN(snap.estimatedHealPerRound, 1) : '灵宠按治疗技能 × 系数'}；<b>复苏固定 ${pct(num(C.constants?.downed?.reviveTarget?.reviveSkillPct, 0.5), 0)}</b>，不受治疗系数影响（每角色每局 ${num(C.constants?.downed?.reviveTarget?.reviveMaxPerHeroPerBattle, 2)} 次）</div>
    </div>`;

    // 主副修道韵削弱前后
    const hs = isHero ? build.heroSlots[idx] : build.heroSlots[Math.min(idx, build.heroSlots.length - 1)];
    const mainSect = sectDef(hs?.sectId) || {};
    const dy = daoyunDef(hs?.sectId, hs?.subSectId);
    const daoyunHtml = `<div class="tb-pub-sub">主副修道韵（3.3 / Q1 / B.1）</div>
      <div class="tb-daoyun-pub"><div>主修 <b>${esc(mainSect.name || '')}</b> · ${esc(mainSect.signatureMechanic || '')}</div>
      <div>副修 <b>${hs?.subSectId ? esc(sectName(hs.subSectId)) : '无'}</b>${dy ? ` · 道韵「${esc(dy.daoyunName)}」` : ''}</div>
      ${dy ? `<div class="tb-nerf">削弱前：${esc(dy.nerf?.beforeText || '')}<br>削弱后：<b>${esc(dy.nerf?.afterText || '')}</b>（${signedPct(dy.nerf?.rate || -0.15)}，仅主修招牌基础值；同源取最高不叠乘；不削道韵本身）</div>
      <div class="tb-sub">${esc(dy.desc || '')}</div>` : '<div class="tb-sub">未选副修：主修招牌不削弱，无道韵改写。</div>'}</div>`;

    // 战力 breakdown
    const rows = asArray(snapshot.breakdown);
    const breakdownRows = rows.map(r => `<div class="tb-bd-row tb-bd-${esc(r.group || 'power')}" data-tip="${esc(`${r.name}｜${r.formula || ''}｜${r.unitId ? `单位 ${r.unitId}` : '全队'}｜来源 ${SOURCE_CN}`)}">
      <span class="tb-bd-name">${r.unitId ? `<em>${esc(r.unitId)}</em>` : ''}${esc(r.name)}</span>
      <span class="tb-bd-formula">${esc(r.formula || '')}</span>
      <b>${roundN(r.value, 2)}</b></div>`).join('');
    const bonusList = asArray(snapshot.bonusCoefs);
    const bonusHtml = bonusList.map(b => `<span class="tb-chip">${esc(b.unitId ? `${b.unitId} ` : '')}${esc(b.source)} ${signedPct(b.value)}</span>`).join('');

    // 校验面板
    const errHtml = validation.errors.length
      ? validation.errors.map(e => `<div class="tb-err-line">✕ ${esc(e)}</div>`).join('')
      : '<div class="tb-ok-line">✓ 构筑校验通过（技能数量/类别、加点、借点、品质解锁、部位唯一、1+1 上限、亡语联动禁用均合规）</div>';
    const warnHtml = validation.warnings.slice(0, 8).map(w => `<div class="tb-warn-line">! ${esc(w)}</div>`).join('');
    const switchHtml = switchBlockErrors.length
      ? `<div class="tb-err-list"><div class="tb-sec-tag tb-bad">预设切换被阻断</div>${switchBlockErrors.map(e => `<div class="tb-err-line">✕ ${esc(e)}</div>`).join('')}</div>`
      : '';

    // 五行链
    const fe = C.constants?.fiveElements || {};
    const invert = Boolean(C.constants?.flags?.invertFiveElements);
    const fiveLine = `${esc(fe.chainName || '金→木→土→水→火→金')}：克制 ×${fe.advantage ?? 1.25} / 被克 ×${fe.disadvantage ?? 0.8} / 无关 ×${fe.neutral ?? 1}${invert ? '（本周周常反转生效）' : ''}`;

    el.pub.innerHTML = `
      <div class="tb-summary ${validation.valid ? '' : 'is-invalid'}">
        <div><span>队伍显示战力</span><b id="tb-power">${roundN(snapshot.power, 0)}</b></div>
        <div><span>有效战力</span><b class="tb-gold" id="tb-eff-power">${roundN(snapshot.effectivePower, 0)}</b></div>
        <div><span>加成系数</span><b>${signedPct(snapshot.bonusApplied || 0)}</b><small> / 上限 ${signedPct(snapshot.bonusCap || 0.5)}</small></div>
        <div><span>构筑校验</span><b class="${validation.valid ? 'tb-jade' : 'tb-bad'}">${validation.valid ? '合法' : `${validation.errors.length} 项非法`}</b></div>
      </div>
      ${errHtml ? `<div class="tb-pub-sub">校验结果 · 非法项阻断开始</div><div class="tb-err-list">${errHtml}${warnHtml}${switchHtml}</div>` : `<div class="tb-pub-sub">校验结果</div><div class="tb-ok-line">✓ 构筑校验通过</div>${warnHtml ? `<div class="tb-err-list">${warnHtml}</div>` : ''}${switchHtml}`}
      <div class="tb-pub-sub">派生属性七项 · ${esc(uidStr)} ${esc(snap.name || '')}</div>
      <div class="tb-pub-box">${statRows}${healLine}</div>
      ${daoyunHtml}
      <div class="tb-pub-sub">战力 / 有效战力逐项 breakdown（3.6 / R3）<button type="button" class="tb-btn tb-btn-sm" data-act="formula">全部公式</button></div>
      <div class="tb-pub-box tb-breakdown">${breakdownRows || '<div class="tb-sub">暂无数据</div>'}</div>
      <div class="tb-pub-sub">加成系数来源（上限 +${pct(snapshot.bonusCap || 0.5)}）</div>
      <div class="tb-chip-row">${bonusHtml || '<span class="tb-sub">无加成来源</span>'}</div>
      <div class="tb-pub-sub">五行克制链与判定基准</div>
      <div class="tb-pub-box tb-sub">${fiveLine}<br>伤害十步：${esc(asArray(C.constants?.combat?.calcDamageSteps).join('；').slice(0, 320))}…<br>暴击 ${pct(C.constants?.combat?.critRate)} / ×${C.constants?.combat?.critMult}；闪避 ${pct(C.constants?.combat?.dodge)}；浮动 ±${pct(C.constants?.combat?.variance)}；防御分母 ${C.constants?.combat?.baseDenominator}；附着钳制 ${asArray(C.constants?.combat?.statusAttachClamp).map(x => pct(x)).join('～')}</div>`;
  }

  // ---------- 渲染：底部 ----------
  function renderBottom() {
    const valid = validation.valid;
    const btn = (act, label, modeVal, tip) => `<button type="button" class="tb-start-btn ${act === 'start-solo' ? 'tb-primary' : ''}" data-act="${act}" data-mode="${modeVal}" ${valid ? '' : 'aria-disabled="true"'} data-tip="${esc(tip)}">${esc(label)}</button>`;
    el.bottom.innerHTML = `
      <div class="tb-bottom-info"><span class="${valid ? 'tb-jade' : 'tb-bad'}">${valid ? '● 构筑合法' : `● ${validation.errors.length} 项非法 · 已阻断开战`}</span><span class="tb-sub">显示战力 ${roundN(snapshot.power, 0)} → 有效战力 ${roundN(snapshot.effectivePower, 0)}</span></div>
      <div class="tb-bottom-actions">
        ${btn('start-solo', '开始单人擂台', 'solo', '按当前构筑校验后进入单人 AI 擂台')}
        ${btn('start-solo', 'PVP 匹配', 'pvp', '提交合法构筑进入 PVP 队列，服务端模板裁定资产')}
        ${btn('start-solo', '云墟秘境', 'secret', '5 层独立 PVE 闯关，产出秘境专属套装')}
        ${btn('start-solo', '灵波动荡', 'wave', '每周三条灵波公示，娱乐模式不计段位')}
        ${btn('start-solo', 'PVP 征召', 'draft', 'BP 制：双方轮流禁用 1 门派，再依次选 5 名角色')}
      </div>`;
  }

  function renderAll() {
    if (destroyed) return;
    if (el.tip) el.tip.hidden = true;
    renderTop();
    renderRoster();
    renderDetail();
    renderPublic();
    renderBottom();
    if (modal) renderModal();
  }
  function recalcAndPaint({ full = false } = {}) {
    recalc();
    if (full) { renderAll(); return; }
    renderRoster();
    renderPublic();
    renderBottom();
    // 仅更新详情中的点数统计与派生块，保留滑块 DOM 以免拖动中断
    const s = selected.kind === 'HERO' ? build.heroSlots[selected.index] : build.petSlots[selected.index];
    const cap = selected.kind === 'HERO' ? heroFree : petFree;
    const own = pointTotal(s.points);
    const head = el.detail.querySelector('.tb-point-head');
    if (head) {
      const span = head.querySelector('span:last-child');
      const borrowIn = selected.kind === 'HERO' && isObj(s.borrowed) ? num(s.borrowed.points, num(s.borrowed.times, 0) * borrowInGain) : 0;
      const included = !isObj(s.borrowed) || s.borrowed.includedInPoints !== false;
      const selfUsed = selected.kind === 'HERO' ? (included ? Math.min(cap, own) : own) : own;
      const totalAlloc = selected.kind === 'HERO' ? (included ? own : own + borrowIn) : own;
      const limitCap = selected.kind === 'HERO' ? heroPointCap(selected.index) : cap;
      if (span) {
        span.className = selfUsed > cap || totalAlloc > limitCap ? 'tb-bad' : '';
        span.textContent = `自有点 ${selfUsed}/${cap} · 借入 ${borrowIn}（${heroBorrowTimes(selected.index)}/${maxBorrowTimes} 次） · 可分配 ${totalAlloc}/${limitCap}`;
      }
    }
    const errBoxes = el.detail.querySelectorAll('[data-field="points"] .tb-err-list');
    const unitIdStr = uid('A', selected.kind === 'HERO' ? selected.index : heroPerSide + selected.index);
    const pErrs = fieldErrors(unitIdStr, ['点数', '加点', '借', '境界', '灵脉池']);
    if (errBoxes.length) errBoxes[0].outerHTML = errBox(pErrs);
    else if (pErrs.length) {
      const sec = el.detail.querySelector('[data-field="points"]');
      if (sec) sec.insertAdjacentHTML('afterbegin', errBox(pErrs));
    }
    const equipLabel = el.detail.querySelector('[data-field="equipment"] .tb-sec-tag');
    if (equipLabel && selected.kind === 'HERO') equipLabel.textContent = `装备评分 ${snapshot.heroes[selected.index]?.equipmentScore || 0}`;
    const skillsLabel = el.detail.querySelector('[data-field="skills"] .tb-sec-tag');
    if (skillsLabel) skillsLabel.textContent = `${asArray(s.skills).length} / ${selected.kind === 'HERO' ? heroCarry : petCarry}`;
  }

  // ---------- 弹窗：公式总览 / 导入导出 / 淬炼 ----------
  function formulaContent(tab) {
    const combat = C.constants?.combat || {};
    const fe = C.constants?.fiveElements || {};
    const rp = C.constants?.rp || {};
    const downed = C.constants?.downed || {};
    const sec = (title, body, src = '') => `<div class="tb-doc-sec"><h4>${esc(title)} ${src ? `<small>${esc(src)}</small>` : ''}</h4>${body}</div>`;
    const lines = arr => `<ul>${asArray(arr).map(x => `<li>${esc(typeof x === 'string' ? x : (x.desc || x.formula || JSON.stringify(x)))}</li>`).join('')}</ul>`;
    const all = [];
    all.push(sec('3.1 属性派生七式与治疗系数',
      lines([...asArray(C.attributes?.derivation).map(r => r.desc),
        `治疗系数 = ${C.attributes?.healCoeff?.base ?? 1} + 灵（借入后有效点数）× ${C.attributes?.healCoeff?.perSpirit ?? 0.02} + 套装加成`,
        `复苏固定 ${pct(downed.reviveTarget?.reviveSkillPct, 0.5)}，不受治疗系数影响；每角色每局 ${downed.reviveTarget?.reviveMaxPerHeroPerBattle ?? 2} 次`]), '3.1'));
    all.push(sec(`3.2 加点 · 境界 · ${poolName}`,
      lines([`角色 ${heroFree} 点自有点，可分配点数 = 自有点 + 借入点数（由借入次数限制，最多 ${maxBorrowTimes} 次 × ${borrowInGain} 点 = ${maxBorrowTimes * borrowInGain} 点，无独立上限）；灵宠 ${petFree} 点；每 ${C.attributes?.realmConfig?.stepPoints ?? 10} 点触发境界`,
        ...realms.map(r => `${r.name}（≥${r.minAllocatedPoints}点）：${r.passive?.desc || ''}；战力系数 ${signedPct(r.powerCoef)}`),
        `${poolName}：角色将未分配自有点按 ${borrowOutCost} 点/次注入池中，池得 ${borrowInGain} 点/次（蒸发 ${borrowOutCost - borrowInGain} 点），每角色最多注入 ${maxInjectTimes} 次；其他角色可按 ${borrowInGain} 点/次从池借入并直接计入五维加点与属性派生，借入 ≤ ${maxBorrowTimes} 次（≤ ${maxBorrowTimes * borrowInGain} 借入点）、池不可透支；境界按已分配（含借入）点数每满 ${C.attributes?.realmConfig?.stepPoints ?? 10} 点实时判定（${realms.map(r => `${r.name}≥${r.minAllocatedPoints}`).join('/')}），注入掉境界保留原境界被动与战力系数（R6）`,
        `推荐加点：${asArray(C.attributes?.recommendedPoints?.heroes).map(r => r.desc).join('；')}`]), '3.2/2.3/R6'));
    all.push(sec('3.3 门派 · 副修道韵 20 组（削弱前后）',
      lines(asArray(C.sects).filter(s => s.id !== 'common').map(s => `${s.name}（${ELEMENT_CN[s.element]}）：${s.passive?.desc || ''}｜异常 ${s.weakness?.anomaly || ''}`)) +
      `<div class="tb-doc-table">${daoyunList.map(d => `<div><b>${esc(d.mainSect ? sectName(d.mainSect) : '')} → ${esc(d.subSect ? sectName(d.subSect) : '')}「${esc(d.daoyunName)}」</b>：${esc(d.nerf?.beforeText || '')} → <b>${esc(d.nerf?.afterText || '')}</b>（${signedPct(d.nerf?.rate)}）；${esc(d.desc || '')}</div>`).join('')}</div>`, '3.3/Q1/B.1'));
    all.push(sec('3.4 灵宠 · 羁绊 · 协战 · 判定链',
      lines([`属性 = 基础 + 两段差异化成长（1–3/4–5 级逐回合取整）+ 30 点加点；灵力初始 3 / 上限 5 / 每回合 +1；灵只加 +2 法攻，不提供 MP`,
        `特有被动自动生效、不可更换、不占 5 技能槽、不受 1 羁绊 + 1 协战上限约束`,
        ...bonds.map(b => `${b.name}（${b.type}）：${b.activationCondition?.text || ''} ${b.desc?.slice(0, 120) || ''}`),
        ...coops.map(c => `${c.name}：${c.desc?.slice(0, 120) || ''}`),
        '亡语联动：第 6 套已全面禁用，任何场合均不触发亡语',
        `生效上限：每宠最多 1 专属羁绊 + 1 协战体系；专属优先于通用；道韵不受此上限约束`,
        priorityTip()]), '3.4/precedence'));
    all.push(sec('3.5 装备 · 套装 · 法宝 · 药瓶',
      lines([`主属性 = ${C.equipment?.formulas?.mainStat || ''}`,
        `副词条 = ${C.equipment?.formulas?.affixValue || ''}`,
        `装备评分 = ${C.equipment?.formulas?.score || ''}`,
        ...qualityRows.map(q => `${q.name}：主属性系数 ${q.mainCoef}、副词条 ${q.affixCount} 条、解锁声望 ${q.unlockReputation}`),
        `淬炼：${C.equipment?.tempering?.costFormula || ''}；预览确认后才扣声望`,
        ...sets.map(s => `${s.name}（${s.category === 'secret' ? '秘境限定' : '通用'}）2/4/6 件：${asArray(s.triggerPieces).map(p => `${p}件 ${s.effects?.[p]?.desc || ''}（有效战力 +${pct(s.powerBonus?.[p] || 0)}）`).join('；')}`),
        `法宝评分：${artifacts.map(a => `${a.name} V_effect=${a.score?.vEffect} 珍品基准=${a.score?.zhenBaseline} 仙品+${a.score?.xianBonus}`).join('；')}`,
        ...potions.map(p => `${p.name}×${p.count}：${p.effect}`)]), '3.5/6.1'));
    all.push(sec('3.6 战力与有效战力',
      lines(['角色战力 = 气血×0.08 + 物攻×1.2 + 法攻×1.2 + (物防+法防)×0.6 + 速度×1.0 + 已装备技能数×10 + 装备评分 + 法宝评分 + 治疗系数×20 + 预估每回合治疗量×0.3 + 复苏折算(最大气血×0.5×每局次数×0.08)',
        '宠物战力 = 气血×0.06 + 攻击×1.0 + 速度×0.8 + 技能数×3 + 15',
        '队伍显示战力 = Σ角色战力 + 宠物战力×0.8',
        '有效战力 = 队伍显示战力 × (1 + 加成系数之和)，加成上限 +50%',
        `加成：${realms.map(r => `${r.name} ${signedPct(r.powerCoef)}`).join('／')}；通用套 2/4/6 +2%/+4%/+6%；秘境套 +3%/+6%/+10%；每激活 1 羁绊/协战 +2%`]), '3.6/R3'));
    all.push(sec('4.3 / 4.5 伤害结算 · 五行 · 概率',
      lines([...asArray(combat.calcDamageSteps),
        `五行链 ${fe.chainName || ''}：克制 ×${fe.advantage ?? 1.25} / 被克 ×${fe.disadvantage ?? 0.8} / 无关 ×${fe.neutral ?? 1}；异常附着：${Object.entries(fe.elementStatusMap || {}).map(([k, v]) => `${ELEMENT_CN[k]}${(C.statuses || []).find(s => s.id === v)?.name || v}`).join('／')}`,
        `暴击 ${pct(combat.critRate)} / ×${combat.critMult}；闪避 ${pct(combat.dodge)}；浮动 ±${pct(combat.variance)}；防御分母 ${combat.baseDenominator}；伤害下限 ${combat.minDamage}`,
        `状态附着概率 = 技能触发率 + 状态命中% − 目标状态抵抗%，钳制 ${asArray(combat.statusAttachClamp).map(x => pct(x)).join('～')}；反噬深度 ≤${combat.reflectMaxDepth}，每目标每回合最多 ${combat.reactionMaxPerTargetPerTurn} 次反应，多反应按 ${combat.reactionOrderName || ''}`,
        ...asArray(C.reactions).map(r => `${r.name || r.elements}: ${r.desc || r.effect || ''}`)]), '4.3/4.5/R4'));
    all.push(sec('4.6 / 4.7 资源 · RP · 倒地',
      lines([`MP 初始 ${C.attributes?.derivation?.find(r => r.key === 'maxMp')?.formula || ''}、回合末 +10；灵力初始 ${rp.spirit?.initial ?? 3} / 上限 ${rp.spirit?.cap ?? 5} / 每回合 +1`,
        `行动 +${rp.actionGain ?? 15}（≥${rp.softCap ?? 100} 不再增加）；受击 RP = 损失生命百分比×100，单次上限 +${rp.hitCap ?? 75}，硬上限 ${rp.hardCap ?? 200}；大招消耗固定 ${rp.ultimateCost ?? 100}，溢出每 20 RP +5%，上限 +30%`,
        `倒地负血自动递增 ${asArray(downed.negativeHpAutoSequencePct ?? downed.negativeHpAutoSequence ?? []).map(x => pct(x)).join('/')}，跨 −50% 阵亡；顺序：倒地结算 → 补天玉检查 → 全灭判负`,
        `复活：普通治疗 30%、复苏 50%（固定，不受治疗系数影响）`]), '4.6/4.7/R13'));
    const tabs = [
      ['all', '全部公式'], ['s1', '3.1–3.2'], ['s3', '3.3–3.4'], ['s5', '3.5–3.6'], ['s4', '4.3–4.7']
    ];
    const sections = tab === 'all' ? all : tab === 's1' ? all.slice(0, 2) : tab === 's3' ? all.slice(2, 4) : tab === 's5' ? all.slice(4, 6) : all.slice(6);
    return `<div class="tb-doc-tabs">${tabs.map(([k, label]) => `<button type="button" class="tb-doc-tab ${tab === k ? 'is-active' : ''}" data-act="formula-tab" data-tab="${k}">${label}</button>`).join('')}</div>
      <div class="tb-doc-body">${sections.join('')}</div>`;
  }

  function renderModal() {
    if (!modal) { el.overlay.hidden = true; el.overlay.innerHTML = ''; return; }
    el.overlay.hidden = false;
    if (modal.type === 'formula') {
      el.overlay.innerHTML = `<div class="tb-modal tb-modal-wide"><div class="tb-modal-head"><h3>信息透明 · 全部公式、概率与判定链</h3><button type="button" class="tb-mini-btn" data-act="close-modal">关闭</button></div>
        ${formulaContent(modal.tab || 'all')}</div>`;
    } else if (modal.type === 'import') {
      el.overlay.innerHTML = `<div class="tb-modal"><div class="tb-modal-head"><h3>导入存档</h3><button type="button" class="tb-mini-btn" data-act="close-modal">关闭</button></div>
        <div class="tb-sub">粘贴存档文本或选择 .json 文件；protoVersion 不兼容将提示升级、不静默降级；旧版单宠存档自动迁移为每角色一只。</div>
        <textarea class="tb-textarea" id="tb-import-text" placeholder="在此粘贴存档 JSON 文本…"></textarea>
        <div class="tb-modal-foot"><label class="tb-file-label">选择文件 <input type="file" id="tb-import-file" accept=".json,application/json"></label>
        <button type="button" class="tb-btn tb-btn-gold" data-act="import-confirm">确认导入</button></div></div>`;
    } else if (modal.type === 'export') {
      const text = typeof P.exportSave === 'function' ? P.exportSave() : JSON.stringify({ ...profile, build }, null, 2);
      el.overlay.innerHTML = `<div class="tb-modal"><div class="tb-modal-head"><h3>导出存档</h3><button type="button" class="tb-mini-btn" data-act="close-modal">关闭</button></div>
        <div class="tb-sub">包含单人 / PVP 各 ${slotCount} 个预设槽、声望与已解锁品质；可复制文本或下载 .json 文件。</div>
        <textarea class="tb-textarea" id="tb-export-text" readonly>${esc(text)}</textarea>
        <div class="tb-modal-foot"><button type="button" class="tb-btn" data-act="export-copy">复制文本</button>
        <button type="button" class="tb-btn tb-btn-gold" data-act="export-download">下载文件</button></div></div>`;
    } else if (modal.type === 'reforge') {
      const h = build.heroSlots[modal.heroIndex];
      const piece = equipRowKey(h?.equipment, modal.slotRow) || {};
      const sd = slotRows[modal.slotRow] || {};
      const preview = reforgePreview;
      const before = preview ? asArray(preview.before?.affixes).map(a => `${getStatLabel(a.stat)} +${a.value}`).join('；') : '—';
      const after = preview ? asArray(preview.after?.affixes).map(a => `${getStatLabel(a.stat)} +${a.value}${a.locked ? '（锁定）' : ''}`).join('；') : '—';
      const lockOpts = asArray(preview?.before?.affixes).map((a, k) => `<label class="tb-lock"><input type="checkbox" data-act="reforge-lock" data-idx="${k}" ${asArray(modal.lockedIdx).includes(k) ? 'checked' : ''}>锁 ${k + 1}：${esc(getStatLabel(a.stat))} +${a.value}</label>`).join('');
      el.overlay.innerHTML = `<div class="tb-modal"><div class="tb-modal-head"><h3>装备淬炼 · ${esc(sd.name || '')}（${esc(qualityName(piece.quality))}）</h3><button type="button" class="tb-mini-btn" data-act="close-modal">关闭</button></div>
        <div class="tb-sub">${esc(C.equipment?.tempering?.desc || '')}｜仅可锁 ${num(C.equipment?.tempering?.lockMax, 1)} 条；确认后才扣声望（当前 ${reputation()}）。</div>
        <div class="tb-reforge-grid">
          <div><b>当前副词条</b><div>${esc(before || '无')}</div><div class="tb-sub">评分 ${preview?.before?.score ?? 0}</div></div>
          <div><b>淬炼预览</b><div class="tb-jade">${esc(after || '无')}</div><div class="tb-sub">评分 ${preview?.after?.score ?? 0}</div></div>
        </div>
        <div class="tb-lock-row">${lockOpts || '<span class="tb-sub">凡品无副词条，无需锁定</span>'}</div>
        <div class="tb-sub">价格：${esc(preview?.priceFormula || '—')}${preview && !preview.canAfford ? '<span class="tb-bad"> · 声望不足</span>' : ''}</div>
        <div class="tb-modal-foot"><button type="button" class="tb-btn" data-act="reforge-reroll" data-tip="换一组确定性预览（RNG_LOOT 流，种子独立）">换一组预览</button>
        <button type="button" class="tb-btn tb-btn-gold" data-act="reforge-confirm" ${preview?.canAfford ? '' : 'disabled'}>确认淬炼并扣声望</button></div></div>`;
    }
  }
  function closeModal() { modal = null; reforgePreview = null; renderModal(); }
  function computeReforge() {
    if (!modal || modal.type !== 'reforge') return;
    const piece = equipRowKey(build.heroSlots[modal.heroIndex]?.equipment, modal.slotRow);
    const seedTag = `${modal.heroIndex}|${modal.slotRow}|${piece?.quality}|${JSON.stringify(piece?.affixes || [])}|${modal.nonce || 0}`;
    const rng = createRngManager({ masterSeed: 'yunxu-team-builder-reforge', battleId: seedTag });
    if (typeof P.reforgePreview === 'function') {
      reforgePreview = P.reforgePreview(piece, modal.lockedIdx ?? [], rng);
    } else {
      reforgePreview = { ok: false, error: 'progression.reforgePreview 不可用', canAfford: false };
    }
    if (!reforgePreview?.ok) toast(reforgePreview?.error || '淬炼预览失败', 'error');
  }
  function downloadJson(text) {
    const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'yunxu-arena-save.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ---------- 变更操作 ----------
  function syncBondCoop(petSlot) {
    petSlot.bondId = asArray(petSlot.bondIds)[0] ?? null;
    petSlot.coopId = asArray(petSlot.coopIds)[0] ?? null;
  }
  function rebuildBorrowRecords() { syncSpiritPool(build); }
  function fillHeroSkills(sectId) {
    const list = heroSkills.filter(sk => sk.sectId === sectId || sk.sectId === 'common');
    return list.slice(0, heroCarry).map(sk => sk.id);
  }
  function fillPetSkills(element) {
    const pool = petSkills.filter(sk => sk.sectOrElement === element || sk.sectOrElement === 'common');
    const basics = pool.filter(sk => sk.type === '普攻').map(sk => sk.id);
    const rest = pool.filter(sk => sk.type !== '普攻').map(sk => sk.id);
    return [...new Set([...basics, ...rest])].slice(0, petCarry);
  }
  function applyRecommended(kind, i) {
    if (kind === 'HERO') {
      const h = build.heroSlots[i];
      const rec = asArray(C.attributes?.recommendedPoints?.heroes).find(r => r.sectId === h.sectId);
      const order = cnAttrOrder(C);
      h.points = zeroPoints();
      asArray(rec?.vector).forEach((v, k) => { h.points[cnToKey(order[k])] = num(v, 0); });
    } else {
      const p = build.petSlots[i];
      const pd = petDef(p.petId);
      const rec = p.petId === 'pet_05' ? C.attributes?.recommendedPoints?.petExtra : null;
      const fallback = asArray(C.attributes?.recommendedPoints?.pets).find(r => {
        const role = pd?.role || '';
        return /攻击|爆发|输出/.test(role) ? r.key === 'attack' : (/守护|坦克|嘲讽/.test(role) ? r.key === 'guard' : r.key === 'support');
      });
      const use = rec || fallback || pd?.recommendedPoints;
      const order = cnAttrOrder(C);
      const cnObj = use?.allocation || (pd?.recommendedPoints ? { 力: pd.recommendedPoints.str, 灵: pd.recommendedPoints.int, 体: pd.recommendedPoints.con, 敏: pd.recommendedPoints.agi, 耐: pd.recommendedPoints.end } : {});
      p.points = zeroPoints();
      order.forEach((cn, k) => { p.points[cnToKey(cn)] = num(cnObj[cn] ?? asArray(use?.vector)[k], 0); });
    }
    recalcAndPaint({ full: true });
  }
  function handleStart(startMode) {
    recalc();
    if (!validation.valid) {
      toast(`构筑校验未通过（${validation.errors.length} 项非法），已阻断开战：${validation.errors[0]}`, 'error');
      renderAll();
      return;
    }
    const synced = clone(build);
    if (typeof onStart === 'function') {
      try { onStart(startMode, synced); } catch (err) { toast(`启动模式失败：${err.message}`, 'error'); }
    }
  }

  function onClick(e) {
    el.tip.hidden = true;
    const t = e.target.closest('[data-act]');
    if (!t || !root.contains(t)) return;
    const act = t.dataset.act;
    const i = num(t.dataset.index, 0);
    if (act === 'select-unit') {
      selected = { kind: t.dataset.kind, index: i };
      switchBlockErrors = [];
      renderRoster(); renderDetail(); renderPublic();
    } else if (act === 'switch-mode') {
      const m = t.dataset.mode === 'pvp' ? 'pvp' : 'single';
      if (m === mode) return;
      mode = m;
      activeSlot = clamp(num(profile?.activePreset?.[m], 0), 0, slotCount - 1);
      const cand = activePresetBuild(mode, activeSlot);
      build = cand ? normalizeBuild(cand) : (build ? { ...clone(build), name: `${MODE_LABEL[mode]}预设 ${activeSlot + 1}`, presetId: `${mode}-${activeSlot + 1}`, source: mode === 'pvp' ? 'SERVER_TEMPLATE' : 'LOCAL', localSave: mode !== 'pvp' } : loadInitialBuild());
      if (build) { build.name = profile?.presets?.[mode]?.[activeSlot]?.name || build.name || `${MODE_LABEL[mode]}预设 ${activeSlot + 1}`; }
      switchBlockErrors = [];
      recalcAndPaint({ full: true });
    } else if (act === 'preset') {
      const idx = clamp(num(t.dataset.index, 0), 0, slotCount - 1);
      const res = typeof P.switchPreset === 'function' ? P.switchPreset({ mode, index: idx + 1 }) : null;
      if (res && res.ok === false) {
        switchBlockErrors = asArray(res.errors).length ? asArray(res.errors) : [res.error || '预设切换被阻断'];
        toast(res.error || res.desc || '预设切换被阻断', 'error');
        renderPublic();
        return;
      }
      if (res?.ok && res.build) {
        activeSlot = idx;
        build = normalizeBuild(res.build);
        profile = P.getProfile?.() || profile;
        switchBlockErrors = [];
        toast(res.desc || `已切换至预设 ${idx + 1}`, 'ok');
        recalcAndPaint({ full: true });
      } else {
        const cand = activePresetBuild(mode, idx);
        if (cand) { activeSlot = idx; build = normalizeBuild(cand); recalcAndPaint({ full: true }); }
        else toast(`预设 ${idx + 1} 为空`, 'error');
      }
    } else if (act === 'save-preset') {
      const payload = { ...clone(build), name: el.top.querySelector('#tb-preset-name')?.value || build.name || `${MODE_LABEL[mode]}预设 ${activeSlot + 1}` };
      build.name = payload.name;
      const res = typeof P.savePreset === 'function' ? P.savePreset({ mode, index: activeSlot + 1 }, payload) : null;
      profile = P.getProfile?.() || profile;
      toast(res?.desc || `已保存${MODE_LABEL[mode]}预设 ${activeSlot + 1}`, res?.validation?.valid === false ? 'error' : 'ok');
      renderAll();
    } else if (act === 'import') { modal = { type: 'import' }; renderModal(); }
    else if (act === 'export') { modal = { type: 'export' }; renderModal(); }
    else if (act === 'formula') { modal = { type: 'formula', tab: 'all' }; renderModal(); }
    else if (act === 'formula-tab') { modal.tab = t.dataset.tab; renderModal(); }
    else if (act === 'close-modal') { closeModal(); }
    else if (act === 'import-confirm') {
      const text = el.overlay.querySelector('#tb-import-text')?.value || '';
      if (!text.trim()) { toast('请先粘贴存档文本或选择文件', 'error'); return; }
      const res = typeof P.importSave === 'function' ? P.importSave(text) : null;
      if (!res || res.ok === false) { toast(res?.error || '存档导入失败', 'error'); return; }
      profile = P.getProfile?.() || res.profile || {};
      mode = profile.activePreset?.mode === 'pvp' ? 'pvp' : 'single';
      activeSlot = clamp(num(profile.activePreset?.[mode], 0), 0, slotCount - 1);
      const cand = activePresetBuild(mode, activeSlot);
      build = cand ? normalizeBuild(cand) : loadInitialBuild();
      closeModal();
      toast(res.desc || '存档导入成功', 'ok');
      recalcAndPaint({ full: true });
    }
    else if (act === 'export-copy') {
      const ta = el.overlay.querySelector('#tb-export-text');
      const done = () => toast('存档文本已复制到剪贴板', 'ok');
      if (navigator?.clipboard?.writeText) navigator.clipboard.writeText(ta?.value || '').then(done).catch(() => { ta?.select(); toast('请按 Ctrl+C 复制存档文本', 'info'); });
      else { ta?.select(); toast('请按 Ctrl+C 复制存档文本', 'info'); }
    }
    else if (act === 'export-download') { downloadJson(el.overlay.querySelector('#tb-export-text')?.value || '{}'); toast('存档文件已导出', 'ok'); }
    else if (act === 'reforge-open') { modal = { type: 'reforge', heroIndex: i, slotRow: num(t.dataset.row, 0), lockedIdx: [], nonce: 0 }; computeReforge(); renderModal(); }
    else if (act === 'reforge-reroll') { modal.nonce = num(modal.nonce, 0) + 1; computeReforge(); renderModal(); }
    else if (act === 'reforge-confirm') {
      if (!reforgePreview?.ok || !reforgePreview.canAfford) { toast(reforgePreview?.error || '声望不足，无法淬炼', 'error'); return; }
      const spent = typeof P.spend === 'function' ? P.spend('reputation', reforgePreview.price, `装备淬炼：${qualityName(equipRowKey(build.heroSlots[modal.heroIndex].equipment, modal.slotRow)?.quality)}·${slotRows[modal.slotRow]?.name || ''}`) : null;
      if (spent && spent.ok === false) { toast(spent.error || '扣费失败', 'error'); return; }
      const piece = equipRowKey(build.heroSlots[modal.heroIndex].equipment, modal.slotRow);
      piece.affixes = clone(reforgePreview.equip.affixes);
      piece.mainValue = reforgePreview.equip.mainValue;
      profile = P.getProfile?.() || profile;
      toast(spent?.desc || `淬炼完成：评分 ${reforgePreview.before.score} → ${reforgePreview.after.score}`, 'ok');
      closeModal();
      recalcAndPaint({ full: true });
    }
    else if (act === 'apply-recommended') { applyRecommended(t.dataset.kind, i); }
    else if (act === 'reset-points') {
      const slot = t.dataset.kind === 'HERO' ? build.heroSlots[i] : build.petSlots[i];
      slot.points = zeroPoints();
      recalcAndPaint({ full: true });
      toast('已一键重置加点（声望扣费由养成模块结算）', 'info');
    }
    else if (act === 'hero-skill-clear') { build.heroSlots[i].skills[num(t.dataset.slot, 0)] = ''; pruneSkills(build.heroSlots[i].skills); recalcAndPaint({ full: true }); }
    else if (act === 'pet-skill-clear') { build.petSlots[i].skills[num(t.dataset.slot, 0)] = ''; pruneSkills(build.petSlots[i].skills); recalcAndPaint({ full: true }); }
    else if (act === 'borrow-apply') {
      applyBorrow(i);
      recalcAndPaint({ full: true });
    }
    else if (act === 'potion-inc' || act === 'potion-dec') {
      const pid = t.dataset.id;
      const pos = build.potions.indexOf(pid);
      if (act === 'potion-inc') build.potions.push(pid);
      else if (pos >= 0) build.potions.splice(pos, 1);
      recalcAndPaint({ full: true });
    }
    else if (act === 'pet-bond') {
      const p = build.petSlots[i];
      const bid = t.dataset.bond;
      const st = bondStatus(bondDef(bid), p, build.heroSlots[i], build);
      if (!st.active) { toast(`羁绊「${bondDef(bid)?.name || bid}」置灰：${st.reason}`, 'error'); return; }
      p.bondIds = [bid]; syncBondCoop(p);
      recalcAndPaint({ full: true });
    }
    else if (act === 'bond-add-extra') {
      const p = build.petSlots[i];
      const alt = bonds.find(b => b.petId === p.petId && !asArray(p.bondIds).includes(b.id));
      if (alt) { p.bondIds.push(alt.id); syncBondCoop(p); recalcAndPaint({ full: true }); toast('已追加第 2 羁绊：触发 1+1 上限非法提示', 'error'); }
      else toast('无更多可追加羁绊', 'info');
    }
    else if (act === 'bond-clear-extra') {
      const p = build.petSlots[i];
      p.bondIds = asArray(p.bondIds).slice(0, 1); syncBondCoop(p);
      recalcAndPaint({ full: true });
    }
    else if (act === 'pet-coop') {
      const p = build.petSlots[i];
      const cid = t.dataset.coop;
      const st = coopStatus(cid);
      if (!st.active) { toast(`协战「${coopDef(cid)?.name || cid}」不可用：${st.reason}`, 'error'); return; }
      p.coopIds = [cid]; syncBondCoop(p);
      recalcAndPaint({ full: true });
    }
    else if (act === 'start-solo') { handleStart(t.dataset.mode); }
    else e.stopPropagation();
  }
  function pruneSkills(arr) {
    for (let k = arr.length - 1; k >= 0; k -= 1) if (!arr[k]) arr.splice(k, 1);
  }
  function applyBorrow(i) {
    const dir = el.detail.querySelector('[data-act="borrow-dir"]')?.value || 'none';
    const times = clamp(Math.round(num(el.detail.querySelector('[data-act="borrow-times"]')?.value, 1)), 1, maxBorrowTimes);
    const pool = isObj(build.spiritPool) ? build.spiritPool : {};
    const deposits = asArray(pool.deposits).slice(0, build.heroSlots.length);
    const borrows = asArray(pool.borrows).slice(0, build.heroSlots.length);
    while (deposits.length < build.heroSlots.length) deposits.push(0);
    while (borrows.length < build.heroSlots.length) borrows.push(0);
    const h = build.heroSlots[i];
    const total = pointTotal(h.points);
    const oldBorrowIn = borrows[i] * borrowInGain;
    const totals = poolTotals(build);
    let nextBorrowIn = 0;
    if (dir === 'out') {
      if (times > maxInjectTimes) {
        toast(`${poolName}注入失败：每角色最多注入 ${maxInjectTimes} 次`, 'error');
        return;
      }
      const need = times * borrowOutCost;
      const selfUsed = Math.min(heroFree, total);
      if (selfUsed + need > heroFree) {
        toast(`${poolName}注入失败：需未分配自有点 ${need} 点，当前仅余 ${heroFree - selfUsed} 点`, 'error');
        return;
      }
      deposits[i] = times; borrows[i] = 0;
    } else if (dir === 'in') {
      if (times > maxBorrowTimes) {
        toast(`${poolName}借入失败：每角色最多借入 ${maxBorrowTimes} 次`, 'error');
        return;
      }
      const gain = times * borrowInGain;
      const available = totals.balance + oldBorrowIn - deposits[i] * borrowInGain;
      if (gain > available) {
        toast(`${poolName}余额不足：需 ${gain} 点，当前可用 ${available} 点`, 'error');
        return;
      }
      borrows[i] = times; deposits[i] = 0;
      nextBorrowIn = gain;
    } else {
      deposits[i] = 0; borrows[i] = 0;
    }
    const trimmed = clampPoints(h, heroFree + nextBorrowIn);
    build.spiritPool = { deposits, borrows };
    rebuildBorrowRecords();
    if (trimmed > 0) toast(`${poolName}额度调整后回收超出额度的 ${trimmed} 点五维加点`, 'info');
  }

  function onChange(e) {
    const t = e.target;
    if (t.id === 'tb-import-file' && t.files && t.files[0]) {
      const reader = new FileReader();
      reader.onload = () => {
        const ta = el.overlay.querySelector('#tb-import-text');
        if (ta) ta.value = String(reader.result || '');
        toast(`已读取存档文件「${t.files[0].name}」，请点击确认导入`, 'info');
      };
      reader.onerror = () => toast('存档文件读取失败', 'error');
      reader.readAsText(t.files[0], 'utf-8');
      return;
    }
    const act = t.dataset?.act;
    if (!act) return;
    const i = num(t.dataset.index, 0);
    const k = t.dataset.key;
    if (act === 'preset-name') {
      build.name = t.value.trim() || `${MODE_LABEL[mode]}预设 ${activeSlot + 1}`;
      const entry = profile?.presets?.[mode]?.[activeSlot];
      if (entry) entry.name = build.name;
      renderTop();
      toast(`预设已命名为「${build.name}」`, 'info');
    } else if (act === 'point-num') {
      const slot = t.dataset.kind === 'HERO' ? build.heroSlots[i] : build.petSlots[i];
      const limit = t.dataset.kind === 'HERO' ? heroPointCap(i) : petFree;
      slot.points[k] = clamp(Math.round(num(t.value, 0)), 0, limit);
      recalcAndPaint({ full: true });
    } else if (act === 'hero-name') {
      build.heroSlots[i].name = t.value.trim() || sectName(build.heroSlots[i].sectId);
      recalcAndPaint({ full: true });
    } else if (act === 'pet-name') {
      build.petSlots[i].name = t.value.trim() || petName(build.petSlots[i].petId);
      recalcAndPaint({ full: true });
    } else if (act === 'hero-sect') {
      const h = build.heroSlots[i];
      h.sectId = t.value;
      if (h.subSectId === h.sectId) h.subSectId = null;
      h.skills = fillHeroSkills(h.sectId);
      recalcAndPaint({ full: true });
    } else if (act === 'hero-subsect') {
      build.heroSlots[i].subSectId = t.value || null;
      const dy = daoyunDef(build.heroSlots[i].sectId, build.heroSlots[i].subSectId);
      build.heroSlots[i].daoyunId = dy?.id || null;
      recalcAndPaint({ full: true });
    } else if (act === 'hero-realm') {
      build.heroSlots[i].realm = t.value;
      recalcAndPaint({ full: true });
    } else if (act === 'hero-skill') {
      const slot = num(t.dataset.slot, 0);
      build.heroSlots[i].skills[slot] = t.value || '';
      pruneSkills(build.heroSlots[i].skills);
      recalcAndPaint({ full: true });
    } else if (act === 'pet-skill') {
      const slot = num(t.dataset.slot, 0);
      build.petSlots[i].skills[slot] = t.value || '';
      pruneSkills(build.petSlots[i].skills);
      recalcAndPaint({ full: true });
    } else if (act === 'hero-artifact') {
      build.heroSlots[i].artifactId = t.value || null;
      recalcAndPaint({ full: true });
    } else if (act === 'pet-breed') {
      const p = build.petSlots[i];
      p.petId = t.value;
      p.name = petName(t.value);
      p.skills = fillPetSkills(petDef(t.value)?.element || 'common');
      recalcAndPaint({ full: true });
    } else if (act === 'pet-level') {
      build.petSlots[i].level = clamp(Math.round(num(t.value, 1)), 1, 5);
      recalcAndPaint({ full: true });
    } else if (act === 'equip-part') {
      const h = build.heroSlots[i];
      const r = num(t.dataset.row, 0);
      const piece = equipRowKey(h.equipment, r);
      if (piece) { piece.slot = t.value; recalcAndPaint({ full: true }); }
    } else if (act === 'equip-quality') {
      const h = build.heroSlots[i];
      const r = num(t.dataset.row, 0);
      const piece = equipRowKey(h.equipment, r);
      if (piece) {
        piece.quality = t.value;
        const sd = slotRows.find(s => s.slot === piece.slot) || slotRows[r] || {};
        piece.mainValue = slotBase(sd, piece.quality);
        piece.affixes = generateAffixes(piece, sd, piece.quality);
        if (!qualityUnlocked(piece.quality)) toast(`品质「${qualityName(piece.quality)}」未解锁（需声望 ${qualityDef(piece.quality).unlockReputation}），已高亮并阻断开战`, 'error');
        recalcAndPaint({ full: true });
      }
    } else if (act === 'equip-set') {
      const piece = equipRowKey(build.heroSlots[i].equipment, num(t.dataset.row, 0));
      if (piece) { if (t.value) piece.setId = t.value; else delete piece.setId; recalcAndPaint({ full: true }); }
    } else if (act === 'borrow-dir' || act === 'borrow-times') {
      applyBorrow(i);
      recalcAndPaint({ full: true });
    } else if (act === 'reforge-lock') {
      const idx = num(t.dataset.idx, 0);
      const locks = asArray(modal?.lockedIdx).filter(x => x !== idx);
      if (t.checked) {
        if (locks.length >= num(C.equipment?.tempering?.lockMax, 1)) {
          t.checked = false;
          toast(`仅可锁 ${num(C.equipment?.tempering?.lockMax, 1)} 条副词条`, 'error');
          return;
        }
        locks.push(idx);
      }
      modal.lockedIdx = locks.sort((a, b) => a - b);
      computeReforge(); renderModal();
    }
  }

  function onInput(e) {
    const t = e.target;
    if (t.dataset?.act === 'point' && t.type === 'range') {
      const idx = num(t.dataset.index, 0);
      const slot = t.dataset.kind === 'HERO' ? build.heroSlots[idx] : build.petSlots[idx];
      const limit = t.dataset.kind === 'HERO' ? heroPointCap(idx) : petFree;
      slot.points[t.dataset.key] = clamp(Math.round(num(t.value, 0)), 0, limit);
      const numInput = t.parentElement?.querySelector('.tb-point-num');
      if (numInput) numInput.value = slot.points[t.dataset.key];
      recalcAndPaint({ full: false });
    }
  }

  function showTip(target) {
    const text = target.getAttribute('data-tip');
    if (!text) return;
    el.tip.textContent = text;
    el.tip.hidden = false;
    const rect = target.getBoundingClientRect();
    const tw = Math.min(440, el.tip.offsetWidth || 320);
    const left = clamp(rect.left, 8, Math.max(8, window.innerWidth - tw - 12));
    const top = rect.bottom + 8 + (el.tip.offsetHeight || 100) > window.innerHeight ? Math.max(8, rect.top - (el.tip.offsetHeight || 100) - 8) : rect.bottom + 8;
    el.tip.style.left = `${left}px`;
    el.tip.style.top = `${top}px`;
    el.tip.style.maxWidth = `${Math.min(460, window.innerWidth - 16)}px`;
  }
  function onMouseOver(e) {
    const t = e.target.closest('[data-tip]');
    if (t && root.contains(t)) showTip(t);
  }
  function onMouseOut(e) {
    if (e.target.closest('[data-tip]')) el.tip.hidden = true;
  }

  function hideTipOnGlobal() { if (el.tip && !el.tip.hidden) el.tip.hidden = true; }
  root.addEventListener('click', onClick);
  root.addEventListener('change', onChange);
  root.addEventListener('input', onInput);
  root.addEventListener('mouseover', onMouseOver);
  root.addEventListener('mouseout', onMouseOut);
  root.addEventListener('mouseleave', hideTipOnGlobal);
  document.addEventListener('click', hideTipOnGlobal, true);
  window.addEventListener('scroll', hideTipOnGlobal, true);

  // ---------- 公开接口 ----------
  build = loadInitialBuild();
  if (!build) {
    build = normalizeBuild({
      name: '单人预设 1', presetId: 'single-1', source: 'LOCAL', localSave: true,
      heroSlots: Array.from({ length: heroPerSide }, (_, i) => ({
        name: `${sectName(sects[(i + 1) % 5]?.id)}${i + 1}`, sectId: sects[(i + 1) % 5]?.id || 'lingxiao',
        subSectId: null, realm: realms[realms.length - 1]?.key || 'huashen',
        points: zeroPoints(), skills: fillHeroSkills(sects[(i + 1) % 5]?.id || 'lingxiao'),
        equipment: normalizeEquipment({}, i), artifactId: artifacts[0]?.id || null
      })),
      petSlots: Array.from({ length: petPerSide }, (_, i) => ({
        name: petName(pets[i]?.id), petId: pets[i]?.id || pets[0]?.id, level: 1,
        points: zeroPoints(), skills: fillPetSkills(pets[i]?.element || 'common'), bondIds: [], coopIds: []
      })),
      potions: potions.flatMap(p => Array(Math.floor(num(p.count, 0))).fill(p.id)),
      borrowOut: []
    });
    toast('未找到可用预设，已生成默认初始构筑（如存档异常请检查导入数据）', 'error');
  }
  recalc();
  renderAll();

  return {
    render(nextBuild) {
      if (destroyed) return;
      if (isObj(nextBuild) && Array.isArray(nextBuild.heroSlots) && Array.isArray(nextBuild.petSlots)) {
        build = normalizeBuild(nextBuild);
        recalc();
      } else {
        const loaded = loadInitialBuild();
        if (loaded) build = loaded;
        recalc();
      }
      switchBlockErrors = [];
      renderAll();
    },
    getBuild() { return clone(build); },
    destroy() {
      destroyed = true;
      root.removeEventListener('click', onClick);
      root.removeEventListener('change', onChange);
      root.removeEventListener('input', onInput);
      root.removeEventListener('mouseover', onMouseOver);
      root.removeEventListener('mouseout', onMouseOut);
      root.removeEventListener('mouseleave', hideTipOnGlobal);
      document.removeEventListener('click', hideTipOnGlobal, true);
      window.removeEventListener('scroll', hideTipOnGlobal, true);
      root.remove();
    }
  };
}
