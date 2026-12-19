# 《云墟仙战·擂台录》Agent 交接文档 — 剩余修复项、验证缺口与执行指南

> 交接时间：2026-12-19　交接对象：接手的 AI Agent（下称"执行 Agent"）
> 需求原文：`docs/00-需求原文.md`　架构方案：`docs/01-架构与模块方案.md`　优先级合同：`00-contracts/precedence.md`
> 本文所有修复都必须以 `docs/00-需求原文.md` 为唯一事实来源；与 `00-contracts/precedence.md` 的 R1–R15 冲突时以合同为准。

---

## 1. 项目速览

- 路径：`E:\AIchat\yunxu-arena`（纯原生 ESM，零第三方依赖，Node ≥ 22）
- 类型：修仙回合制 5v5 策略擂台（单人 PVE / 实时 PVP / 云墟秘境 / 周常灵波 / 养成），浏览器运行
- 启动：`node server.js`（默认 http://127.0.0.1:4173，端口受 `PORT` 环境变量控制）
- 线上地址：`https://yunxu-arena-77289.app.workbuddy.host/?sharecode=DPPJQOLEER`（静态文件带 `?sharecode=DPPJQOLEER` 才能访问）
- 结构：

| 目录 | 职责 | 关键文件 |
|---|---|---|
| `00-contracts/` | 合同与表达式引擎（**只读，勿改**） | `precedence.md`（R1–R15 仲裁）、`expr.js`（白名单表达式） |
| `01-config/` | 22 份 JSON 配置，由 `07-verify/build-config.mjs` 生成 `01-config/index.js` | `constants/attributes/sects/daoyun/hero-skills/pets/pet-skills/bonds/cooperations/equipment/sets/artifacts/potions/statuses/elements/reactions/waves/blessings/events/economy/matchmaking/pacing` |
| `02-core/` | 纯规则内核（无 DOM/无时钟/确定性） | `effect-dsl.js`（钩子执行器，核心）、`derive.js`（属性/战力派生）、`calc-damage.js`、`status-reactions.js`、`lifecycle.js`（伤害/倒地/胜负）、`turn-order.js`、`rng.js` |
| `03-decision/` | AI 决策与对手生成 | `opponent-generator.js` 等 |
| `04-runtime/` | 会话与模式 | `battle-session.js`（**主状态机**）、`mode-sandbox.js`(秘境/事件房)、`mode-wave.js`(周常灵波/BP)、`pvp-gateway.js`、`pvp-server.js` |
| `05-meta/` | 局外养成/结算/存档 | `settlement.js`、`progression.js` |
| `06-ui/` | 视图 | `shell/index.js`（外层壳）、`battle-view/index.js`（战斗与提示框）、`team-builder/index.js` |
| `07-verify/` | 测试与验收 | `build-config.mjs`、`run-tests.mjs`（单测 211 条）、`run-all.mjs`、`audit-mechanics.mjs`、`pacing.mjs`、`browser-e2e.mjs`、`tests/*.test.mjs` |

### 硬约束（违反即返工）

1. **只使用免费资源**：不得调用任何付费模型/API/额度；需要模型时只用当前平台免费列表（如 Hy4 flash）。免费额度耗尽应停止并等待，不要自费续跑。
2. **零第三方依赖**：不得 `npm install` 引入运行时依赖；只用 Node 内置模块与原生浏览器 API。不要改 `package.json` 的 `type:"module"`。
3. **改 `01-config/*.json` 后必须运行 `node 07-verify/build-config.mjs`**，直到输出 `CONFIG OK: 22 文件, 174 个规范 ID`，否则 `01-config/index.js` 与实际配置不一致。
4. **不得修改 `00-contracts/`**（R1–R15 与表达式白名单），也不得修改配置中的 canonical ID。
5. 内核必须保持确定性（不读 `Date.now()`/`Math.random()`，随机只走 `rng`）。
6. UI 改动保持现有风格与 DOM 钩子（`data-act`、`.yx-shell[data-view]`、`window.__YUNXU__`），不要重写视觉体系。
7. 所有新增/修复机制都要在 `07-verify/tests/` 有对应断言，并在交付前全绿。

