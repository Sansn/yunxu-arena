// 07-verify/pacing.mjs — 附录 C 节奏采样与稳定性压测
import { CONFIG } from '../01-config/index.js';
import { createRngManager } from '../02-core/rng.js';
import { generateOpponent } from '../03-decision/opponent-generator.js';
import { BattleSession } from '../04-runtime/battle-session.js';
import { settleBattle } from '../05-meta/settlement.js';
import { createProgression } from '../05-meta/progression.js';

const N = Number(process.argv[2]) || 60;
const prog = createProgression({ storage: new Map(), cfg: CONFIG });
const buildA = prog.getProfile().presets.single[0].build;
const difficulties = ['切磋', '进阶', '论道'];
const rounds = [], events = [], ends = {};
let fails = 0, maxMs = 0;
for (let i = 0; i < N; i++) {
  const diff = difficulties[i % 3];
  const t0 = Date.now();
  try {
    const rng = createRngManager({ masterSeed: `pacing-${i}`, battleId: `p-${i}` });
    const buildB = generateOpponent(buildA, { wins: i % 5, losses: Math.floor(i / 5), flags: {} }, CONFIG, rng);
    const s = new BattleSession({ cfg: CONFIG, buildA, buildB, masterSeed: `pacing-${i}`, battleId: `p-${i}`, mode: 'SINGLE', difficulty: diff });
    s.start();
    const st = s.runToEnd(2400);
    if (!st.result) throw new Error('未产生结果');
    rounds.push(st.round); events.push(st.log.length);
    ends[st.result.endReason || 'normal'] = (ends[st.result.endReason || 'normal'] || 0) + 1;
    settleBattle(st, CONFIG, { mode: 'SINGLE', difficulty: diff });
  } catch (e) { fails++; console.error(`第 ${i} 局异常: ${e.message}`); }
  maxMs = Math.max(maxMs, Date.now() - t0);
}
rounds.sort((a, b) => a - b);
const pct = p => rounds[Math.min(rounds.length - 1, Math.floor(rounds.length * p))] || 0;
console.log(JSON.stringify({
  samples: N, fails, maxBattleMs: maxMs,
  rounds: { min: rounds[0], p50: pct(0.5), p90: pct(0.9), p95: pct(0.95), max: rounds[rounds.length - 1] },
  avgEvents: Math.round(events.reduce((a, b) => a + b, 0) / Math.max(1, events.length)),
  endReasons: ends
}, null, 2));
if (fails) process.exit(1);
