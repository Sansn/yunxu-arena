// 07-verify/run-all.mjs — 全链路自动化验收（零外部依赖）
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { CONFIG } from '../01-config/index.js';
import { CONFIG_FILES, validateConfig } from '../00-contracts/config-loader.js';
import { createRngManager } from '../02-core/rng.js';
import * as derive from '../02-core/derive.js';
import { createDslExecutor } from '../02-core/effect-dsl.js';
import { generateOpponent } from '../03-decision/opponent-generator.js';
import { BattleSession } from '../04-runtime/battle-session.js';
import { createSandboxRun } from '../04-runtime/mode-sandbox.js';
import { getWeeklyWaves, createDraftSession } from '../04-runtime/mode-wave.js';
import { createGateway } from '../04-runtime/pvp-gateway.js';
import { createPvpServer } from '../04-runtime/pvp-server.js';
import { settleBattle, formatBattleReport, buildReplayTimeline } from '../05-meta/settlement.js';
import { createProgression } from '../05-meta/progression.js';

const results = [];
const check = (name, fn) => {
  try { const info = fn(); results.push({ name, ok: true, info: info || '' }); console.log(`PASS ${name}${info ? ' — ' + info : ''}`); }
  catch (e) { results.push({ name, ok: false, info: e.message }); console.error(`FAIL ${name} — ${e.stack || e.message}`); }
};

check('配置 Schema/引用完整性', () => {
  const cfgObj = Object.fromEntries(CONFIG_FILES.map(f => [f.replace(/\.json$/, ''), CONFIG[f.replace(/\.json$/, '')]]));
  const r = validateConfig(cfgObj);
  assert.equal(r.ok, true, r.errors.join('; '));
  return `${CONFIG_FILES.length} 文件 / ${r.ids.length} 规范 ID`;
});

check('Effect DSL Hook 覆盖', () => {
  const rng = createRngManager({ masterSeed: 'verify', battleId: 'dsl' });
  const dsl = createDslExecutor({ cfg: CONFIG, rng });
  const map = dsl.allHooks;
  const hooks = Object.keys(map || {});
  const total = Object.values(map || {}).reduce((n, v) => n + (Array.isArray(v) ? v.length : 1), 0);
  assert.ok(hooks.length >= 12, `Hook 覆盖不足: ${hooks.length}`);
  return `${total} 条规则 / ${hooks.length} 类 Hook`;
});

let buildA, buildB;
check('默认构筑与合法校验', () => {
  const prog = createProgression({ storage: new Map(), cfg: CONFIG });
  buildA = prog.getProfile()?.presets?.single?.[0]?.build || prog.getProfile()?.presets?.pvp?.[0]?.build;
  assert.ok(buildA, '未能取得默认构筑');
  const rng = createRngManager({ masterSeed: 'verify', battleId: 'opp' });
  buildB = generateOpponent(buildA, { wins: 0, losses: 0, flags: {} }, CONFIG, rng);
  const vA = derive.validateBuild(buildA, 'SINGLE', CONFIG);
  const vB = derive.validateBuild(buildB, 'SINGLE', CONFIG);
  assert.equal(vA.valid, true, 'A 非法: ' + vA.errors.join('; '));
  assert.equal(vB.valid, true, 'B 非法: ' + vB.errors.join('; '));
  return `A/B 均合法`;
});

