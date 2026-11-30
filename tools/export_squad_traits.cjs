/* Export the current supplied design, without regenerating or reshuffling it. */
const fs=require('node:fs'),path=require('node:path'),root=path.resolve(__dirname,'..');
require('./import_trait_rework.cjs');
const data=JSON.parse(fs.readFileSync(path.join(root,'data/trait_rework_index.json'),'utf8'));
const rows=data.families.map(f=>'| '+f.rootDex+' | '+f.quality+' | '+f.members.map(m=>m.nameZh+' (#'+m.dex+')').join('、')+' | '+[1,2,3].map(n=>f.descriptionsByStar[n]).join(' | ')+' |');
const text=['# 远征队员特性目录（v4 · 解耦重做）','','来源：`data/trait_rework_index.json` v'+data.version+'（Plan '+(data.plan||'Decoupled-v4')+'）；本表由 `node tools/export_squad_traits.cjs` 导出。','','509家族、966物种，同进化链固定特性。全面移除 Plan B 绑定式模板与旧训练家经验(`exp`)，统一采用「7项独立触发条件 × 10项独立通用收益」+ 6项独立型特性。精简约20%条件Buff家族（114→91）并入叠层手（154→177），保留全部166个独立型特性与141个终端家族（773∶193 物种比例不变）。','','实施口径：仅上阵存活队员触发；复活特性可在倒下时生效。所有数字已按「底数 × 条件系数 × 星级倍率 × 品质倍率」预计算，UI不重复相乘。','','每10/50层按完整组数结算，不足一组不提供对应增益。神兽全属性为生命/双攻/双防，体型同步增大；幻兽复活次数每场重置，3游戏秒后满血复活。','','| 家族根 | 品质 | 成员 | 1星效果 | 2星效果 | 3星效果 |','| ---: | ---: | --- | --- | --- | --- |',...rows,''].join('\n');
fs.writeFileSync(path.join(root,'docs/TRAIT_CATALOG.md'),text);console.log('Exported '+data.families.length+' JSON family assignments.');
