// M19 04-runtime/pvp-gateway.js — PVP 服务端匹配网关与结算口径
// 唯一权威：docs/00-需求原文.md §2.2「PVP」/ §4.7 / §5.1 / §6.1 / §6.2；
//           00-contracts/runtime-api.md（M19）；01-config/{matchmaking,economy}.json；00-contracts/ids.js。
// 铁律：纯 ESM；只写本所有权路径；禁止宿主时钟、宿主随机与 IO；虚拟时钟由 poll(dtMs) 推进；
//       随机全部走传入 rng；masterSeed 仅在服务端 matches[] 内下发，waiting/stats 公示信息一律不含。

import { RNG_STREAMS } from '../00-contracts/ids.js';

const EPS = 1e-9;
const RNG_MATCH = RNG_STREAMS.includes('RNG_MATCH') ? 'RNG_MATCH' : 'RNG_EFFECT';
const RNG_INIT = 'RNG_INIT';

const num = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const roundN = (v, p = 4) => {
  const f = 10 ** p;
  return Math.round(num(v) * f) / f;
};
const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const pad = (n, len = 6) => String(n).padStart(len, '0');

/** 兼容 M06 createRngManager / roll / nextUnit / 函数型 rng 的确定性取数 */
function makeRandom(rng) {
  if (!rng || (typeof rng.stream !== 'function' && typeof rng.roll !== 'function'
    && typeof rng.nextUnit !== 'function' && typeof rng !== 'function')) {
    throw new Error('createGateway: 必须传入确定性 rng');
  }
  return function unitRand(stream, meta = {}) {
    let value;
    if (typeof rng.stream === 'function') {
      const s = rng.stream(stream);
      if (s && typeof s.nextUnit === 'function') value = s.nextUnit();
    }
    if (value === undefined && typeof rng.roll === 'function') {
      const r = rng.roll(stream, 1, { phase: 'pvp-gateway', ...meta });
      value = typeof r === 'number' ? r : num(r?.roll, 0);
    }
    if (value === undefined && typeof rng.nextUnit === 'function') value = rng.nextUnit();
    if (value === undefined && typeof rng === 'function') value = num(rng());
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new Error(`createGateway: rng 流 ${stream} 未返回有效数值`);
    }
    return Math.min(Math.max(value, 0), 1 - 1e-12);
  };
}

