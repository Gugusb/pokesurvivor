# 已确认图标资源与条目索引

资源包位于 `new_texture/selected/`，目前覆盖 179 个条目：146 项采用确认后的选择，33 项保留原生图标。合计 153 份独立资源，其中 120 张 16×16 PNG 和 33 份原生像素 SVG。相同 PNG 按 RGBA 像素去重，一份文件可以关联多个条目。

- [可搜索的资源预览](../new_texture/selected/preview.html)
- [资源 → 条目 / 条目 → 资源](../new_texture/selected/index.md)
- [程序索引](../new_texture/selected/index.json)
- [像素绘制定义](../new_texture/selected/definitions.json)
- [原始确认结果](../new_texture/selected/source-selection.json)

本轮整理资源与索引，尚未接入游戏。所有图标条目、数值和实际游戏画面保持原样。

## 金币覆盖

金币使用明确指定的 `coin-269975-16px.png`，整理后的文件为 `new_texture/selected/icons/coin-269975-16px.png`。资源 ID 为 `pixel:269975`，关联：

| 用途 | 查询键 |
|---|---|
| 金币收益强化 | `entries["upgrade:coins"]` |
| 开局金币 | `entries["card:expedition:startGold"]` |
| 通用金币货币图标 | `aliases.coin` |

金币覆盖记录在 `index.json.overrides`。`source-selection.json` 保留上传选择的原始值用于追溯；**整理后的最终映射以 `index.json` 为准**。护符金币、返利卡、联盟存折、交易所等独立条目仍按各自选择或原图登记。

## 索引格式

`index.json.entries` 按条目 ID 查询：

```js
const index = require('../new_texture/selected/index.json');
const entry = index.entries['item:metronomeitem'];
const resource = index.resources[entry.resourceId];
// entry.file / resource.file 相对于 new_texture/selected/。
// entry.binding 给出源码文件、数据集合、条目键和 icon 字段。
```

`index.json.resources` 按资源 ID 反查。每份资源记录文件路径、尺寸、文件/像素哈希、来源、候选编号、像素定义、关联条目和通用别名。`index.json.meanings` 记录含义到条目/资源的映射；`semanticGroups` 保存确认合并的 13 组，`keptSeparate` 保留明确分开的倍速权限。

`definitions.json.resources[resourceId]` 提供 `pal` / `rows`，可以用于后续接入现有绘制器。原生 SVG 是从现有像素定义直接导出，保留其原尺寸、颜色和轮廓。

同图但不同含义的现有选择仍完整保留，记录在 `crossMeaningReuse`，包括两组果实用途，以及明确保留原选择的 2×/3× 倍速。它们共用文件，但不会因此被当成同一条目或同一含义。

后续接入时优先查 `entries[id]`；通用金币 UI 查询 `aliases.coin`。`previousIcon` 仅用于追溯，不能作为全局替换规则。素材来源说明见包内 `NOTICE.md`，原项目许可证和署名继续保留。

## 重新整理与验证

从仓库根目录运行，无需联网或新增依赖：

```powershell
node tools/organize_icon_resources.cjs --selection C:\Users\1\Downloads\icon-selection-merged.json --coin new_texture/coin-269975-16px.png

# 原始下载文件不在机器上时，也可使用已纳入资源包的副本
node tools/organize_icon_resources.cjs --selection new_texture/selected/source-selection.json --coin new_texture/selected/icons/coin-269975-16px.png

node --test tools/test_icon_tools.cjs tools/test_icon_semantics.cjs tools/test_icon_resources.cjs
node tools/qa_icon_resources.cjs
```

可使用 `--out DIRECTORY` 写入另一个输出目录。脚本先校验完整选择、候选来源、文件及像素哈希、PNG CRC，再写入资源包。不会覆盖原下载文件、原候选集或游戏源码。