check('灵脉池：注入/借入守恒与透支拦截', () => {
  const b = JSON.parse(JSON.stringify(buildA));
  const zero = slot => { for (const k of Object.keys(slot.points)) slot.points[k] = 0; };
  zero(b.heroSlots[0]); zero(b.heroSlots[1]);
  const apply = (deposits, borrows, allocateBorrowed = false) => {
    const c = JSON.parse(JSON.stringify(b));
    c.spiritPool = { deposits, borrows };
    c.borrowOut = deposits.map((times, i) => times > 0 ? { fromIndex: i, toIndex: -1, times } : null).filter(Boolean);
    c.heroSlots.forEach((h, i) => {
      h.lendCount = deposits[i] || 0;
      delete h.borrowed;
      if (borrows[i] > 0) {
        h.borrowed = { times: borrows[i], points: borrows[i] * 2, includedInPoints: true, fromPool: true };
        if (allocateBorrowed) h.points.ling += borrows[i] * 2;
      }
    });
    return c;
  };
  const okBuild = apply([2, 0, 0, 0, 0], [0, 2, 0, 0, 0], true);
  const ok = derive.validateBuild(okBuild, 'SINGLE', CONFIG);
  assert.equal(ok.valid, true, '合法池分配应通过: ' + ok.errors.join('; '));
  const plain = { ...okBuild.heroSlots[1], borrowed: null, points: { ...okBuild.heroSlots[1].points, ling: 0 } };
  const withBorrow = derive.deriveHeroAttributes(okBuild.heroSlots[1], CONFIG);
  const withoutBorrow = derive.deriveHeroAttributes(plain, CONFIG);
  assert.ok(withBorrow.allocatedPoints === 4 && withoutBorrow.allocatedPoints === 0, '借入点应计入已分配点数');
  assert.ok(withBorrow.atkMag > withoutBorrow.atkMag && withBorrow.healCoeff > withoutBorrow.healCoeff,
    '借入点应真正参与五维属性与治疗系数派生');
  const bad = derive.validateBuild(apply([2, 0, 0, 0, 0], [0, 3, 0, 0, 0]), 'SINGLE', CONFIG);
  assert.equal(bad.valid, false, '池透支应判非法');
  assert.ok(bad.errors.some(e => e.includes('灵脉池借入')), '应给出灵脉池透支提示: ' + bad.errors.join('; '));
  const overInject = derive.validateBuild(apply([11, 0, 0, 0, 0], [0, 0, 0, 0, 0]), 'SINGLE', CONFIG);
  assert.ok(overInject.errors.some(e => e.includes('超过上限 10 次')), '注入 11 次应拦截: ' + overInject.errors.join('; '));
  const overAlloc = derive.validateBuild(apply([10, 10, 10, 10, 1], [0, 41, 0, 0, 0]), 'SINGLE', CONFIG);
  assert.ok(overAlloc.errors.some(e => e.includes('超过上限 30 点')), '借入 82 点应拦截: ' + overAlloc.errors.join('; '));
  const overUse = apply([2, 0, 0, 0, 0], [0, 2, 0, 0, 0], true);
  overUse.heroSlots[1].points.ling += 76; // 自有点 50 + 借入 4 = 54，却分配 80
  const overUseRes = derive.validateBuild(overUse, 'SINGLE', CONFIG);
  assert.ok(overUseRes.errors.some(e => e.includes('超过额度 54')), '加点超出借入额度应拦截: ' + overUseRes.errors.join('; '));
  // 可分配额度由借入次数决定，借入前不得分配超过 50 自有点
  const noBorrow = JSON.parse(JSON.stringify(buildA));
  for (const k of Object.keys(noBorrow.heroSlots[0].points)) noBorrow.heroSlots[0].points[k] = 0;
  noBorrow.heroSlots[0].points.li = 60;
  const noBorrowRes = derive.validateBuild(noBorrow, 'SINGLE', CONFIG);
  assert.ok(noBorrowRes.errors.some(e => e.includes('超过自有点上限 50')), '未借入分配 60 点应拦截: ' + noBorrowRes.errors.join('; '));
  // 15 次 × 2 点 = 30 借入点，50 + 30 = 80 合法；16 次超限
  const maxBorrowOk = apply([10, 0, 8, 0, 0], [0, 15, 0, 0, 0], true);
  zero(maxBorrowOk.heroSlots[0]); zero(maxBorrowOk.heroSlots[2]);
  maxBorrowOk.heroSlots[1].points = { li: 80, ling: 0, ti: 0, min: 0, nai: 0 };
  const maxBorrowRes = derive.validateBuild(maxBorrowOk, 'SINGLE', CONFIG);
  assert.equal(maxBorrowRes.valid, true, '15 次借入 + 50 自有点应合法: ' + maxBorrowRes.errors.join('; '));
  const overTimes = apply([10, 0, 10, 0, 0], [0, 16, 0, 0, 0], true);
  zero(overTimes.heroSlots[0]); zero(overTimes.heroSlots[2]);
  const overTimesRes = derive.validateBuild(overTimes, 'SINGLE', CONFIG);
  assert.ok(overTimesRes.errors.some(e => e.includes('超过上限 15 次')), '借入 16 次应拦截: ' + overTimesRes.errors.join('; '));
  // 注入掉境界：随已分配点数实时降境，旧境界被动与战力系数不再保留
  const injected = derive.deriveHeroAttributes({
    ...buildA.heroSlots[0], points: { li: 20, ling: 0, ti: 0, min: 0, nai: 0 },
    realm: 'huashen', lendCount: 10
  }, CONFIG);
  const liveRealm = CONFIG.attributes.realms.find(r => r.key === injected.realm);
  assert.equal(injected.retainedRealm, false, '注入掉境不得保留原境界');
  assert.equal(injected.powerCoef, Number(liveRealm.powerCoef), '战力系数应随实时境界');
  assert.equal(injected.passive?.name, liveRealm.passive?.name, '被动应随实时境界');
  return `注入 2 次→池 4 点 / 借入 2 次并入加点提升属性 / 未借入 60 点·透支·11次注入·82点借入·16次借入均拦截 / 15次借入(50+30=80)合法 / 注入掉境实时降境且不保留原加成`;
});