### 常用命令（在 `E:\AIchat\yunxu-arena` 下执行）

```bash
node 07-verify/build-config.mjs     # 配置 JSON → 01-config/index.js（改配置必跑）
node 07-verify/run-tests.mjs        # 机制/技能断言测试（当前 211/211 通过）
node 07-verify/run-all.mjs          # 全链路验收（当前 11/11 通过）
node 07-verify/audit-mechanics.mjs  # 机制探针（当前 0/9 失败）
node 07-verify/pacing.mjs           # 节奏表校验
node server.js                      # 本地起服（127.0.0.1:4173）
node 07-verify/browser-e2e.mjs      # 需先起本地服；无头 Edge + CDP 实机巡检并截图 07-verify/e2e-screen.png
```

测试夹具：`07-verify/tests/harness.mjs` 导出 `cfg / rawBuild / duel({seed, mutator, waveConfig, mode, difficulty}) / U(s,id) / basicAttack / payloads(r,type) / turnOf / expect...`。写新测试前先读它和既有 `tests/*.test.mjs` 的写法，不要另起一套夹具。

---

## 2. 已完成、不要重复做的修复（最近一轮，已部署）

| 类别 | 修复内容 | 位置 |
|---|---|---|
| 祝福 `bless_01..12` | 持续速度增益读取、倍率 cap 按相对增量封顶、叠加祝福逐层重复执行不被仲裁互斥、护盾按层累计并封顶、`shieldAbsorb` 消费、`bless_12` 回血目标修正、`GAIN_RP` 累计 cap | `02-core/effect-dsl.js`、`turn-order.js`、`calc-damage.js` |
| 事件 `evt_01..03` | `battle-session.start()` 新增 `_applyEventGrants`：随机祝福抽取（同局已选不再出现 / 叠加层数上限）、秘境套装部件解锁、攻击 +10% 增量正确折算 | `04-runtime/battle-session.js` |
| 灵波 `P1..P5 / C1..C5 / L1..L7` | 开关型 op 误跳过、C2 `swapWith`、C4/L6 行动 RP "取代"语义、C5/L1/L3/L4/L5 标志自洽、L1 对本次指令即时生效、L5 `rollStatusAttach` 统一拦截 | `effect-dsl.js`、`battle-session.js`、`status-reactions.js` |
| 玄冰鉴 | 持有方阵营判定修正（在受击单位的敌方阵营找持有者）；PVP 挂起 `INTERACT_CHOICE`、超时放弃、SINGLE 下 AI 自动选速高/法高目标 | `battle-session.js` `_checkInteractiveArtifacts` / `_resolvePendingInteraction` |
| 境界 | `passiveOps` 按 stat 去重避免与 `ON_BATTLE_INIT` 双算；复制配置数组避免引用污染；`retainedRealm` 借出保留原被动 | `02-core/derive.js` |
| 套装/反应/道韵 | 套装 `setPiecesOf` 对象读取、档位回落、非基础属性派生、`HEAL target:self`、灼烧翻倍、寒汐 4 件、灵波 code 匹配与防双算；反应 `extendTurns`、禁疗、冻土禁暴/减速；道韵 15% 削弱与钩子参数 | `effect-dsl.js`、`derive.js`、`calc-damage.js`、`status-reactions.js`、`sets.json`、`bonds.json` 等 |
| 测试 | 新增 `reactions.test.mjs`(11)、`sets.test.mjs`(11)、`blessings-events.test.mjs`(15)、`waves.test.mjs`(16) → 合计 **212/212 通过** | `07-verify/tests/` |
| 玄冰鉴死钩子（2026-12-19 续修） | 原 `ON_COMMAND` 钩子依赖从未写入的 `interactChosen`；改为 `limits.statusSpec` 显式声明冰封规格并删除该死钩子，避免双施加风险 | `01-config/artifacts.json`、`04-runtime/battle-session.js` `_artifactStatusSpec` |
| 灵契标记增伤（2026-12-19 续修） | `pet_common_08` 的 `ownerDamageBonus:0.1` 从未被消费；`ADD_MARK` 记录归属主人与加成，`calc-damage` 在主人攻击被标记目标时 ×1.1（不叠乘） | `02-core/effect-dsl.js`、`02-core/calc-damage.js`、`tests/skills.test.mjs` |
| 验收接入（2026-12-19 续修） | `run-all.mjs` 末尾接入 `run-tests.mjs`，`run-all` 现为 **12/12 通过** | `07-verify/run-all.mjs` |
| 大地庇护护盾计时（2026-12-19 续修） | `bond_09` 的 `turnsAfterRevive:2` 未消费，护盾在倒地期间衰减导致复活后失效；现 SHIELD 生成置 `revivePending`，`tickStatuses` 倒地期间不衰减、复活当回合起算 2 回合 | `02-core/effect-dsl.js`、`02-core/status-reactions.js` |

