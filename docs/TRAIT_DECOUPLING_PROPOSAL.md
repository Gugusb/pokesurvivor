# 队员特性解耦与重设计调整方案（v4 草案）

> 本文档为**调整设计稿**（基于当前 `data/trait_rework_index.json` v3.0.0 Plan B 审计生成），旨在将 Plan B 中「条件与收益强绑定」的 16 个模板拆回**独立条件 × 独立收益**的正交解耦体系，并按要求调整原有条件池与通用收益池，同时**严格保持 509 家族 / 966 形态的定位比例与各品质配额不变**。
> 当前尚未修改运行时代码或数据文件，待确认后按本方案执行导入与运行时改造。

---

## 一、核心修改规则摘要

1. **原有条件池调整**：
   - **移除** `cast_100`（自身每累计释放 100 次技能），现有使用该条件的 **25** 个家族统一替换为 **`squad_kill_90`（小队每累计击败 90 名敌人）**，条件系数保持 **`×1`**。
   - **更名并改写时机** `battle_end`（每场战斗结束）→ **`day_end`（每天结束时）**，现有 **26** 个家族统一切换为 `day_end`，条件系数保持 **`×1`**。
   - **新增条件** **`recruit_3`（每招募 3 个宝可梦）**，条件系数为 **`×1`**。
2. **移除全部 Plan B 新增条件**：移除 `battle_start`、`battle_win_2`、`battle_win_3`、`cast_6`、`cast_20`、`cast_25`、`cast_30`、`cast_80`、`kill_15`、`kill_20`（共 10 个，涉及 166 个仅用这些条件的 Plan B 家族，连同复用旧条件的 24 个 Plan B 家族全部重编入上述 7 个正交条件）。
3. **移除通用收益中的 `exp`（获得训练家经验）**：涉及 **13** 个家族（Q1: 10, Q2: 3；33 形态），保留其经济定位（Economy），重新分配至其余 3 项经济收益（`gold` / `mon_xp` / `free_refresh`）。
4. **移除全部 16 个 Plan B 绑定式条件收益（`v3_*`）**：共 **190** 个家族（401 形态），全面重构回 **7 条件 × 10 通用收益** 的正交计算体系。
5. **保留全部 166 个独立型（`independent`）特性**（244 形态）：含 **141** 个叠层终端（193 形态）与 **25** 个治疗光环（`indep_heal_allies`，Buff 定位），完全不动。
6. **保持定位比例与品质配额零偏差**：
   - **家族维度（509）**：经济手 **100**、叠层手 **154**、Buff 手 **114**（89 条件 + 25 独立）、终端 **141**（独立）；非终端 : 终端 = **368 : 141（72.30% : 27.70%）**。
   - **形态维度（966）**：经济手 **204**、叠层手 **341**、Buff 手 **228**、终端 **193**；非终端 : 终端 = **773 : 193（80.02% : 19.98%）**。

---

## 二、解耦后的条件池、收益池与数值公式

### 2.1 统一数值公式

- **最终收益值** = `Math.floor(收益底数 × 条件系数 × 星级倍率 × 品质倍率 + 1e-9)`
- **星级倍率**：1★ = `1.0` ｜ 2★ = `1.5` ｜ 3★ = `2.0`
- **品质倍率**：Q1（普通）= `1.0` ｜ Q2（稀有）= `1.2` ｜ Q3（卓越）= `1.5` ｜ Q4（精英）= `1.6` ｜ Q5（史诗）= `2.0`

### 2.2 调整后的触发条件池（7 个条件）

| 条件 ID | 触发描述 | 条件系数 | 变更说明 | 目标家族数（条件型共343） |
|---|---|---:|---|---:|
| `day_end` | 每天结束时 | `×1` | 原 `battle_end` 改制；对接 `finishStage()` 末的 `dayEnd()` 钩子（按天数去重） | **49** |
| `xp_gain_3` | 每获得 3 点训练家经验 | `×1` | 保留原条件 | **49** |
| `kill_30` | 自身每累计击败 30 名敌人 | `×1` | 保留原条件 | **49** |
| `squad_kill_90` | 小队每累计击败 90 名敌人 | `×1` | 替代原 `cast_100`；由我方任意成员（含队长/出战队员）击杀计数 | **49** |
| `recruit_3` | 每招募 3 个宝可梦 | `×1` | **新增条件**；对接 `Squad.recruit()` 成功招募后计数（不含开局队长） | **49** |
| `rest_end` | 休息结束时 | `×2` | 保留原条件 | **49** |
| `star_up` | 队伍宝可梦升星时 | `×2` | 保留原条件 | **49** |

### 2.3 调整后的通用收益池（10 个条件收益 + 6 个独立特性）

| 收益 ID | 定位 | 1★Q1 底数 | `×1` 数值区间 (1★Q1 → 3★Q4 / Q5) | `×2` 数值区间 (1★Q1 → 3★Q4 / Q5) | 变更说明 |
|---|---|---:|---|---|---|
| `gold` (获得金币) | Economy 经济 | 1 | 1 → 3 (Q4) | 2 → 6 (Q4) | 保留通用收益 |
| `mon_xp` (小队全体获得宝可梦经验) | Economy 经济 | 200 | 200 → 640 (Q4) | 400 → 1280 (Q4) | 保留通用收益 |
| `free_refresh` (获得免费商店刷新次数) | Economy 经济 | 1 | 1 → 3 (Q4) | 2 → 6 (Q4) | 保留通用收益 |
| `bond_self` (自身已激活最高/核心属性羁绊+层数) | Stacker 叠层 | 2 | 2 → 6 (Q4) | 4 → 12 (Q4) | 保留通用收益 |
| `bond_adjacent` (相邻伙伴随机已激活属性羁绊+层数) | Stacker 叠层 | 1 | 1 → 3 (Q4) | 2 → 6 (Q4) | 保留通用收益 |
| `bond_max_type` (全队已激活最高层数属性羁绊+层数) | Stacker 叠层 | 3 | 3 → 9 (Q4) | 6 → 19 (Q4) | 保留通用收益 |
| `heal_captain` (恢复队长最大生命%) | Buff 增益 | 20 | 20 → 64 (Q4) | 40 → 128 (Q4) | Q3/Q4 新增配置均限定于 `×1` 条件，避免 3★ 超过 100% |
| `stat_atk_spa` (自身攻击与特攻提升) | Buff 增益 | 5 | 5 → 16 (Q4) | 10 → 32 (Q4) | 保留通用收益 |
| `stat_agi_sta` (自身敏捷与体力提升) | Buff 增益 | 1 | 1 → 4 (Q5) | 2 → 8 (Q5) | 保留通用收益 |
| `stat_crit` (自身暴击率提升%) | Buff 增益 | 1 | 1 → 4 (Q5) | 2 → 8 (Q5) | 保留通用收益 |
| `indep_heal_allies` | Buff 增益（独立） | — | — | — | **保留 25 个独立家族**（Q1:9 / Q2:10 / Q3:6） |
| `indep_legendary_all` / `mythical_revive` / `bond_type_atk` / `bond_type_def` / `bond_class_stat` | Terminal 终端（独立） | — | — | — | **保留 141 个独立家族**（60 / 20 / 15 / 16 / 30） |

> 注：`exp`（获得训练家经验）与全部 16 个 `v3_*` 效果已彻底移除。

---

## 三、重构后全量分布校验（对比现状 Plan B）

### 3.1 品质 × 定位分布（重构前后完全一致）

