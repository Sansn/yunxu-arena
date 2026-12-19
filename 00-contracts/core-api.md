# 确定性内核接口契约（Wave 2 冻结，跨模块调用唯一依据）

> 所有内核模块为纯 ESM，禁止 import 除 `00-contracts/*` 之外的任何文件；禁止 Math.random / Date.now / IO。
> 跨模块能力一律通过 `ctx.services`（见 `00-contracts/core-services.js`）由 M16 注入，禁止内核文件互相 import。

## 构筑输入 Build（M07 / M15 / M23 共用）
```js
Build = {
  name: '预设甲', presetId: 'p1',
  heroSlots: [ // 5
    { sectId:'lingxiao', subSectId:null, realm:'zhuji', points:{li,ling,ti,min,nai},
      borrowed: null | { fromRealm:'jindan' },
      skills: ['hero_lingxiao_01', ... x4],
      equipment: { weapon:{id,quality,mainStat,affixes:[]}, ... },
      artifactId: 'butianyu' }
  ],
  petSlots: [ // 5
    { petId:'pet_05', level:10, points:{li,ling,ti,min,nai},
      skills: ['pet_common_01', ... x5], coopId:'coop_01', bondId:'bond_01' }
  ],
  potions: ['huiyuan','qingzhuo','qingzhuo','nuyan']
}
```

## 各模块精确导出
- **M06 `02-core/rng.js`**
  `deriveSeed(masterSeed, battleId, stream) -> hex16`；`xoshiro256ss(seedHex) -> {next():bigint}`；
  `createRngManager({masterSeed,battleId}) -> { stream(name), roll(name, threshold, meta), drainLogs(), log, getCurrentStream() }`；
  `roll` 返回 `{stream, threshold, roll:0..1, hit:boolean, ...meta}` 并记入 `log`，阈值命中规则 `roll <= threshold`（必中 threshold=1）。
- **M07 `02-core/derive.js`**
  `deriveHeroAttributes(slot,cfg)`、`derivePetAttributes(slot,cfg)`、`computeEquipmentScore(equip,cfg)`、
  `computeArtifactScore(artifactId,cfg)`、`computePower(snapshot,cfg)->{power,effectivePower,breakdown}`、
  `validateBuild(build,source,cfg)->{valid,errors,warnings}`、`buildBattleUnits(buildA,buildB,cfg)->UnitState[]`。
- **M08 `02-core/turn-order.js`**
  `startRound(state,cfg,rng)`、`buildActionQueue(state,cfg,rng)->string[]`（写回 `state.queue`）。
- **M09 `02-core/targeting.js`**
  `legalTargets(state,actor,skill,cfg)->string[]`、`resolveAction(state,actor,command,aiCommand,cfg,rng)->{actor,skill,targetIds,skipped,skipReason}`。
- **M10 `02-core/calc-damage.js`**
  `calcDamage(ctx,dryRun=false)->DamageResult`、`estimateDamage(ctx)->{low,high,crit,mean}`、
  `shieldInteraction(eventType,shield,amount)->{absorbed,hpLoss}`。
  `DamageResult={raw,elementMult,defReduction,guardMult,variance,crit,final,breakdown:[{step,name,value,formula}]}`。
- **M11 `02-core/status-reactions.js`**
  `rollStatusAttach(ctx,statusId,chance,meta)->boolean`、`tickStatuses(ctx)`、`resolveReactions(ctx,statusId)`、
  `freezeConvert(ctx,target)->boolean`、`reflectDamage(ctx,amount,depth=0)`、`getStatusResistance(unit,cfg)->number`。
- **M12 `02-core/lifecycle.js`**
  `gainFromAction(unit,cfg)`、`gainFromDamage(unit,amount,cfg)`、`castUltimate(ctx)->{ok,overflow}`、
  `applyHpDelta(ctx,delta,meta)->{hpDelta,absorbed,rpGain}`、`transitionState(state,unit,nextState)`、
  `checkWipeAndRoundCap(state,cfg)->'A'|'B'|'DRAW'|null`、`tickDownedRecovery(state,unit,cfg)`。
- **M13 `02-core/effect-dsl.js`**
  `createDslExecutor({cfg,rng})-> { runHook(hookName,ctx), executeOps(ops,ctx), allHooks }`；
  收集所有配置源的 `hooks`，按 `priorityClass` 降序、owner 编组序号升序排序；`when.expr` 用 `evalExpr`；
  `oncePer` 用 battle/round/turn/targetTurn 注册去重；Op 执行尽量委托 `ctx.services.*`，不得 import 其他内核文件。

## 事件写入
所有模块通过 `ctx.services.emit(type,payload,extra)` 或 `emitEvent(state,type,payload,extra)`（来自 `00-contracts/types.js`）写事件；`extra.rollLogs` 携带 `rng.drainLogs()`。每步掷骰必须把骰点与阈值写入 RollLog。
