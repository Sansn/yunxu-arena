# 决策 / 编排 / 元系统接口契约（Wave 3–4 冻结）

## M14 `03-decision/ai.js`
`decideCommand(state, actor, cfg, rng, difficulty) -> Command`
- difficulty 取 `cfg.matchmaking.difficulties` 中的 `切磋|进阶|论道`，准确率 0.70 / 0.90 / 1.00（只改决策准确率，不改数值）；使用 `rng.roll('RNG_AI', accuracy, {...})`。
- 按 4.2 行为权重矩阵（7 类行为 × 3 类局势）与 5 类动态调整选技能/目标；论道级启动集火协同（对低血/高威胁目标权重 ×2.0）；灵宠守护主人 +0.15。
- 只产出 Command，不修改 BattleState。

## M15 `03-decision/opponent-generator.js`
`generateOpponent(playerBuild, profile, cfg, rng) -> Build`
- 按 2.2 单人：目标战力 D 公式、T' 动态调整、5 类抽样权重、±3%/±5% 误差、五行混编均值≥0.9 时同权重替换、周常 `flags.invertFiveElements`；返回完整合法 Build（含战前公示数据）。

## M16 `04-runtime/battle-session.js`（唯一编排者）
```js
export class BattleSession {
  constructor({ cfg, buildA, buildB, masterSeed, battleId, mode='SINGLE', difficulty='进阶', waveConfig=null, sideA='A', sideB='B' })
  start() -> BattleState
  submitCommand(command) -> { ok:boolean, error?:string, events:BattleEvent[], state:BattleState }
  runToEnd(maxSteps=1200) -> BattleState
  getSnapshot() -> { stateVersion, round, queue, units, pendingInteractions, result }
  getEvents(sinceVersion=0) -> BattleEvent[]
}
```
- 必须注入 `CoreServices` 把 M10/M11/M12/M13 连接起来；单人模式 side B 由 M14 自动决策，PVP 模式两侧由 submitCommand 驱动；交互法宝通过 `pendingInteractions` 挂起并等待 `INTERACT_CHOICE` 命令。
- 每个 action 严格按 `00-contracts/hooks.md` 18 Hook 顺序推进；所有 `rng.drainLogs()` 附到对应事件；`events[]` 是实时日志与回放的唯一数据源。

## M17 `04-runtime/mode-sandbox.js`
`createSandboxRun({ cfg, build, rng, demo=true }) -> { currentLayer, room, state, nextRoom(), resolveRoom(choice), getDrops() }`
- 5 层循环、房间类型权重、层级系数、精英×1.3、Boss 2.6 覆盖与两阶段（读条/转阶段）、祝福 3 选 1 去重与叠加上限、事件 2 选 1、休息回复 30%、掉落；祝福仅本局生效。

## M18 `04-runtime/mode-wave.js`
`getWeeklyWaves(dateKey, cfg, rng) -> { p, c, l, invertFiveElements, desc[] }`；
`createDraftSession({ cfg, rng }) -> { ban(sectId), pick(sectId), state, done }`
- 每周三条规则按 P→C→L 顺序结算与冲突优先级；BP 轮流禁门派+选 5 人；C5 与生成端共用 `invertFiveElements`。

## M19 `04-runtime/pvp-gateway.js`
`createGateway({ cfg, rng }) -> { enqueue(player), poll(dtMs), cancel(playerId), stats() }`
- 段位→±8% 每 3s +4% 至 40%→15s 跨段→两人无视战力差；断线、段位胜点 ±20/−15、竞技点公式、战意 buff 与连败保护互斥。

## M20 `04-runtime/pvp-server.js`
`createPvpServer({ cfg, gateway }) -> { handleRequest(req), tick(dtMs), addSession(session), getSession(battleId) }`
- ClientRequest/ServerResponse（seq 去重、stateVersion 单调广播、事件增量、protoVersion 握手拒绝、交互法宝挂起 10s 超时视为放弃不判负、30s 断线判负、9 状态重连机）；`master_seed` 绝不下发客户端。

## M21 `05-meta/settlement.js`
`settleBattle(state, cfg, meta) -> { lastBattle, rewards, mvp, stats }`；
`formatBattleReport(state, settlement) -> { title, rows, mvpText, highlights }`；
`buildReplayTimeline(state) -> { events, maxVersion, rounds }`
- 分角色统计、MVP、逐项算式日志、回放进度条与实时日志同源。

## M22 `05-meta/progression.js`
`createProgression({ storage, cfg }) -> { getProfile(), savePreset(slot, build), switchPreset(slot), exportSave(), importSave(text), migrate(raw), spend(kind, amount, reason), grant(kind, amount, reason), buy(item), upgradePet(petId), resetPoints(slot), reforgePreview(equip, lockedIdx, rng), getTickets(), consumeTicket(), getEconomy() }`
- 5 预设槽（单人/PVP 独立命名）、导入导出与旧版单宠迁移、声望/竞技点/段位/挑战券（每周5张，Demo 不消耗）、品质解锁、加点重置、淬炼预览。
