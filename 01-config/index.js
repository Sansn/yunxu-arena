// 自动由 07-verify/build-config.mjs 生成，勿手工编辑
export const CONFIG = {
  "constants": {
    "name": "全局常量",
    "desc": "《云墟仙战·擂台录》全局战斗与配队常量；所有数值取自 docs/00-需求原文.md 及 00-contracts/precedence.md 唯一生效口径，均在配队面板或战斗日志中公开，无隐藏规则。",
    "source": "0/1.2",
    "fiveElements": {
      "name": "五行相克",
      "desc": "相克链 金→木→土→水→火→金；克制 ×1.25、被克 ×0.8、无关 ×1.0；异常附着：金裂甲/木藤毒/水寒霜（→冰封）/火灼烧/土岩压；配队界面标注，周常五行克制反转共用 flags.invertFiveElements。",
      "source": "4.5/4.3/R15/7.2 C5",
      "chain": [
        "metal",
        "wood",
        "earth",
        "water",
        "fire",
        "metal"
      ],
      "chainName": "金→木→土→水→火→金",
      "advantage": 1.25,
      "disadvantage": 0.8,
      "neutral": 1,
      "elementStatusMap": {
        "metal": "armorBreak",
        "wood": "vinePoison",
        "water": "frost",
        "fire": "burn",
        "earth": "rockPress"
      },
      "invertFlag": "invertFiveElements",
      "invertAdvantage": 0.8,
      "invertDisadvantage": 1.25,
      "sources": {
        "chain": "4.5",
        "advantage": "4.3/4.5",
        "disadvantage": "4.3/4.5",
        "neutral": "4.3",
        "elementStatusMap": "4.5/4.4",
        "invertFlag": "R15/2.2/7.2 C5",
        "invertAdvantage": "7.2 C5",
        "invertDisadvantage": "7.2 C5"
      }
    },
    "combat": {
      "name": "伤害结算与战斗事件常量",
      "desc": "4.3 calcDamage 十步常量、护盾交互矩阵、状态附着钳制、反噬链深度与元素反应上限、4.4 关键状态数值、8 章伤害预估。",
      "source": "4.3/4.4/4.5/8/R4/R11",
      "critRate": 0.05,
      "critMult": 1.5,
      "dodge": 0.03,
      "variance": 0.05,
      "varianceLow": 0.95,
      "varianceHigh": 1.05,
      "baseDenominator": 280,
      "minDamage": 1,
      "defenseFactor": 0.3,
      "statusAttachClamp": [
        0.05,
        0.95
      ],
      "statusAttachDefaultChance": 1,
      "statusHitBase": 0,
      "statusResistBase": 0,
      "statusTransformCap": 1,
      "reflectMaxDepth": 2,
      "reflectSecondLayerScale": 0.5,
      "reflectControlStatusForbidden": true,
      "reflectStacksFixed": 1,
      "reactionMaxPerTargetPerTurn": 1,
      "reactionOrder": [
        "metal",
        "water",
        "wood",
        "fire",
        "earth"
      ],
      "reactionOrderName": "金→水→木→火→土",
      "reactionOrderBasis": "R4 唯一生效口径（裁决 4.3 正文「金→木→水→火→土」与 4.5/dsl-spec.js 的顺序冲突）",
      "freezeDamageTakenMult": 0.8,
      "freezeConvertChance": 0.65,
      "freezeConvertChanceWithSet4": 1,
      "frostStacksForFreezeConvert": 2,
      "freezeConvertOrder": "状态附着 → 元素反应判定/结算 → 冰封转化 → 二次反噬（R4）",
      "calcDamageSteps": [
        "1 命中（rand > hit 未命中）与闪避（rand < 0.03）",
        "2 有效攻击 = 对应属性 ×(1 − 攻击下降) 或 ×(1 + 攻击提升)",
        "3 有效防御 = 法攻技能取法防，否则物防；×(1 − 防御下降)，下限 0",
        "4 基础值 = 有效攻击 × 技能倍率 − 有效防御 × 0.3",
        "5 五行修正 = 基础值 × 系数（克制 1.25 / 被克 0.8 / 无关 1.0）",
        "6 防御减伤 = ×(1 − 有效防御 / (有效防御 + 280))",
        "7 守势减伤 = ×(1 − 守势值)，唯一槽取最高不叠乘",
        "8 随机浮动 = ×rand(0.95, 1.05)",
        "9 暴击 = rand < 0.05 时 ×1.5",
        "10 最终伤害 = max(1, round(结果))"
      ],
      "guardSlot": {
        "name": "守势唯一槽",
        "desc": "调息 25% / 狮子吼 30% / 防御 30%，取最高不叠乘，2 回合计时；防御的 +50% 双防与受击额外 +10 RP 独立生效。",
        "source": "4.3/4.4/4.2/R11",
        "values": {
          "tiaoxi": 0.25,
          "lionRoar": 0.3,
          "defend": 0.3
        },
        "duration": 2,
        "takeHighestOnly": true,
        "sources": {
          "tiaoxi": "3.3 通用·调息/4.3",
          "lionRoar": "3.3 磐石·狮子吼/4.3",
          "defend": "4.2/4.3",
          "duration": "4.3/4.4",
          "takeHighestOnly": "R11"
        }
      },
      "defendDefBonus": 0.5,
      "dot": {
        "name": "持续伤害",
        "desc": "藤毒每层每回合损失最大气血 8% 法术伤害（上限 3 层，每层独立 3 回合）；灼烧每回合损失最大气血 8% 物理伤害（3 回合可刷新，受暴击直伤 +20%）；DOT 不经五行/浮动/暴击，不触发反噬与受击 RP，仍受守势与下限 1 约束。",
        "source": "4.3/4.4",
        "vinePoisonPctMaxHpPerStack": 0.08,
        "vinePoisonStacksMax": 3,
        "vinePoisonTurnsPerStack": 3,
        "burnPctMaxHp": 0.08,
        "burnTurns": 3,
        "burnCritDirectDamageBonus": 0.2,
        "sources": {
          "vinePoisonPctMaxHpPerStack": "4.3/4.4",
          "vinePoisonStacksMax": "4.3/4.4",
          "vinePoisonTurnsPerStack": "4.3/4.4",
          "burnPctMaxHp": "4.3/4.4",
          "burnTurns": "4.3/4.4",
          "burnCritDirectDamageBonus": "4.3/4.4"
        }
      },
      "estimate": {
        "name": "伤害预估",
        "desc": "base = max(1, 基础值 × 五行系数 × 防御减伤 × 守势系数)（先取下限，不含浮动与暴击）；低 max(1, round(base × 0.95))／高 max(1, round(base × 1.05))／暴击 round(base × 1.5)／均值 round(base)。",
        "source": "8",
        "baseMin": 1,
        "lowMult": 0.95,
        "highMult": 1.05,
        "critMult": 1.5,
        "meanMult": 1,
        "sources": {
          "baseMin": "8",
          "lowMult": "8",
          "highMult": "8",
          "critMult": "8",
          "meanMult": "8"
        }
      },
      "shieldMatrix": [
        {
          "event": "技能直伤（命中）",
          "absorb": true,
          "hpLoss": "final−absorb",
          "hitRp": "仅掉血部分",
          "reflect": true,
          "source": "4.3 护盾交互矩阵"
        },
        {
          "event": "DOT（藤毒/灼烧）",
          "absorb": true,
          "hpLoss": "final−absorb",
          "hitRp": false,
          "reflect": false,
          "source": "4.3 护盾交互矩阵"
        },
        {
          "event": "元素反应伤害",
          "absorb": true,
          "hpLoss": "final−absorb",
          "hitRp": false,
          "reflect": false,
          "source": "4.3 护盾交互矩阵"
        },
        {
          "event": "反噬/反弹伤害",
          "absorb": true,
          "hpLoss": "final−absorb",
          "hitRp": "仅掉血部分",
          "reflect": true,
          "reflectMaxDepth": 2,
          "source": "4.3 护盾交互矩阵"
        },
        {
          "event": "倒地自动负血递增",
          "absorb": false,
          "hpLoss": "直接加深",
          "hitRp": false,
          "reflect": false,
          "source": "4.3 护盾交互矩阵"
        },
        {
          "event": "自损（燃血/焚心）",
          "absorb": false,
          "hpLoss": "直接扣（最低留 1）",
          "hitRp": false,
          "reflect": false,
          "source": "4.3 护盾交互矩阵"
        }
      ],
      "sources": {
        "critRate": "4.3",
        "critMult": "4.3",
        "dodge": "4.3",
        "variance": "4.3",
        "varianceLow": "4.3",
        "varianceHigh": "4.3",
        "baseDenominator": "4.3",
        "minDamage": "4.3",
        "defenseFactor": "4.3 步骤 4",
        "statusAttachClamp": "4.3",
        "statusAttachDefaultChance": "4.3",
        "statusHitBase": "4.3",
        "statusResistBase": "4.3",
        "statusTransformCap": "4.3",
        "reflectMaxDepth": "4.3/dsl-spec.js",
        "reflectSecondLayerScale": "4.3",
        "reflectControlStatusForbidden": "4.3",
        "reflectStacksFixed": "4.3",
        "reactionMaxPerTargetPerTurn": "4.3/4.5/R4/dsl-spec.js",
        "reactionOrder": "R4/dsl-spec.js",
        "freezeDamageTakenMult": "4.4",
        "freezeConvertChance": "4.4/5.1",
        "freezeConvertChanceWithSet4": "4.4/5.1/B.3 寒汐凝冰套 4 件",
        "frostStacksForFreezeConvert": "4.4",
        "defendDefBonus": "4.2/R11"
      },
      "consecutiveCritPerStack": 0.03,
      "consecutiveCritMaxStacks": 3,
      "consecutiveCritSource": "3.3 门派被动「连续攻击技能叠加暴击率」原文未给具体叠值，取引擎默认常量（配置可调）"
    },
    "rp": {
      "name": "RP 资源与溢出边界",
      "desc": "RP 初始 0；完成行动 +15（≥100 不再增加，混乱代打不计）；受击 RP＝本次实际扣除生命百分比 ×100、单次上限 +75，仅此部分可溢出至硬上限 200；护盾吸收部分不产 RP；大招满 100 释放、固定消耗 100、溢出结转不清零，溢出 100–200 每 20 RP +5% 伤害/效果，满 200 后每保留 1 回合再 +5%，合计上限 +30%；释放后蓄势回合数（RP 溢出满 200 后的保留回合计数）清零。",
      "source": "4.6/4.2/4.1/2.2/3.4/R7",
      "initial": 0,
      "actionGain": 15,
      "softCap": 100,
      "ultCost": 100,
      "overflowCap": 200,
      "hardCap": 200,
      "overflowStepRp": 20,
      "overflowStepBonus": 0.05,
      "overflowBonusMax": 0.3,
      "overflowPerRound": 0.05,
      "overflowPerRoundPct": 5,
      "hitGain": 10,
      "hitGainCondition": "仅防御态受击额外 +10 RP（4.2）；非防御态无固定 +10 受击 RP",
      "hitFlatGainDefault": 0,
      "hitPercentFactor": 100,
      "hitCap": 75,
      "shieldAbsorbGain": 0,
      "defendGain": 10,
      "defendActionGain": 15,
      "chaosSubstituteGain": 0,
      "skipWhenStunnedOrFrozen": true,
      "notGrantedAtTurnEnd": true,
      "outOfActionSoftCapExempt": true,
      "resetOverflowHoldRoundsOnUlt": true,
      "negativeHpHitRpBasis": "本次实际扣除生命值 / 最大生命值（负血单位同样按本次实际扣除量计，不按负血增量）",
      "outOfActionSources": [
        {
          "name": "怒焰丹",
          "amount": 30,
          "source": "3.5/4.6"
        },
        {
          "name": "战意 buff",
          "amount": 15,
          "source": "2.2/4.6"
        },
        {
          "name": "猎血追命套 6 件",
          "amount": 20,
          "source": "B.3/4.6"
        },
        {
          "name": "怒气共生充能",
          "amount": 20,
          "source": "3.4"
        }
      ],
      "boundaryCases": [
        {
          "case": "95 → 行动",
          "result": 100,
          "desc": "95→行动=100（截尾）",
          "source": "4.6"
        },
        {
          "case": "105 → 行动",
          "result": 105,
          "desc": "105→行动=105（不增）",
          "source": "4.6"
        },
        {
          "case": "190 → 受击 +75",
          "result": 200,
          "desc": "190→受击+75=200（钳制）",
          "source": "4.6"
        },
        {
          "case": "120 → 大招",
          "carryOver": 20,
          "bonus": 0.05,
          "desc": "120→大招结转 20、加成 +5%",
          "source": "4.6"
        },
        {
          "case": "混乱代打",
          "result": 0,
          "desc": "混乱代打 0 不计",
          "source": "4.6/4.2"
        }
      ],
      "mp": {
        "name": "人物 MP",
        "desc": "初始 = 80 + 灵 × 3；每回合 +10。",
        "source": "4.6/4.1",
        "base": 80,
        "perSpirit": 3,
        "perRoundRegen": 10,
        "sources": {
          "base": "4.6/3.1",
          "perSpirit": "4.6/3.1",
          "perRoundRegen": "4.6/4.1"
        }
      },
      "spirit": {
        "name": "灵宠灵力",
        "desc": "灵宠不设 MP，用灵力：初始 3、上限 5、每回合 +1；「灵」只提供 +2 法攻，不提供 MP。",
        "source": "3.4/4.6",
        "initial": 3,
        "cap": 5,
        "perRoundRegen": 1,
        "sources": {
          "initial": "3.4/4.6",
          "cap": "3.4/4.6",
          "perRoundRegen": "3.4/4.6"
        }
      },
      "petCapDogma": {
        "name": "灵宠 RP 上限口径",
        "desc": "灵宠 RP 初始 0；完成行动 +15（≥100 不再增加）；受击 RP＝损失生命百分比 ×100、单次上限 +75，仅此可溢出，硬上限 200；不设独立大招，RP ≥100 时仅按怒气共生为主人充能（主人获 RP 时灵宠同步获 30%，可为主人充能 20、每局 2 次后自身清零；「守锐」被动时同步量 30%→36%）。",
        "source": "4.6/3.4/3.4 宠物技能·守锐",
        "initial": 0,
        "actionGain": 15,
        "softCap": 100,
        "hitPercentFactor": 100,
        "hitCap": 75,
        "hardCap": 200,
        "hasUltimate": false,
        "rageSymbiosisSyncRatio": 0.3,
        "rageSymbiosisSyncRatioWithPassive": 0.36,
        "rageSymbiosisChargeAmount": 20,
        "rageSymbiosisPerBattleUses": 2,
        "rageSymbiosisMinRp": 100,
        "sources": {
          "initial": "4.6",
          "actionGain": "4.6",
          "softCap": "4.6",
          "hitPercentFactor": "4.6",
          "hitCap": "4.6",
          "hardCap": "4.6",
          "hasUltimate": "4.6/3.4",
          "rageSymbiosisSyncRatio": "3.4 协战·怒气共生",
          "rageSymbiosisSyncRatioWithPassive": "3.4 灵宠技能·守锐",
          "rageSymbiosisChargeAmount": "3.4 协战·怒气共生",
          "rageSymbiosisPerBattleUses": "3.4 协战·怒气共生",
          "rageSymbiosisMinRp": "3.4 协战·怒气共生"
        },
        "hooks": [
          {
            "hook": "ON_ACTION_DONE",
            "when": {
              "expr": "flag('isPet') == 1"
            },
            "oncePer": "turn",
            "priorityClass": "OTHER",
            "ops": [
              {
                "op": "GAIN_RP",
                "amount": 15,
                "softCap": 100,
                "desc": "灵宠完成行动 +15 RP，≥100 不再增加"
              }
            ]
          }
        ]
      },
      "sources": {
        "initial": "4.6",
        "actionGain": "4.6",
        "softCap": "4.6",
        "ultCost": "4.6",
        "overflowCap": "4.6",
        "hardCap": "4.6",
        "overflowStepRp": "4.6",
        "overflowStepBonus": "4.6",
        "overflowBonusMax": "4.6",
        "overflowPerRound": "4.6",
        "overflowPerRoundPct": "4.6",
        "hitGain": "4.2（防御态受击额外 +10 RP）",
        "hitFlatGainDefault": "4.6",
        "hitPercentFactor": "4.6",
        "hitCap": "4.6",
        "shieldAbsorbGain": "4.3/4.6",
        "defendGain": "4.2",
        "defendActionGain": "4.6",
        "chaosSubstituteGain": "4.2/4.6",
        "skipWhenStunnedOrFrozen": "4.6",
        "notGrantedAtTurnEnd": "4.1",
        "outOfActionSoftCapExempt": "4.6",
        "resetOverflowHoldRoundsOnUlt": "4.6/R7"
      },
      "hooks": [
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "flag('isChaosSubstitute') == 0 && flag('isDefending') == 0"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "GAIN_RP",
              "amount": 15,
              "softCap": 100,
              "hardCap": 200,
              "desc": "完成行动 +15 RP，≥100 不再增加；混乱代打不计"
            }
          ]
        },
        {
          "hook": "ON_HP_LOSS",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "GAIN_RP",
              "percentOfMaxHpFactor": 100,
              "maxPerHit": 75,
              "hardCap": 200,
              "shieldAbsorbGain": 0,
              "desc": "受击 RP＝本次实际扣除生命百分比 ×100，单次上限 +75，护盾吸收部分不产 RP，仅此部分可溢出至 200"
            }
          ]
        },
        {
          "hook": "ON_HP_LOSS",
          "when": {
            "expr": "flag('isDefending') == 1"
          },
          "oncePer": "round",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "GAIN_RP",
              "amount": 10,
              "hardCap": 200,
              "desc": "防御受击额外 +10 RP，与受击 RP 叠加"
            }
          ]
        }
      ]
    },
    "downed": {
      "name": "倒地、负血、阵亡与扶起",
      "desc": "人物气血可降为负，累计跨越 −50% 即彻底阵亡（无需恰好等于），不可被治疗/复苏扶起；倒地每回合自动扣血 10%/15%/20%/25%/30%（之后维持 30%），护盾不拦、不产 RP；倒地受伤害梯度减伤 第 1 回合 −70%、第 2 回合 −50%、第 3 回合起 −30%；灵宠气血归零进入灵契断绝，不走负血梯度。顺序严格为：倒地结算 → 补天玉检查 → 全灭判负。",
      "source": "4.7/R13/R14",
      "sequence": [
        0.1,
        0.15,
        0.2,
        0.25,
        0.3
      ],
      "sequenceAfterRound5": 0.3,
      "damageReduction": [
        0.7,
        0.5,
        0.3
      ],
      "damageReductionFromRound": 3,
      "deathLine": -0.5,
      "deathOnStrictCross": true,
      "reviveTarget": {
        "name": "扶起比例与复苏配额",
        "desc": "扶起：普通治疗 30%、「复苏」50%，均为固定值不受治疗系数影响；复苏 CD 3 回合、每局每角色最多 2 次；灵宠施放复苏消耗目标主人的次数，与人物复苏共用同一 2 次配额，同时额外消耗灵宠自身 2 点灵力（灵力不足则不触发）；普通回春类治疗仅作用于气血 >0 单位，不拉负血。",
        "source": "4.7/3.1",
        "normalHealPct": 0.3,
        "reviveSkillPct": 0.5,
        "fixedNotAffectedByHealCoeff": true,
        "reviveCooldownRounds": 3,
        "reviveMaxPerHeroPerBattle": 2,
        "petReviveSharesOwnerQuota": true,
        "petReviveSpiritCost": 2,
        "petReviveBlockedIfSpiritInsufficient": true,
        "normalHealOnlyAboveZero": true,
        "sources": {
          "normalHealPct": "4.7",
          "reviveSkillPct": "4.7/3.1",
          "fixedNotAffectedByHealCoeff": "4.7/3.1",
          "reviveCooldownRounds": "4.7",
          "reviveMaxPerHeroPerBattle": "4.7",
          "petReviveSharesOwnerQuota": "4.7",
          "petReviveSpiritCost": "4.7"
        }
      },
      "butianyuRevive": {
        "artifactId": "butianyu",
        "name": "补天玉（倒地检查）",
        "desc": "人物倒地扶起至 20% 气血 + 3 回合每回合回 10%，每场 1 次；最后站立人物倒地时可在全灭判负前触发并扶起，阻止判负；扶起成功清除负血并脱离倒地；灵宠不适用。",
        "source": "3.5/4.7/R13",
        "revivePct": 0.2,
        "healPctPerRound": 0.1,
        "healRounds": 3,
        "usesPerBattle": 1,
        "heroOnly": true,
        "blocksWipe": true,
        "sources": {
          "revivePct": "3.5",
          "healPctPerRound": "3.5",
          "healRounds": "3.5",
          "usesPerBattle": "3.5",
          "heroOnly": "4.7/R13",
          "blocksWipe": "4.7/R13"
        }
      },
      "renewBond": {
        "name": "燃血续契 / 中断续契",
        "desc": "灵宠气血归零进入灵契断绝（本局退场、不走负血梯度，仍计入全灭判负），每个灵宠只能由该主人复活；「燃血续契」不占回合行动、不计入技能池与携带上限，施放后技能名自动改为「中断续契」；续契每回合结束扣主人 10% 最大气血与 10% 最大法力，成功扣一次计 1 个已扣成功回合，满 5 自动结束并隐藏技能；主人气血或法力低于 30% 时本回合不扣、不计成功回合，恢复到 ≥30% 后继续；灵宠按已扣成功回合数 ×20% 最大气血归队；「中断续契」不占回合行动，主动使用按 ×20% 归队，主人中途阵亡时于回合结束时自动使用按 ×10% 归队。",
        "source": "4.7/R14",
        "tickPctMaxHp": 0.1,
        "tickPctMaxMp": 0.1,
        "tickThresholdPct": 0.3,
        "maxSuccessfulTicks": 5,
        "returnPctPerSuccessfulTick": 0.2,
        "interruptReturnPctPerSuccessfulTick": 0.2,
        "ownerDeathAutoInterruptReturnPctPerSuccessfulTick": 0.1,
        "usesTurnAction": false,
        "countsInSkillPool": false,
        "sources": {
          "tickPctMaxHp": "4.7",
          "tickPctMaxMp": "4.7",
          "tickThresholdPct": "4.7",
          "maxSuccessfulTicks": "4.7",
          "returnPctPerSuccessfulTick": "4.7",
          "interruptReturnPctPerSuccessfulTick": "4.7",
          "ownerDeathAutoInterruptReturnPctPerSuccessfulTick": "4.7"
        }
      },
      "sacrificeDormant": {
        "name": "献祭爆发与灵契沉睡",
        "desc": "献祭后立即获得灵宠最大气血 30% 护盾、自身 3 回合伤害 +30%；灵宠进入灵契沉睡，2 回合后以 50% 最大气血、清除异常归队；沉睡期间不可选中/不可行动/不计入存活单位数/不参与 100 回合气血占比求和/不走负血流程，计入全灭判负；献祭不触发任何亡语。",
        "source": "4.7/附录 B 献祭爆发条/R14",
        "shieldPctPetMaxHp": 0.3,
        "damageBonus": 0.3,
        "damageBonusRounds": 3,
        "dormantRounds": 2,
        "returnPctMaxHp": 0.5,
        "countsInWipe": true,
        "isAlive": false,
        "triggersDeathrattle": false,
        "sources": {
          "shieldPctPetMaxHp": "附录 B 献祭爆发",
          "damageBonus": "附录 B 献祭爆发",
          "damageBonusRounds": "附录 B 献祭爆发",
          "dormantRounds": "4.7/附录 B 献祭爆发",
          "returnPctMaxHp": "4.7/附录 B 献祭爆发",
          "countsInWipe": "4.7/R14",
          "isAlive": "4.7",
          "triggersDeathrattle": "4.7/R14"
        }
      },
      "statusFields": [
        {
          "status": "STANDING",
          "name": "站立",
          "isAlive": true,
          "countsInWipe": true,
          "isTargetable": true,
          "allowsNegativeHp": false,
          "source": "4.7"
        },
        {
          "status": "DOWNED",
          "name": "倒地",
          "isAlive": false,
          "countsInWipe": true,
          "isTargetable": "仅扶起/复苏类",
          "allowsNegativeHp": true,
          "source": "4.7"
        },
        {
          "status": "DEAD",
          "name": "阵亡",
          "isAlive": false,
          "countsInWipe": true,
          "isTargetable": false,
          "allowsNegativeHp": true,
          "deathLine": -0.5,
          "source": "4.7"
        },
        {
          "status": "SEVERED",
          "name": "灵契断绝",
          "isAlive": false,
          "countsInWipe": true,
          "isTargetable": false,
          "allowsNegativeHp": false,
          "source": "4.7"
        },
        {
          "status": "DORMANT",
          "name": "灵契沉睡",
          "isAlive": false,
          "countsInWipe": true,
          "isTargetable": false,
          "allowsNegativeHp": false,
          "source": "4.7/R14"
        }
      ],
      "resolutionOrder": [
        "倒地结算（伤害、倒地状态与负血变化，含回合自动递增）",
        "补天玉检查（仅人物最后站立者倒地时可触发并阻止判负）",
        "全灭判负（仅当补天玉未触发且一方 10 单位全部倒地/阵亡/断绝/沉睡）"
      ],
      "turnOrderCheck": [
        "回合开始（回合级法宝→行动序列，剔除眩晕/冰封）",
        "单位行动后结算",
        "灵宠气血归零入断绝",
        "倒地结算后补天玉检查（仅人物最后站立者，阻止判负）",
        "全灭判负",
        "回合末（MP+10/DOT/状态−1/续契扣血/沉睡计时）",
        "第 100 回合判定（① 存活数 ② 气血百分比之和 ③ 平局）"
      ],
      "roundCapJudgement": {
        "name": "100 回合上限判定",
        "desc": "① 存活单位数（气血 >0，人宠同权；倒地/阵亡/灵契断绝/灵契沉睡不计）多者胜；② 相同则比较存活单位当前气血百分比之和；③ 仍相同判平局：单人按挑战方负，PVP 双方不计胜点、按竞技点产出公式各得平局档竞技点。",
        "source": "4.7",
        "steps": [
          "存活单位数",
          "存活单位当前气血百分比之和",
          "平局（单人按挑战方负/PVP 各得平局档竞技点）"
        ],
        "roundCap": 100
      },
      "sources": {
        "sequence": "4.7",
        "sequenceAfterRound5": "4.7",
        "damageReduction": "4.7",
        "damageReductionFromRound": "4.7",
        "deathLine": "4.7",
        "deathOnStrictCross": "4.7",
        "resolutionOrder": "4.7/R13"
      },
      "hooks": [
        {
          "hook": "ON_DOWNED",
          "when": {
            "expr": "attr('downedGain') == 0"
          },
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "TRUE_DAMAGE",
              "ratioOfMaxHp": 0.1,
              "bypassShield": true,
              "hitRp": false,
              "reflect": false,
              "desc": "倒地后第 1 回合自动扣最大气血 10%，护盾不拦、不产 RP、不触发反噬"
            }
          ]
        },
        {
          "hook": "ON_DOWNED",
          "when": {
            "expr": "attr('downedGain') == 1"
          },
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "TRUE_DAMAGE",
              "ratioOfMaxHp": 0.15,
              "bypassShield": true,
              "hitRp": false,
              "reflect": false,
              "desc": "倒地后第 2 回合自动扣最大气血 15%"
            }
          ]
        },
        {
          "hook": "ON_DOWNED",
          "when": {
            "expr": "attr('downedGain') == 2"
          },
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "TRUE_DAMAGE",
              "ratioOfMaxHp": 0.2,
              "bypassShield": true,
              "hitRp": false,
              "reflect": false,
              "desc": "倒地后第 3 回合自动扣最大气血 20%"
            }
          ]
        },
        {
          "hook": "ON_DOWNED",
          "when": {
            "expr": "attr('downedGain') == 3"
          },
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "TRUE_DAMAGE",
              "ratioOfMaxHp": 0.25,
              "bypassShield": true,
              "hitRp": false,
              "reflect": false,
              "desc": "倒地后第 4 回合自动扣最大气血 25%"
            }
          ]
        },
        {
          "hook": "ON_DOWNED",
          "when": {
            "expr": "attr('downedGain') >= 4"
          },
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "TRUE_DAMAGE",
              "ratioOfMaxHp": 0.3,
              "bypassShield": true,
              "hitRp": false,
              "reflect": false,
              "desc": "倒地后第 5 回合起维持自动扣最大气血 30%"
            }
          ]
        },
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "attr('downedGain') == 0"
          },
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "damageReduction",
              "value": 0.7,
              "mode": "set",
              "desc": "倒地第 1 回合受伤害 −70%"
            }
          ]
        },
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "attr('downedGain') == 1"
          },
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "damageReduction",
              "value": 0.5,
              "mode": "set",
              "desc": "倒地第 2 回合受伤害 −50%"
            }
          ]
        },
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "attr('downedGain') >= 2"
          },
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "damageReduction",
              "value": 0.3,
              "mode": "set",
              "desc": "倒地第 3 回合起受伤害 −30%"
            }
          ]
        },
        {
          "hook": "ON_HP_LOSS",
          "when": {
            "expr": "attr('hp') / attr('maxHp') <= -0.5"
          },
          "oncePer": "battle",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "SET_FLAG",
              "key": "status",
              "value": "DEAD",
              "desc": "累计跨越 −50% 即彻底阵亡（无需恰好等于），不可被治疗/复苏扶起"
            }
          ]
        },
        {
          "hook": "ON_DOWNED",
          "when": {
            "expr": "flag('lastStandingHeroDowned') == 1"
          },
          "oncePer": "battle",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "REVIVE",
              "ratioOfMaxHp": 0.2,
              "clearNegativeHp": true,
              "healPctPerRound": 0.1,
              "healRounds": 3,
              "blocksWipe": true,
              "desc": "补天玉检查：最后站立人物倒地时扶起至 20% 气血 + 3 回合每回合回 10%，每场 1 次，阻止判负；灵宠不适用"
            }
          ]
        }
      ]
    },
    "adjacent": {
      "name": "相邻单位",
      "desc": "按编组序号 ±1 的存活单位，序号 ±1 无存活者不再向外寻找；适用于腐蚀渗甲、青萝缠心套等一切相邻效果。",
      "source": "8",
      "rule": "groupIndex ±1 存活单位，不向外扩展",
      "offsets": [
        -1,
        1
      ],
      "expandBeyondOneStep": false,
      "requireAlive": true,
      "appliesTo": [
        "腐蚀渗甲",
        "青萝缠心套 4 件",
        "一切相邻效果"
      ],
      "sources": {
        "offsets": "8",
        "expandBeyondOneStep": "8",
        "requireAlive": "8",
        "appliesTo": "8/B.4 腐蚀渗甲/B.3 青萝缠心套 4 件"
      },
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "adjacentAlive() >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "EMIT_EVENT",
              "event": "ADJACENT_RESOLVED",
              "offsets": [
                -1,
                1
              ],
              "expandBeyondOneStep": false,
              "desc": "解析编组序号 ±1 存活单位（不向外扩展），供一切相邻效果调用"
            }
          ]
        }
      ]
    },
    "queue": {
      "name": "回合与行动队列",
      "desc": "回合开始触发回合级法宝 → 按速度降序生成行动序列（同速随机/按编组序号升序，人宠混编）；未选「延迟行动」者按速度降序，选延迟者按速度升序，两者分阶段，双方规则一致；被冰封/眩晕者跳过行动且不入队；每单位每回合 1 次行动，行动模式不可中途变更。",
      "source": "4.1/5.1",
      "heroBeforePet": true,
      "heroBeforePetBasis": "同速按编组序号升序，人物 0–4 先于灵宠 5–9（5.1 掷骰序）",
      "delayRule": "未选「延迟行动」者按速度降序；选延迟者按速度升序；两者分阶段，双方规则一致；宠物独立选择延迟",
      "normalSort": "DESC",
      "delaySort": "ASC",
      "firstLastRule": "匹配判定的先后手仅影响初始状态，不影响延迟行动阶段的速度升序排序",
      "excludeStatuses": [
        "stun",
        "freeze"
      ],
      "sameSpeedTieBreak": "groupIndex 升序；同速随机由 RNG_ACTION 洗牌（4.1/5.1）",
      "actionsPerUnitPerTurn": 1,
      "canChangeActionModeMidTurn": false,
      "turnEnd": {
        "name": "回合末结算",
        "desc": "回合末 MP +10、DOT 结算、状态回合数 −1；RP 不在回合末发放。",
        "source": "4.1/4.6",
        "mpRegen": 10,
        "statusTurnDec": 1,
        "dotSettled": true,
        "rpGrantedAtTurnEnd": false,
        "sources": {
          "mpRegen": "4.1/4.6",
          "statusTurnDec": "4.1",
          "dotSettled": "4.1",
          "rpGrantedAtTurnEnd": "4.1"
        }
      },
      "sources": {
        "heroBeforePet": "5.1 编组序号升序",
        "delayRule": "4.1",
        "normalSort": "4.1",
        "delaySort": "4.1",
        "firstLastRule": "4.1",
        "excludeStatuses": "4.1",
        "actionsPerUnitPerTurn": "4.1",
        "canChangeActionModeMidTurn": "4.1"
      }
    },
    "group": {
      "name": "编组与单位上限",
      "desc": "每方 5 名人物 + 5 只灵宠（共 10 单位），双方共 20 单位；人物编组序号 0–4、灵宠 5–9，单位 ID A0..A9 / B0..B9；一切遍历按 unitId 升序；100 回合硬上限。",
      "source": "1.1/precedence.md§0",
      "heroPerSide": 5,
      "petPerSide": 5,
      "unitsPerSide": 10,
      "unitsTotal": 20,
      "groupIndexHero": [
        0,
        1,
        2,
        3,
        4
      ],
      "groupIndexPet": [
        5,
        6,
        7,
        8,
        9
      ],
      "unitIdPrefixSideA": "A",
      "unitIdPrefixSideB": "B",
      "roundCap": 100,
      "targetDurationMinutesMin": 15,
      "targetDurationMinutesMax": 40,
      "normalRoundsMin": 20,
      "normalRoundsMax": 35,
      "sources": {
        "heroPerSide": "1.1",
        "petPerSide": "1.1",
        "unitsPerSide": "1.1/4.7",
        "unitsTotal": "1.1",
        "groupIndexHero": "precedence.md§0",
        "groupIndexPet": "precedence.md§0",
        "unitIdPrefixSideA": "precedence.md§0",
        "unitIdPrefixSideB": "precedence.md§0",
        "roundCap": "1.1/4.7",
        "targetDurationMinutesMin": "1.1",
        "targetDurationMinutesMax": "1.1",
        "normalRoundsMin": "1.1",
        "normalRoundsMax": "1.1"
      }
    },
    "effectPriority": {
      "name": "3.4 效果触发优先级",
      "desc": "防御/免疫 > 护盾 > 伤害加成；同级按编组序号升序；每类每目标每时点最多触发 1 次；未列入三类的效果可并行，资源竞争（每回合仅 1 次额外行动）按编组序号先到先得。",
      "source": "3.4/precedence.md§3",
      "classes": {
        "DEFENSE_IMMUNE": 3,
        "SHIELD": 2,
        "DAMAGE_MOD": 1,
        "OTHER": 0
      },
      "sameClassTieBreak": "groupIndex 升序",
      "maxTriggersPerClassPerTargetPerMoment": 1,
      "resourceContention": "按编组序号先到先得",
      "sources": {
        "classes": "precedence.md§3/dsl-spec.js",
        "sameClassTieBreak": "3.4/precedence.md§3",
        "maxTriggersPerClassPerTargetPerMoment": "3.4/precedence.md§3",
        "resourceContention": "3.4/precedence.md§3"
      }
    },
    "rngStreams": {
      "name": "确定性随机流",
      "desc": "各 RNG 流独立 PRNG，禁止共用一条流；seed(stream)=SHA256(master_seed||':'||battleId||':'||stream)[0:8]，PRNG 统一 xoshiro256** 或 PCG64，禁用宿主随机；掷骰序按编组序号升序、禁依赖哈希表顺序。",
      "source": "5.1/precedence.md§2",
      "streams": [
        "RNG_INIT",
        "RNG_ACTION",
        "RNG_HIT",
        "RNG_DODGE",
        "RNG_FLOAT",
        "RNG_CRIT",
        "RNG_AFFIX",
        "RNG_TRANSFORM",
        "RNG_REFLECT",
        "RNG_AI",
        "RNG_CHAOS",
        "RNG_MODE",
        "RNG_LOOT"
      ],
      "seedHashPrefixLength": 8,
      "order": "编组序号升序；calcDamage 按 1命中→1闪避→8浮动→9暴击消费；反噬链深度 1→2；附着→反应→冰封转化→二次反噬",
      "sources": {
        "streams": "5.1",
        "seedHashPrefixLength": "5.1",
        "order": "5.1"
      }
    },
    "difficulty": {
      "name": "AI 难度分级",
      "desc": "仅改变 AI 决策准确率（切磋 70% / 进阶 90% / 论道 100% 且集火协同），不改数值。",
      "source": "1.2/4.2",
      "practice": 0.7,
      "advanced": 0.9,
      "lundao": 1,
      "names": {
        "practice": "切磋",
        "advanced": "进阶",
        "lundao": "论道"
      },
      "sources": {
        "practice": "1.2/4.2",
        "advanced": "1.2/4.2",
        "lundao": "1.2/4.2"
      }
    },
    "presentation": {
      "name": "表现层可验收要求",
      "desc": "敌方在上、我方在下，人宠编组、宠物在人物后方；1280×720 起所有单位完整可见、无滚动条；动画时长 1.5–2s，单人可 2 倍速；倒地读秒条显示负血百分比、−50% 阵亡线与下一回合自动增量；灵契沉睡显示「N 回合后返回」。",
      "source": "8",
      "layoutMinWidth": 1280,
      "layoutMinHeight": 720,
      "animationSecondsMin": 1.5,
      "animationSecondsMax": 2,
      "singlePlayerMaxSpeed": 2,
      "deathLineDisplay": -0.5,
      "sources": {
        "layoutMinWidth": "8",
        "layoutMinHeight": "8",
        "animationSecondsMin": "8",
        "animationSecondsMax": "8",
        "singlePlayerMaxSpeed": "8",
        "deathLineDisplay": "8"
      }
    },
    "flags": {
      "name": "全局配置布尔量",
      "desc": "周常「五行克制反转」与 7.2 C5「五行颠倒」共用 invertFiveElements，同步作用于生成端五行混编约束与战斗端克制系数。",
      "source": "R15/2.2/7.2 C5",
      "invertFiveElements": false
    }
  },
  "attributes": {
    "name": "属性派生、加点、境界与借用修为",
    "desc": "《云墟仙战·擂台录》3.1 属性派生、3.2 加点境界与借用修为、3.4 推荐加点与灵宠灵力口径、3.6 境界战力加成系数；全部数值取自 docs/00-需求原文.md 与 00-contracts/precedence.md，公示于配队面板。",
    "source": "3.1/3.2/3.4/3.6/4.7/R6",
    "attributeMeta": {
      "name": "五项属性与每点收益",
      "desc": "顺序：力/灵/体/敏/耐；每点收益：力 +2 物攻；灵 +2 法攻、+3 MP；体 +16 气血、+0.3 双防；敏 +1.5 速度；耐 +1.6 物防、+1.2 法防。",
      "source": "3.1",
      "order": [
        "力",
        "灵",
        "体",
        "敏",
        "耐"
      ],
      "statMap": {
        "力": "atkPhys",
        "灵": "atkMag",
        "体": "maxHp",
        "敏": "speed",
        "耐": "defPhys"
      },
      "perPoint": [
        {
          "attribute": "力",
          "gains": {
            "atkPhys": 2
          },
          "desc": "力 +2 物攻",
          "source": "3.1",
          "sources": {
            "atkPhys": "3.1"
          }
        },
        {
          "attribute": "灵",
          "gains": {
            "atkMag": 2,
            "mp": 3
          },
          "desc": "灵 +2 法攻、+3 MP",
          "source": "3.1",
          "sources": {
            "atkMag": "3.1",
            "mp": "3.1"
          }
        },
        {
          "attribute": "体",
          "gains": {
            "maxHp": 16,
            "defPhys": 0.3,
            "defMag": 0.3
          },
          "desc": "体 +16 气血、+0.3 双防",
          "source": "3.1",
          "sources": {
            "maxHp": "3.1",
            "defPhys": "3.1",
            "defMag": "3.1"
          }
        },
        {
          "attribute": "敏",
          "gains": {
            "speed": 1.5
          },
          "desc": "敏 +1.5 速度",
          "source": "3.1",
          "sources": {
            "speed": "3.1"
          }
        },
        {
          "attribute": "耐",
          "gains": {
            "defPhys": 1.6,
            "defMag": 1.2
          },
          "desc": "耐 +1.6 物防、+1.2 法防",
          "source": "3.1",
          "sources": {
            "defPhys": "3.1",
            "defMag": "3.1"
          }
        }
      ]
    },
    "derivation": [
      {
        "key": "maxHp",
        "name": "气血",
        "desc": "气血 = 150 + 体 × 16",
        "formula": "150 + 体 × 16",
        "base": 150,
        "terms": [
          {
            "attribute": "体",
            "coefficient": 16,
            "source": "3.1"
          }
        ],
        "source": "3.1",
        "sources": {
          "150": "3.1",
          "体×16": "3.1"
        }
      },
      {
        "key": "maxMp",
        "name": "法力",
        "desc": "法力 = 80 + 灵 × 3",
        "formula": "80 + 灵 × 3",
        "base": 80,
        "terms": [
          {
            "attribute": "灵",
            "coefficient": 3,
            "source": "3.1"
          }
        ],
        "source": "3.1",
        "sources": {
          "80": "3.1",
          "灵×3": "3.1"
        }
      },
      {
        "key": "atkPhys",
        "name": "物攻",
        "desc": "物攻 = 20 + 力 × 2",
        "formula": "20 + 力 × 2",
        "base": 20,
        "terms": [
          {
            "attribute": "力",
            "coefficient": 2,
            "source": "3.1"
          }
        ],
        "source": "3.1",
        "sources": {
          "20": "3.1",
          "力×2": "3.1"
        }
      },
      {
        "key": "atkMag",
        "name": "法攻",
        "desc": "法攻 = 20 + 灵 × 2",
        "formula": "20 + 灵 × 2",
        "base": 20,
        "terms": [
          {
            "attribute": "灵",
            "coefficient": 2,
            "source": "3.1"
          }
        ],
        "source": "3.1",
        "sources": {
          "20": "3.1",
          "灵×2": "3.1"
        }
      },
      {
        "key": "defPhys",
        "name": "物防",
        "desc": "物防 = 10 + 耐 × 1.6 + 体 × 0.3",
        "formula": "10 + 耐 × 1.6 + 体 × 0.3",
        "base": 10,
        "terms": [
          {
            "attribute": "耐",
            "coefficient": 1.6,
            "source": "3.1"
          },
          {
            "attribute": "体",
            "coefficient": 0.3,
            "source": "3.1"
          }
        ],
        "source": "3.1",
        "sources": {
          "10": "3.1",
          "耐×1.6": "3.1",
          "体×0.3": "3.1"
        }
      },
      {
        "key": "defMag",
        "name": "法防",
        "desc": "法防 = 10 + 耐 × 1.2 + 体 × 0.3",
        "formula": "10 + 耐 × 1.2 + 体 × 0.3",
        "base": 10,
        "terms": [
          {
            "attribute": "耐",
            "coefficient": 1.2,
            "source": "3.1"
          },
          {
            "attribute": "体",
            "coefficient": 0.3,
            "source": "3.1"
          }
        ],
        "source": "3.1",
        "sources": {
          "10": "3.1",
          "耐×1.2": "3.1",
          "体×0.3": "3.1"
        }
      },
      {
        "key": "speed",
        "name": "速度",
        "desc": "速度 = 10 + 敏 × 1.5",
        "formula": "10 + 敏 × 1.5",
        "base": 10,
        "terms": [
          {
            "attribute": "敏",
            "coefficient": 1.5,
            "source": "3.1"
          }
        ],
        "source": "3.1",
        "sources": {
          "10": "3.1",
          "敏×1.5": "3.1"
        }
      }
    ],
    "pointGain": {
      "name": "加点点数来源",
      "desc": "每角色 50 点自有加点，从灵脉池借入的点数并入五维可分配加点，总额度 80（自有点 ≤ 50）；可一键重置；每满 10 点分配触发境界；每只灵宠 30 点自由加点；升级不增加加点点数；属性重置首次免费，之后人物 30 声望/次、灵宠 15 声望/次。",
      "source": "3.2/3.4/6.1/6.3",
      "perLevel": 0,
      "freePoints": 50,
      "petFreePoints": 30,
      "realmStepPoints": 10,
      "resetCostHero": 30,
      "resetCostPet": 15,
      "firstResetFree": true,
      "oneClickReset": true,
      "petLevelCap": 5,
      "sources": {
        "perLevel": "3.2/3.4/6.1（升级不增加 50/30 点自由加点）",
        "freePoints": "3.2",
        "petFreePoints": "3.4/6.3",
        "realmStepPoints": "3.2",
        "resetCostHero": "6.1",
        "resetCostPet": "6.1",
        "firstResetFree": "6.1",
        "oneClickReset": "3.2",
        "petLevelCap": "6.1"
      }
    },
    "recommendedPoints": {
      "name": "推荐加点",
      "desc": "顺序：力/灵/体/敏/耐；人物每套合计 50 点，灵宠每套合计 30 点，配队界面实时公示。",
      "source": "3.2/3.4",
      "order": [
        "力",
        "灵",
        "体",
        "敏",
        "耐"
      ],
      "heroes": [
        {
          "sectId": "lingxiao",
          "name": "凌霄剑宗推荐加点",
          "desc": "凌霄 22/2/10/12/4（力22/灵2/体10/敏12/耐4），合计 50 点。",
          "vector": [
            22,
            2,
            10,
            12,
            4
          ],
          "allocation": {
            "力": 22,
            "灵": 2,
            "体": 10,
            "敏": 12,
            "耐": 4
          },
          "sum": 50,
          "source": "3.2",
          "sources": {
            "力": "3.2",
            "灵": "3.2",
            "体": "3.2",
            "敏": "3.2",
            "耐": "3.2"
          }
        },
        {
          "sectId": "qingteng",
          "name": "青藤仙谷推荐加点",
          "desc": "青藤 2/20/16/8/4（力2/灵20/体16/敏8/耐4），合计 50 点。",
          "vector": [
            2,
            20,
            16,
            8,
            4
          ],
          "allocation": {
            "力": 2,
            "灵": 20,
            "体": 16,
            "敏": 8,
            "耐": 4
          },
          "sum": 50,
          "source": "3.2",
          "sources": {
            "力": "3.2",
            "灵": "3.2",
            "体": "3.2",
            "敏": "3.2",
            "耐": "3.2"
          }
        },
        {
          "sectId": "canglan",
          "name": "沧澜水榭推荐加点",
          "desc": "沧澜 2/20/10/16/2（力2/灵20/体10/敏16/耐2），合计 50 点。",
          "vector": [
            2,
            20,
            10,
            16,
            2
          ],
          "allocation": {
            "力": 2,
            "灵": 20,
            "体": 10,
            "敏": 16,
            "耐": 2
          },
          "sum": 50,
          "source": "3.2",
          "sources": {
            "力": "3.2",
            "灵": "3.2",
            "体": "3.2",
            "敏": "3.2",
            "耐": "3.2"
          }
        },
        {
          "sectId": "chiyan",
          "name": "赤焰炎宗推荐加点",
          "desc": "赤焰 24/4/10/10/2（力24/灵4/体10/敏10/耐2），合计 50 点。",
          "vector": [
            24,
            4,
            10,
            10,
            2
          ],
          "allocation": {
            "力": 24,
            "灵": 4,
            "体": 10,
            "敏": 10,
            "耐": 2
          },
          "sum": 50,
          "source": "3.2",
          "sources": {
            "力": "3.2",
            "灵": "3.2",
            "体": "3.2",
            "敏": "3.2",
            "耐": "3.2"
          }
        },
        {
          "sectId": "panshi",
          "name": "磐石禅门推荐加点",
          "desc": "磐石 10/6/20/4/10（力10/灵6/体20/敏4/耐10），合计 50 点。",
          "vector": [
            10,
            6,
            20,
            4,
            10
          ],
          "allocation": {
            "力": 10,
            "灵": 6,
            "体": 20,
            "敏": 4,
            "耐": 10
          },
          "sum": 50,
          "source": "3.2",
          "sources": {
            "力": "3.2",
            "灵": "3.2",
            "体": "3.2",
            "敏": "3.2",
            "耐": "3.2"
          }
        }
      ],
      "pets": [
        {
          "key": "attack",
          "name": "攻击型灵宠推荐加点",
          "desc": "攻击 力12/灵2/体6/敏8/耐2，合计 30 点；适用云朵灵猴、云岭雪狼、鎏金剑螳。",
          "vector": [
            12,
            2,
            6,
            8,
            2
          ],
          "allocation": {
            "力": 12,
            "灵": 2,
            "体": 6,
            "敏": 8,
            "耐": 2
          },
          "sum": 30,
          "source": "3.4",
          "sources": {
            "力": "3.4",
            "灵": "3.4",
            "体": "3.4",
            "敏": "3.4",
            "耐": "3.4"
          }
        },
        {
          "key": "support",
          "name": "辅助型灵宠推荐加点",
          "desc": "辅助 力2/灵12/体6/敏8/耐2，合计 30 点；适用捣药玉兔、赤焰灵狐、瑶池仙鹤。",
          "vector": [
            2,
            12,
            6,
            8,
            2
          ],
          "allocation": {
            "力": 2,
            "灵": 12,
            "体": 6,
            "敏": 8,
            "耐": 2
          },
          "sum": 30,
          "source": "3.4",
          "sources": {
            "力": "3.4",
            "灵": "3.4",
            "体": "3.4",
            "敏": "3.4",
            "耐": "3.4"
          }
        },
        {
          "key": "guard",
          "name": "守护型灵宠推荐加点",
          "desc": "守护 力4/灵2/体12/敏2/耐10，合计 30 点；适用玄甲小龟、岩甲地灵（机关木鸢另见 3.4 表 力2/灵8/体6/敏12/耐2）。",
          "vector": [
            4,
            2,
            12,
            2,
            10
          ],
          "allocation": {
            "力": 4,
            "灵": 2,
            "体": 12,
            "敏": 2,
            "耐": 10
          },
          "sum": 30,
          "source": "3.4",
          "sources": {
            "力": "3.4",
            "灵": "3.4",
            "体": "3.4",
            "敏": "3.4",
            "耐": "3.4"
          }
        }
      ],
      "petExtra": {
        "name": "机关木鸢专属推荐加点",
        "desc": "力2/灵8/体6/敏12/耐2，合计 30 点；取自 3.4 基础成长配置表。",
        "vector": [
          2,
          8,
          6,
          12,
          2
        ],
        "sum": 30,
        "source": "3.4 基础成长配置表"
      }
    },
    "realmConfig": {
      "name": "境界判定与战力加成通则",
      "desc": "每角色 50 点自由分配，借入后已分配（含借入）最高 80 点；每满 10 点分配触发境界（炼气/筑基/金丹/元婴/化神/炼虚/合体/大乘，共 8 境）；境界按已分配（含借入）点数实时判定；注入方因扣点掉境界时保留原境界被动（R6 默认同时保留战力加成系数）；有效战力加成系数上限 +50%。",
      "source": "3.2/3.6/R6",
      "stepPoints": 10,
      "realmCount": 8,
      "powerBonusCap": 0.5,
      "judgeByAllocatedIncludingBorrowed": true,
      "keepOriginalPassiveOnBorrowOut": true,
      "keepOriginalPowerCoefOnBorrowOut": true,
      "sources": {
        "stepPoints": "3.2",
        "realmCount": "3.2/灵脉池扩展",
        "powerBonusCap": "3.6",
        "judgeByAllocatedIncludingBorrowed": "3.2",
        "keepOriginalPassiveOnBorrowOut": "3.2",
        "keepOriginalPowerCoefOnBorrowOut": "R6"
      }
    },
    "realms": [
      {
        "key": "lianqi",
        "name": "炼气",
        "desc": "已分配点数 ≥10 触发；被动 +5% 气血；战力加成系数 +4%。",
        "minAllocatedPoints": 10,
        "powerCoef": 0.04,
        "passive": {
          "name": "炼气被动·气血 +5%",
          "desc": "自身气血 +5%（作用于 3.1 派生后属性）。",
          "stat": "maxHp",
          "value": 0.05,
          "mode": "multiply",
          "source": "3.2",
          "hooks": [
            {
              "hook": "ON_BATTLE_INIT",
              "oncePer": "battle",
              "priorityClass": "OTHER",
              "ops": [
                {
                  "op": "MOD_STAT",
                  "stat": "maxHp",
                  "value": 0.05,
                  "mode": "multiply",
                  "desc": "炼气 +5% 气血"
                }
              ]
            }
          ]
        },
        "source": "3.2/3.6",
        "sources": {
          "minAllocatedPoints": "3.2",
          "powerCoef": "3.6",
          "passive.value": "3.2"
        }
      },
      {
        "key": "zhuji",
        "name": "筑基",
        "desc": "已分配点数 ≥20 触发；被动 +3% 双攻；战力加成系数 +3%。",
        "minAllocatedPoints": 20,
        "powerCoef": 0.03,
        "passive": {
          "name": "筑基被动·双攻 +3%",
          "desc": "自身物攻与法攻各 +3%（作用于 3.1 派生后属性）。",
          "stats": [
            "atkPhys",
            "atkMag"
          ],
          "value": 0.03,
          "mode": "multiply",
          "source": "3.2",
          "hooks": [
            {
              "hook": "ON_BATTLE_INIT",
              "oncePer": "battle",
              "priorityClass": "OTHER",
              "ops": [
                {
                  "op": "MOD_STAT",
                  "stat": "atkPhys",
                  "value": 0.03,
                  "mode": "multiply",
                  "desc": "筑基 +3% 物攻"
                },
                {
                  "op": "MOD_STAT",
                  "stat": "atkMag",
                  "value": 0.03,
                  "mode": "multiply",
                  "desc": "筑基 +3% 法攻"
                }
              ]
            }
          ]
        },
        "source": "3.2/3.6",
        "sources": {
          "minAllocatedPoints": "3.2",
          "powerCoef": "3.6",
          "passive.value": "3.2"
        }
      },
      {
        "key": "jindan",
        "name": "金丹",
        "desc": "已分配点数 ≥30 触发；被动 +4% 速度；战力加成系数 +3%。",
        "minAllocatedPoints": 30,
        "powerCoef": 0.03,
        "passive": {
          "name": "金丹被动·速度 +4%",
          "desc": "自身速度 +4%（作用于 3.1 派生后属性）。",
          "stat": "speed",
          "value": 0.04,
          "mode": "multiply",
          "source": "3.2",
          "hooks": [
            {
              "hook": "ON_BATTLE_INIT",
              "oncePer": "battle",
              "priorityClass": "OTHER",
              "ops": [
                {
                  "op": "MOD_STAT",
                  "stat": "speed",
                  "value": 0.04,
                  "mode": "multiply",
                  "desc": "金丹 +4% 速度"
                }
              ]
            }
          ]
        },
        "source": "3.2/3.6",
        "sources": {
          "minAllocatedPoints": "3.2",
          "powerCoef": "3.6",
          "passive.value": "3.2"
        }
      },
      {
        "key": "yuanying",
        "name": "元婴",
        "desc": "已分配点数 ≥40 触发；被动 +5% 暴击率；战力加成系数 +5%。",
        "minAllocatedPoints": 40,
        "powerCoef": 0.05,
        "passive": {
          "name": "元婴被动·暴击率 +5%",
          "desc": "自身暴击率 +5%（与 4.3 基础暴击率 5% 相加）。",
          "stat": "critRate",
          "value": 0.05,
          "mode": "add",
          "source": "3.2",
          "hooks": [
            {
              "hook": "ON_BATTLE_INIT",
              "oncePer": "battle",
              "priorityClass": "OTHER",
              "ops": [
                {
                  "op": "MOD_STAT",
                  "stat": "critRate",
                  "value": 0.05,
                  "mode": "add",
                  "desc": "元婴 +5% 暴击率"
                }
              ]
            }
          ]
        },
        "source": "3.2/3.6",
        "sources": {
          "minAllocatedPoints": "3.2",
          "powerCoef": "3.6",
          "passive.value": "3.2"
        }
      },
      {
        "key": "huashen",
        "name": "化神",
        "desc": "已分配点数 ≥50 触发；被动 +15% 大招伤害；战力加成系数 +8%。",
        "minAllocatedPoints": 50,
        "powerCoef": 0.08,
        "passive": {
          "name": "化神被动·大招伤害 +15%",
          "desc": "自身释放大招时伤害 +15%。",
          "stat": "ultDamage",
          "value": 0.15,
          "mode": "multiply",
          "source": "3.2",
          "hooks": [
            {
              "hook": "PRE_DAMAGE",
              "when": {
                "expr": "flag('isUltimate') == 1"
              },
              "oncePer": "turn",
              "priorityClass": "DAMAGE_MOD",
              "ops": [
                {
                  "op": "MOD_STAT",
                  "stat": "ultDamage",
                  "value": 0.15,
                  "mode": "multiply",
                  "desc": "化神 +15% 大招伤害"
                }
              ]
            }
          ]
        },
        "source": "3.2/3.6",
        "sources": {
          "minAllocatedPoints": "3.2",
          "powerCoef": "3.6",
          "passive.value": "3.2"
        }
      },
      {
        "key": "lianxu",
        "name": "炼虚",
        "desc": "已分配点数 ≥60 触发；被动 +8% 暴击伤害；战力加成系数 +8%。",
        "minAllocatedPoints": 60,
        "powerCoef": 0.08,
        "passive": {
          "name": "炼虚被动·暴击伤害 +8%",
          "desc": "自身暴击伤害 +8%（作用于 4.3 暴伤加成）。",
          "stat": "critDamage",
          "value": 0.08,
          "mode": "add",
          "source": "灵脉池扩展",
          "hooks": [
            {
              "hook": "ON_BATTLE_INIT",
              "oncePer": "battle",
              "priorityClass": "OTHER",
              "ops": [
                {
                  "op": "MOD_STAT",
                  "stat": "critDamage",
                  "value": 0.08,
                  "mode": "add",
                  "desc": "炼虚 +8% 暴击伤害"
                }
              ]
            }
          ]
        },
        "source": "灵脉池扩展/3.2/3.6",
        "sources": {
          "minAllocatedPoints": "灵脉池扩展",
          "powerCoef": "灵脉池扩展",
          "passive.value": "灵脉池扩展"
        }
      },
      {
        "key": "heti",
        "name": "合体",
        "desc": "已分配点数 ≥70 触发；被动 +10% 治疗增效；战力加成系数 +8%。",
        "minAllocatedPoints": 70,
        "powerCoef": 0.08,
        "passive": {
          "name": "合体被动·治疗增效 +10%",
          "desc": "自身治疗生效 +10%。",
          "stat": "healEffect",
          "value": 0.1,
          "mode": "add",
          "source": "灵脉池扩展",
          "hooks": [
            {
              "hook": "ON_BATTLE_INIT",
              "oncePer": "battle",
              "priorityClass": "OTHER",
              "ops": [
                {
                  "op": "MOD_STAT",
                  "stat": "healEffect",
                  "value": 0.1,
                  "mode": "add",
                  "desc": "合体 +10% 治疗增效"
                }
              ]
            }
          ]
        },
        "source": "灵脉池扩展/3.2/3.6",
        "sources": {
          "minAllocatedPoints": "灵脉池扩展",
          "powerCoef": "灵脉池扩展",
          "passive.value": "灵脉池扩展"
        }
      },
      {
        "key": "dacheng",
        "name": "大乘",
        "desc": "已分配点数 ≥80 触发；被动 +6% 状态命中与 +6% 状态抵抗；战力加成系数 +9%。",
        "minAllocatedPoints": 80,
        "powerCoef": 0.09,
        "passive": {
          "name": "大乘被动·状态命中/抵抗 +6%",
          "desc": "自身状态命中 +6%、状态抵抗 +6%。",
          "stats": [
            "statusHit",
            "statusResist"
          ],
          "value": 0.06,
          "mode": "add",
          "source": "灵脉池扩展",
          "hooks": [
            {
              "hook": "ON_BATTLE_INIT",
              "oncePer": "battle",
              "priorityClass": "OTHER",
              "ops": [
                {
                  "op": "MOD_STAT",
                  "stat": "statusHit",
                  "value": 0.06,
                  "mode": "add",
                  "desc": "大乘 +6% 状态命中"
                },
                {
                  "op": "MOD_STAT",
                  "stat": "statusResist",
                  "value": 0.06,
                  "mode": "add",
                  "desc": "大乘 +6% 状态抵抗"
                }
              ]
            }
          ]
        },
        "source": "灵脉池扩展/3.2/3.6",
        "sources": {
          "minAllocatedPoints": "灵脉池扩展",
          "powerCoef": "灵脉池扩展",
          "passive.value": "灵脉池扩展"
        }
      }
    ],
    "borrow": {
      "name": "灵脉池",
      "desc": "角色可将未分配自有点按 3 点/次注入灵脉池，池得 2 点/次（1 点蒸发），每角色最多注入 10 次；其他角色可按 2 点/次从池借入，借入点直接并入五维加点与属性派生，每角色最多借入 15 次（≤ 30 借入点），可分配点数 = 50 点自有点 + 借入点数（无独立上限，由借入次数与池内余额约束），池不可透支。境界按已分配（含借入）点数每满 10 点实时判定（共 8 境，至 80 点）；注入方因扣点掉境界时保留原境界被动与战力加成系数（R6）。",
      "source": "3.2/2.3/R6",
      "outCost": 3,
      "inGain": 2,
      "evaporation": 1,
      "keepOriginalRealmPassive": true,
      "keepOriginalPowerCoef": true,
      "judgeRealmByAllocatedIncludingBorrowed": true,
      "maxBorrow": {
        "name": "借点上限口径",
        "desc": "注入次数 ≤ 10 次/角色（每次扣未分配自有点 3 点、池得 2 点）；借入次数 ≤ 15 次/角色、每次 2 点（≤ 30 借入点），可分配点数 = 50 自有点 + 借入点数，不设独立可分配上限；灵脉池借入总量不得超过池内可用修为（战前校验）。",
        "source": "3.2/2.3",
        "availableToLendFormula": "50 − 当前已分配点数",
        "maxLendTimesFormula": "min(10, floor((50 − 当前已分配点数) / 3))",
        "maxBorrowInPointsFormula": "借入次数 × 2 ≤ 15 × 2 = 30 点；可分配点数 = 50 + 借入点数",
        "maxBorrowInTimesFormula": "min(15, floor(池内可用 / 2))",
        "validationRule": "注入次数 ≤ 10 且自有点未分配 ≥ 3 × 注入次数；借入次数 ≤ 15、借入 ≤ 30、每角色已分配 ≤ 50 + 借入点数；灵脉池借入总量 ≤ 池内可用修为",
        "sources": {
          "availableToLendFormula": "3.2",
          "maxLendTimesFormula": "灵脉池扩展",
          "maxBorrowInPointsFormula": "灵脉池扩展",
          "maxBorrowInTimesFormula": "灵脉池扩展",
          "validationRule": "灵脉池扩展/2.3"
        }
      },
      "sources": {
        "outCost": "3.2",
        "inGain": "3.2",
        "evaporation": "3.2",
        "keepOriginalRealmPassive": "3.2",
        "keepOriginalPowerCoef": "R6",
        "judgeRealmByAllocatedIncludingBorrowed": "3.2"
      },
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "when": {
            "expr": "flag('realmDowngradedByBorrow') == 1"
          },
          "oncePer": "battle",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "SET_FLAG",
              "key": "keepOriginalRealmPassive",
              "value": true,
              "desc": "借出方因借点掉境界时保留原境界被动与战力加成系数"
            }
          ]
        }
      ],
      "maxInjectTimes": 10,
      "maxBorrowTimes": 15
    },
    "healCoeff": {
      "name": "治疗系数",
      "desc": "治疗系数 = 1 + 灵 × 0.02；其中「灵」取借用修为后已分配的有效点数；配队角色卡实时公示该系数，治疗与护盾预估按该系数展示；复苏固定 50% 不受系数影响，单独注明。",
      "formula": "1 + 灵 × 0.02",
      "base": 1,
      "perSpirit": 0.02,
      "spiritSource": "借用修为后已分配的有效「灵」点数（含借入）",
      "publicDisplayInTeamBuilder": true,
      "shieldEstimateUsesHealCoeff": true,
      "reviveFixedPct": 0.5,
      "reviveUnaffectedByHealCoeff": true,
      "source": "3.1/4.4/4.7/3.6",
      "sources": {
        "base": "3.1",
        "perSpirit": "3.1",
        "spiritSource": "3.1",
        "reviveFixedPct": "4.7/3.1",
        "reviveUnaffectedByHealCoeff": "3.1/4.7"
      },
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "healCoeff",
              "mode": "set",
              "valueExpr": "1 + attr('ling') * 0.02",
              "desc": "治疗系数 = 1 + 灵（借用修为后已分配有效点数，非灵宠灵力）× 0.02"
            }
          ]
        },
        {
          "hook": "ON_HP_LOSS",
          "when": {
            "expr": "flag('isRevive') == 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "HEAL",
              "ratioOfMaxHp": 0.5,
              "ignoreHealCoeff": true,
              "desc": "复苏固定 50%，不受治疗系数影响"
            }
          ]
        }
      ]
    },
    "petAttributes": {
      "name": "灵宠属性与加点口径",
      "desc": "六项属性（气血/物攻/法攻/物防/法防/速度）＝基础值 + 品种成长 + 30 点自由加点；基础六项之和约为人物队伍均值的 2/3；六项属性总值约为人物队伍均值 2/3；灵宠不设 MP，用灵力（初始 3、上限 5、每回合 +1）；「灵」只提供 +2 法攻，不提供 MP。",
      "source": "3.4/4.6",
      "freePoints": 30,
      "spiritGivesMp": false,
      "spiritGivesMagAtk": 2,
      "sixStatsTotalRatioToHeroAvg": 0.6666666666666666,
      "baseSixStatsRatioToHeroAvg": 0.6666666666666666,
      "spiritInitial": 3,
      "spiritCap": 5,
      "spiritPerRound": 1,
      "sources": {
        "freePoints": "3.4",
        "spiritGivesMp": "3.4",
        "spiritGivesMagAtk": "3.4",
        "sixStatsTotalRatioToHeroAvg": "3.4（约为 2/3）",
        "baseSixStatsRatioToHeroAvg": "3.4（约为 2/3）",
        "spiritInitial": "3.4/4.6",
        "spiritCap": "3.4/4.6",
        "spiritPerRound": "3.4/4.6"
      }
    }
  },
  "sects": [
    {
      "id": "common",
      "name": "通用",
      "element": "none",
      "role": "通用基础",
      "desc": "通用门派无五行属性与专属异常，仅提供通用技能「调息」：自身获得守势 25%（2 回合）并立即回复 15 MP；守势占唯一槽，与其他来源取最高不叠乘。",
      "passive": {
        "name": "无门派被动",
        "desc": "通用无门派被动；技能「调息」提供守势 25%（2 回合）与回复 15 MP，守势占唯一槽取最高不叠乘。",
        "hooks": []
      },
      "signatureSkillId": "hero_common_01",
      "signatureMechanic": "调息：守势 25%（2 回合）+ 回复 15 MP",
      "weakness": {
        "counteredByElement": "none",
        "anomaly": "none",
        "desc": "无五行属性，不参与五行克制判定；无专属五行异常。"
      },
      "statBias": {
        "text": "无",
        "primary": [],
        "recommendedAllocation": {
          "力": 0,
          "灵": 0,
          "体": 0,
          "敏": 0,
          "耐": 0
        }
      },
      "hooks": []
    },
    {
      "id": "lingxiao",
      "name": "凌霄剑宗",
      "element": "metal",
      "role": "物理群攻",
      "desc": "金行物理群攻门派。被动「剑意叠加」：每层剑意对该目标伤害 +5%，上限 5 层，切目标清零（霄河剑影套 6 件改为向下取整减半并重新绑定新目标）；五行异常为裂甲；副修时主修招牌机制基础效果 −15%（R5：仅削主修招牌基础值，同源取最高不叠乘）。",
      "passive": {
        "name": "剑意叠加",
        "desc": "每层剑意对该目标伤害 +5%，上限 5 层，切目标清零；霄河剑影套 6 件改为层数向下取整减半并立即重新绑定新目标。副修时此基础值 −15%（5%→4.25%），不削道韵本身。",
        "hooks": [
          {
            "hook": "RESOLVE_TARGET",
            "when": {
              "expr": "true"
            },
            "oncePer": "turn",
            "priorityClass": "OTHER",
            "ops": [
              {
                "op": "ADD_MARK",
                "markId": "jianyi",
                "action": "resetOnTargetSwitch",
                "maxStacks": 5,
                "desc": "切换目标时剑意清零；霄河剑影套 6 件改为向下取整减半并重新绑定新目标"
              }
            ]
          },
          {
            "hook": "ON_STATUS_ATTACH",
            "when": {
              "expr": "true"
            },
            "oncePer": "turn",
            "priorityClass": "OTHER",
            "ops": [
              {
                "op": "ADD_MARK",
                "markId": "jianyi",
                "stacks": 1,
                "maxStacks": 5,
                "target": "target",
                "desc": "每次攻击为该目标叠 1 层剑意，上限 5 层"
              }
            ]
          },
          {
            "hook": "PRE_DAMAGE",
            "when": {
              "expr": "true"
            },
            "oncePer": "turn",
            "priorityClass": "DAMAGE_MOD",
            "ops": [
              {
                "op": "MOD_STAT",
                "stat": "damageBonus",
                "mode": "addPerMark",
                "markId": "jianyi",
                "value": 0.05,
                "maxStacks": 5,
                "desc": "剑意每层对该目标伤害 +5%，上限 5 层；副修时按 −15% 削为 4.25%/层"
              }
            ]
          }
        ]
      },
      "signatureSkillId": "hero_lingxiao_01",
      "signatureMechanic": "剑意叠加（每层对该目标伤害 +5%，上限 5 层，切目标清零）",
      "weakness": {
        "counteredByElement": "fire",
        "anomaly": "裂甲",
        "desc": "金行受火行克制（火→金：克制 ×1.25、被克 ×0.8）；五行异常为裂甲（每层双防 −10%，上限 3 层，每层 2 回合）。"
      },
      "statBias": {
        "text": "力↑敏↑",
        "primary": [
          "力",
          "敏"
        ],
        "recommendedAllocation": {
          "力": 22,
          "灵": 2,
          "体": 10,
          "敏": 12,
          "耐": 4
        }
      },
      "hooks": []
    },
    {
      "id": "qingteng",
      "name": "青藤仙谷",
      "element": "wood",
      "role": "治疗/毒",
      "desc": "木行治疗与毒伤门派。被动：攻击后为己方气血 >0 且百分比最低者回复其已损失生命 15%（仅主动攻击、群攻只触发 1 次、不扶起倒地）；五行异常为藤毒；副修时主修招牌机制基础效果 −15%（R5：仅削主修招牌基础值，同源取最高不叠乘）。",
      "passive": {
        "name": "攻击后回血（已损失生命 15%）",
        "desc": "攻击后为己方气血 >0 且百分比最低者回复其已损失生命 15%（仅主动攻击、群攻只触发 1 次、不扶起倒地）。副修时此基础值 −15%（15%→12.75%），不削道韵本身。",
        "hooks": [
          {
            "hook": "ON_ACTION_DONE",
            "when": {
              "expr": "true"
            },
            "oncePer": "turn",
            "priorityClass": "OTHER",
            "ops": [
              {
                "op": "HEAL",
                "target": "allyLowestHpPercentStanding",
                "basis": "lostHp",
                "ratio": 0.15,
                "onlyActiveAttack": true,
                "groupAttackOnce": true,
                "noRevive": true,
                "desc": "为己方气血>0且百分比最低者回复其已损失生命15%；仅主动攻击、群攻只触发1次、不扶起倒地"
              }
            ]
          }
        ]
      },
      "signatureSkillId": "hero_qingteng_01",
      "signatureMechanic": "攻击后回复已损失生命 15% + 藤毒附着",
      "weakness": {
        "counteredByElement": "metal",
        "anomaly": "藤毒",
        "desc": "木行受金行克制（金→木：克制 ×1.25、被克 ×0.8）；五行异常为藤毒（每层每回合损失最大气血 8% 法术伤害，每层独立 3 回合，上限 3 层）。"
      },
      "statBias": {
        "text": "体↑灵↑",
        "primary": [
          "体",
          "灵"
        ],
        "recommendedAllocation": {
          "力": 2,
          "灵": 20,
          "体": 16,
          "敏": 8,
          "耐": 4
        }
      },
      "hooks": []
    },
    {
      "id": "canglan",
      "name": "沧澜水榭",
      "element": "water",
      "role": "减速控制",
      "desc": "水行减速控制门派。被动：攻击命中附加思潮侵蚀 1 层（状态抵抗 −5%/层，上限 3 层，2 回合）；寒霜每层速度 −8%，上限 3 层，≥2 层再附加 65% 转冰封；五行异常为寒霜/冰封；副修时主修招牌机制基础效果 −15%（R5：仅削主修招牌基础值，同源取最高不叠乘）。",
      "passive": {
        "name": "思潮侵蚀附着",
        "desc": "攻击命中附加思潮侵蚀 1 层（状态抵抗 −5%/层，上限 3 层，2 回合）。副修时此基础值 −15%（5%→4.25%/层），不改变控制时长与状态类型，不削道韵本身。",
        "hooks": [
          {
            "hook": "ON_STATUS_ATTACH",
            "when": {
              "expr": "true"
            },
            "oncePer": "turn",
            "priorityClass": "OTHER",
            "ops": [
              {
                "op": "ADD_STATUS",
                "statusId": "thoughtErosion",
                "stacks": 1,
                "turns": 2,
                "maxStacks": 3,
                "chance": 1,
                "desc": "攻击命中附加思潮侵蚀 1 层：状态抵抗 −5%/层，上限 3 层，2 回合，再次攻击刷新"
              }
            ]
          }
        ]
      },
      "signatureSkillId": "hero_canglan_01",
      "signatureMechanic": "思潮侵蚀 1 层（状态抵抗 −5%/层，上限 3 层，2 回合）",
      "weakness": {
        "counteredByElement": "earth",
        "anomaly": "寒霜/冰封",
        "desc": "水行受土行克制（土→水：克制 ×1.25、被克 ×0.8）；五行异常为寒霜（每层速度 −8%，上限 3 层；≥2 层 65% 转冰封）与冰封（1 回合，受伤 −80%，结束保留 1 层寒霜）。"
      },
      "statBias": {
        "text": "敏↑灵↑",
        "primary": [
          "敏",
          "灵"
        ],
        "recommendedAllocation": {
          "力": 2,
          "灵": 20,
          "体": 10,
          "敏": 16,
          "耐": 2
        }
      },
      "hooks": []
    },
    {
      "id": "chiyan",
      "name": "赤焰炎宗",
      "element": "fire",
      "role": "物理爆发",
      "desc": "火行物理爆发门派。被动：连续攻击技能叠加暴击率（原文未给定具体叠值，不臆造）；五行异常为灼烧（每回合损失最大气血 8% 物理伤害，3 回合可刷新，受暴击直伤 +20%）；副修时主修招牌机制基础效果 −15%（R5：仅削主修招牌基础值，同源取最高不叠乘）。",
      "passive": {
        "name": "连续攻击叠加暴击率",
        "desc": "连续攻击技能叠加暴击率（3.3 门派被动，原文未给定具体叠值，配置不臆造数值）；副修时该基础值按 −15% 折算，同源取最高不叠乘，不削道韵本身。",
        "hooks": [
          {
            "hook": "ON_ACTION_DONE",
            "when": {
              "expr": "true"
            },
            "oncePer": "turn",
            "priorityClass": "DAMAGE_MOD",
            "ops": [
              {
                "op": "SET_FLAG",
                "flag": "isAttacking",
                "value": 1,
                "desc": "赤焰炎宗连续攻击技能标记（3.3 门派被动：连续攻击技能叠加暴击率）"
              },
              {
                "op": "MOD_STAT",
                "stat": "critRate",
                "mode": "stackOnConsecutiveAttack",
                "value": null,
                "desc": "连续攻击技能叠加暴击率；原文未给具体叠值，按引擎常量读取，不臆造"
              }
            ]
          }
        ]
      },
      "signatureSkillId": "hero_chiyan_01",
      "signatureMechanic": "连续攻击技能叠加暴击率 + 灼烧附着",
      "weakness": {
        "counteredByElement": "water",
        "anomaly": "灼烧",
        "desc": "火行受水行克制（水→火：克制 ×1.25、被克 ×0.8）；五行异常为灼烧（每回合损失最大气血 8% 物理伤害，3 回合可刷新，受暴击直伤 +20%，DOT 不暴击）。"
      },
      "statBias": {
        "text": "力↑敏↑",
        "primary": [
          "力",
          "敏"
        ],
        "recommendedAllocation": {
          "力": 24,
          "灵": 4,
          "体": 10,
          "敏": 10,
          "耐": 2
        }
      },
      "hooks": []
    },
    {
      "id": "panshi",
      "name": "磐石禅门",
      "element": "earth",
      "role": "坦克/护盾",
      "desc": "土行坦克与护盾门派。被动：攻击为自己与随机友方套 10% 最大气血护盾（群攻只触发 1 次，护盾按拥有者治疗系数结算、等额吸收最终伤害直到打破或 3 回合）；五行异常为嘲讽/岩压；副修时主修招牌机制基础效果 −15%（R5：仅削主修招牌基础值，同源取最高不叠乘）。",
      "passive": {
        "name": "护盾（最大气血 10%）",
        "desc": "攻击为自己与随机友方套 10% 最大气血护盾（群攻只触发 1 次，生成时按拥有者治疗系数结算，直到打破或 3 回合）。副修时此基础值 −15%（10%→8.5%），不削道韵本身。",
        "hooks": [
          {
            "hook": "ON_ACTION_DONE",
            "when": {
              "expr": "true"
            },
            "oncePer": "turn",
            "priorityClass": "SHIELD",
            "ops": [
              {
                "op": "SHIELD",
                "target": "selfAndRandomAlly",
                "basis": "maxHp",
                "healCoeff": true,
                "ratio": 0.1,
                "turns": 3,
                "groupAttackOnce": true,
                "desc": "攻击为自己与随机友方套 10% 最大气血护盾；群攻只触发 1 次，生成时按拥有者治疗系数结算"
              }
            ]
          }
        ]
      },
      "signatureSkillId": "hero_panshi_01",
      "signatureMechanic": "攻击为自己与随机友方套 10% 最大气血护盾",
      "weakness": {
        "counteredByElement": "wood",
        "anomaly": "嘲讽/岩压",
        "desc": "土行受木行克制（木→土：克制 ×1.25、被克 ×0.8）；五行异常为嘲讽（敌方单体强制锁定 2 回合，防御可解嘲）与岩压（伤害 −15%，2 回合可刷新）。"
      },
      "statBias": {
        "text": "体↑耐↑",
        "primary": [
          "体",
          "耐"
        ],
        "recommendedAllocation": {
          "力": 10,
          "灵": 6,
          "体": 20,
          "敏": 4,
          "耐": 10
        }
      },
      "hooks": []
    }
  ],
  "daoyun": [
    {
      "id": "dy_01",
      "name": "归剑愈伤",
      "mainSect": "lingxiao",
      "subSect": "qingteng",
      "daoyunName": "归剑愈伤",
      "rewriteType": "剑意伤害转自身回复",
      "params": {
        "healPerJianyiStack": 0.05,
        "basis": "实际造成的伤害",
        "requireMark": "jianyi"
      },
      "nerf": {
        "rate": -0.15,
        "scope": "mainSectSignatureBase",
        "target": "主修招牌机制基础数值（倍率/层数/触发率）",
        "excludes": "副修改写的道韵效果本身、控制时长与状态类型",
        "stacking": "同源取最高不叠乘",
        "before": 0.05,
        "after": 0.0425,
        "beforeText": "剑意每层对该目标伤害 +5%",
        "afterText": "剑意每层对该目标伤害 +4.25%"
      },
      "desc": "副修青藤仙谷·道韵「归剑愈伤」：每次对有剑意的敌人造成伤害后，回复（剑意层数 ×5）% 实际造成的伤害。代价：主修招牌「剑意叠加」基础值 −15%（每层 5%→4.25%），不削本道韵效果，与其他同源削弱取最高不叠乘。",
      "hooks": [
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "HEAL",
              "target": "self",
              "basis": "actualDamageDealt",
              "perMark": {
                "markId": "jianyi",
                "rate": 0.05
              },
              "requireTargetMark": "jianyi",
              "desc": "对有剑意的敌人造成伤害后，回复剑意层数×5%实际造成的伤害"
            }
          ]
        }
      ]
    },
    {
      "id": "dy_02",
      "name": "剑映寒霜",
      "mainSect": "lingxiao",
      "subSect": "canglan",
      "daoyunName": "剑映寒霜",
      "rewriteType": "剑意偷速与冰封触发",
      "params": {
        "stealSpeedPerJianyiStack": 0.05,
        "freezeStackThreshold": 3,
        "freezeChance": 0.3,
        "clearJianyiOnFreeze": true
      },
      "nerf": {
        "rate": -0.15,
        "scope": "mainSectSignatureBase",
        "target": "主修招牌机制基础数值（倍率/层数/触发率）",
        "excludes": "副修改写的道韵效果本身、控制时长与状态类型",
        "stacking": "同源取最高不叠乘",
        "before": 0.05,
        "after": 0.0425,
        "beforeText": "剑意每层对该目标伤害 +5%",
        "afterText": "剑意每层对该目标伤害 +4.25%"
      },
      "desc": "副修沧澜水榭·道韵「剑映寒霜」：剑意每层额外偷取目标 5% 速度；三层及以上剑意攻击有 30% 概率直接触发冰封，触发后剑意清空。代价：主修招牌「剑意叠加」基础值 −15%（每层 5%→4.25%），不削本道韵效果、不改变冰封时长与状态类型，与其他同源削弱取最高不叠乘。",
      "hooks": [
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "speed",
              "mode": "stealFromTarget",
              "perMark": {
                "markId": "jianyi",
                "rate": 0.05
              },
              "desc": "剑意每层额外偷取目标 5% 速度"
            }
          ]
        },
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "freeze",
              "stacks": 1,
              "turns": 1,
              "chance": 0.3,
              "whenMarkAtLeast": {
                "markId": "jianyi",
                "stacks": 3
              },
              "desc": "三层及以上剑意攻击有 30% 概率直接触发冰封 1 回合"
            },
            {
              "op": "ADD_MARK",
              "markId": "jianyi",
              "action": "clear",
              "whenMarkAtLeast": {
                "markId": "jianyi",
                "stacks": 3
              },
              "desc": "触发冰封后剑意清空"
            }
          ]
        }
      ]
    },
    {
      "id": "dy_03",
      "name": "燃剑意",
      "mainSect": "lingxiao",
      "subSect": "chiyan",
      "daoyunName": "燃剑意",
      "rewriteType": "剑意暴击增益与引爆",
      "params": {
        "critRatePerJianyiStack": 0.04,
        "detonateStackThreshold": 3,
        "critDamageTakenBonus": 0.25,
        "retainJianyiStacks": 1
      },
      "nerf": {
        "rate": -0.15,
        "scope": "mainSectSignatureBase",
        "target": "主修招牌机制基础数值（倍率/层数/触发率）",
        "excludes": "副修改写的道韵效果本身、控制时长与状态类型",
        "stacking": "同源取最高不叠乘",
        "before": 0.05,
        "after": 0.0425,
        "beforeText": "剑意每层对该目标伤害 +5%",
        "afterText": "剑意每层对该目标伤害 +4.25%"
      },
      "desc": "副修赤焰炎宗·道韵「燃剑意」：每层剑意叠加对目标暴击率 4%；三层及以上剑意攻击会增加受到的暴击伤害 25%，引爆后剑意保留 1 层。代价：主修招牌「剑意叠加」基础值 −15%（每层 5%→4.25%），不削本道韵效果，与其他同源削弱取最高不叠乘。",
      "hooks": [
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "critRate",
              "mode": "addPerMark",
              "markId": "jianyi",
              "value": 0.04,
              "desc": "每层剑意叠加对目标暴击率 4%"
            }
          ]
        },
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "critDamageTaken",
              "mode": "add",
              "value": 0.25,
              "whenMarkAtLeast": {
                "markId": "jianyi",
                "stacks": 3
              },
              "desc": "三层及以上剑意攻击增加受到的暴击伤害 25%"
            },
            {
              "op": "ADD_MARK",
              "markId": "jianyi",
              "action": "set",
              "stacks": 1,
              "whenMarkAtLeast": {
                "markId": "jianyi",
                "stacks": 3
              },
              "desc": "引爆后剑意保留 1 层"
            }
          ]
        }
      ]
    },
    {
      "id": "dy_04",
      "name": "岩剑壁",
      "mainSect": "lingxiao",
      "subSect": "panshi",
      "daoyunName": "岩剑壁",
      "rewriteType": "剑意减伤与满层护盾",
      "params": {
        "damageReductionPerJianyiStack": 0.03,
        "fullStackThreshold": 5,
        "shieldAtkPhysRatio": 0.8
      },
      "nerf": {
        "rate": -0.15,
        "scope": "mainSectSignatureBase",
        "target": "主修招牌机制基础数值（倍率/层数/触发率）",
        "excludes": "副修改写的道韵效果本身、控制时长与状态类型",
        "stacking": "同源取最高不叠乘",
        "before": 0.05,
        "after": 0.0425,
        "beforeText": "剑意每层对该目标伤害 +5%",
        "afterText": "剑意每层对该目标伤害 +4.25%"
      },
      "desc": "副修磐石禅门·道韵「岩剑壁」：每叠加 1 层剑意，自身获得 3% 减伤；满剑意（5 层）时攻击获得一层护盾，值为自身物攻的 80%。代价：主修招牌「剑意叠加」基础值 −15%（每层 5%→4.25%），不削本道韵效果，与其他同源削弱取最高不叠乘。",
      "hooks": [
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "damageReduction",
              "mode": "addPerMark",
              "markId": "jianyi",
              "value": 0.03,
              "desc": "每叠加 1 层剑意，自身获得 3% 减伤"
            }
          ]
        },
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "SHIELD",
              "target": "self",
              "basis": "atkPhys",
              "ratio": 0.8,
              "whenMarkAtLeast": {
                "markId": "jianyi",
                "stacks": 5
              },
              "desc": "满剑意时攻击获得一层护盾，值为自身物攻的 80%"
            }
          ]
        }
      ]
    },
    {
      "id": "dy_05",
      "name": "毒透甲",
      "mainSect": "qingteng",
      "subSect": "lingxiao",
      "daoyunName": "毒透甲",
      "rewriteType": "藤毒减防与裂甲联动",
      "params": {
        "defenseDownPerVinePoisonStack": 0.05,
        "vinePoisonStackThreshold": 3,
        "armorBreakStacks": 2,
        "armorBreakTurns": 2
      },
      "nerf": {
        "rate": -0.15,
        "scope": "mainSectSignatureBase",
        "target": "主修招牌机制基础数值（倍率/层数/触发率）",
        "excludes": "副修改写的道韵效果本身、控制时长与状态类型",
        "stacking": "同源取最高不叠乘",
        "before": 0.15,
        "after": 0.1275,
        "beforeText": "攻击后回复已损失生命 15%",
        "afterText": "攻击后回复已损失生命 12.75%"
      },
      "desc": "副修凌霄剑宗·道韵「毒透甲」：藤毒每一层额外降低目标 5% 防御；藤毒叠满 3 层时，目标立即获得 2 层裂甲（每层 2 回合）。代价：主修招牌机制基础值 −15%（15%→12.75%），不削本道韵效果，与其他同源削弱取最高不叠乘。",
      "hooks": [
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "defense",
              "mode": "downPerStack",
              "statusId": "vinePoison",
              "value": 0.05,
              "desc": "藤毒每一层额外降低目标 5% 防御"
            }
          ]
        },
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "stacks('vinePoison') >= 3"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "armorBreak",
              "stacks": 2,
              "turns": 2,
              "desc": "藤毒叠满 3 层时目标立即获得 2 层裂甲（上限 3 层，每层 2 回合）"
            }
          ]
        }
      ]
    },
    {
      "id": "dy_06",
      "name": "寒毒缠",
      "mainSect": "qingteng",
      "subSect": "canglan",
      "daoyunName": "寒毒缠",
      "rewriteType": "藤毒减速与冰封冻结衰减",
      "params": {
        "speedDownPerVinePoisonStack": 0.03,
        "freezeFreezesVinePoisonDuration": true
      },
      "nerf": {
        "rate": -0.15,
        "scope": "mainSectSignatureBase",
        "target": "主修招牌机制基础数值（倍率/层数/触发率）",
        "excludes": "副修改写的道韵效果本身、控制时长与状态类型",
        "stacking": "同源取最高不叠乘",
        "before": 0.15,
        "after": 0.1275,
        "beforeText": "攻击后回复已损失生命 15%",
        "afterText": "攻击后回复已损失生命 12.75%"
      },
      "desc": "副修沧澜水榭·道韵「寒毒缠」：每层藤毒目标速度额外降低 3%；目标被冰封时，藤毒不会因回合结束而衰减，持续时间冻结。代价：主修招牌机制基础值 −15%（15%→12.75%），不削本道韵效果、不改变冰封时长与状态类型，与其他同源削弱取最高不叠乘。",
      "hooks": [
        {
          "hook": "BUILD_ACTION_QUEUE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "speed",
              "mode": "downPerStack",
              "statusId": "vinePoison",
              "value": 0.03,
              "desc": "每层藤毒目标速度额外降低 3%"
            }
          ]
        },
        {
          "hook": "ON_TURN_END",
          "when": {
            "expr": "has('freeze') >= 1 || stacks('vinePoison') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "SET_FLAG",
              "flag": "vinePoisonDurationFrozen",
              "value": 1,
              "whenStatus": "freeze",
              "desc": "目标被冰封时，藤毒持续时间冻结，不因回合结束而衰减"
            }
          ]
        }
      ]
    },
    {
      "id": "dy_07",
      "name": "焚毒种",
      "mainSect": "qingteng",
      "subSect": "chiyan",
      "daoyunName": "焚毒种",
      "rewriteType": "自动触发元素反应",
      "params": {
        "reactionId": "react_06",
        "reactionName": "燃毒爆发",
        "cooldown": 2,
        "autoTrigger": true,
        "priorityClass": "OTHER"
      },
      "nerf": {
        "rate": -0.15,
        "scope": "mainSectSignatureBase",
        "target": "主修招牌机制基础数值（倍率/层数/触发率）",
        "excludes": "副修改写的道韵效果本身、控制时长与状态类型",
        "stacking": "同源取最高不叠乘",
        "before": 0.15,
        "after": 0.1275,
        "beforeText": "攻击后回复已损失生命 15%",
        "afterText": "攻击后回复已损失生命 12.75%"
      },
      "desc": "副修赤焰炎宗·道韵「焚毒种」：目标同时有藤毒与灼烧时，自动触发「燃毒爆发」元素反应（无需额外操作）；冷却 2 回合（R10：专属冷却约束来源，与 4.5 每目标每回合最多 1 次反应并存）。代价：主修招牌机制基础值 −15%（15%→12.75%），不削本道韵效果，与其他同源削弱取最高不叠乘。",
      "hooks": [
        {
          "hook": "ON_ELEMENT_REACTION",
          "when": {
            "expr": "stacks('vinePoison') >= 2 && has('burn') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "EMIT_EVENT",
              "event": "REACTION",
              "reactionId": "react_06",
              "reactionName": "燃毒爆发",
              "autoTrigger": true,
              "cooldown": 2,
              "cooldownUnit": "round",
              "desc": "藤毒与灼烧同时存在时自动触发燃毒爆发，冷却 2 回合"
            }
          ]
        }
      ]
    },
    {
      "id": "dy_08",
      "name": "缠岩愈",
      "mainSect": "qingteng",
      "subSect": "panshi",
      "daoyunName": "缠岩愈",
      "rewriteType": "伤害转护盾与藤毒转治疗",
      "params": {
        "shieldEqualToDamage": true,
        "convertVinePoisonToHeal": true
      },
      "nerf": {
        "rate": -0.15,
        "scope": "mainSectSignatureBase",
        "target": "主修招牌机制基础数值（倍率/层数/触发率）",
        "excludes": "副修改写的道韵效果本身、控制时长与状态类型",
        "stacking": "同源取最高不叠乘",
        "before": 0.15,
        "after": 0.1275,
        "beforeText": "攻击后回复已损失生命 15%",
        "afterText": "攻击后回复已损失生命 12.75%"
      },
      "desc": "副修磐石禅门·道韵「缠岩愈」：对带藤毒的目标造成伤害时，自身获得等量护盾；治疗技能可将目标身上的藤毒转化为回春效果。代价：主修招牌机制基础值 −15%（15%→12.75%），不削本道韵效果，与其他同源削弱取最高不叠乘。",
      "hooks": [
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "stacks('vinePoison') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "SHIELD",
              "target": "self",
              "basis": "damageDealt",
              "ratio": 1,
              "desc": "对带藤毒的目标造成伤害时，自身获得等量护盾"
            }
          ]
        },
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "stacks('vinePoison') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "REMOVE_STATUS",
              "statusId": "vinePoison",
              "stacks": 1,
              "whenSkillType": "治疗",
              "desc": "治疗技能移除目标身上 1 层藤毒"
            },
            {
              "op": "HEAL",
              "target": "target",
              "basis": "convertedVinePoison",
              "desc": "将目标身上的藤毒转化为回春效果（原文未给具体转化系数）"
            }
          ]
        }
      ]
    },
    {
      "id": "dy_09",
      "name": "冰裂刃",
      "mainSect": "canglan",
      "subSect": "lingxiao",
      "daoyunName": "冰裂刃",
      "rewriteType": "冰封结束附裂甲与寒霜减防",
      "params": {
        "armorBreakStacks": 2,
        "armorBreakTurns": 2,
        "frostDefenseDownPerStack": null
      },
      "nerf": {
        "rate": -0.15,
        "scope": "mainSectSignatureBase",
        "target": "主修招牌机制基础数值（倍率/层数/触发率）",
        "excludes": "副修改写的道韵效果本身、控制时长与状态类型",
        "stacking": "同源取最高不叠乘",
        "before": 0.05,
        "after": 0.0425,
        "beforeText": "思潮侵蚀状态抵抗 −5%/层",
        "afterText": "思潮侵蚀状态抵抗 −4.25%/层"
      },
      "desc": "副修凌霄剑宗·道韵「冰裂刃」：冰封结束时，目标身上产生冰裂，附加 2 层裂甲；寒霜每层额外降低目标防御（原文未给具体减防数值，不臆造）。代价：主修招牌「思潮侵蚀」基础值 −15%（5%→4.25%/层），不削本道韵效果、不改变冰封时长与状态类型，与其他同源削弱取最高不叠乘。",
      "hooks": [
        {
          "hook": "ON_TURN_END",
          "when": {
            "expr": "has('freeze') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "armorBreak",
              "stacks": 2,
              "turns": 2,
              "onFreezeEnd": true,
              "desc": "冰封结束时目标产生冰裂，附加 2 层裂甲（每层 2 回合）"
            }
          ]
        },
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "stacks('frost') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "defense",
              "mode": "downPerStack",
              "statusId": "frost",
              "value": null,
              "desc": "寒霜每层额外降低目标防御；原文未给具体数值，不臆造"
            }
          ]
        }
      ]
    },
    {
      "id": "dy_10",
      "name": "冰髓毒",
      "mainSect": "canglan",
      "subSect": "qingteng",
      "daoyunName": "冰髓毒",
      "rewriteType": "冰霜状态藤毒持续与扩散",
      "params": {
        "spreadStacks": 1,
        "spreadTurns": 3,
        "spreadTarget": "周围敌方（按第8章相邻单位定义）"
      },
      "nerf": {
        "rate": -0.15,
        "scope": "mainSectSignatureBase",
        "target": "主修招牌机制基础数值（倍率/层数/触发率）",
        "excludes": "副修改写的道韵效果本身、控制时长与状态类型",
        "stacking": "同源取最高不叠乘",
        "before": 0.05,
        "after": 0.0425,
        "beforeText": "思潮侵蚀状态抵抗 −5%/层",
        "afterText": "思潮侵蚀状态抵抗 −4.25%/层"
      },
      "desc": "副修青藤仙谷·道韵「冰髓毒」：寒霜与冰封状态下，目标持续受到藤毒伤害；冰封打破时向周围扩散 1 层藤毒（周围按第 8 章相邻单位定义）。代价：主修招牌「思潮侵蚀」基础值 −15%（5%→4.25%/层），不削本道韵效果、不改变控制时长与状态类型，与其他同源削弱取最高不叠乘。",
      "hooks": [
        {
          "hook": "ON_TURN_END",
          "when": {
            "expr": "has('frost') >= 1 || has('freeze') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "vinePoison",
              "stacks": 1,
              "turns": 3,
              "desc": "寒霜与冰封状态下，目标持续受到藤毒伤害（藤毒每层每回合损失最大气血 8% 法术伤害）"
            }
          ]
        },
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "has('freeze') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "vinePoison",
              "stacks": 1,
              "turns": 3,
              "onFreezeBreak": true,
              "target": "周围敌方",
              "desc": "冰封打破时向周围扩散 1 层藤毒"
            }
          ]
        }
      ]
    },
    {
      "id": "dy_11",
      "name": "寒焰爆",
      "mainSect": "canglan",
      "subSect": "chiyan",
      "daoyunName": "寒焰爆",
      "rewriteType": "自动触发元素反应",
      "params": {
        "reactionId": "react_08",
        "reactionName": "蒸汽冲击",
        "cooldown": 3,
        "confusionTurns": 1,
        "autoTrigger": true
      },
      "nerf": {
        "rate": -0.15,
        "scope": "mainSectSignatureBase",
        "target": "主修招牌机制基础数值（倍率/层数/触发率）",
        "excludes": "副修改写的道韵效果本身、控制时长与状态类型",
        "stacking": "同源取最高不叠乘",
        "before": 0.05,
        "after": 0.0425,
        "beforeText": "思潮侵蚀状态抵抗 −5%/层",
        "afterText": "思潮侵蚀状态抵抗 −4.25%/层"
      },
      "desc": "副修赤焰炎宗·道韵「寒焰爆」：对灼烧目标施加寒霜时，直接触发「蒸汽冲击」（按 B.4 造成 20% 最大生命值真实伤害并附加混乱 1 回合）；冷却 3 回合（R10：专属冷却与 4.5 反应上限并存）。代价：主修招牌「思潮侵蚀」基础值 −15%（5%→4.25%/层），不削本道韵效果、不改变控制时长与状态类型，与其他同源削弱取最高不叠乘。",
      "hooks": [
        {
          "hook": "ON_ELEMENT_REACTION",
          "when": {
            "expr": "has('burn') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "EMIT_EVENT",
              "event": "REACTION",
              "reactionId": "react_08",
              "reactionName": "蒸汽冲击",
              "autoTrigger": true,
              "cooldown": 3,
              "cooldownUnit": "round",
              "desc": "对灼烧目标施加寒霜时自动触发蒸汽冲击，冷却 3 回合"
            },
            {
              "op": "ADD_STATUS",
              "statusId": "confusion",
              "stacks": 1,
              "turns": 1,
              "desc": "蒸汽冲击附加混乱 1 回合（系统代打随机己方单体普攻）"
            }
          ]
        }
      ]
    },
    {
      "id": "dy_12",
      "name": "冻岩甲",
      "mainSect": "canglan",
      "subSect": "panshi",
      "daoyunName": "冻岩甲",
      "rewriteType": "护盾寒霜反伤",
      "params": {
        "frostStacksToAttacker": 1
      },
      "nerf": {
        "rate": -0.15,
        "scope": "mainSectSignatureBase",
        "target": "主修招牌机制基础数值（倍率/层数/触发率）",
        "excludes": "副修改写的道韵效果本身、控制时长与状态类型",
        "stacking": "同源取最高不叠乘",
        "before": 0.05,
        "after": 0.0425,
        "beforeText": "思潮侵蚀状态抵抗 −5%/层",
        "afterText": "思潮侵蚀状态抵抗 −4.25%/层"
      },
      "desc": "副修磐石禅门·道韵「冻岩甲」：自身获得护盾时，护盾附带寒霜反伤；攻击者命中护盾后获得 1 层寒霜（反噬深度 ≤2，仅五行异常可连锁，R4 结算顺序：附着→反应→冰封转化→二次反噬）。代价：主修招牌「思潮侵蚀」基础值 −15%（5%→4.25%/层），不削本道韵效果，与其他同源削弱取最高不叠乘。",
      "hooks": [
        {
          "hook": "APPLY_SHIELD",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "SET_FLAG",
              "flag": "shieldFrostReflect",
              "value": 1,
              "desc": "护盾附带寒霜反伤"
            }
          ]
        },
        {
          "hook": "ON_REFLECT",
          "when": {
            "expr": "has('shield') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "frost",
              "stacks": 1,
              "target": "attacker",
              "maxDepth": 2,
              "desc": "攻击者命中护盾后获得 1 层寒霜（反噬链深度 ≤2，仅五行异常可连锁）"
            }
          ]
        }
      ]
    },
    {
      "id": "dy_13",
      "name": "熔甲火",
      "mainSect": "chiyan",
      "subSect": "lingxiao",
      "daoyunName": "熔甲火",
      "rewriteType": "灼烧减防与暴击破盾",
      "params": {
        "defenseDownPerBurnStack": null,
        "critBreakShieldStacks": 1,
        "critBreakShieldChance": null
      },
      "nerf": {
        "rate": -0.15,
        "scope": "mainSectSignatureBase",
        "target": "主修招牌机制基础数值（倍率/层数/触发率）",
        "excludes": "副修改写的道韵效果本身、控制时长与状态类型",
        "stacking": "同源取最高不叠乘",
        "before": null,
        "after": null,
        "beforeText": "连续攻击技能叠加暴击率（3.3 原文未给具体叠值）",
        "afterText": "上述主修招牌基础值 ×0.85（同源取最高不叠乘）"
      },
      "desc": "副修凌霄剑宗·道韵「熔甲火」：灼烧每层额外降低目标防御（原文未给具体减防数值）；暴击时有概率直接击碎目标 1 层护盾（原文未给具体概率，均不臆造）。代价：主修招牌「连续攻击叠加暴击率」基础值 −15%，同源取最高不叠乘，不削本道韵效果。",
      "hooks": [
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "has('burn') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "defense",
              "mode": "downPerStack",
              "statusId": "burn",
              "value": null,
              "desc": "灼烧每层额外降低目标防御；原文未给具体数值，不臆造"
            }
          ]
        },
        {
          "hook": "APPLY_SHIELD",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "BREAK_SHIELD",
              "stacks": 1,
              "whenCrit": true,
              "chance": null,
              "desc": "暴击时有概率直接击碎目标 1 层护盾；原文未给具体概率，不臆造"
            }
          ]
        }
      ]
    },
    {
      "id": "dy_14",
      "name": "火引毒",
      "mainSect": "chiyan",
      "subSect": "qingteng",
      "daoyunName": "火引毒",
      "rewriteType": "灼烧转藤毒与藤毒增伤",
      "params": {
        "burnToVinePoisonChance": 0.3,
        "vinePoisonStacks": 1,
        "vinePoisonTurns": 3,
        "burnDamageScaleByVinePoisonStacks": true
      },
      "nerf": {
        "rate": -0.15,
        "scope": "mainSectSignatureBase",
        "target": "主修招牌机制基础数值（倍率/层数/触发率）",
        "excludes": "副修改写的道韵效果本身、控制时长与状态类型",
        "stacking": "同源取最高不叠乘",
        "before": null,
        "after": null,
        "beforeText": "连续攻击技能叠加暴击率（3.3 原文未给具体叠值）",
        "afterText": "上述主修招牌基础值 ×0.85（同源取最高不叠乘）"
      },
      "desc": "副修青藤仙谷·道韵「火引毒」：灼烧有 30% 概率转化为藤毒（1 层、每层独立 3 回合）；目标藤毒层数越高，灼烧伤害越高（原文未给具体系数，不臆造）。代价：主修招牌「连续攻击叠加暴击率」基础值 −15%，同源取最高不叠乘，不削本道韵效果。",
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "has('burn') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "REMOVE_STATUS",
              "statusId": "burn",
              "chance": 0.3,
              "desc": "灼烧有 30% 概率被转化移除"
            },
            {
              "op": "ADD_STATUS",
              "statusId": "vinePoison",
              "stacks": 1,
              "turns": 3,
              "chance": 0.3,
              "desc": "转化为 1 层藤毒（上限 3 层，每层独立 3 回合）"
            }
          ]
        },
        {
          "hook": "ON_TURN_END",
          "when": {
            "expr": "has('burn') >= 1 && stacks('vinePoison') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "burnDotDamage",
              "mode": "increaseByStatusStacks",
              "statusId": "vinePoison",
              "value": null,
              "desc": "目标藤毒层数越高，灼烧伤害越高；原文未给具体系数，不臆造"
            }
          ]
        }
      ]
    },
    {
      "id": "dy_15",
      "name": "蒸焰雾",
      "mainSect": "chiyan",
      "subSect": "canglan",
      "daoyunName": "蒸焰雾",
      "rewriteType": "寒霜目标灼烧增伤与回蓝",
      "params": {
        "burnDamageBonusVsFrost": 0.5,
        "reactionId": "react_08",
        "reactionName": "蒸汽冲击",
        "mpGain": 20
      },
      "nerf": {
        "rate": -0.15,
        "scope": "mainSectSignatureBase",
        "target": "主修招牌机制基础数值（倍率/层数/触发率）",
        "excludes": "副修改写的道韵效果本身、控制时长与状态类型",
        "stacking": "同源取最高不叠乘",
        "before": null,
        "after": null,
        "beforeText": "连续攻击技能叠加暴击率（3.3 原文未给具体叠值）",
        "afterText": "上述主修招牌基础值 ×0.85（同源取最高不叠乘）"
      },
      "desc": "副修沧澜水榭·道韵「蒸焰雾」：攻击寒霜目标时，灼烧伤害提升 50%；蒸汽冲击触发后，自身回复 20 点 MP。代价：主修招牌「连续攻击叠加暴击率」基础值 −15%，同源取最高不叠乘，不削本道韵效果。",
      "hooks": [
        {
          "hook": "ON_TURN_END",
          "when": {
            "expr": "stacks('frost') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "burnDotDamage",
              "mode": "add",
              "value": 0.5,
              "desc": "攻击寒霜目标时灼烧伤害提升 50%"
            }
          ]
        },
        {
          "hook": "ON_ELEMENT_REACTION",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "GAIN_MP",
              "amount": 20,
              "whenReaction": "蒸汽冲击",
              "desc": "蒸汽冲击触发后自身回复 20 点 MP"
            }
          ]
        }
      ]
    },
    {
      "id": "dy_16",
      "name": "熔岩盾",
      "mainSect": "chiyan",
      "subSect": "panshi",
      "daoyunName": "熔岩盾",
      "rewriteType": "受击与破盾灼烧迸发",
      "params": {
        "burnStacks": 1,
        "burnTurns": 3,
        "onHitChance": null,
        "splashTarget": "周围敌方"
      },
      "nerf": {
        "rate": -0.15,
        "scope": "mainSectSignatureBase",
        "target": "主修招牌机制基础数值（倍率/层数/触发率）",
        "excludes": "副修改写的道韵效果本身、控制时长与状态类型",
        "stacking": "同源取最高不叠乘",
        "before": null,
        "after": null,
        "beforeText": "连续攻击技能叠加暴击率（3.3 原文未给具体叠值）",
        "afterText": "上述主修招牌基础值 ×0.85（同源取最高不叠乘）"
      },
      "desc": "副修磐石禅门·道韵「熔岩盾」：自身受到攻击时，有概率对攻击者附加灼烧（原文未给具体概率，不臆造）；护盾被打破时迸发熔岩，对周围敌方造成灼烧（3 回合可刷新）。代价：主修招牌「连续攻击叠加暴击率」基础值 −15%，同源取最高不叠乘，不削本道韵效果。",
      "hooks": [
        {
          "hook": "ON_REFLECT",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "burn",
              "stacks": 1,
              "turns": 3,
              "target": "attacker",
              "chance": null,
              "desc": "自身受到攻击时有概率对攻击者附加灼烧（3 回合可刷新）；原文未给具体概率，不臆造"
            }
          ]
        },
        {
          "hook": "APPLY_SHIELD",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "burn",
              "stacks": 1,
              "turns": 3,
              "target": "周围敌方",
              "onShieldBreak": true,
              "desc": "护盾被打破时迸发熔岩，对周围敌方造成灼烧"
            }
          ]
        }
      ]
    },
    {
      "id": "dy_17",
      "name": "金刚剑",
      "mainSect": "panshi",
      "subSect": "lingxiao",
      "daoyunName": "金刚剑",
      "rewriteType": "嘲讽受击叠剑意与终结斩击",
      "params": {
        "jianyiStacksPerHit": 1,
        "maxJianyiStacks": 5,
        "slashOnTauntEnd": true,
        "slashMultiplier": null
      },
      "nerf": {
        "rate": -0.15,
        "scope": "mainSectSignatureBase",
        "target": "主修招牌机制基础数值（倍率/层数/触发率）",
        "excludes": "副修改写的道韵效果本身、控制时长与状态类型",
        "stacking": "同源取最高不叠乘",
        "before": 0.1,
        "after": 0.085,
        "beforeText": "攻击为自己与随机友方套 10% 最大气血护盾",
        "afterText": "攻击为自己与随机友方套 8.5% 最大气血护盾"
      },
      "desc": "副修凌霄剑宗·道韵「金刚剑」：嘲讽期间，自身每次受击叠加 1 层剑意；嘲讽结束时，对所有攻击者造成一次剑意斩击（原文未给斩击倍率，不臆造）。代价：主修招牌护盾基础值 −15%（10%→8.5%），不削本道韵效果、不改变嘲讽时长与状态类型，与其他同源削弱取最高不叠乘。",
      "hooks": [
        {
          "hook": "ON_REFLECT",
          "when": {
            "expr": "has('taunt') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_MARK",
              "markId": "jianyi",
              "stacks": 1,
              "maxStacks": 5,
              "target": "self",
              "desc": "嘲讽期间自身每次受击叠加 1 层剑意（上限 5 层）"
            }
          ]
        },
        {
          "hook": "ON_TURN_END",
          "when": {
            "expr": "has('taunt') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "DAMAGE",
              "target": "allAttackers",
              "basis": "jianyi",
              "multiplier": null,
              "onTauntEnd": true,
              "desc": "嘲讽结束时对所有攻击者造成一次剑意斩击（按剑意层数结算，原文未给倍率）"
            }
          ]
        }
      ]
    },
    {
      "id": "dy_18",
      "name": "岩生藤",
      "mainSect": "panshi",
      "subSect": "qingteng",
      "daoyunName": "岩生藤",
      "rewriteType": "嘲讽附毒与治疗系数护盾",
      "params": {
        "vinePoisonStacksPerAttackerPerTurn": 1,
        "vinePoisonTurns": 3,
        "shieldHealCoeff": true
      },
      "nerf": {
        "rate": -0.15,
        "scope": "mainSectSignatureBase",
        "target": "主修招牌机制基础数值（倍率/层数/触发率）",
        "excludes": "副修改写的道韵效果本身、控制时长与状态类型",
        "stacking": "同源取最高不叠乘",
        "before": 0.1,
        "after": 0.085,
        "beforeText": "攻击为自己与随机友方套 10% 最大气血护盾",
        "afterText": "攻击为自己与随机友方套 8.5% 最大气血护盾"
      },
      "desc": "副修青藤仙谷·道韵「岩生藤」：嘲讽期间，攻击者每回合获得 1 层藤毒（每层独立 3 回合）；护盾值在生成时按拥有者的治疗系数结算（4.4 唯一口径）。代价：主修招牌护盾基础值 −15%（10%→8.5%），不削本道韵效果、不改变嘲讽时长与状态类型，与其他同源削弱取最高不叠乘。",
      "hooks": [
        {
          "hook": "ON_TURN_END",
          "when": {
            "expr": "has('taunt') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "vinePoison",
              "stacks": 1,
              "turns": 3,
              "target": "attackers",
              "desc": "嘲讽期间攻击者每回合获得 1 层藤毒"
            }
          ]
        },
        {
          "hook": "APPLY_SHIELD",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "SHIELD",
              "target": "self",
              "healCoeff": true,
              "desc": "护盾值在生成时按拥有者的治疗系数结算"
            }
          ]
        }
      ]
    },
    {
      "id": "dy_19",
      "name": "寒岩体",
      "mainSect": "panshi",
      "subSect": "canglan",
      "daoyunName": "寒岩体",
      "rewriteType": "嘲讽附寒霜与破盾冰封判定",
      "params": {
        "frostStacksPerAttack": 1,
        "freezeJudgementOnShieldBreak": 1,
        "freezeTurns": 1,
        "freezeChance": null
      },
      "nerf": {
        "rate": -0.15,
        "scope": "mainSectSignatureBase",
        "target": "主修招牌机制基础数值（倍率/层数/触发率）",
        "excludes": "副修改写的道韵效果本身、控制时长与状态类型",
        "stacking": "同源取最高不叠乘",
        "before": 0.1,
        "after": 0.085,
        "beforeText": "攻击为自己与随机友方套 10% 最大气血护盾",
        "afterText": "攻击为自己与随机友方套 8.5% 最大气血护盾"
      },
      "desc": "副修沧澜水榭·道韵「寒岩体」：嘲讽期间，攻击者每次攻击获得 1 层寒霜；护盾被打破时对周围造成 1 次冰封判定（1 回合，原文未给判定概率与是否固定成功，不臆造）。代价：主修招牌护盾基础值 −15%（10%→8.5%），不削本道韵效果、不改变冰封时长与状态类型，与其他同源削弱取最高不叠乘。",
      "hooks": [
        {
          "hook": "ON_REFLECT",
          "when": {
            "expr": "has('taunt') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "frost",
              "stacks": 1,
              "target": "attacker",
              "desc": "嘲讽期间攻击者每次攻击获得 1 层寒霜（上限 3 层）"
            }
          ]
        },
        {
          "hook": "APPLY_SHIELD",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "freeze",
              "stacks": 1,
              "turns": 1,
              "target": "周围敌方",
              "chance": null,
              "onShieldBreak": true,
              "desc": "护盾被打破时对周围造成 1 次冰封判定（1 回合）"
            }
          ]
        }
      ]
    },
    {
      "id": "dy_20",
      "name": "灼岩甲",
      "mainSect": "panshi",
      "subSect": "chiyan",
      "daoyunName": "灼岩甲",
      "rewriteType": "嘲讽反弹灼烧与破盾范围爆发",
      "params": {
        "burnTurns": 3,
        "splashRangeByShieldAbsorb": true
      },
      "nerf": {
        "rate": -0.15,
        "scope": "mainSectSignatureBase",
        "target": "主修招牌机制基础数值（倍率/层数/触发率）",
        "excludes": "副修改写的道韵效果本身、控制时长与状态类型",
        "stacking": "同源取最高不叠乘",
        "before": 0.1,
        "after": 0.085,
        "beforeText": "攻击为自己与随机友方套 10% 最大气血护盾",
        "afterText": "攻击为自己与随机友方套 8.5% 最大气血护盾"
      },
      "desc": "副修赤焰炎宗·道韵「灼岩甲」：嘲讽期间，自身受击时反弹灼烧；护盾吸收伤害量越高，破裂时爆发的灼烧范围越大（3 回合可刷新）。代价：主修招牌护盾基础值 −15%（10%→8.5%），不削本道韵效果、不改变嘲讽时长与状态类型，与其他同源削弱取最高不叠乘。",
      "hooks": [
        {
          "hook": "ON_REFLECT",
          "when": {
            "expr": "has('taunt') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "burn",
              "stacks": 1,
              "turns": 3,
              "target": "attacker",
              "isReflect": true,
              "desc": "嘲讽期间自身受击时反弹灼烧（反噬深度 ≤2，仅五行异常可连锁）"
            }
          ]
        },
        {
          "hook": "APPLY_SHIELD",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "burn",
              "stacks": 1,
              "turns": 3,
              "target": "周围敌方",
              "onShieldBreak": true,
              "rangeScale": "shieldAbsorbed",
              "desc": "护盾吸收伤害量越高，破裂时爆发的灼烧范围越大"
            }
          ]
        }
      ]
    }
  ],
  "hero-skills": [
    {
      "id": "hero_common_01",
      "name": "调息",
      "side": "hero",
      "sectId": "common",
      "sectOrElement": "common",
      "element": "none",
      "type": "辅助",
      "target": "自身",
      "cost": 0,
      "costType": "mp",
      "hit": 1,
      "multiplier": 0,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [
        {
          "statusId": "guard",
          "name": "守势",
          "stacks": 1,
          "turns": 2,
          "value": 0.25,
          "desc": "守势 25%（2 回合），占唯一守势槽，与其他来源取最高不叠乘"
        }
      ],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "辅助·自身，0 MP，无直伤：自身获得守势 25%（2 回合），并立即回复 15 MP；守势占唯一槽，与其他来源取最高不叠乘（R11）。",
      "effectText": "获得守势 25%（2 回合，唯一槽取最高不叠乘），立即回复 15 MP。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "SET_GUARD",
              "value": 0.25,
              "turns": 2,
              "guardSlot": "maxNotStacked",
              "desc": "自身获得守势 25%（2 回合），占唯一守势槽取最高不叠乘"
            }
          ]
        },
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "GAIN_MP",
              "amount": 15,
              "desc": "立即回复 15 MP"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_lingxiao_01",
      "name": "裂空斩",
      "side": "hero",
      "sectId": "lingxiao",
      "sectOrElement": "lingxiao",
      "element": "metal",
      "type": "单体",
      "target": "敌单",
      "cost": 15,
      "costType": "mp",
      "hit": 1,
      "multiplier": 1.6,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [
        {
          "statusId": "armorBreak",
          "name": "裂甲",
          "stacks": 1,
          "turns": 2,
          "maxStacks": 3,
          "desc": "裂甲 +1 层：每层双防 −10%，上限 3 层，每层 2 回合"
        }
      ],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "单体·敌单，15 MP，160% 物攻：单体伤害；为该目标叠 1 层剑意（每层对该目标伤害 +5%，上限 5 层，切目标清零）；附着裂甲 +1 层（每层双防 −10%，上限 3 层，每层 2 回合）。",
      "effectText": "造成 160% 物攻伤害，目标叠 1 层剑意并附加 1 层裂甲（每层双防 −10%，上限 3 层、每层 2 回合）。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_MARK",
              "markId": "jianyi",
              "stacks": 1,
              "maxStacks": 5,
              "target": "target",
              "desc": "为该目标叠 1 层剑意（上限 5 层，切目标清零）"
            },
            {
              "op": "ADD_STATUS",
              "statusId": "armorBreak",
              "stacks": 1,
              "turns": 2,
              "maxStacks": 3,
              "chance": 1,
              "desc": "裂甲 +1 层（每层双防 −10%，上限 3 层，每层 2 回合）"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_lingxiao_02",
      "name": "剑芒",
      "side": "hero",
      "sectId": "lingxiao",
      "sectOrElement": "lingxiao",
      "element": "metal",
      "type": "单体",
      "target": "敌单",
      "cost": 15,
      "costType": "mp",
      "hit": 1,
      "multiplier": 1.6,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "单体·敌单，15 MP，160% 物攻；目标有裂甲时 +10% 伤害：单体伤害；为目标叠 1 层剑意（上限 5 层，切目标清零）。",
      "effectText": "造成 160% 物攻伤害；目标有裂甲时伤害 +10%，并为其叠 1 层剑意。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "stacks('armorBreak') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "damageBonus",
              "mode": "add",
              "value": 0.1,
              "desc": "目标有裂甲时 +10% 伤害"
            }
          ]
        },
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_MARK",
              "markId": "jianyi",
              "stacks": 1,
              "maxStacks": 5,
              "target": "target",
              "desc": "为目标叠 1 层剑意（上限 5 层）"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_lingxiao_03",
      "name": "万剑归宗",
      "side": "hero",
      "sectId": "lingxiao",
      "sectOrElement": "lingxiao",
      "element": "metal",
      "type": "群攻",
      "target": "敌全体",
      "cost": 35,
      "costType": "mp",
      "hit": 1,
      "multiplier": 0.9,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [
        {
          "statusId": "armorBreak",
          "name": "裂甲",
          "stacks": 1,
          "turns": 2,
          "maxStacks": 3,
          "target": "主目标",
          "desc": "主目标裂甲 +1 层（上限 3，每层 2 回合）"
        }
      ],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "群攻·敌全体，35 MP，90% 物攻；按每目标剑意层数每层 +5%：全体伤害；命中目标各叠 1 层剑意；主目标裂甲 +1 层（上限 3，每层 2 回合）。",
      "effectText": "对敌全体造成 90% 物攻伤害，每目标每层剑意额外 +5%；各目标叠 1 层剑意，主目标附加 1 层裂甲。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "damageBonus",
              "mode": "addPerMark",
              "markId": "jianyi",
              "value": 0.05,
              "maxStacks": 5,
              "perTarget": true,
              "desc": "按每目标剑意层数每层 +5% 伤害"
            }
          ]
        },
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_MARK",
              "markId": "jianyi",
              "stacks": 1,
              "maxStacks": 5,
              "target": "allEnemies",
              "desc": "命中目标各叠 1 层剑意"
            },
            {
              "op": "ADD_STATUS",
              "statusId": "armorBreak",
              "stacks": 1,
              "turns": 2,
              "maxStacks": 3,
              "target": "mainTarget",
              "desc": "主目标裂甲 +1 层（上限 3，每层 2 回合）"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_lingxiao_04",
      "name": "破甲剑意",
      "side": "hero",
      "sectId": "lingxiao",
      "sectOrElement": "lingxiao",
      "element": "metal",
      "type": "辅助",
      "target": "敌单",
      "cost": 20,
      "costType": "mp",
      "hit": 1,
      "multiplier": 0,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [
        {
          "statusId": "armorBreak",
          "name": "裂甲",
          "stacks": 2,
          "turns": 2,
          "maxStacks": 3,
          "desc": "裂甲 +2 层（每层双防 −10%，上限 3 层，每层 2 回合）"
        },
        {
          "statusId": "defDown",
          "name": "减防",
          "stacks": 1,
          "turns": 3,
          "desc": "减防：双防 −20%，3 回合；与裂甲独立并存、各自生效"
        }
      ],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "辅助·敌单，20 MP，无直伤：破防辅助，目标双防额外降低，与裂甲独立并存、各自生效；附着裂甲 +2 层（每层双防 −10%，上限 3 层，每层 2 回合）+ 减防（双防 −20%，3 回合）。",
      "effectText": "无直伤；目标获得 2 层裂甲与减防（双防 −20%，3 回合），两项独立并存各自生效。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "armorBreak",
              "stacks": 2,
              "turns": 2,
              "maxStacks": 3,
              "chance": 1,
              "desc": "裂甲 +2 层（每层双防 −10%，上限 3 层，每层 2 回合）"
            },
            {
              "op": "ADD_STATUS",
              "statusId": "defDown",
              "stacks": 1,
              "turns": 3,
              "chance": 1,
              "desc": "减防：双防 −20%，3 回合，与裂甲独立并存、各自生效"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_lingxiao_05",
      "name": "★凌霄剑阵",
      "side": "hero",
      "sectId": "lingxiao",
      "sectOrElement": "lingxiao",
      "element": "metal",
      "type": "大招",
      "target": "敌全体",
      "cost": 100,
      "costType": "rp",
      "hit": 1,
      "multiplier": 1.4,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [
        {
          "statusId": "armorBreak",
          "name": "裂甲",
          "stacks": 1,
          "turns": 2,
          "maxStacks": 3,
          "target": "敌全体",
          "desc": "全体裂甲 +1 层（上限 3，每层 2 回合）"
        }
      ],
      "perBattleLimit": null,
      "cooldown": 0,
      "ultimateOverflow": {
        "ultCost": 100,
        "carryOverflow": true,
        "per20RpBonus": 0.05,
        "hold200PerRoundBonus": 0.05,
        "maxBonus": 0.3,
        "resetOverflowHoldRounds": true,
        "desc": "满 100 RP 释放，消耗固定 100 RP、溢出 RP 结转不清零；溢出 100–200 每 20 RP +5% 伤害/效果，满 200 后每保留 1 回合再 +5%，合计上限 +30%；释放后蓄势回合数清零（R7：指 RP 溢出满 200 后的保留回合计数，与灵宠蓄势层无关）"
      },
      "desc": "★大招·敌全体，100 RP，140% 物攻；按每目标剑意每层 +5%；溢出加成见 4.6：全体伤害，释放后按 4.6 结转溢出 RP 并重置蓄势回合数；全体裂甲 +1 层（上限 3，每层 2 回合）。",
      "effectText": "消耗 100 RP（溢出结转，每 20 RP +5% 伤害，上限 +30%），对敌全体造成 140% 物攻伤害并按每目标每层剑意 +5%；全体附加 1 层裂甲。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "damageBonus",
              "mode": "addPerMark",
              "markId": "jianyi",
              "value": 0.05,
              "maxStacks": 5,
              "perTarget": true,
              "desc": "按每目标剑意每层 +5%"
            }
          ]
        },
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "armorBreak",
              "stacks": 1,
              "turns": 2,
              "maxStacks": 3,
              "target": "allEnemies",
              "desc": "全体裂甲 +1 层（上限 3，每层 2 回合）"
            }
          ]
        },
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "GAIN_RP",
              "mode": "carryOverflow",
              "cost": 100,
              "per20RpBonus": 0.05,
              "hold200PerRoundBonus": 0.05,
              "maxBonus": 0.3,
              "desc": "消耗固定 100 RP，溢出 RP 结转不清零；溢出每 20 RP +5%，满 200 每保留 1 回合再 +5%，上限 +30%"
            },
            {
              "op": "SET_FLAG",
              "flag": "ultOverflowHoldRounds",
              "value": 0,
              "desc": "释放后重置蓄势回合数（RP 溢出满 200 后的保留回合计数清零，R7）"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_lingxiao_06",
      "name": "剑心通明",
      "side": "hero",
      "sectId": "lingxiao",
      "sectOrElement": "lingxiao",
      "element": "metal",
      "type": "辅助",
      "target": "自身",
      "cost": 20,
      "costType": "mp",
      "hit": 1,
      "multiplier": 0,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "辅助·自身，20 MP，攻击提升 +20%（3 回合）：作用于 calcDamage 攻击提升项；期间每次攻击对目标叠 1 层剑意（上限 5 层，切目标清零）。",
      "effectText": "自身攻击提升 +20%（3 回合），期间每次攻击为目标叠 1 层剑意（上限 5 层）。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "atkBonus",
              "mode": "add",
              "value": 0.2,
              "turns": 3,
              "target": "self",
              "desc": "攻击提升 +20%（3 回合），作用于 calcDamage 攻击提升项"
            }
          ]
        },
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_MARK",
              "markId": "jianyi",
              "stacks": 1,
              "maxStacks": 5,
              "target": "target",
              "duringBuff": "atkBonus",
              "desc": "剑心通明期间每次攻击对目标叠 1 层剑意（上限 5 层）"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_qingteng_01",
      "name": "藤鞭",
      "side": "hero",
      "sectId": "qingteng",
      "sectOrElement": "qingteng",
      "element": "wood",
      "type": "单体",
      "target": "敌单",
      "cost": 15,
      "costType": "mp",
      "hit": 1,
      "multiplier": 1.5,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [
        {
          "statusId": "vinePoison",
          "name": "藤毒",
          "stacks": 1,
          "turns": 3,
          "maxStacks": 3,
          "desc": "藤毒 +1 层：每层每回合损失最大气血 8%（受法防影响），上限 3 层，每层独立 3 回合"
        }
      ],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "单体·敌单，15 MP，150% 法攻：单体伤害；触发门派被动（为己方气血 >0 且百分比最低者回复其已损失生命 15%，群攻只触发 1 次、不扶起倒地）；附着藤毒 +1 层（每层每回合损失最大气血 8%，上限 3 层，每层独立 3 回合）。",
      "effectText": "造成 150% 法攻伤害，附加 1 层藤毒，并触发青藤门派被动回复最低血量友方已损失生命 15%。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "vinePoison",
              "stacks": 1,
              "turns": 3,
              "maxStacks": 3,
              "chance": 1,
              "desc": "藤毒 +1 层（每层每回合损失最大气血 8% 法术伤害，上限 3 层，每层独立 3 回合）"
            }
          ]
        },
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "SET_FLAG",
              "flag": "triggerSectPassive",
              "value": 1,
              "desc": "触发青藤仙谷门派被动（见 sects.json qingteng.passive.hooks）"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_qingteng_02",
      "name": "回春术",
      "side": "hero",
      "sectId": "qingteng",
      "sectOrElement": "qingteng",
      "element": "wood",
      "type": "治疗",
      "target": "友单",
      "cost": 20,
      "costType": "mp",
      "hit": 1,
      "multiplier": 1.8,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "治疗·友单，20 MP，法攻 ×180% ×治疗系数：回复气血 >0 友方；不扶起倒地（复苏另计，复苏固定 50% 不受治疗系数影响）。",
      "effectText": "回复友方单体 法攻×180%×治疗系数 气血；仅作用于气血 >0 单位，不扶起倒地。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "HEAL",
              "target": "allySingle",
              "basis": "atkMag",
              "multiplier": 1.8,
              "healCoeff": true,
              "noRevive": true,
              "desc": "回复法攻×180%×治疗系数；不扶起倒地"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_qingteng_03",
      "name": "藤毒",
      "side": "hero",
      "sectId": "qingteng",
      "sectOrElement": "qingteng",
      "element": "wood",
      "type": "单体",
      "target": "敌单",
      "cost": 15,
      "costType": "mp",
      "hit": 1,
      "multiplier": 0.8,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [
        {
          "statusId": "vinePoison",
          "name": "藤毒",
          "stacks": 2,
          "turns": 3,
          "maxStacks": 3,
          "desc": "藤毒 +2 层（上限 3，每层独立 3 回合）"
        }
      ],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "单体·敌单，15 MP，80% 法攻：低倍率单体伤害，触发门派被动；以叠毒为核心收益；附着藤毒 +2 层（上限 3，每层独立 3 回合）。",
      "effectText": "造成 80% 法攻伤害，附加 2 层藤毒，并触发青藤门派被动。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "vinePoison",
              "stacks": 2,
              "turns": 3,
              "maxStacks": 3,
              "chance": 1,
              "desc": "藤毒 +2 层（上限 3，每层独立 3 回合）"
            }
          ]
        },
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "SET_FLAG",
              "flag": "triggerSectPassive",
              "value": 1,
              "desc": "触发青藤仙谷门派被动"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_qingteng_04",
      "name": "春风化雨",
      "side": "hero",
      "sectId": "qingteng",
      "sectOrElement": "qingteng",
      "element": "wood",
      "type": "群攻",
      "target": "敌全体",
      "cost": 35,
      "costType": "mp",
      "hit": 1,
      "multiplier": 0.9,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [
        {
          "statusId": "vinePoison",
          "name": "藤毒",
          "stacks": 1,
          "turns": 3,
          "maxStacks": 3,
          "target": "敌全体",
          "desc": "全体藤毒 +1 层；已有藤毒者 50% 概率再叠 1 层（上限 3）"
        }
      ],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "群攻·敌全体，35 MP，全体 90% 法攻：全体伤害；门派被动按群攻只触发 1 次；全体藤毒 +1 层；已有藤毒者 50% 概率再叠 1 层（上限 3，每层独立 3 回合）。",
      "effectText": "对敌全体造成 90% 法攻伤害并附加 1 层藤毒；已有藤毒者 50% 概率再叠 1 层（上限 3 层），门派被动仅触发 1 次。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "vinePoison",
              "stacks": 1,
              "turns": 3,
              "maxStacks": 3,
              "target": "allEnemies",
              "chance": 1,
              "desc": "全体藤毒 +1 层（每层独立 3 回合，上限 3 层）"
            },
            {
              "op": "ADD_STATUS",
              "statusId": "vinePoison",
              "stacks": 1,
              "turns": 3,
              "maxStacks": 3,
              "target": "allEnemies",
              "chance": 0.5,
              "whenHasStatus": "vinePoison",
              "desc": "已有藤毒者 50% 概率再叠 1 层（上限 3）"
            }
          ]
        },
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "SET_FLAG",
              "flag": "triggerSectPassive",
              "value": 1,
              "groupAttackOnce": true,
              "desc": "触发青藤仙谷门派被动，群攻只触发 1 次"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_qingteng_05",
      "name": "★万木复苏",
      "side": "hero",
      "sectId": "qingteng",
      "sectOrElement": "qingteng",
      "element": "wood",
      "type": "大招",
      "target": "友全体",
      "cost": 100,
      "costType": "rp",
      "hit": 1,
      "multiplier": 1.4,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [],
      "perBattleLimit": null,
      "cooldown": 0,
      "ultimateOverflow": {
        "ultCost": 100,
        "carryOverflow": true,
        "per20RpBonus": 0.05,
        "hold200PerRoundBonus": 0.05,
        "maxBonus": 0.3,
        "resetOverflowHoldRounds": true,
        "desc": "满 100 RP 释放，消耗固定 100 RP、溢出 RP 结转不清零；溢出 100–200 每 20 RP +5% 伤害/效果，满 200 后每保留 1 回合再 +5%，合计上限 +30%；释放后蓄势回合数清零（R7）"
      },
      "desc": "★大招·友全体，100 RP，法攻 ×140% ×治疗系数；溢出加成见 4.6：全体友方回复；气血百分比最低者额外回复其最大气血 10%；不扶起倒地（复苏按 4.7 另计，复苏固定 50% 不受治疗系数影响）。",
      "effectText": "消耗 100 RP（溢出结转，每 20 RP +5% 效果，上限 +30%），全体友方回复法攻×140%×治疗系数，气血百分比最低者额外回复最大气血 10%；不扶起倒地。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "HEAL",
              "target": "allAllies",
              "basis": "atkMag",
              "multiplier": 1.4,
              "healCoeff": true,
              "noRevive": true,
              "desc": "全体友方回复法攻×140%×治疗系数，不扶起倒地"
            },
            {
              "op": "HEAL",
              "target": "allyLowestHpPercentStanding",
              "basis": "maxHp",
              "ratio": 0.1,
              "noRevive": true,
              "desc": "气血百分比最低者额外回复其最大气血 10%"
            }
          ]
        },
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "GAIN_RP",
              "mode": "carryOverflow",
              "cost": 100,
              "per20RpBonus": 0.05,
              "hold200PerRoundBonus": 0.05,
              "maxBonus": 0.3,
              "desc": "消耗固定 100 RP，溢出 RP 结转不清零；溢出每 20 RP +5%，满 200 每保留 1 回合再 +5%，上限 +30%"
            },
            {
              "op": "SET_FLAG",
              "flag": "ultOverflowHoldRounds",
              "value": 0,
              "desc": "释放后重置蓄势回合数（R7）"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_qingteng_06",
      "name": "清心诀",
      "side": "hero",
      "sectId": "qingteng",
      "sectOrElement": "qingteng",
      "element": "wood",
      "type": "辅助",
      "target": "友单",
      "cost": 20,
      "costType": "mp",
      "hit": 1,
      "multiplier": 1,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "辅助·友单，20 MP，无直伤：清除目标 1 个负面状态（不含倒地／灵契断绝）；目标无负面状态时改为回复 法攻 ×100% ×治疗系数。",
      "effectText": "清除友方单体 1 个负面状态（不含倒地/灵契断绝）；若无负面状态则改为回复法攻×100%×治疗系数。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "CLEANSE",
              "target": "allySingle",
              "count": 1,
              "exclude": [
                "倒地",
                "灵契断绝"
              ],
              "desc": "清除目标 1 个负面状态（不含倒地／灵契断绝）"
            }
          ]
        },
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "HEAL",
              "target": "allySingle",
              "basis": "atkMag",
              "multiplier": 1,
              "healCoeff": true,
              "whenNoNegativeStatus": true,
              "desc": "目标无负面状态时改为回复法攻×100%×治疗系数"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_canglan_01",
      "name": "水刃",
      "side": "hero",
      "sectId": "canglan",
      "sectOrElement": "canglan",
      "element": "water",
      "type": "单体",
      "target": "敌单",
      "cost": 15,
      "costType": "mp",
      "hit": 1,
      "multiplier": 1.5,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [
        {
          "statusId": "frost",
          "name": "寒霜",
          "stacks": 1,
          "turns": null,
          "maxStacks": 3,
          "desc": "寒霜 +1 层：每层速度 −8%，上限 3 层；≥2 层 65% 转冰封（R4：冰封转化在元素反应结算后）"
        }
      ],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "单体·敌单，15 MP，150% 法攻：单体伤害；触发门派被动（思潮侵蚀 1 层，状态抵抗 −5%/层，上限 3 层，2 回合）；附着寒霜 +1 层（每层速度 −8%，上限 3 层；≥2 层 65% 转冰封，冰封转化在元素反应结算后）。",
      "effectText": "造成 150% 法攻伤害，附加 1 层寒霜，并触发沧澜门派被动附加 1 层思潮侵蚀（2 回合，状态抵抗 −5%/层）。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "thoughtErosion",
              "stacks": 1,
              "turns": 2,
              "maxStacks": 3,
              "chance": 1,
              "desc": "门派被动：思潮侵蚀 1 层（状态抵抗 −5%/层，上限 3 层，2 回合）"
            },
            {
              "op": "ADD_STATUS",
              "statusId": "frost",
              "stacks": 1,
              "turns": null,
              "maxStacks": 3,
              "chance": 1,
              "desc": "寒霜 +1 层（每层速度 −8%，上限 3 层）"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_canglan_02",
      "name": "冰封咒",
      "side": "hero",
      "sectId": "canglan",
      "sectOrElement": "canglan",
      "element": "water",
      "type": "控制",
      "target": "敌单",
      "cost": 25,
      "costType": "mp",
      "hit": 1,
      "multiplier": 1,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [
        {
          "statusId": "freeze",
          "name": "冰封",
          "stacks": 1,
          "turns": 1,
          "desc": "冰封 1 回合：跳过行动、不进队列，受伤 −80%；结束保留 1 层寒霜（法宝冰封除外）"
        }
      ],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "控制·敌单，25 MP，100% 法攻，带命中判定：命中后目标跳过行动、不进队列；附着冰封 1 回合（受伤 −80%；结束保留 1 层寒霜，法宝冰封除外）。",
      "effectText": "造成 100% 法攻伤害并施加冰封 1 回合（跳过行动、受伤 −80%，结束保留 1 层寒霜；法宝冰封除外）。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "freeze",
              "stacks": 1,
              "turns": 1,
              "chance": 1,
              "desc": "冰封 1 回合：跳过行动、不进队列，受伤 −80%"
            }
          ]
        },
        {
          "hook": "ON_TURN_END",
          "when": {
            "expr": "has('freeze') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "frost",
              "stacks": 1,
              "turns": null,
              "onFreezeEnd": true,
              "excludeArtifactFreeze": true,
              "desc": "冰封结束保留 1 层寒霜（法宝冰封除外）"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_canglan_03",
      "name": "沧海潮生",
      "side": "hero",
      "sectId": "canglan",
      "sectOrElement": "canglan",
      "element": "water",
      "type": "群攻",
      "target": "敌全体",
      "cost": 35,
      "costType": "mp",
      "hit": 1,
      "multiplier": 0.9,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [
        {
          "statusId": "frost",
          "name": "寒霜",
          "stacks": 1,
          "turns": null,
          "maxStacks": 3,
          "target": "敌全体",
          "desc": "全体寒霜 +1 层（上限 3）；速度最高目标额外叠 1 层寒霜"
        }
      ],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "群攻·敌全体，35 MP，全体 90% 法攻：全体伤害；速度最高目标额外叠 1 层寒霜；全体寒霜 +1 层（每层速度 −8%，上限 3）。",
      "effectText": "对敌全体造成 90% 法攻伤害并全体附加 1 层寒霜，速度最高目标额外再叠 1 层寒霜（上限 3 层）。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "frost",
              "stacks": 1,
              "turns": null,
              "maxStacks": 3,
              "target": "allEnemies",
              "chance": 1,
              "desc": "全体寒霜 +1 层（上限 3）"
            },
            {
              "op": "ADD_STATUS",
              "statusId": "frost",
              "stacks": 1,
              "turns": null,
              "maxStacks": 3,
              "target": "highestSpeedEnemy",
              "chance": 1,
              "desc": "速度最高目标额外叠 1 层寒霜"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_canglan_04",
      "name": "寒流",
      "side": "hero",
      "sectId": "canglan",
      "sectOrElement": "canglan",
      "element": "water",
      "type": "单体",
      "target": "敌单",
      "cost": 15,
      "costType": "mp",
      "hit": 1,
      "multiplier": 1.3,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [
        {
          "statusId": "frost",
          "name": "寒霜",
          "stacks": 2,
          "turns": null,
          "maxStacks": 3,
          "desc": "寒霜 +2 层（上限 3）"
        }
      ],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "单体·敌单，15 MP，130% 法攻：单体伤害；寒霜 ≥2 层的冰封转化掷骰在元素反应结算后（R4：附着 → 元素反应判定/结算 → 冰封转化 → 二次反噬）；附着寒霜 +2 层（上限 3）。",
      "effectText": "造成 130% 法攻伤害并附加 2 层寒霜（上限 3 层）；寒霜 ≥2 层时冰封转化掷骰在元素反应结算后。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "frost",
              "stacks": 2,
              "turns": null,
              "maxStacks": 3,
              "chance": 1,
              "desc": "寒霜 +2 层（上限 3）"
            }
          ]
        },
        {
          "hook": "ON_FREEZE_CONVERT",
          "when": {
            "expr": "stacks('frost') >= 2"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "SET_FLAG",
              "flag": "freezeConvertAfterReaction",
              "value": 1,
              "desc": "寒霜 ≥2 层的冰封转化掷骰在元素反应结算后（R4，概率 65%）"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_canglan_05",
      "name": "★玄冰万里",
      "side": "hero",
      "sectId": "canglan",
      "sectOrElement": "canglan",
      "element": "water",
      "type": "大招",
      "target": "敌全体",
      "cost": 100,
      "costType": "rp",
      "hit": 1,
      "multiplier": 1.3,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [
        {
          "statusId": "frost",
          "name": "寒霜",
          "stacks": 2,
          "turns": null,
          "maxStacks": 3,
          "target": "敌全体",
          "desc": "全体寒霜 +2 层（上限 3）"
        }
      ],
      "perBattleLimit": null,
      "cooldown": 0,
      "ultimateOverflow": {
        "ultCost": 100,
        "carryOverflow": true,
        "per20RpBonus": 0.05,
        "hold200PerRoundBonus": 0.05,
        "maxBonus": 0.3,
        "resetOverflowHoldRounds": true,
        "desc": "满 100 RP 释放，消耗固定 100 RP、溢出 RP 结转不清零；溢出 100–200 每 20 RP +5% 伤害/效果，满 200 后每保留 1 回合再 +5%，合计上限 +30%；释放后蓄势回合数清零（R7）"
      },
      "desc": "★大招·敌全体，100 RP，全体 130% 法攻；溢出加成见 4.6：全体伤害，按 4.6 结转溢出 RP 并重置蓄势回合数；全体寒霜 +2 层（上限 3）。",
      "effectText": "消耗 100 RP（溢出结转，每 20 RP +5% 伤害，上限 +30%），对敌全体造成 130% 法攻伤害并全体附加 2 层寒霜（上限 3 层）。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "frost",
              "stacks": 2,
              "turns": null,
              "maxStacks": 3,
              "target": "allEnemies",
              "chance": 1,
              "desc": "全体寒霜 +2 层（上限 3）"
            }
          ]
        },
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "GAIN_RP",
              "mode": "carryOverflow",
              "cost": 100,
              "per20RpBonus": 0.05,
              "hold200PerRoundBonus": 0.05,
              "maxBonus": 0.3,
              "desc": "消耗固定 100 RP，溢出 RP 结转不清零；溢出每 20 RP +5%，满 200 每保留 1 回合再 +5%，上限 +30%"
            },
            {
              "op": "SET_FLAG",
              "flag": "ultOverflowHoldRounds",
              "value": 0,
              "desc": "释放后重置蓄势回合数（R7）"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_canglan_06",
      "name": "水雾迷踪",
      "side": "hero",
      "sectId": "canglan",
      "sectOrElement": "canglan",
      "element": "water",
      "type": "辅助",
      "target": "自身",
      "cost": 20,
      "costType": "mp",
      "hit": 1,
      "multiplier": 0,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [
        {
          "statusId": "shield",
          "name": "护盾",
          "stacks": 1,
          "turns": 3,
          "ratio": 0.15,
          "desc": "护盾 = 最大气血 15% ×治疗系数；直到打破或 3 回合"
        }
      ],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "辅助·自身，20 MP，护盾 = 最大气血 15% ×治疗系数：自身获得护盾（打破或 3 回合）；2 回合内状态抵抗 +15%。",
      "effectText": "自身获得最大气血 15%×治疗系数 的护盾（直到打破或 3 回合），并在 2 回合内状态抵抗 +15%。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "APPLY_SHIELD",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "SHIELD",
              "target": "self",
              "basis": "maxHp",
              "ratio": 0.15,
              "healCoeff": true,
              "turns": 3,
              "desc": "自身获得护盾 = 最大气血 15% ×治疗系数，直到打破或 3 回合"
            }
          ]
        },
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "statusResist",
              "mode": "add",
              "value": 0.15,
              "turns": 2,
              "target": "self",
              "desc": "2 回合内状态抵抗 +15%"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_chiyan_01",
      "name": "炎击",
      "side": "hero",
      "sectId": "chiyan",
      "sectOrElement": "chiyan",
      "element": "fire",
      "type": "单体",
      "target": "敌单",
      "cost": 15,
      "costType": "mp",
      "hit": 1,
      "multiplier": 1.7,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [
        {
          "statusId": "burn",
          "name": "灼烧",
          "stacks": 1,
          "turns": 3,
          "refreshable": true,
          "desc": "灼烧：每回合损失最大气血 8%（受物防影响），3 回合可刷新，受暴击直伤 +20%"
        }
      ],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "单体·敌单，15 MP，170% 物攻：单体伤害；连续攻击技能叠加暴击率（门派被动）；附着灼烧（每回合损失最大气血 8%，3 回合可刷新）。",
      "effectText": "造成 170% 物攻伤害并附加灼烧（每回合损失最大气血 8%，3 回合可刷新）；触发赤焰门派被动。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "burn",
              "stacks": 1,
              "turns": 3,
              "chance": 1,
              "desc": "灼烧：每回合损失最大气血 8% 物理伤害，3 回合可刷新"
            },
            {
              "op": "REFRESH_STATUS",
              "statusId": "burn",
              "turns": 3,
              "desc": "灼烧 3 回合可刷新"
            }
          ]
        },
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "SET_FLAG",
              "flag": "triggerSectPassive",
              "value": 1,
              "desc": "触发赤焰炎宗门派被动（连续攻击技能叠加暴击率）"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_chiyan_02",
      "name": "烈焰斩",
      "side": "hero",
      "sectId": "chiyan",
      "sectOrElement": "chiyan",
      "element": "fire",
      "type": "单体",
      "target": "敌单",
      "cost": 20,
      "costType": "mp",
      "hit": 1,
      "multiplier": 1.6,
      "hits": 1,
      "critBonus": 0.1,
      "statusChance": 1,
      "attachStatus": [
        {
          "statusId": "burn",
          "name": "灼烧",
          "stacks": 1,
          "turns": 3,
          "refreshable": true,
          "desc": "灼烧（3 回合可刷新）：每回合损失最大气血 8%"
        }
      ],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "单体·敌单，20 MP，160% 物攻；本次暴击率 +10%：单体伤害；暴击时刷新目标灼烧至 3 回合；附着灼烧（3 回合可刷新）。",
      "effectText": "造成 160% 物攻伤害，本次暴击率 +10%；暴击时把目标灼烧刷新至 3 回合。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "critRate",
              "mode": "add",
              "value": 0.1,
              "thisAttack": true,
              "desc": "本次暴击率 +10%"
            }
          ]
        },
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "burn",
              "stacks": 1,
              "turns": 3,
              "chance": 1,
              "desc": "附着灼烧（每回合损失最大气血 8%，3 回合可刷新）"
            }
          ]
        },
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "REFRESH_STATUS",
              "statusId": "burn",
              "turns": 3,
              "whenCrit": true,
              "desc": "暴击时刷新目标灼烧至 3 回合"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_chiyan_03",
      "name": "火海",
      "side": "hero",
      "sectId": "chiyan",
      "sectOrElement": "chiyan",
      "element": "fire",
      "type": "群攻",
      "target": "敌全体",
      "cost": 35,
      "costType": "mp",
      "hit": 1,
      "multiplier": 0.95,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [
        {
          "statusId": "burn",
          "name": "灼烧",
          "stacks": 1,
          "turns": 3,
          "maxStacks": 1,
          "target": "敌全体",
          "refreshable": true,
          "desc": "全体灼烧（3 回合可刷新）：每回合损失最大气血 8%"
        }
      ],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "群攻·敌全体，35 MP，全体 95% 物攻：全体伤害；门派被动按群攻只触发 1 次；全体灼烧（3 回合可刷新）。",
      "effectText": "对敌全体造成 95% 物攻伤害并全体附加灼烧（3 回合可刷新），门派被动仅触发 1 次。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "burn",
              "stacks": 1,
              "turns": 3,
              "maxStacks": 1,
              "target": "allEnemies",
              "chance": 1,
              "desc": "全体灼烧（每回合损失最大气血 8%，3 回合可刷新）"
            }
          ]
        },
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "SET_FLAG",
              "flag": "triggerSectPassive",
              "value": 1,
              "groupAttackOnce": true,
              "desc": "触发赤焰炎宗门派被动，群攻只触发 1 次"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_chiyan_04",
      "name": "燃血",
      "side": "hero",
      "sectId": "chiyan",
      "sectOrElement": "chiyan",
      "element": "fire",
      "type": "辅助",
      "target": "自身",
      "cost": 20,
      "costType": "mp",
      "hit": 1,
      "multiplier": 0,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "辅助·自身，20 MP，自损当前气血 10%（最低保留 1）；攻击提升 +25%（2 回合）：以自身气血换攻击；自损不产受击 RP、不触发法宝（4.3 护盾交互矩阵：自损不被护盾吸收）。",
      "effectText": "自损当前气血 10%（最低保留 1 点），获得攻击提升 +25%（2 回合）；自损不产受击 RP、不触发法宝。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "TRUE_DAMAGE",
              "target": "self",
              "basis": "currentHp",
              "ratio": 0.1,
              "minHp": 1,
              "noHitRp": true,
              "noArtifact": true,
              "noShield": true,
              "desc": "自损当前气血 10%（最低保留 1），不产受击 RP、不触发法宝、护盾不拦"
            },
            {
              "op": "MOD_STAT",
              "stat": "atkBonus",
              "mode": "add",
              "value": 0.25,
              "turns": 2,
              "target": "self",
              "desc": "攻击提升 +25%（2 回合）"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_chiyan_05",
      "name": "★赤焰焚天",
      "side": "hero",
      "sectId": "chiyan",
      "sectOrElement": "chiyan",
      "element": "fire",
      "type": "大招",
      "target": "敌全体",
      "cost": 100,
      "costType": "rp",
      "hit": 1,
      "multiplier": 1.4,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [
        {
          "statusId": "burn",
          "name": "灼烧",
          "stacks": 1,
          "turns": 3,
          "maxStacks": 1,
          "target": "敌全体",
          "refreshable": true,
          "desc": "全体灼烧（3 回合可刷新）：每回合损失最大气血 8%"
        }
      ],
      "perBattleLimit": null,
      "cooldown": 0,
      "ultimateOverflow": {
        "ultCost": 100,
        "carryOverflow": true,
        "per20RpBonus": 0.05,
        "hold200PerRoundBonus": 0.05,
        "maxBonus": 0.3,
        "resetOverflowHoldRounds": true,
        "desc": "满 100 RP 释放，消耗固定 100 RP、溢出 RP 结转不清零；溢出 100–200 每 20 RP +5% 伤害/效果，满 200 后每保留 1 回合再 +5%，合计上限 +30%；释放后蓄势回合数清零（R7）"
      },
      "desc": "★大招·敌全体，100 RP，全体 140% 物攻；对已灼烧目标 +15%；溢出加成见 4.6：全体伤害，按 4.6 结转溢出 RP 并重置蓄势回合数；全体灼烧（3 回合可刷新）。",
      "effectText": "消耗 100 RP（溢出结转，每 20 RP +5% 伤害，上限 +30%），对敌全体造成 140% 物攻伤害，对已灼烧目标 +15%，并全体附加灼烧。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "has('burn') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "damageBonus",
              "mode": "add",
              "value": 0.15,
              "desc": "对已灼烧目标 +15% 伤害"
            }
          ]
        },
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "burn",
              "stacks": 1,
              "turns": 3,
              "maxStacks": 1,
              "target": "allEnemies",
              "chance": 1,
              "desc": "全体灼烧（3 回合可刷新）"
            }
          ]
        },
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "GAIN_RP",
              "mode": "carryOverflow",
              "cost": 100,
              "per20RpBonus": 0.05,
              "hold200PerRoundBonus": 0.05,
              "maxBonus": 0.3,
              "desc": "消耗固定 100 RP，溢出 RP 结转不清零；溢出每 20 RP +5%，满 200 每保留 1 回合再 +5%，上限 +30%"
            },
            {
              "op": "SET_FLAG",
              "flag": "ultOverflowHoldRounds",
              "value": 0,
              "desc": "释放后重置蓄势回合数（R7）"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_chiyan_06",
      "name": "炽炎护体",
      "side": "hero",
      "sectId": "chiyan",
      "sectOrElement": "chiyan",
      "element": "fire",
      "type": "辅助",
      "target": "自身",
      "cost": 20,
      "costType": "mp",
      "hit": 1,
      "multiplier": 0,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [
        {
          "statusId": "shield",
          "name": "护盾",
          "stacks": 1,
          "turns": 3,
          "ratio": 0.15,
          "desc": "护盾 = 最大气血 15% ×治疗系数；直到打破或 3 回合"
        }
      ],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "辅助·自身，20 MP，护盾 = 最大气血 15% ×治疗系数：自身获得护盾；2 回合内受击 30% 概率反弹 50% 伤害；反弹标记 isReflect=true，按 4.3 反噬链结算（深度 ≤2，控制类不可由反噬附着）。",
      "effectText": "自身获得最大气血 15%×治疗系数 的护盾；2 回合内受击 30% 概率反弹 50% 伤害（反噬链深度 ≤2，不可附着控制类状态）。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "APPLY_SHIELD",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "SHIELD",
              "target": "self",
              "basis": "maxHp",
              "ratio": 0.15,
              "healCoeff": true,
              "turns": 3,
              "desc": "自身获得护盾 = 最大气血 15% ×治疗系数，直到打破或 3 回合"
            }
          ]
        },
        {
          "hook": "ON_REFLECT",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "REFLECT",
              "target": "attacker",
              "chance": 0.3,
              "ratio": 0.5,
              "turns": 2,
              "isReflect": true,
              "maxDepth": 2,
              "controlStatusForbidden": true,
              "desc": "2 回合内受击 30% 概率反弹 50% 伤害；isReflect=true，按 4.3 反噬链结算，不可附着控制类状态"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_panshi_01",
      "name": "禅杖击",
      "side": "hero",
      "sectId": "panshi",
      "sectOrElement": "panshi",
      "element": "earth",
      "type": "单体",
      "target": "敌单",
      "cost": 15,
      "costType": "mp",
      "hit": 1,
      "multiplier": 1.5,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [
        {
          "statusId": "rockPress",
          "name": "岩压",
          "stacks": 1,
          "turns": 2,
          "refreshable": true,
          "desc": "岩压：伤害 −15%，2 回合可刷新"
        }
      ],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "单体·敌单，15 MP，150% 物攻：单体伤害；触发门派被动（为自己与随机友方套 10% 最大气血护盾）；附着岩压（伤害 −15%，2 回合可刷新）。",
      "effectText": "造成 150% 物攻伤害，附加岩压（伤害 −15%，2 回合可刷新），并触发磐石门派被动为自己与随机友方套 10% 最大气血护盾。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "rockPress",
              "stacks": 1,
              "turns": 2,
              "chance": 1,
              "desc": "岩压：伤害 −15%，2 回合可刷新"
            }
          ]
        },
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "SET_FLAG",
              "flag": "triggerSectPassive",
              "value": 1,
              "desc": "触发磐石禅门门派被动（见 sects.json panshi.passive.hooks）"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_panshi_02",
      "name": "狮子吼",
      "side": "hero",
      "sectId": "panshi",
      "sectOrElement": "panshi",
      "element": "earth",
      "type": "控制",
      "target": "敌单",
      "cost": 25,
      "costType": "mp",
      "hit": 1,
      "multiplier": 0,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [
        {
          "statusId": "taunt",
          "name": "嘲讽",
          "stacks": 1,
          "turns": 2,
          "desc": "嘲讽 2 回合：敌方单体强制锁定该单位，防御可解嘲（仅免目标锁定）"
        },
        {
          "statusId": "guard",
          "name": "守势",
          "stacks": 1,
          "turns": 2,
          "value": 0.3,
          "desc": "自身获得守势 30%（2 回合，占唯一守势槽）"
        }
      ],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "控制·敌单，25 MP，无直伤，带命中判定：自身获得守势 30%（2 回合，占唯一守势槽）；附着嘲讽 2 回合（防御可解嘲，仅免目标锁定，嘲讽强制以最高伤害倍数的单体技能锁定该单位、无单体技能回退普攻）。",
      "effectText": "带命中判定；自身获守势 30%（2 回合，唯一槽取最高不叠乘），敌方单体获嘲讽 2 回合（防御可解嘲）。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "taunt",
              "stacks": 1,
              "turns": 2,
              "chance": 1,
              "desc": "嘲讽 2 回合（防御可解嘲，仅免目标锁定）"
            },
            {
              "op": "TAUNT",
              "turns": 2,
              "desc": "强制敌方单体以最高伤害倍数的单体技能锁定该单位；无单体技能回退普攻"
            }
          ]
        },
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "SET_GUARD",
              "value": 0.3,
              "turns": 2,
              "guardSlot": "maxNotStacked",
              "target": "self",
              "desc": "自身获得守势 30%（2 回合，占唯一守势槽取最高不叠乘）"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_panshi_03",
      "name": "金钟罩",
      "side": "hero",
      "sectId": "panshi",
      "sectOrElement": "panshi",
      "element": "earth",
      "type": "辅助",
      "target": "友单",
      "cost": 20,
      "costType": "mp",
      "hit": 1,
      "multiplier": 0,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [
        {
          "statusId": "shield",
          "name": "护盾",
          "stacks": 1,
          "turns": 3,
          "ratio": 0.25,
          "desc": "护盾 = 最大气血 25% ×治疗系数；等额吸收最终伤害，直到打破或 3 回合"
        }
      ],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "辅助·友单，20 MP，护盾 = 最大气血 25% ×治疗系数：目标获得护盾，等额吸收最终伤害，直到打破或 3 回合（吸收部分不掉血、不产受击 RP）。",
      "effectText": "友方单体获得最大气血 25%×治疗系数 的护盾，等额吸收最终伤害直到打破或 3 回合。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "APPLY_SHIELD",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "SHIELD",
              "target": "allySingle",
              "basis": "maxHp",
              "ratio": 0.25,
              "healCoeff": true,
              "turns": 3,
              "desc": "目标获得最大气血 25% ×治疗系数 的护盾，等额吸收最终伤害，直到打破或 3 回合"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_panshi_04",
      "name": "地动",
      "side": "hero",
      "sectId": "panshi",
      "sectOrElement": "panshi",
      "element": "earth",
      "type": "群攻",
      "target": "敌全体",
      "cost": 35,
      "costType": "mp",
      "hit": 1,
      "multiplier": 0.9,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [
        {
          "statusId": "rockPress",
          "name": "岩压",
          "stacks": 1,
          "turns": 2,
          "refreshable": true,
          "target": "敌全体",
          "desc": "全体岩压（伤害 −15%，2 回合可刷新）"
        }
      ],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "群攻·敌全体，35 MP，全体 90% 物攻：全体伤害；触发门派被动时按群攻只触发 1 次；附着全体岩压（伤害 −15%，2 回合可刷新）。",
      "effectText": "对敌全体造成 90% 物攻伤害并全体附加岩压（伤害 −15%，2 回合可刷新）；门派被动仅触发 1 次。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "rockPress",
              "stacks": 1,
              "turns": 2,
              "target": "allEnemies",
              "chance": 1,
              "desc": "全体岩压（伤害 −15%，2 回合可刷新）"
            }
          ]
        },
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "SET_FLAG",
              "flag": "triggerSectPassive",
              "value": 1,
              "groupAttackOnce": true,
              "desc": "触发磐石禅门门派被动，群攻只触发 1 次"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_panshi_05",
      "name": "★磐石不灭",
      "side": "hero",
      "sectId": "panshi",
      "sectOrElement": "panshi",
      "element": "earth",
      "type": "大招",
      "target": "敌全体",
      "cost": 100,
      "costType": "rp",
      "hit": 1,
      "multiplier": 1.2,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [
        {
          "statusId": "rockPress",
          "name": "岩压",
          "stacks": 1,
          "turns": 2,
          "refreshable": true,
          "target": "敌全体",
          "desc": "全体岩压（伤害 −15%，2 回合可刷新）"
        },
        {
          "statusId": "shield",
          "name": "护盾",
          "stacks": 1,
          "turns": 3,
          "ratio": 0.2,
          "target": "自身与气血最低友方",
          "desc": "自身与气血最低友方各获护盾（最大气血 20% ×治疗系数）"
        }
      ],
      "perBattleLimit": null,
      "cooldown": 0,
      "ultimateOverflow": {
        "ultCost": 100,
        "carryOverflow": true,
        "per20RpBonus": 0.05,
        "hold200PerRoundBonus": 0.05,
        "maxBonus": 0.3,
        "resetOverflowHoldRounds": true,
        "desc": "满 100 RP 释放，消耗固定 100 RP、溢出 RP 结转不清零；溢出 100–200 每 20 RP +5% 伤害/效果，满 200 后每保留 1 回合再 +5%，合计上限 +30%；释放后蓄势回合数清零（R7）"
      },
      "desc": "★大招·敌全体，100 RP，全体 120% 物攻；溢出加成见 4.6：全体伤害；自身与气血最低友方各获护盾（最大气血 20% ×治疗系数）；全体岩压（伤害 −15%，2 回合可刷新）。",
      "effectText": "消耗 100 RP（溢出结转，每 20 RP +5% 效果，上限 +30%），对敌全体造成 120% 物攻伤害并全体附加岩压；自身与气血最低友方各获最大气血 20%×治疗系数 护盾。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "rockPress",
              "stacks": 1,
              "turns": 2,
              "target": "allEnemies",
              "chance": 1,
              "desc": "全体岩压（伤害 −15%，2 回合可刷新）"
            }
          ]
        },
        {
          "hook": "APPLY_SHIELD",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "SHIELD",
              "target": "selfAndAllyLowestHpPercentStanding",
              "basis": "maxHp",
              "ratio": 0.2,
              "healCoeff": true,
              "turns": 3,
              "desc": "自身与气血最低友方各获护盾（最大气血 20% ×治疗系数）"
            }
          ]
        },
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "GAIN_RP",
              "mode": "carryOverflow",
              "cost": 100,
              "per20RpBonus": 0.05,
              "hold200PerRoundBonus": 0.05,
              "maxBonus": 0.3,
              "desc": "消耗固定 100 RP，溢出 RP 结转不清零；溢出每 20 RP +5%，满 200 每保留 1 回合再 +5%，上限 +30%"
            },
            {
              "op": "SET_FLAG",
              "flag": "ultOverflowHoldRounds",
              "value": 0,
              "desc": "释放后重置蓄势回合数（R7）"
            }
          ]
        }
      ]
    },
    {
      "id": "hero_panshi_06",
      "name": "岩缚",
      "side": "hero",
      "sectId": "panshi",
      "sectOrElement": "panshi",
      "element": "earth",
      "type": "控制",
      "target": "敌单",
      "cost": 25,
      "costType": "mp",
      "hit": 1,
      "multiplier": 1,
      "hits": 1,
      "critBonus": 0,
      "statusChance": 1,
      "attachStatus": [
        {
          "statusId": "stun",
          "name": "眩晕",
          "stacks": 1,
          "turns": 1,
          "desc": "眩晕 1 回合：跳过行动、不进队列"
        },
        {
          "statusId": "rockPress",
          "name": "岩压",
          "stacks": 1,
          "turns": 2,
          "refreshable": true,
          "desc": "岩压：伤害 −15%，2 回合可刷新"
        }
      ],
      "perBattleLimit": null,
      "cooldown": 0,
      "desc": "控制·敌单，25 MP，100% 物攻，带命中判定：命中后目标跳过行动、不进队列；附着眩晕 1 回合 + 岩压（伤害 −15%，2 回合可刷新）。",
      "effectText": "造成 100% 物攻伤害并带命中判定；命中后目标眩晕 1 回合并附加岩压（伤害 −15%，2 回合可刷新）。",
      "resolutionOrder": [
        "ATTACH",
        "ELEMENT_REACTION",
        "FREEZE_CONVERT",
        "SECONDARY_REFLECT"
      ],
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "stun",
              "stacks": 1,
              "turns": 1,
              "chance": 1,
              "desc": "眩晕 1 回合：跳过行动、不进队列"
            },
            {
              "op": "ADD_STATUS",
              "statusId": "rockPress",
              "stacks": 1,
              "turns": 2,
              "chance": 1,
              "desc": "岩压：伤害 −15%，2 回合可刷新"
            }
          ]
        }
      ]
    }
  ],
  "pets": [
    {
      "id": "pet_01",
      "name": "云朵灵猴",
      "element": "metal",
      "role": "物理输出",
      "desc": "五行金·物理输出；基础六维（气血/物攻/法攻/物防/法防/速度）95/16/8/7/6/12；成长曲线：早熟：前 3 级攻速成型快，后期趋缓；倾向·推荐加点：力·敏；攻击型 力12/灵2/体6/敏8/耐2；优势：先手与连击，裂甲压制；短板：双防低，怕集火。属性＝基础值 + 品种成长 + 30 点自由加点；成长率分 1–3 级与 4–5 级两段，逐项对基础值乘算并逐回合取整，替代 6.1 统一每级 +3% 口径，不增加 30 点加点点数。特有被动「跃云」自动生效、不可更换、不占 5 个技能槽、不受「1 羁绊 + 1 协战」上限约束。",
      "baseStats": {
        "hp": 95,
        "atkPhys": 16,
        "atkMag": 8,
        "defPhys": 7,
        "defMag": 6,
        "speed": 12
      },
      "growth": {
        "levels_1_3": {
          "hp": 0.04,
          "atkPhys": 0.05,
          "atkMag": 0.02,
          "defPhys": 0.02,
          "defMag": 0.02,
          "speed": 0.05
        },
        "levels_4_5": {
          "hp": 0.02,
          "atkPhys": 0.03,
          "atkMag": 0.02,
          "defPhys": 0.02,
          "defMag": 0.02,
          "speed": 0.03
        }
      },
      "growthCurve": "早熟：前 3 级攻速成型快，后期趋缓",
      "recommendedPointsText": "力·敏；攻击型 力12/灵2/体6/敏8/耐2",
      "recommendedPoints": {
        "str": 12,
        "int": 2,
        "con": 6,
        "agi": 8,
        "end": 2
      },
      "advantage": "先手与连击，裂甲压制",
      "weakness": "双防低，怕集火",
      "carrySkillCount": 5,
      "uniquePassive": {
        "name": "跃云",
        "desc": "自身闪避成功（3% 基础判定）后：下回合首次攻击伤害 +20%，每回合 1 次。限制·联动：与通用羁绊「灵动身法」的闪避反击可同时生效（不属防御／护盾／伤害加成三类者按 3.4 并行）",
        "trigger": "自身闪避成功（3% 基础判定）后",
        "effect": "下回合首次攻击伤害 +20%，每回合 1 次",
        "limits": "与通用羁绊「灵动身法」的闪避反击可同时生效（不属防御／护盾／伤害加成三类者按 3.4 并行）",
        "occupiesCarrySlot": false,
        "hooks": [
          {
            "hook": "CALC_DAMAGE",
            "when": {
              "expr": "attr('dodgeSuccess') == 1"
            },
            "oncePer": "turn",
            "priorityClass": "OTHER",
            "ops": [
              {
                "op": "SET_FLAG",
                "flag": "yueyunReady",
                "value": 1,
                "desc": "闪避成功后标记下回合首次攻击增伤"
              }
            ]
          },
          {
            "hook": "PRE_DAMAGE",
            "when": {
              "expr": "flag('yueyunReady') == 1"
            },
            "oncePer": "turn",
            "priorityClass": "DAMAGE_MOD",
            "ops": [
              {
                "op": "MOD_STAT",
                "stat": "damageBonus",
                "value": 0.2,
                "desc": "下回合首次攻击伤害 +20%"
              },
              {
                "op": "SET_FLAG",
                "flag": "yueyunReady",
                "value": 0,
                "desc": "消耗本次增伤标记"
              }
            ]
          }
        ]
      }
    },
    {
      "id": "pet_02",
      "name": "捣药玉兔",
      "element": "wood",
      "role": "治疗辅助",
      "desc": "五行木·治疗辅助；基础六维（气血/物攻/法攻/物防/法防/速度）100/7/14/8/11/9；成长曲线：晚成：后期治疗与法防跃升；倾向·推荐加点：灵·体；辅助型 力2/灵12/体6/敏8/耐2；优势：治疗量与法防，藤毒续航；短板：物防低、无物理输出。属性＝基础值 + 品种成长 + 30 点自由加点；成长率分 1–3 级与 4–5 级两段，逐项对基础值乘算并逐回合取整，替代 6.1 统一每级 +3% 口径，不增加 30 点加点点数。特有被动「捣药」自动生效、不可更换、不占 5 个技能槽、不受「1 羁绊 + 1 协战」上限约束。",
      "baseStats": {
        "hp": 100,
        "atkPhys": 7,
        "atkMag": 14,
        "defPhys": 8,
        "defMag": 11,
        "speed": 9
      },
      "growth": {
        "levels_1_3": {
          "hp": 0.03,
          "atkPhys": 0.01,
          "atkMag": 0.03,
          "defPhys": 0.02,
          "defMag": 0.03,
          "speed": 0.03
        },
        "levels_4_5": {
          "hp": 0.05,
          "atkPhys": 0.01,
          "atkMag": 0.05,
          "defPhys": 0.02,
          "defMag": 0.05,
          "speed": 0.02
        }
      },
      "growthCurve": "晚成：后期治疗与法防跃升",
      "recommendedPointsText": "灵·体；辅助型 力2/灵12/体6/敏8/耐2",
      "recommendedPoints": {
        "str": 2,
        "int": 12,
        "con": 6,
        "agi": 8,
        "end": 2
      },
      "advantage": "治疗量与法防，藤毒续航",
      "weakness": "物防低、无物理输出",
      "carrySkillCount": 5,
      "uniquePassive": {
        "name": "捣药",
        "desc": "自身治疗技能成功回复友方后：额外回复目标最大气血 5%，每回合 1 次。限制·联动：与技能「清蕙」（自身被治疗 +10%）分工；不扶起倒地",
        "trigger": "自身治疗技能成功回复友方后",
        "effect": "额外回复目标最大气血 5%，每回合 1 次",
        "limits": "与技能「清蕙」（自身被治疗 +10%）分工；不扶起倒地",
        "occupiesCarrySlot": false,
        "hooks": [
          {
            "hook": "ON_ACTION_DONE",
            "when": {
              "expr": "flag('healSucceeded') == 1"
            },
            "oncePer": "turn",
            "priorityClass": "OTHER",
            "ops": [
              {
                "op": "HEAL",
                "target": "target",
                "valuePctMaxHp": 0.05,
                "reviveDowned": false,
                "desc": "额外回复目标最大气血 5%，每回合 1 次，不扶起倒地"
              }
            ]
          }
        ]
      }
    },
    {
      "id": "pet_03",
      "name": "玄甲小龟",
      "element": "earth",
      "role": "守护坦克",
      "desc": "五行土·守护坦克；基础六维（气血/物攻/法攻/物防/法防/速度）110/7/5/11/10/4；成长曲线：早熟：前期承伤即成型；倾向·推荐加点：体·耐；守护型 力4/灵2/体12/敏2/耐10；优势：气血与双防成长最高，护盾厚；短板：速度极低、无输出。属性＝基础值 + 品种成长 + 30 点自由加点；成长率分 1–3 级与 4–5 级两段，逐项对基础值乘算并逐回合取整，替代 6.1 统一每级 +3% 口径，不增加 30 点加点点数。特有被动「玄甲」自动生效、不可更换、不占 5 个技能槽、不受「1 羁绊 + 1 协战」上限约束。",
      "baseStats": {
        "hp": 110,
        "atkPhys": 7,
        "atkMag": 5,
        "defPhys": 11,
        "defMag": 10,
        "speed": 4
      },
      "growth": {
        "levels_1_3": {
          "hp": 0.06,
          "atkPhys": 0.01,
          "atkMag": 0.01,
          "defPhys": 0.05,
          "defMag": 0.05,
          "speed": 0.01
        },
        "levels_4_5": {
          "hp": 0.03,
          "atkPhys": 0.01,
          "atkMag": 0.01,
          "defPhys": 0.03,
          "defMag": 0.03,
          "speed": 0.01
        }
      },
      "growthCurve": "早熟：前期承伤即成型",
      "recommendedPointsText": "体·耐；守护型 力4/灵2/体12/敏2/耐10",
      "recommendedPoints": {
        "str": 4,
        "int": 2,
        "con": 12,
        "agi": 2,
        "end": 10
      },
      "advantage": "气血与双防成长最高，护盾厚",
      "weakness": "速度极低、无输出",
      "carrySkillCount": 5,
      "uniquePassive": {
        "name": "玄甲",
        "desc": "自身受到伤害且当前气血 >50%：本次伤害减伤 15%（独立乘算）。限制·联动：与守势唯一槽不冲突、与技能「厚土」（DOT 减伤 30%）分工",
        "trigger": "自身受到伤害且当前气血 >50%",
        "effect": "本次伤害减伤 15%（独立乘算）",
        "limits": "与守势唯一槽不冲突、与技能「厚土」（DOT 减伤 30%）分工",
        "occupiesCarrySlot": false,
        "hooks": [
          {
            "hook": "PRE_DAMAGE",
            "when": {
              "expr": "actor.hp > actor.maxHp * 0.5"
            },
            "oncePer": "turn",
            "priorityClass": "DAMAGE_MOD",
            "ops": [
              {
                "op": "MOD_STAT",
                "stat": "damageReduction",
                "value": 0.15,
                "independent": true,
                "desc": "本次伤害减伤 15%（独立乘算）"
              }
            ]
          }
        ]
      }
    },
    {
      "id": "pet_04",
      "name": "赤焰灵狐",
      "element": "fire",
      "role": "法术输出",
      "desc": "五行火·法术输出；基础六维（气血/物攻/法攻/物防/法防/速度）92/8/17/6/8/11；成长曲线：晚成：后期法攻爆发；倾向·推荐加点：灵·敏；辅助型 力2/灵12/体6/敏8/耐2；优势：法术爆发、灼烧联动、速度优；短板：气血薄，怕控制集火。属性＝基础值 + 品种成长 + 30 点自由加点；成长率分 1–3 级与 4–5 级两段，逐项对基础值乘算并逐回合取整，替代 6.1 统一每级 +3% 口径，不增加 30 点加点点数。特有被动「狐火」自动生效、不可更换、不占 5 个技能槽、不受「1 羁绊 + 1 协战」上限约束。",
      "baseStats": {
        "hp": 92,
        "atkPhys": 8,
        "atkMag": 17,
        "defPhys": 6,
        "defMag": 8,
        "speed": 11
      },
      "growth": {
        "levels_1_3": {
          "hp": 0.02,
          "atkPhys": 0.01,
          "atkMag": 0.04,
          "defPhys": 0.02,
          "defMag": 0.01,
          "speed": 0.04
        },
        "levels_4_5": {
          "hp": 0.04,
          "atkPhys": 0.01,
          "atkMag": 0.06,
          "defPhys": 0.02,
          "defMag": 0.03,
          "speed": 0.03
        }
      },
      "growthCurve": "晚成：后期法攻爆发",
      "recommendedPointsText": "灵·敏；辅助型 力2/灵12/体6/敏8/耐2",
      "recommendedPoints": {
        "str": 2,
        "int": 12,
        "con": 6,
        "agi": 8,
        "end": 2
      },
      "advantage": "法术爆发、灼烧联动、速度优",
      "weakness": "气血薄，怕控制集火",
      "carrySkillCount": 5,
      "uniquePassive": {
        "name": "狐火",
        "desc": "自身造成暴击时：给目标附加灼烧，每回合 1 次。限制·联动：与技能「余烬」（攻击灼烧目标 +12%）分工；灼烧按 4.4",
        "trigger": "自身造成暴击时",
        "effect": "给目标附加灼烧，每回合 1 次",
        "limits": "与技能「余烬」（攻击灼烧目标 +12%）分工；灼烧按 4.4",
        "occupiesCarrySlot": false,
        "hooks": [
          {
            "hook": "ON_HP_LOSS",
            "when": {
              "expr": "flag('isCrit') == 1"
            },
            "oncePer": "turn",
            "priorityClass": "OTHER",
            "ops": [
              {
                "op": "ADD_STATUS",
                "statusId": "burn",
                "stacks": 1,
                "turns": 3,
                "desc": "自身造成暴击时给目标附加灼烧，每回合 1 次，灼烧按 4.4"
              }
            ]
          }
        ]
      }
    },
    {
      "id": "pet_05",
      "name": "机关木鸢",
      "element": "water",
      "role": "控制",
      "desc": "五行水·控制；基础六维（气血/物攻/法攻/物防/法防/速度）95/8/14/6/9/13；成长曲线：早熟：先手控制前期到位；倾向·推荐加点：敏·灵；力2/灵8/体6/敏12/耐2；优势：速度成长最高、控制命中稳、寒霜联动；短板：气血与物防低、输出平庸。属性＝基础值 + 品种成长 + 30 点自由加点；成长率分 1–3 级与 4–5 级两段，逐项对基础值乘算并逐回合取整，替代 6.1 统一每级 +3% 口径，不增加 30 点加点点数。特有被动「机关芯」自动生效、不可更换、不占 5 个技能槽、不受「1 羁绊 + 1 协战」上限约束。",
      "baseStats": {
        "hp": 95,
        "atkPhys": 8,
        "atkMag": 14,
        "defPhys": 6,
        "defMag": 9,
        "speed": 13
      },
      "growth": {
        "levels_1_3": {
          "hp": 0.03,
          "atkPhys": 0.02,
          "atkMag": 0.03,
          "defPhys": 0.02,
          "defMag": 0.03,
          "speed": 0.06
        },
        "levels_4_5": {
          "hp": 0.03,
          "atkPhys": 0.02,
          "atkMag": 0.03,
          "defPhys": 0.02,
          "defMag": 0.03,
          "speed": 0.03
        }
      },
      "growthCurve": "早熟：先手控制前期到位",
      "recommendedPointsText": "敏·灵；力2/灵8/体6/敏12/耐2",
      "recommendedPoints": {
        "str": 2,
        "int": 8,
        "con": 6,
        "agi": 12,
        "end": 2
      },
      "advantage": "速度成长最高、控制命中稳、寒霜联动",
      "weakness": "气血与物防低、输出平庸",
      "carrySkillCount": 5,
      "uniquePassive": {
        "name": "机关芯",
        "desc": "自身控制技能命中后：目标下回合状态抵抗 −10%。限制·联动：与思潮侵蚀（−5%/层）可叠加，最终附着阈值仍钳制 5%~95%",
        "trigger": "自身控制技能命中后",
        "effect": "目标下回合状态抵抗 −10%",
        "limits": "与思潮侵蚀（−5%/层）可叠加，最终附着阈值仍钳制 5%~95%",
        "occupiesCarrySlot": false,
        "hooks": [
          {
            "hook": "ON_STATUS_ATTACH",
            "when": {
              "expr": "flag('controlHit') == 1"
            },
            "oncePer": "turn",
            "priorityClass": "OTHER",
            "ops": [
              {
                "op": "MOD_STAT",
                "target": "target",
                "stat": "statusResist",
                "value": -0.1,
                "turns": 2,
                "desc": "目标下回合状态抵抗 −10%，最终附着阈值钳制 5%~95%"
              }
            ]
          }
        ]
      }
    },
    {
      "id": "pet_06",
      "name": "云岭雪狼",
      "element": "metal",
      "role": "爆发输出",
      "desc": "五行金·爆发输出；基础六维（气血/物攻/法攻/物防/法防/速度）95/18/6/6/5/13；成长曲线：早熟：物攻前期爆发；倾向·推荐加点：力·敏；攻击型 力12/灵2/体6/敏8/耐2；优势：物攻成长最高、斩杀强；短板：双防最低、持续战弱。属性＝基础值 + 品种成长 + 30 点自由加点；成长率分 1–3 级与 4–5 级两段，逐项对基础值乘算并逐回合取整，替代 6.1 统一每级 +3% 口径，不增加 30 点加点点数。特有被动「追猎」自动生效、不可更换、不占 5 个技能槽、不受「1 羁绊 + 1 协战」上限约束。",
      "baseStats": {
        "hp": 95,
        "atkPhys": 18,
        "atkMag": 6,
        "defPhys": 6,
        "defMag": 5,
        "speed": 13
      },
      "growth": {
        "levels_1_3": {
          "hp": 0.03,
          "atkPhys": 0.06,
          "atkMag": 0.01,
          "defPhys": 0.02,
          "defMag": 0.01,
          "speed": 0.05
        },
        "levels_4_5": {
          "hp": 0.03,
          "atkPhys": 0.03,
          "atkMag": 0.01,
          "defPhys": 0.02,
          "defMag": 0.01,
          "speed": 0.03
        }
      },
      "growthCurve": "早熟：物攻前期爆发",
      "recommendedPointsText": "力·敏；攻击型 力12/灵2/体6/敏8/耐2",
      "recommendedPoints": {
        "str": 12,
        "int": 2,
        "con": 6,
        "agi": 8,
        "end": 2
      },
      "advantage": "物攻成长最高、斩杀强",
      "weakness": "双防最低、持续战弱",
      "carrySkillCount": 5,
      "uniquePassive": {
        "name": "追猎",
        "desc": "攻击气血 <30% 的目标时：本次伤害 +25%。限制·联动：与通用羁绊「追猎本能」（无视目标 20% 防御）分属不同步骤、可叠加",
        "trigger": "攻击气血 <30% 的目标时",
        "effect": "本次伤害 +25%",
        "limits": "与通用羁绊「追猎本能」（无视目标 20% 防御）分属不同步骤、可叠加",
        "occupiesCarrySlot": false,
        "hooks": [
          {
            "hook": "PRE_DAMAGE",
            "when": {
              "expr": "target.hp < target.maxHp * 0.3"
            },
            "oncePer": "turn",
            "priorityClass": "DAMAGE_MOD",
            "ops": [
              {
                "op": "MOD_STAT",
                "stat": "damageBonus",
                "value": 0.25,
                "desc": "攻击气血 <30% 的目标时本次伤害 +25%"
              }
            ]
          }
        ]
      }
    },
    {
      "id": "pet_07",
      "name": "瑶池仙鹤",
      "element": "water",
      "role": "净化辅助",
      "desc": "五行水·净化辅助；基础六维（气血/物攻/法攻/物防/法防/速度）100/6/13/7/12/9；成长曲线：晚成：后期法防与治疗成型；倾向·推荐加点：灵·体；辅助型 力2/灵12/体6/敏8/耐2；优势：法防最高、净化稳；短板：物攻极低、怕物理集火。属性＝基础值 + 品种成长 + 30 点自由加点；成长率分 1–3 级与 4–5 级两段，逐项对基础值乘算并逐回合取整，替代 6.1 统一每级 +3% 口径，不增加 30 点加点点数。特有被动「清唳」自动生效、不可更换、不占 5 个技能槽、不受「1 羁绊 + 1 协战」上限约束。",
      "baseStats": {
        "hp": 100,
        "atkPhys": 6,
        "atkMag": 13,
        "defPhys": 7,
        "defMag": 12,
        "speed": 9
      },
      "growth": {
        "levels_1_3": {
          "hp": 0.03,
          "atkPhys": 0.01,
          "atkMag": 0.02,
          "defPhys": 0.02,
          "defMag": 0.04,
          "speed": 0.03
        },
        "levels_4_5": {
          "hp": 0.05,
          "atkPhys": 0.01,
          "atkMag": 0.04,
          "defPhys": 0.03,
          "defMag": 0.06,
          "speed": 0.03
        }
      },
      "growthCurve": "晚成：后期法防与治疗成型",
      "recommendedPointsText": "灵·体；辅助型 力2/灵12/体6/敏8/耐2",
      "recommendedPoints": {
        "str": 2,
        "int": 12,
        "con": 6,
        "agi": 8,
        "end": 2
      },
      "advantage": "法防最高、净化稳",
      "weakness": "物攻极低、怕物理集火",
      "carrySkillCount": 5,
      "uniquePassive": {
        "name": "清唳",
        "desc": "每 3 回合开始时：清除主人身上 1 个负面状态，每场 2 次。限制·联动：不占行动、不触发法宝；与技能「归元」（清自身）区分",
        "trigger": "每 3 回合开始时",
        "effect": "清除主人身上 1 个负面状态，每场 2 次",
        "limits": "不占行动、不触发法宝；与技能「归元」（清自身）区分",
        "occupiesCarrySlot": false,
        "hooks": [
          {
            "hook": "ON_ROUND_START",
            "when": {
              "expr": "round % 3 == 0"
            },
            "oncePer": "round",
            "priorityClass": "OTHER",
            "ops": [
              {
                "op": "CLEANSE",
                "target": "owner",
                "count": 1,
                "desc": "每 3 回合开始时清除主人身上 1 个负面状态，每场 2 次，不占行动、不触发法宝"
              }
            ]
          }
        ]
      }
    },
    {
      "id": "pet_08",
      "name": "岩甲地灵",
      "element": "earth",
      "role": "嘲讽守护",
      "desc": "五行土·嘲讽守护；基础六维（气血/物攻/法攻/物防/法防/速度）110/9/5/11/9/5；成长曲线：均衡：全期平顺承伤；倾向·推荐加点：体·耐；守护型 力4/灵2/体12/敏2/耐10；优势：嘲讽稳、物理坦、反制低血目标；短板：速度与法攻低。属性＝基础值 + 品种成长 + 30 点自由加点；成长率分 1–3 级与 4–5 级两段，逐项对基础值乘算并逐回合取整，替代 6.1 统一每级 +3% 口径，不增加 30 点加点点数。特有被动「地脉」自动生效、不可更换、不占 5 个技能槽、不受「1 羁绊 + 1 协战」上限约束。",
      "baseStats": {
        "hp": 110,
        "atkPhys": 9,
        "atkMag": 5,
        "defPhys": 11,
        "defMag": 9,
        "speed": 5
      },
      "growth": {
        "levels_1_3": {
          "hp": 0.04,
          "atkPhys": 0.02,
          "atkMag": 0.01,
          "defPhys": 0.04,
          "defMag": 0.03,
          "speed": 0.01
        },
        "levels_4_5": {
          "hp": 0.04,
          "atkPhys": 0.02,
          "atkMag": 0.01,
          "defPhys": 0.04,
          "defMag": 0.03,
          "speed": 0.01
        }
      },
      "growthCurve": "均衡：全期平顺承伤",
      "recommendedPointsText": "体·耐；守护型 力4/灵2/体12/敏2/耐10",
      "recommendedPoints": {
        "str": 4,
        "int": 2,
        "con": 12,
        "agi": 2,
        "end": 10
      },
      "advantage": "嘲讽稳、物理坦、反制低血目标",
      "weakness": "速度与法攻低",
      "carrySkillCount": 5,
      "uniquePassive": {
        "name": "地脉",
        "desc": "自身嘲讽生效期间：受到伤害减伤 20%（独立乘算）。限制·联动：与玄甲小龟「玄甲」同类效果取最高不叠乘；防御解嘲后失效",
        "trigger": "自身嘲讽生效期间",
        "effect": "受到伤害减伤 20%（独立乘算）",
        "limits": "与玄甲小龟「玄甲」同类效果取最高不叠乘；防御解嘲后失效",
        "occupiesCarrySlot": false,
        "hooks": [
          {
            "hook": "PRE_DAMAGE",
            "when": {
              "expr": "has('taunt') == 1"
            },
            "oncePer": "turn",
            "priorityClass": "DAMAGE_MOD",
            "ops": [
              {
                "op": "MOD_STAT",
                "stat": "damageReduction",
                "value": 0.2,
                "independent": true,
                "desc": "自身嘲讽生效期间受到伤害减伤 20%（独立乘算），与玄甲取最高不叠乘"
              }
            ]
          }
        ]
      }
    },
    {
      "id": "pet_09",
      "name": "鎏金剑螳",
      "element": "metal",
      "role": "协战输出",
      "desc": "五行金·协战输出；基础六维（气血/物攻/法攻/物防/法防/速度）96/17/7/8/6/12；成长曲线：晚成：后期物攻与速度同涨；倾向·推荐加点：力·敏；攻击型 力12/灵2/体6/敏8/耐2；优势：物攻高、剑意协战、裂甲增伤；短板：法防低、群攻弱。属性＝基础值 + 品种成长 + 30 点自由加点；成长率分 1–3 级与 4–5 级两段，逐项对基础值乘算并逐回合取整，替代 6.1 统一每级 +3% 口径，不增加 30 点加点点数。特有被动「借剑」自动生效、不可更换、不占 5 个技能槽、不受「1 羁绊 + 1 协战」上限约束。",
      "baseStats": {
        "hp": 96,
        "atkPhys": 17,
        "atkMag": 7,
        "defPhys": 8,
        "defMag": 6,
        "speed": 12
      },
      "growth": {
        "levels_1_3": {
          "hp": 0.02,
          "atkPhys": 0.04,
          "atkMag": 0.02,
          "defPhys": 0.02,
          "defMag": 0.01,
          "speed": 0.03
        },
        "levels_4_5": {
          "hp": 0.04,
          "atkPhys": 0.05,
          "atkMag": 0.02,
          "defPhys": 0.03,
          "defMag": 0.02,
          "speed": 0.04
        }
      },
      "growthCurve": "晚成：后期物攻与速度同涨",
      "recommendedPointsText": "力·敏；攻击型 力12/灵2/体6/敏8/耐2",
      "recommendedPoints": {
        "str": 12,
        "int": 2,
        "con": 6,
        "agi": 8,
        "end": 2
      },
      "advantage": "物攻高、剑意协战、裂甲增伤",
      "weakness": "法防低、群攻弱",
      "carrySkillCount": 5,
      "uniquePassive": {
        "name": "借剑",
        "desc": "主人释放大招后：自身下次攻击伤害 +30%，每场 2 次。限制·联动：与专属羁绊「剑意同鸣」的免费协战斩击分工（一个是行动、一个是增伤）",
        "trigger": "主人释放大招后",
        "effect": "自身下次攻击伤害 +30%，每场 2 次",
        "limits": "与专属羁绊「剑意同鸣」的免费协战斩击分工（一个是行动、一个是增伤）",
        "occupiesCarrySlot": false,
        "hooks": [
          {
            "hook": "ON_ACTION_DONE",
            "when": {
              "expr": "flag('ownerUltimateCast') == 1"
            },
            "oncePer": "round",
            "priorityClass": "DAMAGE_MOD",
            "ops": [
              {
                "op": "MOD_STAT",
                "stat": "damageBonus",
                "value": 0.3,
                "desc": "主人释放大招后自身下次攻击伤害 +30%，每场 2 次"
              }
            ]
          }
        ]
      }
    }
  ],
  "pet-skills": [
    {
      "id": "pet_common_01",
      "name": "灵爪击",
      "side": "pet",
      "elementOrCommon": "common",
      "sectOrElement": "common",
      "type": "普攻",
      "target": "敌单",
      "cost": 0,
      "costType": "spirit",
      "multiplier": 1,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": null,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "100% 对应攻击、必中；无异常附着；所有灵宠默认普攻，行动 +15 RP 照常。",
      "hooks": []
    },
    {
      "id": "pet_common_02",
      "name": "凝神",
      "side": "pet",
      "elementOrCommon": "common",
      "sectOrElement": "common",
      "type": "辅助",
      "target": "自身",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": 2,
      "duration": 2,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "自身状态命中 +15%，持续 2 回合，每场 2 次；提高 4.3 附着掷骰阈值；与装备状态命中副词条相加，仍受 5%~95% 钳制。",
      "hooks": [
        {
          "hook": "ON_ACTION_DONE",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "statusHit",
              "value": 0.15,
              "turns": 2,
              "desc": "自身状态命中 +15%，持续 2 回合"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_common_03",
      "name": "蓄灵",
      "side": "pet",
      "elementOrCommon": "common",
      "sectOrElement": "common",
      "type": "辅助",
      "target": "自身",
      "cost": 0,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": null,
      "perTurnLimit": 1,
      "maxConsecutiveRounds": 2,
      "chargingStacksGain": 2,
      "chargingStacksMax": 3,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "蓄灵质押：以放弃本回合行动换取 +2 层蓄势（上限 3），每回合 1 次、最多连续 2 回合，连续 2 回合后须正常行动 1 回合方可再蓄。① 放弃行动不产行动 RP、不提供防御与守势收益，受击 RP 按 4.6 正常产出；② 蓄势为独立计数，不占灵力槽、不被清浊散清除、每场重置，也不受灵力上限 5 约束；③ 灵爆消耗全部蓄势，每层 +25%（上限 3 层＝225%），无蓄势不可释放；④ 蓄灵回合被控／倒地不影响已获层数，但被控回合不能新质押。",
      "hooks": [
        {
          "hook": "ON_COMMAND",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "SUBSTITUTE_ACTION",
              "action": "skip",
              "desc": "放弃本回合行动，不产行动 RP、不提供防御与守势收益"
            },
            {
              "op": "MOD_STAT",
              "stat": "chargingStacks",
              "value": 2,
              "cap": 3,
              "desc": "+2 层蓄势（上限 3），独立计数、不占灵力槽、不被清浊散清除、每场重置"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_common_04",
      "name": "灵爆",
      "side": "pet",
      "elementOrCommon": "common",
      "sectOrElement": "common",
      "type": "单体",
      "target": "敌单",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 1.5,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": null,
      "requiresChargingStacks": true,
      "chargeBonusPerStack": 0.25,
      "maxMultiplier": 2.25,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "基础 150% 对应攻击 + 消耗全部蓄势，每层蓄势 +25%（1/2/3 层＝175%/200%/225%）；无蓄势不可释放；每层伤害按 4.3 完整结算、暴击另判，与五行克制乘算。",
      "hooks": [
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "attr('chargingStacks') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "damageBonus",
              "expr": "attr('chargingStacks') * 0.25",
              "desc": "每层蓄势 +25%（1/2/3 层＝175%/200%/225%）"
            },
            {
              "op": "MOD_STAT",
              "stat": "chargingStacks",
              "value": 0,
              "desc": "消耗全部蓄势"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_common_05",
      "name": "易行",
      "side": "pet",
      "elementOrCommon": "common",
      "sectOrElement": "common",
      "type": "辅助",
      "target": "自身",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": 2,
      "duration": 2,
      "elementChoices": [
        "metal",
        "wood",
        "water",
        "fire",
        "earth"
      ],
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "五行易行：施放时指定金/木/水/火/土之一，自身战斗五行临时变更，持续 2 回合、每场 2 次。① 攻防两端均以当前战斗五行判定 4.3 五行修正（克制 1.25／被克 0.8），日志须公示「原五行→新五行」；② 只改克制判定，不改变技能附着的异常类型、不改变品种五行，因此不影响 B.2 羁绊激活与推荐加点；③ 多只灵宠各自独立易行，同类效果不叠乘；④ 生成端「五行混编约束」只约束战前阵容，玩家战斗中易行不受该约束。",
      "hooks": [
        {
          "hook": "ON_ACTION_DONE",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "TRANSFORM_ELEMENT",
              "target": "self",
              "turns": 2,
              "choices": [
                "metal",
                "wood",
                "water",
                "fire",
                "earth"
              ],
              "desc": "临时变更自身战斗五行，只改 4.3 克制判定，不改异常类型与品种五行；日志公示「原五行→新五行」"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_common_06",
      "name": "归元",
      "side": "pet",
      "elementOrCommon": "common",
      "sectOrElement": "common",
      "type": "辅助",
      "target": "自身",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": 1,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "清除自身 1 个负面状态（不含倒地／灵契断绝），每场 1 次；与清浊散同类效果不叠乘、按 3.4 编组序号取先。",
      "hooks": [
        {
          "hook": "ON_ACTION_DONE",
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "CLEANSE",
              "target": "self",
              "count": 1,
              "exclude": [
                "downed",
                "severed"
              ],
              "desc": "清除自身 1 个负面状态（不含倒地／灵契断绝）"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_common_07",
      "name": "护主",
      "side": "pet",
      "elementOrCommon": "common",
      "sectOrElement": "common",
      "type": "辅助",
      "target": "主人",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": null,
      "perTurnLimit": 1,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "本回合替主人承担下一次单体攻击 50% 伤害，每回合 1 次；承担部分照常产主人受击 RP；与魂链共损协战并存时按 3.4 优先级判定、同类取最高。",
      "hooks": [
        {
          "hook": "PRE_DAMAGE",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "LIFELINK",
              "target": "owner",
              "share": 0.5,
              "desc": "替主人承担下一次单体攻击 50% 伤害；承担部分照常产主人受击 RP"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_common_08",
      "name": "灵契标记",
      "side": "pet",
      "elementOrCommon": "common",
      "sectOrElement": "common",
      "type": "辅助",
      "target": "敌单",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": null,
      "duration": 2,
      "maxTargetsPerBattle": 2,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "标记目标，持续 2 回合，主人对该目标伤害 +10%；同名标记不叠乘、每场最多 2 个目标；与剑意、思潮侵蚀独立结算。",
      "hooks": [
        {
          "hook": "ON_ACTION_DONE",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_MARK",
              "markId": "spiritContractMark",
              "stacks": 1,
              "turns": 2,
              "ownerDamageBonus": 0.1,
              "desc": "主人对该目标伤害 +10%；同名标记不叠乘、每场最多 2 个目标；与剑意、思潮侵蚀独立结算"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_common_09",
      "name": "疾行",
      "side": "pet",
      "elementOrCommon": "common",
      "sectOrElement": "common",
      "type": "辅助",
      "target": "自身",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": null,
      "duration": 1,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "自身速度 +20%，持续 1 回合；影响 4.1 行动序列；不改变「先后手仅影响初始状态」口径。",
      "hooks": [
        {
          "hook": "BUILD_ACTION_QUEUE",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "speedBonus",
              "value": 0.2,
              "turns": 1,
              "desc": "自身速度 +20%，持续 1 回合，影响 4.1 行动序列"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_common_10",
      "name": "灵光护体",
      "side": "pet",
      "elementOrCommon": "common",
      "sectOrElement": "common",
      "type": "辅助",
      "target": "自身",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": "shield",
      "perBattleLimit": 2,
      "duration": 2,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "护盾＝最大气血 15% × 治疗系数，持续 2 回合，每场 2 次；按 4.4 护盾规则：等额吸收、吸收部分不产 RP、打破触发一次。",
      "hooks": [
        {
          "hook": "APPLY_SHIELD",
          "oncePer": "battle",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "SHIELD",
              "statusId": "shield",
              "valuePctMaxHp": 0.15,
              "healCoeffScale": true,
              "turns": 2,
              "desc": "护盾＝最大气血 15% × 治疗系数，持续 2 回合；等额吸收、吸收部分不产 RP、打破触发一次"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_metal_01",
      "name": "锐爪",
      "side": "pet",
      "elementOrCommon": "metal",
      "sectOrElement": "metal",
      "type": "普攻",
      "target": "敌单",
      "cost": 0,
      "costType": "spirit",
      "multiplier": 1,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": null,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "100% 物攻、必中；无异常附着；金系默认物攻。",
      "hooks": []
    },
    {
      "id": "pet_metal_02",
      "name": "裂甲爪",
      "side": "pet",
      "elementOrCommon": "metal",
      "sectOrElement": "metal",
      "type": "单体",
      "target": "敌单",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 1.6,
      "hits": 1,
      "statusChance": 1,
      "attachStatus": "armorBreak",
      "perBattleLimit": null,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "160% 物攻 +1 层裂甲；裂甲每层双防 −10%、上限 3 层、每层 2 回合（4.4）。",
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "armorBreak",
              "stacks": 1,
              "turns": 2,
              "chance": 1,
              "desc": "+1 层裂甲：每层双防 −10%、上限 3 层、每层 2 回合"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_metal_03",
      "name": "剑影连斩",
      "side": "pet",
      "elementOrCommon": "metal",
      "sectOrElement": "metal",
      "type": "单体",
      "target": "敌单",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 0.9,
      "hits": 2,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": null,
      "secondHitBonusIfStatus": "armorBreak",
      "secondHitBonus": 0.15,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "2 段各 90% 物攻；第二段对有裂甲目标 +15% 伤害；每段独立判命中／闪避／暴击；反噬链深度按 4.3（≤2）。",
      "hooks": [
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "stacks('armorBreak') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "damageBonus",
              "value": 0.15,
              "desc": "第二段对有裂甲目标 +15% 伤害"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_metal_04",
      "name": "破军裁决",
      "side": "pet",
      "elementOrCommon": "metal",
      "sectOrElement": "metal",
      "type": "单体",
      "target": "敌单",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 2,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": null,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "200% 物攻；目标已有裂甲 ≥2 层时伤害 +25%（不消耗层）；增伤与裂甲减防分属不同结算步骤、可叠加；高倍率单体克制低防目标。",
      "hooks": [
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "stacks('armorBreak') >= 2"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "damageBonus",
              "value": 0.25,
              "desc": "目标已有裂甲 ≥2 层时伤害 +25%（不消耗层）"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_metal_05",
      "name": "金锋阵",
      "side": "pet",
      "elementOrCommon": "metal",
      "sectOrElement": "metal",
      "type": "群攻",
      "target": "敌全体",
      "cost": 3,
      "costType": "spirit",
      "multiplier": 0.9,
      "hits": 1,
      "statusChance": 1,
      "attachStatus": "armorBreak",
      "perBattleLimit": null,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "90% 物攻全体 +1 层裂甲；群体附着按 4.3 逐目标掷骰；与青藤「春风化雨」的再叠规则独立。",
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "armorBreak",
              "stacks": 1,
              "turns": 2,
              "chance": 1,
              "desc": "全体 +1 层裂甲，逐目标按 4.3 附着掷骰"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_metal_06",
      "name": "守锐",
      "side": "pet",
      "elementOrCommon": "metal",
      "sectOrElement": "metal",
      "type": "被动",
      "target": "自身",
      "cost": 0,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": null,
      "isPassive": true,
      "activeCast": false,
      "occupiesCarrySlot": true,
      "desc": "占技能槽、战斗中常驻生效、不主动释放：怒气共生充能效率 +20%（主人获 RP 时灵宠同步量 30%→36%）；仅在选择「怒气共生」协战时生效；不改变主人 RP 产出与 200 上限。",
      "hooks": [
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "flag('coop_nuqiGongsheng') == 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "rpSyncRatio",
              "value": 0.36,
              "desc": "怒气共生同步量 30%→36%（充能效率 +20%）"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_metal_07",
      "name": "反射壁",
      "side": "pet",
      "elementOrCommon": "metal",
      "sectOrElement": "metal",
      "type": "辅助",
      "target": "自身",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": null,
      "duration": 2,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "受击时反弹 30% 伤害，持续 2 回合；标记 isReflect=true，深度 ≤2、第 2 层概率与倍率减半（4.3）；反弹不触发法宝；控制类不可由反噬附着。",
      "hooks": [
        {
          "hook": "ON_REFLECT",
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "REFLECT",
              "ratio": 0.3,
              "desc": "受击时反弹 30% 伤害；isReflect=true，深度 ≤2、第 2 层概率与倍率减半；反弹不触发法宝"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_metal_08",
      "name": "破甲嚎",
      "side": "pet",
      "elementOrCommon": "metal",
      "sectOrElement": "metal",
      "type": "控制",
      "target": "敌单",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 1,
      "attachStatus": "armorBreak",
      "perBattleLimit": null,
      "hitCheck": true,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "带命中判定，为目标附加 2 层裂甲；附着走 4.3 阈值（钳制 5%~95%）；不附加眩晕／冰封。",
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "STACK_STATUS",
              "statusId": "armorBreak",
              "stacks": 2,
              "turns": 2,
              "chance": 1,
              "desc": "附加 2 层裂甲；附着走 4.3 阈值（钳制 5%~95%）；不附加眩晕／冰封"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_water_01",
      "name": "澜击",
      "side": "pet",
      "elementOrCommon": "water",
      "sectOrElement": "water",
      "type": "普攻",
      "target": "敌单",
      "cost": 0,
      "costType": "spirit",
      "multiplier": 1,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": null,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "100% 法攻、必中；无异常附着；水系默认法攻。",
      "hooks": []
    },
    {
      "id": "pet_water_02",
      "name": "寒潮刺",
      "side": "pet",
      "elementOrCommon": "water",
      "sectOrElement": "water",
      "type": "单体",
      "target": "敌单",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 1.5,
      "hits": 1,
      "statusChance": 1,
      "attachStatus": "frost",
      "perBattleLimit": null,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "150% 法攻 +1 层寒霜；寒霜每层速度 −8%、上限 3 层；≥2 层的冰封转化按 4.4 掷骰。",
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "frost",
              "stacks": 1,
              "chance": 1,
              "desc": "+1 层寒霜：每层速度 −8%、上限 3 层；≥2 层 65% 转冰封"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_water_03",
      "name": "冰牢",
      "side": "pet",
      "elementOrCommon": "water",
      "sectOrElement": "water",
      "type": "控制",
      "target": "敌单",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 1,
      "hits": 1,
      "statusChance": 1,
      "attachStatus": "freeze",
      "perBattleLimit": 1,
      "hitCheck": true,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "带命中判定，100% 法攻 + 冰封 1 回合，每场 1 次；冰封跳过行动、受伤 −80%；结束保留 1 层寒霜（法宝冰封除外）。",
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "freeze",
              "stacks": 1,
              "turns": 1,
              "chance": 1,
              "desc": "冰封 1 回合：跳过行动、受伤 −80%；结束保留 1 层寒霜（法宝冰封除外）"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_water_04",
      "name": "沧浪涌",
      "side": "pet",
      "elementOrCommon": "water",
      "sectOrElement": "water",
      "type": "群攻",
      "target": "敌全体",
      "cost": 3,
      "costType": "spirit",
      "multiplier": 0.9,
      "hits": 1,
      "statusChance": 1,
      "attachStatus": "frost",
      "perBattleLimit": null,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "90% 法攻全体 +1 层寒霜；逐目标掷骰；元素反应按 4.3 固定顺序判定、每目标每回合最多 1 次。",
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "frost",
              "stacks": 1,
              "chance": 1,
              "desc": "全体 +1 层寒霜，逐目标掷骰；元素反应按 4.3 固定顺序判定"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_water_05",
      "name": "双潮叠",
      "side": "pet",
      "elementOrCommon": "water",
      "sectOrElement": "water",
      "type": "单体",
      "target": "敌单",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 1.3,
      "hits": 1,
      "statusChance": 1,
      "attachStatus": "frost",
      "perBattleLimit": null,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "130% 法攻 +2 层寒霜；寒霜上限 3 层；达 2 层的冰封转化掷骰在反应结算后。",
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "STACK_STATUS",
              "statusId": "frost",
              "stacks": 2,
              "chance": 1,
              "desc": "+2 层寒霜，上限 3 层；冰封转化掷骰在反应结算后"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_water_06",
      "name": "蚀念波",
      "side": "pet",
      "elementOrCommon": "water",
      "sectOrElement": "water",
      "type": "单体",
      "target": "敌单",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 1.2,
      "hits": 1,
      "statusChance": 1,
      "attachStatus": "thoughtErosion",
      "perBattleLimit": null,
      "hitCheck": true,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "带命中判定，120% 法攻 +1 层思潮侵蚀；思潮侵蚀状态抵抗 −5%/层、上限 3 层、2 回合；与沧澜人物被动同源、同类不叠乘。",
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "thoughtErosion",
              "stacks": 1,
              "turns": 2,
              "chance": 1,
              "desc": "+1 层思潮侵蚀：状态抵抗 −5%/层、上限 3 层、2 回合；同源同类不叠乘"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_water_07",
      "name": "水镜",
      "side": "pet",
      "elementOrCommon": "water",
      "sectOrElement": "water",
      "type": "被动",
      "target": "自身",
      "cost": 0,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": null,
      "isPassive": true,
      "activeCast": false,
      "occupiesCarrySlot": true,
      "desc": "占技能槽、战斗中常驻生效、不主动释放：自身状态抵抗 +10%；作用于 4.3 附着阈值，最终仍钳制 5%~95%；与装备状态抵抗副词条相加。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "MOD_STAT",
              "target": "self",
              "stat": "statusResist",
              "value": 0.1,
              "desc": "自身状态抵抗 +10%，最终附着阈值钳制 5%~95%"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_water_08",
      "name": "冰棱甲",
      "side": "pet",
      "elementOrCommon": "water",
      "sectOrElement": "water",
      "type": "辅助",
      "target": "自身",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": "shield",
      "perBattleLimit": 2,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "护盾＝最大气血 15% × 治疗系数，每场 2 次；被打破时对攻击者附 1 层寒霜；护盾按 4.4，附着走反噬链、固定 1 层。",
      "hooks": [
        {
          "hook": "APPLY_SHIELD",
          "oncePer": "battle",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "SHIELD",
              "statusId": "shield",
              "valuePctMaxHp": 0.15,
              "healCoeffScale": true,
              "desc": "护盾＝最大气血 15% × 治疗系数"
            }
          ]
        },
        {
          "hook": "ON_REFLECT",
          "when": {
            "expr": "flag('shieldBroken') == 1"
          },
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "target": "attacker",
              "statusId": "frost",
              "stacks": 1,
              "chance": 1,
              "desc": "护盾被打破时对攻击者附 1 层寒霜，走反噬链、固定 1 层"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_wood_01",
      "name": "藤击",
      "side": "pet",
      "elementOrCommon": "wood",
      "sectOrElement": "wood",
      "type": "普攻",
      "target": "敌单",
      "cost": 0,
      "costType": "spirit",
      "multiplier": 1,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": null,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "100% 法攻、必中；无异常附着；木系默认法攻。",
      "hooks": []
    },
    {
      "id": "pet_wood_02",
      "name": "毒藤鞭",
      "side": "pet",
      "elementOrCommon": "wood",
      "sectOrElement": "wood",
      "type": "单体",
      "target": "敌单",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 1.5,
      "hits": 1,
      "statusChance": 1,
      "attachStatus": "vinePoison",
      "perBattleLimit": null,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "150% 法攻 +1 层藤毒；藤毒每层每回合损失最大气血 8% 法伤、上限 3 层、每层独立 3 回合（4.4）。",
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "vinePoison",
              "stacks": 1,
              "turns": 3,
              "chance": 1,
              "desc": "+1 层藤毒：每层每回合损失最大气血 8% 法伤、上限 3 层、每层独立 3 回合"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_wood_03",
      "name": "回春露",
      "side": "pet",
      "elementOrCommon": "wood",
      "sectOrElement": "wood",
      "type": "辅助",
      "target": "友单",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": null,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "治疗＝法攻 ×180% × 治疗系数，不扶起倒地；与人物「回春术」同口径；治疗系数 1 + 灵 ×0.02。",
      "hooks": [
        {
          "hook": "ON_ACTION_DONE",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "HEAL",
              "target": "allySingle",
              "formula": "atkMag * 1.8 * healCoeff",
              "reviveDowned": false,
              "desc": "治疗＝法攻 ×180% × 治疗系数，不扶起倒地"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_wood_04",
      "name": "春风拂",
      "side": "pet",
      "elementOrCommon": "wood",
      "sectOrElement": "wood",
      "type": "群攻",
      "target": "敌全体",
      "cost": 3,
      "costType": "spirit",
      "multiplier": 0.9,
      "hits": 1,
      "statusChance": 1,
      "attachStatus": "vinePoison",
      "perBattleLimit": null,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "90% 法攻全体 +1 层藤毒；已有藤毒者 50% 概率再叠 1 层；群体附着逐目标掷骰；藤毒上限仍为 3 层。",
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "vinePoison",
              "stacks": 1,
              "turns": 3,
              "chance": 1,
              "desc": "全体 +1 层藤毒，逐目标掷骰"
            },
            {
              "op": "STACK_STATUS",
              "statusId": "vinePoison",
              "stacks": 1,
              "turns": 3,
              "chance": 0.5,
              "desc": "已有藤毒者 50% 概率再叠 1 层，上限 3 层"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_wood_05",
      "name": "寄生根",
      "side": "pet",
      "elementOrCommon": "wood",
      "sectOrElement": "wood",
      "type": "辅助",
      "target": "敌单",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 1,
      "attachStatus": "vinePoison",
      "perBattleLimit": 2,
      "hitCheck": true,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "带命中判定，每场 2 次，为目标叠加 2 层藤毒；与毒藤鞭共享藤毒层数上限，不另起新状态。",
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "STACK_STATUS",
              "statusId": "vinePoison",
              "stacks": 2,
              "turns": 3,
              "chance": 1,
              "desc": "叠加 2 层藤毒，与毒藤鞭共享层数上限"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_wood_06",
      "name": "万木回春",
      "side": "pet",
      "elementOrCommon": "wood",
      "sectOrElement": "wood",
      "type": "群攻",
      "target": "友全体",
      "cost": 3,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": null,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "全体治疗＝法攻 ×90% × 治疗系数，不扶起倒地；与人物「万木复苏」区别：灵宠版无 RP 消耗、无溢出加成。",
      "hooks": [
        {
          "hook": "ON_ACTION_DONE",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "HEAL",
              "target": "allyAll",
              "formula": "atkMag * 0.9 * healCoeff",
              "reviveDowned": false,
              "desc": "全体治疗＝法攻 ×90% × 治疗系数，不扶起倒地；无 RP 消耗、无溢出加成"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_wood_07",
      "name": "清蕙",
      "side": "pet",
      "elementOrCommon": "wood",
      "sectOrElement": "wood",
      "type": "被动",
      "target": "自身",
      "cost": 0,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": null,
      "isPassive": true,
      "activeCast": false,
      "occupiesCarrySlot": true,
      "desc": "占技能槽、战斗中常驻生效、不主动释放：自身被治疗时回复量 +10%；在治疗系数乘算之后生效；与捣药玉兔特有被动「捣药」（治疗他人额外）不重复。",
      "hooks": [
        {
          "hook": "ON_ACTION_DONE",
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "MOD_STAT",
              "target": "self",
              "stat": "healReceivedBonus",
              "value": 0.1,
              "desc": "自身被治疗时回复量 +10%，在治疗系数乘算之后生效"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_wood_08",
      "name": "荆棘甲",
      "side": "pet",
      "elementOrCommon": "wood",
      "sectOrElement": "wood",
      "type": "辅助",
      "target": "自身",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 1,
      "attachStatus": "vinePoison",
      "perBattleLimit": null,
      "perTurnLimit": 1,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "每回合 1 次，受击时对攻击者附 1 层藤毒；走 4.3 反噬链；异常固定 1 层且受原层数上限约束。",
      "hooks": [
        {
          "hook": "ON_REFLECT",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "target": "attacker",
              "statusId": "vinePoison",
              "stacks": 1,
              "turns": 3,
              "chance": 1,
              "desc": "受击时对攻击者附 1 层藤毒；走 4.3 反噬链、固定 1 层"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_fire_01",
      "name": "焰爪",
      "side": "pet",
      "elementOrCommon": "fire",
      "sectOrElement": "fire",
      "type": "普攻",
      "target": "敌单",
      "cost": 0,
      "costType": "spirit",
      "multiplier": 1,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": null,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "100% 物攻、必中；无异常附着；火系普攻默认物攻。",
      "hooks": []
    },
    {
      "id": "pet_fire_02",
      "name": "炎弹",
      "side": "pet",
      "elementOrCommon": "fire",
      "sectOrElement": "fire",
      "type": "单体",
      "target": "敌单",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 1.6,
      "hits": 1,
      "statusChance": 1,
      "attachStatus": "burn",
      "perBattleLimit": null,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "160% 法攻 + 灼烧；灼烧每回合损失最大气血 8% 物伤、3 回合可刷新、受暴击直伤 +20%（4.4）。",
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "burn",
              "stacks": 1,
              "turns": 3,
              "chance": 1,
              "desc": "附加灼烧：每回合损失最大气血 8% 物伤、3 回合可刷新、受暴击直伤 +20%"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_fire_03",
      "name": "烈焰风暴",
      "side": "pet",
      "elementOrCommon": "fire",
      "sectOrElement": "fire",
      "type": "群攻",
      "target": "敌全体",
      "cost": 3,
      "costType": "spirit",
      "multiplier": 0.95,
      "hits": 1,
      "statusChance": 1,
      "attachStatus": "burn",
      "perBattleLimit": null,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "95% 法攻全体 + 灼烧；逐目标掷骰；灼烧 DOT 不受五行／浮动／暴击、不产受击 RP。",
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "burn",
              "stacks": 1,
              "turns": 3,
              "chance": 1,
              "desc": "全体 + 灼烧，逐目标掷骰；DOT 不受五行／浮动／暴击、不产受击 RP"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_fire_04",
      "name": "双焰斩",
      "side": "pet",
      "elementOrCommon": "fire",
      "sectOrElement": "fire",
      "type": "单体",
      "target": "敌单",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 0.85,
      "hits": 2,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": null,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "2 段各 85% 物攻，每段独立判暴击；暴击按 5%/×1.5；人物「连续攻击叠暴击」为门派被动，灵宠双段不叠。",
      "hooks": [
        {
          "hook": "CALC_DAMAGE",
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "critRate",
              "value": 0.05,
              "desc": "每段独立判暴击（5%/×1.5）；灵宠双段不叠人物连续攻击暴击"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_fire_05",
      "name": "焚心",
      "side": "pet",
      "elementOrCommon": "fire",
      "sectOrElement": "fire",
      "type": "辅助",
      "target": "自身",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": 2,
      "duration": 2,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "每场 2 次，自身物攻 +20%、2 回合；自损最大气血 10%（最低保留 1 点）；自损不致死、不产受击 RP、不触发法宝与反噬。",
      "hooks": [
        {
          "hook": "ON_ACTION_DONE",
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "atkPhysBonus",
              "value": 0.2,
              "turns": 2,
              "desc": "自身物攻 +20%、2 回合"
            },
            {
              "op": "TRUE_DAMAGE",
              "target": "self",
              "valuePctMaxHp": 0.1,
              "minHp": 1,
              "desc": "自损最大气血 10%（最低保留 1 点）；护盾不拦、不产受击 RP、不触发法宝与反噬"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_fire_06",
      "name": "余烬",
      "side": "pet",
      "elementOrCommon": "fire",
      "sectOrElement": "fire",
      "type": "被动",
      "target": "自身",
      "cost": 0,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": null,
      "isPassive": true,
      "activeCast": false,
      "occupiesCarrySlot": true,
      "desc": "占技能槽、战斗中常驻生效、不主动释放：自身攻击灼烧目标时伤害 +12%；与赤焰灵狐特有被动「狐火」（暴击附灼烧）分工；灼烧 DOT 不受此加成。",
      "hooks": [
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "has('burn') == 1"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "damageBonus",
              "value": 0.12,
              "desc": "攻击灼烧目标时伤害 +12%；灼烧 DOT 不受此加成"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_fire_07",
      "name": "炽燃阵",
      "side": "pet",
      "elementOrCommon": "fire",
      "sectOrElement": "fire",
      "type": "群攻",
      "target": "敌全体",
      "cost": 3,
      "costType": "spirit",
      "multiplier": 0.85,
      "hits": 1,
      "statusChance": 1,
      "attachStatus": "burn",
      "perBattleLimit": null,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "85% 法攻全体 + 灼烧；对已灼烧目标伤害 +10%；与「烈焰风暴」区别在已灼烧压制；元素反应优先于本技能增伤结算。",
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "burn",
              "stacks": 1,
              "turns": 3,
              "chance": 1,
              "desc": "全体 + 灼烧"
            }
          ]
        },
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "has('burn') == 1"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "damageBonus",
              "value": 0.1,
              "desc": "对已灼烧目标伤害 +10%；元素反应优先于本技能增伤结算"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_fire_08",
      "name": "火盾",
      "side": "pet",
      "elementOrCommon": "fire",
      "sectOrElement": "fire",
      "type": "辅助",
      "target": "自身",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": "shield",
      "perBattleLimit": 2,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "护盾＝最大气血 15% × 治疗系数，每场 2 次；被打破时对攻击者附灼烧；走反噬链、固定 1 层；灼烧按 4.4 结算。",
      "hooks": [
        {
          "hook": "APPLY_SHIELD",
          "oncePer": "battle",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "SHIELD",
              "statusId": "shield",
              "valuePctMaxHp": 0.15,
              "healCoeffScale": true,
              "desc": "护盾＝最大气血 15% × 治疗系数"
            }
          ]
        },
        {
          "hook": "ON_REFLECT",
          "when": {
            "expr": "flag('shieldBroken') == 1"
          },
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "target": "attacker",
              "statusId": "burn",
              "stacks": 1,
              "turns": 3,
              "chance": 1,
              "desc": "护盾被打破时对攻击者附灼烧，走反噬链、固定 1 层"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_earth_01",
      "name": "岩击",
      "side": "pet",
      "elementOrCommon": "earth",
      "sectOrElement": "earth",
      "type": "普攻",
      "target": "敌单",
      "cost": 0,
      "costType": "spirit",
      "multiplier": 1,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": null,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "100% 物攻、必中；无异常附着；土系默认物攻。",
      "hooks": []
    },
    {
      "id": "pet_earth_02",
      "name": "碎岩击",
      "side": "pet",
      "elementOrCommon": "earth",
      "sectOrElement": "earth",
      "type": "单体",
      "target": "敌单",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 1.5,
      "hits": 1,
      "statusChance": 1,
      "attachStatus": "rockPress",
      "perBattleLimit": null,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "150% 物攻 + 岩压；岩压伤害 −15%、2 回合可刷新（4.4）。",
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "rockPress",
              "stacks": 1,
              "turns": 2,
              "chance": 1,
              "desc": "岩压：伤害 −15%、2 回合可刷新"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_earth_03",
      "name": "地动",
      "side": "pet",
      "elementOrCommon": "earth",
      "sectOrElement": "earth",
      "type": "群攻",
      "target": "敌全体",
      "cost": 3,
      "costType": "spirit",
      "multiplier": 0.9,
      "hits": 1,
      "statusChance": 1,
      "attachStatus": "rockPress",
      "perBattleLimit": null,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "90% 物攻全体 + 岩压；逐目标掷骰；岩压可刷新、不叠层。",
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "rockPress",
              "stacks": 1,
              "turns": 2,
              "chance": 1,
              "desc": "全体 + 岩压，逐目标掷骰；可刷新、不叠层"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_earth_04",
      "name": "嘲讽吼",
      "side": "pet",
      "elementOrCommon": "earth",
      "sectOrElement": "earth",
      "type": "控制",
      "target": "敌全体",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 1,
      "attachStatus": "taunt",
      "perBattleLimit": 1,
      "hitCheck": true,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "敌方全体嘲讽 1 回合，每场 1 次；嘲讽强制以最高伤害倍数的单体技能锁定该灵宠、防御可解；与人物「狮子吼」（单体 2 回合）区分。",
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "TAUNT",
              "statusId": "taunt",
              "stacks": 1,
              "turns": 1,
              "chance": 1,
              "desc": "敌方全体嘲讽 1 回合；防御可解嘲（仅免目标锁定）"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_earth_05",
      "name": "磐石甲",
      "side": "pet",
      "elementOrCommon": "earth",
      "sectOrElement": "earth",
      "type": "辅助",
      "target": "自身",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": "shield",
      "perBattleLimit": 2,
      "duration": 3,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "护盾＝最大气血 20% × 治疗系数，持续 3 回合，每场 2 次；按 4.4 护盾规则结算。",
      "hooks": [
        {
          "hook": "APPLY_SHIELD",
          "oncePer": "battle",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "SHIELD",
              "statusId": "shield",
              "valuePctMaxHp": 0.2,
              "healCoeffScale": true,
              "turns": 3,
              "desc": "护盾＝最大气血 20% × 治疗系数，持续 3 回合"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_earth_06",
      "name": "陷地",
      "side": "pet",
      "elementOrCommon": "earth",
      "sectOrElement": "earth",
      "type": "控制",
      "target": "敌单",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 1,
      "attachStatus": "rockPress",
      "perBattleLimit": null,
      "hitCheck": true,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "带命中判定，目标附加岩压并延长至 3 回合；岩压可刷新、不叠层；伤害 −15% 按 4.4 单一状态结算。",
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "REFRESH_STATUS",
              "statusId": "rockPress",
              "stacks": 1,
              "turns": 3,
              "chance": 1,
              "desc": "附加岩压并延长至 3 回合；可刷新、不叠层"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_earth_07",
      "name": "厚土",
      "side": "pet",
      "elementOrCommon": "earth",
      "sectOrElement": "earth",
      "type": "被动",
      "target": "自身",
      "cost": 0,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 0,
      "attachStatus": null,
      "perBattleLimit": null,
      "isPassive": true,
      "activeCast": false,
      "occupiesCarrySlot": true,
      "desc": "占技能槽、战斗中常驻生效、不主动释放：自身受到 DOT（藤毒／灼烧）伤害时减伤 30%；DOT 仍受守势与伤害下限 1 约束；与玄甲小龟「玄甲」（气血 >50% 减伤）分工。",
      "hooks": [
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "flag('isDot') == 1"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "dotDamageReduction",
              "value": 0.3,
              "desc": "受到 DOT（藤毒／灼烧）伤害时减伤 30%"
            }
          ]
        }
      ]
    },
    {
      "id": "pet_earth_08",
      "name": "岩刺",
      "side": "pet",
      "elementOrCommon": "earth",
      "sectOrElement": "earth",
      "type": "辅助",
      "target": "自身",
      "cost": 2,
      "costType": "spirit",
      "multiplier": 0,
      "hits": 1,
      "statusChance": 1,
      "attachStatus": "rockPress",
      "perBattleLimit": null,
      "perTurnLimit": 1,
      "isPassive": false,
      "activeCast": true,
      "occupiesCarrySlot": true,
      "desc": "每回合 1 次，受击时对攻击者附加岩压；走 4.3 反噬链；岩压按 4.4 单次附着、2 回合可刷新。",
      "hooks": [
        {
          "hook": "ON_REFLECT",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "target": "attacker",
              "statusId": "rockPress",
              "stacks": 1,
              "turns": 2,
              "chance": 1,
              "desc": "受击时对攻击者附加岩压；走 4.3 反噬链、2 回合可刷新"
            }
          ]
        }
      ]
    }
  ],
  "bonds": [
    {
      "id": "bond_01",
      "name": "剑意同鸣",
      "type": "专属",
      "isExclusive": true,
      "petId": "pet_09",
      "petName": "鎏金剑螳",
      "petElement": "metal",
      "sectId": "lingxiao",
      "sectName": "凌霄剑宗",
      "subSectElement": "metal",
      "activationCondition": {
        "petId": "pet_09",
        "petElement": "metal",
        "subSectElement": "metal",
        "subSectIds": [
          "lingxiao"
        ],
        "text": "灵宠品种为鎏金剑螳（金）且角色副修门派五行为金（凌霄剑宗）时自动生效；门派不匹配则不生效；专属与通用同类时专属优先、通用不生效；每宠最多 1 专属羁绊 + 1 套协战体系，道韵不受此上限约束。"
      },
      "priority": "EXCLUSIVE",
      "priorityClass": "OTHER",
      "desc": "主人每次叠加剑意层数时，灵宠同步获得 1 层剑意；灵宠攻击会消耗自身剑意提升伤害。主人释放大招时，灵宠立即对同一目标触发一次免费协战斩击，不占用灵宠本回合行动。【生效条件】灵宠品种为鎏金剑螳（金）且角色副修门派五行为金（凌霄剑宗）时自动生效；门派不匹配则不生效；专属与通用同类时专属优先、通用不生效；每宠最多 1 专属羁绊 + 1 套协战体系，道韵不受此上限约束。",
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "flag('ownerJianyiStack') == 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_MARK",
              "markId": "jianyi",
              "stacks": 1,
              "desc": "主人每次叠加剑意层数时，灵宠同步获得 1 层剑意",
              "target": "self"
            }
          ]
        },
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "attr('jianyi') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "damageBonus",
              "expr": "attr('jianyi') * 0.05",
              "consumeMark": "jianyi",
              "desc": "灵宠攻击消耗自身剑意提升伤害（每层剑意 +5%）"
            }
          ]
        },
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "flag('ownerUltimateCast') == 1"
          },
          "oncePer": "round",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "FREE_ATTACK",
              "target": "ownerTarget",
              "consumeAction": false,
              "desc": "主人释放大招时，灵宠立即对同一目标触发一次免费协战斩击，不占用灵宠本回合行动"
            }
          ]
        }
      ],
      "priorityText": "专属优先（专属羁绊 > 通用羁绊；同时满足时通用不生效）",
      "limits": "每只灵宠最多同时生效 1 个专属羁绊 + 1 套协战体系；超出部分配队界面置灰、不生效且不报错；效果触发优先级 DEFENSE_IMMUNE(3) > SHIELD(2) > DAMAGE_MOD(1) > OTHER(0)，同级按编组序号升序，每类每目标每时点最多触发 1 次。"
    },
    {
      "id": "bond_02",
      "name": "藤萝共生",
      "type": "专属",
      "isExclusive": true,
      "petId": "pet_02",
      "petName": "捣药玉兔",
      "petElement": "wood",
      "sectId": "qingteng",
      "sectName": "青藤仙谷",
      "subSectElement": "wood",
      "activationCondition": {
        "petId": "pet_02",
        "petElement": "wood",
        "subSectElement": "wood",
        "subSectIds": [
          "qingteng"
        ],
        "text": "灵宠品种为捣药玉兔（木）且角色副修门派五行为木（青藤仙谷）时自动生效；门派不匹配则不生效；专属与通用同类时专属优先、通用不生效；每宠最多 1 专属羁绊 + 1 套协战体系。"
      },
      "priority": "EXCLUSIVE",
      "priorityClass": "OTHER",
      "desc": "主人施加的藤毒同步复制 1 层到灵宠的攻击目标；灵宠受击时，主人自动转移自身 10% 当前气血为灵宠承伤（每回合最多 1 次）；主人释放治疗技能时，灵宠同步获得等量治疗。【生效条件】灵宠品种为捣药玉兔（木）且角色副修门派五行为木（青藤仙谷）时自动生效；门派不匹配则不生效；专属与通用同类时专属优先、通用不生效；每宠最多 1 专属羁绊 + 1 套协战体系。",
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "flag('ownerVinePoisonAttached') == 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "vinePoison",
              "stacks": 1,
              "turns": 3,
              "desc": "主人施加的藤毒同步复制 1 层到灵宠的攻击目标"
            }
          ]
        },
        {
          "hook": "PRE_DAMAGE",
          "oncePer": "turn",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "LIFELINK",
              "target": "pet",
              "shareCurrentHp": 0.1,
              "desc": "灵宠受击时，主人自动转移自身 10% 当前气血为灵宠承伤（每回合最多 1 次）"
            }
          ]
        },
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "flag('ownerHealCast') == 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "HEAL",
              "target": "pet",
              "amount": "equalToOwnerHeal",
              "desc": "主人释放治疗技能时，灵宠同步获得等量治疗"
            }
          ]
        }
      ],
      "priorityText": "专属优先（专属羁绊 > 通用羁绊；同时满足时通用不生效）",
      "limits": "每只灵宠最多同时生效 1 个专属羁绊 + 1 套协战体系；超出部分配队界面置灰、不生效且不报错；效果触发优先级 DEFENSE_IMMUNE(3) > SHIELD(2) > DAMAGE_MOD(1) > OTHER(0)，同级按编组序号升序，每类每目标每时点最多触发 1 次。"
    },
    {
      "id": "bond_03",
      "name": "寒汐共振",
      "type": "专属",
      "isExclusive": true,
      "petId": "pet_07",
      "petName": "瑶池仙鹤",
      "petElement": "water",
      "sectId": "canglan",
      "sectName": "沧澜水榭",
      "subSectElement": "water",
      "activationCondition": {
        "petId": "pet_07",
        "petElement": "water",
        "subSectElement": "water",
        "subSectIds": [
          "canglan"
        ],
        "text": "灵宠品种为瑶池仙鹤（水）且角色副修门派五行为水（沧澜水榭）时自动生效；门派不匹配则不生效；专属与通用同类时专属优先、通用不生效；每宠最多 1 专属羁绊 + 1 套协战体系。"
      },
      "priority": "EXCLUSIVE",
      "priorityClass": "OTHER",
      "desc": "主人的寒霜/冰封效果持续时间延长 1 回合；主人成功冰封目标时，灵宠立即对该目标释放一次免费水系普攻，必定附加 1 层寒霜，不占用灵宠行动轮次。【生效条件】灵宠品种为瑶池仙鹤（水）且角色副修门派五行为水（沧澜水榭）时自动生效；门派不匹配则不生效；专属与通用同类时专属优先、通用不生效；每宠最多 1 专属羁绊 + 1 套协战体系。",
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "has('frost') == 1 || has('freeze') == 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "REFRESH_STATUS",
              "statusId": "frost",
              "extendTurns": 1,
              "desc": "主人的寒霜效果持续时间延长 1 回合"
            },
            {
              "op": "REFRESH_STATUS",
              "statusId": "freeze",
              "extendTurns": 1,
              "desc": "主人的冰封效果持续时间延长 1 回合"
            }
          ]
        },
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "flag('ownerFreezeSuccess') == 1"
          },
          "oncePer": "round",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "FREE_ATTACK",
              "target": "ownerTarget",
              "skillId": "pet_water_01",
              "consumeAction": false,
              "desc": "主人成功冰封目标时，灵宠立即对该目标释放一次免费水系普攻"
            }
          ]
        },
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "flag('ownerFreezeSuccess') == 1"
          },
          "oncePer": "round",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "frost",
              "stacks": 1,
              "chance": 1,
              "desc": "免费水系普攻必定附加 1 层寒霜"
            }
          ]
        }
      ],
      "priorityText": "专属优先（专属羁绊 > 通用羁绊；同时满足时通用不生效）",
      "limits": "每只灵宠最多同时生效 1 个专属羁绊 + 1 套协战体系；超出部分配队界面置灰、不生效且不报错；效果触发优先级 DEFENSE_IMMUNE(3) > SHIELD(2) > DAMAGE_MOD(1) > OTHER(0)，同级按编组序号升序，每类每目标每时点最多触发 1 次。"
    },
    {
      "id": "bond_04",
      "name": "焚焰同心",
      "type": "专属",
      "isExclusive": true,
      "petId": "pet_04",
      "petName": "赤焰灵狐",
      "petElement": "fire",
      "sectId": "chiyan",
      "sectName": "赤焰炎宗",
      "subSectElement": "fire",
      "activationCondition": {
        "petId": "pet_04",
        "petElement": "fire",
        "subSectElement": "fire",
        "subSectIds": [
          "chiyan"
        ],
        "text": "灵宠品种为赤焰灵狐（火）且角色副修门派五行为火（赤焰炎宗）时自动生效；门派不匹配则不生效；专属与通用同类时专属优先、通用不生效；每宠最多 1 专属羁绊 + 1 套协战体系。"
      },
      "priority": "EXCLUSIVE",
      "priorityClass": "OTHER",
      "desc": "主人的灼烧有 30% 概率额外叠加 1 层；主人触发暴击时，灵宠下一次攻击必定暴击（每 2 回合最多 1 次）。【生效条件】灵宠品种为赤焰灵狐（火）且角色副修门派五行为火（赤焰炎宗）时自动生效；门派不匹配则不生效；专属与通用同类时专属优先、通用不生效；每宠最多 1 专属羁绊 + 1 套协战体系。",
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "flag('ownerBurnAttached') == 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "STACK_STATUS",
              "statusId": "burn",
              "stacks": 1,
              "turns": 3,
              "chance": 0.3,
              "desc": "主人的灼烧有 30% 概率额外叠加 1 层"
            }
          ]
        },
        {
          "hook": "ON_HP_LOSS",
          "when": {
            "expr": "flag('ownerCrit') == 1"
          },
          "oncePer": "round",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "critRate",
              "value": 1,
              "consumeOnNextAttack": true,
              "desc": "主人触发暴击时，灵宠下一次攻击必定暴击（每 2 回合最多 1 次）"
            }
          ]
        }
      ],
      "priorityText": "专属优先（专属羁绊 > 通用羁绊；同时满足时通用不生效）",
      "limits": "每只灵宠最多同时生效 1 个专属羁绊 + 1 套协战体系；超出部分配队界面置灰、不生效且不报错；效果触发优先级 DEFENSE_IMMUNE(3) > SHIELD(2) > DAMAGE_MOD(1) > OTHER(0)，同级按编组序号升序，每类每目标每时点最多触发 1 次。"
    },
    {
      "id": "bond_05",
      "name": "岩盾共守",
      "type": "专属",
      "isExclusive": true,
      "petId": "pet_03",
      "petName": "玄甲小龟",
      "petElement": "earth",
      "sectId": "panshi",
      "sectName": "磐石禅门",
      "subSectElement": "earth",
      "activationCondition": {
        "petId": "pet_03",
        "petElement": "earth",
        "subSectElement": "earth",
        "subSectIds": [
          "panshi"
        ],
        "text": "灵宠品种为玄甲小龟（土）且角色副修门派五行为土（磐石禅门）时自动生效；门派不匹配则不生效；专属与通用同类时专属优先、通用不生效；每宠最多 1 专属羁绊 + 1 套协战体系。"
      },
      "priority": "EXCLUSIVE",
      "priorityClass": "SHIELD",
      "desc": "主人获得的护盾同步给灵宠 30% 等值护盾；主人开启嘲讽时，灵宠获得 50% 减伤，且自动优先攻击对主人出手的敌方单位。【生效条件】灵宠品种为玄甲小龟（土）且角色副修门派五行为土（磐石禅门）时自动生效；门派不匹配则不生效；专属与通用同类时专属优先、通用不生效；每宠最多 1 专属羁绊 + 1 套协战体系。",
      "hooks": [
        {
          "hook": "APPLY_SHIELD",
          "oncePer": "turn",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "SHIELD",
              "target": "pet",
              "ratio": 0.3,
              "desc": "主人获得的护盾同步给灵宠 30% 等值护盾"
            }
          ]
        },
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "flag('ownerTauntActive') == 1"
          },
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "MOD_STAT",
              "target": "pet",
              "stat": "damageReduction",
              "value": 0.5,
              "desc": "主人开启嘲讽时，灵宠获得 50% 减伤"
            }
          ]
        },
        {
          "hook": "RESOLVE_TARGET",
          "when": {
            "expr": "flag('ownerTauntActive') == 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "SET_FLAG",
              "flag": "preferOwnerAttacker",
              "value": 1,
              "desc": "主人开启嘲讽时，灵宠自动优先攻击对主人出手的敌方单位"
            }
          ]
        }
      ],
      "priorityText": "专属优先（专属羁绊 > 通用羁绊；同时满足时通用不生效）",
      "limits": "每只灵宠最多同时生效 1 个专属羁绊 + 1 套协战体系；超出部分配队界面置灰、不生效且不报错；效果触发优先级 DEFENSE_IMMUNE(3) > SHIELD(2) > DAMAGE_MOD(1) > OTHER(0)，同级按编组序号升序，每类每目标每时点最多触发 1 次。"
    },
    {
      "id": "bond_06",
      "name": "灵动身法",
      "type": "通用",
      "isExclusive": false,
      "petId": "pet_01",
      "petName": "云朵灵猴",
      "petElement": "metal",
      "sectId": null,
      "sectName": null,
      "subSectElement": null,
      "activationCondition": {
        "petId": "pet_01",
        "petElement": "metal",
        "subSectElement": null,
        "subSectIds": [
          "lingxiao",
          "qingteng",
          "canglan",
          "chiyan",
          "panshi"
        ],
        "text": "通用羁绊适配全门派，灵宠品种为云朵灵猴即可激活（不要求副修门派五行）；与专属羁绊同类时专属优先、通用不生效；每宠最多 1 羁绊 + 1 协战。"
      },
      "priority": "COMMON",
      "priorityClass": "OTHER",
      "desc": "主人闪避成功后，灵宠立即对攻击者触发一次反击，不占用行动轮次；与云朵灵猴特有被动「跃云」可同时生效（按 3.4 优先级非防御／护盾／伤害加成三类者并行）。【生效条件】通用羁绊适配全门派，灵宠品种为云朵灵猴即可激活（不要求副修门派五行）；与专属羁绊同类时专属优先、通用不生效；每宠最多 1 羁绊 + 1 协战。",
      "hooks": [
        {
          "hook": "CALC_DAMAGE",
          "when": {
            "expr": "flag('ownerDodgeSuccess') == 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "FREE_ATTACK",
              "target": "attacker",
              "consumeAction": false,
              "desc": "主人闪避成功后，灵宠立即对攻击者触发一次反击，不占用行动轮次"
            }
          ]
        }
      ],
      "priorityText": "通用（专属优先，通用不生效）",
      "limits": "每只灵宠最多同时生效 1 个专属羁绊 + 1 套协战体系；超出部分配队界面置灰、不生效且不报错；效果触发优先级 DEFENSE_IMMUNE(3) > SHIELD(2) > DAMAGE_MOD(1) > OTHER(0)，同级按编组序号升序，每类每目标每时点最多触发 1 次。"
    },
    {
      "id": "bond_07",
      "name": "机关联动",
      "type": "通用",
      "isExclusive": false,
      "petId": "pet_05",
      "petName": "机关木鸢",
      "petElement": "water",
      "sectId": null,
      "sectName": null,
      "subSectElement": null,
      "activationCondition": {
        "petId": "pet_05",
        "petElement": "water",
        "subSectElement": null,
        "subSectIds": [
          "lingxiao",
          "qingteng",
          "canglan",
          "chiyan",
          "panshi"
        ],
        "text": "通用羁绊适配全门派，灵宠品种为机关木鸢即可激活（不要求副修门派五行）；与专属羁绊同类时专属优先、通用不生效；每宠最多 1 羁绊 + 1 协战。"
      },
      "priority": "COMMON",
      "priorityClass": "OTHER",
      "desc": "主人释放法宝后，灵宠立即获得 1 次额外行动机会（每局最多 2 次）；资源竞争按 3.4 编组序号先到先得。【生效条件】通用羁绊适配全门派，灵宠品种为机关木鸢即可激活（不要求副修门派五行）；与专属羁绊同类时专属优先、通用不生效；每宠最多 1 羁绊 + 1 协战。",
      "hooks": [
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "flag('ownerArtifactCast') == 1"
          },
          "oncePer": "round",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "EXTRA_ACTION",
              "target": "pet",
              "desc": "主人释放法宝后，灵宠立即获得 1 次额外行动机会（每局最多 2 次）"
            }
          ]
        }
      ],
      "priorityText": "通用（专属优先，通用不生效）",
      "limits": "每只灵宠最多同时生效 1 个专属羁绊 + 1 套协战体系；超出部分配队界面置灰、不生效且不报错；效果触发优先级 DEFENSE_IMMUNE(3) > SHIELD(2) > DAMAGE_MOD(1) > OTHER(0)，同级按编组序号升序，每类每目标每时点最多触发 1 次。"
    },
    {
      "id": "bond_08",
      "name": "追猎本能",
      "type": "通用",
      "isExclusive": false,
      "petId": "pet_06",
      "petName": "云岭雪狼",
      "petElement": "metal",
      "sectId": null,
      "sectName": null,
      "subSectElement": null,
      "activationCondition": {
        "petId": "pet_06",
        "petElement": "metal",
        "subSectElement": null,
        "subSectIds": [
          "lingxiao",
          "qingteng",
          "canglan",
          "chiyan",
          "panshi"
        ],
        "text": "通用羁绊适配全门派，灵宠品种为云岭雪狼即可激活（不要求副修门派五行）；与专属羁绊同类时专属优先、通用不生效；每宠最多 1 羁绊 + 1 协战。"
      },
      "priority": "COMMON",
      "priorityClass": "DAMAGE_MOD",
      "desc": "目标血量低于 30% 时，主人与灵宠的攻击均可无视目标 20% 防御；与云岭雪狼特有被动「追猎」（伤害 +25%）分属不同步骤、可叠加。【生效条件】通用羁绊适配全门派，灵宠品种为云岭雪狼即可激活（不要求副修门派五行）；与专属羁绊同类时专属优先、通用不生效；每宠最多 1 羁绊 + 1 协战。",
      "hooks": [
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "target.hp < target.maxHp * 0.3"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "ignoreDefenseRatio",
              "value": 0.2,
              "desc": "目标血量低于 30% 时，主人与灵宠攻击无视目标 20% 防御",
              "target": "ownerAndSelf"
            }
          ]
        }
      ],
      "priorityText": "通用（专属优先，通用不生效）",
      "limits": "每只灵宠最多同时生效 1 个专属羁绊 + 1 套协战体系；超出部分配队界面置灰、不生效且不报错；效果触发优先级 DEFENSE_IMMUNE(3) > SHIELD(2) > DAMAGE_MOD(1) > OTHER(0)，同级按编组序号升序，每类每目标每时点最多触发 1 次。"
    },
    {
      "id": "bond_09",
      "name": "大地庇护",
      "type": "通用",
      "isExclusive": false,
      "petId": "pet_08",
      "petName": "岩甲地灵",
      "petElement": "earth",
      "sectId": null,
      "sectName": null,
      "subSectElement": null,
      "activationCondition": {
        "petId": "pet_08",
        "petElement": "earth",
        "subSectElement": null,
        "subSectIds": [
          "lingxiao",
          "qingteng",
          "canglan",
          "chiyan",
          "panshi"
        ],
        "text": "通用羁绊适配全门派，灵宠品种为岩甲地灵即可激活（不要求副修门派五行）；与专属羁绊同类时专属优先、通用不生效；每宠最多 1 羁绊 + 1 协战。"
      },
      "priority": "COMMON",
      "priorityClass": "SHIELD",
      "desc": "主人进入倒地状态时，灵宠立即为主人附加一层吸收护盾，护盾在复活后持续 2 回合（每局仅触发 1 次）。该护盾仅阻挡外部伤害造成的负血加深，不阻挡倒地单位每回合的自动负血递增（10%／15%／20%／25%／30%）。【生效条件】通用羁绊适配全门派，灵宠品种为岩甲地灵即可激活（不要求副修门派五行）；与专属羁绊同类时专属优先、通用不生效；每宠最多 1 羁绊 + 1 协战。",
      "hooks": [
        {
          "hook": "ON_DOWNED",
          "oncePer": "battle",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "SHIELD",
              "target": "owner",
              "statusId": "shield",
              "blocksExternalDamageOnly": true,
              "turnsAfterRevive": 2,
              "desc": "主人倒地时附加吸收护盾（主人最大气血 20%×治疗系数），复活后持续 2 回合；仅阻挡外部伤害造成的负血加深，不阻挡自动负血递增（10%/15%/20%/25%/30%）",
              "ratio": 0.2,
              "healCoeff": true
            }
          ]
        }
      ],
      "priorityText": "通用（专属优先，通用不生效）",
      "limits": "每只灵宠最多同时生效 1 个专属羁绊 + 1 套协战体系；超出部分配队界面置灰、不生效且不报错；效果触发优先级 DEFENSE_IMMUNE(3) > SHIELD(2) > DAMAGE_MOD(1) > OTHER(0)，同级按编组序号升序，每类每目标每时点最多触发 1 次。"
    }
  ],
  "cooperations": [
    {
      "id": "coop_01",
      "name": "魂链共损",
      "selection": "手动选 1 套",
      "desc": "主人与灵宠绑定生命链接；一方受到溢出伤害时，另一方承担 30% 过量伤害；主人被控制时，灵宠有 50% 概率替其承担控制，每回合最多 1 次。",
      "priorityClass": "DEFENSE_IMMUNE",
      "deathrattleLink": {
        "enabled": false,
        "desc": "第 6 套「亡语联动」已全面禁用，任何场合均不触发亡语，不得列入协战体系选择。"
      },
      "hooks": [
        {
          "hook": "ON_HP_LOSS",
          "oncePer": "turn",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "LIFELINK",
              "shareOverflow": 0.3,
              "desc": "一方受到溢出伤害时，另一方承担 30% 过量伤害"
            }
          ]
        },
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "has('stun') == 1 || has('freeze') == 1 || has('confusion') == 1"
          },
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "SUBSTITUTE_ACTION",
              "target": "pet",
              "chance": 0.5,
              "controlOnly": true,
              "desc": "主人被控制时，灵宠有 50% 概率替其承担控制，每回合最多 1 次"
            }
          ]
        }
      ],
      "limits": {
        "maxActiveBonds": 1,
        "maxActiveCoops": 1,
        "priorityRule": "DEFENSE_IMMUNE(3) > SHIELD(2) > DAMAGE_MOD(1) > OTHER(0)；同级按编组序号升序；每类每目标每时点最多触发 1 次"
      }
    },
    {
      "id": "coop_02",
      "name": "献祭爆发",
      "selection": "手动选 1 套",
      "desc": "献祭后立即获得灵宠最大气血 30% 护盾、自身 3 回合伤害 +30%；灵宠进入灵契沉睡（可恢复），2 回合后以 50% 最大气血、清除异常归队。沉睡期间不可选中／不可行动，字段语义固定为「不计入存活单位数、不参与 100 回合判定的气血占比求和、不走负血流程」，不视为倒地或阵亡，计入全灭判负（所有单位倒地／阵亡／灵契断绝／灵契沉睡时判负）；献祭不触发任何亡语。中断续契：不占回合行动，主人主动使用时立即结束续契状态，灵宠按已扣成功回合数 × 20% 最大气血归队；主人中途阵亡时于回合结束时自动使用中断续契，灵宠按已扣成功回合数 × 10% 最大气血归队（状态转换矩阵 Dormant→Severed），作为反制复活的手段。第 6 套「亡语联动」已全面禁用，不得列入。",
      "priorityClass": "SHIELD",
      "deathrattleLink": {
        "enabled": false,
        "desc": "第 6 套「亡语联动」已全面禁用，任何场合均不触发亡语，不得列入协战体系选择。"
      },
      "limits": {
        "sacrificeShieldPctPetMaxHp": 0.3,
        "ownerDamageBonus": 0.3,
        "ownerDamageBonusTurns": 3,
        "dormantReturnRounds": 2,
        "dormantReturnHpPct": 0.5,
        "clearDebuffsOnReturn": true,
        "interruptRenewalHpPctPerRound": 0.2,
        "ownerDeathInterruptHpPctPerRound": 0.1,
        "isAlive": false,
        "countsInWipe": true,
        "isTargetable": false,
        "allowsNegativeHp": false,
        "triggersDeathrattle": false,
        "maxActiveBonds": 1,
        "maxActiveCoops": 1,
        "priorityRule": "DEFENSE_IMMUNE(3) > SHIELD(2) > DAMAGE_MOD(1) > OTHER(0)；同级按编组序号升序；每类每目标每时点最多触发 1 次"
      },
      "hooks": [
        {
          "hook": "ON_ACTION_DONE",
          "when": {
            "expr": "flag('sacrificeTriggered') == 1"
          },
          "oncePer": "battle",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "SHIELD",
              "target": "owner",
              "valuePctPetMaxHp": 0.3,
              "desc": "献祭后立即获得灵宠最大气血 30% 护盾"
            },
            {
              "op": "MOD_STAT",
              "target": "owner",
              "stat": "damageBonus",
              "value": 0.3,
              "turns": 3,
              "desc": "自身 3 回合伤害 +30%"
            },
            {
              "op": "SET_FLAG",
              "flag": "petStatus",
              "value": "DORMANT",
              "desc": "灵宠进入灵契沉睡（可恢复）；献祭不触发任何亡语"
            }
          ]
        },
        {
          "hook": "ON_TURN_END",
          "when": {
            "expr": "flag('petDormant') == 1 && flag('dormantRounds') >= 2"
          },
          "oncePer": "round",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "REVIVE",
              "target": "pet",
              "valuePctMaxHp": 0.5,
              "clearDebuffs": true,
              "afterRounds": 2,
              "desc": "灵契沉睡 2 回合后以 50% 最大气血、清除异常归队"
            }
          ]
        },
        {
          "hook": "ON_TURN_END",
          "when": {
            "expr": "flag('ownerInterruptRenewal') == 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "REVIVE",
              "target": "pet",
              "valuePctMaxHpFormula": "successfulRenewalRounds * 0.2",
              "desc": "续契中断（主人主动使用「中断续契」）：灵宠按已扣成功回合数 ×20% 最大气血归队"
            }
          ]
        },
        {
          "hook": "ON_TURN_END",
          "when": {
            "expr": "flag('ownerDeadInterruptRenewal') == 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "REVIVE",
              "target": "pet",
              "valuePctMaxHpFormula": "successfulRenewalRounds * 0.1",
              "desc": "主人中途阵亡时于回合结束时自动使用「中断续契」：灵宠按已扣成功回合数 ×10% 最大气血归队"
            }
          ]
        },
        {
          "hook": "CHECK_WIN",
          "oncePer": "round",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "EMIT_EVENT",
              "event": "DORMANT_COUNTS_IN_WIPE",
              "desc": "灵契沉睡单位 is_alive=false、counts_in_wipe=true、不可选中／不可行动、不走负血流程，计入全灭判负；献祭不触发亡语"
            }
          ]
        }
      ]
    },
    {
      "id": "coop_03",
      "name": "技能代发",
      "selection": "手动选 1 套",
      "desc": "主人被控／倒地时消耗灵宠 2 点灵力，代发 1 个预设小额技能（普攻／调息／单体小技能）；灵力不足不触发。",
      "priorityClass": "OTHER",
      "deathrattleLink": {
        "enabled": false,
        "desc": "第 6 套「亡语联动」已全面禁用，任何场合均不触发亡语，不得列入协战体系选择。"
      },
      "limits": {
        "spiritCost": 2,
        "allowedSkillTypes": [
          "普攻",
          "调息",
          "单体小技能"
        ],
        "maxActiveBonds": 1,
        "maxActiveCoops": 1,
        "priorityRule": "DEFENSE_IMMUNE(3) > SHIELD(2) > DAMAGE_MOD(1) > OTHER(0)；同级按编组序号升序；每类每目标每时点最多触发 1 次"
      },
      "hooks": [
        {
          "hook": "ON_COMMAND",
          "when": {
            "expr": "(has('stun') == 1 || has('freeze') == 1 || has('confusion') == 1 || flag('ownerDowned') == 1) && attr('spirit') >= 2"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "SUBSTITUTE_ACTION",
              "target": "owner",
              "costSpirit": 2,
              "desc": "主人被控／倒地时消耗灵宠 2 点灵力代发 1 个预设小额技能（普攻／调息／单体小技能）"
            },
            {
              "op": "GAIN_SPIRIT",
              "value": -2,
              "desc": "消耗灵宠 2 点灵力；灵力不足不触发"
            }
          ]
        }
      ]
    },
    {
      "id": "coop_04",
      "name": "怒气共生",
      "selection": "手动选 1 套",
      "desc": "主人获 RP 时灵宠同步获 30%；灵宠 RP 上限 100、满 RP＝≥100，可为主人充能 20（每局 2 次）后自身清零；灵宠不设独立大招，RP 仅用于充能。选择「守锐」被动时同步量 30%→36%。",
      "priorityClass": "OTHER",
      "deathrattleLink": {
        "enabled": false,
        "desc": "第 6 套「亡语联动」已全面禁用，任何场合均不触发亡语，不得列入协战体系选择。"
      },
      "limits": {
        "petRpMax": 100,
        "chargeThreshold": 100,
        "ownerChargeAmount": 20,
        "chargesPerBattle": 2,
        "noIndependentUltimate": true,
        "maxActiveBonds": 1,
        "maxActiveCoops": 1,
        "priorityRule": "DEFENSE_IMMUNE(3) > SHIELD(2) > DAMAGE_MOD(1) > OTHER(0)；同级按编组序号升序；每类每目标每时点最多触发 1 次"
      },
      "hooks": [
        {
          "hook": "ON_ACTION_DONE",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "GAIN_RP",
              "target": "pet",
              "ratio": 0.3,
              "desc": "主人获 RP 时灵宠同步获 30%（「守锐」被动时 36%）"
            }
          ],
          "disabled": true,
          "disabledReason": "RP 同步/充能由内核 lifecycle（syncRageSymbiosis/trySymbiosisCharge，含守锐 36%）权威结算，此处仅作文档声明，禁重复执行"
        },
        {
          "hook": "ON_TURN_END",
          "when": {
            "expr": "attr('rp') >= 100"
          },
          "oncePer": "round",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "GAIN_RP",
              "target": "owner",
              "value": 20,
              "desc": "灵宠满 RP（≥100）为主人充能 20，每局 2 次"
            },
            {
              "op": "SET_FLAG",
              "flag": "petRp",
              "value": 0,
              "desc": "充能后灵宠 RP 自身清零"
            }
          ],
          "disabled": true,
          "disabledReason": "RP 同步/充能由内核 lifecycle（syncRageSymbiosis/trySymbiosisCharge，含守锐 36%）权威结算，此处仅作文档声明，禁重复执行"
        }
      ]
    },
    {
      "id": "coop_05",
      "name": "形态切换",
      "selection": "手动选 1 套",
      "desc": "守护形态不攻击，为主人提供 20% 减伤与护盾回复；作战形态伤害 +40%，但主人受到伤害 +15%；切换消耗主人 1 次行动。",
      "priorityClass": "OTHER",
      "deathrattleLink": {
        "enabled": false,
        "desc": "第 6 套「亡语联动」已全面禁用，任何场合均不触发亡语，不得列入协战体系选择。"
      },
      "limits": {
        "guardFormOwnerDamageReduction": 0.2,
        "combatFormDamageBonus": 0.4,
        "combatFormOwnerDamageTakenBonus": 0.15,
        "switchCostOwnerAction": 1,
        "maxActiveBonds": 1,
        "maxActiveCoops": 1,
        "priorityRule": "DEFENSE_IMMUNE(3) > SHIELD(2) > DAMAGE_MOD(1) > OTHER(0)；同级按编组序号升序；每类每目标每时点最多触发 1 次"
      },
      "hooks": [
        {
          "hook": "ON_COMMAND",
          "when": {
            "expr": "flag('formSwitchRequested') == 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "SUBSTITUTE_ACTION",
              "target": "owner",
              "action": "switchForm",
              "desc": "切换守护形态／作战形态，消耗主人 1 次行动"
            }
          ]
        },
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "flag('petForm') == 'GUARD'"
          },
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "MOD_STAT",
              "target": "owner",
              "stat": "damageReduction",
              "value": 0.2,
              "desc": "守护形态：不攻击，为主人提供 20% 减伤"
            },
            {
              "op": "SHIELD",
              "target": "owner",
              "statusId": "shield",
              "desc": "守护形态：为主人提供护盾回复"
            }
          ]
        },
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "flag('petForm') == 'COMBAT'"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "target": "pet",
              "stat": "damageBonus",
              "value": 0.4,
              "desc": "作战形态：伤害 +40%"
            },
            {
              "op": "MOD_STAT",
              "target": "owner",
              "stat": "damageTakenBonus",
              "value": 0.15,
              "desc": "作战形态：主人受到伤害 +15%"
            }
          ]
        }
      ]
    }
  ],
  "equipment": {
    "name": "装备规则",
    "desc": "6部位（武器/头冠/法袍/鞋子/玉佩/护镯）、5品质（凡品/良品/珍品/极品/仙品）。主属性 = max(1, round(基础 × 品质系数))；副词条数值 = max(1, round(AFFIX_BASE × 品质系数 × rand(0.85, 1.15)))；装备评分 = 主属性 + Σ(副词条 × 0.6)。可淬炼重铸副词条（可锁 1 条）。全部数值、区间与公式在配队面板公示。",
    "slots": [
      {
        "slot": "weapon",
        "name": "武器",
        "mainStat": null,
        "mainStatBase": 12,
        "quality": null,
        "mainValue": 0,
        "affixPool": [
          "hp",
          "mp",
          "atkPhys",
          "atkMag",
          "defPhys",
          "defMag",
          "speed"
        ],
        "pieces": 0,
        "desc": "武器基础主属性 12；主属性 = max(1, round(12 × 品质系数))",
        "hooks": []
      },
      {
        "slot": "head",
        "name": "头冠",
        "mainStat": null,
        "mainStatBase": 8,
        "quality": null,
        "mainValue": 0,
        "affixPool": [
          "hp",
          "mp",
          "atkPhys",
          "atkMag",
          "defPhys",
          "defMag",
          "speed"
        ],
        "pieces": 0,
        "desc": "头冠基础主属性 8；主属性 = max(1, round(8 × 品质系数))",
        "hooks": []
      },
      {
        "slot": "robe",
        "name": "法袍",
        "mainStat": null,
        "mainStatBase": 8,
        "quality": null,
        "mainValue": 0,
        "affixPool": [
          "hp",
          "mp",
          "atkPhys",
          "atkMag",
          "defPhys",
          "defMag",
          "speed"
        ],
        "pieces": 0,
        "desc": "法袍基础主属性 8；主属性 = max(1, round(8 × 品质系数))",
        "hooks": []
      },
      {
        "slot": "boots",
        "name": "鞋子",
        "mainStat": null,
        "mainStatBase": 6,
        "quality": null,
        "mainValue": 0,
        "affixPool": [
          "hp",
          "mp",
          "atkPhys",
          "atkMag",
          "defPhys",
          "defMag",
          "speed"
        ],
        "pieces": 0,
        "desc": "鞋子基础主属性 6；主属性 = max(1, round(6 × 品质系数))",
        "hooks": []
      },
      {
        "slot": "jade",
        "name": "玉佩",
        "mainStat": null,
        "mainStatBase": 9,
        "quality": null,
        "mainValue": 0,
        "affixPool": [
          "hp",
          "mp",
          "atkPhys",
          "atkMag",
          "defPhys",
          "defMag",
          "speed"
        ],
        "pieces": 0,
        "desc": "玉佩基础主属性 9；主属性 = max(1, round(9 × 品质系数))",
        "hooks": []
      },
      {
        "slot": "bracelet",
        "name": "护镯",
        "mainStat": null,
        "mainStatBase": 7,
        "quality": null,
        "mainValue": 0,
        "affixPool": [
          "hp",
          "mp",
          "atkPhys",
          "atkMag",
          "defPhys",
          "defMag",
          "speed"
        ],
        "pieces": 0,
        "desc": "护镯基础主属性 7；主属性 = max(1, round(7 × 品质系数))",
        "hooks": []
      }
    ],
    "qualities": [
      {
        "quality": "fan",
        "name": "凡品",
        "mainCoef": 1,
        "affixCount": 0,
        "unlockReputation": 0,
        "desc": "凡品：主属性系数 1.0、副词条数 0；默认解锁（声望 0）"
      },
      {
        "quality": "liang",
        "name": "良品",
        "mainCoef": 1.2,
        "affixCount": 1,
        "unlockReputation": 60,
        "desc": "良品：主属性系数 1.2、副词条数 1；声望 60 永久解锁"
      },
      {
        "quality": "zhen",
        "name": "珍品",
        "mainCoef": 1.5,
        "affixCount": 2,
        "unlockReputation": 150,
        "desc": "珍品：主属性系数 1.5、副词条数 2；声望 150 永久解锁"
      },
      {
        "quality": "ji",
        "name": "极品",
        "mainCoef": 1.9,
        "affixCount": 3,
        "unlockReputation": 360,
        "desc": "极品：主属性系数 1.9、副词条数 3；声望 360 永久解锁"
      },
      {
        "quality": "xian",
        "name": "仙品",
        "mainCoef": 2.4,
        "affixCount": 4,
        "unlockReputation": 800,
        "desc": "仙品：主属性系数 2.4、副词条数 4；声望 800 永久解锁"
      }
    ],
    "AFFIX_BASE": {
      "hp": 18,
      "mp": 6,
      "atkPhys": 3,
      "atkMag": 3,
      "defPhys": 2,
      "defMag": 2,
      "speed": 2
    },
    "affixStats": [
      {
        "stat": "hp",
        "name": "气血",
        "base": 18,
        "desc": "副词条基础值 气血 18"
      },
      {
        "stat": "mp",
        "name": "法力",
        "base": 6,
        "desc": "副词条基础值 法力 6"
      },
      {
        "stat": "atkPhys",
        "name": "物攻",
        "base": 3,
        "desc": "副词条基础值 物攻 3"
      },
      {
        "stat": "atkMag",
        "name": "法攻",
        "base": 3,
        "desc": "副词条基础值 法攻 3"
      },
      {
        "stat": "defPhys",
        "name": "物防",
        "base": 2,
        "desc": "副词条基础值 物防 2"
      },
      {
        "stat": "defMag",
        "name": "法防",
        "base": 2,
        "desc": "副词条基础值 法防 2"
      },
      {
        "stat": "speed",
        "name": "速度",
        "base": 2,
        "desc": "副词条基础值 速度 2"
      }
    ],
    "affixRoll": {
      "name": "副词条随机区间",
      "min": 0.85,
      "max": 1.15,
      "desc": "副词条数值 = max(1, round(AFFIX_BASE × 品质系数 × rand(0.85, 1.15)))；掷骰区间 [0.85, 1.15]"
    },
    "formulas": {
      "mainStat": "max(1, round(部位基础主属性 × 品质系数))",
      "affixValue": "max(1, round(AFFIX_BASE × 品质系数 × rand(0.85, 1.15)))",
      "score": "主属性 + Σ(副词条 × 0.6)",
      "scoreWeight": 0.6,
      "desc": "装备评分 = 主属性 + Σ(副词条 × 0.6)；通用套装属性只进 3.1 派生一次，不重复计入装备评分"
    },
    "tempering": {
      "name": "装备淬炼重铸",
      "desc": "可淬炼重铸副词条，可锁 1 条（仅保留指定副词条，其余重铸）。淬炼结果在配队界面预览，确认后才扣声望。",
      "baseCost": 20,
      "costFormula": "20 × 品质系数",
      "lockMax": 1,
      "lockExtraCost": 10,
      "lockCostFormula": "基础重铸(20 × 品质系数) + 10",
      "previewBeforePay": true,
      "hooks": []
    },
    "hooks": []
  },
  "sets": [
    {
      "id": "set_common_01",
      "name": "淬锋套",
      "quality": null,
      "slot": null,
      "slots": [
        "weapon",
        "head",
        "robe",
        "boots",
        "jade",
        "bracelet"
      ],
      "mainStat": null,
      "mainValue": 0,
      "affixPool": [],
      "pieces": 6,
      "triggerPieces": [
        2,
        4,
        6
      ],
      "tierMode": "highest",
      "category": "common",
      "secretOnly": false,
      "acquisition": "声望可直购",
      "positioning": "物理输出",
      "powerBonus": {
        "2": 0.02,
        "4": 0.04,
        "6": 0.06
      },
      "effects": {
        "2": {
          "name": "2件效果",
          "desc": "物攻 +8%"
        },
        "4": {
          "name": "4件效果",
          "desc": "物攻 +12%、暴击率 +4%"
        },
        "6": {
          "name": "6件效果",
          "desc": "物攻 +18%、暴击率 +6%、对裂甲目标伤害 +5%"
        }
      },
      "desc": "通用套装（声望可直购、纯属性加成、无专属机制），6部位、2/4/6件触发，取已达到的最高档生效（不逐档累加），与秘境专属套混穿各自独立结算；百分比加成作用于 3.1 派生后属性；有效战力加成 2/4/6 件分别 +2%/+4%/+6%。2件：物攻 +8%；4件：物攻 +12%、暴击率 +4%；6件：物攻 +18%、暴击率 +6%、对裂甲目标伤害 +5%。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "pieces": 2,
          "when": {
            "expr": "true"
          },
          "oncePer": "battle",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "atkPhys",
              "mode": "mul",
              "value": 0.08,
              "desc": "物攻 +8%"
            }
          ],
          "desc": "2件效果：物攻 +8%"
        },
        {
          "hook": "ON_BATTLE_INIT",
          "pieces": 4,
          "when": {
            "expr": "true"
          },
          "oncePer": "battle",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "atkPhys",
              "mode": "mul",
              "value": 0.12,
              "desc": "物攻 +12%"
            },
            {
              "op": "MOD_STAT",
              "stat": "critRate",
              "mode": "add",
              "value": 0.04,
              "desc": "暴击率 +4%"
            }
          ],
          "desc": "4件效果：物攻 +12%、暴击率 +4%"
        },
        {
          "hook": "ON_BATTLE_INIT",
          "pieces": 6,
          "when": {
            "expr": "true"
          },
          "oncePer": "battle",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "atkPhys",
              "mode": "mul",
              "value": 0.18,
              "desc": "物攻 +18%"
            },
            {
              "op": "MOD_STAT",
              "stat": "critRate",
              "mode": "add",
              "value": 0.06,
              "desc": "暴击率 +6%"
            }
          ],
          "desc": "6件效果：物攻 +18%、暴击率 +6%"
        },
        {
          "hook": "PRE_DAMAGE",
          "pieces": 6,
          "when": {
            "expr": "has('armorBreak') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "damageDealt",
              "mode": "mul",
              "value": 0.05,
              "desc": "对裂甲目标伤害 +5%"
            }
          ],
          "desc": "6件效果：对裂甲目标伤害 +5%"
        }
      ]
    },
    {
      "id": "set_common_02",
      "name": "蕴灵套",
      "quality": null,
      "slot": null,
      "slots": [
        "weapon",
        "head",
        "robe",
        "boots",
        "jade",
        "bracelet"
      ],
      "mainStat": null,
      "mainValue": 0,
      "affixPool": [],
      "pieces": 6,
      "triggerPieces": [
        2,
        4,
        6
      ],
      "tierMode": "highest",
      "category": "common",
      "secretOnly": false,
      "acquisition": "声望可直购",
      "positioning": "法术/治疗",
      "powerBonus": {
        "2": 0.02,
        "4": 0.04,
        "6": 0.06
      },
      "effects": {
        "2": {
          "name": "2件效果",
          "desc": "法攻 +8%"
        },
        "4": {
          "name": "4件效果",
          "desc": "法攻 +12%、治疗系数 +0.10"
        },
        "6": {
          "name": "6件效果",
          "desc": "法攻 +18%、治疗系数 +0.15、MP 上限 +15"
        }
      },
      "desc": "通用套装（声望可直购、纯属性加成、无专属机制），6部位、2/4/6件触发，取已达到的最高档生效（不逐档累加），与秘境专属套混穿各自独立结算；治疗系数加成在 1+灵×0.02 上加算；有效战力加成 2/4/6 件分别 +2%/+4%/+6%。2件：法攻 +8%；4件：法攻 +12%、治疗系数 +0.10；6件：法攻 +18%、治疗系数 +0.15、MP 上限 +15。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "pieces": 2,
          "when": {
            "expr": "true"
          },
          "oncePer": "battle",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "atkMag",
              "mode": "mul",
              "value": 0.08,
              "desc": "法攻 +8%"
            }
          ],
          "desc": "2件效果：法攻 +8%"
        },
        {
          "hook": "ON_BATTLE_INIT",
          "pieces": 4,
          "when": {
            "expr": "true"
          },
          "oncePer": "battle",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "atkMag",
              "mode": "mul",
              "value": 0.12,
              "desc": "法攻 +12%"
            },
            {
              "op": "MOD_STAT",
              "stat": "healCoeff",
              "mode": "add",
              "value": 0.1,
              "desc": "治疗系数 +0.10（在 1+灵×0.02 上加算）"
            }
          ],
          "desc": "4件效果：法攻 +12%、治疗系数 +0.10"
        },
        {
          "hook": "ON_BATTLE_INIT",
          "pieces": 6,
          "when": {
            "expr": "true"
          },
          "oncePer": "battle",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "atkMag",
              "mode": "mul",
              "value": 0.18,
              "desc": "法攻 +18%"
            },
            {
              "op": "MOD_STAT",
              "stat": "healCoeff",
              "mode": "add",
              "value": 0.15,
              "desc": "治疗系数 +0.15（在 1+灵×0.02 上加算）"
            },
            {
              "op": "MOD_STAT",
              "stat": "maxMp",
              "mode": "add",
              "value": 15,
              "desc": "MP 上限 +15"
            }
          ],
          "desc": "6件效果：法攻 +18%、治疗系数 +0.15、MP 上限 +15"
        }
      ]
    },
    {
      "id": "set_common_03",
      "name": "磐岳套",
      "quality": null,
      "slot": null,
      "slots": [
        "weapon",
        "head",
        "robe",
        "boots",
        "jade",
        "bracelet"
      ],
      "mainStat": null,
      "mainValue": 0,
      "affixPool": [],
      "pieces": 6,
      "triggerPieces": [
        2,
        4,
        6
      ],
      "tierMode": "highest",
      "category": "common",
      "secretOnly": false,
      "acquisition": "声望可直购",
      "positioning": "坦克守护",
      "powerBonus": {
        "2": 0.02,
        "4": 0.04,
        "6": 0.06
      },
      "effects": {
        "2": {
          "name": "2件效果",
          "desc": "气血 +10%"
        },
        "4": {
          "name": "4件效果",
          "desc": "气血 +15%、双防 +8%"
        },
        "6": {
          "name": "6件效果",
          "desc": "气血 +22%、双防 +12%、受击 RP +3"
        }
      },
      "desc": "通用套装（声望可直购、纯属性加成、无专属机制），6部位、2/4/6件触发，取已达到的最高档生效（不逐档累加），与秘境专属套混穿各自独立结算；百分比加成作用于 3.1 派生后属性；有效战力加成 2/4/6 件分别 +2%/+4%/+6%。2件：气血 +10%；4件：气血 +15%、双防 +8%；6件：气血 +22%、双防 +12%、受击 RP +3。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "pieces": 2,
          "when": {
            "expr": "true"
          },
          "oncePer": "battle",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "maxHp",
              "mode": "mul",
              "value": 0.1,
              "desc": "气血 +10%"
            }
          ],
          "desc": "2件效果：气血 +10%"
        },
        {
          "hook": "ON_BATTLE_INIT",
          "pieces": 4,
          "when": {
            "expr": "true"
          },
          "oncePer": "battle",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "maxHp",
              "mode": "mul",
              "value": 0.15,
              "desc": "气血 +15%"
            },
            {
              "op": "MOD_STAT",
              "stat": "defPhys",
              "mode": "mul",
              "value": 0.08,
              "desc": "物防 +8%"
            },
            {
              "op": "MOD_STAT",
              "stat": "defMag",
              "mode": "mul",
              "value": 0.08,
              "desc": "法防 +8%"
            }
          ],
          "desc": "4件效果：气血 +15%、双防 +8%"
        },
        {
          "hook": "ON_BATTLE_INIT",
          "pieces": 6,
          "when": {
            "expr": "true"
          },
          "oncePer": "battle",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "maxHp",
              "mode": "mul",
              "value": 0.22,
              "desc": "气血 +22%"
            },
            {
              "op": "MOD_STAT",
              "stat": "defPhys",
              "mode": "mul",
              "value": 0.12,
              "desc": "物防 +12%"
            },
            {
              "op": "MOD_STAT",
              "stat": "defMag",
              "mode": "mul",
              "value": 0.12,
              "desc": "法防 +12%"
            }
          ],
          "desc": "6件效果：气血 +22%、双防 +12%"
        },
        {
          "hook": "ON_HP_LOSS",
          "pieces": 6,
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "GAIN_RP",
              "value": 3,
              "desc": "受击额外获得 3 RP"
            }
          ],
          "desc": "6件效果：受击 RP +3"
        }
      ]
    },
    {
      "id": "set_common_04",
      "name": "追风套",
      "quality": null,
      "slot": null,
      "slots": [
        "weapon",
        "head",
        "robe",
        "boots",
        "jade",
        "bracelet"
      ],
      "mainStat": null,
      "mainValue": 0,
      "affixPool": [],
      "pieces": 6,
      "triggerPieces": [
        2,
        4,
        6
      ],
      "tierMode": "highest",
      "category": "common",
      "secretOnly": false,
      "acquisition": "声望可直购",
      "positioning": "速度控制",
      "powerBonus": {
        "2": 0.02,
        "4": 0.04,
        "6": 0.06
      },
      "effects": {
        "2": {
          "name": "2件效果",
          "desc": "速度 +8%"
        },
        "4": {
          "name": "4件效果",
          "desc": "速度 +12%、状态命中 +6%"
        },
        "6": {
          "name": "6件效果",
          "desc": "速度 +18%、状态命中 +10%、首回合行动 RP +5"
        }
      },
      "desc": "通用套装（声望可直购、纯属性加成、无专属机制），6部位、2/4/6件触发，取已达到的最高档生效（不逐档累加），与秘境专属套混穿各自独立结算；百分比加成作用于 3.1 派生后属性；有效战力加成 2/4/6 件分别 +2%/+4%/+6%。2件：速度 +8%；4件：速度 +12%、状态命中 +6%；6件：速度 +18%、状态命中 +10%、首回合行动 RP +5。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "pieces": 2,
          "when": {
            "expr": "true"
          },
          "oncePer": "battle",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "speed",
              "mode": "mul",
              "value": 0.08,
              "desc": "速度 +8%"
            }
          ],
          "desc": "2件效果：速度 +8%"
        },
        {
          "hook": "ON_BATTLE_INIT",
          "pieces": 4,
          "when": {
            "expr": "true"
          },
          "oncePer": "battle",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "speed",
              "mode": "mul",
              "value": 0.12,
              "desc": "速度 +12%"
            },
            {
              "op": "MOD_STAT",
              "stat": "statusHit",
              "mode": "add",
              "value": 0.06,
              "desc": "状态命中 +6%"
            }
          ],
          "desc": "4件效果：速度 +12%、状态命中 +6%"
        },
        {
          "hook": "ON_BATTLE_INIT",
          "pieces": 6,
          "when": {
            "expr": "true"
          },
          "oncePer": "battle",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "speed",
              "mode": "mul",
              "value": 0.18,
              "desc": "速度 +18%"
            },
            {
              "op": "MOD_STAT",
              "stat": "statusHit",
              "mode": "add",
              "value": 0.1,
              "desc": "状态命中 +10%"
            }
          ],
          "desc": "6件效果：速度 +18%、状态命中 +10%"
        },
        {
          "hook": "ON_ACTION_DONE",
          "pieces": 6,
          "when": {
            "expr": "state.round == 1"
          },
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "GAIN_RP",
              "value": 5,
              "desc": "首回合行动额外获得 5 RP"
            }
          ],
          "desc": "6件效果：首回合行动 RP +5"
        }
      ]
    },
    {
      "id": "set_secret_01",
      "name": "霄河剑影套",
      "quality": null,
      "slot": null,
      "slots": [
        "weapon",
        "head",
        "robe",
        "boots",
        "jade",
        "bracelet"
      ],
      "equipmentNames": {
        "weapon": "霄河剑",
        "head": "碎星冠",
        "robe": "流金袍",
        "boots": "蹑云靴",
        "jade": "映月佩",
        "bracelet": "破风镯"
      },
      "mainStat": null,
      "mainValue": 0,
      "mainStatAllocation": {
        "weapon": "物攻",
        "head": "气血",
        "robe": "物防",
        "boots": "速度",
        "jade": "物攻",
        "bracelet": "法防"
      },
      "affixPool": [
        "speed",
        "hp",
        "atkPhys",
        "critRate",
        "hit",
        "statusHit"
      ],
      "affixPoolNames": [
        "速度",
        "气血",
        "物攻",
        "暴击率",
        "命中",
        "状态命中"
      ],
      "pieces": 6,
      "triggerPieces": [
        2,
        4,
        6
      ],
      "tierMode": "highest",
      "category": "secret",
      "secretOnly": true,
      "acquisition": "仅秘境精英层掉落，不可声望直购",
      "dropScene": "秘境精英层",
      "element": "metal",
      "positioning": "金·输出（物理群攻、破甲）",
      "powerBonus": {
        "2": 0.03,
        "4": 0.06,
        "6": 0.1
      },
      "effects": {
        "2": {
          "name": "2件效果",
          "desc": "物攻 +8%"
        },
        "4": {
          "name": "4件效果",
          "desc": "攻击 30% 概率附加 1 层裂甲（已满层时改为刷新持续时间）"
        },
        "6": {
          "name": "6件效果",
          "desc": "每层剑意额外 +1% 伤害，且切换目标时剑意不消失、仅层数向下取整减半并立即重新绑定新目标"
        }
      },
      "desc": "秘境专属套装（仅秘境精英层掉落、不可声望直购），6部位：霄河剑/碎星冠/流金袍/蹑云靴/映月佩/破风镯；主属性分配：武器物攻、头冠气血、法袍物防、鞋子速度、玉佩物攻、护镯法防；可选副词条池（6选）：速度、气血、物攻、暴击率、命中、状态命中。品质只影响主属性数值与副词条数，套装效果固定不随品质改变；2/4/6件触发，取最高档生效，有效战力加成 +3%/+6%/+10%。2件：物攻 +8%；4件：攻击 30% 概率附加 1 层裂甲（已满层时改为刷新持续时间）；6件：每层剑意额外 +1% 伤害，且切换目标时剑意不消失、仅层数向下取整减半并立即重新绑定新目标。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "pieces": 2,
          "when": {
            "expr": "true"
          },
          "oncePer": "battle",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "atkPhys",
              "mode": "mul",
              "value": 0.08,
              "desc": "物攻 +8%"
            }
          ],
          "desc": "2件效果：物攻 +8%"
        },
        {
          "hook": "ON_ACTION_DONE",
          "pieces": 4,
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "armorBreak",
              "stacks": 1,
              "turns": 2,
              "chance": 0.3,
              "overflow": "REFRESH_STATUS",
              "desc": "攻击 30% 概率附加 1 层裂甲；已满层时改为刷新持续时间（每层 2 回合）"
            }
          ],
          "desc": "4件效果：攻击 30% 概率附加 1 层裂甲（已满层时改为刷新持续时间）"
        },
        {
          "hook": "PRE_DAMAGE",
          "pieces": 6,
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "damageDealt",
              "mode": "add",
              "expr": "mark('jianyi') * 0.01",
              "desc": "每层剑意额外 +1% 伤害"
            }
          ],
          "desc": "6件效果：每层剑意额外 +1% 伤害"
        },
        {
          "hook": "ON_COMMAND",
          "pieces": 6,
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_MARK",
              "mark": "jianyi",
              "mode": "halveFloorRebind",
              "desc": "切换目标时剑意不清除，仅层数向下取整减半并立即重新绑定新目标（替代默认切目标清零）"
            }
          ],
          "desc": "6件效果：切换目标时剑意不消失、仅层数向下取整减半并立即重新绑定新目标"
        }
      ]
    },
    {
      "id": "set_secret_02",
      "name": "青萝缠心套",
      "quality": null,
      "slot": null,
      "slots": [
        "weapon",
        "head",
        "robe",
        "boots",
        "jade",
        "bracelet"
      ],
      "equipmentNames": {
        "weapon": "缠藤杖",
        "head": "凝露冠",
        "robe": "青萝袍",
        "boots": "踏草鞋",
        "jade": "百草佩",
        "bracelet": "护心镯"
      },
      "mainStat": null,
      "mainValue": 0,
      "mainStatAllocation": {
        "weapon": "法攻",
        "head": "气血",
        "robe": "法防",
        "boots": "速度",
        "jade": "气血",
        "bracelet": "物防"
      },
      "affixPool": [
        "speed",
        "hp",
        "atkMag",
        "statusHit",
        "healBonus",
        "dodgeRate"
      ],
      "affixPoolNames": [
        "速度",
        "气血",
        "法攻",
        "状态命中",
        "治疗加成",
        "闪避率"
      ],
      "pieces": 6,
      "triggerPieces": [
        2,
        4,
        6
      ],
      "tierMode": "highest",
      "category": "secret",
      "secretOnly": true,
      "acquisition": "仅秘境普通层掉落，不可声望直购",
      "dropScene": "秘境普通层",
      "element": "wood",
      "positioning": "木·毒奶（治疗、持续伤害）",
      "powerBonus": {
        "2": 0.03,
        "4": 0.06,
        "6": 0.1
      },
      "effects": {
        "2": {
          "name": "2件效果",
          "desc": "治疗效果 +10%"
        },
        "4": {
          "name": "4件效果",
          "desc": "藤毒叠加上限 +1 层且扩散至相邻目标"
        },
        "6": {
          "name": "6件效果",
          "desc": "扶起倒地单位时，目标立即获得 1 层回春"
        }
      },
      "desc": "秘境专属套装（仅秘境普通层掉落、不可声望直购），6部位：缠藤杖/凝露冠/青萝袍/踏草鞋/百草佩/护心镯；主属性分配：武器法攻、头冠气血、法袍法防、鞋子速度、玉佩气血、护镯物防；可选副词条池（6选）：速度、气血、法攻、状态命中、治疗加成、闪避率。品质只影响主属性数值与副词条数，套装效果固定不随品质改变；2/4/6件触发，取最高档生效，有效战力加成 +3%/+6%/+10%。2件：治疗效果 +10%；4件：藤毒叠加上限 +1 层且扩散至相邻目标（相邻＝编组序号 ±1 的存活单位）；6件：扶起倒地单位时，目标立即获得 1 层回春。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "pieces": 2,
          "when": {
            "expr": "true"
          },
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "healEffect",
              "mode": "mul",
              "value": 0.1,
              "desc": "治疗效果 +10%"
            }
          ],
          "desc": "2件效果：治疗效果 +10%"
        },
        {
          "hook": "ON_BATTLE_INIT",
          "pieces": 4,
          "when": {
            "expr": "true"
          },
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "SET_FLAG",
              "key": "vinePoisonStacksMaxBonus",
              "value": 1,
              "desc": "藤毒叠加上限 +1 层（由 3 层提升至 4 层）"
            }
          ],
          "desc": "4件效果：藤毒叠加上限 +1 层"
        },
        {
          "hook": "ON_STATUS_ATTACH",
          "pieces": 4,
          "when": {
            "expr": "stacks('vinePoison') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "vinePoison",
              "stacks": 1,
              "turns": 3,
              "targetScope": "adjacent",
              "desc": "藤毒扩散至相邻目标（编组序号 ±1 的存活单位，每层独立 3 回合）"
            }
          ],
          "desc": "4件效果：藤毒扩散至相邻目标"
        },
        {
          "hook": "ON_DOWNED",
          "pieces": 6,
          "when": {
            "expr": "flag('revived') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_MARK",
              "mark": "rejuvenation",
              "stacks": 1,
              "desc": "扶起倒地单位时，目标立即获得 1 层回春"
            }
          ],
          "desc": "6件效果：扶起倒地单位时，目标立即获得 1 层回春"
        }
      ]
    },
    {
      "id": "set_secret_03",
      "name": "寒汐凝冰套",
      "quality": null,
      "slot": null,
      "slots": [
        "weapon",
        "head",
        "robe",
        "boots",
        "jade",
        "bracelet"
      ],
      "equipmentNames": {
        "weapon": "寒汐杖",
        "head": "凝冰冠",
        "robe": "流霜袍",
        "boots": "渡水靴",
        "jade": "映雪佩",
        "bracelet": "寒冰镯"
      },
      "mainStat": null,
      "mainValue": 0,
      "mainStatAllocation": {
        "weapon": "法攻",
        "head": "气血",
        "robe": "法防",
        "boots": "速度",
        "jade": "速度",
        "bracelet": "物防"
      },
      "affixPool": [
        "speed",
        "hp",
        "atkMag",
        "statusHit",
        "dodgeRate",
        "maxMp"
      ],
      "affixPoolNames": [
        "速度",
        "气血",
        "法攻",
        "状态命中",
        "闪避率",
        "MP 上限"
      ],
      "pieces": 6,
      "triggerPieces": [
        2,
        4,
        6
      ],
      "tierMode": "highest",
      "category": "secret",
      "secretOnly": true,
      "acquisition": "仅秘境精英层掉落，不可声望直购",
      "dropScene": "秘境精英层",
      "element": "water",
      "positioning": "水·控制（控制、减速）",
      "powerBonus": {
        "2": 0.03,
        "4": 0.06,
        "6": 0.1
      },
      "effects": {
        "2": {
          "name": "2件效果",
          "desc": "状态命中 +15%"
        },
        "4": {
          "name": "4件效果",
          "desc": "寒霜叠到 2 层后，再次附加的冰封转化概率由 65% 提升至 100%"
        },
        "6": {
          "name": "6件效果",
          "desc": "冰封目标时 50% 概率延长 1 回合"
        }
      },
      "desc": "秘境专属套装（仅秘境精英层掉落、不可声望直购），6部位：寒汐杖/凝冰冠/流霜袍/渡水靴/映雪佩/寒冰镯；主属性分配：武器法攻、头冠气血、法袍法防、鞋子速度、玉佩速度、护镯物防；可选副词条池（6选）：速度、气血、法攻、状态命中、闪避率、MP 上限。品质只影响主属性数值与副词条数，套装效果固定不随品质改变；2/4/6件触发，取最高档生效，有效战力加成 +3%/+6%/+10%。2件：状态命中 +15%；4件：寒霜叠到 2 层后，再次附加的冰封转化概率由 65% 提升至 100%；6件：冰封目标时 50% 概率延长 1 回合。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "pieces": 2,
          "when": {
            "expr": "true"
          },
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "statusHit",
              "mode": "add",
              "value": 0.15,
              "desc": "状态命中 +15%"
            }
          ],
          "desc": "2件效果：状态命中 +15%"
        },
        {
          "hook": "ON_STATUS_ATTACH",
          "pieces": 6,
          "when": {
            "expr": "has('freeze') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "REFRESH_STATUS",
              "statusId": "freeze",
              "extendTurns": 1,
              "chance": 0.5,
              "desc": "冰封目标时 50% 概率延长 1 回合"
            }
          ],
          "desc": "6件效果：冰封目标时 50% 概率延长 1 回合"
        }
      ]
    },
    {
      "id": "set_secret_04",
      "name": "焚炎燎原套",
      "quality": null,
      "slot": null,
      "slots": [
        "weapon",
        "head",
        "robe",
        "boots",
        "jade",
        "bracelet"
      ],
      "equipmentNames": {
        "weapon": "焚炎刀",
        "head": "烈阳冠",
        "robe": "赤焰袍",
        "boots": "奔火靴",
        "jade": "流火佩",
        "bracelet": "灼心镯"
      },
      "mainStat": null,
      "mainValue": 0,
      "mainStatAllocation": {
        "weapon": "物攻",
        "head": "气血",
        "robe": "物防",
        "boots": "速度",
        "jade": "物攻",
        "bracelet": "法防"
      },
      "affixPool": [
        "speed",
        "hp",
        "atkPhys",
        "critRate",
        "critDamage",
        "hit"
      ],
      "affixPoolNames": [
        "速度",
        "气血",
        "物攻",
        "暴击率",
        "暴击伤害",
        "命中"
      ],
      "pieces": 6,
      "triggerPieces": [
        2,
        4,
        6
      ],
      "tierMode": "highest",
      "category": "secret",
      "secretOnly": true,
      "acquisition": "仅秘境 Boss 掉落，不可声望直购",
      "dropScene": "秘境 Boss 掉落",
      "element": "fire",
      "positioning": "火·爆发（物理爆发、灼烧）",
      "powerBonus": {
        "2": 0.03,
        "4": 0.06,
        "6": 0.1
      },
      "effects": {
        "2": {
          "name": "2件效果",
          "desc": "暴击率 +8%"
        },
        "4": {
          "name": "4件效果",
          "desc": "暴击时 40% 概率使目标灼烧层数翻倍"
        },
        "6": {
          "name": "6件效果",
          "desc": "击杀目标后立即对敌方全体附加 1 层灼烧"
        }
      },
      "desc": "秘境专属套装（仅秘境 Boss 掉落、不可声望直购），6部位：焚炎刀/烈阳冠/赤焰袍/奔火靴/流火佩/灼心镯；主属性分配：武器物攻、头冠气血、法袍物防、鞋子速度、玉佩物攻、护镯法防；可选副词条池（6选）：速度、气血、物攻、暴击率、暴击伤害、命中。品质只影响主属性数值与副词条数，套装效果固定不随品质改变；2/4/6件触发，取最高档生效，有效战力加成 +3%/+6%/+10%。2件：暴击率 +8%；4件：暴击时 40% 概率使目标灼烧层数翻倍；6件：击杀目标后立即对敌方全体附加 1 层灼烧。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "pieces": 2,
          "when": {
            "expr": "true"
          },
          "oncePer": "battle",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "critRate",
              "mode": "add",
              "value": 0.08,
              "desc": "暴击率 +8%"
            }
          ],
          "desc": "2件效果：暴击率 +8%"
        },
        {
          "hook": "ON_HP_LOSS",
          "pieces": 4,
          "when": {
            "expr": "has('burn') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "STACK_STATUS",
              "statusId": "burn",
              "mode": "double",
              "chance": 0.4,
              "trigger": "crit",
              "desc": "暴击时 40% 概率使目标灼烧层数翻倍"
            }
          ],
          "desc": "4件效果：暴击时 40% 概率使目标灼烧层数翻倍"
        },
        {
          "hook": "ON_ACTION_DONE",
          "pieces": 6,
          "when": {
            "expr": "flag('targetKilled') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "burn",
              "stacks": 1,
              "turns": 3,
              "targetScope": "enemyAll",
              "desc": "击杀目标后立即对敌方全体附加 1 层灼烧（3 回合可刷新）"
            }
          ],
          "desc": "6件效果：击杀目标后立即对敌方全体附加 1 层灼烧"
        }
      ]
    },
    {
      "id": "set_secret_05",
      "name": "磐岩守心套",
      "quality": null,
      "slot": null,
      "slots": [
        "weapon",
        "head",
        "robe",
        "boots",
        "jade",
        "bracelet"
      ],
      "equipmentNames": {
        "weapon": "磐岩杵",
        "head": "镇岳冠",
        "robe": "厚土袍",
        "boots": "踏山靴",
        "jade": "镇地佩",
        "bracelet": "磐石镯"
      },
      "mainStat": null,
      "mainValue": 0,
      "mainStatAllocation": {
        "weapon": "物攻",
        "head": "气血",
        "robe": "物防",
        "boots": "速度",
        "jade": "气血",
        "bracelet": "法防"
      },
      "affixPool": [
        "hp",
        "defPhys",
        "defMag",
        "statusResist",
        "tauntTurns",
        "shieldAbsorb"
      ],
      "affixPoolNames": [
        "气血",
        "物防",
        "法防",
        "状态抵抗",
        "嘲讽持续回合",
        "护盾吸收量"
      ],
      "pieces": 6,
      "triggerPieces": [
        2,
        4,
        6
      ],
      "tierMode": "highest",
      "category": "secret",
      "secretOnly": true,
      "acquisition": "仅秘境普通层掉落，不可声望直购",
      "dropScene": "秘境普通层",
      "element": "earth",
      "positioning": "土·坦克（坦克、护盾、嘲讽）",
      "powerBonus": {
        "2": 0.03,
        "4": 0.06,
        "6": 0.1
      },
      "effects": {
        "2": {
          "name": "2件效果",
          "desc": "最大气血 +12%"
        },
        "4": {
          "name": "4件效果",
          "desc": "护盾被打破时反震攻击者 10% 最大气血伤害"
        },
        "6": {
          "name": "6件效果",
          "desc": "嘲讽期间自身受到伤害 −20%，且每回合回复 5% 气血"
        }
      },
      "desc": "秘境专属套装（仅秘境普通层掉落、不可声望直购），6部位：磐岩杵/镇岳冠/厚土袍/踏山靴/镇地佩/磐石镯；主属性分配：武器物攻、头冠气血、法袍物防、鞋子速度、玉佩气血、护镯法防；可选副词条池（6选）：气血、物防、法防、状态抵抗、嘲讽持续回合、护盾吸收量。品质只影响主属性数值与副词条数，套装效果固定不随品质改变；2/4/6件触发，取最高档生效，有效战力加成 +3%/+6%/+10%。2件：最大气血 +12%；4件：护盾被打破时反震攻击者 10% 最大气血伤害；6件：嘲讽期间自身受到伤害 −20%，且每回合回复 5% 气血。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "pieces": 2,
          "when": {
            "expr": "true"
          },
          "oncePer": "battle",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "maxHp",
              "mode": "mul",
              "value": 0.12,
              "desc": "最大气血 +12%"
            }
          ],
          "desc": "2件效果：最大气血 +12%"
        },
        {
          "hook": "APPLY_SHIELD",
          "pieces": 4,
          "when": {
            "expr": "flag('shieldBroken') >= 1"
          },
          "oncePer": "round",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "DAMAGE",
              "targetScope": "attacker",
              "basis": "targetMaxHp",
              "ratio": 0.1,
              "desc": "护盾被打破时反震攻击者 10% 最大气血伤害"
            }
          ],
          "desc": "4件效果：护盾被打破时反震攻击者 10% 最大气血伤害"
        },
        {
          "hook": "PRE_DAMAGE",
          "pieces": 6,
          "when": {
            "expr": "has('taunt') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "damageTaken",
              "mode": "mul",
              "value": 0.8,
              "desc": "嘲讽期间自身受到伤害 −20%"
            }
          ],
          "desc": "6件效果：嘲讽期间自身受到伤害 −20%"
        },
        {
          "hook": "ON_TURN_END",
          "pieces": 6,
          "when": {
            "expr": "has('taunt') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "HEAL",
              "target": "self",
              "basis": "selfMaxHp",
              "ratio": 0.05,
              "desc": "嘲讽期间每回合回复 5% 气血"
            }
          ],
          "desc": "6件效果：嘲讽期间每回合回复 5% 气血"
        }
      ]
    },
    {
      "id": "set_secret_06",
      "name": "猎血追命套",
      "quality": null,
      "slot": null,
      "slots": [
        "weapon",
        "head",
        "robe",
        "boots",
        "jade",
        "bracelet"
      ],
      "equipmentNames": {
        "weapon": "追命刃",
        "head": "猎血冠",
        "robe": "夜行袍",
        "boots": "疾风靴",
        "jade": "噬魂佩",
        "bracelet": "锁魂镯"
      },
      "mainStat": null,
      "mainValue": 0,
      "mainStatAllocation": {
        "weapon": "双攻",
        "head": "气血",
        "robe": "双防",
        "boots": "速度",
        "jade": "双攻",
        "bracelet": "双防"
      },
      "affixPool": [
        "critRate",
        "critDamage",
        "lifesteal",
        "speed",
        "hit",
        "hp"
      ],
      "affixPoolNames": [
        "暴击率",
        "暴击伤害",
        "吸血率",
        "速度",
        "命中",
        "气血"
      ],
      "pieces": 6,
      "triggerPieces": [
        2,
        4,
        6
      ],
      "tierMode": "highest",
      "category": "secret",
      "secretOnly": true,
      "acquisition": "仅秘境 Boss 掉落，不可声望直购",
      "dropScene": "秘境 Boss 掉落",
      "element": "none",
      "positioning": "通用·暴击吸血（全输出通用）",
      "powerBonus": {
        "2": 0.03,
        "4": 0.06,
        "6": 0.1
      },
      "effects": {
        "2": {
          "name": "2件效果",
          "desc": "暴击伤害 +15%"
        },
        "4": {
          "name": "4件效果",
          "desc": "造成伤害的 15% 转化为自身气血"
        },
        "6": {
          "name": "6件效果",
          "desc": "击杀目标后立即回复 20% 最大气血与 20 点 RP"
        }
      },
      "desc": "秘境专属套装（仅秘境 Boss 掉落、不可声望直购），6部位：追命刃/猎血冠/夜行袍/疾风靴/噬魂佩/锁魂镯；主属性分配：武器双攻、头冠气血、法袍双防、鞋子速度、玉佩双攻、护镯双防；可选副词条池（6选）：暴击率、暴击伤害、吸血率、速度、命中、气血。品质只影响主属性数值与副词条数，套装效果固定不随品质改变；2/4/6件触发，取最高档生效，有效战力加成 +3%/+6%/+10%。2件：暴击伤害 +15%；4件：造成伤害的 15% 转化为自身气血；6件：击杀目标后立即回复 20% 最大气血与 20 点 RP（行动外 RP 来源，不受「≥100 不再增加」限制，受 200 上限钳制）。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "pieces": 2,
          "when": {
            "expr": "true"
          },
          "oncePer": "battle",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "critDamage",
              "mode": "add",
              "value": 0.15,
              "desc": "暴击伤害 +15%"
            }
          ],
          "desc": "2件效果：暴击伤害 +15%"
        },
        {
          "hook": "ON_HP_LOSS",
          "pieces": 4,
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "HEAL",
              "target": "self",
              "basis": "damageDealt",
              "ratio": 0.15,
              "desc": "造成伤害的 15% 转化为自身气血"
            }
          ],
          "desc": "4件效果：造成伤害的 15% 转化为自身气血"
        },
        {
          "hook": "ON_ACTION_DONE",
          "pieces": 6,
          "when": {
            "expr": "flag('targetKilled') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "HEAL",
              "target": "self",
              "basis": "selfMaxHp",
              "ratio": 0.2,
              "desc": "击杀目标后立即回复 20% 最大气血"
            },
            {
              "op": "GAIN_RP",
              "value": 20,
              "outOfAction": true,
              "cap": 200,
              "desc": "击杀目标后立即获得 20 点 RP（行动外来源，上限 200）"
            }
          ],
          "desc": "6件效果：击杀目标后立即回复 20% 最大气血与 20 点 RP"
        }
      ]
    },
    {
      "id": "set_secret_07",
      "name": "流云无相套",
      "quality": null,
      "slot": null,
      "slots": [
        "weapon",
        "head",
        "robe",
        "boots",
        "jade",
        "bracelet"
      ],
      "equipmentNames": {
        "weapon": "拂云帚",
        "head": "无相冠",
        "robe": "流云袍",
        "boots": "步虚靴",
        "jade": "清心佩",
        "bracelet": "无尘镯"
      },
      "mainStat": null,
      "mainValue": 0,
      "mainStatAllocation": {
        "weapon": "法攻",
        "head": "气血",
        "robe": "法防",
        "boots": "速度",
        "jade": "气血",
        "bracelet": "物防"
      },
      "affixPool": [
        "statusResist",
        "healBonus",
        "speed",
        "hp",
        "dodgeRate",
        "maxMp"
      ],
      "affixPoolNames": [
        "状态抵抗",
        "治疗加成",
        "速度",
        "气血",
        "闪避率",
        "MP 上限"
      ],
      "pieces": 6,
      "triggerPieces": [
        2,
        4,
        6
      ],
      "tierMode": "highest",
      "category": "secret",
      "secretOnly": true,
      "acquisition": "仅秘境事件房掉落，不可声望直购",
      "dropScene": "秘境事件房",
      "element": "none",
      "positioning": "通用·辅助（全门派辅助）",
      "powerBonus": {
        "2": 0.03,
        "4": 0.06,
        "6": 0.1
      },
      "effects": {
        "2": {
          "name": "2件效果",
          "desc": "状态抵抗 +15%"
        },
        "4": {
          "name": "4件效果",
          "desc": "释放净化技能时额外回复目标 10% 最大气血"
        },
        "6": {
          "name": "6件效果",
          "desc": "每回合开始时自动清除自身 1 个负面状态"
        }
      },
      "desc": "秘境专属套装（仅秘境事件房掉落、不可声望直购），6部位：拂云帚/无相冠/流云袍/步虚靴/清心佩/无尘镯；主属性分配：武器法攻、头冠气血、法袍法防、鞋子速度、玉佩气血、护镯物防；可选副词条池（6选）：状态抵抗、治疗加成、速度、气血、闪避率、MP 上限。品质只影响主属性数值与副词条数，套装效果固定不随品质改变；2/4/6件触发，取最高档生效，有效战力加成 +3%/+6%/+10%。2件：状态抵抗 +15%；4件：释放净化技能时额外回复目标 10% 最大气血；6件：每回合开始时自动清除自身 1 个负面状态（不含倒地／阵亡／灵契断绝）。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "pieces": 2,
          "when": {
            "expr": "true"
          },
          "oncePer": "battle",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "statusResist",
              "mode": "add",
              "value": 0.15,
              "desc": "状态抵抗 +15%"
            }
          ],
          "desc": "2件效果：状态抵抗 +15%"
        },
        {
          "hook": "ON_ACTION_DONE",
          "pieces": 4,
          "when": {
            "expr": "flag('cleanseSkill') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "HEAL",
              "basis": "targetMaxHp",
              "ratio": 0.1,
              "desc": "释放净化技能时额外回复目标 10% 最大气血"
            }
          ],
          "desc": "4件效果：释放净化技能时额外回复目标 10% 最大气血"
        },
        {
          "hook": "ON_ROUND_START",
          "pieces": 6,
          "when": {
            "expr": "true"
          },
          "oncePer": "round",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "CLEANSE",
              "count": 1,
              "exclude": [
                "DOWNED",
                "DEAD",
                "SEVERED",
                "DORMANT"
              ],
              "desc": "每回合开始时自动清除自身 1 个负面状态（不含倒地／阵亡／灵契断绝）"
            }
          ],
          "desc": "6件效果：每回合开始时自动清除自身 1 个负面状态"
        }
      ]
    }
  ],
  "artifacts": [
    {
      "id": "butianyu",
      "name": "补天玉",
      "trigger": "最后站立人物倒地时，在全灭判负前触发；倒地结算 → 补天玉检查 → 全灭判负",
      "limits": {
        "perBattle": 1,
        "perRound": null,
        "heroOnly": true,
        "petApplicable": false,
        "reviveHpRatio": 0.2,
        "regenTurns": 3,
        "regenPerTurnRatio": 0.1,
        "preventsWipe": true,
        "desc": "每场 1 次；仅人物可用（灵宠不适用补天玉）；扶起至 20% 气血 + 3 回合每回合回 10%；最后站立人物倒地时可阻止全灭判负"
      },
      "score": {
        "formula": "S = Σattr×1.0 + V_effect + Σk_j + R_base",
        "rBase": {
          "fan": 0,
          "liang": 5,
          "zhen": 12,
          "ji": 22,
          "xian": 35
        },
        "kRule": "主动交互 −3、每场 1 次 −2、CD −1/回合",
        "kModifiers": {
          "activeInteraction": 0,
          "perBattleOnce": -2,
          "cooldownPerTurn": 0
        },
        "vEffect": 40,
        "vEffectDesc": "补天玉(扶起+阻止判负)40",
        "zhenBaseline": 50,
        "xianBonus": 23,
        "desc": "评分公式 S = Σattr×1.0 + V_effect + Σk_j + R_base；R_base 凡/良/珍/极/仙 = 0/5/12/22/35；修正 k：主动交互 −3、每场 1 次 −2、CD −1/回合；V_effect 补天玉(扶起+阻止判负)40；珍品基准分值 50；仙品同款 +23"
      },
      "desc": "人物倒地扶起至 20% 气血 + 3 回合每回合回 10%，每场 1 次；最后站立人物倒地时可在全灭判负前触发阻止判负。严格顺序：倒地结算 → 补天玉检查 → 全灭判负；灵宠不适用补天玉（R13）。评分 S = Σattr×1.0 + V_effect + Σk_j + R_base，V_effect=40，每场 1 次 k=−2，珍品基准 50，仙品同款 +23。",
      "hooks": [
        {
          "hook": "ON_DOWNED",
          "when": {
            "expr": "flag('lastStandingHero') >= 1"
          },
          "oncePer": "battle",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "REVIVE",
              "hpRatio": 0.2,
              "clearNegativeHp": true,
              "desc": "将倒地人物扶起至 20% 气血，清除负血并脱离倒地"
            },
            {
              "op": "SET_FLAG",
              "key": "butianyuRegenTurns",
              "value": 3,
              "desc": "标记 3 回合每回合回复 10% 气血"
            }
          ],
          "desc": "补天玉触发：最后站立人物倒地时扶起至 20% 气血并清除负血"
        },
        {
          "hook": "ON_TURN_END",
          "when": {
            "expr": "flag('butianyuRegenTurns') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "HEAL",
              "basis": "selfMaxHp",
              "ratio": 0.1,
              "desc": "每回合回复 10% 最大气血，持续 3 回合"
            }
          ],
          "desc": "补天玉后续回复：3 回合每回合回 10% 气血"
        },
        {
          "hook": "CHECK_WIN",
          "when": {
            "expr": "flag('butianyuTriggered') >= 1"
          },
          "oncePer": "battle",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "EMIT_EVENT",
              "type": "REVIVE",
              "desc": "补天玉在倒地结算后、全灭判负前触发，阻止判负"
            }
          ],
          "desc": "补天玉阻止判负（R13 判定顺序：倒地结算 → 补天玉检查 → 全灭判负）"
        }
      ]
    },
    {
      "id": "leiyingu",
      "name": "雷音鼓",
      "trigger": "每 3 回合开始时触发回合级法宝",
      "limits": {
        "perBattle": null,
        "perRound": 1,
        "everyNRounds": 3,
        "cooldownTurns": 0,
        "targetScope": "enemyAll",
        "multiplier": 0.6,
        "attackStat": "atkMag",
        "desc": "每 3 回合敌方全体 60% 法攻伤害；每回合各限 1 次，无每场次数上限"
      },
      "score": {
        "formula": "S = Σattr×1.0 + V_effect + Σk_j + R_base",
        "rBase": {
          "fan": 0,
          "liang": 5,
          "zhen": 12,
          "ji": 22,
          "xian": 35
        },
        "kRule": "主动交互 −3、每场 1 次 −2、CD −1/回合",
        "kModifiers": {
          "activeInteraction": 0,
          "perBattleOnce": 0,
          "cooldownPerTurn": 0
        },
        "vEffect": 28,
        "vEffectDesc": "雷音鼓(全体周期伤害)28",
        "zhenBaseline": 40,
        "xianBonus": 23,
        "desc": "评分公式 S = Σattr×1.0 + V_effect + Σk_j + R_base；R_base 凡/良/珍/极/仙 = 0/5/12/22/35；修正 k：主动交互 −3、每场 1 次 −2、CD −1/回合；V_effect 雷音鼓(全体周期伤害)28；珍品基准分值 40；仙品同款 +23"
      },
      "desc": "默认被动触发不占回合：每 3 回合敌方全体 60% 法攻伤害（回合开始触发回合级法宝）。评分 S = Σattr×1.0 + V_effect + Σk_j + R_base，V_effect=28，珍品基准 40，仙品同款 +23。",
      "hooks": [
        {
          "hook": "ON_ROUND_START",
          "when": {
            "expr": "state.round > 0 && (state.round % 3) == 0"
          },
          "oncePer": "round",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "DAMAGE",
              "targetScope": "enemyAll",
              "multiplier": 0.6,
              "attackStat": "atkMag",
              "desc": "对敌方全体造成 60% 法攻伤害"
            }
          ],
          "desc": "每 3 回合开始时对敌方全体造成 60% 法攻伤害"
        }
      ]
    },
    {
      "id": "lihuojing",
      "name": "离火镜",
      "trigger": "受击（命中成立）时 30% 概率反弹 50% 伤害；护盾吸收后仍反弹",
      "limits": {
        "perBattle": null,
        "perRound": null,
        "chance": 0.3,
        "reflectRatio": 0.5,
        "reflectMaxDepth": 2,
        "desc": "受击 30% 反弹 50%；反弹以「受击」（命中成立）触发，护盾吸收后仍反弹；反噬深度 ≤2、反噬伤害不触发法宝、控制类不可由反噬附着"
      },
      "score": {
        "formula": "S = Σattr×1.0 + V_effect + Σk_j + R_base",
        "rBase": {
          "fan": 0,
          "liang": 5,
          "zhen": 12,
          "ji": 22,
          "xian": 35
        },
        "kRule": "主动交互 −3、每场 1 次 −2、CD −1/回合",
        "kModifiers": {
          "activeInteraction": 0,
          "perBattleOnce": 0,
          "cooldownPerTurn": 0
        },
        "vEffect": 18,
        "vEffectDesc": "离火镜(受击反弹)18",
        "zhenBaseline": 30,
        "xianBonus": 23,
        "desc": "评分公式 S = Σattr×1.0 + V_effect + Σk_j + R_base；R_base 凡/良/珍/极/仙 = 0/5/12/22/35；修正 k：主动交互 −3、每场 1 次 −2、CD −1/回合；V_effect 离火镜(受击反弹)18；珍品基准分值 30；仙品同款 +23"
      },
      "desc": "默认被动触发不占回合：受击 30% 反弹 50% 伤害；按 4.3 反噬链结算（深度 ≤2，第 2 层概率与倍率减半，反噬伤害不触发法宝，控制类不可由反噬附着）。评分 S = Σattr×1.0 + V_effect + Σk_j + R_base，V_effect=18，珍品基准 30，仙品同款 +23。",
      "hooks": [
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "true"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "REFLECT",
              "chance": 0.3,
              "ratio": 0.5,
              "reflectMaxDepth": 2,
              "desc": "受击 30% 概率反弹 50% 伤害（反噬深度 ≤2，反噬伤害不触发法宝）"
            }
          ],
          "desc": "受击时 30% 反弹 50%，护盾吸收后仍触发"
        }
      ]
    },
    {
      "id": "xuanbingjian",
      "name": "玄冰鉴",
      "trigger": "敌方气血每次从 ≥25% 穿越至 <25% 时发起交互冰封 1 回合",
      "limits": {
        "perBattle": 2,
        "perSidePerRound": 1,
        "perRound": 1,
        "threshold": 0.25,
        "freezeTurns": 1,
        "fixedSuccess": true,
        "deadlineSec": 10,
        "clockSuspended": true,
        "desc": "每方每回合 1 次、每场 2 次；血量每次从 ≥25% 穿越至 <25% 记为一次落入，被治疗回 ≥25% 后可再次触发，受每回合次数上限约束；法宝控制固定成功；冰封结束不保留 1 层寒霜（法宝冰封除外）",
        "statusSpec": {
          "statusId": "freeze",
          "stacks": 1,
          "turns": 1,
          "noFrostOnExpire": true
        }
      },
      "interaction": {
        "type": "INTERACT_REQUEST",
        "name": "玄冰鉴交互选择",
        "prompt": "选择 1 名合格敌方目标冰封 1 回合，或放弃",
        "legalTargets": {
          "expr": "hp > 0 && hp / maxHp < 0.25 && flag('crossedBelow25') >= 1",
          "desc": "当前气血落入 (0,25%) 的合格敌方单位；血量每次从 ≥25% 穿越至 <25% 记为一次落入，被治疗回 ≥25% 后可再次触发，受每方每回合 1 次、每场 2 次约束"
        },
        "deadlineSec": 10,
        "clockSuspended": true,
        "timeoutAction": "ABANDON",
        "disconnectAction": "ABANDON",
        "abandonSemantics": "超时 10 秒、点击放弃或交互决策期间断线均视为放弃、不判负；等待期间服务端挂起战斗时钟",
        "options": [
          {
            "id": "freeze_target",
            "name": "冰封选定目标",
            "desc": "对合格目标施加冰封 1 回合；法宝控制固定成功；冰封结束不保留 1 层寒霜（法宝冰封除外）"
          },
          {
            "id": "abandon",
            "name": "放弃",
            "desc": "放弃本次交互选择，不判负"
          }
        ],
        "aiPolicy": {
          "name": "AI 自动选择",
          "desc": "AI 持有时按既定优先级自动选择，优先冰封速度最高／法攻最高的合格目标，不发起玩家请求",
          "priority": [
            "speed",
            "atkMag"
          ]
        },
        "desc": "交互请求携带合法目标列表 legalTargets[] 与 10 秒倒计时 deadlineTs，等待期间战斗时钟挂起；客户端提交 INTERACT_CHOICE，超时或断线视为放弃、不判负（7.4／7.5／R8）。"
      },
      "score": {
        "formula": "S = Σattr×1.0 + V_effect + Σk_j + R_base",
        "rBase": {
          "fan": 0,
          "liang": 5,
          "zhen": 12,
          "ji": 22,
          "xian": 35
        },
        "kRule": "主动交互 −3、每场 1 次 −2、CD −1/回合",
        "kModifiers": {
          "activeInteraction": -3,
          "perBattleOnce": 0,
          "cooldownPerTurn": 0
        },
        "vEffect": 30,
        "vEffectDesc": "玄冰鉴(交互强控)30",
        "zhenBaseline": 39,
        "zhenBaselineAI": 42,
        "xianBonus": 23,
        "desc": "评分公式 S = Σattr×1.0 + V_effect + Σk_j + R_base；R_base 凡/良/珍/极/仙 = 0/5/12/22/35；修正 k：主动交互 −3、每场 1 次 −2、CD −1/回合；V_effect 玄冰鉴(交互强控)30；珍品基准分值 39（AI 自动 42）；仙品同款 +23"
      },
      "desc": "敌方气血落入 (0,25%) 时交互冰封 1 回合，每方每回合 1 次、每场 2 次（R8）；「落入」判定：血量每次从 ≥25% 穿越至 <25% 记为一次落入，被治疗回 ≥25% 后可再次触发，受每回合次数上限约束。交互含合格目标列表、10 秒倒计时、放弃语义（超时／断线视为放弃、不判负，等待期间战斗时钟挂起）；法宝控制固定成功，冰封结束不保留 1 层寒霜；AI 持有时自动优先冰封速度最高／法攻最高的合格目标，不发起玩家请求。评分 S = Σattr×1.0 + V_effect + Σk_j + R_base，V_effect=30、主动交互 k=−3，珍品基准 39（AI 自动 42），仙品同款 +23。",
      "hooks": [
        {
          "hook": "ON_HP_LOSS",
          "when": {
            "expr": "flag('crossedBelow25') >= 1"
          },
          "oncePer": "round",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "SET_FLAG",
              "key": "pendingInteract",
              "value": "xuanbingjian",
              "desc": "敌方气血从 ≥25% 穿越至 <25%，标记待处理交互"
            },
            {
              "op": "EMIT_EVENT",
              "type": "INTERACT_REQUEST",
              "desc": "推送合格目标列表与 10 秒倒计时，等待期间战斗时钟挂起；超时或断线视为放弃、不判负"
            }
          ],
          "desc": "落入 (0,25%) 时发起玄冰鉴交互请求"
        }
      ]
    },
    {
      "id": "huichunhulu",
      "name": "回春葫芦",
      "trigger": "友方最低血量 <50% 且 >0 时治疗 40% 法攻，2 回合 CD",
      "limits": {
        "perBattle": null,
        "perRound": 1,
        "cooldownTurns": 2,
        "hpThreshold": 0.5,
        "targetHpAbove": 0,
        "targetScope": "lowestStandingAlly",
        "multiplier": 0.4,
        "attackStat": "atkMag",
        "desc": "友方最低血量 <50% 且 >0 时治疗 40% 法攻，2 回合 CD；仅作用于气血 >0 的友方单位"
      },
      "score": {
        "formula": "S = Σattr×1.0 + V_effect + Σk_j + R_base",
        "rBase": {
          "fan": 0,
          "liang": 5,
          "zhen": 12,
          "ji": 22,
          "xian": 35
        },
        "kRule": "主动交互 −3、每场 1 次 −2、CD −1/回合",
        "kModifiers": {
          "activeInteraction": 0,
          "perBattleOnce": 0,
          "cooldownPerTurn": -1,
          "cooldownTurns": 2
        },
        "vEffect": 20,
        "vEffectDesc": "回春葫芦(条件治疗)20",
        "zhenBaseline": 30,
        "xianBonus": 23,
        "desc": "评分公式 S = Σattr×1.0 + V_effect + Σk_j + R_base；R_base 凡/良/珍/极/仙 = 0/5/12/22/35；修正 k：主动交互 −3、每场 1 次 −2、CD −1/回合；V_effect 回春葫芦(条件治疗)20；珍品基准分值 30；仙品同款 +23"
      },
      "desc": "默认被动触发不占回合：友方最低血量 <50% 且 >0 时治疗 40% 法攻，2 回合 CD。评分 S = Σattr×1.0 + V_effect + Σk_j + R_base，V_effect=20、CD −1/回合，珍品基准 30，仙品同款 +23。",
      "hooks": [
        {
          "hook": "ON_ROUND_START",
          "when": {
            "expr": "flag('lowestAllyAbove0Below50') >= 1"
          },
          "oncePer": "round",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "HEAL",
              "targetScope": "lowestStandingAlly",
              "multiplier": 0.4,
              "attackStat": "atkMag",
              "cooldownTurns": 2,
              "desc": "治疗友方最低血量（<50% 且 >0）单位，治疗量 = 40% 法攻，2 回合 CD"
            }
          ],
          "desc": "友方最低血量 <50% 且 >0 时治疗 40% 法攻（2 回合 CD）"
        }
      ]
    },
    {
      "id": "shehunling",
      "name": "慑魂铃",
      "trigger": "第 1 回合敌方全体双攻 −15% 持续 3 回合，每场 1 次",
      "limits": {
        "perBattle": 1,
        "perRound": 1,
        "triggerRound": 1,
        "durationTurns": 3,
        "statusId": "atkDown",
        "targetScope": "enemyAll",
        "desc": "开场第 1 回合触发，敌方全体减攻（双攻 −15%）持续 3 回合，每场 1 次"
      },
      "score": {
        "formula": "S = Σattr×1.0 + V_effect + Σk_j + R_base",
        "rBase": {
          "fan": 0,
          "liang": 5,
          "zhen": 12,
          "ji": 22,
          "xian": 35
        },
        "kRule": "主动交互 −3、每场 1 次 −2、CD −1/回合",
        "kModifiers": {
          "activeInteraction": 0,
          "perBattleOnce": -2,
          "cooldownPerTurn": 0
        },
        "vEffect": 26,
        "vEffectDesc": "慑魂铃(开场群体减益)26",
        "zhenBaseline": 36,
        "xianBonus": 23,
        "desc": "评分公式 S = Σattr×1.0 + V_effect + Σk_j + R_base；R_base 凡/良/珍/极/仙 = 0/5/12/22/35；修正 k：主动交互 −3、每场 1 次 −2、CD −1/回合；V_effect 慑魂铃(开场群体减益)26；珍品基准分值 36；仙品同款 +23"
      },
      "desc": "默认被动触发不占回合：第 1 回合敌方全体双攻 −15% 持续 3 回合（减攻），每场 1 次。评分 S = Σattr×1.0 + V_effect + Σk_j + R_base，V_effect=26、每场 1 次 k=−2，珍品基准 36，仙品同款 +23。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "when": {
            "expr": "state.round == 1"
          },
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "atkDown",
              "stacks": 1,
              "turns": 3,
              "targetScope": "enemyAll",
              "desc": "第 1 回合敌方全体获得减攻（双攻 −15%，持续 3 回合）"
            }
          ],
          "desc": "开场第 1 回合敌方全体双攻 −15% 持续 3 回合，每场 1 次"
        }
      ]
    }
  ],
  "potions": [
    {
      "id": "huiyuan",
      "name": "回元丹",
      "count": 1,
      "effect": "目标回复 40% 最大气血，按目标治疗系数结算",
      "limits": {
        "perTeam": 1,
        "perPotionPerBattle": 1,
        "actionCost": 1,
        "targetScope": "chosenAlly",
        "targetStates": [
          "STANDING"
        ],
        "forbiddenStates": [
          "DOWNED",
          "DEAD",
          "SEVERED",
          "DORMANT"
        ],
        "healRatio": 0.4,
        "basis": "targetMaxHp",
        "applyTargetHealCoeff": true,
        "desc": "每队 1 瓶、每瓶每局 1 次、消耗 1 次行动；不可作用于倒地／阵亡／灵契断绝单位（灵契沉睡亦不可选中）"
      },
      "desc": "回元丹：目标回复 40% 最大气血，按目标治疗系数结算；不可作用于倒地／阵亡／灵契断绝单位。每队共 4 瓶（回元丹×1／清浊散×2／怒焰丹×1），每瓶每局 1 次，战斗中消耗 1 次行动使用；消耗后通过 PVE 结算或竞技点数兑换补充，不进入声望数值体系。",
      "hooks": [
        {
          "hook": "ON_COMMAND",
          "when": {
            "expr": "true"
          },
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "HEAL",
              "targetScope": "chosenAlly",
              "basis": "targetMaxHp",
              "ratio": 0.4,
              "applyTargetHealCoeff": true,
              "desc": "目标回复 40% 最大气血，按目标治疗系数结算"
            }
          ],
          "desc": "使用回元丹治疗目标 40% 最大气血（不可作用于倒地／阵亡／灵契断绝单位）"
        }
      ]
    },
    {
      "id": "qingzhuo",
      "name": "清浊散",
      "count": 2,
      "effect": "清除全部负面状态，含混乱／眩晕／冰封／思潮侵蚀，不清除倒地／灵契断绝",
      "limits": {
        "perTeam": 2,
        "perPotionPerBattle": 1,
        "actionCost": 1,
        "cleanseAll": true,
        "includes": [
          "confusion",
          "stun",
          "freeze",
          "thoughtErosion"
        ],
        "excludes": [
          "DOWNED",
          "DEAD",
          "SEVERED",
          "DORMANT"
        ],
        "desc": "每队 2 瓶、每瓶每局 1 次、消耗 1 次行动；清除全部负面状态（含混乱／眩晕／冰封／思潮侵蚀），不清除倒地／灵契断绝；与灵宠「归元」同类效果不叠乘、按 3.4 编组序号取先"
      },
      "desc": "清浊散：清除全部负面状态，含混乱／眩晕／冰封／思潮侵蚀，不清除倒地／灵契断绝。每队共 4 瓶（回元丹×1／清浊散×2／怒焰丹×1），每瓶每局 1 次，战斗中消耗 1 次行动使用；消耗后通过 PVE 结算或竞技点数兑换补充，不进入声望数值体系。",
      "hooks": [
        {
          "hook": "ON_COMMAND",
          "when": {
            "expr": "true"
          },
          "oncePer": "battle",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "CLEANSE",
              "all": true,
              "statusIds": [
                "confusion",
                "stun",
                "freeze",
                "thoughtErosion"
              ],
              "excludeStates": [
                "DOWNED",
                "DEAD",
                "SEVERED",
                "DORMANT"
              ],
              "desc": "清除全部负面状态，含混乱／眩晕／冰封／思潮侵蚀；不清除倒地／灵契断绝"
            }
          ],
          "desc": "使用清浊散清除目标全部负面状态"
        }
      ]
    },
    {
      "id": "nuyan",
      "name": "怒焰丹",
      "count": 1,
      "effect": "目标 +30 RP，行动外来源，上限 200",
      "limits": {
        "perTeam": 1,
        "perPotionPerBattle": 1,
        "actionCost": 1,
        "rpGain": 30,
        "rpCap": 200,
        "outOfAction": true,
        "desc": "每队 1 瓶、每瓶每局 1 次、消耗 1 次行动；行动外 RP 来源，不受「≥100 不再增加」限制，受 200 上限钳制"
      },
      "desc": "怒焰丹：目标 +30 RP，行动外来源，上限 200（不受「≥100 不再增加」限制，受 200 上限钳制）。每队共 4 瓶（回元丹×1／清浊散×2／怒焰丹×1），每瓶每局 1 次，战斗中消耗 1 次行动使用；消耗后通过 PVE 结算或竞技点数兑换补充，不进入声望数值体系。",
      "hooks": [
        {
          "hook": "ON_COMMAND",
          "when": {
            "expr": "true"
          },
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "GAIN_RP",
              "target": "target",
              "value": 30,
              "outOfAction": true,
              "cap": 200,
              "desc": "目标 +30 RP，行动外来源，上限 200"
            }
          ],
          "desc": "使用怒焰丹为目标增加 30 RP（行动外来源，上限 200）"
        }
      ]
    }
  ],
  "statuses": [
    {
      "id": "stun",
      "name": "眩晕",
      "effect": "跳过行动、不进队列；可与混乱共存；被眩晕者不能选防御、不获得行动 RP",
      "duration": 1,
      "stacksMax": 1,
      "stackUnit": "唯一槽",
      "priorityClass": "DEFENSE_IMMUNE",
      "source": "控制技（岩缚等）",
      "desc": "眩晕 1 回合：序列生成时剔除行动队列并跳过行动，被控跳过不获得行动 RP；与混乱可共存，眩晕期间不能选择防御。",
      "hooks": [
        {
          "hook": "BUILD_ACTION_QUEUE",
          "when": {
            "expr": "has('stun') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "SET_FLAG",
              "flag": "skipAction",
              "value": true,
              "desc": "眩晕单位跳过行动、不进行动队列"
            },
            {
              "op": "EMIT_EVENT",
              "event": "STATUS_SKIP_ACTION",
              "statusId": "stun",
              "desc": "公示眩晕跳过行动与不获得行动 RP"
            }
          ]
        }
      ]
    },
    {
      "id": "freeze",
      "name": "冰封",
      "effect": "跳过行动、不进队列；受伤 −80%；结束保留 1 层寒霜（法宝冰封除外）",
      "duration": 1,
      "stacksMax": 1,
      "stackUnit": "唯一槽",
      "priorityClass": "DEFENSE_IMMUNE",
      "source": "控制技（冰封咒／冰牢／玄冰鉴）；寒霜 ≥2 层再附加 65% 转冰封（寒汐凝冰套 4 件 100%），转化掷骰在元素反应结算后",
      "desc": "冰封 1 回合：不进行动队列、跳过行动，受到伤害 −80%；结束保留 1 层寒霜，玄冰鉴等法宝冰封除外；寒霜 ≥2 层转化掷骰按 R4 在元素反应判定／结算之后执行。",
      "hooks": [
        {
          "hook": "BUILD_ACTION_QUEUE",
          "when": {
            "expr": "has('freeze') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "SET_FLAG",
              "flag": "skipAction",
              "value": true,
              "desc": "冰封单位跳过行动、不进行动队列"
            }
          ]
        },
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "has('freeze') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "incomingDamageMultiplier",
              "value": 0.2,
              "desc": "冰封受伤 −80%（即乘以 0.2）"
            }
          ]
        },
        {
          "hook": "ON_TURN_END",
          "when": {
            "expr": "has('freeze') >= 1 && flag('freezeFromArtifact') == 0"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "frost",
              "stacks": 1,
              "turns": 0,
              "desc": "冰封结束保留 1 层寒霜（法宝冰封除外）"
            }
          ]
        }
      ]
    },
    {
      "id": "confusion",
      "name": "混乱",
      "effect": "系统代打随机己方单体普攻，不耗 MP、不触发被动与 RP；与眩晕共存；进入行动队列",
      "duration": 1,
      "stacksMax": 1,
      "stackUnit": "唯一槽",
      "priorityClass": "DEFENSE_IMMUNE",
      "source": "蒸汽冲击／寒焰爆",
      "desc": "混乱 1 回合：轮到该单位时由系统代打，随机攻击一名己方存活单位的单体普攻，不消耗 MP、不触发被动、不获得行动 RP，结算后视为已行动；优先于嘲讽锁定，与眩晕共存。",
      "hooks": [
        {
          "hook": "ON_COMMAND",
          "when": {
            "expr": "has('confusion') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "SUBSTITUTE_ACTION",
              "actionType": "ALLY_BASIC_ATTACK",
              "target": "RANDOM_ALIVE_ALLY",
              "rngStream": "RNG_CHAOS",
              "costMp": 0,
              "triggerPassive": false,
              "gainRp": false,
              "desc": "系统代打随机己方单体普攻，不耗 MP、不触发被动与 RP"
            }
          ]
        }
      ]
    },
    {
      "id": "vinePoison",
      "name": "藤毒",
      "effect": "每层每回合损失最大气血 8%（法术伤害，受法防影响）；DOT 不经五行／浮动／暴击、不触发反噬与受击 RP，受守势与伤害下限 1 约束；护盾可吸收，吸收部分不走下限 1",
      "duration": 3,
      "stacksMax": 3,
      "stackUnit": "每层独立",
      "priorityClass": "OTHER",
      "source": "青藤仙谷／木系灵宠",
      "desc": "藤毒上限 3 层，每层独立计 3 回合；每层每回合造成最大气血 8% 法术伤害（受法防影响），DOT 不受五行、浮动、暴击影响且不产受击 RP、不触发反噬，仍受守势与下限 1 约束。",
      "hooks": [
        {
          "hook": "ON_TURN_END",
          "when": {
            "expr": "stacks('vinePoison') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "DAMAGE",
              "statusId": "vinePoison",
              "damageType": "magic",
              "pctMaxHp": 0.08,
              "perStack": true,
              "ignoreElement": true,
              "ignoreFloat": true,
              "noCrit": true,
              "noReflect": true,
              "noHitRp": true,
              "shieldAbsorb": true,
              "minDamage": 1,
              "desc": "每层每回合损失最大气血 8% 法术伤害（受法防影响）"
            }
          ]
        }
      ]
    },
    {
      "id": "burn",
      "name": "灼烧",
      "effect": "每回合损失最大气血 8%（物理伤害，受物防影响）；受暴击直伤 +20%；DOT 不暴击；DOT 不经五行／浮动／暴击、不触发反噬与受击 RP，受守势与伤害下限 1 约束",
      "duration": 3,
      "stacksMax": 1,
      "stackUnit": "可刷新",
      "priorityClass": "OTHER",
      "source": "赤焰炎宗／火系灵宠",
      "desc": "灼烧 3 回合可刷新（不可叠层）；每回合造成最大气血 8% 物理伤害（受物防影响），受到暴击直伤 +20%；DOT 不暴击、不受五行与浮动影响、不产受击 RP、不触发反噬，仍受守势与下限 1 约束。",
      "hooks": [
        {
          "hook": "ON_TURN_END",
          "when": {
            "expr": "has('burn') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "DAMAGE",
              "statusId": "burn",
              "damageType": "physical",
              "pctMaxHp": 0.08,
              "perStack": false,
              "ignoreElement": true,
              "ignoreFloat": true,
              "noCrit": true,
              "noReflect": true,
              "noHitRp": true,
              "shieldAbsorb": true,
              "minDamage": 1,
              "desc": "每回合损失最大气血 8% 物理伤害（受物防影响）"
            }
          ]
        },
        {
          "hook": "CALC_DAMAGE",
          "when": {
            "expr": "has('burn') >= 1 && flag('isCritDirect') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "incomingCritDirectMultiplier",
              "value": 1.2,
              "desc": "灼烧目标受到暴击直伤 +20%（DOT 不暴击）"
            }
          ]
        }
      ]
    },
    {
      "id": "atkDown",
      "name": "减攻",
      "effect": "双攻 −15%",
      "duration": 3,
      "stacksMax": 1,
      "stackUnit": "唯一槽",
      "priorityClass": "DAMAGE_MOD",
      "source": "慑魂铃等（4.4 减攻）",
      "desc": "减攻 3 回合：有效物攻与法攻各 −15%；与岩压（伤害 −15%）分属不同结算步骤，各自生效。",
      "hooks": [
        {
          "hook": "CALC_DAMAGE",
          "when": {
            "expr": "has('atkDown') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "atkPhys",
              "value": 0.85,
              "desc": "有效物攻 −15%"
            },
            {
              "op": "MOD_STAT",
              "stat": "atkMag",
              "value": 0.85,
              "desc": "有效法攻 −15%"
            }
          ]
        }
      ]
    },
    {
      "id": "defDown",
      "name": "减防",
      "effect": "双防 −20%",
      "duration": 3,
      "stacksMax": 1,
      "stackUnit": "唯一槽",
      "priorityClass": "DAMAGE_MOD",
      "source": "破甲剑意（4.4 减防）",
      "desc": "减防 3 回合：有效物防与法防各 −20%；与裂甲（每层双防 −10%）独立并存、各自生效。",
      "hooks": [
        {
          "hook": "CALC_DAMAGE",
          "when": {
            "expr": "has('defDown') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "defPhys",
              "value": 0.8,
              "desc": "有效物防 −20%"
            },
            {
              "op": "MOD_STAT",
              "stat": "defMag",
              "value": 0.8,
              "desc": "有效法防 −20%"
            }
          ]
        }
      ]
    },
    {
      "id": "armorBreak",
      "name": "裂甲",
      "effect": "每层双防 −10%，上限 3 层；熔甲爆燃可翻倍突破上限",
      "duration": 2,
      "stacksMax": 3,
      "stackUnit": "每层独立",
      "priorityClass": "DAMAGE_MOD",
      "source": "凌霄剑宗／金系灵宠",
      "desc": "裂甲每层独立 2 回合、上限 3 层，每层使双防 −10%；与减防独立并存、各自生效；「熔甲爆燃」可翻倍突破层数上限并刷新持续时间。",
      "hooks": [
        {
          "hook": "CALC_DAMAGE",
          "when": {
            "expr": "stacks('armorBreak') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "defPhys",
              "expr": "1 - 0.1 * stacks('armorBreak')",
              "desc": "每层物防 −10%，按实际层数结算"
            },
            {
              "op": "MOD_STAT",
              "stat": "defMag",
              "expr": "1 - 0.1 * stacks('armorBreak')",
              "desc": "每层法防 −10%，按实际层数结算"
            }
          ]
        }
      ]
    },
    {
      "id": "frost",
      "name": "寒霜",
      "effect": "每层速度 −8%，上限 3 层；≥2 层再附加 65% 转冰封（寒汐凝冰套 4 件 100%）",
      "duration": null,
      "stacksMax": 3,
      "stackUnit": "每层独立",
      "priorityClass": "DAMAGE_MOD",
      "source": "沧澜水榭／水系灵宠；冰封结束保留 1 层",
      "desc": "寒霜每层速度 −8%、上限 3 层（效果表持续栏为「—」，无固定回合数，靠反应消耗或净化移除）；≥2 层时再附加 65% 概率转化为冰封（寒汐凝冰套 4 件提升至 100%），转化掷骰在元素反应判定／结算之后（R4）。",
      "hooks": [
        {
          "hook": "BUILD_ACTION_QUEUE",
          "when": {
            "expr": "stacks('frost') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "speed",
              "expr": "1 - 0.08 * stacks('frost')",
              "desc": "每层速度 −8%，按实际层数结算"
            }
          ]
        },
        {
          "hook": "ON_FREEZE_CONVERT",
          "when": {
            "expr": "stacks('frost') >= 2 && flag('hanxi4pc') == 0"
          },
          "oncePer": "targetTurn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "freeze",
              "stacks": 1,
              "turns": 1,
              "chance": 0.65,
              "rngStream": "RNG_TRANSFORM",
              "desc": "寒霜 ≥2 层时 65% 概率转化为冰封 1 回合"
            }
          ]
        },
        {
          "hook": "ON_FREEZE_CONVERT",
          "when": {
            "expr": "stacks('frost') >= 2 && flag('hanxi4pc') >= 1"
          },
          "oncePer": "targetTurn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "ADD_STATUS",
              "statusId": "freeze",
              "stacks": 1,
              "turns": 1,
              "chance": 1,
              "rngStream": "RNG_TRANSFORM",
              "desc": "寒汐凝冰套 4 件：寒霜 ≥2 层时冰封转化概率提升至 100%"
            }
          ]
        }
      ]
    },
    {
      "id": "rockPress",
      "name": "岩压",
      "effect": "伤害 −15%",
      "duration": 2,
      "stacksMax": 1,
      "stackUnit": "可刷新",
      "priorityClass": "DAMAGE_MOD",
      "source": "磐石禅门／土系灵宠",
      "desc": "岩压 2 回合可刷新（不可叠层）：目标造成伤害 −15%；与减攻（双攻 −15%）分属不同结算步骤。",
      "hooks": [
        {
          "hook": "CALC_DAMAGE",
          "when": {
            "expr": "has('rockPress') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "outgoingDamageMultiplier",
              "value": 0.85,
              "desc": "岩压使伤害 −15%"
            }
          ]
        }
      ]
    },
    {
      "id": "thoughtErosion",
      "name": "思潮侵蚀",
      "effect": "状态抵抗 −5%/层，上限 3 层",
      "duration": 2,
      "stacksMax": 3,
      "stackUnit": "每层独立",
      "priorityClass": "OTHER",
      "source": "沧澜水榭被动／蚀念波",
      "desc": "思潮侵蚀 2 回合、再次攻击刷新，上限 3 层，每层使状态抵抗 −5%；最终附着概率仍钳制在 5%–95%；与同源效果不叠乘。",
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "when": {
            "expr": "stacks('thoughtErosion') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "statusResist",
              "expr": "-0.05 * stacks('thoughtErosion')",
              "desc": "每层状态抵抗 −5%（附着阈值钳制 5%–95%）"
            }
          ]
        }
      ]
    },
    {
      "id": "shield",
      "name": "护盾",
      "effect": "等额吸收最终伤害（生成时按拥有者治疗系数结算）；吸收部分不掉血、不产受击 RP、不触发需实际掉血的效果；归零即打破，每盾触发一次",
      "duration": 3,
      "stacksMax": 1,
      "stackUnit": "唯一槽",
      "priorityClass": "SHIELD",
      "source": "金钟罩／水雾迷踪／炽炎护体／灵光护体／磐石甲／门派被动等",
      "desc": "护盾直到打破或 3 回合，等额吸收最终伤害；吸收部分不掉血、不产受击 RP、不触发需实际掉血的效果；DOT、元素反应伤害可被吸收且不产 RP；倒地自动负血递增与自损护盾不拦；归零即打破（每盾一次）。",
      "hooks": [
        {
          "hook": "APPLY_SHIELD",
          "when": {
            "expr": "has('shield') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "SHIELD",
              "statusId": "shield",
              "absorbMode": "EQUAL_FINAL_DAMAGE",
              "settleByHealCoeff": true,
              "noHpLossOnAbsorb": true,
              "noRpOnAbsorb": true,
              "desc": "按拥有者治疗系数结算护盾值，等额吸收最终伤害，吸收部分不掉血不产 RP"
            }
          ]
        },
        {
          "hook": "ON_HP_LOSS",
          "when": {
            "expr": "has('shield') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "EMIT_EVENT",
              "event": "SHIELD_BREAK",
              "statusId": "shield",
              "onShieldZero": true,
              "desc": "护盾归零即打破，每盾仅触发一次"
            }
          ]
        }
      ]
    },
    {
      "id": "taunt",
      "name": "嘲讽",
      "effect": "敌方单体强制以最高伤害倍数的单体技能攻击该单位；无单体技能回退普攻；仅约束单体目标选择，不改群攻与 DOT；防御可解嘲（仅免目标锁定）",
      "duration": 2,
      "stacksMax": 1,
      "stackUnit": "唯一槽",
      "priorityClass": "DEFENSE_IMMUNE",
      "source": "狮子吼／嘲讽吼",
      "desc": "嘲讽 2 回合：敌方单体必须用最高伤害倍数的单体技能锁定该单位，无可用单体技能回退普攻且不解除锁定；群攻／AOE 与 DOT 不受影响；防御可解嘲（仅免目标锁定，不解除眩晕／冰封／混乱本身）。",
      "hooks": [
        {
          "hook": "RESOLVE_TARGET",
          "when": {
            "expr": "has('taunt') >= 1 && flag('tauntImmune') == 0"
          },
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "TAUNT",
              "statusId": "taunt",
              "scope": "SINGLE_TARGET_ONLY",
              "pick": "HIGHEST_DAMAGE_MULTIPLIER_SINGLE_SKILL",
              "fallback": "BASIC_ATTACK",
              "desc": "强制锁定最高伤害倍数的单体技能，无单体技能回退普攻"
            }
          ]
        },
        {
          "hook": "ON_COMMAND",
          "when": {
            "owner": "any",
            "expr": "defendFlag == true"
          },
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "SET_FLAG",
              "flag": "tauntImmune",
              "value": true,
              "desc": "防御解嘲：仅免疫嘲讽锁定，不解除控制状态本身"
            }
          ]
        }
      ]
    },
    {
      "id": "guard",
      "name": "守势",
      "effect": "减伤 25%（调息）/30%（狮子吼/防御）；全篇唯一槽取最高不叠乘；防御额外 +50% 双防与 +10 RP 独立生效",
      "duration": 2,
      "stacksMax": 1,
      "stackUnit": "唯一槽",
      "priorityClass": "DEFENSE_IMMUNE",
      "source": "调息 25%／狮子吼 30%／防御 30%",
      "desc": "守势 2 回合、全篇唯一槽（guardSlot），25%／30% 取最高不叠乘；与铜皮铁骨（R9）同样取最高不叠乘；防御附加的双防 +50% 与受击额外 +10 RP 独立生效。",
      "hooks": [
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "has('guard') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "SET_GUARD",
              "slot": "guardSlot",
              "mode": "MAX_NOT_MULTIPLY",
              "turns": 2,
              "values": {
                "tiaoxi": 0.25,
                "shizihou": 0.3,
                "defend": 0.3
              },
              "desc": "唯一守势槽取最高值不叠乘：调息 25%／狮子吼 30%／防御 30%"
            }
          ]
        }
      ]
    }
  ],
  "elements": {
    "chain": [
      "metal",
      "wood",
      "earth",
      "water",
      "fire",
      "metal"
    ],
    "chainText": "金 → 木 → 土 → 水 → 火 → 金",
    "multipliers": {
      "counter": 1.25,
      "countered": 0.8,
      "neutral": 1
    },
    "invertFlag": "flags.invertFiveElements",
    "invertRule": "R15：周常「五行克制反转」（7.2 C5）共用 flags.invertFiveElements，反转后克制 ×0.8、被克 ×1.25，同步作用于生成端五行混编约束与战斗端克制判定",
    "attachRules": {
      "phase": "ON_STATUS_ATTACH",
      "afterHitAndDodge": true,
      "beforeDamage": true,
      "probability": "技能触发率（默认 100%）+ 施法者状态命中% − 目标状态抵抗%",
      "clampMin": 0.05,
      "clampMax": 0.95,
      "rngStream": "RNG_AFFIX",
      "transformCountsAsAttach": true,
      "artifactControlAutoSucceed": true,
      "transformStackCapped": "状态转化已达 100% 时不再提升，但仍受目标状态抵抗降低",
      "desc": "状态附着判定在命中／闪避之后、伤害计算之前，概率钳制 5%–95%；状态转化视为附着；法宝控制固定成功。"
    },
    "reactionRules": {
      "phase": "ON_ELEMENT_REACTION",
      "afterStatusAttach": true,
      "beforeFreezeConvert": true,
      "r4Order": [
        "metal",
        "water",
        "wood",
        "fire",
        "earth"
      ],
      "orderText": "R4 唯一生效口径：多反应按 金→水→木→火→土 固定顺序判定（覆盖 4.5 金→木→水→火→土）",
      "maxPerTargetPerTurn": 1,
      "needStacks": {
        "armorBreak": 2,
        "vinePoison": 2,
        "frost": 2,
        "burn": 1,
        "rockPress": 1
      },
      "layerRule": "need(s)=1（灼烧／岩压，不可叠层状态、存在即为 1 层），其余 need(s)=2；L(s)：灼烧／岩压为存在性 1，裂甲／藤毒／寒霜为实际层数",
      "comboCondition": "可反应(a,b) = 元素(a)≠元素(b) ∧ L(a)≥need(a) ∧ L(b)≥need(b) ∧ 组合∈reactions.json 十项",
      "cost": {
        "hero": {
          "mp": 15
        },
        "pet": {
          "spirit": 1
        }
      },
      "interactivePrompt": "带附加技能指向可反应单位时提示是否额外消耗（人物 15 MP、灵宠 1 灵力）触发",
      "excludedConceptExamples": [
        "烈焰毒",
        "冰裂",
        "爆盾"
      ],
      "cooldownCoexists": true,
      "cooldownRule": "R10：B.1 道韵自动触发冷却约束来源，4.5／R4 每目标每回合最多 1 次反应约束目标，二者并存",
      "reactionDamageRp": false,
      "desc": "元素反应判定在状态附着后、冰封转化掷骰前；每目标每回合最多 1 次反应；多反应按 R4 金→水→木→火→土；反应伤害不单独产受击 RP；三条概念示例反应不生效。"
    },
    "reflectRules": {
      "maxDepth": 2,
      "secondLayerChanceAndMultiplier": 0.5,
      "mark": "isReflect=true",
      "rngStream": "RNG_REFLECT",
      "reflectableAbnormalities": [
        "armorBreak",
        "vinePoison",
        "frost",
        "burn",
        "rockPress"
      ],
      "controlCannotAttach": [
        "stun",
        "freeze",
        "confusion",
        "taunt"
      ],
      "attachStacks": 1,
      "chainOrder": [
        "反噬伤害",
        "附着",
        "反应判定",
        "反应结算",
        "冰封转化掷骰",
        "二次反噬"
      ],
      "noArtifactTrigger": true,
      "desc": "反噬链统一标记 isReflect=true，最大深度 2，第 2 层概率与倍率减半、附着触发概率同步减半；仅五行异常可连锁且附着固定 1 层并受原层数上限约束，控制类不可由反噬附着；反噬伤害不触发法宝。"
    },
    "hooks": [
      {
        "hook": "CALC_DAMAGE",
        "when": {
          "expr": "flag('invertFiveElements') == 0"
        },
        "oncePer": "turn",
        "priorityClass": "DAMAGE_MOD",
        "ops": [
          {
            "op": "MOD_STAT",
            "stat": "elementMultiplier",
            "counter": 1.25,
            "countered": 0.8,
            "neutral": 1,
            "desc": "五行克制 ×1.25、被克 ×0.8、无关 ×1.0"
          }
        ]
      },
      {
        "hook": "CALC_DAMAGE",
        "when": {
          "expr": "flag('invertFiveElements') >= 1"
        },
        "oncePer": "turn",
        "priorityClass": "DAMAGE_MOD",
        "ops": [
          {
            "op": "MOD_STAT",
            "stat": "elementMultiplier",
            "counter": 0.8,
            "countered": 1.25,
            "neutral": 1,
            "desc": "R15 反转：五行克制 ×0.8、被克 ×1.25、无关 ×1.0"
          }
        ]
      },
      {
        "hook": "ON_ELEMENT_REACTION",
        "when": {
          "expr": "flag('invertFiveElements') == 0"
        },
        "oncePer": "targetTurn",
        "priorityClass": "OTHER",
        "ops": [
          {
            "op": "EMIT_EVENT",
            "event": "REACTION_LIMIT",
            "maxPerTargetPerTurn": 1,
            "order": "metal>water>wood>fire>earth",
            "desc": "每目标每回合最多 1 次反应，多反应按 R4 金→水→木→火→土"
          }
        ]
      }
    ],
    "items": [
      {
        "id": "metal",
        "name": "金",
        "beats": [
          "wood"
        ],
        "beatenBy": [
          "fire"
        ],
        "counter": 1.25,
        "countered": 0.8,
        "neutral": 1,
        "attachStatus": "armorBreak",
        "attachStatusName": "裂甲",
        "desc": "金克木（×1.25）、被火克（×0.8）；异常附着为裂甲（每层双防 −10%，上限 3 层）。",
        "hooks": [
          {
            "hook": "CALC_DAMAGE",
            "when": {
              "expr": "flag('invertFiveElements') == 0"
            },
            "oncePer": "turn",
            "priorityClass": "DAMAGE_MOD",
            "ops": [
              {
                "op": "MOD_STAT",
                "stat": "elementMultiplier",
                "vsElement": "wood",
                "value": 1.25,
                "desc": "金克木 ×1.25"
              },
              {
                "op": "MOD_STAT",
                "stat": "elementMultiplier",
                "vsElement": "fire",
                "value": 0.8,
                "desc": "金被火克 ×0.8"
              }
            ]
          }
        ]
      },
      {
        "id": "water",
        "name": "水",
        "beats": [
          "fire"
        ],
        "beatenBy": [
          "earth"
        ],
        "counter": 1.25,
        "countered": 0.8,
        "neutral": 1,
        "attachStatus": "frost",
        "attachStatusName": "寒霜",
        "desc": "水克火（×1.25）、被土克（×0.8）；异常附着为寒霜（每层速度 −8%，上限 3 层，≥2 层 65% 转冰封）。",
        "hooks": [
          {
            "hook": "CALC_DAMAGE",
            "when": {
              "expr": "flag('invertFiveElements') == 0"
            },
            "oncePer": "turn",
            "priorityClass": "DAMAGE_MOD",
            "ops": [
              {
                "op": "MOD_STAT",
                "stat": "elementMultiplier",
                "vsElement": "fire",
                "value": 1.25,
                "desc": "水克火 ×1.25"
              },
              {
                "op": "MOD_STAT",
                "stat": "elementMultiplier",
                "vsElement": "earth",
                "value": 0.8,
                "desc": "水被土克 ×0.8"
              }
            ]
          }
        ]
      },
      {
        "id": "wood",
        "name": "木",
        "beats": [
          "earth"
        ],
        "beatenBy": [
          "metal"
        ],
        "counter": 1.25,
        "countered": 0.8,
        "neutral": 1,
        "attachStatus": "vinePoison",
        "attachStatusName": "藤毒",
        "desc": "木克土（×1.25）、被金克（×0.8）；异常附着为藤毒（每层每回合最大气血 8% 法伤，每层独立 3 回合，上限 3 层）。",
        "hooks": [
          {
            "hook": "CALC_DAMAGE",
            "when": {
              "expr": "flag('invertFiveElements') == 0"
            },
            "oncePer": "turn",
            "priorityClass": "DAMAGE_MOD",
            "ops": [
              {
                "op": "MOD_STAT",
                "stat": "elementMultiplier",
                "vsElement": "earth",
                "value": 1.25,
                "desc": "木克土 ×1.25"
              },
              {
                "op": "MOD_STAT",
                "stat": "elementMultiplier",
                "vsElement": "metal",
                "value": 0.8,
                "desc": "木被金克 ×0.8"
              }
            ]
          }
        ]
      },
      {
        "id": "fire",
        "name": "火",
        "beats": [
          "metal"
        ],
        "beatenBy": [
          "water"
        ],
        "counter": 1.25,
        "countered": 0.8,
        "neutral": 1,
        "attachStatus": "burn",
        "attachStatusName": "灼烧",
        "desc": "火克金（×1.25）、被水克（×0.8）；异常附着为灼烧（每回合最大气血 8% 物伤，3 回合可刷新，受暴击直伤 +20%）。",
        "hooks": [
          {
            "hook": "CALC_DAMAGE",
            "when": {
              "expr": "flag('invertFiveElements') == 0"
            },
            "oncePer": "turn",
            "priorityClass": "DAMAGE_MOD",
            "ops": [
              {
                "op": "MOD_STAT",
                "stat": "elementMultiplier",
                "vsElement": "metal",
                "value": 1.25,
                "desc": "火克金 ×1.25"
              },
              {
                "op": "MOD_STAT",
                "stat": "elementMultiplier",
                "vsElement": "water",
                "value": 0.8,
                "desc": "火被水克 ×0.8"
              }
            ]
          }
        ]
      },
      {
        "id": "earth",
        "name": "土",
        "beats": [
          "water"
        ],
        "beatenBy": [
          "wood"
        ],
        "counter": 1.25,
        "countered": 0.8,
        "neutral": 1,
        "attachStatus": "rockPress",
        "attachStatusName": "岩压",
        "desc": "土克水（×1.25）、被木克（×0.8）；异常附着为岩压（伤害 −15%，2 回合可刷新）。",
        "hooks": [
          {
            "hook": "CALC_DAMAGE",
            "when": {
              "expr": "flag('invertFiveElements') == 0"
            },
            "oncePer": "turn",
            "priorityClass": "DAMAGE_MOD",
            "ops": [
              {
                "op": "MOD_STAT",
                "stat": "elementMultiplier",
                "vsElement": "water",
                "value": 1.25,
                "desc": "土克水 ×1.25"
              },
              {
                "op": "MOD_STAT",
                "stat": "elementMultiplier",
                "vsElement": "wood",
                "value": 0.8,
                "desc": "土被木克 ×0.8"
              }
            ]
          }
        ]
      },
      {
        "id": "none",
        "name": "无",
        "beats": [],
        "beatenBy": [],
        "counter": 1,
        "countered": 1,
        "neutral": 1,
        "attachStatus": null,
        "attachStatusName": null,
        "desc": "无五行属性：不参与相克链，五行修正恒为 ×1.0，无对应五行异常附着。",
        "hooks": []
      }
    ]
  },
  "reactions": [
    {
      "id": "react_01",
      "name": "腐蚀渗甲",
      "elements": [
        "metal",
        "wood"
      ],
      "b4Order": 1,
      "order": 2,
      "needStatuses": [
        {
          "statusId": "armorBreak",
          "element": "metal",
          "layersNeeded": 2,
          "layerRule": "L(armorBreak)=实际层数",
          "expr": "stacks('armorBreak') >= 2"
        },
        {
          "statusId": "vinePoison",
          "element": "wood",
          "layersNeeded": 2,
          "layerRule": "L(vinePoison)=实际层数",
          "expr": "stacks('vinePoison') >= 2"
        }
      ],
      "consumes": {
        "armorBreak": {
          "mode": "STACKS",
          "stacks": 1
        },
        "vinePoison": {
          "mode": "STACKS",
          "stacks": 1
        }
      },
      "multiplier": 0,
      "multiplierNote": "无伤害倍率；核心效果为藤毒无视防御并向相邻 2 个敌方单位扩散",
      "special": {
        "vinePoisonIgnoreDefense": true,
        "spreadAdjacentEnemies": 2,
        "spreadStatusId": "vinePoison",
        "spreadStacks": 1,
        "adjacentDefinition": "按编组序号 ±1 的存活敌方单位，序号 ±1 无存活者不再向外寻找"
      },
      "cost": {
        "hero": {
          "mp": 15
        },
        "pet": {
          "spirit": 1
        }
      },
      "desc": "金+木（裂甲+藤毒）：藤毒伤害变为无视防御，受该反应影响的单位每次触发藤毒伤害时为相邻 2 个敌方单位施加 1 层藤毒；触发后消耗 1 层裂甲、1 层藤毒。判定在附着后、冰封转化掷骰前，每目标每回合最多 1 次反应，多反应按 R4 金→水→木→火→土。",
      "hooks": [
        {
          "hook": "ON_ELEMENT_REACTION",
          "when": {
            "expr": "stacks('armorBreak') >= 2 && stacks('vinePoison') >= 2"
          },
          "oncePer": "targetTurn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "REMOVE_STATUS",
              "statusId": "armorBreak",
              "stacks": 1,
              "desc": "消耗 1 层裂甲"
            },
            {
              "op": "REMOVE_STATUS",
              "statusId": "vinePoison",
              "stacks": 1,
              "desc": "消耗 1 层藤毒"
            },
            {
              "op": "SET_FLAG",
              "flag": "vinePoisonIgnoreDefense",
              "value": true,
              "desc": "藤毒伤害变为无视防御"
            },
            {
              "op": "STACK_STATUS",
              "statusId": "vinePoison",
              "stacks": 1,
              "turns": 3,
              "target": "ADJACENT_ENEMIES",
              "targetCount": 2,
              "desc": "每次触发藤毒伤害时为相邻 2 个敌方单位施加 1 层藤毒"
            }
          ]
        },
        {
          "hook": "ON_TURN_END",
          "when": {
            "expr": "flag('vinePoisonIgnoreDefense') >= 1 && stacks('vinePoison') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "DAMAGE",
              "statusId": "vinePoison",
              "damageType": "magic",
              "pctMaxHp": 0.08,
              "perStack": true,
              "ignoreDefense": true,
              "ignoreElement": true,
              "ignoreFloat": true,
              "noCrit": true,
              "noReflect": true,
              "noHitRp": true,
              "desc": "藤毒伤害无视防御（受腐蚀渗甲影响）"
            }
          ]
        }
      ]
    },
    {
      "id": "react_02",
      "name": "冰裂碎甲",
      "elements": [
        "metal",
        "water"
      ],
      "b4Order": 2,
      "order": 1,
      "needStatuses": [
        {
          "statusId": "armorBreak",
          "element": "metal",
          "layersNeeded": 2,
          "layerRule": "L(armorBreak)=实际层数",
          "expr": "stacks('armorBreak') >= 2"
        },
        {
          "statusId": "frost",
          "element": "water",
          "layersNeeded": 2,
          "layerRule": "L(frost)=实际层数",
          "expr": "stacks('frost') >= 2"
        }
      ],
      "consumes": {
        "armorBreak": {
          "mode": "ALL"
        },
        "frost": {
          "mode": "ALL"
        }
      },
      "multiplier": 0,
      "multiplierNote": "无伤害倍率；直接触发冰封并于冰封结束后附加 2 层裂甲",
      "special": {
        "directFreeze": true,
        "skipFreezeConvertRoll": true,
        "afterFreezeEndArmorBreakStacks": 2,
        "afterFreezeEndArmorBreakTurns": 2
      },
      "cost": {
        "hero": {
          "mp": 15
        },
        "pet": {
          "spirit": 1
        }
      },
      "desc": "金+水（裂甲+寒霜）：立即结算所有寒霜层数，直接触发冰封（不走 65% 转化掷骰）；冰封结束后目标附加 2 层裂甲；触发后消耗全部寒霜和裂甲。",
      "hooks": [
        {
          "hook": "ON_ELEMENT_REACTION",
          "when": {
            "expr": "stacks('armorBreak') >= 2 && stacks('frost') >= 2"
          },
          "oncePer": "targetTurn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "REMOVE_STATUS",
              "statusId": "frost",
              "mode": "ALL",
              "desc": "结算并消耗全部寒霜"
            },
            {
              "op": "REMOVE_STATUS",
              "statusId": "armorBreak",
              "mode": "ALL",
              "desc": "消耗全部裂甲"
            },
            {
              "op": "ADD_STATUS",
              "statusId": "freeze",
              "stacks": 1,
              "turns": 1,
              "chance": 1,
              "desc": "直接触发冰封 1 回合"
            },
            {
              "op": "SET_FLAG",
              "flag": "iceCrackFreeze",
              "value": true,
              "desc": "标记冰裂碎甲所致冰封，结束时附加 2 层裂甲"
            }
          ]
        },
        {
          "hook": "ON_TURN_END",
          "when": {
            "expr": "has('freeze') >= 1 && flag('iceCrackFreeze') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "STACK_STATUS",
              "statusId": "armorBreak",
              "stacks": 2,
              "turns": 2,
              "desc": "冰封结束后目标附加 2 层裂甲"
            },
            {
              "op": "SET_FLAG",
              "flag": "iceCrackFreeze",
              "value": false,
              "desc": "清除冰裂碎甲冰封标记"
            }
          ]
        }
      ]
    },
    {
      "id": "react_03",
      "name": "熔甲爆燃",
      "elements": [
        "metal",
        "fire"
      ],
      "b4Order": 3,
      "order": 3,
      "needStatuses": [
        {
          "statusId": "armorBreak",
          "element": "metal",
          "layersNeeded": 2,
          "layerRule": "L(armorBreak)=实际层数",
          "expr": "stacks('armorBreak') >= 2"
        },
        {
          "statusId": "burn",
          "element": "fire",
          "layersNeeded": 1,
          "layerRule": "L(burn)=存在性 1（不可叠层状态、存在即为 1 层）",
          "expr": "has('burn') >= 1"
        }
      ],
      "consumes": {
        "burn": {
          "mode": "ALL"
        },
        "armorBreak": {
          "mode": "NONE",
          "keep": true
        }
      },
      "multiplier": 0,
      "multiplierNote": "无额外倍率；立即结算灼烧全部剩余伤害，裂甲层数翻倍可超上限",
      "special": {
        "settleAllRemainingBurn": true,
        "burnDotPctMaxHp": 0.08,
        "doubleArmorBreakStacks": true,
        "allowExceedArmorBreakMax": true,
        "refreshArmorBreakDuration": true,
        "armorBreakTurns": 2
      },
      "cost": {
        "hero": {
          "mp": 15
        },
        "pet": {
          "spirit": 1
        }
      },
      "desc": "金+火（裂甲+灼烧）：立即结算灼烧全部剩余伤害；裂甲层数翻倍可超上限、持续时间刷新；触发后消耗全部灼烧，保留裂甲。",
      "hooks": [
        {
          "hook": "ON_ELEMENT_REACTION",
          "when": {
            "expr": "stacks('armorBreak') >= 2 && has('burn') >= 1"
          },
          "oncePer": "targetTurn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "DAMAGE",
              "statusId": "burn",
              "mode": "SETTLE_ALL_REMAINING_DOT",
              "damageType": "physical",
              "pctMaxHp": 0.08,
              "ignoreElement": true,
              "ignoreFloat": true,
              "noCrit": true,
              "noReflect": true,
              "noHitRp": true,
              "desc": "立即结算灼烧全部剩余伤害"
            },
            {
              "op": "REMOVE_STATUS",
              "statusId": "burn",
              "mode": "ALL",
              "desc": "消耗全部灼烧"
            },
            {
              "op": "STACK_STATUS",
              "statusId": "armorBreak",
              "stacksExpr": "stacks('armorBreak')",
              "allowExceedMax": true,
              "refreshDuration": true,
              "turns": 2,
              "desc": "裂甲层数翻倍可超上限、持续时间刷新 2 回合"
            }
          ]
        }
      ]
    },
    {
      "id": "react_04",
      "name": "崩岩破防",
      "elements": [
        "metal",
        "earth"
      ],
      "b4Order": 4,
      "order": 4,
      "needStatuses": [
        {
          "statusId": "armorBreak",
          "element": "metal",
          "layersNeeded": 2,
          "layerRule": "L(armorBreak)=实际层数",
          "expr": "stacks('armorBreak') >= 2"
        },
        {
          "statusId": "rockPress",
          "element": "earth",
          "layersNeeded": 1,
          "layerRule": "L(rockPress)=存在性 1（不可叠层状态、存在即为 1 层）",
          "expr": "has('rockPress') >= 1"
        }
      ],
      "consumes": {
        "armorBreak": {
          "mode": "ALL"
        },
        "rockPress": {
          "mode": "ALL"
        }
      },
      "multiplier": 0.15,
      "multiplierNote": "0.15 表示立即造成目标最大气血 15% 的真实伤害；另有接下来 2 回合受到的所有伤害 +25%",
      "special": {
        "trueDamagePctMaxHp": 0.15,
        "damageTakenBonus": 0.25,
        "damageTakenBonusTurns": 2
      },
      "cost": {
        "hero": {
          "mp": 15
        },
        "pet": {
          "spirit": 1
        }
      },
      "desc": "金+土（裂甲+岩压）：立即造成目标最大气血 15% 的真实伤害；接下来 2 回合目标受到的所有伤害 +25%；触发后消耗全部裂甲与岩压。",
      "hooks": [
        {
          "hook": "ON_ELEMENT_REACTION",
          "when": {
            "expr": "stacks('armorBreak') >= 2 && has('rockPress') >= 1"
          },
          "oncePer": "targetTurn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "TRUE_DAMAGE",
              "pctMaxHp": 0.15,
              "desc": "立即造成目标最大气血 15% 的真实伤害"
            },
            {
              "op": "REMOVE_STATUS",
              "statusId": "armorBreak",
              "mode": "ALL",
              "desc": "消耗全部裂甲"
            },
            {
              "op": "REMOVE_STATUS",
              "statusId": "rockPress",
              "mode": "ALL",
              "desc": "消耗全部岩压"
            },
            {
              "op": "SET_FLAG",
              "flag": "damageTakenUp",
              "value": 1.25,
              "turns": 2,
              "desc": "接下来 2 回合目标受到的所有伤害 +25%"
            }
          ]
        },
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "flag('damageTakenUp') >= 1.25"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "incomingDamageMultiplier",
              "value": 1.25,
              "desc": "崩岩破防：受到的所有伤害 +25%"
            }
          ]
        }
      ]
    },
    {
      "id": "react_05",
      "name": "腐冰蚀元",
      "elements": [
        "wood",
        "water"
      ],
      "b4Order": 5,
      "order": 5,
      "needStatuses": [
        {
          "statusId": "vinePoison",
          "element": "wood",
          "layersNeeded": 2,
          "layerRule": "L(vinePoison)=实际层数",
          "expr": "stacks('vinePoison') >= 2"
        },
        {
          "statusId": "frost",
          "element": "water",
          "layersNeeded": 2,
          "layerRule": "L(frost)=实际层数",
          "expr": "stacks('frost') >= 2"
        }
      ],
      "consumes": {
        "vinePoison": {
          "mode": "NONE",
          "keep": true,
          "extendTurns": 1
        },
        "frost": {
          "mode": "NONE",
          "keep": true,
          "extendTurns": 1
        }
      },
      "multiplier": 0,
      "multiplierNote": "无伤害倍率；每回合行动前额外损失 15 点 MP，冰封下藤毒仍受完整伤害",
      "special": {
        "mpLossBeforeAction": 15,
        "fullVinePoisonUnderFreeze": true,
        "extendBothStatusesTurns": 1
      },
      "cost": {
        "hero": {
          "mp": 15
        },
        "pet": {
          "spirit": 1
        }
      },
      "desc": "木+水（藤毒+寒霜）：目标每回合行动前额外损失 15 点 MP；冰封状态下仍持续受到藤毒的完整伤害；两种状态均保留，持续时间各延长 1 回合。",
      "hooks": [
        {
          "hook": "ON_ELEMENT_REACTION",
          "when": {
            "expr": "stacks('vinePoison') >= 2 && stacks('frost') >= 2"
          },
          "oncePer": "targetTurn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "REFRESH_STATUS",
              "statusId": "vinePoison",
              "extendTurns": 1,
              "desc": "藤毒持续时间延长 1 回合"
            },
            {
              "op": "REFRESH_STATUS",
              "statusId": "frost",
              "extendTurns": 1,
              "desc": "寒霜持续时间延长 1 回合"
            },
            {
              "op": "SET_FLAG",
              "flag": "corrodeFrostMpLoss",
              "value": 15,
              "desc": "每回合行动前额外损失 15 点 MP"
            }
          ]
        },
        {
          "hook": "ON_COMMAND",
          "when": {
            "expr": "flag('corrodeFrostMpLoss') >= 15"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "GAIN_MP",
              "amount": -15,
              "desc": "每回合行动前额外损失 15 点 MP"
            }
          ]
        },
        {
          "hook": "ON_TURN_END",
          "when": {
            "expr": "has('freeze') >= 1 && stacks('vinePoison') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "DAMAGE",
              "statusId": "vinePoison",
              "damageType": "magic",
              "pctMaxHp": 0.08,
              "perStack": true,
              "ignoreFreezeReduction": true,
              "ignoreElement": true,
              "ignoreFloat": true,
              "noCrit": true,
              "noReflect": true,
              "noHitRp": true,
              "desc": "冰封状态下仍持续受到藤毒的完整伤害"
            }
          ]
        }
      ]
    },
    {
      "id": "react_06",
      "name": "燃毒爆发",
      "elements": [
        "wood",
        "fire"
      ],
      "b4Order": 6,
      "order": 8,
      "needStatuses": [
        {
          "statusId": "vinePoison",
          "element": "wood",
          "layersNeeded": 2,
          "layerRule": "L(vinePoison)=实际层数",
          "expr": "stacks('vinePoison') >= 2"
        },
        {
          "statusId": "burn",
          "element": "fire",
          "layersNeeded": 1,
          "layerRule": "L(burn)=存在性 1（不可叠层状态、存在即为 1 层）",
          "expr": "has('burn') >= 1"
        }
      ],
      "consumes": {
        "vinePoison": {
          "mode": "ALL"
        },
        "burn": {
          "mode": "REFRESH",
          "turns": 3,
          "keep": true
        }
      },
      "multiplier": 1.5,
      "multiplierNote": "1.5 表示藤毒消失、替换为灼烧后灼烧伤害 +50%",
      "special": {
        "burstFormula": "所有藤毒层数总伤害（每层按剩余回合的一半总伤害计算；每层每回合 8% 最大气血法伤）",
        "replaceWithBurn": true,
        "burnDamageBonus": 0.5,
        "cooldownNote": "R10：道韵「焚毒种」自动触发冷却 2 回合约束来源，与本反应每目标每回合最多 1 次并存"
      },
      "cost": {
        "hero": {
          "mp": 15
        },
        "pet": {
          "spirit": 1
        }
      },
      "desc": "木+火（藤毒+灼烧）：立即爆发所有藤毒层数总伤害（每层按剩余回合的一半总伤害计算）；藤毒消失，替换为灼烧且灼烧伤害 +50%；触发后消耗全部藤毒，刷新灼烧。",
      "hooks": [
        {
          "hook": "ON_ELEMENT_REACTION",
          "when": {
            "expr": "stacks('vinePoison') >= 2 && has('burn') >= 1"
          },
          "oncePer": "targetTurn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "DAMAGE",
              "statusId": "vinePoison",
              "mode": "BURST_HALF_REMAINING_DOT",
              "damageType": "magic",
              "pctMaxHpPerStack": 0.08,
              "formula": "Σ(层数 × 剩余回合 × 0.08 × 最大气血 / 2)",
              "ignoreElement": true,
              "ignoreFloat": true,
              "noCrit": true,
              "noReflect": true,
              "noHitRp": true,
              "desc": "立即爆发所有藤毒层数总伤害（每层按剩余回合的一半总伤害计算）"
            },
            {
              "op": "REMOVE_STATUS",
              "statusId": "vinePoison",
              "mode": "ALL",
              "desc": "消耗全部藤毒"
            },
            {
              "op": "REFRESH_STATUS",
              "statusId": "burn",
              "turns": 3,
              "desc": "刷新灼烧至 3 回合"
            },
            {
              "op": "SET_FLAG",
              "flag": "burnDamageUp",
              "value": 1.5,
              "desc": "灼烧伤害 +50%（乘以 1.5）"
            }
          ]
        },
        {
          "hook": "ON_TURN_END",
          "when": {
            "expr": "has('burn') >= 1 && flag('burnDamageUp') >= 1.5"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "DAMAGE",
              "statusId": "burn",
              "damageType": "physical",
              "pctMaxHp": 0.08,
              "multiplier": 1.5,
              "ignoreElement": true,
              "ignoreFloat": true,
              "noCrit": true,
              "noReflect": true,
              "noHitRp": true,
              "desc": "灼烧伤害 +50%（受物防影响）"
            }
          ]
        }
      ]
    },
    {
      "id": "react_07",
      "name": "缠岩封愈",
      "elements": [
        "wood",
        "earth"
      ],
      "b4Order": 7,
      "order": 9,
      "needStatuses": [
        {
          "statusId": "vinePoison",
          "element": "wood",
          "layersNeeded": 2,
          "layerRule": "L(vinePoison)=实际层数",
          "expr": "stacks('vinePoison') >= 2"
        },
        {
          "statusId": "rockPress",
          "element": "earth",
          "layersNeeded": 1,
          "layerRule": "L(rockPress)=存在性 1（不可叠层状态、存在即为 1 层）",
          "expr": "has('rockPress') >= 1"
        }
      ],
      "consumes": {
        "rockPress": {
          "mode": "STACKS",
          "stacks": 1
        },
        "vinePoison": {
          "mode": "STACKS",
          "stacks": 1,
          "extendTurns": 2
        }
      },
      "multiplier": 0,
      "multiplierNote": "无伤害倍率；接下来 1 回合治疗效果 −100%（治疗倍率归 0）",
      "special": {
        "extendVinePoisonTurns": 2,
        "noHealTurns": 1,
        "healMultiplier": 0
      },
      "cost": {
        "hero": {
          "mp": 15
        },
        "pet": {
          "spirit": 1
        }
      },
      "desc": "木+土（藤毒+岩压）：藤毒持续时间延长 2 回合；目标接下来 1 回合治疗效果 −100%（无法被治疗）；触发后消耗 1 层岩压和 1 层藤毒。",
      "hooks": [
        {
          "hook": "ON_ELEMENT_REACTION",
          "when": {
            "expr": "stacks('vinePoison') >= 2 && has('rockPress') >= 1"
          },
          "oncePer": "targetTurn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "REMOVE_STATUS",
              "statusId": "rockPress",
              "stacks": 1,
              "desc": "消耗 1 层岩压"
            },
            {
              "op": "REMOVE_STATUS",
              "statusId": "vinePoison",
              "stacks": 1,
              "desc": "消耗 1 层藤毒"
            },
            {
              "op": "REFRESH_STATUS",
              "statusId": "vinePoison",
              "extendTurns": 2,
              "desc": "藤毒持续时间延长 2 回合"
            },
            {
              "op": "SET_FLAG",
              "flag": "noHeal",
              "value": true,
              "turns": 1,
              "desc": "接下来 1 回合治疗效果 −100%（无法被治疗）"
            }
          ]
        },
        {
          "hook": "CALC_DAMAGE",
          "when": {
            "expr": "flag('noHeal') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "healReceivedMultiplier",
              "value": 0,
              "desc": "缠岩封愈：治疗效果 −100%"
            }
          ]
        }
      ]
    },
    {
      "id": "react_08",
      "name": "蒸汽冲击",
      "elements": [
        "water",
        "fire"
      ],
      "b4Order": 8,
      "order": 6,
      "needStatuses": [
        {
          "statusId": "frost",
          "element": "water",
          "layersNeeded": 2,
          "layerRule": "L(frost)=实际层数",
          "expr": "stacks('frost') >= 2"
        },
        {
          "statusId": "burn",
          "element": "fire",
          "layersNeeded": 1,
          "layerRule": "L(burn)=存在性 1（不可叠层状态、存在即为 1 层）",
          "expr": "has('burn') >= 1"
        }
      ],
      "consumes": {
        "frost": {
          "mode": "ALL"
        },
        "burn": {
          "mode": "ALL"
        }
      },
      "multiplier": 0.2,
      "multiplierNote": "0.2 表示立即受到 20% 最大生命值真实伤害",
      "special": {
        "trueDamagePctMaxHp": 0.2,
        "attachStatusId": "confusion",
        "attachTurns": 1,
        "confusionRule": "进入行动队列、系统代其使用单体普攻攻击随机一名己方存活单位；不消耗 MP、不触发被动与 RP，结算后视为已行动",
        "cooldownNote": "R10：道韵「寒焰爆」自动触发冷却 3 回合约束来源，与本反应每目标每回合最多 1 次并存"
      },
      "cost": {
        "hero": {
          "mp": 15
        },
        "pet": {
          "spirit": 1
        }
      },
      "desc": "水+火（寒霜+灼烧）：目标受到 20% 最大生命值真实伤害并附加混乱 1 回合（进入行动队列、系统代其使用单体普攻攻击随机一名己方存活单位；不消耗 MP、不触发被动与 RP，结算后视为已行动）；寒霜与灼烧同时消失。",
      "hooks": [
        {
          "hook": "ON_ELEMENT_REACTION",
          "when": {
            "expr": "stacks('frost') >= 2 && has('burn') >= 1"
          },
          "oncePer": "targetTurn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "TRUE_DAMAGE",
              "pctMaxHp": 0.2,
              "desc": "目标受到 20% 最大生命值真实伤害"
            },
            {
              "op": "ADD_STATUS",
              "statusId": "confusion",
              "stacks": 1,
              "turns": 1,
              "desc": "附加混乱 1 回合，系统代打随机己方单体普攻"
            },
            {
              "op": "REMOVE_STATUS",
              "statusId": "frost",
              "mode": "ALL",
              "desc": "寒霜消失"
            },
            {
              "op": "REMOVE_STATUS",
              "statusId": "burn",
              "mode": "ALL",
              "desc": "灼烧消失"
            }
          ]
        }
      ]
    },
    {
      "id": "react_09",
      "name": "冻土封身",
      "elements": [
        "water",
        "earth"
      ],
      "b4Order": 9,
      "order": 7,
      "needStatuses": [
        {
          "statusId": "frost",
          "element": "water",
          "layersNeeded": 2,
          "layerRule": "L(frost)=实际层数",
          "expr": "stacks('frost') >= 2"
        },
        {
          "statusId": "rockPress",
          "element": "earth",
          "layersNeeded": 1,
          "layerRule": "L(rockPress)=存在性 1（不可叠层状态、存在即为 1 层）",
          "expr": "has('rockPress') >= 1"
        }
      ],
      "consumes": {
        "frost": {
          "mode": "ALL"
        },
        "rockPress": {
          "mode": "KEEP_ONE",
          "keepStacks": 1
        }
      },
      "multiplier": 0,
      "multiplierNote": "无伤害倍率；速度 −50%、暴击率归 0，持续 2 回合",
      "special": {
        "speedMultiplier": 0.5,
        "critRate": 0,
        "duration": 2,
        "keepRockPressStacks": 1
      },
      "cost": {
        "hero": {
          "mp": 15
        },
        "pet": {
          "spirit": 1
        }
      },
      "desc": "水+土（寒霜+岩压）：目标速度 −50%，且所有攻击必定不暴击（暴击率归 0），持续 2 回合；触发后消耗全部寒霜，保留 1 层岩压。",
      "hooks": [
        {
          "hook": "ON_ELEMENT_REACTION",
          "when": {
            "expr": "stacks('frost') >= 2 && has('rockPress') >= 1"
          },
          "oncePer": "targetTurn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "REMOVE_STATUS",
              "statusId": "frost",
              "mode": "ALL",
              "desc": "消耗全部寒霜"
            },
            {
              "op": "REMOVE_STATUS",
              "statusId": "rockPress",
              "mode": "KEEP_ONE",
              "keepStacks": 1,
              "desc": "保留 1 层岩压"
            },
            {
              "op": "SET_FLAG",
              "flag": "frozenEarth",
              "value": true,
              "turns": 2,
              "desc": "速度 −50%、暴击率归 0，持续 2 回合"
            }
          ]
        },
        {
          "hook": "BUILD_ACTION_QUEUE",
          "when": {
            "expr": "flag('frozenEarth') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "speed",
              "value": 0.5,
              "desc": "冻土封身：速度 −50%"
            }
          ]
        },
        {
          "hook": "CALC_DAMAGE",
          "when": {
            "expr": "flag('frozenEarth') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "critRate",
              "value": 0,
              "desc": "冻土封身：所有攻击必定不暴击（暴击率归 0）"
            }
          ]
        }
      ]
    },
    {
      "id": "react_10",
      "name": "熔岩锢盾",
      "elements": [
        "fire",
        "earth"
      ],
      "b4Order": 10,
      "order": 10,
      "needStatuses": [
        {
          "statusId": "burn",
          "element": "fire",
          "layersNeeded": 1,
          "layerRule": "L(burn)=存在性 1（不可叠层状态、存在即为 1 层）",
          "expr": "has('burn') >= 1"
        },
        {
          "statusId": "rockPress",
          "element": "earth",
          "layersNeeded": 1,
          "layerRule": "L(rockPress)=存在性 1（不可叠层状态、存在即为 1 层）",
          "expr": "has('rockPress') >= 1"
        }
      ],
      "consumes": {
        "burn": {
          "mode": "ALL"
        },
        "rockPress": {
          "mode": "ALL"
        }
      },
      "multiplier": 0.1,
      "multiplierNote": "0.1 表示每回合额外损失 10% 最大气血",
      "special": {
        "extraHpLossPctMaxHpPerTurn": 0.1,
        "blockAllShields": true,
        "duration": 2
      },
      "cost": {
        "hero": {
          "mp": 15
        },
        "pet": {
          "spirit": 1
        }
      },
      "desc": "火+土（灼烧+岩压，仅需两状态存在）：目标每回合额外损失 10% 最大气血；且无法获得任何护盾效果，持续 2 回合；触发后消耗全部灼烧与岩压。",
      "hooks": [
        {
          "hook": "ON_ELEMENT_REACTION",
          "when": {
            "expr": "has('burn') >= 1 && has('rockPress') >= 1"
          },
          "oncePer": "targetTurn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "REMOVE_STATUS",
              "statusId": "burn",
              "mode": "ALL",
              "desc": "消耗全部灼烧"
            },
            {
              "op": "REMOVE_STATUS",
              "statusId": "rockPress",
              "mode": "ALL",
              "desc": "消耗全部岩压"
            },
            {
              "op": "SET_FLAG",
              "flag": "lavaShieldLock",
              "value": true,
              "turns": 2,
              "desc": "每回合额外损失 10% 最大气血且无法获得任何护盾，持续 2 回合"
            }
          ]
        },
        {
          "hook": "ON_TURN_END",
          "when": {
            "expr": "flag('lavaShieldLock') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "DAMAGE",
              "pctMaxHp": 0.1,
              "desc": "每回合额外损失 10% 最大气血"
            }
          ]
        },
        {
          "hook": "APPLY_SHIELD",
          "when": {
            "expr": "flag('lavaShieldLock') >= 1"
          },
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "SET_FLAG",
              "flag": "blockShield",
              "value": true,
              "desc": "熔岩锢盾期间无法获得任何护盾效果"
            }
          ]
        }
      ]
    }
  ],
  "waves": [
    {
      "id": "wave_p1",
      "code": "P1",
      "name": "灵气充盈",
      "category": "正向",
      "effect": "每 5 回合开始时全体回满气血并回满 RP（RP = 100）",
      "rotation": "每周从正向／混乱／限定三类中各随机 1 条生效（本周三条），周日 24:00 轮换；匹配前公示，进入战斗后不可更换",
      "settlement": "按娱乐模式处理：不计段位，声望按 PVE 口径结算（胜 +30／负 −10），不计竞技点；数值沿用 4.3 伤害基准、4.4 控制命中、4.6 RP、4.7 回合上限",
      "conflictOrder": "P -> C -> L",
      "conflicts": [
        "同周三条同时生效时按 P → C → L 顺序结算",
        "数值增益／减益乘算叠加，控制类以最后判定为准"
      ],
      "params": {
        "intervalRounds": 5,
        "healRatio": 1,
        "rpSet": 100
      },
      "desc": "正向灵波 P1：每 5 回合开始时，双方全体回满气血并把 RP 重置为 100；不计段位、不计竞技点，声望按胜 +30／负 −10 结算。",
      "hooks": [
        {
          "hook": "ON_ROUND_START",
          "when": {
            "expr": "state.round % 5 == 0"
          },
          "oncePer": "round",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "HEAL",
              "target": "ALL_UNITS",
              "ratio": 1,
              "desc": "全体回满气血"
            },
            {
              "op": "GAIN_RP",
              "target": "ALL_UNITS",
              "setTo": 100,
              "desc": "全体 RP = 100"
            }
          ]
        }
      ]
    },
    {
      "id": "wave_p2",
      "code": "P2",
      "name": "战意昂扬",
      "category": "正向",
      "effect": "全体伤害 +20%（乘算，在五行／浮动之后计入）",
      "rotation": "每周从正向／混乱／限定三类中各随机 1 条生效（本周三条），周日 24:00 轮换；匹配前公示，进入战斗后不可更换",
      "settlement": "按娱乐模式处理：不计段位，声望按 PVE 口径结算（胜 +30／负 −10），不计竞技点；数值沿用 4.3 伤害基准、4.4 控制命中、4.6 RP、4.7 回合上限",
      "conflictOrder": "P -> C -> L",
      "conflicts": [
        "同周三条同时生效时按 P → C → L 顺序结算",
        "数值增益／减益乘算叠加，控制类以最后判定为准"
      ],
      "params": {
        "damageBonus": 0.2,
        "applyAfter": [
          "fiveElements",
          "variance"
        ]
      },
      "desc": "正向灵波 P2：全体造成的伤害 +20%，在五行修正与随机浮动之后乘算计入；与同周其他数值增益乘算叠加。",
      "hooks": [
        {
          "hook": "PRE_DAMAGE",
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "damageMultiplier",
              "mode": "mul",
              "value": 1.2,
              "after": [
                "fiveElements",
                "variance"
              ],
              "desc": "全体伤害 +20%，在五行／浮动之后计入"
            }
          ]
        }
      ]
    },
    {
      "id": "wave_p3",
      "code": "P3",
      "name": "铜皮铁骨",
      "category": "正向",
      "effect": "全体受到的伤害 −15%（乘算，与守势取最高不叠乘）",
      "rotation": "每周从正向／混乱／限定三类中各随机 1 条生效（本周三条），周日 24:00 轮换；匹配前公示，进入战斗后不可更换",
      "settlement": "按娱乐模式处理：不计段位，声望按 PVE 口径结算（胜 +30／负 −10），不计竞技点；数值沿用 4.3 伤害基准、4.4 控制命中、4.6 RP、4.7 回合上限",
      "conflictOrder": "P -> C -> L",
      "conflicts": [
        "R9 特例优先于 7.2 通则：与守势唯一槽取最高不叠乘",
        "同周三条同时生效时按 P → C → L 顺序结算"
      ],
      "ruling": "R9",
      "params": {
        "damageTakenReduction": 0.15,
        "stacking": "maxWithGuardSlot"
      },
      "desc": "正向灵波 P3：全体受到的伤害 −15%（乘算）；与调息 25%／狮子吼 30%／防御 30% 的守势唯一槽取最高值、不叠乘（R9）。",
      "hooks": [
        {
          "hook": "PRE_DAMAGE",
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "SET_GUARD",
              "value": 0.15,
              "mode": "max",
              "duration": 0,
              "desc": "受到伤害 −15%，与守势唯一槽取最高不叠乘（R9）"
            }
          ]
        }
      ]
    },
    {
      "id": "wave_c1",
      "code": "C1",
      "name": "错乱指引",
      "category": "混乱",
      "effect": "每次攻击有 30% 概率打错目标（在敌我全体合法目标中随机）",
      "rotation": "每周从正向／混乱／限定三类中各随机 1 条生效（本周三条），周日 24:00 轮换；匹配前公示，进入战斗后不可更换",
      "settlement": "按娱乐模式处理：不计段位，声望按 PVE 口径结算（胜 +30／负 −10），不计竞技点；数值沿用 4.3 伤害基准、4.4 控制命中、4.6 RP、4.7 回合上限",
      "conflictOrder": "P -> C -> L",
      "conflicts": [
        "同周三条同时生效时按 P → C → L 顺序结算",
        "控制类以最后判定为准；打错目标走 RNG_EFFECT 流并记掷骰日志"
      ],
      "params": {
        "chance": 0.3,
        "targetPool": "ALL_LEGAL_TARGETS_BOTH_SIDES",
        "rngStream": "RNG_EFFECT"
      },
      "desc": "混乱灵波 C1：每次攻击有 30% 概率改为攻击敌我全体合法目标中随机一个；掷骰记录骰点与阈值。",
      "hooks": [
        {
          "hook": "RESOLVE_TARGET",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "SUBSTITUTE_ACTION",
              "chance": 0.3,
              "targetPool": "ALL_LEGAL_TARGETS_BOTH_SIDES",
              "rngStream": "RNG_EFFECT",
              "desc": "30% 概率打错目标（敌我全体合法目标中随机）"
            }
          ]
        }
      ]
    },
    {
      "id": "wave_c2",
      "code": "C2",
      "name": "攻防倒置",
      "category": "混乱",
      "effect": "全体物攻与物防数值互换、法攻与法防数值互换后进入战斗",
      "rotation": "每周从正向／混乱／限定三类中各随机 1 条生效（本周三条），周日 24:00 轮换；匹配前公示，进入战斗后不可更换",
      "settlement": "按娱乐模式处理：不计段位，声望按 PVE 口径结算（胜 +30／负 −10），不计竞技点；数值沿用 4.3 伤害基准、4.4 控制命中、4.6 RP、4.7 回合上限",
      "conflictOrder": "P -> C -> L",
      "conflicts": [
        "同周三条同时生效时按 P → C → L 顺序结算",
        "属性快照于战前派生后互换并公示"
      ],
      "params": {
        "physSwap": [
          "atkPhys",
          "defPhys"
        ],
        "magSwap": [
          "atkMag",
          "defMag"
        ],
        "timing": "ON_BATTLE_INIT"
      },
      "desc": "混乱灵波 C2：进入战斗前，全体物攻与物防互换、法攻与法防互换；战前属性快照公示互换结果。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "atkPhys",
              "swapWith": "defPhys",
              "desc": "物攻与物防数值互换"
            },
            {
              "op": "MOD_STAT",
              "stat": "atkMag",
              "swapWith": "defMag",
              "desc": "法攻与法防数值互换"
            }
          ]
        }
      ]
    },
    {
      "id": "wave_c3",
      "code": "C3",
      "name": "死者复生",
      "category": "混乱",
      "effect": "每回合结束时随机复活 1 个已阵亡／灵契断绝单位，恢复 50% 最大气血",
      "rotation": "每周从正向／混乱／限定三类中各随机 1 条生效（本周三条），周日 24:00 轮换；匹配前公示，进入战斗后不可更换",
      "settlement": "按娱乐模式处理：不计段位，声望按 PVE 口径结算（胜 +30／负 −10），不计竞技点；数值沿用 4.3 伤害基准、4.4 控制命中、4.6 RP、4.7 回合上限",
      "conflictOrder": "P -> C -> L",
      "conflicts": [
        "同周三条同时生效时按 P → C → L 顺序结算",
        "随机目标取 DEAD／SEVERED 状态单位，走 RNG_EFFECT 流"
      ],
      "params": {
        "reviveCount": 1,
        "hpRatio": 0.5,
        "eligibleStates": [
          "DEAD",
          "SEVERED"
        ],
        "rngStream": "RNG_EFFECT"
      },
      "desc": "混乱灵波 C3：每回合结束时从已阵亡／灵契断绝单位中随机复活 1 个，恢复其 50% 最大气血。",
      "hooks": [
        {
          "hook": "ON_TURN_END",
          "oncePer": "round",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "REVIVE",
              "count": 1,
              "targetPool": [
                "DEAD",
                "SEVERED"
              ],
              "hpRatio": 0.5,
              "random": true,
              "rngStream": "RNG_EFFECT",
              "desc": "随机复活 1 个已阵亡／灵契断绝单位，恢复 50% 最大气血"
            }
          ]
        }
      ]
    },
    {
      "id": "wave_c4",
      "code": "C4",
      "name": "怒气失控",
      "category": "混乱",
      "effect": "行动获得 RP 改为随机 0–30；大招伤害在 100–200 RP 区间随机 ±25%",
      "rotation": "每周从正向／混乱／限定三类中各随机 1 条生效（本周三条），周日 24:00 轮换；匹配前公示，进入战斗后不可更换",
      "settlement": "按娱乐模式处理：不计段位，声望按 PVE 口径结算（胜 +30／负 −10），不计竞技点；数值沿用 4.3 伤害基准、4.4 控制命中、4.6 RP、4.7 回合上限",
      "conflictOrder": "P -> C -> L",
      "conflicts": [
        "同周三条同时生效时按 P → C → L 顺序结算",
        "RP 行动软上限 100／硬上限 200 与 4.6 口径一致；随机流 RNG_EFFECT"
      ],
      "params": {
        "actionRpMin": 0,
        "actionRpMax": 30,
        "ultRpRange": [
          100,
          200
        ],
        "ultDamageVariance": 0.25,
        "rngStream": "RNG_EFFECT"
      },
      "desc": "混乱灵波 C4：完成行动不再固定 +15 RP，改为随机 0–30；大招在 100–200 RP 区间伤害随机 ±25%。",
      "hooks": [
        {
          "hook": "ON_ACTION_DONE",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "GAIN_RP",
              "replaces": 15,
              "randomMin": 0,
              "randomMax": 30,
              "rngStream": "RNG_EFFECT",
              "desc": "行动获得 RP 改为随机 0–30"
            }
          ]
        },
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "flag('isUltimate') == 1"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "SET_FLAG",
              "flag": "ultDamageRandomVariance",
              "value": 0.25,
              "rpRange": [
                100,
                200
              ],
              "rngStream": "RNG_EFFECT",
              "desc": "大招伤害在 100–200 RP 区间随机 ±25%"
            }
          ]
        }
      ]
    },
    {
      "id": "wave_c5",
      "code": "C5",
      "name": "五行颠倒",
      "category": "混乱",
      "effect": "五行克制关系反转（克制 ×0.8、被克 ×1.25），配队界面标注本周反转",
      "rotation": "每周从正向／混乱／限定三类中各随机 1 条生效（本周三条），周日 24:00 轮换；匹配前公示，进入战斗后不可更换",
      "settlement": "按娱乐模式处理：不计段位，声望按 PVE 口径结算（胜 +30／负 −10），不计竞技点；数值沿用 4.3 伤害基准、4.4 控制命中、4.6 RP、4.7 回合上限",
      "conflictOrder": "P -> C -> L",
      "conflicts": [
        "R15：与 2.2 周常「五行克制反转」共用 flags.invertFiveElements，同步作用于生成端五行混编约束与战斗端克制系数",
        "同周三条同时生效时按 P → C → L 顺序结算"
      ],
      "ruling": "R15",
      "params": {
        "counterCoef": 0.8,
        "counteredCoef": 1.25,
        "normalCoef": 1,
        "flag": "invertFiveElements"
      },
      "desc": "混乱灵波 C5：本周五行克制反转（克制 ×0.8、被克 ×1.25），配队界面标注；与周常五行反转共用 flags.invertFiveElements（R15）。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "SET_FLAG",
              "flag": "invertFiveElements",
              "value": true,
              "counterCoef": 0.8,
              "counteredCoef": 1.25,
              "appliesTo": [
                "opponentGeneration",
                "battle"
              ],
              "desc": "五行克制关系反转，生成端与战斗端共用同一标志（R15）"
            }
          ]
        }
      ]
    },
    {
      "id": "wave_l1",
      "code": "L1",
      "name": "仅用普攻",
      "category": "限定",
      "effect": "全体只能使用普攻（大招、主动技能、法宝禁用）；灵宠灵力技能禁用",
      "rotation": "每周从正向／混乱／限定三类中各随机 1 条生效（本周三条），周日 24:00 轮换；匹配前公示，进入战斗后不可更换",
      "settlement": "按娱乐模式处理：不计段位，声望按 PVE 口径结算（胜 +30／负 −10），不计竞技点；数值沿用 4.3 伤害基准、4.4 控制命中、4.6 RP、4.7 回合上限",
      "conflictOrder": "P -> C -> L",
      "conflicts": [
        "限定类在 P → C → L 顺序中最后判定，禁用类规则优先于技能释放",
        "普攻 0 MP／0 灵力，必中，行动 +15 RP 照常"
      ],
      "params": {
        "allowedAction": "BASIC_ATTACK",
        "disabled": [
          "ULTIMATE",
          "ACTIVE_SKILL",
          "ARTIFACT",
          "PET_SPIRIT_SKILL"
        ]
      },
      "desc": "限定灵波 L1：全体只能普攻；人物大招、主动技能与法宝禁用，灵宠灵力技能禁用。",
      "hooks": [
        {
          "hook": "ON_COMMAND",
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "SET_FLAG",
              "flag": "onlyBasicAttack",
              "value": true,
              "disabled": [
                "ULTIMATE",
                "ACTIVE_SKILL",
                "ARTIFACT",
                "PET_SPIRIT_SKILL"
              ],
              "desc": "仅允许使用普攻"
            },
            {
              "op": "SUBSTITUTE_ACTION",
              "actionType": "BASIC_ATTACK",
              "desc": "非普攻指令改为普攻"
            }
          ]
        }
      ]
    },
    {
      "id": "wave_l2",
      "code": "L2",
      "name": "同速对决",
      "category": "限定",
      "effect": "全体速度强制相同（取双方速度平均值），行动序按编组序号循环",
      "rotation": "每周从正向／混乱／限定三类中各随机 1 条生效（本周三条），周日 24:00 轮换；匹配前公示，进入战斗后不可更换",
      "settlement": "按娱乐模式处理：不计段位，声望按 PVE 口径结算（胜 +30／负 −10），不计竞技点；数值沿用 4.3 伤害基准、4.4 控制命中、4.6 RP、4.7 回合上限",
      "conflictOrder": "P -> C -> L",
      "conflicts": [
        "同周三条同时生效时按 P → C → L 顺序结算",
        "行动序按 unitId 升序（A0..A9、B0..B9）循环，延迟行动仍按 4.1 分阶段"
      ],
      "params": {
        "speedSource": "AVERAGE_BOTH_SIDES",
        "queueOrder": "GROUP_INDEX_ASC"
      },
      "desc": "限定灵波 L2：全体速度统一为双方速度平均值，行动序列按编组序号循环。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "speed",
              "mode": "set",
              "valueSource": "AVERAGE_BOTH_SIDES",
              "desc": "全体速度取双方速度平均值"
            }
          ]
        },
        {
          "hook": "BUILD_ACTION_QUEUE",
          "oncePer": "round",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "SET_FLAG",
              "flag": "queueByGroupIndex",
              "value": true,
              "desc": "行动序按编组序号循环"
            }
          ]
        }
      ]
    },
    {
      "id": "wave_l3",
      "code": "L3",
      "name": "无援之境",
      "category": "限定",
      "effect": "禁用复苏与药瓶，倒地单位只能靠普通治疗扶起",
      "rotation": "每周从正向／混乱／限定三类中各随机 1 条生效（本周三条），周日 24:00 轮换；匹配前公示，进入战斗后不可更换",
      "settlement": "按娱乐模式处理：不计段位，声望按 PVE 口径结算（胜 +30／负 −10），不计竞技点；数值沿用 4.3 伤害基准、4.4 控制命中、4.6 RP、4.7 回合上限",
      "conflictOrder": "P -> C -> L",
      "conflicts": [
        "同周三条同时生效时按 P → C → L 顺序结算",
        "普通治疗扶起固定 30%（4.7），不受治疗系数影响"
      ],
      "params": {
        "disabled": [
          "REVIVE_SKILL",
          "POTION"
        ],
        "allowedRecovery": "NORMAL_HEAL_30PCT"
      },
      "desc": "限定灵波 L3：禁用复苏与药瓶；倒地单位仅能由普通治疗按固定 30% 扶起。",
      "hooks": [
        {
          "hook": "ON_COMMAND",
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "SET_FLAG",
              "flag": "disableReviveAndPotion",
              "value": true,
              "disabled": [
                "REVIVE_SKILL",
                "POTION"
              ],
              "allowedRecovery": "NORMAL_HEAL_30PCT",
              "desc": "禁用复苏与药瓶，倒地仅普通治疗扶起"
            }
          ]
        }
      ]
    },
    {
      "id": "wave_l4",
      "code": "L4",
      "name": "一击必杀",
      "category": "限定",
      "effect": "全体气血上限锁定为 100%，伤害倍率统一 ×2，护盾效果禁用",
      "rotation": "每周从正向／混乱／限定三类中各随机 1 条生效（本周三条），周日 24:00 轮换；匹配前公示，进入战斗后不可更换",
      "settlement": "按娱乐模式处理：不计段位，声望按 PVE 口径结算（胜 +30／负 −10），不计竞技点；数值沿用 4.3 伤害基准、4.4 控制命中、4.6 RP、4.7 回合上限",
      "conflictOrder": "P -> C -> L",
      "conflicts": [
        "同周三条同时生效时按 P → C → L 顺序结算",
        "伤害倍率 ×2 仍走 4.3 十步与伤害下限 1；护盾禁用覆盖所有护盾来源"
      ],
      "params": {
        "maxHpRatio": 1,
        "damageMultiplier": 2,
        "shieldDisabled": true
      },
      "desc": "限定灵波 L4：全体气血上限锁定为最大气血的 100%，伤害倍率统一 ×2，所有护盾效果禁用。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "oncePer": "battle",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "maxHp",
              "mode": "set",
              "ratio": 1,
              "desc": "气血上限锁定为 100%"
            },
            {
              "op": "SET_FLAG",
              "flag": "shieldDisabled",
              "value": true,
              "desc": "护盾效果禁用"
            }
          ]
        },
        {
          "hook": "PRE_DAMAGE",
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "damageMultiplier",
              "mode": "mul",
              "value": 2,
              "desc": "伤害倍率统一 ×2"
            }
          ]
        }
      ]
    },
    {
      "id": "wave_l5",
      "code": "L5",
      "name": "纯粹五行",
      "category": "限定",
      "effect": "禁用元素反应与状态附着，仅保留普攻、五行克制与暴击",
      "rotation": "每周从正向／混乱／限定三类中各随机 1 条生效（本周三条），周日 24:00 轮换；匹配前公示，进入战斗后不可更换",
      "settlement": "按娱乐模式处理：不计段位，声望按 PVE 口径结算（胜 +30／负 −10），不计竞技点；数值沿用 4.3 伤害基准、4.4 控制命中、4.6 RP、4.7 回合上限",
      "conflictOrder": "P -> C -> L",
      "conflicts": [
        "同周三条同时生效时按 P → C → L 顺序结算",
        "五行克制保留（克制 1.25／被克 0.8／无关 1.0），暴击保留（5%／×1.5）"
      ],
      "params": {
        "disabled": [
          "ELEMENT_REACTION",
          "STATUS_ATTACH"
        ],
        "retained": [
          "BASIC_ATTACK",
          "FIVE_ELEMENTS",
          "CRIT"
        ]
      },
      "desc": "限定灵波 L5：禁用元素反应与状态附着，仅保留普攻、五行克制与暴击。",
      "hooks": [
        {
          "hook": "ON_STATUS_ATTACH",
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "SET_FLAG",
              "flag": "disableStatusAttach",
              "value": true,
              "desc": "禁用状态附着"
            }
          ]
        },
        {
          "hook": "ON_ELEMENT_REACTION",
          "oncePer": "turn",
          "priorityClass": "DEFENSE_IMMUNE",
          "ops": [
            {
              "op": "SET_FLAG",
              "flag": "disableElementReaction",
              "value": true,
              "desc": "禁用元素反应"
            }
          ]
        }
      ]
    },
    {
      "id": "wave_l6",
      "code": "P4",
      "name": "怒火连天",
      "category": "正向",
      "effect": "全体行动获得 RP 由 +15 提升至 +25；受击 RP 不变",
      "rotation": "每周从正向／混乱／限定三类中各随机 1 条生效（本周三条），周日 24:00 轮换；匹配前公示，进入战斗后不可更换",
      "settlement": "按娱乐模式处理：不计段位，声望按 PVE 口径结算（胜 +30／负 −10），不计竞技点；数值沿用 4.3 伤害基准、4.4 控制命中、4.6 RP、4.7 回合上限",
      "conflictOrder": "P -> C -> L",
      "conflicts": [
        "同周三条同时生效时按 P → C → L 顺序结算",
        "行动软上限 100 不变；受击 RP 仍按损失生命百分比 ×100、单次上限 +75、硬上限 200"
      ],
      "params": {
        "actionRpGain": 25,
        "replaces": 15,
        "hitRpUnchanged": true
      },
      "desc": "正向灵波 P4（扩展槽位）：全体完成行动获得 RP 由 +15 提升至 +25；受击 RP 规则不变。",
      "hooks": [
        {
          "hook": "ON_ACTION_DONE",
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "GAIN_RP",
              "replaces": 15,
              "value": 25,
              "hitRpUnchanged": true,
              "desc": "行动获得 RP 由 +15 提升至 +25，受击 RP 不变"
            }
          ]
        }
      ]
    },
    {
      "id": "wave_l7",
      "code": "P5",
      "name": "疾风骤雨",
      "category": "正向",
      "effect": "全体速度 +20%，每回合额外获得 5 MP",
      "rotation": "每周从正向／混乱／限定三类中各随机 1 条生效（本周三条），周日 24:00 轮换；匹配前公示，进入战斗后不可更换",
      "settlement": "按娱乐模式处理：不计段位，声望按 PVE 口径结算（胜 +30／负 −10），不计竞技点；数值沿用 4.3 伤害基准、4.4 控制命中、4.6 RP、4.7 回合上限",
      "conflictOrder": "P -> C -> L",
      "conflicts": [
        "同周三条同时生效时按 P → C → L 顺序结算",
        "回合末基础 MP +10 与本效果 +5 相加（合计 +15），与回元真诀同源取最高不叠乘"
      ],
      "params": {
        "speedBonus": 0.2,
        "extraMpPerRound": 5,
        "baseMpPerRound": 10
      },
      "desc": "正向灵波 P5（扩展槽位）：全体速度 +20%，每回合额外获得 5 MP（与基础 MP +10 合计 +15）。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "speed",
              "mode": "mul",
              "value": 1.2,
              "desc": "全体速度 +20%"
            }
          ]
        },
        {
          "hook": "ON_TURN_END",
          "oncePer": "round",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "GAIN_MP",
              "target": "ALL_HEROES",
              "value": 5,
              "desc": "每回合额外获得 5 MP"
            }
          ]
        }
      ]
    }
  ],
  "blessings": [
    {
      "id": "bless_01",
      "name": "灵泉灌注",
      "category": "MP",
      "effect": "全体 MP 上限 +20，立即回复 20 MP",
      "stackable": true,
      "stacksMax": 3,
      "cap": 60,
      "battleOnly": true,
      "poolRule": "战斗层结束 3 选 1；同局已选不再出现；达到叠加上限后从池中剔除；仅本局生效，退出清空",
      "conflicts": [
        "与同类别祝福各自独立结算；达到 +60 上限后从祝福池剔除"
      ],
      "params": {
        "maxMpBonusPerStack": 20,
        "immediateMpRestorePerStack": 20,
        "cap": 60
      },
      "desc": "MP 类祝福：全体 MP 上限 +20 并立即回复 20 MP；可叠加，上限 +60（最多 3 层），仅本局生效。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "maxMp",
              "mode": "add",
              "value": 20,
              "cap": 60,
              "desc": "全体 MP 上限 +20，上限 +60"
            },
            {
              "op": "GAIN_MP",
              "target": "ALL_HEROES",
              "value": 20,
              "desc": "立即回复 20 MP"
            }
          ]
        }
      ]
    },
    {
      "id": "bless_02",
      "name": "回元真诀",
      "category": "MP",
      "effect": "每回合 MP 回复 +5（基础 +10 → +15）",
      "stackable": false,
      "stacksMax": 1,
      "cap": 5,
      "battleOnly": true,
      "poolRule": "战斗层结束 3 选 1；同局已选不再出现；仅本局生效，退出清空",
      "conflicts": [
        "不可叠加；与灵波 P5「疾风骤雨」每回合额外 +5 MP 同源，取最高不叠乘"
      ],
      "params": {
        "extraMpPerRound": 5,
        "baseMpPerRound": 10,
        "totalMpPerRound": 15
      },
      "desc": "MP 类祝福：每回合 MP 回复由 +10 提高到 +15（额外 +5）；不可叠加，仅本局生效。",
      "hooks": [
        {
          "hook": "ON_TURN_END",
          "oncePer": "round",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "GAIN_MP",
              "target": "ALL_HEROES",
              "value": 5,
              "desc": "每回合 MP 回复 +5（基础 +10 → +15）"
            }
          ]
        }
      ]
    },
    {
      "id": "bless_03",
      "name": "大招预热",
      "category": "MP",
      "effect": "全体进战初始 RP +20",
      "stackable": true,
      "stacksMax": 3,
      "cap": 60,
      "battleOnly": true,
      "poolRule": "战斗层结束 3 选 1；同局已选不再出现；达到叠加上限后从池中剔除；仅本局生效，退出清空",
      "conflicts": [
        "与灵波 P1 回满 RP 同时存在时按 RP 硬上限 200 钳制"
      ],
      "params": {
        "initialRpPerStack": 20,
        "cap": 60
      },
      "desc": "MP 类祝福：全体进入战斗时初始 RP +20；可叠加，上限 +60（最多 3 层），仅本局生效。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "GAIN_RP",
              "target": "ALL_UNITS",
              "value": 20,
              "cap": 60,
              "desc": "全体进战初始 RP +20"
            }
          ]
        }
      ]
    },
    {
      "id": "bless_04",
      "name": "锋芒毕露",
      "category": "暴击",
      "effect": "全体暴击率 +10%",
      "stackable": true,
      "stacksMax": 3,
      "cap": 0.3,
      "battleOnly": true,
      "poolRule": "战斗层结束 3 选 1；同局已选不再出现；达到叠加上限后从池中剔除；仅本局生效，退出清空",
      "conflicts": [
        "暴击率 +30% 上限；达到上限后从祝福池剔除"
      ],
      "params": {
        "critRatePerStack": 0.1,
        "cap": 0.3
      },
      "desc": "暴击类祝福：全体暴击率 +10%；可叠加，上限 +30%（最多 3 层），仅本局生效。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "critRate",
              "mode": "add",
              "value": 0.1,
              "cap": 0.3,
              "desc": "全体暴击率 +10%"
            }
          ]
        }
      ]
    },
    {
      "id": "bless_05",
      "name": "会心一击",
      "category": "暴击",
      "effect": "全体暴击伤害 +20%",
      "stackable": true,
      "stacksMax": 3,
      "cap": 0.6,
      "battleOnly": true,
      "poolRule": "战斗层结束 3 选 1；同局已选不再出现；达到叠加上限后从池中剔除；仅本局生效，退出清空",
      "conflicts": [
        "暴击伤害 +60% 上限；达到上限后从祝福池剔除"
      ],
      "params": {
        "critDamagePerStack": 0.2,
        "cap": 0.6
      },
      "desc": "暴击类祝福：全体暴击伤害 +20%（基础暴击 ×1.5）；可叠加，上限 +60%（最多 3 层），仅本局生效。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "critDamage",
              "mode": "add",
              "value": 0.2,
              "cap": 0.6,
              "desc": "全体暴击伤害 +20%"
            }
          ]
        }
      ]
    },
    {
      "id": "bless_06",
      "name": "破军之势",
      "category": "暴击",
      "effect": "对气血低于 30% 目标暴击率额外 +15%",
      "stackable": false,
      "stacksMax": 1,
      "cap": 0.15,
      "battleOnly": true,
      "poolRule": "战斗层结束 3 选 1；同局已选不再出现；仅本局生效，退出清空",
      "conflicts": [
        "不可叠加；仅当目标气血百分比 < 30% 时生效"
      ],
      "params": {
        "hpThreshold": 0.3,
        "critRateBonus": 0.15
      },
      "desc": "暴击类祝福：攻击气血低于 30% 的目标时暴击率额外 +15%；不可叠加，仅本局生效。",
      "hooks": [
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "target.hp / target.maxHp < 0.3"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "critRate",
              "mode": "add",
              "value": 0.15,
              "desc": "对气血低于 30% 目标暴击率额外 +15%"
            }
          ]
        }
      ]
    },
    {
      "id": "bless_07",
      "name": "风行步",
      "category": "速度",
      "effect": "全体速度 +10%",
      "stackable": true,
      "stacksMax": 3,
      "cap": 0.3,
      "battleOnly": true,
      "poolRule": "战斗层结束 3 选 1；同局已选不再出现；达到叠加上限后从池中剔除；仅本局生效，退出清空",
      "conflicts": [
        "速度 +30% 上限；与「先发制人」首回合 +30% 分时段各自结算"
      ],
      "params": {
        "speedBonusPerStack": 0.1,
        "cap": 0.3
      },
      "desc": "速度类祝福：全体速度 +10%；可叠加，上限 +30%（最多 3 层），仅本局生效。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "speed",
              "mode": "mul",
              "value": 1.1,
              "cap": 0.3,
              "desc": "全体速度 +10%"
            }
          ]
        }
      ]
    },
    {
      "id": "bless_08",
      "name": "先发制人",
      "category": "速度",
      "effect": "每场战斗首回合全体速度 +30%",
      "stackable": false,
      "stacksMax": 1,
      "cap": 0.3,
      "battleOnly": true,
      "poolRule": "战斗层结束 3 选 1；同局已选不再出现；仅本局生效，退出清空",
      "conflicts": [
        "不可叠加；仅首回合生效，不改变「先后手仅影响初始状态」口径"
      ],
      "params": {
        "round": 1,
        "speedBonus": 0.3
      },
      "desc": "速度类祝福：每场战斗首回合全体速度 +30%；不可叠加，仅本局生效。",
      "hooks": [
        {
          "hook": "ON_ROUND_START",
          "when": {
            "expr": "state.round == 1"
          },
          "oncePer": "round",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "speed",
              "mode": "mul",
              "value": 1.3,
              "turns": 1,
              "desc": "首回合全体速度 +30%"
            }
          ]
        }
      ]
    },
    {
      "id": "bless_09",
      "name": "追风逐影",
      "category": "速度",
      "effect": "闪避成功后下一次攻击伤害 +15%",
      "stackable": false,
      "stacksMax": 1,
      "cap": 0.15,
      "battleOnly": true,
      "poolRule": "战斗层结束 3 选 1；同局已选不再出现；仅本局生效，退出清空",
      "conflicts": [
        "不可叠加；同类「闪避成功后下次攻击增伤」效果取最高不叠乘"
      ],
      "params": {
        "dodgeTrigger": true,
        "nextAttackDamageBonus": 0.15
      },
      "desc": "速度类祝福：闪避成功（基础 3% 判定）后，下一次攻击伤害 +15%；不可叠加，仅本局生效。",
      "hooks": [
        {
          "hook": "PRE_DAMAGE",
          "when": {
            "expr": "flag('dodgeSucceeded') == 1"
          },
          "oncePer": "turn",
          "priorityClass": "DAMAGE_MOD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "damageMultiplier",
              "mode": "mul",
              "value": 1.15,
              "consumeFlag": "dodgeSucceeded",
              "desc": "闪避成功后下一次攻击伤害 +15%"
            }
          ]
        }
      ]
    },
    {
      "id": "bless_10",
      "name": "金钟护体",
      "category": "护盾",
      "effect": "每场战斗开始时全体获得 10% 最大气血护盾",
      "stackable": true,
      "stacksMax": 3,
      "cap": 0.3,
      "battleOnly": true,
      "poolRule": "战斗层结束 3 选 1；同局已选不再出现；达到叠加上限后从池中剔除；仅本局生效，退出清空",
      "conflicts": [
        "护盾 +30% 上限；按 4.3 护盾规则等额吸收，吸收部分不掉血、不产受击 RP，直到打破或 3 回合"
      ],
      "params": {
        "shieldRatioPerStack": 0.1,
        "cap": 0.3,
        "duration": 3
      },
      "desc": "护盾类祝福：每场战斗开始时全体获得 10% 最大气血护盾；可叠加，上限 +30%（最多 3 层），仅本局生效。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "oncePer": "battle",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "SHIELD",
              "target": "ALL_UNITS",
              "ratio": 0.1,
              "cap": 0.3,
              "turns": 3,
              "desc": "全体获得 10% 最大气血护盾"
            }
          ]
        }
      ]
    },
    {
      "id": "bless_11",
      "name": "磐石之心",
      "category": "护盾",
      "effect": "护盾吸收量 +20%，护盾破碎反震 5% 最大气血伤害",
      "stackable": false,
      "stacksMax": 1,
      "cap": null,
      "battleOnly": true,
      "poolRule": "战斗层结束 3 选 1；同局已选不再出现；仅本局生效，退出清空",
      "conflicts": [
        "不可叠加；反震走 4.3 反噬链（深度 ≤2），不以反噬附着控制类状态"
      ],
      "params": {
        "shieldAbsorbBonus": 0.2,
        "breakReflectHpRatio": 0.05
      },
      "desc": "护盾类祝福：护盾吸收量 +20%，护盾破碎时反震攻击者 5% 最大气血伤害；不可叠加，仅本局生效。",
      "hooks": [
        {
          "hook": "APPLY_SHIELD",
          "oncePer": "turn",
          "priorityClass": "SHIELD",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "shieldAbsorb",
              "mode": "mul",
              "value": 1.2,
              "desc": "护盾吸收量 +20%"
            }
          ]
        },
        {
          "hook": "ON_HP_LOSS",
          "when": {
            "expr": "flag('shieldBroken') == 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "TRUE_DAMAGE",
              "target": "ATTACKER",
              "ratio": 0.05,
              "of": "maxHp",
              "desc": "护盾破碎反震 5% 最大气血伤害"
            }
          ]
        }
      ]
    },
    {
      "id": "bless_12",
      "name": "逆境回春",
      "category": "护盾",
      "effect": "护盾破碎时回复该单位 8% 最大气血",
      "stackable": false,
      "stacksMax": 1,
      "cap": null,
      "battleOnly": true,
      "poolRule": "战斗层结束 3 选 1；同局已选不再出现；仅本局生效，退出清空",
      "conflicts": [
        "不可叠加；每盾破碎仅触发一次"
      ],
      "params": {
        "breakHealHpRatio": 0.08
      },
      "desc": "护盾类祝福：护盾破碎时回复该单位 8% 最大气血；不可叠加，仅本局生效。",
      "hooks": [
        {
          "hook": "ON_HP_LOSS",
          "when": {
            "expr": "flag('shieldBroken') == 1"
          },
          "oncePer": "turn",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "HEAL",
              "target": "target",
              "ratio": 0.08,
              "of": "maxHp",
              "desc": "护盾破碎时回复该单位 8% 最大气血"
            }
          ]
        }
      ]
    }
  ],
  "events": [
    {
      "id": "evt_01",
      "name": "古祠机缘",
      "category": "事件房",
      "effect": "2 选 1：选项 A 全体气血回复 30%，获得 1 条随机 MP 类祝福；选项 B 全体攻击 +10%（仅本局），不获得祝福",
      "choiceMode": "2选1",
      "hasBattle": false,
      "roomType": "事件",
      "battleOnly": true,
      "conflicts": [
        "选项互斥，只能选其一",
        "选项 A 附带祝福从 MP 类祝福池 bless_01～bless_03 中随机 1 条，遵循「同局已选不再出现、达到叠加上限剔除」规则",
        "选项 B 攻击 +10% 仅本局生效，退出清空"
      ],
      "params": {
        "optionA": {
          "healHpRatio": 0.3,
          "blessingCategory": "MP",
          "blessingPool": [
            "bless_01",
            "bless_02",
            "bless_03"
          ],
          "blessingCount": 1
        },
        "optionB": {
          "attackBonus": 0.1,
          "battleOnly": true,
          "grantBlessing": false
        }
      },
      "options": [
        {
          "key": "A",
          "text": "全体气血回复 30%，获得 1 条随机 MP 类祝福",
          "healHpRatio": 0.3,
          "blessingCategory": "MP",
          "blessingPool": [
            "bless_01",
            "bless_02",
            "bless_03"
          ],
          "blessingCount": 1
        },
        {
          "key": "B",
          "text": "全体攻击 +10%（仅本局），不获得祝福",
          "attackBonus": 0.1,
          "battleOnly": true,
          "grantBlessing": false
        }
      ],
      "desc": "事件房「古祠机缘」：2 选 1。A 全体回复 30% 最大气血并获得 1 条随机 MP 类祝福；B 全体攻击 +10%（仅本局），不获得祝福。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "when": {
            "expr": "flag('eventChoice') == 'A'"
          },
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "HEAL",
              "target": "ALL_UNITS",
              "ratio": 0.3,
              "desc": "全体气血回复 30%"
            },
            {
              "op": "EMIT_EVENT",
              "event": "GRANT_RANDOM_BLESSING",
              "category": "MP",
              "pool": [
                "bless_01",
                "bless_02",
                "bless_03"
              ],
              "count": 1,
              "desc": "获得 1 条随机 MP 类祝福"
            }
          ]
        },
        {
          "hook": "ON_BATTLE_INIT",
          "when": {
            "expr": "flag('eventChoice') == 'B'"
          },
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "atkPhys",
              "mode": "mul",
              "value": 1.1,
              "battleOnly": true,
              "desc": "全体物攻 +10%（仅本局）"
            },
            {
              "op": "MOD_STAT",
              "stat": "atkMag",
              "mode": "mul",
              "value": 1.1,
              "battleOnly": true,
              "desc": "全体法攻 +10%（仅本局）"
            }
          ]
        }
      ]
    },
    {
      "id": "evt_02",
      "name": "残卷石壁",
      "category": "事件房",
      "effect": "2 选 1：选项 A 获得 1 条随机暴击类祝福；选项 B 解锁一件秘境专属套装 2 件部件",
      "choiceMode": "2选1",
      "hasBattle": false,
      "roomType": "事件",
      "battleOnly": true,
      "conflicts": [
        "选项互斥，只能选其一",
        "选项 A 附带祝福从暴击类祝福池 bless_04～bless_06 中随机 1 条，遵循「同局已选不再出现、达到叠加上限剔除」规则",
        "选项 B 解锁的秘境专属套装 2 件部件按 B.3／B.5 口径归属，不可声望直购"
      ],
      "params": {
        "optionA": {
          "blessingCategory": "暴击",
          "blessingPool": [
            "bless_04",
            "bless_05",
            "bless_06"
          ],
          "blessingCount": 1
        },
        "optionB": {
          "unlockSecretSetPiece": true,
          "pieces": 2
        }
      },
      "options": [
        {
          "key": "A",
          "text": "获得 1 条随机暴击类祝福",
          "blessingCategory": "暴击",
          "blessingPool": [
            "bless_04",
            "bless_05",
            "bless_06"
          ],
          "blessingCount": 1
        },
        {
          "key": "B",
          "text": "解锁一件秘境专属套装 2 件部件",
          "unlockSecretSetPiece": true,
          "pieces": 2
        }
      ],
      "desc": "事件房「残卷石壁」：2 选 1。A 获得 1 条随机暴击类祝福；B 解锁一件秘境专属套装 2 件部件。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "when": {
            "expr": "flag('eventChoice') == 'A'"
          },
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "EMIT_EVENT",
              "event": "GRANT_RANDOM_BLESSING",
              "category": "暴击",
              "pool": [
                "bless_04",
                "bless_05",
                "bless_06"
              ],
              "count": 1,
              "desc": "获得 1 条随机暴击类祝福"
            }
          ]
        },
        {
          "hook": "ON_BATTLE_INIT",
          "when": {
            "expr": "flag('eventChoice') == 'B'"
          },
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "EMIT_EVENT",
              "event": "UNLOCK_SECRET_SET_PIECE",
              "pieces": 2,
              "desc": "解锁一件秘境专属套装 2 件部件"
            }
          ]
        }
      ]
    },
    {
      "id": "evt_03",
      "name": "灵泉沐浴",
      "category": "事件房",
      "effect": "2 选 1：选项 A 清除全体本局负面强化，回复 20 MP；选项 B 全体速度 +8%（仅本局）",
      "choiceMode": "2选1",
      "hasBattle": false,
      "roomType": "事件",
      "battleOnly": true,
      "conflicts": [
        "选项互斥，只能选其一",
        "选项 A 仅清除本局负面强化，不清除倒地／灵契断绝；选项 B 速度 +8% 仅本局生效，退出清空"
      ],
      "params": {
        "optionA": {
          "cleanseDebuffEnhancements": true,
          "restoreMp": 20
        },
        "optionB": {
          "speedBonus": 0.08,
          "battleOnly": true
        }
      },
      "options": [
        {
          "key": "A",
          "text": "清除全体本局负面强化，回复 20 MP",
          "cleanseDebuffEnhancements": true,
          "restoreMp": 20
        },
        {
          "key": "B",
          "text": "全体速度 +8%（仅本局）",
          "speedBonus": 0.08,
          "battleOnly": true
        }
      ],
      "desc": "事件房「灵泉沐浴」：2 选 1。A 清除全体本局负面强化并回复 20 MP；B 全体速度 +8%（仅本局）。",
      "hooks": [
        {
          "hook": "ON_BATTLE_INIT",
          "when": {
            "expr": "flag('eventChoice') == 'A'"
          },
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "CLEANSE",
              "target": "ALL_UNITS",
              "scope": "RUN_DEBUFF_ENHANCEMENTS",
              "desc": "清除全体本局负面强化"
            },
            {
              "op": "GAIN_MP",
              "target": "ALL_HEROES",
              "value": 20,
              "desc": "回复 20 MP"
            }
          ]
        },
        {
          "hook": "ON_BATTLE_INIT",
          "when": {
            "expr": "flag('eventChoice') == 'B'"
          },
          "oncePer": "battle",
          "priorityClass": "OTHER",
          "ops": [
            {
              "op": "MOD_STAT",
              "stat": "speed",
              "mode": "mul",
              "value": 1.08,
              "battleOnly": true,
              "desc": "全体速度 +8%（仅本局）"
            }
          ]
        }
      ]
    }
  ],
  "economy": {
    "name": "养成与经济",
    "desc": "声望（PVE 产出，用于买装备、升灵宠、重置加点、装备淬炼）与竞技点（PVP 产出，仅兑换非数值／限定奖励）两套货币；所有价格与产出按 6.1／6.2／6.3 与 2.2 转录。",
    "reputation": {
      "name": "声望",
      "desc": "PVE 产出；胜 +30／负 −10；PVP 不计声望；灵波动荡按 PVE 口径结算（胜 +30／负 −10）；药瓶补充不进入声望数值体系。",
      "currency": "声望",
      "gain": {
        "win": 30,
        "lose": -10
      },
      "pvpGain": 0,
      "waveMode": {
        "win": 30,
        "lose": -10,
        "rankPoints": false,
        "arenaPoints": false
      },
      "pricingBaseline": "1 局 ≈ 1 次小提升",
      "uiNotice": "配队界面显示每项累计成本与当前声望余额；装备淬炼结果预览，确认后才扣声望"
    },
    "reputationPrices": {
      "name": "声望价格表（G1）",
      "desc": "装备解锁、灵宠升级、属性重置与装备淬炼的声望价格；灵宠升级每级按品种差异化成长率提升基础六维（1–3 级／4–5 级两段），上限 5 级，不增加 30 点加点。",
      "qualityUnlock": [
        {
          "quality": "凡品",
          "name": "凡品",
          "price": 0,
          "effectText": "默认解锁",
          "qualityCoef": 1,
          "affixCount": 0
        },
        {
          "quality": "良品",
          "name": "良品",
          "price": 60,
          "effectText": "永久解锁该品质装备",
          "qualityCoef": 1.2,
          "affixCount": 1
        },
        {
          "quality": "珍品",
          "name": "珍品",
          "price": 150,
          "effectText": "永久解锁",
          "qualityCoef": 1.5,
          "affixCount": 2
        },
        {
          "quality": "极品",
          "name": "极品",
          "price": 360,
          "effectText": "永久解锁",
          "qualityCoef": 1.9,
          "affixCount": 3
        },
        {
          "quality": "仙品",
          "name": "仙品",
          "price": 800,
          "effectText": "永久解锁",
          "qualityCoef": 2.4,
          "affixCount": 4
        }
      ],
      "qualityCoefficients": {
        "凡品": 1,
        "良品": 1.2,
        "珍品": 1.5,
        "极品": 1.9,
        "仙品": 2.4
      },
      "petLevelUp": {
        "desc": "每级按品种差异化成长率提升基础六维（见 3.4 基础成长配置表，分 1–3 级／4–5 级两段），上限 5 级；不增加 30 点加点点数。",
        "maxLevel": 5,
        "freeAllocationPoints": 30,
        "prices": [
          {
            "from": 1,
            "to": 2,
            "price": 40
          },
          {
            "from": 2,
            "to": 3,
            "price": 80
          },
          {
            "from": 3,
            "to": 4,
            "price": 140
          },
          {
            "from": 4,
            "to": 5,
            "price": 220
          }
        ]
      },
      "attributeReset": {
        "desc": "首次免费；重置后重新分配全部点数。",
        "firstFree": true,
        "hero": 30,
        "pet": 15
      },
      "equipmentReforge": {
        "desc": "基础重铸 20 × 品质系数；锁定 1 条重铸为基础 +10；仅可锁 1 条；配队界面预览确认后才扣声望。",
        "basePrice": 20,
        "lockedAffixExtra": 10,
        "maxLockedAffixes": 1,
        "formula": "20 * qualityCoef (+10 if lock 1 affix)",
        "previewBeforeDeduct": true
      }
    },
    "arenaPoints": {
      "name": "竞技点",
      "desc": "仅由 PVP 产出并服务端持久化；只兑换非数值／限定奖励；连败保护额外竞技点同样按兑换表使用。",
      "currency": "竞技点",
      "formula": {
        "desc": "竞技点产出 = (胜 40 / 负 15 / 平 20) × (1 + min(战力差, 20%) × 0.5) × 段位系数；战力差 = (对手有效战力 − 我方有效战力) / 我方有效战力，仅正值生效；连败保护额外 +20 竞技点与上式叠加。",
        "base": {
          "win": 40,
          "lose": 15,
          "draw": 20
        },
        "powerDiffCap": 0.2,
        "powerDiffFactor": 0.5,
        "powerDiffDef": "(opponentEffectivePower - ownEffectivePower) / ownEffectivePower",
        "positiveOnly": true,
        "rankCoefficients": {
          "修士": 1.5,
          "真人": 1.3,
          "天师": 1.15,
          "仙尊": 1
        },
        "losingStreakProtectionBonus": 20
      },
      "rankPoints": {
        "name": "段位胜点",
        "desc": "与竞技点为两套货币；灵波动荡不计段位。",
        "win": 20,
        "lose": -15
      },
      "pvpBuffs": {
        "name": "战意 buff 与连败保护",
        "desc": "有效战力差 >20% 时弱势方获战意 buff；战意 buff 与连败保护互斥；未触发战意时连败 3 局后下一局对手有效战力上限 −10%。",
        "moraleBuff": {
          "name": "战意 buff",
          "triggerPowerDiff": 0.2,
          "side": "DISADVANTAGED",
          "atkPhysBonus": 0.1,
          "atkMagBonus": 0.1,
          "initialRp": 15,
          "rpSoftCap": 100,
          "noExtraGainWhenRpAtLeast": 100,
          "mutuallyExclusiveWithLosingStreakProtection": true
        },
        "losingStreakProtection": {
          "name": "连败保护",
          "extraArenaPoints": 20,
          "streakThreshold": 3,
          "nextOpponentEffectivePowerCapDelta": -0.1,
          "requiresNoMoraleBuff": true
        }
      },
      "shop": {
        "name": "竞技点数兑换表（G13）",
        "desc": "四类奖励按稀有度分档，兑换即时到账；挑战券仅用于进入秘境，Demo 阶段不消耗挑战券；连败保护额外竞技点同样按本表兑换。",
        "items": [
          {
            "category": "外观",
            "rarity": "普通",
            "item": "头像框／聊天气泡",
            "price": 150,
            "limit": "不限"
          },
          {
            "category": "外观",
            "rarity": "稀有",
            "item": "战斗背景",
            "price": 300,
            "limit": "不限"
          },
          {
            "category": "竞技限定法宝",
            "rarity": "限定",
            "item": "法宝外观（不带数值）",
            "price": 800,
            "limit": "每赛季 1"
          },
          {
            "category": "灵宠皮肤",
            "rarity": "普通",
            "item": "单只灵宠皮肤",
            "price": 300,
            "limit": "不限"
          },
          {
            "category": "灵宠皮肤",
            "rarity": "史诗",
            "item": "全套 9 种皮肤",
            "price": 1200,
            "limit": "每赛季 1"
          },
          {
            "category": "秘境挑战券",
            "rarity": "消耗",
            "item": "秘境挑战券 ×1",
            "price": 60,
            "limit": "每周 5 张"
          }
        ],
        "challengeTicket": {
          "name": "秘境挑战券",
          "priceArenaPoints": 60,
          "weeklyLimit": 5,
          "weeklyTotalArenaPoints": 300,
          "enterCost": 1,
          "demoCost": 0,
          "calibration": "以每周 5 张秘境挑战券（300 点）反校：全胜约 7–8 场、五成胜率约 11 场"
        }
      }
    },
    "longTermGoals": {
      "name": "长线目标定案（G14／C12）",
      "desc": "「灵宠进化碎片?」不保留：取消该道具，不进入秘境掉落池与竞技点数兑换表。",
      "evolutionShardsRetained": false,
      "petLongTermPaths": [
        "灵宠升级 1–5 级（6.1，声望）",
        "秘境专属套装收集（B.3／B.5）",
        "专属羁绊与协战构筑（3.4）"
      ],
      "freeAllocationPointsUnchanged": 30
    },
    "settlement": {
      "name": "结算与持久化",
      "desc": "战斗结束写入 lastBattle（胜负、回合数、MVP、时间戳）并立即持久化，beforeunload 兜底；胜 +30 声望／负 −10（PVP 不计声望）。",
      "lastBattleFields": [
        "winner",
        "rounds",
        "mvp",
        "timestamp"
      ],
      "persistImmediately": true,
      "beforeunloadFallback": true,
      "reputation": {
        "win": 30,
        "lose": -10
      },
      "pvpReputation": false
    }
  },
  "matchmaking": {
    "name": "匹配与对手生成",
    "desc": "2.2 PVP 服务端队列与单人动态难度参数，以及 7.4／7.5 交互法宝倒计时、消息信封、seq／stateVersion 与重连约束；数值全部按需求原文转录。",
    "pvpQueue": {
      "name": "PVP 服务端队列",
      "desc": "先按段位（修士→真人→天师→仙尊）筛选，段位内按有效战力差收敛；界面显示有效战力及加成来源、可接受战力差、等待秒数、队列人数，可取消。",
      "rankOrder": [
        "修士",
        "真人",
        "天师",
        "仙尊"
      ],
      "powerDiffBasis": "effectivePower",
      "powerDiffDef": "(对手有效战力 − 我方有效战力) / 我方有效战力，仅正值生效",
      "initialTolerance": 0.08,
      "expandStep": 0.04,
      "expandIntervalSec": 3,
      "maxTolerance": 0.4,
      "crossRankAfterSec": 15,
      "crossRankRule": "等待 >15 秒开放跨段；跨段仅按有效战力差",
      "onlyTwoPlayersIgnorePowerDiff": true,
      "display": [
        "有效战力及加成来源",
        "可接受战力差",
        "等待秒数",
        "队列人数",
        "可取消"
      ],
      "matchmakingEditRule": "匹配中可去配队页调整；若期间匹配成功，按修改前状态进入战斗",
      "disconnect": {
        "queued": "自动出队",
        "matchedNotStarted": "一方退出则对手重排",
        "inBattle": "另一方判胜",
        "interactPending": "视为放弃、不判负"
      },
      "effectivePowerDiffNotice": {
        "desc": "有效战力差公示口径；有效战力差 >20% 时弱势方获战意 buff（全体物攻与法攻各 +10%、开局 RP +15、受 RP ≥100 不再增加约束）；战意 buff 与连败保护互斥。",
        "formula": "(对手有效战力 − 我方有效战力) / 我方有效战力",
        "positiveOnly": true,
        "moraleThreshold": 0.2
      },
      "rankPoints": {
        "win": 20,
        "lose": -15,
        "separateFromArenaPoints": true
      }
    },
    "soloDynamicDifficulty": {
      "name": "单人动态难度与对手生成",
      "desc": "读取玩家队伍战力 P，按动态难度系数 D 叠加三层玩家画像生成 P' 与 T'，从池按权重组合逼近 T'；战前完整公开敌方阵容与五行。",
      "baseTarget": {
        "P": "玩家队伍战力",
        "T": "P × random(0.95, 1.05)",
        "randomMin": 0.95,
        "randomMax": 1.05
      },
      "profile": {
        "L": {
          "name": "等级段",
          "min": 1,
          "max": 10
        },
        "E": {
          "name": "装备评分分位",
          "min": 0,
          "max": 1
        },
        "W": {
          "name": "近 20 场胜率",
          "min": 0,
          "max": 1,
          "default": 0.5
        }
      },
      "difficultyFormula": {
        "desc": "D = clamp(1 + 0.10·(L−L̄)/L̄ + 0.08·(E−0.5) + 0.12·(W−0.5), 0.85, 1.15)；P' = P × D；T' = P' × random(0.95, 1.05)；在锚点 P 上叠加三层画像，不改误差口径。",
        "L_coef": 0.1,
        "E_coef": 0.08,
        "W_coef": 0.12,
        "E_baseline": 0.5,
        "W_baseline": 0.5,
        "clampMin": 0.85,
        "clampMax": 1.15
      },
      "errorTolerance": {
        "normal": 0.03,
        "fiveElementsConflict": 0.05,
        "formula": "ε = (实际Σ − T') / T'，截断于 ±3%（五行冲突放宽 ±5%）"
      },
      "fiveElementsConstraint": {
        "desc": "敌方对己方的五行克制系数均值 ≥0.9（即不劣于 −0.1），通过同权重单位替换实现；与 ±3% 战力误差冲突时优先满足五行约束，误差放宽至 ±5%；周常「五行克制反转」时同步反转该约束（R15 共用 flags.invertFiveElements）。",
        "counterCoefMeanMin": 0.9,
        "toleranceDelta": -0.1,
        "method": "同权重单位替换",
        "priorityOverPowerError": true,
        "relaxedErrorTolerance": 0.05,
        "invertFlag": "invertFiveElements",
        "filterTiming": "抽样后硬过滤"
      },
      "samplingWeights": {
        "sect": {
          "desc": "5 门派各 0.20；W>0.6 时克制玩家主修者 ×1.3 后归一；多项分布 Multi(n,p_vec)。",
          "baseEach": 0.2,
          "counterMainSectBoostWhenWHigherThan": 0.6,
          "counterMainSectMultiplier": 1.3,
          "normalize": true
        },
        "pet": {
          "desc": "9 品种按玩家携带反频加权；多项分布 Multi(n,p_vec)。",
          "method": "inversePlayerCarryFrequency"
        },
        "equipment": {
          "desc": "凡/良/珍/极/仙 = 0.10/0.20/0.35/0.25/0.10；随 L 上移，仙品仅秘境档。",
          "凡品": 0.1,
          "良品": 0.2,
          "珍品": 0.35,
          "极品": 0.25,
          "仙品": 0.1,
          "shiftUpWithL": true,
          "xianOnlyInSandboxTier": true
        },
        "skills": {
          "desc": "技能镜像玩家谱系 +20% 扰动（每角色 4 个）。",
          "mirrorPlayerSpectrum": true,
          "perturbation": 0.2,
          "skillsPerHero": 4
        },
        "artifact": {
          "desc": "法宝按评分分档、高 D 偏高分；多项分布 Multi(n,p_vec)。",
          "byScoreTier": true,
          "highDPrefersHighScore": true
        },
        "distributions": [
          "门派 Multi(n,p_vec)",
          "品种 Multi(n,p_vec)",
          "法宝 Multi(n,p_vec)"
        ],
        "errorExpr": "ε=(实际Σ−T')/T'"
      },
      "preBattleDisclosure": "敌方阵容与五行战前完整公开"
    },
    "difficultyLevels": {
      "name": "AI 难度分级（1.2）",
      "desc": "仅改变 AI 决策准确率，不改数值。",
      "切磋": 0.7,
      "进阶": 0.9,
      "论道": 1,
      "论道集火协同": true
    },
    "interactionAndProtocol": {
      "name": "实时 PVP 交互与协议约束（7.4／7.5）",
      "desc": "交互法宝触发时服务端挂起战斗时钟并推送合格目标与倒计时，超时 10 秒或断线视为放弃、不判负；客户端断线后 30 秒内可重连补发增量事件。",
      "interactTimeoutSec": 10,
      "interactClockSuspended": true,
      "interactTimeoutOrDisconnect": "视为放弃、不判负",
      "interactPerRoundLimitBasis": "服务端回合计数",
      "reconnectWindowSec": 30,
      "protoVersion": "1.0.0",
      "protoVersionMismatch": "提示升级，不静默降级；旧客户端仅进入单人模式",
      "seq": {
        "clientStrictlyIncreasing": true,
        "integerMin": 1,
        "serverDedupeBySessionId": true,
        "duplicateOrOutOfOrderCode": "SEQ_DUPLICATE"
      },
      "stateVersion": {
        "integerMin": 0,
        "monotonic": true,
        "clientRenderOnlyDeltaAtLeastCurrent": true,
        "staleHandling": "RECONNECT 补发 events where stateVersion > lastStateVersion，不重发全量"
      },
      "clientRequest": {
        "required": [
          "msgId",
          "sessionId",
          "seq",
          "type",
          "payload",
          "clientTs"
        ],
        "msgId": "uuid",
        "seq": "integer >= 1",
        "type": [
          "JOIN_QUEUE",
          "CANCEL_QUEUE",
          "SUBMIT_ACTION",
          "INTERACT_CHOICE",
          "RECONNECT",
          "HEARTBEAT"
        ],
        "clientTs": "Unix 毫秒",
        "additionalProperties": false
      },
      "serverResponse": {
        "required": [
          "msgId",
          "seq",
          "stateVersion",
          "events",
          "serverTs"
        ],
        "eventsItem": [
          "eventId",
          "type",
          "stateVersion",
          "payload"
        ],
        "eventTypes": [
          "BATTLE_START",
          "STATE_SYNC",
          "ACTION_RESULT",
          "ROLL_LOG",
          "RP_GAIN",
          "STATUS_CHANGE",
          "INTERACT_REQUEST",
          "BATTLE_END"
        ],
        "errorShape": [
          "code",
          "message"
        ],
        "errorCodes": [
          "SEQ_DUPLICATE",
          "SEQ_OUT_OF_ORDER",
          "STATE_STALE",
          "INTERACT_TIMEOUT",
          "VERSION_MISMATCH",
          "SESSION_EXPIRED"
        ],
        "additionalProperties": false
      },
      "interactRequestPayload": {
        "legalTargets": "合格目标列表",
        "deadlineTs": "10 秒截止时间，期间战斗时钟挂起",
        "restoreRemainingCountdownOnReconnect": true,
        "resetCountdownOnReconnect": false
      },
      "masterSeedServerOnly": true,
      "reconnectStateMachine": {
        "states": [
          "OFFLINE",
          "QUEUED",
          "MATCHED",
          "ACTIVE",
          "INTERACT_PENDING",
          "RECONNECTING",
          "RECONNECTED",
          "FORFEIT",
          "ENDED"
        ],
        "transitions": {
          "OFFLINE->QUEUED": "JOIN_QUEUE",
          "QUEUED->MATCHED": "配对",
          "MATCHED->ACTIVE": "BATTLE_START",
          "ACTIVE->RECONNECTING": "DISCONNECT (<=30s)",
          "INTERACT_PENDING->RECONNECTING": "DISCONNECT (<=30s)",
          "RECONNECTING->RECONNECTED": "RECONNECT",
          "RECONNECTED->ACTIVE": "恢复 ACTIVE",
          "RECONNECTED->INTERACT_PENDING": "恢复 INTERACT_PENDING",
          "ACTIVE->FORFEIT": "断线 >30s 判负",
          "INTERACT_PENDING->ACTIVE": "10s 放弃不判负",
          "RECONNECTING->FORFEIT": "now - disconnectTs > 30000 -> SESSION_EXPIRED -> FORFEIT",
          "BATTLE_END->ENDED": "战斗结束"
        },
        "reconnectCheck": "校验 protoVersion（否则 VERSION_MISMATCH）、now - disconnectTs > 30000 -> SESSION_EXPIRED -> FORFEIT，补发 events where stateVersion > lastStateVersion"
      },
      "deployment": {
        "gateway": "无状态匹配网关",
        "battleServer": "有状态战斗服，按 battleId 分片横向扩容，状态内存驻留并落盘 lastBattle",
        "buildSource": "PVP 构筑由服务端模板校验，本地存档不参与结算"
      }
    }
  },
  "pacing": {
    "name": "秘境节奏与附录 C 采样阈值",
    "desc": "7.1 房间类型权重、5 层层级系数与掉落、精英 ×1.3、Boss 两阶段读条与转阶段阈值，以及附录 C 节奏采样与回调阈值配置。",
    "sandbox": {
      "name": "云墟秘境（7.1）",
      "desc": "独立 PVE 闯关，不与擂台声望强耦合；产出秘境专属装备、祝福体验与挑战券消耗场景。Demo 固定 5 层、每层 1 场战斗；正式版按 5 层一轮循环，层数上限由配置「秘境层数」控制。",
      "positioning": "独立 PVE 闯关",
      "floorCountDemo": 5,
      "floorLoopSize": 5,
      "floorLimitConfigKey": "秘境层数",
      "battlesPerFloor": 1,
      "floor1Rules": "第 1 层不出精英与休息房",
      "floor5Rules": "第 5 层固定 Boss",
      "enterTicketCost": 1,
      "demoTicketCost": 0,
      "battleScale": "单队 5 人物 + 5 灵宠",
      "blessingChoiceCount": 3,
      "blessingsBattleOnly": true,
      "eventChoiceCount": 2,
      "restRoom": {
        "name": "休息房",
        "desc": "无战斗；全体回复 30% 最大气血，1 次。",
        "healHpRatio": 0.3,
        "uses": 1
      }
    },
    "roomWeights": [
      {
        "type": "普通",
        "name": "普通",
        "floors": [
          1,
          2,
          3,
          4
        ],
        "weight": 0.5,
        "enemyComposition": "3–5 单位（人宠混编）",
        "battleScale": "单队 5 人物 + 5 灵宠",
        "desc": "出现层 1–4，权重 50%，敌方 3–5 单位（人宠混编）。"
      },
      {
        "type": "精英",
        "name": "精英",
        "floors": [
          2,
          3,
          4
        ],
        "weight": 0.25,
        "enemyComposition": "4–5 单位，含 1 精英（属性 ×1.3）",
        "battleScale": "单队 5 人物 + 5 灵宠",
        "desc": "出现层 2–4，权重 25%，敌方 4–5 单位，含 1 精英（气血／攻防再 ×1.3）。"
      },
      {
        "type": "事件",
        "name": "事件",
        "floors": [
          1,
          2,
          3,
          4
        ],
        "weight": 0.15,
        "enemyComposition": "无战斗，2 选 1 事件",
        "battleScale": "见事件表",
        "desc": "出现层 1–4，权重 15%，无战斗，2 选 1 事件。"
      },
      {
        "type": "休息",
        "name": "休息",
        "floors": [
          2,
          3,
          4
        ],
        "weight": 0.1,
        "enemyComposition": "无战斗",
        "battleScale": "全体回复 30% 最大气血，1 次",
        "desc": "出现层 2–4，权重 10%，无战斗，全体回复 30% 最大气血，1 次。"
      },
      {
        "type": "Boss",
        "name": "Boss",
        "floors": [
          5
        ],
        "weight": 1,
        "enemyComposition": "Boss + 2 小怪",
        "battleScale": "见 Boss 两阶段",
        "desc": "出现层 5，权重 100%，Boss + 2 小怪。"
      }
    ],
    "floorCoefficients": [
      {
        "floor": 1,
        "name": "第 1 层",
        "hpAtkDefCoef": 1,
        "speedCoef": 1,
        "drops": "通用装备、凡品／良品",
        "desc": "沿用 3.1 派生公式后统一放大：气血／攻防 ×1.0、速度 ×1.0；掉落通用装备、凡品／良品。"
      },
      {
        "floor": 2,
        "name": "第 2 层",
        "hpAtkDefCoef": 1.2,
        "speedCoef": 1.05,
        "drops": "通用装备、良品／珍品",
        "desc": "气血／攻防 ×1.2、速度 ×1.05；掉落通用装备、良品／珍品。"
      },
      {
        "floor": 3,
        "name": "第 3 层",
        "hpAtkDefCoef": 1.45,
        "speedCoef": 1.1,
        "drops": "秘境专属套装 2 件、珍品",
        "desc": "气血／攻防 ×1.45、速度 ×1.1；掉落秘境专属套装 2 件、珍品。"
      },
      {
        "floor": 4,
        "name": "第 4 层",
        "hpAtkDefCoef": 1.7,
        "speedCoef": 1.15,
        "drops": "秘境专属套装 4 件、极品",
        "desc": "气血／攻防 ×1.7、速度 ×1.15；掉落秘境专属套装 4 件、极品。"
      },
      {
        "floor": 5,
        "name": "第 5 层（Boss）",
        "hpAtkDefCoef": 2,
        "speedCoef": 1.2,
        "drops": "秘境专属套装 6 件、仙品",
        "desc": "小怪气血／攻防 ×2.0，Boss 本体由 bossCoef = 2.6 覆盖层级系数（不叠乘），速度 ×1.2；掉落秘境专属套装 6 件、仙品。"
      }
    ],
    "eliteRules": {
      "name": "精英单位规则",
      "desc": "精英单位在层级系数上再 ×1.3（气血／攻防），技能池取 4 个门派技能并携带 1 个对应门派核心机制；AI 决策准确率 90%。",
      "hpAtkDefMultiplier": 1.3,
      "skillCount": 4,
      "carriesCoreSectMechanism": 1
    },
    "aiAccuracy": {
      "name": "秘境 AI 决策准确率（1.2）",
      "desc": "仅改变 AI 决策准确率，不改数值；Boss 100% 且集火协同。",
      "normal": 0.7,
      "elite": 0.9,
      "boss": 1,
      "bossFocusFireCoordination": true
    },
    "bossRules": [
      {
        "id": "boss_main",
        "name": "Boss 本体",
        "isBoss": true,
        "bossCoef": 2.6,
        "speedCoef": 1.2,
        "phaseThreshold": 0.5,
        "desc": "Boss 本体气血／攻防系数为门派基准 ×2.6，覆盖层级系数不叠乘；以气血 50% 为转阶段阈值，只触发一次。"
      },
      {
        "id": "boss_minion",
        "name": "Boss 层小怪",
        "isBoss": false,
        "hpAtkDefCoef": 2,
        "speedCoef": 1.2,
        "desc": "Boss 层小怪按层级系数 2.0 计，不填 bossCoef。"
      },
      {
        "id": "boss_phase2_minion",
        "name": "阶段二召唤小怪",
        "isBoss": false,
        "hpAtkDefCoef": 2,
        "hpRatio": 0.5,
        "desc": "阶段二召唤的 2 只层级系数 2.0、气血 50% 的小怪；小怪死亡不复活，不填 bossCoef。"
      }
    ],
    "bossPhases": {
      "name": "Boss 两阶段读条与转阶段阈值",
      "desc": "Boss 本体由 bossCoef = 2.6 覆盖层级系数（不叠乘，即门派基准 ×2.6），小怪按 2.0 计；非 Boss 单位填写 bossCoef 须在校验期报错（R12）。",
      "phase1": {
        "name": "阶段一",
        "hpRange": [
          0.5,
          1
        ],
        "desc": "100%–50%：常规技能循环，每 3 回合施放 1 次全体 AOE（约 90% 倍率）。",
        "aoeEveryRounds": 3,
        "aoeMultiplier": 0.9
      },
      "phase2": {
        "name": "阶段二",
        "desc": "低于 50%：狂暴伤害 +30%、速度 +15%，召唤 2 只层级系数 2.0、气血 50% 的小怪；小怪死亡不复活。",
        "hpThreshold": 0.5,
        "triggerOnce": true,
        "consumeBossActionOnSwitchRound": false,
        "applyBurstBuffImmediately": true,
        "damageBonus": 0.3,
        "speedBonus": 0.15,
        "summonCount": 2,
        "summonHpAtkDefCoef": 2,
        "summonHpRatio": 0.5,
        "summonNoRevive": true,
        "showCastBarAndVfx": true,
        "switchRule": "切换以 Boss 气血 50% 为界且只触发一次；切换当回合不占用 Boss 行动，切换后立即结算狂暴增益，并显示读条与特效提示。"
      }
    },
    "pacingSampling": {
      "name": "附录 C 节奏验证方案（G15）",
      "desc": "验证道韵副修、协战体系、补天玉、负血递增、受击 RP、灵契沉睡上线后的实际节奏；回调结论须同步回写 1.1 与 4.6／4.7。",
      "targets": {
        "desc": "沿用 1.1：单局 15–40 分钟，常规 20–35 回合，100 回合硬上限。",
        "durationMinSec": 900,
        "durationMaxSec": 2400,
        "typicalRoundsMin": 20,
        "typicalRoundsMax": 35,
        "hardRoundCap": 100
      },
      "telemetryFields": {
        "battleId": "对局 ID",
        "mode": "模式（擂台、秘境、灵波）",
        "roundCount": "结束回合数",
        "durationSec": "对局实际秒数（去除暂停）",
        "endReason": "全灭／补天玉阻止后反胜／100 回合判定／投降",
        "avgDamagePerRound": "每回合平均造成伤害",
        "reviveCount": "本局复苏次数",
        "sleepCount": "本局灵契沉睡次数",
        "negativeHpDeaths": "因负血跨越 −50% 阵亡的单位数"
      },
      "analysis": {
        "sampleSizePerMode": 500,
        "stratifyBy": [
          "段位",
          "构筑"
        ],
        "percentiles": [
          "P50",
          "P90",
          "P95"
        ],
        "desc": "每个模式至少 500 局，按段位与构筑分层统计；输出回合数与时长的 P50／P90／P95。"
      },
      "thresholds": [
        {
          "id": "C3_01",
          "name": "对局拖沓",
          "condition": "P90 回合数 > 100 且 100 回合判定占比 > 0.15",
          "p90RoundGt": 100,
          "roundCapJudgementRatioGt": 0.15,
          "verdict": "对局拖沓",
          "action": "负血自动扣血序列整体 +5%（15／20／25／30／35%），或下调回合上限至 80",
          "params": {
            "negativeHpAutoSequencePct": [
              0.15,
              0.2,
              0.25,
              0.3,
              0.35
            ],
            "alternativeRoundCap": 80
          }
        },
        {
          "id": "C3_02",
          "name": "对局过短",
          "condition": "P50 回合数 < 15 或 P50 时长 < 12 分钟（720 秒）",
          "p50RoundLt": 15,
          "p50DurationSecLt": 720,
          "verdict": "对局过短",
          "action": "负血序列整体 −5%（5／10／15／20／25%），或上调气血基准",
          "params": {
            "negativeHpAutoSequencePct": [
              0.05,
              0.1,
              0.15,
              0.2,
              0.25
            ],
            "alternative": "上调气血基准"
          }
        },
        {
          "id": "C3_03",
          "name": "单回合耗时过长",
          "condition": "P90 时长 > 40 分钟（2400 秒）但回合数正常",
          "p90DurationSecGt": 2400,
          "verdict": "单回合耗时过长",
          "action": "压缩动画时长（1.5–2s → 1.2–1.6s）、提高默认倍速",
          "params": {
            "animationSecFrom": [
              1.5,
              2
            ],
            "animationSecTo": [
              1.2,
              1.6
            ],
            "defaultSpeed": "提高"
          }
        },
        {
          "id": "C3_04",
          "name": "负血机制形同虚设",
          "condition": "负血跨越 −50% 阵亡占比 < 0.05",
          "negativeHpDeathRatioLt": 0.05,
          "verdict": "负血机制形同虚设",
          "action": "加快递增序列，或下调阵亡阈值至 −40%",
          "params": {
            "alternativeDeathThreshold": -0.4
          }
        },
        {
          "id": "C3_05",
          "name": "补天玉过强",
          "condition": "补天玉阻止判负后反胜占比 > 0.10",
          "butianyuComebackWinRatioGt": 0.1,
          "verdict": "补天玉过强",
          "action": "增加每场次数限制或提高触发条件",
          "params": {
            "options": [
              "增加每场次数限制",
              "提高触发条件"
            ]
          }
        }
      ],
      "closedLoop": "回调后重新采样验证，形成闭环；任何数值调整同步更新 1.1、4.6、4.7。"
    }
  }
};