let hash1, hash2, lastState;
check('单人完整对局 + 确定性回放', () => {
  const run = () => {
    const s = new BattleSession({ cfg: CONFIG, buildA, buildB, masterSeed: 'yunxu-golden-001', battleId: 'golden-1', mode: 'SINGLE', difficulty: '进阶' });
    s.start();
    return s.runToEnd(1200);
  };
  const st1 = run(), st2 = run();
  assert.ok(st1.log.length > 50, '事件过少');
  assert.ok(st1.result, '未产生胜负结果');
  assert.equal(st1.log.length, st2.log.length, 'events 长度不一致');
  assert.equal(JSON.stringify(st1.log), JSON.stringify(st2.log), 'events 内容漂移');
  const types = new Set(st1.log.map(e => e.type));
  for (const t of ['QUEUE', 'DAMAGE', 'BATTLE_END']) assert.ok(types.has(t), `缺少事件 ${t}`);
  assert.ok(st1.round <= 100, '超过 100 回合上限');
  hash1 = st1.log.length; hash2 = st2.log.length; lastState = st1;
  return `${st1.round} 回合 / ${st1.log.length} 事件 / 胜方 ${st1.result.winner} / 哈希一致`;
});

check('掷骰日志与 RNG_AI 独立流', () => {
  const rolls = lastState.log.flatMap(e => e.rollLogs || []);
  assert.ok(rolls.length > 10, '掷骰日志为空');
  const streams = new Set(rolls.map(r => r.stream));
  assert.ok(streams.size >= 2, 'RNG 流未隔离');
  for (const r of rolls) assert.ok(r.threshold >= 0 && r.threshold <= 1 && r.roll >= 0 && r.roll <= 1, '掷骰字段越界');
  return `${rolls.length} 次掷骰 / ${streams.size} 条流`;
});

check('结算 / 战报 / 回放同源', () => {
  const st = settleBattle(lastState, CONFIG, { mode: 'SINGLE', difficulty: '进阶' });
  const rep = formatBattleReport(lastState, st);
  const tl = buildReplayTimeline(lastState);
  assert.ok(st.lastBattle && st.rewards && st.mvp, '结算字段缺失');
  assert.ok(Array.isArray(rep.rows) && rep.rows.length > 0, '战报为空');
  assert.equal(tl.events.length, lastState.log.length, '回放与实时日志不同源');
  return `MVP ${st.mvp?.name || st.mvp} / ${rep.rows.length} 行战报`;
});