---

## 3. 剩余任务清单（按优先级）

### P0-1　玄冰鉴：永不会触发的 `ON_COMMAND` 钩子与重复施加风险（**已完成，见第 2 节；保留供追溯**）

- **现状**
  - `04-runtime/battle-session.js:1448` `_artifactStatusSpec(artifactId)` 遍历 artifact 的 hooks 取第一个 `ADD_STATUS` op，目前取到的正是 `01-config/artifacts.json:147` 的 `ON_COMMAND` 钩子（`freeze / 1 层 / 1 回合 / noFrostOnExpire:true`）；内核在 `_resolvePendingInteraction` 与 AI 分支 `applyChoice` 里**已直接**用该 spec 施加状态。
  - 但触发条件 `flag('interactChosen') >= 1` 的标志 `interactChosen` 在 `battle-session.js`、`02-core/` 中**没有任何代码写入**（只在 `battle-session.js:282` 的公共标志白名单里），所以这条钩子永久不触发；一旦有人补写该标志又不清位，会每次行动都冰封，且与 `_resolvePendingInteraction` 的直接施加重复。
- **正确修法（推荐，改动最小）**
  1. 在 `01-config/artifacts.json` 的 `xuanbingjian` 对象上增加显式字段（放在 `limits` 或 `interaction` 同级均可，建议 `limits` 内）：
     `"statusSpec": { "statusId": "freeze", "stacks": 1, "turns": 1, "noFrostOnExpire": true }`
  2. `_artifactStatusSpec` 改为优先返回 `artifact.limits?.statusSpec || artifact.interaction?.statusSpec`，没有再回退到 hooks 扫描（兼容其它法宝）。
  3. 删除 `artifacts.json:147` 这条 `ON_COMMAND` 钩子（它从未生效，删除不影响现有行为，同时移除 `interactChosen` 死配置）。
  4. 运行 `node 07-verify/build-config.mjs`。
- **验收（补进 `07-verify/tests/resource-potion-artifact.test.mjs` 或新文件）**
  - 敌方单位血量从 ≥25% 落入 (0,25%) 后：触发交互（PVP 挂起 `INTERACT_CHOICE`，SINGLE 且持有者在 B 方时自动选速最高/法攻最高的合格目标）；选定成功后目标恰好 1 层 `freeze`、1 回合、结束不保留寒霜层；**不存在第二次施加**。
  - 次数限制：每方每回合最多 1 次、每场最多 2 次；放弃/超时不清空次数（次数在挂起前已计）。
  - 交互期间 `state.phase === 'INTERACT_PENDING'`，恢复后为 `'ACTION'`，不产生 `state.pendingInteractions` 残留。
  - 回归：`run-tests` 全绿、`run-all` 中"法宝"相关 check 通过。

### P1-1　道韵 20 条（`dy_01..dy_20`）尚无成体系测试

- **现状**：配置 `01-config/daoyun.json` + `effect-dsl.js` 已实现，上一轮仅用临时探针验证过 `dy_01` 等个别条目，未固化断言；`07-verify/tests/` 下没有 `daoyun.test.mjs`。
- **做法**：新建 `07-verify/tests/daoyun.test.mjs`，逐条覆盖 20 条道韵：
  - 激活方式：`duel({mutator:(A,B)=>{ A.heroSlots[0].subSectId='qingteng' }})`（或对应副修 / `sectId`），确认 `unit.daoyunId` 指向正确条目。
  - 断言每条的核心效果（属性修饰读 `unit`/`buffs`，钩子效果走 `basicAttack`/`submitCommand` 后看 `payloads(r,'HEAL'|'DAMAGE'|'LOG')` 与目标 HP/状态变化）。
  - 15% 削弱口径以 `daoyun.json` 的 `params` 为准，做成「同一构筑带/不带该道韵」的差值对照，避免被其他随机因素干扰（DSL 已支持 `repeat` 与 `stackable` 语义）。