| 品质 | 经济手 Economy | 叠层手 Stacker | Buff 手（含独立） | 终端 Terminal（独立） | 合计家族 | 占比 |
|---|---:|---:|---:|---:|---:|---:|
| Q1 | 35 | 35 | 21（含独立 9） | 0 | **91** | 17.88% |
| Q2 | 28 | 37 | 27（含独立 10） | 0 | **92** | 18.07% |
| Q3 | 22 | 43 | 25（含独立 6） | 2 | **92** | 18.07% |
| Q4 | 15 | 39 | 33 | 4 | **91** | 17.88% |
| Q5 | 0 | 0 | 8 | 135 | **143** | 28.09% |
| **家族合计** | **100** | **154** | **114**（89 条件 + 25 独立） | **141** | **509** | **100%** |
| **形态合计** | **204** | **341** | **228** | **193** | **966** | **773 : 193 (80.02% : 19.98%)** |

### 3.2 通用收益 × 品质分布（重构后）

| 收益 ID | 定位 | Q1 | Q2 | Q3 | Q4 | Q5 | 合计 | 相比原 v2 遗留变化 |
|---|---|---:|---:|---:|---:|---:|---:|---|
| `gold` | Economy | 12 | 10 | 7 | 5 | 0 | **34** | 从各 14 个扩展并补全全品质梯度 |
| `mon_xp` | Economy | 12 | 10 | 7 | 4 | 0 | **33** | 从各 14 个扩展并补全全品质梯度 |
| `free_refresh` | Economy | 11 | 8 | 8 | 6 | 0 | **33** | 从各 14 个扩展并补全全品质梯度 |
| `bond_self` | Stacker | 12 | 12 | 15 | 13 | 0 | **52** | 从各 14 个扩展并补全全品质梯度 |
| `bond_adjacent` | Stacker | 12 | 14 | 14 | 11 | 0 | **51** | 从各 14 个扩展并补全全品质梯度 |
| `bond_max_type` | Stacker | 11 | 11 | 14 | 15 | 0 | **51** | 从各 14 个扩展并补全全品质梯度 |
| `heal_captain` | Buff | 3 | 14 | 2 | 3 | 0 | **22** | 从各 14 个扩展并补全全品质梯度 |
| `stat_atk_spa` | Buff | 3 | 1 | 7 | 12 | 0 | **23** | 从各 14 个扩展并补全全品质梯度 |
| `stat_agi_sta` | Buff | 3 | 1 | 8 | 7 | 3 | **22** | 从各 14 个扩展并补全全品质梯度 |
| `stat_crit` | Buff | 3 | 1 | 2 | 11 | 5 | **22** | 从各 14 个扩展并补全全品质梯度 |

### 3.3 触发条件 × 定位分布（343 条件型家族完全均分）

| 条件 ID | 系数 | Economy (100) | Stacker (154) | Buff 条件型 (89) | 合计 (343) |
|---|---:|---:|---:|---:|---:|
| `day_end` (每天结束时) | ×1 | 14 | 21 | 14 | **49** |
| `xp_gain_3` (每获得 3 点训练家经验) | ×1 | 14 | 21 | 14 | **49** |
| `kill_30` (自身每累计击败 30 名敌人) | ×1 | 14 | 22 | 13 | **49** |
| `squad_kill_90` (小队每累计击败 90 名敌人) | ×1 | 14 | 22 | 13 | **49** |
| `recruit_3` (每招募 3 个宝可梦) | ×1 | 14 | 23 | 12 | **49** |
| `rest_end` (休息结束时) | ×2 | 15 | 23 | 11 | **49** |
| `star_up` (队伍宝可梦升星时) | ×2 | 15 | 22 | 12 | **49** |

### 3.4 变更盘点总览（509 家族）

- **完全不变**：**259** 个家族（`166` 独立型 + `93` 非 `exp` 且非 `cast_100/battle_end` 的原条件型家族）
- **仅条件平替（效果与数值完全不变）**：**47** 个家族（原 `cast_100` → `squad_kill_90` 23 个；原 `battle_end` → `day_end` 24 个）
- **移除 `exp` 后在 Economy 内重映射**：**13** 个家族（其中原 `cast_100` 2 个同步转为 `squad_kill_90`、原 `battle_end` 2 个同步转为 `day_end`）
- **Plan B（`v3_*`）全面重做回正交体系**：**190** 个家族（Economy 45 + Stacker 112 + Buff 33）

---

## 四、运行时与导出工具需要配合的改动清单（供审批后实施）

1. **`js/systems/squad-traits.js`**：
   - 条件层：移除 `battle_start` / `battle_win_2` / `battle_win_3` / `cast_6` / `cast_20` / `cast_25` / `cast_30` / `cast_80` / `kill_15` / `kill_20` / `cast_100` / `battle_end` 的判定与计数状态；新增 `dayEnd()`（对接已有 `expedition.js:583` 调用点，按 `r.day` 去重）、`squadKill`（全小队击杀累计 90 名，含队长击杀）与 `recruit()`（每招募 3 名队员触发）。
   - 收益层：移除 `exp`（训练家经验奖励）及全部 16 个 `v3_*` 条件模板执行器与专属战内临时状态（如 `v3Shield`、`v3Temp`、`v3XpJar`、`pendingWageCount`），仅保留 10 个通用效果 + 6 个独立特性。
   - 多语言文案（中文 / 西语 / 英语）：补充 `day_end`、`squad_kill_90`、`recruit_3` 的三语条件文案，清理废弃的 `v3_*` / `exp` 模板文案与 `trainerXpGained` 旧提示。
2. **`js/systems/squad.js`**：在 `recruit()` 成功将新宝可梦加入队伍后调用 `G.SquadTraits?.recruited?.(p)`（注意避免与开局队长创建冲突，仅计入实际招募入队）。
3. **`tools/import_trait_rework.cjs` 与 `data/trait_rework_index.json` / `js/data/trait-rework.js` / `docs/TRAIT_CATALOG.md`**：
   - 更新合法条件集合与合法效果集合校验，将 Plan B 导入逻辑替换为 7 条件 × 10 收益 + 6 独立特性的标准导入构建。
   - 重建并校验 `data/trait_rework_index.json`、`js/data/trait-rework.js`、`docs/TRAIT_CATALOG.md`，同步跑通 `node --test tools/test_abilities.cjs`。

---

## 五、完整调整明细清单（共 250 个调整家族）

### 5.1 移除 `exp` 替换明细（13 个家族，全 Economy）

