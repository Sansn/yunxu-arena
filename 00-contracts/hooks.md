# 18 Hook 点与原子 Op 规格（Wave 0 冻结）

详见 `01-架构与模块方案.md` 第 6 节；本文件为执行期速查。

## Hook 顺序（严格按序执行，由 M16 BattleSession 唯一编排）
H00 `ON_BATTLE_INIT` → H01 `ON_ROUND_START` → H02 `BUILD_ACTION_QUEUE` → H03 `ON_COMMAND`
→ H04 `RESOLVE_TARGET` → H05 `PRE_DAMAGE` → H06 `CALC_DAMAGE` → H07 `APPLY_SHIELD`
→ H08 `ON_HP_LOSS` → H09 `ON_STATUS_ATTACH` → H10 `ON_ELEMENT_REACTION` → H11 `ON_FREEZE_CONVERT`
→ H12 `ON_REFLECT` → H13 `ON_ACTION_DONE` → H14 `ON_TURN_END` → H15 `ON_DOWNED`
→ H16 `CHECK_WIN` → H17 `ON_BATTLE_END`

## 原子 Op（~25 个，引擎只实现一次）
`DAMAGE / TRUE_DAMAGE / HEAL / SHIELD / BREAK_SHIELD / REFLECT / ADD_STATUS / STACK_STATUS /
REFRESH_STATUS / REMOVE_STATUS / CLEANSE / GAIN_RP / GAIN_MP / GAIN_SPIRIT / SET_GUARD /
MOD_STAT / EXTRA_ACTION / FREE_ATTACK / SUBSTITUTE_ACTION / TRANSFORM_ELEMENT / ADD_MARK /
SET_FLAG / TAUNT / LIFELINK / REVIVE / SUMMON / EMIT_EVENT`

## Hook 条目标准结构（JSON）
```json
{ "hook": "ON_ACTION_DONE", "when": { "expr": "stacks('burn') >= 1" },
  "oncePer": "turn", "priorityClass": "OTHER",
  "ops": [ { "op": "ADD_STATUS", "statusId": "burn", "stacks": 1, "turns": 3 } ] }
```
- `oncePer`: `battle` | `round` | `turn` | `targetTurn`（由 DSL 解释器按 sourceId + targetId 记录）
- `when.expr`: 使用 `00-contracts/expr.js` 白名单表达式，禁止 eval。
- 所有特殊机制（道韵20、羁绊9、协战5、特有被动9、套装11、法宝6、灵波15、祝福12、反应10）均以 `hooks` 字段配置化表达，**禁止在内核写门派/套装特判**。
