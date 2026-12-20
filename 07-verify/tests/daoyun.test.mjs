// 07-verify/tests/daoyun.test.mjs — 道韵 dy_01..dy_20 体系覆盖（配置、归属派生、运行时钩子、代表效果）
import { readFileSync } from 'node:fs';
import { cfg, duel, U, basicAttack, payloads, assert, eq, near, test } from './harness.mjs';
import { deriveHeroAttributes } from '../../02-core/derive.js';

const HOOKS = new Set([
  'ON_BATTLE_INIT', 'ON_ROUND_START', 'BUILD_ACTION_QUEUE', 'ON_COMMAND', 'RESOLVE_TARGET',
  'PRE_DAMAGE', 'CALC_DAMAGE', 'APPLY_SHIELD', 'ON_HP_LOSS', 'ON_STATUS_ATTACH',
  'ON_ELEMENT_REACTION', 'ON_FREEZE_CONVERT', 'ON_REFLECT', 'ON_ACTION_DONE',
  'ON_TURN_END', 'ON_DOWNED', 'CHECK_WIN', 'ON_BATTLE_END'
]);
const PRIOS = new Set(['DEFENSE_IMMUNE', 'SHIELD', 'DAMAGE_MOD', 'OTHER']);
const pairKey = d => `${d.mainSect}->${d.subSect}`;

test('道韵 20/20 配置完整：ID、目录、主副修组合、−15% 削弱、钩子规范', () => {
  eq(cfg.daoyun.length, 20, '道韵应恰为 20 条');
  eq(cfg.CONFIG?.daoyun?.length ?? cfg.daoyun.length, 20, 'CONFIG.daoyun 应为 20 条');
  const catalog = JSON.parse(readFileSync(new URL('../../01-config/id-catalog.json', import.meta.url), 'utf8')).daoyunIds || [];
  eq(catalog.length, 20, '目录道韵 ID 应为 20 条');
  const pairs = new Set();
  for (let i = 1; i <= 20; i++) {
    const id = `dy_${String(i).padStart(2, '0')}`;
    const d = cfg.daoyun.find(x => x.id === id);
    assert(d && catalog.includes(id), `${id} 缺失或未登记目录`);
    assert(d.daoyunName && d.rewriteType && d.desc, `${id} 文案字段缺失`);
    const k = pairKey(d);
    assert(!pairs.has(k), `主副修组合重复: ${k}`);
    pairs.add(k);
    const n = d.nerf || {};
    eq(n.rate, -0.15, `${id} 主修招牌削弱应为 −15%`);
    assert(n.scope === 'mainSectSignatureBase', `${id} 削弱范围应仅限主修招牌基础值`);
    near(n.after, Number(n.before) * 0.85, 1e-6, `${id} 削弱后数值应为 before×0.85`);
    assert(Array.isArray(d.hooks) && d.hooks.length > 0, `${id} 缺少钩子`);
    for (const h of d.hooks) {
      assert(HOOKS.has(h.hook), `${id} 非法钩子 ${h.hook}`);
      assert(PRIOS.has(h.priorityClass), `${id} 非法仲裁类 ${h.priorityClass}`);
      assert(Array.isArray(h.ops) && h.ops.length > 0 && h.ops.every(o => typeof o.op === 'string' && o.op),
        `${id} 钩子缺少可执行 op`);
    }
  }
  eq(pairs.size, 20, '4 主修 × 5 副修应完整覆盖 20 组合');
});

test('道韵 20/20 属性派生：主副修组合解析出唯一对应道韵 ID', () => {
  const pts = { li: 10, ling: 10, ti: 10, min: 10, nai: 10 };
  for (const d of cfg.daoyun) {
    const snap = deriveHeroAttributes({ sectId: d.mainSect, subSectId: d.subSect, points: pts }, cfg);
    eq(snap.daoyunId, d.id, `${pairKey(d)} 派生道韵应为 ${d.id}`);
  }
});

