# 图标盘点与 Pixel Search 补图工具

本轮只下载候选素材、保存映射并生成预览，保留现有游戏画面。不会改动 `js/ui/icons.js`、道具规则、存档、页面或构建产物。

盘点覆盖道具、升级、永久强化、主菜单和卡包选项。明细见 [ICON_AUDIT.md](ICON_AUDIT.md)，机器可读结果见 [ICON_AUDIT.json](ICON_AUDIT.json)。区分未定义图标、缺少专属图、多个条目共用图标、相同像素、相同轮廓与完全重复文件。换色树果、文字设置、名片 emoji、按属性和类别生成的技能徽章不等同于贴图加载失败。

## 环境

Node.js 24+，无需安装 npm 包、Python 包或登录。首次联网加载约 12 MiB 搜索索引，按需下载压缩像素页；不下载整个数据集。索引缓存在 `tools/cache/pixel-search-data/`，不会进入 Git。

使用 [Pixel Search](https://huggingface.co/spaces/cfahlgren1/pixel-search?q=Metronome) 公开源码中的同一搜索引擎、词向量和素材页，不模拟不存在的搜索 API。上游固定在 `9687c39d60881ba80208e671ba12ac216019b1d0`；执行前校验搜索引擎源码 SHA-256。索引/像素缓存使用本地校验和检查损坏，HTTP 请求有超时与重试。

## 批量补齐

在仓库根目录执行：

```powershell
node tools/audit_icons.cjs
node tools/pixel_search_icons.cjs plan
node tools/pixel_search_icons.cjs fetch
```

`plan` 从盘点结果建立任务：缺少专属图的道具，以及共用图标的非道具选项。不同卡包中相同的解锁条目只统计一次。默认每项下载 4 张不同像素的 16×16 透明 PNG，写入 `new_texture/pixel-search/candidates/`。原有 `new_texture/` 根目录的手工下载图片保持原样。

每个任务完成后保存 `manifest.json`，中断后重跑可使用缓存；不会自动删除旧候选。首次默认候选还会跨条目检查 RGBA 哈希，避免新增建议图再次完全重复。若前 128 名没有独立候选，或下载失败，会记录失败条目并返回非零退出码，需调整该项关键词重试。

## 选择、调整与导出

直接打开 `new_texture/pixel-search/preview.html`，可以按中文、ID、关键词筛选，对比原图并选择候选，点击“导出选择 JSON”。图片使用本地相对路径，不依赖浏览器联网，也不需要启动服务器。

默认勾选是搜索排名建议，状态为 `proposed-unreviewed`。不是已经人工确认的最终贴图，也没有接入游戏。资料集的描述可能与画面不一致；果实属性、槽位数字等抽象含义尤其需要按外观审阅。

编辑 `new_texture/pixel-search/requests.json` 中对应条目的 `query`，可以定向重搜。`config/icon-search-queries.json` 提供首次规划的关键词；再次 `plan` 会保留请求文件中已修改的词。

```powershell
# 只重搜节拍器，最多保留 8 张候选
node tools/pixel_search_icons.cjs fetch --only item:metronomeitem --top 8

# 单独搜索，避免与正式候选目录混在一起
node tools/pixel_search_icons.cjs search --query Metronome --out tools/cache/metronome-search

# 修改映射后重新生成预览；不联网
node tools/pixel_search_icons.cjs preview

# 导出已挑选的贴图定义，供后续接入；仍不修改游戏
node tools/pixel_search_icons.cjs export --selection C:\path\icon-selection.json

# 全部像素页已缓存后，可以完全离线导出默认建议
node tools/pixel_search_icons.cjs export --selection new_texture/pixel-search/proposed-selection.json --offline
```

导出的 `icon-pack.json` 包含语义 ID、原图标名、来源 sprite 编号、候选 PNG 路径、PNG/RGBA 哈希和可兼容现有像素绘制器的 `pal` / `rows`。导出会再次检查文件和像素校验和。同一个含义可以在不同位置复用同一张图；不同含义选中相同画面时保留选择并记录 `imageReuse.acrossMeanings`，不再一律拒绝重复图片。实际接入时需要按语义 ID 修改各条目的图标映射，不能全局替换 `star` 或 `berry`，否则会波及不相关界面。

## 将重复含义合并后重选

v0.51.2 新增按明确含义维护的 `config/icon-semantic-groups.json`。以完成的 146 项选择为基础，14 组对应 39 个使用位置，其余 107 项逐项保留。分组包括技能专精、技能联结、磁铁、光合作用、经验获取、敏捷、生命上限、暴击率、倍速权限、候补扩充、阵位改造、特性宝石、金币、开局等级。作用对象、倍率、阵位编号及阶段仍由原名称/说明区分。

```powershell
node tools/pixel_search_icons.cjs reselect --selection C:\Users\1\Downloads\icon-selection.json
```

生成 `new_texture/pixel-search/reselect.html` 和 `semantic-review.json`，不覆盖原选择文件、原预览、素材清单或已有素材包。页面只要求重选这 14 组，先展示该组各位置之前选过的图片，再可展开所有成员的其他候选。组内候选按像素去重，每张图标注之前由哪个位置选择。

选择一张图会在导出时应用到整组；也可以为某组明确选择“保留各条目原来的选择”。未完成的组不自动代选，浏览器本地保存进度。导出 `icon-selection-merged.json` 包含全部 146 个 ID 的完整映射，schema 为 2，并附带已合并的别名组和明确保留分开的组。

```powershell
node tools/pixel_search_icons.cjs export --selection C:\Users\1\Downloads\icon-selection-merged.json --offline
```

导出器支持旧 schema 1 和新 schema 2，校验组规则、成员覆盖、组内同图及候选来源，允许从同组其他成员的候选中选择。具体道具不因为曾经都使用星星、树果、盾牌或宝石占位图就合并；例如移动速度和耐力、PP 留存和特性宝石、暴击率和暴击伤害保持区别。对跨入口同一造型但效果不同的分组，页面明确列出区别，仍可保留原选择。

其他参数：`--limit N` 限制本次任务数量，`--top 1..16` 控制每项候选数，`--out DIR` 指定素材输出，`--cache DIR` 指定缓存位置，`--offline` 禁止联网。脚本不含游戏修改/自动应用命令。

## 来源与验证

贴图来自 [Angais/pixel-art-atlas-1.4m](https://huggingface.co/datasets/Angais/pixel-art-atlas-1.4m)，发布说明标注 CC0 1.0 范围内授权，包含 AI 生成内容。完整上游来源说明随素材保存为 `NOTICE.md`；原项目许可证、作者与素材署名保持不变。sprite 编号是网站 catalog 编号，不是 Parquet 的 row_id。

```powershell
node --test tools/test_icon_tools.cjs tools/test_icon_semantics.cjs tools/test_abilities.cjs
node tools/qa_icon_textures.cjs
node tools/qa_icon_semantics.cjs
```

工具测试覆盖真实数据加载、透明像素与 PNG 校验和、调色板往返、参数/路径约束以及清单版本/ID 校验。候选下载还需检查实际图片可解码、默认图去重、预览页面无报错。没有修改玩法，不需要构建游戏。
