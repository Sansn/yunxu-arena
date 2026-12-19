// main.js — 浏览器启动入口（零构建、零外部依赖，完整注入全部表现层与运行时模块）
import { CONFIG } from './01-config/index.js';
import * as derive from './02-core/derive.js';
import { createRngManager } from './02-core/rng.js';
import { buildActionQueue } from './02-core/turn-order.js';
import { decideCommand } from './03-decision/ai.js';
import { generateOpponent } from './03-decision/opponent-generator.js';
import { BattleSession } from './04-runtime/battle-session.js';
import { createSandboxRun } from './04-runtime/mode-sandbox.js';
import { getWeeklyWaves, createDraftSession } from './04-runtime/mode-wave.js';
import { createGateway } from './04-runtime/pvp-gateway.js';
import { createPvpServer } from './04-runtime/pvp-server.js';
import { settleBattle, formatBattleReport, buildReplayTimeline } from './05-meta/settlement.js';
import { createProgression } from './05-meta/progression.js';
import { createTeamBuilder } from './06-ui/team-builder/index.js';
import { createBattleView } from './06-ui/battle-view/index.js';
import { createShell } from './06-ui/shell/index.js';

function boot() {
  const root = document.getElementById('app');
  if (!root) { console.error('缺少挂载节点 #app'); return; }
  const progression = createProgression({ storage: window.localStorage, cfg: CONFIG });
  const runtime = {
    derive, createRngManager, buildActionQueue, decideCommand,
    generateOpponent, createSandboxRun, getWeeklyWaves, createDraftSession,
    createGateway, createPvpServer, settleBattle, formatBattleReport, buildReplayTimeline
  };
  const shell = createShell({
    root, cfg: CONFIG, progression, BattleSession,
    createTeamBuilder, createBattleView, runtime
  });
  shell.start();
  window.__YUNXU__ = { CONFIG, progression, shell, runtime };
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