| RootDex | 家族名 | 品质 | 形态数 | 原条件 → 新条件 | 原收益 → 新收益 | 新数值 [1★/2★/3★] |
|---:|---|---|---:|---|---|---|
| 54 | 可达鸭 | Q1 | 2 | `battle_end` → `day_end` | `exp` → `free_refresh` | [1 / 1 / 2] |
| 133 | 伊布 | Q1 | 9 | `rest_end` (保留) | `exp` → `free_refresh` | [2 / 3 / 4] |
| 173 | 皮宝宝 | Q1 | 3 | `rest_end` (保留) | `exp` → `free_refresh` | [2 / 3 / 4] |
| 235 | 图图犬 | Q2 | 1 | `rest_end` (保留) | `exp` → `free_refresh` | [2 / 3 / 4] |
| 273 | 橡实果 | Q1 | 3 | `rest_end` (保留) | `exp` → `free_refresh` | [2 / 3 / 4] |
| 278 | 长翅鸥 | Q1 | 2 | `battle_end` → `day_end` | `exp` → `free_refresh` | [1 / 1 / 2] |
| 293 | 咕妞妞 | Q1 | 3 | `rest_end` (保留) | `exp` → `free_refresh` | [2 / 3 / 4] |
| 336 | 饭匙蛇 | Q1 | 1 | `xp_gain_3` (保留) | `exp` → `free_refresh` | [1 / 1 / 2] |
| 357 | 热带龙 | Q1 | 1 | `rest_end` (保留) | `exp` → `free_refresh` | [2 / 3 / 4] |
| 585 | 四季鹿 | Q1 | 2 | `star_up` (保留) | `exp` → `free_refresh` | [2 / 3 / 4] |
| 595 | 电电虫 | Q2 | 2 | `cast_100` → `squad_kill_90` | `exp` → `free_refresh` | [1 / 1 / 2] |
| 777 | 托戈德玛尔 | Q2 | 1 | `star_up` (保留) | `exp` → `free_refresh` | [2 / 3 / 4] |
| 921 | 布拨 | Q1 | 3 | `cast_100` → `squad_kill_90` | `exp` → `free_refresh` | [1 / 1 / 2] |

### 5.2 仅条件平替明细（47 个非 `exp` 家族：`cast_100` → `squad_kill_90` 23 个，`battle_end` → `day_end` 24 个）

| RootDex | 家族名 | 品质 | 定位 | 原条件 → 新条件 | 收益（不变） | 数值 [1★/2★/3★] |
|---:|---|---|---|---|---|---|
| 58 | 卡蒂狗 | Q4 | Stacker | `battle_end` → `day_end` | `bond_max_type` | [4 / 7 / 9] |
| 63 | 凯西 | Q1 | Stacker | `cast_100` → `squad_kill_90` | `bond_self` | [2 / 3 / 4] |
| 72 | 玛瑙水母 | Q3 | Economy | `battle_end` → `day_end` | `free_refresh` | [1 / 2 / 3] |
| 77 | 小火马 | Q2 | Economy | `battle_end` → `day_end` | `mon_xp` | [240 / 360 / 480] |
| 90 | 大舌贝 | Q3 | Buff | `battle_end` → `day_end` | `stat_agi_sta` | [1 / 2 / 3] |
| 98 | 大钳蟹 | Q3 | Buff | `battle_end` → `day_end` | `stat_atk_spa` | [7 / 11 / 15] |
| 100 | 霹雳电球 | Q3 | Buff | `battle_end` → `day_end` | `stat_agi_sta` | [1 / 2 / 3] |
| 118 | 角金鱼 | Q4 | Buff | `battle_end` → `day_end` | `stat_crit` | [1 / 2 / 3] |
| 120 | 海星星 | Q4 | Buff | `battle_end` → `day_end` | `stat_crit` | [1 / 2 / 3] |
| 129 | 鲤鱼王 | Q1 | Economy | `battle_end` → `day_end` | `mon_xp` | [200 / 300 / 400] |
| 131 | 拉普拉斯 | Q1 | Economy | `battle_end` → `day_end` | `mon_xp` | [200 / 300 / 400] |
| 138 | 菊石兽 | Q3 | Economy | `battle_end` → `day_end` | `free_refresh` | [1 / 2 / 3] |
| 152 | 菊草叶 | Q1 | Economy | `battle_end` → `day_end` | `mon_xp` | [200 / 300 / 400] |
| 155 | 火球鼠 | Q4 | Economy | `battle_end` → `day_end` | `free_refresh` | [1 / 2 / 3] |
| 163 | 咕咕 | Q2 | Buff | `battle_end` → `day_end` | `heal_captain` | [24 / 36 / 48] |
| 170 | 灯笼鱼 | Q1 | Economy | `battle_end` → `day_end` | `gold` | [1 / 1 / 2] |
| 198 | 黑暗鸦 | Q1 | Economy | `battle_end` → `day_end` | `mon_xp` | [200 / 300 / 400] |
| 200 | 梦妖 | Q3 | Buff | `cast_100` → `squad_kill_90` | `stat_agi_sta` | [1 / 2 / 3] |
| 211 | 千针鱼 | Q2 | Stacker | `battle_end` → `day_end` | `bond_adjacent` | [1 / 1 / 2] |
| 228 | 戴鲁比 | Q1 | Economy | `battle_end` → `day_end` | `gold` | [1 / 1 / 2] |
| 239 | 电击怪 | Q2 | Stacker | `battle_end` → `day_end` | `bond_adjacent` | [1 / 1 / 2] |
| 255 | 火稚鸡 | Q2 | Buff | `battle_end` → `day_end` | `heal_captain` | [24 / 36 / 48] |
| 307 | 玛沙那 | Q2 | Buff | `cast_100` → `squad_kill_90` | `heal_captain` | [24 / 36 / 48] |
| 309 | 落雷兽 | Q2 | Buff | `battle_end` → `day_end` | `heal_captain` | [24 / 36 / 48] |
| 311 | 正电拍拍 | Q3 | Stacker | `battle_end` → `day_end` | `bond_max_type` | [4 / 6 / 9] |
| 324 | 煤炭龟 | Q5 | Buff | `battle_end` → `day_end` | `stat_agi_sta` | [2 / 3 / 4] |
| 353 | 怨影娃娃 | Q3 | Buff | `cast_100` → `squad_kill_90` | `stat_agi_sta` | [1 / 2 / 3] |
| 369 | 古空棘鱼 | Q5 | Buff | `battle_end` → `day_end` | `stat_agi_sta` | [2 / 3 / 4] |
| 403 | 小猫怪 | Q3 | Economy | `cast_100` → `squad_kill_90` | `free_refresh` | [1 / 2 / 3] |
| 417 | 帕奇利兹 | Q4 | Buff | `cast_100` → `squad_kill_90` | `stat_atk_spa` | [8 / 12 / 16] |
| 425 | 飘飘球 | Q2 | Economy | `cast_100` → `squad_kill_90` | `mon_xp` | [240 / 360 / 480] |
| 442 | 花岩怪 | Q4 | Buff | `cast_100` → `squad_kill_90` | `stat_crit` | [1 / 2 / 3] |
| 561 | 象征鸟 | Q4 | Buff | `cast_100` → `squad_kill_90` | `stat_crit` | [1 / 2 / 3] |
| 574 | 哥德宝宝 | Q4 | Buff | `cast_100` → `squad_kill_90` | `stat_atk_spa` | [8 / 12 / 16] |
| 577 | 单卵细胞球 | Q2 | Economy | `cast_100` → `squad_kill_90` | `mon_xp` | [240 / 360 / 480] |
| 602 | 麻麻小鱼 | Q3 | Buff | `cast_100` → `squad_kill_90` | `stat_agi_sta` | [1 / 2 / 3] |
| 607 | 烛光灵 | Q2 | Economy | `cast_100` → `squad_kill_90` | `gold` | [1 / 1 / 2] |
| 633 | 单首龙 | Q3 | Stacker | `cast_100` → `squad_kill_90` | `bond_max_type` | [4 / 6 / 9] |
| 686 | 好啦鱿 | Q4 | Buff | `cast_100` → `squad_kill_90` | `stat_atk_spa` | [8 / 12 / 16] |
| 708 | 小木灵 | Q2 | Stacker | `cast_100` → `squad_kill_90` | `bond_adjacent` | [1 / 1 / 2] |
| 714 | 嗡蝠 | Q2 | Stacker | `cast_100` → `squad_kill_90` | `bond_adjacent` | [1 / 1 / 2] |
| 835 | 来电汪 | Q2 | Stacker | `cast_100` → `squad_kill_90` | `bond_adjacent` | [1 / 1 / 2] |
| 840 | 啃果虫 | Q2 | Economy | `cast_100` → `squad_kill_90` | `gold` | [1 / 1 / 2] |
| 856 | 迷布莉姆 | Q4 | Buff | `cast_100` → `squad_kill_90` | `stat_agi_sta` | [1 / 2 / 3] |
| 938 | 光蚪仔 | Q5 | Buff | `cast_100` → `squad_kill_90` | `stat_crit` | [2 / 3 / 4] |
| 940 | 电海燕 | Q4 | Economy | `cast_100` → `squad_kill_90` | `free_refresh` | [1 / 2 / 3] |
| 976 | 轻身鳕 | Q2 | Economy | `cast_100` → `squad_kill_90` | `mon_xp` | [240 / 360 / 480] |