test('道韵 20/20 全钩子运行时归属：仅持有者触发，非持有者不误触', () => {
  let effective = 0;
  for (const d of cfg.daoyun) {
    const s = duel({ seed: `dy-hook-${d.id}` });
    const a = U(s, 'A0'), b = U(s, 'B0');
    a.daoyunId = d.id;
    b.daoyunId = d.id === 'dy_01' ? 'dy_20' : 'dy_01';
    a.marks = { jianyi: 3 };
    b.marks = { jianyi: 3 };
    b.statuses = [
      { statusId: 'vinePoison', stacks: 3, turns: 2 },
      { statusId: 'burn', stacks: 3, turns: 2 },
      { statusId: 'frost', stacks: 2, turns: 2 },
      { statusId: 'freeze', stacks: 1, turns: 1 },
      { statusId: 'armorBreak', stacks: 2, turns: 2 },
      { statusId: 'shield', stacks: 1, turns: 2 },
      { statusId: 'taunt', stacks: 1, turns: 2 }
    ];
    b.shield = 200;
    // 同一 hook 名下可能声明多条独立条目（如 dy_08 两条 ON_ACTION_DONE），按 hook 名去重调用一次
    for (const hookName of new Set(d.hooks.map(h => h.hook))) {
      const executed = s._runHook(hookName, {
        actor: a, target: b,
        meta: { eventType: 'ATTACK', source: 'TEST' },
        scope: { hook: hookName, reactionId: 'react_01', statusId: 'burn', skillId: 'basic_hero' }
      });
      const mine = executed.filter(e => e.source === 'daoyun' && e.sourceId === d.id);
      assert(mine.length > 0, `${d.id}/${hookName} 未被持有者 A0 触发（死钩子或归属错误）`);
      assert(mine.every(e => e.ownerId === 'A0'), `${d.id}/${hookName} 归属应为 A0`);
      assert(!executed.some(e => e.source === 'daoyun' && e.sourceId === d.id && e.ownerId === 'B0'),
        `${d.id}/${hookName} 不得归属到未持有该道韵的 B0`);
      effective += mine.reduce((n, e) => n + (e.ops?.length || 0), 0);
    }
  }
  assert(effective > 20, `道韵钩子应产生实际效果条目（实际 ${effective}）`);
});

test('道韵归属隔离：移除 daoyunId 后其钩子立即失效', () => {
  const s = duel({ seed: 'dy-isolate' });
  const a = U(s, 'A0'), b = U(s, 'B0');
  a.daoyunId = 'dy_01';
  b.daoyunId = null;
  const on = s._runHook('ON_ACTION_DONE', { actor: a, target: b, meta: { actualDamageDealt: 100 } });
  assert(on.some(e => e.source === 'daoyun' && e.sourceId === 'dy_01' && e.ownerId === 'A0'),
    '持有 dy_01 时应触发归剑愈伤');
  a.daoyunId = null;
  const off = s._runHook('ON_ACTION_DONE', { actor: a, target: b, meta: { actualDamageDealt: 100 } });
  assert(!off.some(e => e.source === 'daoyun' && e.sourceId === 'dy_01'), '移除道韵后不应再触发');
});

test('dy_01 归剑愈伤：攻击带剑意标记的目标后按层数回复自身气血', () => {
  const s = duel({ seed: 'dy01-heal' });
  const a = U(s, 'A0'), b = U(s, 'B0');
  a.daoyunId = 'dy_01';
  a.hp = Math.round(a.maxHp * 0.5);
  b.marks = { ...(b.marks || {}), jianyi: 2 };
  const hp0 = a.hp;
  const r = basicAttack(s, 'A0', 'B0');
  const healed = payloads(r, 'HEAL').filter(p => p.targetId === 'A0' && p.amount > 0 && p.sourceId === 'dy_01');
  assert(healed.length > 0, '应产生 dy_01 对 A0 的自身回复事件');
  assert(a.hp > hp0, 'A0 气血应高于攻击前');
});
