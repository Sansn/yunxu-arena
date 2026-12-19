# 配置数据格式规范（所有 01-config/*.json 必须遵守）

1. 每个 JSON 文件顶层为**数组**或**对象**，下表规定结构；字段名用 ASCII 蛇形/驼峰，展示文本用中文（`name`、`desc`、`effectText`）。
2. 每个规则条目必须有 `id`（取自 `01-config/id-catalog.json` 的规范 ID）、`name`（中文）、`desc`（面向玩家的公示文本，满足 1.2 信息透明红线）。
3. 所有状态/技能/道韵/羁绊/协战/套装/法宝/灵波/祝福/反应的特殊机制，统一用 `hooks` 数组表达，禁止文字描述代替可执行数据：
   ```json
   "hooks": [
     { "hook": "ON_ACTION_DONE", "when": { "expr": "stacks('burn') >= 1" },
       "oncePer": "turn", "priorityClass": "OTHER",
       "ops": [ { "op": "ADD_STATUS", "statusId": "burn", "stacks": 1, "turns": 3, "chance": 0.5, "desc": "..." } ] }
   ]
   ```
   - `hook` 必须属于 `00-contracts/dsl-spec.js` 的 `HOOKS`；
   - `op` 必须属于 `OPS`；`statusId` 必须属于 `statusIds`；
   - `expr` 只能用 `00-contracts/expr.js` 支持的语法与白名单函数；
   - `oncePer`: `battle | round | turn | targetTurn`；`priorityClass`: `DEFENSE_IMMUNE | SHIELD | DAMAGE_MOD | OTHER`。
4. 常用条目字段约定（缺项用 0 / null / [] 补齐，不得省略关键字段）：
   - 技能：`id, name, side(hero|pet), sectOrElement, type(普攻|单体|群攻|辅助|控制|大招|被动), target(敌单|敌全体|友单|友全体|自身|主人), cost, costType(mp|spirit|rp), multiplier, hits, statusChance, attachStatus, desc, hooks`
   - 状态：`id, name, effect, duration, stacksMax, stackUnit, priorityClass, desc, hooks`
   - 道韵：`id, name, mainSect, subSect, rewriteType, params, nerf, desc, hooks`
   - 装备/套装：`id, name, quality, slot, mainStat, mainValue, affixPool, pieces, desc, hooks`
   - 法宝：`id, name, trigger, limits, desc, hooks`
   - 药瓶：`id, name, count, effect, limits, desc, hooks`
   - 元素反应：`id, name, needStatuses, consumes, multiplier, order, desc, hooks`
   - 灵波/祝福/事件：`id, name, category, effect, conflicts, desc, hooks`
5. 数值一律用 JSON 数字（不要字符串），概率用 0–1 小数（如 0.65 表示 65%）；不写任何 JavaScript 或注释。
6. 自检：`node -e "const d=require('./01-config/xxx.json');console.log(d.length)"` 与 `node 07-verify/build-config.mjs`（全量齐备后由主控执行）。