- **验收**：20 条断言全过；若发现某条未落地或数值与 `docs/00-需求原文.md` 不符，修 `daoyun.json` / `effect-dsl.js` 后再过。

### P1-2　境界被动 / 借出降境界 / 派生常量 的测试缺口

- **现状**：实现存在于 `02-core/derive.js`（`passiveOps`、`realm` 降级与 `retainedRealm`、`healCoeff`、`critRate` 基础 5%、`critDamageBonus`）与 `02-core/calc-damage.js`（`defendDefBonus` 防御双防 +50%）；但 `07-verify/tests/` 中**没有**断言覆盖（grep `retainedRealm|realmDowngraded|defendDefBonus` 为空）。
- **做法**：新建 `07-verify/tests/progression-realm.test.mjs`（或加到 `combat.test.mjs`），覆盖：
  1. 五境界（炼气 0 / 筑基 10 / 金丹 20 / 元婴 30 / 化神 40 灵点数）各自被动的属性与服务端派生值（用 `rawBuild()` 改 `points` 后调用 `derive.deriveHeroAttributes(h, CONFIG)` 断言 `realm/maxHp/atk*/speed/critRate/ultDamage`）。
  2. 借出降境界：`lendCount>0` 时境界按配置下调，但带 `retainedRealm` 时保留原境界被动（对照带/不带 `retainedRealm` 的差值）。
  3. `healCoeff = 1 + 灵×0.02 + 套装加成`，并验证实际治疗量按系数放大。
  4. 防御指令：`defendFlag=true` 时有效防御 ×(1+50%)（`calc-damage.js:458` 的 `defendDefBonus`）。
  5. 暴击基础 5% / 暴伤 ×1.5 的基线断言（固定种子 + `dodgeRate=0`，或直接检查派生字段）。
- **验收**：断言全过；若测出与 `00-需求原文.md` 3.x 数值不一致，改代码而不是改测试期望。

### P1-3　100 回合三级判定、补天玉与全灭顺序、RP 200 上限保留

- **现状**：实现已在 `02-core/lifecycle.js:800+`（`checkWipeAndRoundCap`：倒地结算 → 补天玉检查 → 全灭判负 → 一百回合三级判定）与 `effect-dsl.js` `GAIN_RP`（硬上限 200、软上限 100、受击 +RP 上限 75、溢出保留 +5%/回合，封顶 +30%）。补天玉已有 1 条测试（`resource-potion-artifact.test.mjs:155`）；**100 回合三级判定、R4.6 RP 200 保留/溢出** 无断言。
- **做法**：补测试：
  - 双方存活数相同但气血百分比之和不同 → 判定方；完全相同 → 平局；`endReason === 'ROUND_CAP'`、`rounds === 100`。
  - 最后站立人物倒地且携带补天玉：先触发补天玉（扶起 20%），不判负；补天玉次数耗尽后才判负。
  - RP：合法行动后 RP 达 100 软上限停止增长；200 硬上限；满 200 每保留 1 回合 +5%、累计上限 +30%；行动外来源不受软上限限制。
- **验收**：新断言全过，且不破坏已有 211 条。

### P1-4　`run-tests.mjs` 接入 `run-all.mjs`（**已完成，见第 2 节**）

- **现状**：`07-verify/run-all.mjs` 末尾只有 11 个 `check(...)`，没有调用 `run-tests.mjs`，所以 `npm run verify` 不会跑 211 条断言。
- **做法**：在 `run-all.mjs` 最后一个 `check` 之后、汇总输出之前加入：
  ```js
  import { spawnSync } from 'node:child_process';
  check('机制/技能断言测试（run-tests）', () => {
    const r = spawnSync(process.execPath, ['07-verify/run-tests.mjs'], { cwd: path.resolve(...), encoding: 'utf8' });
    const tail = (r.stdout || '').trim().split('\n').pop();
    assert.equal(r.status, 0, `run-tests 失败: ${tail}`);
    return tail;
  });
  ```
  注意 `run-all.mjs` 顶部需补 `path`/`fileURLToPath` 或直接用 `process.cwd()`（约定在项目根执行）。