### 5.3 Plan B（`v3_*`）重做明细（190 个家族）

| RootDex | 家族名 | 品质 | 形态数 | 定位 | 原条件 + 原收益 (`v3_*`) | 新条件 | 新收益 | 新数值 [1★/2★/3★] |
|---:|---|---|---:|---|---|---|---|---|
| 1 | 妙蛙种子 | Q1 | 3 | Buff | `cast_6` + `v3_buff_adj_heal` | `recruit_3` | `heal_captain` | [20 / 30 / 40] |
| 10 | 绿毛虫 | Q1 | 3 | Stacker | `cast_20` + `v3_stack_own_class` | `recruit_3` | `bond_self` | [2 / 3 / 4] |
| 13 | 独角虫 | Q1 | 3 | Stacker | `cast_25` + `v3_stack_own_type1` | `recruit_3` | `bond_self` | [2 / 3 / 4] |
| 16 | 波波 | Q3 | 3 | Buff | `cast_20` + `v3_buff_adj_atk` | `recruit_3` | `stat_atk_spa` | [7 / 11 / 15] |
| 19 | 小拉达 | Q2 | 2 | Stacker | `kill_15` + `v3_stack_main_class` | `recruit_3` | `bond_max_type` | [3 / 5 / 7] |
| 21 | 烈雀 | Q1 | 2 | Stacker | `cast_30` + `v3_stack_adj` | `recruit_3` | `bond_adjacent` | [1 / 1 / 2] |
| 32 | 尼多朗 | Q3 | 3 | Stacker | `cast_25` + `v3_stack_own_type1` | `recruit_3` | `bond_self` | [3 / 4 / 6] |
| 41 | 超音蝠 | Q4 | 3 | Stacker | `cast_20` + `v3_stack_own_class` | `day_end` | `bond_self` | [3 / 4 / 6] |
| 43 | 走路草 | Q3 | 4 | Stacker | `cast_25` + `v3_stack_own_type1` | `squad_kill_90` | `bond_self` | [3 / 4 / 6] |
| 46 | 派拉斯 | Q4 | 2 | Stacker | `cast_25` + `v3_stack_own_type1` | `day_end` | `bond_self` | [3 / 4 / 6] |
| 50 | 地鼠 | Q2 | 2 | Economy | `battle_win_3` + `v3_free_refresh` | `recruit_3` | `free_refresh` | [1 / 1 / 2] |
| 56 | 猴怪 | Q3 | 3 | Stacker | `kill_15` + `v3_stack_main_class` | `recruit_3` | `bond_max_type` | [4 / 6 / 9] |
| 60 | 蚊香蝌蚪 | Q4 | 4 | Stacker | `cast_20` + `v3_stack_own_class` | `recruit_3` | `bond_self` | [3 / 4 / 6] |
| 66 | 腕力 | Q4 | 3 | Stacker | `kill_15` + `v3_stack_main_class` | `kill_30` | `bond_max_type` | [4 / 7 / 9] |
| 69 | 喇叭芽 | Q4 | 3 | Stacker | `cast_25` + `v3_stack_own_type1` | `squad_kill_90` | `bond_self` | [3 / 4 / 6] |
| 74 | 小拳石 | Q1 | 3 | Buff | `cast_20` + `v3_buff_adj_agi` | `recruit_3` | `stat_agi_sta` | [1 / 1 / 2] |
| 81 | 小磁怪 | Q2 | 3 | Economy | `cast_80` + `v3_trainer_xp` | `recruit_3` | `free_refresh` | [1 / 1 / 2] |
| 88 | 臭泥 | Q3 | 2 | Stacker | `cast_25` + `v3_stack_own_type1` | `kill_30` | `bond_self` | [3 / 4 / 6] |
| 92 | 鬼斯 | Q2 | 3 | Stacker | `cast_30` + `v3_stack_adj` | `recruit_3` | `bond_max_type` | [3 / 5 / 7] |
| 108 | 大舌头 | Q4 | 2 | Economy | `rest_end` + `v3_xp_jar` | `recruit_3` | `mon_xp` | [320 / 480 / 640] |
| 111 | 独角犀牛 | Q4 | 3 | Stacker | `kill_15` + `v3_stack_main_class` | `squad_kill_90` | `bond_max_type` | [4 / 7 / 9] |
| 115 | 袋兽 | Q3 | 1 | Stacker | `cast_30` + `v3_stack_adj` | `recruit_3` | `bond_adjacent` | [1 / 2 / 3] |
| 123 | 飞天螳螂 | Q3 | 3 | Stacker | `kill_15` + `v3_stack_main_class` | `kill_30` | `bond_max_type` | [4 / 6 / 9] |
| 127 | 凯罗斯 | Q1 | 1 | Stacker | `kill_15` + `v3_stack_main_class` | `squad_kill_90` | `bond_max_type` | [3 / 4 / 6] |
| 137 | 多边兽 | Q3 | 3 | Stacker | `cast_20` + `v3_stack_own_class` | `rest_end` | `bond_self` | [6 / 9 / 12] |
| 140 | 化石盔 | Q4 | 2 | Stacker | `kill_15` + `v3_stack_main_class` | `day_end` | `bond_max_type` | [4 / 7 / 9] |
| 147 | 迷你龙 | Q1 | 3 | Stacker | `cast_20` + `v3_stack_own_class` | `recruit_3` | `bond_adjacent` | [1 / 1 / 2] |
| 158 | 小锯鳄 | Q1 | 3 | Stacker | `cast_20` + `v3_stack_own_class` | `star_up` | `bond_adjacent` | [2 / 3 / 4] |
| 165 | 芭瓢虫 | Q4 | 2 | Buff | `cast_20` + `v3_buff_adj_agi` | `recruit_3` | `stat_agi_sta` | [1 / 2 / 3] |
| 172 | 皮丘 | Q4 | 3 | Stacker | `cast_20` + `v3_stack_own_class` | `day_end` | `bond_self` | [3 / 4 / 6] |
| 174 | 宝宝丁 | Q2 | 3 | Buff | `cast_6` + `v3_buff_adj_heal` | `recruit_3` | `stat_crit` | [1 / 1 / 2] |
| 175 | 波克比 | Q1 | 3 | Buff | `battle_start` + `v3_buff_adj_shield` | `star_up` | `heal_captain` | [40 / 60 / 80] |
| 177 | 天然雀 | Q4 | 2 | Economy | `cast_80` + `v3_trainer_xp` | `recruit_3` | `gold` | [1 / 2 / 3] |
| 179 | 咩利羊 | Q4 | 3 | Stacker | `cast_25` + `v3_stack_own_type1` | `rest_end` | `bond_self` | [6 / 9 / 12] |
| 187 | 毽子草 | Q2 | 3 | Stacker | `cast_30` + `v3_stack_adj` | `recruit_3` | `bond_max_type` | [3 / 5 / 7] |
| 190 | 长尾怪手 | Q3 | 2 | Economy | `battle_win_2` + `v3_wage_gold` | `recruit_3` | `gold` | [1 / 2 / 3] |
| 191 | 向日种子 | Q2 | 2 | Economy | `rest_end` + `v3_xp_jar` | `recruit_3` | `mon_xp` | [240 / 360 / 480] |
| 193 | 蜻蜻蜓 | Q2 | 2 | Stacker | `cast_20` + `v3_stack_own_class` | `day_end` | `bond_self` | [2 / 3 / 4] |
| 194 | 乌波 | Q1 | 3 | Economy | `rest_end` + `v3_xp_jar` | `xp_gain_3` | `mon_xp` | [200 / 300 / 400] |
| 201 | 未知图腾 | Q1 | 1 | Economy | `cast_80` + `v3_trainer_xp` | `xp_gain_3` | `free_refresh` | [1 / 1 / 2] |
| 203 | 麒麟奇 | Q3 | 2 | Economy | `cast_80` + `v3_trainer_xp` | `xp_gain_3` | `gold` | [1 / 2 / 3] |
| 209 | 布鲁 | Q4 | 2 | Stacker | `cast_25` + `v3_stack_own_type1` | `kill_30` | `bond_self` | [3 / 4 / 6] |
| 216 | 熊宝宝 | Q4 | 3 | Stacker | `cast_30` + `v3_stack_adj` | `rest_end` | `bond_adjacent` | [3 / 4 / 6] |
| 218 | 熔岩虫 | Q1 | 2 | Stacker | `cast_25` + `v3_stack_own_type1` | `squad_kill_90` | `bond_max_type` | [3 / 4 / 6] |
| 222 | 太阳珊瑚 | Q4 | 2 | Stacker | `cast_30` + `v3_stack_adj` | `star_up` | `bond_adjacent` | [3 / 4 / 6] |
| 223 | 铁炮鱼 | Q3 | 2 | Stacker | `cast_20` + `v3_stack_own_class` | `xp_gain_3` | `bond_self` | [3 / 4 / 6] |
| 225 | 信使鸟 | Q3 | 1 | Economy | `battle_win_3` + `v3_free_refresh` | `recruit_3` | `gold` | [1 / 2 / 3] |
| 227 | 盔甲鸟 | Q1 | 1 | Buff | `cast_25` + `v3_buff_adj_def` | `kill_30` | `stat_agi_sta` | [1 / 1 / 2] |
| 236 | 无畏小子 | Q2 | 4 | Stacker | `kill_15` + `v3_stack_main_class` | `day_end` | `bond_max_type` | [3 / 5 / 7] |
| 238 | 迷唇娃 | Q4 | 2 | Stacker | `cast_30` + `v3_stack_adj` | `day_end` | `bond_adjacent` | [1 / 2 / 3] |
| 240 | 鸭嘴宝宝 | Q2 | 3 | Stacker | `cast_25` + `v3_stack_own_type1` | `squad_kill_90` | `bond_self` | [2 / 3 / 4] |
| 241 | 大奶罐 | Q1 | 1 | Buff | `cast_6` + `v3_buff_adj_heal` | `rest_end` | `heal_captain` | [40 / 60 / 80] |
| 246 | 幼基拉斯 | Q2 | 3 | Stacker | `cast_20` + `v3_stack_own_class` | `recruit_3` | `bond_self` | [2 / 3 / 4] |
| 258 | 水跃鱼 | Q3 | 3 | Stacker | `cast_20` + `v3_stack_own_class` | `xp_gain_3` | `bond_self` | [3 / 4 / 6] |
| 265 | 刺尾虫 | Q2 | 5 | Stacker | `cast_20` + `v3_stack_own_class` | `rest_end` | `bond_self` | [4 / 7 / 9] |
| 276 | 傲骨燕 | Q4 | 2 | Stacker | `kill_15` + `v3_stack_main_class` | `kill_30` | `bond_max_type` | [4 / 7 / 9] |
| 287 | 懒人獭 | Q3 | 3 | Economy | `rest_end` + `v3_xp_jar` | `star_up` | `mon_xp` | [600 / 900 / 1200] |
| 298 | 露力丽 | Q3 | 3 | Economy | `rest_end` + `v3_xp_jar` | `xp_gain_3` | `mon_xp` | [300 / 450 / 600] |
| 299 | 朝北鼻 | Q3 | 2 | Buff | `cast_25` + `v3_buff_adj_def` | `recruit_3` | `stat_atk_spa` | [7 / 11 / 15] |
| 300 | 向尾喵 | Q3 | 2 | Economy | `battle_win_2` + `v3_wage_gold` | `rest_end` | `gold` | [3 / 4 / 6] |
| 302 | 勾魂眼 | Q4 | 1 | Economy | `battle_win_3` + `v3_free_refresh` | `recruit_3` | `gold` | [1 / 2 / 3] |
| 303 | 大嘴娃 | Q1 | 1 | Buff | `cast_20` + `v3_buff_adj_atk` | `recruit_3` | `stat_atk_spa` | [5 / 7 / 10] |
| 313 | 电萤虫 | Q4 | 1 | Buff | `cast_20` + `v3_buff_adj_atk` | `star_up` | `stat_atk_spa` | [16 / 24 / 32] |
| 314 | 甜甜萤 | Q3 | 1 | Buff | `cast_20` + `v3_buff_adj_agi` | `star_up` | `stat_crit` | [3 / 4 / 6] |
| 322 | 呆火驼 | Q3 | 2 | Economy | `rest_end` + `v3_xp_jar` | `xp_gain_3` | `mon_xp` | [300 / 450 / 600] |
| 325 | 跳跳猪 | Q1 | 2 | Stacker | `cast_25` + `v3_stack_own_type1` | `xp_gain_3` | `bond_max_type` | [3 / 4 / 6] |
| 327 | 晃晃斑 | Q1 | 1 | Stacker | `cast_30` + `v3_stack_adj` | `squad_kill_90` | `bond_adjacent` | [1 / 1 / 2] |
| 328 | 大颚蚁 | Q3 | 3 | Stacker | `kill_15` + `v3_stack_main_class` | `kill_30` | `bond_max_type` | [4 / 6 / 9] |
| 338 | 太阳岩 | Q2 | 1 | Stacker | `cast_25` + `v3_stack_own_type1` | `day_end` | `bond_self` | [2 / 3 / 4] |
| 341 | 龙虾小兵 | Q1 | 2 | Stacker | `kill_30` + `v3_stack_max_type` | `squad_kill_90` | `bond_max_type` | [3 / 4 / 6] |
| 347 | 太古羽虫 | Q1 | 2 | Economy | `kill_20` + `v3_mon_xp` | `recruit_3` | `mon_xp` | [200 / 300 / 400] |
| 352 | 变隐龙 | Q1 | 1 | Economy | `battle_win_2` + `v3_wage_gold` | `squad_kill_90` | `gold` | [1 / 1 / 2] |
| 355 | 夜巡灵 | Q4 | 3 | Stacker | `cast_20` + `v3_stack_own_class` | `kill_30` | `bond_self` | [3 / 4 / 6] |
| 359 | 阿勃梭鲁 | Q2 | 1 | Stacker | `kill_30` + `v3_stack_max_type` | `star_up` | `bond_max_type` | [7 / 10 / 14] |
| 360 | 小果然 | Q4 | 2 | Economy | `cast_80` + `v3_trainer_xp` | `rest_end` | `gold` | [3 / 4 / 6] |
| 361 | 雪童子 | Q1 | 3 | Stacker | `cast_20` + `v3_stack_own_class` | `xp_gain_3` | `bond_adjacent` | [1 / 1 / 2] |
| 363 | 海豹球 | Q2 | 3 | Economy | `rest_end` + `v3_xp_jar` | `star_up` | `mon_xp` | [480 / 720 / 960] |
| 366 | 珍珠贝 | Q3 | 3 | Economy | `kill_20` + `v3_mon_xp` | `rest_end` | `mon_xp` | [600 / 900 / 1200] |
| 371 | 宝贝龙 | Q4 | 3 | Stacker | `kill_30` + `v3_stack_max_type` | `recruit_3` | `bond_max_type` | [4 / 7 / 9] |
| 387 | 草苗龟 | Q3 | 3 | Buff | `battle_start` + `v3_buff_adj_shield` | `day_end` | `heal_captain` | [30 / 45 / 60] |
| 396 | 姆克儿 | Q1 | 3 | Stacker | `cast_20` + `v3_stack_own_class` | `rest_end` | `bond_adjacent` | [2 / 3 / 4] |
| 410 | 盾甲龙 | Q4 | 2 | Buff | `cast_25` + `v3_buff_adj_def` | `star_up` | `stat_agi_sta` | [3 / 4 / 6] |
| 412 | 结草儿 | Q4 | 3 | Stacker | `cast_20` + `v3_stack_own_class` | `squad_kill_90` | `bond_self` | [3 / 4 / 6] |
| 418 | 泳圈鼬 | Q1 | 2 | Economy | `battle_win_3` + `v3_free_refresh` | `xp_gain_3` | `gold` | [1 / 1 / 2] |
| 431 | 魅力喵 | Q2 | 2 | Economy | `battle_win_2` + `v3_wage_gold` | `day_end` | `gold` | [1 / 1 / 2] |
| 434 | 臭鼬噗 | Q3 | 2 | Stacker | `kill_30` + `v3_stack_max_type` | `day_end` | `bond_max_type` | [4 / 6 / 9] |
| 436 | 铜镜怪 | Q1 | 2 | Stacker | `cast_30` + `v3_stack_adj` | `recruit_3` | `bond_adjacent` | [1 / 1 / 2] |
| 439 | 魔尼尼 | Q2 | 2 | Economy | `cast_80` + `v3_trainer_xp` | `recruit_3` | `free_refresh` | [1 / 1 / 2] |
| 440 | 小福蛋 | Q4 | 3 | Buff | `cast_6` + `v3_buff_adj_heal` | `recruit_3` | `heal_captain` | [32 / 48 / 64] |
| 443 | 圆陆鲨 | Q2 | 3 | Stacker | `cast_20` + `v3_stack_own_class` | `rest_end` | `bond_self` | [4 / 7 / 9] |
| 446 | 小卡比兽 | Q4 | 2 | Economy | `rest_end` + `v3_xp_jar` | `xp_gain_3` | `mon_xp` | [320 / 480 / 640] |
| 447 | 利欧路 | Q3 | 2 | Stacker | `kill_15` + `v3_stack_main_class` | `xp_gain_3` | `bond_max_type` | [4 / 6 / 9] |
| 449 | 沙河马 | Q3 | 2 | Economy | `kill_20` + `v3_mon_xp` | `squad_kill_90` | `mon_xp` | [300 / 450 / 600] |
| 453 | 不良蛙 | Q1 | 2 | Stacker | `kill_15` + `v3_stack_main_class` | `star_up` | `bond_max_type` | [6 / 9 / 12] |
| 509 | 扒手猫 | Q2 | 2 | Economy | `battle_win_2` + `v3_wage_gold` | `kill_30` | `gold` | [1 / 1 / 2] |
| 511 | 花椰猴 | Q1 | 2 | Economy | `rest_end` + `v3_xp_jar` | `recruit_3` | `mon_xp` | [200 / 300 / 400] |
| 527 | 滚滚蝙蝠 | Q3 | 2 | Stacker | `cast_30` + `v3_stack_adj` | `kill_30` | `bond_adjacent` | [1 / 2 / 3] |
| 529 | 螺钉地鼠 | Q4 | 2 | Buff | `cast_25` + `v3_buff_adj_def` | `kill_30` | `stat_agi_sta` | [1 / 2 / 3] |
| 531 | 差不多娃娃 | Q1 | 1 | Buff | `cast_6` + `v3_buff_adj_heal` | `recruit_3` | `stat_crit` | [1 / 1 / 2] |
| 543 | 百足蜈蚣 | Q4 | 3 | Stacker | `kill_15` + `v3_stack_main_class` | `rest_end` | `bond_max_type` | [9 / 14 / 19] |
| 546 | 木棉球 | Q4 | 2 | Buff | `cast_20` + `v3_buff_adj_agi` | `recruit_3` | `stat_agi_sta` | [1 / 2 / 3] |
| 548 | 百合根娃娃 | Q3 | 2 | Stacker | `cast_30` + `v3_stack_adj` | `star_up` | `bond_adjacent` | [3 / 4 / 6] |
| 562 | 哭哭面具 | Q3 | 3 | Stacker | `cast_30` + `v3_stack_adj` | `day_end` | `bond_adjacent` | [1 / 2 / 3] |
| 566 | 始祖小鸟 | Q3 | 2 | Stacker | `kill_15` + `v3_stack_main_class` | `kill_30` | `bond_max_type` | [4 / 6 / 9] |
| 572 | 泡沫栗鼠 | Q2 | 2 | Economy | `battle_win_3` + `v3_free_refresh` | `recruit_3` | `free_refresh` | [1 / 1 / 2] |
| 582 | 迷你冰 | Q3 | 3 | Stacker | `cast_25` + `v3_stack_own_type1` | `squad_kill_90` | `bond_self` | [3 / 4 / 6] |
| 587 | 电飞鼠 | Q3 | 1 | Stacker | `cast_30` + `v3_stack_adj` | `recruit_3` | `bond_adjacent` | [1 / 2 / 3] |
| 588 | 盖盖虫 | Q3 | 2 | Stacker | `cast_20` + `v3_stack_own_class` | `xp_gain_3` | `bond_self` | [3 / 4 / 6] |
| 590 | 哎呀球菇 | Q4 | 1 | Stacker | `cast_25` + `v3_stack_own_type1` | `recruit_3` | `bond_self` | [3 / 4 / 6] |
| 597 | 种子铁球 | Q3 | 2 | Stacker | `cast_25` + `v3_stack_own_type1` | `kill_30` | `bond_self` | [3 / 4 / 6] |
| 599 | 齿轮儿 | Q4 | 3 | Stacker | `cast_20` + `v3_stack_own_class` | `day_end` | `bond_self` | [3 / 4 / 6] |
| 605 | 小灰怪 | Q3 | 2 | Stacker | `kill_30` + `v3_stack_max_type` | `squad_kill_90` | `bond_max_type` | [4 / 6 / 9] |
| 610 | 牙牙 | Q4 | 3 | Stacker | `kill_30` + `v3_stack_max_type` | `xp_gain_3` | `bond_max_type` | [4 / 7 / 9] |
| 613 | 喷嚏熊 | Q2 | 2 | Stacker | `cast_25` + `v3_stack_own_type1` | `star_up` | `bond_self` | [4 / 7 / 9] |
| 615 | 几何雪花 | Q3 | 1 | Stacker | `cast_25` + `v3_stack_own_type1` | `rest_end` | `bond_self` | [6 / 9 / 12] |
| 619 | 功夫鼬 | Q3 | 2 | Stacker | `kill_15` + `v3_stack_main_class` | `star_up` | `bond_adjacent` | [3 / 4 / 6] |
| 621 | 赤面龙 | Q1 | 1 | Stacker | `kill_30` + `v3_stack_max_type` | `day_end` | `bond_max_type` | [3 / 4 / 6] |
| 624 | 驹刀小兵 | Q2 | 3 | Stacker | `kill_15` + `v3_stack_main_class` | `rest_end` | `bond_max_type` | [7 / 10 / 14] |
| 627 | 毛头小鹰 | Q2 | 2 | Stacker | `kill_15` + `v3_stack_main_class` | `star_up` | `bond_max_type` | [7 / 10 / 14] |
| 629 | 秃鹰丫头 | Q3 | 2 | Stacker | `kill_30` + `v3_stack_max_type` | `recruit_3` | `bond_self` | [3 / 4 / 6] |
| 632 | 铁蚁 | Q4 | 1 | Economy | `kill_20` + `v3_mon_xp` | `star_up` | `mon_xp` | [640 / 960 / 1280] |
| 650 | 哈力栗 | Q3 | 3 | Stacker | `cast_20` + `v3_stack_own_class` | `xp_gain_3` | `bond_self` | [3 / 4 / 6] |
| 656 | 呱呱泡蛙 | Q2 | 3 | Stacker | `cast_20` + `v3_stack_own_class` | `kill_30` | `bond_self` | [2 / 3 / 4] |
| 659 | 掘掘兔 | Q4 | 2 | Stacker | `cast_30` + `v3_stack_adj` | `squad_kill_90` | `bond_adjacent` | [1 / 2 / 3] |
| 661 | 小箭雀 | Q1 | 3 | Stacker | `cast_20` + `v3_stack_own_class` | `xp_gain_3` | `bond_adjacent` | [1 / 1 / 2] |
| 664 | 粉蝶虫 | Q2 | 3 | Economy | `kill_20` + `v3_mon_xp` | `rest_end` | `mon_xp` | [480 / 720 / 960] |
| 669 | 花蓓蓓 | Q4 | 3 | Buff | `battle_start` + `v3_buff_adj_shield` | `day_end` | `heal_captain` | [32 / 48 / 64] |
| 676 | 多丽米亚 | Q1 | 1 | Stacker | `cast_30` + `v3_stack_adj` | `kill_30` | `bond_adjacent` | [1 / 1 / 2] |
| 684 | 绵绵泡芙 | Q2 | 2 | Buff | `cast_20` + `v3_buff_adj_atk` | `day_end` | `stat_atk_spa` | [6 / 9 / 12] |
| 692 | 铁臂枪虾 | Q2 | 2 | Stacker | `kill_30` + `v3_stack_max_type` | `recruit_3` | `bond_max_type` | [3 / 5 / 7] |
| 694 | 伞电蜥 | Q4 | 2 | Stacker | `cast_25` + `v3_stack_own_type1` | `day_end` | `bond_self` | [3 / 4 / 6] |
| 696 | 宝宝暴龙 | Q4 | 2 | Stacker | `kill_30` + `v3_stack_max_type` | `rest_end` | `bond_max_type` | [9 / 14 / 19] |
| 701 | 摔角鹰人 | Q1 | 1 | Stacker | `kill_15` + `v3_stack_main_class` | `squad_kill_90` | `bond_max_type` | [3 / 4 / 6] |
| 704 | 黏黏宝 | Q1 | 3 | Buff | `cast_25` + `v3_buff_adj_def` | `rest_end` | `stat_agi_sta` | [2 / 3 / 4] |
| 707 | 钥圈儿 | Q3 | 1 | Economy | `battle_win_3` + `v3_free_refresh` | `squad_kill_90` | `gold` | [1 / 2 / 3] |
| 710 | 南瓜精 | Q1 | 2 | Economy | `battle_win_2` + `v3_wage_gold` | `day_end` | `gold` | [1 / 1 / 2] |
| 728 | 球球海狮 | Q3 | 3 | Buff | `cast_25` + `v3_buff_adj_pp` | `star_up` | `stat_crit` | [3 / 4 / 6] |
| 734 | 猫鼬少 | Q3 | 1 | Stacker | `cast_30` + `v3_stack_adj` | `day_end` | `bond_adjacent` | [1 / 2 / 3] |
| 736 | 强颚鸡母虫 | Q1 | 3 | Stacker | `cast_20` + `v3_stack_own_class` | `rest_end` | `bond_adjacent` | [2 / 3 / 4] |
| 739 | 好胜蟹 | Q4 | 2 | Stacker | `kill_15` + `v3_stack_main_class` | `xp_gain_3` | `bond_adjacent` | [1 / 2 / 3] |
| 741 | 花舞鸟 | Q3 | 1 | Stacker | `cast_30` + `v3_stack_adj` | `recruit_3` | `bond_adjacent` | [1 / 2 / 3] |
| 742 | 萌虻 | Q1 | 2 | Buff | `cast_20` + `v3_buff_adj_atk` | `kill_30` | `stat_atk_spa` | [5 / 7 / 10] |
| 747 | 好坏星 | Q2 | 2 | Stacker | `cast_30` + `v3_stack_adj` | `star_up` | `bond_max_type` | [7 / 10 / 14] |
| 753 | 伪螳草 | Q4 | 2 | Stacker | `kill_15` + `v3_stack_main_class` | `kill_30` | `bond_adjacent` | [1 / 2 / 3] |
| 757 | 夜盗火蜥 | Q1 | 2 | Stacker | `kill_30` + `v3_stack_max_type` | `day_end` | `bond_max_type` | [3 / 4 / 6] |
| 761 | 甜竹竹 | Q1 | 3 | Stacker | `cast_25` + `v3_stack_own_type1` | `xp_gain_3` | `bond_max_type` | [3 / 4 / 6] |
| 764 | 花疗环环 | Q4 | 1 | Buff | `cast_6` + `v3_buff_adj_heal` | `recruit_3` | `heal_captain` | [32 / 48 / 64] |
| 769 | 沙丘娃 | Q1 | 2 | Buff | `cast_20` + `v3_buff_adj_agi` | `xp_gain_3` | `stat_crit` | [1 / 1 / 2] |
| 776 | 爆焰龟兽 | Q3 | 1 | Economy | `cast_80` + `v3_trainer_xp` | `rest_end` | `gold` | [3 / 4 / 6] |
| 778 | 谜拟丘 | Q3 | 1 | Buff | `battle_start` + `v3_buff_adj_shield` | `day_end` | `heal_captain` | [30 / 45 / 60] |
| 779 | 磨牙彩皮鱼 | Q3 | 1 | Stacker | `kill_30` + `v3_stack_max_type` | `squad_kill_90` | `bond_adjacent` | [1 / 2 / 3] |
| 780 | 老翁龙 | Q3 | 1 | Buff | `cast_25` + `v3_buff_adj_def` | `rest_end` | `stat_atk_spa` | [15 / 22 / 30] |
| 781 | 破破舵轮 | Q3 | 1 | Stacker | `kill_30` + `v3_stack_max_type` | `star_up` | `bond_adjacent` | [3 / 4 / 6] |
| 782 | 心鳞宝 | Q2 | 3 | Stacker | `cast_20` + `v3_stack_own_class` | `kill_30` | `bond_max_type` | [3 / 5 / 7] |
| 794 | 爆肌蚊 | Q4 | 1 | Stacker | `kill_15` + `v3_stack_main_class` | `rest_end` | `bond_adjacent` | [3 / 4 / 6] |
| 797 | 铁火辉夜 | Q4 | 1 | Stacker | `cast_30` + `v3_stack_adj` | `day_end` | `bond_adjacent` | [1 / 2 / 3] |
| 799 | 恶食大王 | Q2 | 1 | Economy | `battle_win_2` + `v3_wage_gold` | `squad_kill_90` | `gold` | [1 / 1 / 2] |
| 805 | 垒磊石 | Q3 | 1 | Stacker | `cast_30` + `v3_stack_adj` | `recruit_3` | `bond_adjacent` | [1 / 2 / 3] |
| 806 | 砰头小丑 | Q4 | 1 | Stacker | `kill_30` + `v3_stack_max_type` | `squad_kill_90` | `bond_adjacent` | [1 / 2 / 3] |
| 810 | 敲音猴 | Q2 | 3 | Buff | `cast_20` + `v3_buff_adj_agi` | `star_up` | `stat_agi_sta` | [2 / 3 / 4] |
| 813 | 炎兔儿 | Q3 | 3 | Stacker | `cast_20` + `v3_stack_own_class` | `squad_kill_90` | `bond_self` | [3 / 4 / 6] |
| 819 | 贪心栗鼠 | Q1 | 2 | Economy | `battle_win_2` + `v3_wage_gold` | `kill_30` | `gold` | [1 / 1 / 2] |
| 824 | 索侦虫 | Q3 | 3 | Economy | `cast_80` + `v3_trainer_xp` | `star_up` | `mon_xp` | [600 / 900 / 1200] |
| 833 | 咬咬龟 | Q4 | 2 | Buff | `cast_25` + `v3_buff_adj_def` | `recruit_3` | `stat_crit` | [1 / 2 / 3] |
| 846 | 刺梭鱼 | Q1 | 2 | Economy | `battle_win_3` + `v3_free_refresh` | `squad_kill_90` | `mon_xp` | [200 / 300 / 400] |
| 848 | 电音婴 | Q1 | 2 | Stacker | `cast_30` + `v3_stack_adj` | `kill_30` | `bond_adjacent` | [1 / 1 / 2] |
| 854 | 来悲茶 | Q4 | 2 | Economy | `battle_win_2` + `v3_wage_gold` | `xp_gain_3` | `gold` | [1 / 2 / 3] |
| 876 | 爱管侍 | Q1 | 1 | Buff | `cast_25` + `v3_buff_adj_pp` | `squad_kill_90` | `stat_crit` | [1 / 1 / 2] |
| 877 | 莫鲁贝可 | Q3 | 1 | Economy | `battle_win_2` + `v3_wage_gold` | `recruit_3` | `gold` | [1 / 2 / 3] |
| 881 | 雷鸟海兽 | Q1 | 1 | Stacker | `cast_25` + `v3_stack_own_type1` | `recruit_3` | `bond_max_type` | [3 / 4 / 6] |
| 885 | 多龙梅西亚 | Q1 | 3 | Stacker | `cast_20` + `v3_stack_own_class` | `xp_gain_3` | `bond_adjacent` | [1 / 1 / 2] |
| 906 | 新叶喵 | Q3 | 3 | Stacker | `cast_20` + `v3_stack_own_class` | `kill_30` | `bond_self` | [3 / 4 / 6] |
| 909 | 呆火鳄 | Q4 | 3 | Stacker | `cast_25` + `v3_stack_own_type1` | `star_up` | `bond_self` | [6 / 9 / 12] |
| 912 | 润水鸭 | Q4 | 3 | Stacker | `cast_20` + `v3_stack_own_class` | `rest_end` | `bond_adjacent` | [3 / 4 / 6] |
| 917 | 团珠蛛 | Q3 | 2 | Stacker | `cast_30` + `v3_stack_adj` | `day_end` | `bond_adjacent` | [1 / 2 / 3] |
| 919 | 豆蟋蟀 | Q4 | 2 | Stacker | `cast_30` + `v3_stack_adj` | `star_up` | `bond_adjacent` | [3 / 4 / 6] |
| 924 | 一对鼠 | Q1 | 2 | Buff | `cast_20` + `v3_buff_adj_atk` | `squad_kill_90` | `stat_atk_spa` | [5 / 7 / 10] |
| 955 | 飘飘雏 | Q1 | 1 | Economy | `cast_80` + `v3_trainer_xp` | `xp_gain_3` | `mon_xp` | [200 / 300 / 400] |
| 965 | 噗隆隆 | Q2 | 2 | Economy | `battle_win_3` + `v3_free_refresh` | `xp_gain_3` | `free_refresh` | [1 / 1 / 2] |
| 967 | 摩托蜥 | Q4 | 1 | Economy | `kill_20` + `v3_mon_xp` | `recruit_3` | `mon_xp` | [320 / 480 / 640] |
| 968 | 拖拖蚓 | Q3 | 1 | Economy | `battle_win_3` + `v3_free_refresh` | `kill_30` | `mon_xp` | [300 / 450 / 600] |
| 978 | 米立龙 | Q4 | 1 | Buff | `cast_25` + `v3_buff_adj_pp` | `star_up` | `stat_crit` | [3 / 4 / 6] |
| 987 | 振翼发 | Q1 | 1 | Stacker | `kill_15` + `v3_stack_main_class` | `squad_kill_90` | `bond_max_type` | [3 / 4 / 6] |
| 989 | 沙铁皮 | Q3 | 1 | Buff | `cast_20` + `v3_buff_adj_atk` | `kill_30` | `stat_atk_spa` | [7 / 11 / 15] |
| 991 | 铁包袱 | Q2 | 1 | Economy | `cast_80` + `v3_trainer_xp` | `rest_end` | `gold` | [2 / 3 / 4] |
| 994 | 铁毒蛾 | Q2 | 1 | Stacker | `cast_25` + `v3_stack_own_type1` | `recruit_3` | `bond_max_type` | [3 / 5 / 7] |
| 1000 | 赛富豪 | Q4 | 1 | Economy | `battle_win_3` + `v3_free_refresh` | `star_up` | `gold` | [3 / 4 / 6] |
| 1005 | 轰鸣月 | Q3 | 1 | Stacker | `kill_30` + `v3_stack_max_type` | `rest_end` | `bond_adjacent` | [3 / 4 / 6] |
| 1006 | 铁武者 | Q3 | 1 | Stacker | `kill_15` + `v3_stack_main_class` | `recruit_3` | `bond_adjacent` | [1 / 2 / 3] |
| 1009 | 波荡水 | Q3 | 1 | Stacker | `cast_25` + `v3_stack_own_type1` | `rest_end` | `bond_self` | [6 / 9 / 12] |