export function createGateway({ cfg, rng } = {}) {
  if (!cfg) throw new Error('createGateway: cfg 必填');
  const unitRand = makeRandom(rng);

  // ---------- 配置驱动（全部参数取自 matchmaking.json / economy.json） ----------
  const mm = cfg.matchmaking?.pvpQueue || {};
  const ap = cfg.economy?.arenaPoints || {};
  const formula = ap.formula || {};
  const moraleCfg = ap.pvpBuffs?.moraleBuff || {};
  const protectionCfg = ap.pvpBuffs?.losingStreakProtection || {};

  const rankOrder = Array.isArray(mm.rankOrder) ? mm.rankOrder : ['修士', '真人', '天师', '仙尊'];
  const initialTolerance = num(mm.initialTolerance, 0.08);
  const expandStep = num(mm.expandStep, 0.04);
  const expandIntervalSec = Math.max(0.001, num(mm.expandIntervalSec, 3));
  const maxTolerance = num(mm.maxTolerance, 0.40);
  const crossRankAfterSec = num(mm.crossRankAfterSec, 15);
  const ignorePowerWhenOnlyTwo = mm.onlyTwoPlayersIgnorePowerDiff !== false;
  const moraleThreshold = num(
    mm.effectivePowerDiffNotice?.moraleThreshold ?? moraleCfg.triggerPowerDiff, 0.20
  );

  const rankPointsCfg = mm.rankPoints || ap.rankPoints || { win: 20, lose: -15 };
  const basePoints = formula.base || { win: 40, lose: 15, draw: 20 };
  const powerDiffCap = num(formula.powerDiffCap, 0.20);
  const powerDiffFactor = num(formula.powerDiffFactor, 0.5);
  const rankCoefficients = formula.rankCoefficients || {
    '修士': 1.5, '真人': 1.3, '天师': 1.15, '仙尊': 1.0
  };
  const protectionBonus = num(
    formula.losingStreakProtectionBonus ?? protectionCfg.extraArenaPoints, 20
  );
  const streakThreshold = num(protectionCfg.streakThreshold, 3);
  const capDelta = num(protectionCfg.nextOpponentEffectivePowerCapDelta, -0.10);

  const rankCoefOf = rank => num(rankCoefficients[rank], 1.0);

  // ---------- 内部状态（虚拟时钟、队列、玩家元信息、公示计数） ----------
  let clockMs = 0;
  let ticketSeq = 0;
  let battleSeq = 0;
  const queue = [];
  const profiles = new Map();
  const activeMatches = new Map();
  const counters = {
    enqueuedTotal: 0, matchedTotal: 0, canceledTotal: 0, disconnectedTotal: 0,
    settledTotal: 0, crossRankMatches: 0, fallbackMatches: 0,
    waitSecSum: 0, waitSecCount: 0, maxWaitSec: 0
  };

  const getProfile = playerId => {
    if (!profiles.has(playerId)) {
      profiles.set(playerId, {
        rating: 0, arenaPoints: 0, rankPoints: 0, loseStreak: 0, matchesPlayed: 0
      });
    }
    return profiles.get(playerId);
  };

  const bonusSourcesOf = player => {
    const src = player.powerBonusSources
      ?? player.build?.powerBonusSources
      ?? player.profile?.bonusSources
      ?? player.profile?.powerBonusSources;
    return Array.isArray(src) ? clone(src) : [];
  };

  const waitedSec = entry => Math.max(0, (clockMs - entry.joinedAtMs) / 1000);
  const toleranceOf = entry => {
    const steps = Math.floor((waitedSec(entry) + EPS) / expandIntervalSec);
    return Math.min(maxTolerance, initialTolerance + steps * expandStep);
  };
  const crossRankOpen = entry => waitedSec(entry) > crossRankAfterSec + EPS;
  const loseStreakOf = entry => num(getProfile(entry.playerId).loseStreak, 0);

  /** 2.2 / economy.json 权威口径：(对手有效战力 − 我方有效战力) / 我方有效战力，仅正值生效 */
  const diffFromOwn = (ownPower, oppPower) => {
    const own = num(ownPower, 0);
    const opp = num(oppPower, 0);
    return own > 0 && opp > own ? (opp - own) / own : 0;
  };
  /** 配对差距取弱势方差值：强方相对弱方的超出比例，与上式正值口径一致 */
  const gapOf = (p1, p2) => {
    const a = num(p1, 0), b = num(p2, 0);
    if (a <= 0 || b <= 0) return 0;
    return a === b ? 0 : (Math.max(a, b) - Math.min(a, b)) / Math.min(a, b);
  };

  /** 连败保护：未触发战意且连败 ≥3 局时，下一局对手有效战力上限 −10% */
  const protectionCapApplies = (entry, opp, gap) => {
    if (loseStreakOf(entry) < streakThreshold || capDelta >= 0) return false;
    // 触发战意（弱势方差 >20%）时与连败保护互斥，不再附加对手战力上限
    const entryIsWeaker = num(entry.effectivePower, 0) < num(opp.effectivePower, 0);
    if (entryIsWeaker && gap > moraleThreshold + EPS) return false;
    return true;
  };

  // ---------- 结算：段位胜点、竞技点、战意与连败保护互斥 ----------
  const computeArenaPoints = (outcome, ownDiff, rank, withProtectionBonus) => {
    const base = num(basePoints[outcome], 0);
    const diffTerm = 1 + Math.min(Math.max(ownDiff, 0), powerDiffCap) * powerDiffFactor;
    return roundN(base * diffTerm * rankCoefOf(rank)
      + (withProtectionBonus ? protectionBonus : 0), 2);
  };

  const settlementPreviewOf = (entry, oppPower) => {
    const ownDiff = diffFromOwn(entry.effectivePower, oppPower);
    const moraleBuff = ownDiff > moraleThreshold + EPS ? { ...moraleCfg, active: true } : null;
    // 战意 buff 与连败保护互斥
    const protection = !moraleBuff && loseStreakOf(entry) >= streakThreshold
      ? { ...protectionCfg, active: true } : null;
    return {
      rankPoints: {
        win: num(rankPointsCfg.win, 20),
        lose: num(rankPointsCfg.lose, -15),
        draw: 0,
        separateFromArenaPoints: rankPointsCfg.separateFromArenaPoints !== false
      },
      rankCoefficient: rankCoefOf(entry.rank),
      powerDiff: ownDiff,
      moraleBuff,
      losingStreakProtection: protection,
      arenaPoints: {
        win: computeArenaPoints('win', ownDiff, entry.rank, Boolean(protection)),
        lose: computeArenaPoints('lose', ownDiff, entry.rank, Boolean(protection)),
        draw: computeArenaPoints('draw', ownDiff, entry.rank, Boolean(protection))
      }
    };
  };

  const settleMatch = (match, outcome) => {
    const raw = typeof outcome === 'object' && outcome !== null ? outcome.winner : outcome;
    const key = String(raw || '').toUpperCase();
    const winner = (key === 'A' || key === 'A_WIN' || key === 'WIN_A') ? 'A'
      : (key === 'B' || key === 'B_WIN' || key === 'WIN_B') ? 'B'
        : (key === 'DRAW' || key === 'TIE' || key === 'NONE') ? 'DRAW' : null;
    if (!winner) throw new Error(`settleMatch: 非法 outcome ${String(raw)}`);

    const sides = {};
    for (const side of ['a', 'b']) {
      const own = match[side];
      const opp = match[side === 'a' ? 'b' : 'a'];
      const result = winner === 'DRAW' ? 'draw' : (winner === side.toUpperCase() ? 'win' : 'lose');
      const ownDiff = diffFromOwn(own.effectivePower, opp.effectivePower);
      const preview = match.settlement[side];
      const protection = Boolean(preview.losingStreakProtection) && !preview.moraleBuff;
      const rankDelta = result === 'win' ? num(rankPointsCfg.win, 20)
        : result === 'lose' ? num(rankPointsCfg.lose, -15) : 0;
      const arena = computeArenaPoints(result, ownDiff, own.rank, protection);
      const p = getProfile(own.id);
      p.rating += rankDelta;
      p.rankPoints += rankDelta;
      p.arenaPoints = roundN(p.arenaPoints + arena, 2);
      p.loseStreak = result === 'win' ? 0
        : result === 'lose' ? p.loseStreak + 1 : p.loseStreak;
      p.matchesPlayed += 1;
      sides[own.id] = {
        side: side.toUpperCase(), result, rankPointsDelta: rankDelta,
        arenaPoints: arena, rankPointsTotal: p.rankPoints, arenaPointsTotal: p.arenaPoints,
        rating: p.rating, loseStreak: p.loseStreak,
        moraleBuff: preview.moraleBuff, losingStreakProtection: protection
      };
    }
    counters.settledTotal += 1;
    activeMatches.delete(match.battleId);
    return { battleId: match.battleId, outcome: winner, sides };
  };

  // ---------- 匹配产物 ----------
  const createMatch = (eA, eB, reason, tolerance) => {
    battleSeq += 1;
    const battleId = `B${pad(battleSeq)}`;
    // 5.1：masterSeed 服务端由 rng 派生（4 × 16bit → 16 位 hex，兼容 xoshiro256ss）
    let masterSeed = '';
    for (let i = 0; i < 4; i += 1) {
      masterSeed += Math.floor(unitRand(RNG_MATCH, { battleId }) * 0x10000)
        .toString(16).padStart(4, '0');
    }
    const firstMover = unitRand(RNG_INIT, { battleId }) < 0.5 ? eA.playerId : eB.playerId;
    const gap = gapOf(eA.effectivePower, eB.effectivePower);
    const diffA = diffFromOwn(eA.effectivePower, eB.effectivePower);
    const diffB = diffFromOwn(eB.effectivePower, eA.effectivePower);

    const sideOf = (entry, oppPower, ownDiff, oppositeSide) => {
      const settlement = settlementPreviewOf(entry, oppPower);
      return {
        id: entry.playerId,
        playerId: entry.playerId,
        ticketId: entry.ticketId,
        effectivePower: entry.effectivePower,
        basePower: entry.basePower ?? null,
        powerBonusSources: [...entry.powerBonusSources],
        rank: entry.rank,
        rating: entry.rating,
        build: clone(entry.build),
        profile: clone(entry.profile),
        joinedAtMs: entry.joinedAtMs,
        waitedSec: roundN(waitedSec(entry), 2),
        opponentEffectivePower: oppPower,
        powerDiff: ownDiff,
        isDisadvantaged: ownDiff > EPS,
        acceptablePowerDiff: roundN(tolerance, 4),
        moraleBuff: settlement.moraleBuff,
        losingStreakProtection: settlement.losingStreakProtection,
        rankPointsRules: settlement.rankPoints,
        arenaPointsRules: {
          base: { ...basePoints },
          powerDiffCap, powerDiffFactor, rankCoefficient: settlement.rankCoefficient,
          losingStreakProtectionBonus: protectionBonus
        },
        arenaPointsPreview: settlement.arenaPoints,
        oppositeSide
      };
    };

    const a = sideOf(eA, eB.effectivePower, diffA, 'b');
    const b = sideOf(eB, eA.effectivePower, diffB, 'a');
    const match = {
      battleId,
      masterSeed, // 仅服务端权威下发；客户端响应须剔除（serverOnly）
      serverOnly: ['masterSeed'],
      a, b,
      powerDiff: gap,
      effectivePowerDiff: { [a.id]: diffA, [b.id]: diffB },
      firstMover,
      firstMoverSide: firstMover === a.id ? 'A' : 'B',
      reason,
      tolerance: roundN(tolerance, 4),
      crossRank: eA.rank !== eB.rank,
      createdAtMs: clockMs,
      settlement: { a: settlementPreviewOf(eA, eB.effectivePower), b: settlementPreviewOf(eB, eA.effectivePower) }
    };
    // 非枚举结算方法：不扩张网关对外 API，供 M20/M21 在服务端裁定战果后调用
    Object.defineProperty(match, 'settle', { value: outcome => settleMatch(match, outcome), enumerable: false });
    activeMatches.set(battleId, match);

    counters.matchedTotal += 1;
    counters.waitSecSum += waitedSec(eA) + waitedSec(eB);
    counters.waitSecCount += 2;
    counters.maxWaitSec = Math.max(counters.maxWaitSec, waitedSec(eA), waitedSec(eB));
    if (reason === 'CROSS_RANK') counters.crossRankMatches += 1;
    if (reason === 'ONLY_TWO') counters.fallbackMatches += 1;
    return match;
  };

  /** 优先按等待时长（入队顺序）寻找首个合法配对；无合法对时按兜底规则处理 */
  const findEligiblePair = () => {
    const n = queue.length;
    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        const e1 = queue[i], e2 = queue[j];
        const sameRank = e1.rank === e2.rank;
        const cross = !sameRank && (crossRankOpen(e1) || crossRankOpen(e2));
        if (!sameRank && !cross) continue;
        const tolerance = Math.min(toleranceOf(e1), toleranceOf(e2));
        const gap = gapOf(e1.effectivePower, e2.effectivePower);
        if (gap > tolerance + EPS) continue;
        // 连败保护对手有效战力上限 −10%
        if (protectionCapApplies(e1, e2, gap) && e2.effectivePower
          > e1.effectivePower * (1 + tolerance + capDelta) + EPS) continue;
        if (protectionCapApplies(e2, e1, gap) && e1.effectivePower
          > e2.effectivePower * (1 + tolerance + capDelta) + EPS) continue;
        return { i, j, reason: cross ? 'CROSS_RANK' : 'SAME_RANK', tolerance };
      }
    }
    // 2.2 兜底：队列仅剩两人时无视战力差直接配对
    if (n === 2 && ignorePowerWhenOnlyTwo) {
      return { i: 0, j: 1, reason: 'ONLY_TWO', tolerance: maxTolerance };
    }
    return null;
  };

  const buildWaitingInfo = () => queue.map(entry => ({
    ticketId: entry.ticketId,
    playerId: entry.playerId,
    rank: entry.rank,
    rating: entry.rating,
    effectivePower: entry.effectivePower,
    basePower: entry.basePower ?? null,
    powerBonusSources: [...entry.powerBonusSources],
    acceptablePowerDiff: roundN(toleranceOf(entry), 4),
    waitedSec: roundN(waitedSec(entry), 2),
    queueSize: queue.length,
    crossRankOpen: crossRankOpen(entry),
    status: 'QUEUED',
    canCancel: true
  }));

  // ---------- 对外 API（精确四项） ----------
  function enqueue(player) {
    if (!player || player.id === undefined || player.id === null) {
      throw new Error('enqueue: player.id 必填');
    }
    const playerId = String(player.id);
    const existing = queue.find(e => e.playerId === playerId);
    if (existing) {
      return { ok: false, reason: 'ALREADY_QUEUED', ticketId: existing.ticketId, id: existing.ticketId,
        playerId, rank: existing.rank, effectivePower: existing.effectivePower,
        joinedAtMs: existing.joinedAtMs };
    }
    const p = getProfile(playerId);
    if (player.rating !== undefined) p.rating = num(player.rating, p.rating);
    if (player.arenaPoints !== undefined) p.arenaPoints = num(player.arenaPoints, p.arenaPoints);
    if (player.loseStreak !== undefined) p.loseStreak = num(player.loseStreak, p.loseStreak);

    ticketSeq += 1;
    const ticketId = `T${pad(ticketSeq)}`;
    const entry = {
      ticketId,
      playerId,
      rank: player.rank ?? rankOrder[0],
      effectivePower: num(player.effectivePower, 0),
      basePower: player.basePower ?? null,
      rating: p.rating,
      build: clone(player.build ?? null),
      profile: clone(player.profile ?? null),
      powerBonusSources: bonusSourcesOf(player),
      // 匹配中改配队按修改前快照进入战斗：此处冻结入队瞬间状态
      joinedAtMs: clockMs
    };
    queue.push(entry);
    counters.enqueuedTotal += 1;
    return { ok: true, ticketId, id: ticketId, playerId, rank: entry.rank,
      effectivePower: entry.effectivePower, joinedAtMs: clockMs };
  }

  function poll(dtMs) {
    clockMs += Math.max(0, num(dtMs, 0));
    const matches = [];
    let guard = 0;
    while (queue.length >= 2 && guard < 1000) {
      guard += 1;
      const pair = findEligiblePair();
      if (!pair) break;
      const eB = queue.splice(pair.j, 1)[0];
      const eA = queue.splice(pair.i, 1)[0];
      matches.push(createMatch(eA, eB, pair.reason, pair.tolerance));
    }
    return {
      matches,
      waiting: buildWaitingInfo(),
      elapsedMs: clockMs,
      queueSize: queue.length
    };
  }

  function cancel(playerId, opts = {}) {
    const id = String(playerId);
    const idx = queue.findIndex(e => e.playerId === id);
    if (idx >= 0) {
      const [entry] = queue.splice(idx, 1);
      counters.canceledTotal += 1;
      const reason = opts.reason || 'CANCEL';
      if (reason === 'DISCONNECT') counters.disconnectedTotal += 1;
      return { ok: true, state: 'CANCELED', playerId: id, ticketId: entry.ticketId,
        reason, requeued: [] };
    }
    // 已配对未开战时一方退出 → 对手重排（保留原等待起点）
    for (const [battleId, match] of activeMatches.entries()) {
      const sideKey = match.a.playerId === id ? 'a' : (match.b.playerId === id ? 'b' : null);
      if (!sideKey) continue;
      const oppSide = sideKey === 'a' ? 'b' : 'a';
      const opp = match[oppSide];
      activeMatches.delete(battleId);
      counters.canceledTotal += 1;
      counters.disconnectedTotal += 1;
      ticketSeq += 1;
      const ticketId = `T${pad(ticketSeq)}`;
      queue.push({
        ticketId,
        playerId: opp.playerId,
        rank: opp.rank,
        effectivePower: opp.effectivePower,
        basePower: opp.basePower,
        rating: opp.rating,
        build: clone(opp.build),
        profile: clone(opp.profile),
        powerBonusSources: [...opp.powerBonusSources],
        joinedAtMs: opp.joinedAtMs
      });
      return { ok: true, state: 'MATCHED_NOT_STARTED', playerId: id,
        battleId, ticketId, reason: opts.reason || 'DISCONNECT', requeued: [opp.playerId] };
    }
    return { ok: false, state: 'NOT_FOUND', playerId: id, reason: 'NOT_IN_QUEUE_OR_ACTIVE_MATCH' };
  }

  function stats() {
    const rankDistribution = {};
    for (const r of rankOrder) rankDistribution[r] = 0;
    for (const e of queue) rankDistribution[e.rank] = num(rankDistribution[e.rank], 0) + 1;
    const attempts = counters.matchedTotal * 2 + counters.canceledTotal;
    return {
      queueSize: queue.length,
      clockMs,
      elapsedSec: roundN(clockMs / 1000, 2),
      avgWaitSec: counters.waitSecCount ? roundN(counters.waitSecSum / counters.waitSecCount, 2) : 0,
      maxWaitSec: roundN(counters.maxWaitSec, 2),
      enqueuedTotal: counters.enqueuedTotal,
      matchedTotal: counters.matchedTotal,
      canceledTotal: counters.canceledTotal,
      disconnectedTotal: counters.disconnectedTotal,
      settledTotal: counters.settledTotal,
      crossRankMatches: counters.crossRankMatches,
      fallbackMatches: counters.fallbackMatches,
      matchSuccessRate: attempts ? roundN(counters.matchedTotal * 2 / attempts, 4) : 0,
      rankDistribution,
      acceptablePowerDiffRange: [initialTolerance, maxTolerance],
      crossRankAfterSec,
      waiting: buildWaitingInfo(),
      public: true,
      masterSeedExposed: false
    };
  }

  return { enqueue, poll, cancel, stats };
}