- **验收**：`node 07-verify/run-all.mjs` 输出 `=== 验收汇总: 12/12 通过 ===`（或更多）。

### P1-5　`browser-e2e.mjs` 未覆盖用户反馈的四类问题（**按用户要求取消表面 E2E 与截图，改为游玩时实测**）

- **现状**：`07-verify/browser-e2e.mjs` 只做页面遍历、PVP 匹配点击、秘境进入，最后截一张 `e2e-screen.png`；UI 侧已实现：默认手动（`06-ui/shell/index.js:719 autoPilot:false`、`:882` 手动出令按钮、`:925` 切换）、提示框全局点击/滚动/移出隐藏（`06-ui/battle-view/index.js:1582 hideTipGlobal`，`document` capture click 监听）、负血读秒条与 `−50%` 阵亡线（`battle-view/index.js:557+`）。但**没有 e2e 断言**。
- **做法**：先读 `06-ui/shell/index.js` 的 `window.__YUNXU__` 暴露接口与 `battle-view` 的 DOM 类名（`.yx-tip`、`[data-act]`、`.bv-*`），再在 `browser-e2e.mjs` 增加：
  1. **手动可操作**：进入战斗后断言不存在自动推进导致的连续回合（默认托管关闭），点击「手动出令」按钮/技能按钮能提交指令（观察状态或事件数变化），并保存截图 `07-verify/e2e-manual.png`。
  2. **提示框可消除**：点击一个技能/单位打开提示框 → 断言可见 → 对空白处 `click` → 断言隐藏 → 再次点击能正常重新打开（防止监听器被移除或永久锁死）。
  3. **技能表现与描述一致**：抽取 1–2 个主动技能，从提示文本/配置读取描述数值，实战后核对 `DAMAGE/HEAL/LOG` 事件数值（可按 `rng` 固定种子做近似断言）。
  4. **负血可视化**：通过 `window.__YUNXU__` 或 UI 流程令一个单位倒地（`hp <= 0` 且未阵亡），断言倒读秒条出现 `−xx%` 与「下回合自动 −yy%」，且 `−50%` 阵亡线存在；再推进一回合确认每回合递增 10/15/20/25/30%；截图 `07-verify/e2e-downed.png`。
  - 结束时断言 `errors.length === 0`（控制台异常/报错为 0），否则 `process.exit(1)`。
- **验收**：`node server.js` 起服后 `node 07-verify/browser-e2e.mjs` 全断言通过、0 控制台错误、生成截图。

### P2-1　清理与交付核查

- 删除 `07-verify/` 下任何临时文件（`_*.mjs`、`_*.txt`、`.edge-profile*`、调试输出）。
- 依次执行并全绿：`build-config.mjs`、`run-tests.mjs`、`run-all.mjs`、`audit-mechanics.mjs`、`pacing.mjs`（已提供 `.github/workflows/verify.yml` 供 GitHub Actions 免费额度执行；不做 `browser-e2e`）。
- 部署：若在 WorkBuddy 环境，用 sites 能力部署项目目录 `E:\AIchat\yunxu-arena`（`domainPrefix: yunxu-arena`）；若在其它环境，按静态/Node 托管方式启动 `server.js` 即可。部署后核对线上文件哈希与本地一致（带 sharecode）：
  ```bash
  for f in 02-core/effect-dsl.js 02-core/calc-damage.js 02-core/derive.js 04-runtime/battle-session.js 01-config/index.js 01-config/artifacts.json; do
    l=$(sha256sum "$f" | cut -c1-12)
    r=$(curl -s "https://yunxu-arena-77289.app.workbuddy.host/$f?sharecode=DPPJQOLEER" | sha256sum | cut -c1-12)
    echo "$f local=$l remote=$r"
  done
  ```
  哈希必须两两一致，并访问 `/?sharecode=DPPJQOLEER` 确认页面正常返回。

