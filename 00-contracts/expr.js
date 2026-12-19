// 00-contracts/expr.js — 白名单安全表达式求值器（禁 eval / new Function）
const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype', 'globalThis', 'process']);

const MATH_HELPERS = Object.freeze({
  min: (...a) => Math.min(...a),
  max: (...a) => Math.max(...a),
  floor: a => Math.floor(a),
  ceil: a => Math.ceil(a),
  round: a => Math.round(a),
  abs: a => Math.abs(a),
  clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v))
});
// 上下文辅助（ctx 必须提供 state / actor / target）
const CONTEXT_HELPERS = Object.freeze({
  stacks: (ctx, id) => {
    const u = ctx.target || ctx.actor;
    const s = u?.statuses?.find(x => x.statusId === id);
    return s ? s.stacks : 0;
  },
  count: (ctx, id) => {
    const u = ctx.target || ctx.actor;
    return u?.statuses?.filter(x => x.statusId === id).length || 0;
  },
  has: (ctx, id) => (ctx.target || ctx.actor)?.statuses?.some(x => x.statusId === id) ? 1 : 0,
  dotTotal: (ctx, id) => {
    const s = (ctx.target || ctx.actor)?.statuses?.find(x => x.statusId === id);
    return s ? (s.stacks || 1) * (s.dotBase || 0) : 0;
  },
  adjacentAlive: ctx => ctx?.state ? (ctx.state.adjacentAlive || []).length : 0,
  aliveCount: (ctx, side) => (ctx?.state?.units || []).filter(u => u.side === (side || ctx?.actor?.side) && u.status === 'STANDING').length,
  attr: (ctx, key) => {
    const a = ctx.actor || {};
    if (a[key] !== undefined) {
      // 持续增益以 buffs[stat] 数组存放时，取其生效增量之和
      if (Array.isArray(a[key])) {
        const round = ctx.state?.round ?? 0;
        return a[key].reduce((sum, b) => {
          if (!b || !Number.isFinite(Number(b.delta))) return sum;
          const turns = Number(b.turns || 0);
          const applied = Number(b.appliedRound || 0);
          if (turns > 0 && round > applied + turns - 1) return sum;
          return sum + Number(b.delta);
        }, 0);
      }
      return a[key];
    }
    if (a.marks && a.marks[key] !== undefined) return a.marks[key];
    if (a.buffs && a.buffs[key] !== undefined && !Array.isArray(a.buffs[key])) return a.buffs[key];
    return 0;
  },
  mark: (ctx, key) => {
    const u = ctx.target || ctx.actor;
    return (u?.marks && u.marks[key] !== undefined) ? u.marks[key] : 0;
  },
  // 布尔/数值/字符串原样返回（true→1, false→0）；按 施法者 → 主人 → 目标 → 全局 查找
  flag: (ctx, key) => {
    const norm = v => (typeof v === 'boolean' ? (v ? 1 : 0) : v);
    for (const u of [ctx.actor, ctx.owner, ctx.target]) {
      if (u?.flags && Object.prototype.hasOwnProperty.call(u.flags, key) && u.flags[key] !== undefined) {
        return norm(u.flags[key]);
      }
    }
    const f = ctx.state?.flags?.[key];
    if (f !== undefined && f !== null) return norm(f);
    return 0;
  }
});
const HELPERS = Object.freeze({ ...MATH_HELPERS, ...CONTEXT_HELPERS });

function tokenize(src) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < src.length && /[0-9.]/.test(src[j])) j++;
      const num = Number(src.slice(i, j));
      if (!Number.isFinite(num)) throw new Error(`表达式数字非法: ${src.slice(i, j)}`);
      out.push({ t: 'num', v: num }); i = j; continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1, s = '';
      while (j < src.length && src[j] !== c) { s += src[j++]; }
      if (j >= src.length) throw new Error('表达式字符串未闭合');
      out.push({ t: 'str', v: s }); i = j + 1; continue;
    }
    if (/[A-Za-z_$]/.test(c)) {
      let j = i;
      while (j < src.length && /[A-Za-z0-9_$.]/.test(src[j])) j++;
      out.push({ t: 'id', v: src.slice(i, j) }); i = j; continue;
    }
    const two = src.slice(i, i + 2);
    if (['>=', '<=', '==', '!=', '&&', '||'].includes(two)) { out.push({ t: 'op', v: two }); i += 2; continue; }
    if ('+-*/%()?:!,.<>'.includes(c)) { out.push({ t: 'op', v: c }); i++; continue; }
    throw new Error(`表达式非法字符: ${c}`);
  }
  return out;
}

