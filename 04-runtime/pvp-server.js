// 04-runtime/pvp-server.js — M20：实时 PVP 战斗服协议、交互仲裁与 9 状态重连机
// 唯一权威：docs/00-需求原文.md §5.1 / §7.4 / §7.5，00-contracts/{types.js,ids.js,runtime-api.md,precedence.md}，
//           01-config/matchmaking.json，04-runtime/battle-session.js（submitCommand/getEvents/getSnapshot）。
// 铁律：纯 ESM；只写本所有权路径；禁止 Math.random / Date.now / IO；时钟仅由 tick(dtMs) 驱动。
//       master_seed 仅驻留服务端，任何响应/事件/快照均不下发。
import { PROTO_VERSION } from '../00-contracts/types.js';

const SECRET_KEYS = new Set(['masterSeed', 'master_seed', 'masterSeedHex', 'master_seed_hex']);
const CLIENT_TYPES = new Set([
  'HELLO', 'MATCH_ENQUEUE', 'MATCH_CANCEL', 'COMMAND',
  'INTERACT_CHOICE', 'RECONNECT', 'HEARTBEAT', 'DISCONNECT'
]);
const ALIASES = Object.freeze({
  JOIN_QUEUE: 'MATCH_ENQUEUE',
  CANCEL_QUEUE: 'MATCH_CANCEL',
  SUBMIT_ACTION: 'COMMAND'
});
const STATE = Object.freeze({
  OFFLINE: 'OFFLINE', QUEUED: 'QUEUED', MATCHED: 'MATCHED',
  ACTIVE: 'ACTIVE', INTERACT_PENDING: 'INTERACT_PENDING',
  RECONNECTING: 'RECONNECTING', RECONNECTED: 'RECONNECTED',
  FORFEIT: 'FORFEIT', ENDED: 'ENDED'
});

