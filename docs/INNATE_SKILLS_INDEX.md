# 生得技能设计文档索引

- 日期：2026-11-29
- 状态：设计稿，尚未实装
- 数据基线：v0.43.0-alpha.89

同进化链只设计一次，后续世代沿用最早文档；每份文档列出新增家族与继承家族。玩家描述用一句话直观表达攻击方式和特点，详细数值独立展示。

| 文档 | 新增家族 | 新增家族覆盖形态 | 本世代沿用前文家族 | 参数附件 |
| --- | ---: | ---: | ---: | --- |
| [第1世代](INNATE_SKILLS_GEN1_GDD.md) | 78 | 186 | 0 | [JSON](INNATE_SKILLS_GEN1_PROPOSAL.json) |
| [第2世代](INNATE_SKILLS_GEN2_GDD.md) | 51 | 101 | 17 | [JSON](INNATE_SKILLS_GEN2_PROPOSAL.json) |
| [第3世代](INNATE_SKILLS_GEN3_GDD.md) | 73 | 141 | 2 | [JSON](INNATE_SKILLS_GEN3_PROPOSAL.json) |
| [第4世代](INNATE_SKILLS_GEN4_GDD.md) | 44 | 78 | 27 | [JSON](INNATE_SKILLS_GEN4_PROPOSAL.json) |
| [第5世代](INNATE_SKILLS_GEN5_GDD.md) | 76 | 144 | 0 | [JSON](INNATE_SKILLS_GEN5_PROPOSAL.json) |
| [第6世代](INNATE_SKILLS_GEN6_GDD.md) | 37 | 69 | 1 | [JSON](INNATE_SKILLS_GEN6_PROPOSAL.json) |
| [第7世代](INNATE_SKILLS_GEN7_GDD.md) | 54 | 83 | 0 | [JSON](INNATE_SKILLS_GEN7_PROPOSAL.json) |
| [第8世代](INNATE_SKILLS_GEN8_GDD.md) | 44 | 80 | 10 | [JSON](INNATE_SKILLS_GEN8_PROPOSAL.json) |
| [第9世代](INNATE_SKILLS_GEN9_GDD.md) | 52 | 84 | 7 | [JSON](INNATE_SKILLS_GEN9_PROPOSAL.json) |

九世代合计509个唯一家族、966个现有物种／形态，完整覆盖当前图鉴。第5—9世代新增263家族（76／37／54／44／52），前4世代定义保留，同链后续进化只继承、不重复设计。上述完整覆盖仅指当前游戏图鉴，不宣称包括所有原作物种或尚未导入的形态。

共同规则：Lv1为基础值；Lv5累计m1／c1／c2为4／2／1，超武为6／3／2；近战角度+60°只作c2；形态属性取当前主属性，家族攻向按首次设计世代终点固定；辅助无Z。

每个新增世代内部同类型可作为主要偏好的元素次数差不超过1；九世代累计所有可重复收益元素至少有一个主要偏好家族，角度仅作次偏好。保留已有特性的禁用类型、强制物理／特殊和特有机制入口，拳击、声波等需为新ID做明确映射，不给所有同类技能普加效果。

输出Z复用旧Z几何、独立预算提高20%、施放无敌与收招保护；生得Z入口及与队长特性Z共存机制待后续实装设计。文档尚未改变游戏配置、初始技能、存档或正式道具池。