export function evalExpr(src, ctx = {}) {
  if (src == null || src === '') return 0;
  const tokens = typeof src === 'string' ? tokenize(src) : src;
  let p = 0;
  const peek = () => tokens[p];
  const take = () => tokens[p++];
  const expect = v => { const x = take(); if (!x || x.v !== v) throw new Error(`表达式期望 ${v}`); };

  function parseOr() {
    let v = parseAnd();
    while (peek()?.v === '||') { take(); const r = parseAnd(); v = v || r; }
    return v;
  }
  function parseAnd() {
    let v = parseEq();
    while (peek()?.v === '&&') { take(); const r = parseEq(); v = v && r; }
    return v;
  }
  function parseEq() {
    let v = parseCmp();
    while (['==', '!=', '===', '!=='].includes(peek()?.v)) {
      const o = take().v, r = parseCmp();
      v = o === '==' || o === '===' ? v === r : v !== r;
    }
    return v;
  }
  function parseCmp() {
    let v = parseAdd();
    while (['>', '>=', '<', '<='].includes(peek()?.v)) {
      const o = take().v, r = parseAdd();
      v = o === '>' ? v > r : o === '>=' ? v >= r : o === '<' ? v < r : v <= r;
    }
    return v;
  }
  function parseAdd() {
    let v = parseMul();
    while (peek()?.v === '+' || peek()?.v === '-') {
      const o = take().v, r = parseMul();
      v = o === '+' ? Number(v) + Number(r) : Number(v) - Number(r);
    }
    return v;
  }
  function parseMul() {
    let v = parseUnary();
    while (['*', '/', '%'].includes(peek()?.v)) {
      const o = take().v, r = parseUnary();
      v = o === '*' ? Number(v) * Number(r) : o === '/' ? (Number(r) === 0 ? 0 : Number(v) / Number(r)) : Number(v) % Number(r);
    }
    return v;
  }
  function parseUnary() {
    if (peek()?.v === '-') { take(); return -Number(parseUnary()); }
    if (peek()?.v === '!') { take(); return !parseUnary(); }
    return parsePrimary();
  }
  function parsePrimary() {
    const t = take();
    if (!t) throw new Error('表达式意外结束');
    if (t.t === 'num' || t.t === 'str') return t.v;
    if (t.v === 'true') return true;
    if (t.v === 'false') return false;
    if (t.v === 'null') return null;
    if (t.v === '(') { const v = parseOr(); expect(')'); return v; }
    if (t.t === 'id') {
      if (peek()?.v === '(' && Object.prototype.hasOwnProperty.call(HELPERS, t.v)) {
        take(); const args = [];
        if (peek()?.v !== ')') {
          if (Object.prototype.hasOwnProperty.call(CONTEXT_HELPERS, t.v)) args.push(ctx);
          do { args.push(parseOr()); } while (peek()?.v === ',' && take());
        }
        expect(')');
        return HELPERS[t.v](...args);
      }
      if (peek()?.v === '(') throw new Error(`未授权函数: ${t.v}`);
      return t.v.split('.').reduce((acc, k) => {
        if (FORBIDDEN.has(k)) throw new Error(`禁止访问字段: ${k}`);
        return acc == null ? undefined : acc[k];
      }, ctx);
    }
    throw new Error(`表达式语法错误: ${t.v}`);
  }
  const result = parseOr();
  if (p < tokens.length) throw new Error(`表达式尾部多余内容: ${tokens[p].v}`);
  return result;
}
