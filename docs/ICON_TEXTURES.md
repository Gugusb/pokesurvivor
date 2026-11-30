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

导出的 `icon-pack.json` 包含语义 ID、原图标名、来源 sprite 编号、候选 PNG 路径、PNG/RGBA 哈希和可兼容现有像素绘制器的 `pal` / `rows`。导出会再次检查文件和像素校验和，并拒绝重复选择同一画面。实际接入时需要按语义 ID 修改各条目的图标映射，不能全局替换 `star` 或 `berry`，否则会波及不相关界面。

其他参数：`--limit N` 限制本次任务数量，`--top 1..16` 控制每项候选数，`--out DIR` 指定素材输出，`--cache DIR` 指定缓存位置，`--offline` 禁止联网。脚本不含游戏修改/自动应用命令。

## 来源与验证

贴图来自 [Angais/pixel-art-atlas-1.4m](https://huggingface.co/datasets/Angais/pixel-art-atlas-1.4m)，发布说明标注 CC0 1.0 范围内授权，包含 AI 生成内容。完整上游来源说明随素材保存为 `NOTICE.md`；原项目许可证、作者与素材署名保持不变。sprite 编号是网站 catalog 编号，不是 Parquet 的 row_id。

```powershell
node --test tools/test_icon_tools.cjs tools/test_abilities.cjs
node tools/qa_icon_textures.cjs
```

工具测试覆盖真实数据加载、透明像素与 PNG 校验和、调色板往返、参数/路径约束以及清单版本/ID 校验。候选下载还需检查实际图片可解码、默认图去重、预览页面无报错。没有修改玩法，不需要构建游戏。
