# 表现层接口契约（Wave 5 冻结，纯 DOM ESM 组件）

## 全局主题 token（assets/theme.css 定义，组件只用变量配色）
`--bg-ink:#0b1120; --bg-panel:#141d31; --bg-card:#1b2740; --jade:#63dfc4; --gold:#e8c37a;
 --cinnabar:#e0644d; --text:#e9eef8; --muted:#95a6c4; --line:rgba(232,195,122,.22);
 --font-title:'STSong','Songti SC','Noto Serif SC',serif;`
严禁硬编码与主题冲突的颜色；所有交互元素有 hover/focus 态。

## M23 `06-ui/team-builder/index.js`
`export function createTeamBuilder({ mount, cfg, progression, derive, onStart, onToast }) -> { render(build), getBuild(), destroy() }`
- 渲染 5 人物 + 5 灵宠卡片、技能槽（人物4/灵宠5）、装备 6 部位、法宝、羁绊/协战、药瓶 4 瓶、加点与境界/借点、预设 5 槽切换与保存；
- 调用 `derive.deriveHeroAttributes/derivePetAttributes/computePower/validateBuild` 公示属性派生、治疗系数、战力/有效战力与加成来源、21+ 项数值公式入口；非法项高亮中文原因并阻断开始；
- 羁绊/协战置灰标注原因（1+1 上限／门派不匹配／亡语联动已禁用），悬浮展示 3.4 优先级判定链；
- 提供「开始单人擂台」「进入 PVP 匹配」「云墟秘境」「灵波动荡／征召」入口按钮（调用 onStart(mode, build)）。

## M24 `06-ui/battle-view/index.js`
`export function createBattleView({ mount, cfg, onCommand, onFinish, onToast }) -> { applyEvents(events), setSnapshot(snapshot), setSpeed(x), showReplay(timeline), destroy() }`
- 敌方在上、我方在下；人宠编组，宠物在人物后方；1280×720 全部 20 单位完整可见、无滚动条；
- 每个单位卡显示姓名/门派/五行、气血（当前/上限）、法力或灵力（当前/上限）、怒气 RP（当前/上限）、状态图标与悬浮说明、护盾/守势/嘲讽标记、倒地负血读秒条（负血%、−50% 阵亡线、下回合自动增量）、灵契沉睡「N 回合后返回」；
- 行动时 1.5–2s 动画 + 命中特效 + 飘字 + 日志四件套；单人可 2 倍速；技能按钮通过 `estimateDamage` 显示低/高/暴击/均值预估；日志支持逐项算式展开与「常展开」切换；
- 交互法宝弹出目标选择面板与 10s 倒计时，通过 onCommand({type:'INTERACT_CHOICE',...}) 提交；
- 回放：读取 `events[]` 按 version 逐步推进，可拖动进度条并同步展开日志面板。

## M25 `06-ui/shell/index.js`
`export function createShell({ root, cfg, progression, BattleSession, createTeamBuilder, createBattleView, runtime }) -> { start() }`
- 主控入口：顶栏（标题/声望/竞技点/挑战券/周常灵波/存档导入导出）、主菜单、配队面板、单人战斗、PVP 匹配（等待秒数/队列人数/战力差公示）、结算战报+回放、养成经济（兑换/升级/重置/淬炼）、云墟秘境选房与祝福 3 选 1、灵波公示与 BP；
- 单人流程：M15 generateOpponent → 战前公示双方阵容/五行/有效战力/先后手 → new BattleSession(...).start() → 逐 action 推进并把 events 交给 M24；战斗结束调用 M21 settleBattle + formatBattleReport 并写回 M22；
- PVP 流程：支持本机「模拟对手」实时 PVP（服务端权威 BattleSession + pvp-server 协议）以完整展现 7.4/7.5；展示 master_seed 不下发、stateVersion、交互仲裁；
- 所有异常捕获并显示中文提示，绝不静默失败或出现空白界面；lastBattle 立即持久化 + beforeunload 兜底。