const num = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const clone = v => {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(clone);
  const out = {};
  for (const k of Object.keys(v).sort()) out[k] = clone(v[k]);
  return out;
};
/** 递归剥离服务端机密（master_seed / masterSeed，及 BATTLE_START 派生 seed） */
function sanitize(value, inBattleStart = false) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(v => sanitize(v, inBattleStart));
  const out = {};
  for (const key of Object.keys(value).sort()) {
    if (SECRET_KEYS.has(key)) continue;
    if (inBattleStart && key === 'seed') continue;
    const nested = inBattleStart || (key === 'payload' && value.type === 'BATTLE_START');
    out[key] = sanitize(value[key], nested);
  }
  return out;
}
/** 无需宿主随机的服务端种子兜底（PVP 主种子仍只驻留服务端） */
function fallbackMasterSeed(battleId) {
  const text = `yunxu-pvp-server::${String(battleId)}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 + c, 0x85ebca6b) >>> 0;
  }
  return `pvp-${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function createPvpServer({ cfg, gateway } = {}) {
  if (!cfg) throw new Error('createPvpServer: cfg 必填');
  const proto = cfg.matchmaking?.interactionAndProtocol || {};
  const PROTO = proto.protoVersion || PROTO_VERSION;
  const INTERACT_MS = num(proto.interactTimeoutSec, 10) * 1000;
  const RECONNECT_MS = num(proto.reconnectWindowSec, 30) * 1000;

  // 私有状态：masterSeed 只存入 battles，绝不进入任何响应
  const clients = new Map();      // sessionId -> 客户端会话记录
  const battles = new Map();      // battleId -> 战斗记录（含私有 masterSeed）
  let nowMs = 0;                  // 唯一服务端时钟，仅 tick(dtMs) 推进
  let eventSerial = 0;            // 系统事件编号（STATE_SYNC / FORFEIT）
  const statsCounter = {
    requests: 0, duplicateSeq: 0, versionMismatch: 0, eventsBroadcast: 0,
    interactRequests: 0, interactTimeouts: 0, reconnects: 0, forfeits: 0
  };

  function response(req, type, { ok = true, stateVersion = 0, events = [], snapshot, error } = {}) {
    const out = {
      ok,
      type,
      seq: num(req?.seq ?? req?.payload?.seq, 0),
      stateVersion,
      events: events.map(ev => sanitize(ev)),
      serverTimeMs: nowMs,
      serverTs: nowMs,
      msgId: req?.msgId ?? null
    };
    if (snapshot !== undefined) out.snapshot = sanitize(snapshot);
    if (error !== undefined) out.error = { code: error.code, message: error.message };
    for (const ev of out.events) statsCounter.eventsBroadcast += 1;
    return out;
  }
  const errorOf = (code, message) => ({ code, message });

  function clientOf(sessionId) {
    return clients.get(sessionId) || null;
  }
  function ensureClient(sessionId, protoVersion = null) {
    let c = clients.get(sessionId);
    if (!c) {
      c = {
        sessionId,
        protoVersion: protoVersion || null,
        state: STATE.OFFLINE,
        maxSeq: 0,
        battleId: null,
        side: null,
        disconnectTs: null,
        lastDeliveredVersion: 0,
        systemEvents: []
      };
      clients.set(sessionId, c);
    }
    return c;
  }
  function versionOk(req, client, type) {
    const offered = req?.payload?.protoVersion ?? req?.protoVersion ?? null;
    if (offered !== null && offered !== PROTO) return false;
    if (type === 'HELLO') return (req?.payload?.protoVersion ?? req?.protoVersion) === PROTO;
    if (client.protoVersion && client.protoVersion !== PROTO) return false;
    return true;
  }
  function rejectVersion(req, type) {
    statsCounter.versionMismatch += 1;
    const offered = req?.payload?.protoVersion ?? req?.protoVersion ?? '未知';
    return response(req, type, {
      ok: false,
      stateVersion: 0,
      error: errorOf('VERSION_MISMATCH',
        `协议版本不兼容：客户端 ${offered}，服务端 ${PROTO}；请升级客户端，不静默降级，旧客户端仅进入单人模式`)
    });
  }

  function pushSystemEvent(client, type, payload) {
    eventSerial += 1;
    client.systemEvents.push({
      eventId: eventSerial,
      type,
      stateVersion: num(client.lastDeliveredVersion, 0),
      payload: clone(payload),
      rollLogs: []
    });
  }
  function takeClientDelta(client, battle, sinceVersion = null) {
    const from = sinceVersion !== null
      ? Math.max(0, num(sinceVersion, 0))
      : Math.max(0, num(client.lastDeliveredVersion, 0));
    const events = [];
    if (client.systemEvents.length) events.push(...client.systemEvents.splice(0));
    if (battle) {
      for (const ev of battle.events) {
        if (ev.stateVersion > from) events.push(sanitize(ev));
      }
    }
    if (battle) client.lastDeliveredVersion = Math.max(client.lastDeliveredVersion, battle.stateVersion);
    return events;
  }

  /** 从 BattleSession 拉取新事件与快照，维护 stateVersion 单调递增与交互挂起 */
  function syncBattle(battle) {
    const session = battle.session;
    if (!session) return;
    const snap = typeof session.getSnapshot === 'function' ? session.getSnapshot() : {};
    const since = battle.consumedVersion;
    const fresh = typeof session.getEvents === 'function' ? session.getEvents(since) : [];
    for (const ev of fresh) {
      const rawVersion = num(ev.stateVersion, 0);
      // 保留内核原始版本号；仅在发生回落/冲突时抬升，保证 stateVersion 单调递增
      const version = Math.max(battle.stateVersion + 1, rawVersion);
      const copy = clone(ev);
      copy.stateVersion = version;
      battle.events.push(copy);
      battle.stateVersion = version;
      battle.consumedVersion = Math.max(battle.consumedVersion, rawVersion);
    }
    battle.snapshot = sanitize(snap);
    if (snap.result) battle.result = clone(snap.result);
    _syncInteract(battle, snap);
    if (battle.result || snap.result) battle.status = 'ENDED';
    // 同步双方客户端状态
    for (const side of ['A', 'B']) {
      const c = clientOf(battle.sides[side]);
      if (!c || c.state === STATE.FORFEIT || c.state === STATE.ENDED) continue;
      if (battle.status === 'ENDED') {
        c.state = STATE.ENDED;
      } else if (c.state === STATE.RECONNECTING) {
        // 保持断线重连窗口，不提前恢复
      } else if (battle.interact && battle.interact.ownerSide === side) {
        c.state = STATE.INTERACT_PENDING;
      } else if (c.state === STATE.INTERACT_PENDING || c.state === STATE.RECONNECTED) {
        c.state = STATE.ACTIVE;
      }
    }
  }

  function _syncInteract(battle, snap) {
    const pending = (snap.pendingInteractions || [])[0] || null;
    if (!pending) {
      battle.interact = null;
      return;
    }
    if (!battle.interact || battle.interact.id !== pending.id) {
      const timeoutMs = num(pending.timeoutSec, 0) > 0
        ? num(pending.timeoutSec) * 1000
        : num(proto.interactTimeoutSec, 10) * 1000;
      const effectiveMs = timeoutMs > 0 ? timeoutMs : INTERACT_MS;
      battle.interact = {
        id: pending.id,
        ownerSide: String(pending.ownerId || pending.side || 'A')[0] === 'B' ? 'B' : 'A',
        legalTargets: [...(pending.legalTargets || [])],
        round: num(pending.round, num(snap.round, 0)),
        deadlineMs: nowMs + effectiveMs,
        totalMs: effectiveMs,
        remainingMs: effectiveMs,
        clockSuspended: pending.clockSuspended !== false
      };
      statsCounter.interactRequests += 1;
      // 7.5：INTERACT_REQUEST.payload 携带 legalTargets[] 与 10 秒 deadlineTs
      for (let i = battle.events.length - 1; i >= 0; i -= 1) {
        if (battle.events[i].type === 'INTERACT_REQUEST') {
          battle.events[i].payload = {
            ...battle.events[i].payload,
            legalTargets: [...battle.interact.legalTargets],
            deadlineTs: battle.interact.deadlineMs,
            remainingMs: battle.interact.remainingMs,
            clockSuspended: true,
            round: battle.interact.round
          };
          break;
        }
      }
    } else {
      battle.interact.remainingMs = Math.max(0, battle.interact.deadlineMs - nowMs);
    }
  }

  function publicSnapshot(battle) {
    const snap = clone(battle.snapshot || {});
    snap.stateVersion = battle.stateVersion;
    snap.status = battle.status;
    snap.serverTimeMs = nowMs;
    snap.battleClockMs = battle.clockMs;
    snap.result = battle.result || snap.result || null;
    snap.interact = battle.interact
      ? {
        id: battle.interact.id,
        ownerSide: battle.interact.ownerSide,
        legalTargets: [...battle.interact.legalTargets],
        round: battle.interact.round,
        deadlineTs: battle.interact.deadlineMs,
        remainingMs: Math.max(0, battle.interact.deadlineMs - nowMs),
        clockSuspended: battle.interact.clockSuspended
      }
      : null;
    if (Array.isArray(snap.pendingInteractions) && snap.pendingInteractions.length && battle.interact) {
      snap.pendingInteractions[0] = {
        ...snap.pendingInteractions[0],
        legalTargets: [...battle.interact.legalTargets],
        deadlineTs: battle.interact.deadlineMs,
        remainingMs: Math.max(0, battle.interact.deadlineMs - nowMs),
        clockSuspended: true
      };
    }
    return sanitize(snap);
  }

  function emitSynthetic(battle, type, payload, round = 0) {
    battle.eventSerial = (battle.eventSerial || 0) + 1;
    battle.stateVersion += 1;
    const ev = {
      eventId: battle.eventSerial,
      type,
      stateVersion: battle.stateVersion,
      round,
      actionSeq: 0,
      actorId: null,
      targetIds: [],
      payload: clone(payload),
      rollLogs: []
    };
    battle.events.push(ev);
    return ev;
  }

  /** 10s 超时或断线：视为放弃交互，不判负 */
  function abandonInteraction(battle, reason) {
    if (!battle.interact || !battle.session) return false;
    const before = battle.events.length;
    try {
      battle.session.submitCommand({ type: 'INTERACT_TIMEOUT', choice: null });
    } catch {
      // 战斗已结束时忽略
    }
    syncBattle(battle);
    battle.interact = null;
    if (reason === 'INTERACT_TIMEOUT') {
      statsCounter.interactTimeouts += 1;
      for (let i = before; i < battle.events.length; i += 1) {
        if (battle.events[i].type === 'INTERACT_RESOLVE') {
          battle.events[i].payload = { ...battle.events[i].payload, timeout: true, code: 'INTERACT_TIMEOUT' };
        }
      }
    }
    return true;
  }

  /** 断线 >30s：按 2.2 另一方判胜 */
  function forfeitBattle(battle, loserSide, reason = 'DISCONNECT_TIMEOUT') {
    if (battle.status === 'ENDED') return false;
    const winner = loserSide === 'A' ? 'B' : 'A';
    battle.status = 'ENDED';
    battle.interact = null;
    battle.result = { winner, endReason: 'FORFEIT', forfeitSide: loserSide, reason, rounds: num(battle.snapshot?.round, 0) };
    emitSynthetic(battle, 'BATTLE_END', {
      winner, endReason: 'FORFEIT', forfeitSide: loserSide, reason,
      timeoutMs: RECONNECT_MS, rounds: num(battle.snapshot?.round, 0)
    }, num(battle.snapshot?.round, 0));
    statsCounter.forfeits += 1;
    const loser = clientOf(battle.sides[loserSide]);
    const winnerClient = clientOf(battle.sides[winner]);
    if (loser) {
      loser.state = STATE.FORFEIT;
      pushSystemEvent(loser, 'STATE_SYNC', { state: STATE.FORFEIT, battleId: battle.battleId, reason });
    }
    if (winnerClient) {
      winnerClient.state = STATE.ENDED;
      pushSystemEvent(winnerClient, 'STATE_SYNC', { state: STATE.ENDED, battleId: battle.battleId, winner, reason });
    }
    return true;
  }

  function markDisconnect(client) {
    if (!client) return;
    client.disconnectTs = nowMs;
    if (client.state === STATE.QUEUED) {
      if (gateway && typeof gateway.cancel === 'function') gateway.cancel(client.sessionId);
      client.state = STATE.OFFLINE;
      client.battleId = null;
      client.side = null;
      return;
    }
    if (client.state === STATE.MATCHED) {
      // 已配对未开战一方退出：对手重排
      if (gateway && typeof gateway.cancel === 'function') gateway.cancel(client.sessionId);
      client.state = STATE.OFFLINE;
      return;
    }
    if (![STATE.ACTIVE, STATE.INTERACT_PENDING, STATE.RECONNECTED].includes(client.state)) return;
    // 7.4／2.2：交互决策期间断线视为放弃、不判负；7.5 重连算法要求保留并恢复剩余倒计时（不重置 10s），
    // 故挂起的交互继续走 10s 倒计时并在到期时以 ABANDON 结算，期间及到期均不判负；30s 未重连才判负。
    client.state = STATE.RECONNECTING;
  }

  function handleMatch(m) {
    if (!m || typeof m !== 'object') return;
    const pair = Array.isArray(m.players) ? m.players
      : (Array.isArray(m.pair) ? m.pair
        : [m.playerA ?? m.sessionA ?? m.a, m.playerB ?? m.sessionB ?? m.b]);
    const ids = pair.map(p => {
      if (typeof p === 'string') return p;
      return p?.sessionId ?? p?.playerId ?? p?.id ?? null;
    }).filter(Boolean);
    for (const id of ids) {
      const c = ensureClient(id);
      if (c.state === STATE.OFFLINE || c.state === STATE.QUEUED || c.state === STATE.MATCHED) {
        c.state = STATE.MATCHED;
        pushSystemEvent(c, 'STATE_SYNC', { state: STATE.MATCHED, battleId: m.battleId ?? null });
      }
    }
  }

  function addSession(input) {
    if (!input) throw new Error('addSession: 需要 BattleSession 或战斗描述对象');
    const session = input.session || (typeof input.submitCommand === 'function' ? input : null);
    const battleId = input.battleId ?? session?.battleId ?? session?.state?.battleId;
    if (!battleId) throw new Error('addSession: 缺少 battleId');
    const masterSeed = input.masterSeed ?? session?.masterSeed ?? session?.state?.masterSeed ?? fallbackMasterSeed(battleId);
    const prev = battles.get(battleId);
    const sides = { A: null, B: null };
    const provided = input.sessionIds || input.players || null;
    if (provided) {
      const list = Array.isArray(provided) ? provided : [provided.A ?? provided.a, provided.B ?? provided.b];
      sides.A = typeof list[0] === 'string' ? list[0] : (list[0]?.sessionId ?? list[0]?.playerId ?? null);
      sides.B = typeof list[1] === 'string' ? list[1] : (list[1]?.sessionId ?? list[1]?.playerId ?? null);
    }
    if (!sides.A && typeof input.sideA === 'string' && clients.has(input.sideA)) sides.A = input.sideA;
    if (!sides.B && typeof input.sideB === 'string' && clients.has(input.sideB)) sides.B = input.sideB;
    if (!sides.A || !sides.B) {
      const waiting = [...clients.values()]
        .filter(c => c.battleId === battleId || c.state === STATE.MATCHED || c.state === STATE.QUEUED)
        .sort((x, y) => x.sessionId.localeCompare(y.sessionId));
      if (!sides.A) sides.A = waiting[0]?.sessionId ?? null;
      if (!sides.B) sides.B = waiting[1]?.sessionId ?? null;
    }
    const battle = {
      battleId,
      session,
      masterSeed, // 仅服务端持有
      sides,
      status: 'ACTIVE',
      events: [],
      eventSerial: 0,
      stateVersion: prev ? prev.stateVersion : 0,
      consumedVersion: prev ? prev.consumedVersion : 0,
      clockMs: prev ? prev.clockMs : 0,
      snapshot: null,
      result: null,
      interact: null
    };
    battles.set(battleId, battle);
    if (session && typeof session.state === 'undefined' && typeof session.start === 'function') session.start();
    syncBattle(battle);
    battle.eventSerial = battle.events.reduce((m, e) => Math.max(m, num(e.eventId, 0)), 0);
    for (const side of ['A', 'B']) {
      const c = clientOf(sides[side]);
      if (c && c.state !== STATE.FORFEIT) {
        c.battleId = battleId;
        c.side = side;
        c.state = battle.interact && battle.interact.ownerSide === side ? STATE.INTERACT_PENDING : STATE.ACTIVE;
        c.disconnectTs = null;
        pushSystemEvent(c, 'STATE_SYNC', { state: c.state, battleId, side, stateVersion: battle.stateVersion });
      }
    }
    return { battleId, stateVersion: battle.stateVersion, status: battle.status };
  }

  function getSession(battleId) {
    const battle = battles.get(battleId);
    if (!battle) return null;
    return {
      battleId: battle.battleId,
      status: battle.status,
      stateVersion: battle.stateVersion,
      sides: { ...battle.sides },
      result: battle.result ? clone(battle.result) : null,
      interact: battle.interact ? {
        id: battle.interact.id,
        ownerSide: battle.interact.ownerSide,
        legalTargets: [...battle.interact.legalTargets],
        deadlineTs: battle.interact.deadlineMs,
        remainingMs: Math.max(0, battle.interact.deadlineMs - nowMs)
      } : null,
      snapshot: publicSnapshot(battle)
    };
  }

  function handleRequest(req) {
    statsCounter.requests += 1;
    if (!req || typeof req !== 'object') {
      return response(req, 'INVALID', { ok: false, error: errorOf('SEQ_OUT_OF_ORDER', '非法请求信封') });
    }
    const payload = (req.payload && typeof req.payload === 'object') ? req.payload : {};
    const rawType = req.type || payload.type;
    const type = ALIASES[rawType] || rawType;
    const sessionId = req.sessionId ?? payload.sessionId ?? null;
    const seq = req.seq ?? payload.seq;
    if (!sessionId || !Number.isInteger(seq) || seq < 1) {
      return response(req, type || 'INVALID', {
        ok: false, error: errorOf('SEQ_OUT_OF_ORDER', 'ClientRequest 要求 sessionId 与 integer seq >= 1')
      });
    }
    if (!CLIENT_TYPES.has(type)) {
      return response(req, type, { ok: false, error: errorOf('SEQ_OUT_OF_ORDER', `未登记消息类型: ${type}`) });
    }
    const client = clientOf(sessionId);
    if (!versionOk(req, client, type)) return rejectVersion(req, type);
    // 按 sessionId 去重：<= 已处理最大值 → SEQ_DUPLICATE，不重复执行
    if (seq <= (client?.maxSeq || 0)) {
      statsCounter.duplicateSeq += 1;
      const battle = battles.get(client.battleId);
      return response(req, type, {
        ok: false,
        stateVersion: battle ? battle.stateVersion : 0,
        error: errorOf('SEQ_DUPLICATE', `重复/乱序 seq=${seq}（已处理至 ${client.maxSeq}），不重复执行`)
      });
    }
    const c = ensureClient(sessionId, req.payload?.protoVersion ?? req.protoVersion ?? null);
    c.maxSeq = seq;
    if (c.disconnectTs !== null) c.disconnectTs = null;

    switch (type) {
      case 'HELLO': {
        c.protoVersion = PROTO;
        return response(req, 'HELLO', {
          stateVersion: battles.get(c.battleId)?.stateVersion ?? 0,
          events: takeClientDelta(c, battles.get(c.battleId) || null),
          snapshot: c.battleId && battles.has(c.battleId) ? publicSnapshot(battles.get(c.battleId)) : undefined
        });
      }
      case 'MATCH_ENQUEUE': {
        if (gateway && typeof gateway.enqueue === 'function') {
          gateway.enqueue({ ...clone(payload), sessionId, playerId: payload.playerId || sessionId, protoVersion: PROTO });
        }
        c.state = STATE.QUEUED;
        c.battleId = null;
        c.side = null;
        return response(req, 'MATCH_ENQUEUE', {
          stateVersion: 0,
          events: takeClientDelta(c, null)
        });
      }
      case 'MATCH_CANCEL': {
        if (gateway && typeof gateway.cancel === 'function') gateway.cancel(payload.playerId || sessionId);
        c.state = STATE.OFFLINE;
        c.battleId = null;
        c.side = null;
        return response(req, 'MATCH_CANCEL', { stateVersion: 0, events: takeClientDelta(c, null) });
      }
      case 'DISCONNECT': {
        markDisconnect(c);
        const battle = battles.get(c.battleId);
        return response(req, 'DISCONNECT', {
          stateVersion: battle ? battle.stateVersion : 0,
          events: takeClientDelta(c, battle || null)
        });
      }
      case 'RECONNECT': {
        const battleId = payload.battleId ?? req.battleId ?? c.battleId;
        const battle = battles.get(battleId);
        if (!battle) {
          return response(req, 'RECONNECT', {
            ok: false,
            stateVersion: 0,
            error: errorOf('SESSION_EXPIRED', `战斗 ${battleId || '空'} 不存在或已结束`)
          });
        }
        if (c.disconnectTs !== null && nowMs - c.disconnectTs > RECONNECT_MS) {
          const side = c.side || (battle.sides.A === sessionId ? 'A' : 'B');
          forfeitBattle(battle, side, 'SESSION_EXPIRED');
          return response(req, 'RECONNECT', {
            ok: false,
            stateVersion: battle.stateVersion,
            events: takeClientDelta(c, battle),
            error: errorOf('SESSION_EXPIRED', `断线超过 ${RECONNECT_MS}ms，按 2.2/7.5 判负`)
          });
        }
        // 补发增量（不重发全量），且不重置交互倒计时
        const since = payload.lastVersion ?? payload.lastStateVersion ?? c.lastDeliveredVersion;
        const delta = takeClientDelta(c, battle, since);
        c.battleId = battleId;
        if (!c.side) c.side = battle.sides.A === sessionId ? 'A' : (battle.sides.B === sessionId ? 'B' : null);
        c.disconnectTs = null;
        c.state = battle.status === 'ENDED' ? STATE.ENDED
          : (battle.interact && battle.interact.ownerSide === c.side ? STATE.INTERACT_PENDING : STATE.RECONNECTED);
        if (c.state === STATE.RECONNECTED) c.state = STATE.ACTIVE;
        statsCounter.reconnects += 1;
        return response(req, 'RECONNECT', {
          stateVersion: battle.stateVersion,
          events: delta,
          snapshot: publicSnapshot(battle)
        });
      }
      case 'COMMAND': {
        const battleId = payload.battleId ?? req.battleId ?? c.battleId;
        const battle = battles.get(battleId);
        if (!battle || battle.status === 'ENDED') {
          return response(req, 'COMMAND', {
            ok: false, stateVersion: battle ? battle.stateVersion : 0,
            error: errorOf('SESSION_EXPIRED', '战斗不存在或已结束')
          });
        }
        if (c.state === STATE.RECONNECTING) {
          return response(req, 'COMMAND', {
            ok: false, stateVersion: battle.stateVersion,
            error: errorOf('SESSION_EXPIRED', '断线状态需先 RECONNECT')
          });
        }
        if (battle.interact) {
          return response(req, 'COMMAND', {
            ok: false, stateVersion: battle.stateVersion,
            events: takeClientDelta(c, battle),
            error: errorOf('STATE_STALE', '交互法宝挂起中，战斗时钟已挂起；需提交 INTERACT_CHOICE')
          });
        }
        const command = payload.command ?? req.command ?? (payload.actorId ? payload : null);
        if (!command || typeof command !== 'object') {
          return response(req, 'COMMAND', {
            ok: false, stateVersion: battle.stateVersion,
            error: errorOf('SEQ_OUT_OF_ORDER', 'COMMAND 缺少 command')
          });
        }
        let result;
        try {
          result = battle.session.submitCommand({ ...clone(command), seq });
        } catch (e) {
          return response(req, 'COMMAND', {
            ok: false, stateVersion: battle.stateVersion,
            error: errorOf('STATE_STALE', e?.message || '命令执行失败')
          });
        }
        syncBattle(battle);
        return response(req, 'COMMAND', {
          ok: result?.ok !== false,
          stateVersion: battle.stateVersion,
          events: takeClientDelta(c, battle),
          snapshot: publicSnapshot(battle),
          error: result?.ok === false ? errorOf('STATE_STALE', String(result.error)) : undefined
        });
      }
      case 'INTERACT_CHOICE': {
        const battleId = payload.battleId ?? req.battleId ?? c.battleId;
        const battle = battles.get(battleId);
        if (!battle || !battle.interact) {
          return response(req, 'INTERACT_CHOICE', {
            ok: false, stateVersion: battle ? battle.stateVersion : 0,
            error: errorOf('INTERACT_TIMEOUT', '当前无待处理交互或已超时（视为放弃，不判负）')
          });
        }
        if (battle.interact.ownerSide !== c.side) {
          return response(req, 'INTERACT_CHOICE', {
            ok: false, stateVersion: battle.stateVersion,
            error: errorOf('STATE_STALE', '交互选择须由法宝持有方提交')
          });
        }
        if (nowMs > battle.interact.deadlineMs) {
          abandonInteraction(battle, 'INTERACT_TIMEOUT');
          return response(req, 'INTERACT_CHOICE', {
            ok: false, stateVersion: battle.stateVersion,
            events: takeClientDelta(c, battle),
            error: errorOf('INTERACT_TIMEOUT', '交互已超过 10 秒倒计时，视为放弃，不判负')
          });
        }
        const choice = payload.choice ?? payload.targetId ?? null;
        const abandon = choice === null || choice === false || choice === 'abandon'
          || payload.abandon === true;
        const cmd = {
          type: abandon ? 'INTERACT_TIMEOUT' : 'INTERACT_CHOICE',
          choice: abandon ? null : choice,
          targetIds: payload.targetIds || (choice ? [choice] : [])
        };
        battle.session.submitCommand(cmd);
        syncBattle(battle);
        battle.interact = null;
        c.state = battle.status === 'ENDED' ? STATE.ENDED : STATE.ACTIVE;
        return response(req, 'INTERACT_CHOICE', {
          stateVersion: battle.stateVersion,
          events: takeClientDelta(c, battle),
          snapshot: publicSnapshot(battle)
        });
      }
      case 'HEARTBEAT':
      default: {
        const battle = battles.get(payload.battleId ?? c.battleId);
        return response(req, 'HEARTBEAT', {
          stateVersion: battle ? battle.stateVersion : 0,
          events: takeClientDelta(c, battle || null, payload.lastVersion ?? null),
          snapshot: payload.includeSnapshot && battle ? publicSnapshot(battle) : undefined
        });
      }
    }
  }

  function tick(dtMs) {
    const step = Math.max(0, num(dtMs, 0));
    nowMs += step;
    if (gateway && typeof gateway.poll === 'function') {
      const polled = gateway.poll(step);
      const matches = Array.isArray(polled) ? polled
        : (Array.isArray(polled?.matches) ? polled.matches
          : (Array.isArray(polled?.pairs) ? polled.pairs : []));
      for (const m of matches) handleMatch(m);
    }
    const ids = [...battles.keys()].sort();
    for (const id of ids) {
      const battle = battles.get(id);
      if (battle.status === 'ENDED') continue;
      syncBattle(battle);
      // 10s 交互倒计时：期间战斗时钟挂起
      if (battle.interact) {
        battle.interact.remainingMs = Math.max(0, battle.interact.deadlineMs - nowMs);
        if (nowMs >= battle.interact.deadlineMs) {
          abandonInteraction(battle, 'INTERACT_TIMEOUT');
        }
      } else {
        battle.clockMs += step;
      }
      // 断线超过 30s：SESSION_EXPIRED → FORFEIT
      for (const side of ['A', 'B']) {
        const c = clientOf(battle.sides[side]);
        if (c && c.state === STATE.RECONNECTING && c.disconnectTs !== null
          && nowMs - c.disconnectTs > RECONNECT_MS) {
          forfeitBattle(battle, side, 'DISCONNECT_TIMEOUT');
          break;
        }
      }
    }
    return { serverTimeMs: nowMs, battles: battles.size };
  }

  function stats() {
    let active = 0;
    let ended = 0;
    let pending = 0;
    for (const b of battles.values()) {
      if (b.status === 'ENDED') ended += 1;
      else active += 1;
      if (b.interact) pending += 1;
    }
    return {
      ...statsCounter,
      serverTimeMs: nowMs,
      protoVersion: PROTO,
      clients: clients.size,
      battles: battles.size,
      activeBattles: active,
      endedBattles: ended,
      pendingInteractions: pending
    };
  }

  return { handleRequest, tick, addSession, getSession, stats };
}