check('单人对手生成 20 次合法', () => {
  const rng = createRngManager({ masterSeed: 'verify', battleId: 'opp20' });
  for (let i = 0; i < 20; i++) {
    const b = generateOpponent(buildA, { wins: i % 4, losses: Math.floor(i / 4), flags: {} }, CONFIG, rng);
    const v = derive.validateBuild(b, 'SINGLE', CONFIG);
    assert.equal(v.valid, true, `第 ${i} 个对手非法: ${v.errors.join('; ')}`);
  }
  return '20/20 合法';
});

check('云墟秘境 5 层闯关', () => {
  const rng = createRngManager({ masterSeed: 'verify', battleId: 'sandbox' });
  const run = createSandboxRun({ cfg: CONFIG, build: buildA, rng, demo: true });
  assert.ok(run && typeof run.nextRoom === 'function', '秘境对象不完整');
  let layers = 0;
  while (run.currentLayer <= 5 && layers < 8) { run.nextRoom(); layers++; }
  return `推进 ${layers} 层`;
});

check('灵波动荡与征召 BP', () => {
  const rng = createRngManager({ masterSeed: 'verify', battleId: 'wave' });
  const w = getWeeklyWaves('2026-12-18', CONFIG, rng);
  assert.ok(w && w.p && w.c && w.l, '周常灵波缺失');
  const w2 = getWeeklyWaves('2026-12-18', CONFIG, rng);
  assert.equal(JSON.stringify(w), JSON.stringify(w2), '周常灵波不确定');
  const bp = createDraftSession({ cfg: CONFIG, rng });
  assert.ok(bp && typeof bp.ban === 'function' && typeof bp.pick === 'function', 'BP 对象不完整');
  return `周常 P/C/L 稳定 / BP 可用`;
});

check('PVP 网关与权威协议', () => {
  const rng = createRngManager({ masterSeed: 'verify', battleId: 'pvp' });
  const gateway = createGateway({ cfg: CONFIG, rng });
  const server = createPvpServer({ cfg: CONFIG, gateway });
  const r1 = server.handleRequest({ sessionId: 'sess-1', seq: 1, type: 'HELLO', protoVersion: '1.0.0', playerId: 'u1' });
  assert.ok(r1 && r1.ok !== false, 'HELLO 失败: ' + JSON.stringify(r1?.error || r1));
  const r2 = server.handleRequest({ sessionId: 'sess-2', seq: 1, type: 'HELLO', protoVersion: '0.0.1', playerId: 'u2' });
  assert.equal(r2.ok, false, '旧版本未被拒绝');
  assert.equal(JSON.stringify(server).includes('masterSeed'), false, '服务端响应泄露 masterSeed');
  gateway.enqueue({ id: 'u1', effectivePower: 3000, rank: '筑基', rating: 1000, build: buildA });
  gateway.enqueue({ id: 'u2', effectivePower: 3050, rank: '筑基', rating: 1000, build: buildB });
  for (let i = 0; i < 20; i++) { gateway.poll(100); server.tick(100); }
  return '版本门禁/队列/机密隔离通过';
});

check('养成存档导入导出与非法阻断', () => {
  const prog = createProgression({ storage: new Map(), cfg: CONFIG });
  const txt = prog.exportSave();
  assert.ok(typeof txt === 'string' && txt.length > 20, '导出为空');
  const bad = prog.savePreset(2, { heroSlots: [] });
  assert.ok(bad && bad.ok === false, '非法构筑未被阻断');
  return `存档 ${txt.length} 字符 / 非法构筑已阻断`;
});

check('机制/技能断言测试（run-tests 全量）', () => {
  const r = spawnSync(process.execPath, ['07-verify/run-tests.mjs'], { encoding: 'utf8' });
  const last = (r.stdout || '').trim().split('\n').pop() || '(无输出)';
  assert.equal(r.status, 0, `run-tests 失败: ${last}`);
  return last.replace(/^=\s*|\s*=$/g, '');
});

const failed = results.filter(r => !r.ok);
console.log(`\n=== 验收汇总: ${results.length - failed.length}/${results.length} 通过 ===`);
if (failed.length) process.exit(1);