---

## 4. 调试须知（踩过的坑，先读再改，能省很多轮）

1. **仲裁 R3.4**：`DEFENSE_IMMUNE(3) > SHIELD(2) > DAMAGE_MOD(1) > OTHER(0)`；同级按编组序号升序；同一目标同一通道同时点只触发 1 次；可叠加祝福在 `runHook` 里给 `arb.base` 附加 `r<层序号>|` 避免被自身互斥。改动 `effect-dsl.js` 的仲裁要跑全套 211 条。
2. **`entryActive`/`tierAllowed`**：单位 `setCounts[sid]` 是 `{count,...}` 对象不是数字，用 `setPiecesOf()` 取件数；套装 `ON_BATTLE_INIT + MOD_STAT` 已由 `derive` 计入，DSL 会跳过，别在钩子里重复执行。
3. **`MOD_STAT` 在 `PRE_DAMAGE/CALC_DAMAGE` 写入 `state.flags.pendingMods`**，其它阶段写 `unit.buffs[stat]`；`atkPhys/atkMag/defPhys/defMag/speed` 增量按基值折算为相对乘区（`calc-damage.js` 与 `turn-order.js` 已处理），新写类似钩子时保持一致。
4. **配置写法差异**：灵波/道韵/祝福 JSON 里可能用 `swapWith`、`replaces`、`randomMin/randomMax`、`extendTurns`、`mode:'double'`、`target:'ownerAndSelf'` 等扩展字段，`effect-dsl.js` 已兼容；新增效果前先 grep 对应字段是否已有实现，不要重复造分支。
5. **`HEAL` 的 `target`**：在 `ON_HP_LOSS/ON_TURN_END/ON_ACTION_DONE` 等钩子下默认目标常是敌方/受击者，自疗必须显式 `"target":"self"`；`bonds.json`/`cooperations.json` 曾有多处漏写，若新测出 0 治疗先查这个。
6. **配置数组被共享引用**：`derive.js` 的 `passiveOps` 曾 `push` 进配置数组导致双算与跨局污染，新逻辑务必先复制数组。
7. **调试完毕后清空 `07-verify/` 下临时探针**，不要留在交付目录里；`run-tests.mjs` 会自动扫描 `tests/*.test.mjs`，临时文件不要放进 `tests/`。
8. `duel()` 默认 10 单位（`A0..A4` 人物、`A5..A9` 宠物、`B0..B9`；默认 `dodgeRate=0`），`rawBuild()` 可改 `heroSlots/petSlots/equipment/artifactId/points/realm` 等；测试可传 `mutator(A,B)` 修改双方构筑、`waveConfig:{codes,blessings,events,eventChoice,flags}`。

---

## 5. 交接包内容

`E:\AIchat\yunxu-arena-handoff.zip` 内含：

- `yunxu-arena/`：完整项目（含 `docs/AGENT_HANDOFF.md` 本文档、全部源码、配置、测试与验收脚本；**不含** `node_modules`，因为零依赖；已清理 `.edge-profile` 等临时文件）
- 不需要额外提供：任何账号/密钥/数据库/环境变量；`npm install` 也不需要
- 接收方只需 Node ≥ 22 与（跑浏览器验收时）装有 Microsoft Edge（脚本默认路径 `C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe`）或修改该路径为本地 Chrome/Edge

**建议给执行 Agent 的第一条指令**（可直接复制）：

> 解压 `yunxu-arena-handoff.zip` 到独立目录，按 `yunxu-arena/docs/AGENT_HANDOFF.md` 第 3 节顺序完成剩余修复与测试：P0-1、P1-4 已完成（见第 2 节），按优先级补 P1-1~P1-3 的断言，P1-5 按用户要求不做表面 E2E/截图，最后执行第 5 节交付核查。严格遵守文档第 1 节硬约束（免费资源、零依赖、改配置后必须 `node 07-verify/build-config.mjs`、不改 `00-contracts/`）。每完成一项先跑对应测试再进入下一项，最终要求 `run-tests`、`run-all`、`audit-mechanics`、`pacing` 全绿。
