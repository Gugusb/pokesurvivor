# PokéSurvivor 开发与版本记录

## 仓库工作流

基于 JPTER78/pokesurvivor 开发，保留上游提交历史。`upstream` 用于获取原版更新，`origin` 用于保存我们的开发版本。后续每次完成版本迭代，都提交、创建版本标签并推送，确认远程同步成功。

版本号采用 `vMAJOR.MINOR.PATCH`：小修复递增 PATCH，兼容的新功能递增 MINOR，重大不兼容变更递增 MAJOR。标签与 `version.json` 的构建指纹用途不同：前者记录开发发布版本，后者驱动网页自动更新。

自建账号与联机服务启动（v0.15.0 起，详见 [SELF_HOSTING.md](SELF_HOSTING.md)）：

```powershell
Set-Location 'D:\GuguFiles\AIWorkspace\PokeSurvivor'
npm --prefix server ci
node server/server.cjs
```

游戏入口：http://127.0.0.1:8000/ 。源码调试入口：http://127.0.0.1:8000/dev.html 。

纯静态游客/旧本地账号试玩仍可用 `py -3.14 -m http.server 8001 --bind 127.0.0.1`，但没有联网 API。

完成版本后执行：

```powershell
git status --short
git diff --check
# 核对并明确暂存本版本文件，再提交；不要包含其他工作或敏感数据。
git commit -m '描述本版本的具体改动'
git tag -a vX.Y.Z -m '版本改动与验证摘要'
git push --atomic origin main vX.Y.Z
git ls-remote origin refs/heads/main refs/tags/vX.Y.Z 'refs/tags/vX.Y.Z^{}'
```

`main` 与标签解引用后的提交 SHA 应与本地本版本提交一致。若推送失败，处理原因后重试，不重写已推送历史。

## 版本记录

### v0.43.0-alpha.217 — 2027-01-02

- 将 `pokemon_ui_redesign` 分支的 3D 宝可梦联盟庭院主界面与子 UI 镜头跟随舞台合并至最新 `v0.43.0-alpha.216`（完整保留 `poookmooon` 品牌、全世代队长特性与技能池重构、宝可梦家园、联盟爵位、联盟邮箱、神秘商店、黑潮入侵 S1 赛季三榜、训练家名片系统、IndexedDB 远征存档及手机横屏模块侧栏）。
- 新增独立样式表 `css/league-hub.css` 并重构 `js/ui/league-ui.js`，接入 `v0.43.0-alpha.216` 全部主界面入口与子模块容器（`.ui-shell`、`.dex-frame`、`.tide`、`.journey-prep-shell`、`.nc-overlay`）：
  - 进入主界面前以毛玻璃 3D 旋转首屏呈现（`body.league-splash`），显示 `poookmooon` 立体标题与“点击任意处进入游戏”胶囊；进入主界面时触发交错滑入专场动画（`body.league-entering`），并同步左上角季节/时段环境控制栏、左下角队长展示底座与右侧 16 项远征指挥台。
  - 打开图鉴、家园、爵位、邮箱、卡包、扭蛋、神秘商店、孵蛋屋、任务成就、黑潮排行榜、战前准备与设置（新增“联盟园区”标签页）时，3D 镜头平滑飞向对应地标；在战前准备点击“开始游戏 / 开始冠军之路”或续玩存档时展示全屏传送门加载界面（`#expedition-loader`），随后退出 3D 园区进入全屏世代抽取与日程界面。
  - 保留 3D 庭院漫步宝可梦与 2D 展示底座精灵的自发转向镜头开心双跳互动，并兼容 `js/ui/ui.js` 的 `drawKey` 重绘缓存及 `js/ui/landscape.js` 手机横屏模块导航。
- 更新 `tools/build.js` 将 `css/league-hub.css` 纳入构建哈希与缓存刷新，并在 `tools/build_android_offline.cjs` 中打包 `outputs/pokemon-league.html`。
- 必要验证：标准构建 `node tools/build.js`（构建指纹 `7d1cd46128`）与 `node tools/export_data.js` 通过；隔离内存 SQLite 服务端 + Playwright 在桌面 `1440×900` 与手机横屏 `844×390` 实测 `/dev.html` 与正式构建 `/` 的毛玻璃旋转首屏、主界面展开、顶栏零重叠（`envRight=283.5 < topLeft=363.5`）、图鉴/家园/爵位/邮箱/黑潮排行/名片/战前准备/远征全屏加载/横屏抽卡侧栏全流程，`pageerror` 为 `0`；`test_release_mode.cjs`、`test_character_profiles.cjs`、`test_champion_road.cjs`、`test_expedition_save.cjs`、`test_mystery_shop.cjs` 共 17/17 通过（未改动 `v0.43.0-alpha.216` 既有战斗/段位/爵位数值逻辑）。本机未安装 Python 3.12+（`py -3.14` 不可用），未执行 `tools/make_seo_pages.py`；未测手机真机。

### v0.43.0-alpha.216 — 2026-12-31

- 手机横屏特性抽卡不再生成完整勋章/装备列表，使用与宝可梦抽卡一致的卡池、概率、抽取与保底区域。跨断点切换时重新同步，桌面保留列表。
- 手机模块统一顶部留白为 clamp(22px,6dvh,32px)，同步侧栏、详情抽屉关闭按钮和名片编辑器，内容保持局部滚动。
- 标准构建、数据导出、SEO 生成通过。Edge 隔离内存库 800×360 测试实际特性单抽及宝石扣除、区域切换、宝可梦/特性切换，1366×768 与 920×430 切换验证列表按断点显示/清空。检查图鉴、卡包、设置、家园、爵位与名片顶部间距。正式构建游客入口验证卡池和按钮可见、列表不生成，无页面脚本错误。未测手机真机。
- test_abilities.cjs 为 54/76 通过、22 项既有失败，与上一版本一致，未发现新增失败项。

### v0.43.0-alpha.215 — 2026-12-31

- 手机图鉴先展示全宽网格，点击条目后以约 2/3 屏宽展开详情，可关闭或按 Escape 收起。特性卡片纵向排列，恢复完整效果和触发条件，详情页签自动换行。
- PC 与手机图鉴统一为收藏、地区、形态、品质、队长标签五个独立筛选维度，搜索不再绕过地区。移除重复 Mega/世代入口，支持条件标签单独清除及重置。
- 模块内容增加边距。家园名单填满可用高度并独立滚动。抽卡左右栏锁定行高，底部资源与保底信息可完整滚达。卡包新增摘要/操作容器，名片采用纵向预览与独立选项列表，保留真实操作。
- 构建、数据导出、SEO 生成通过。Edge 隔离内存库与游客测试存档在 920×430、800×360、1366×768 验证详情开关、全部页签、组合筛选、20 条家园名单滚动、抽卡信息滚达、卡包抽取选卡、收藏切换及名片保存，无页面脚本错误。正式构建通过真实游客登录、初始伙伴选择、图鉴详情展开/关闭验证；未测手机真机。
- test_abilities.cjs 为 54/76 通过、22 项失败。将 HEAD v0.43.0-alpha.214 的 js/tools/config/server 归档至隔离目录重跑为 53/76 通过、23 项失败，本次 22 项均在旧版失败集合内；旧版另有一项 Flame Body 测试失败，未归因于本次 UI 改动。

### v0.43.0-alpha.214 — 2026-12-30

- 停用战斗背包，移除页面、入口、运行时调用和模块加载，保留未加载的源码。小队开关由 T 改为 E，同步屏幕按钮和设置页。
- 构建、数据导出、SEO 生成通过。Edge 隔离游客远征验证路线、休息和战斗中 T 无响应，E 开关小队并回到原状态，旧入口和模块不存在。战斗使用测试地图指定战斗格，未测真机。

### v0.43.0-alpha.213 — 2026-12-30

- 横屏小窗与横屏触摸设备采用 3.5% 安全区、16.5% 模块导航、80% 内容。适配排行榜、图鉴、战斗背包、卡包、抽奖、设置、任务、家园、爵位、邮件、好友、寄养、兑换、离线收益及名片编辑。按原模块实际分类切换，未增加示例物品或榜单。
- 移动端图鉴详情按关键词和数值压缩展示，不能完整体现复合条件。安装清单设为横屏，竖屏显示旋转图标。战斗、剧情、登录与弹窗未套用模块导航。
- 构建、数据导出、SEO 生成通过。Edge 内存数据库，844×390 和 800×360 游客页面检查，排行榜使用测试行，背包使用测试角色。未测真机及全部联网操作。

### v0.43.0-alpha.212 — 2026-12-30

- 精简三榜标签，去除菜单副标题、榜单说明和悬浮文案，以奖牌图标及数值展示殿堂大师成绩。保留个人名次与举报确认。
- 标准构建、导出、SEO 生成通过。隔离 Edge 源码页 844×390、1150×680 检查三榜切换、刷新及个人名次，使用内存测试数据，未测真机。

### v0.43.0-alpha.211 — 2026-12-30

- S1 黑潮入侵。主菜单排行榜改为冠军阶梯、训练家爵位、最高分三榜，包含前三领奖台、前百列表、个人名次、资料与举报。保留旧 completion 接口及冠军之路原有页面。
- 阶梯按账号段位、星数排序，殿堂大师先比较当前赛季去重冠军奖牌，再比较协议等级。爵位按等级及当前经验，最高分沿用历史 run_scores。零进度不列入对应榜。没有重置存档。服务端按存档修订号复用排行字段，首次读取需要遍历账号，未做大规模压测。
- 标准构建、导出、SEO 生成通过。node --test tools/test_server.cjs 隔离数据库 19/19 通过。Edge 源码页用内存库测试账号直接打开排行组件，验证三榜切换、刷新和个人排名，检查 844×390 与 1150×680；未测手机真机或生产环境。需同步更新服务端。

### v0.43.0-alpha.210 — 2026-12-29

- 放大主菜单标题，调整小屏横屏伙伴画布高度。菜单标题整体浮动，静止装饰路径，收紧粒子预算并回收离屏特效。短按精灵球联动左右邻字，长按保留整排联动。
- 构建、数据导出、SEO 生成通过。Edge 游客菜单验证 844×390、1280×720 和长按收服。独立菜单标题页 450×174 每 60 ms 模拟点按，5.1 秒内两版均收服 5 次，超过 25 ms 的帧间隔由 9 次降至 1 次。单机单次抽样，未测手机真机。

### v0.43.0-alpha.209 — 2026-12-29

- 游戏显示名统一为 poookmooon，同步三语界面、Web 应用清单及静态页面，保留原有存档标识。
- 将提供的 poookmooon_title_interactive_smooth.html 改编为 assets/title.html。启动页使用云景、动态加载条和点击入口，主菜单保留字母交互，隐藏演示控件并关闭模板音效。
- 构建、数据导出、SEO 生成通过。隔离 Edge 验证正式入口可进入登录页，源码游客主菜单在 1280×720 和 844×390 下显示正常，十个字母可定位，点击首字母点亮指示点。未验证手机真机。

### v0.43.0-alpha.208 — 2026-12-29

- 远征保留 localStorage 同步写入，失败后使用同源 IndexedDB 的账号隔离槽位。事务提交后才允许退出，读档时校验两处并比较时间。新增切后台保存，自动保存失败允许重试。
- storage-recovery.html 可在旧版游戏仍运行时另开标签页，按需备份历史伤害统计至 IndexedDB，校验后释放对应统计缓存。保留待上传统计、旧存档和结算记录。
- 构建、导出和 SEO 生成通过。存档单元测试 5/5。隔离账号 qa_expedition_save.cjs --quota-only 保存退出、重载续玩通过。隔离 Edge 实测填满 localStorage、两种存储均写入失败、刷新读取、账号隔离、清档和统计备份。未使用真实玩家数据。备用存储依赖浏览器允许 IndexedDB，强制结束进程可能中断未提交的保存。旧页面需先成功保存再刷新。

### v0.43.0-alpha.207 — 2026-12-29

- 队员技能按 80% 敏捷、50% 耐力结算。队长主副组折算不变。原基础冷却小于 1 秒、1 至不足 3 秒、3 秒及以上的技能分别增加 1、2、3 秒，覆盖 500、224、79 项。
- 745 个有伤害的技能在原基础倍率上乘 1.8，58 个纯增益技能仅调整冷却。保留原八类技能的初始基准取整和成长百分比，取消其升级后与实战修正后的整值上取整。技能面板、图鉴、小队、背包与训练预览的冷却秒数和倍率最多显示一位小数。旧远征检查点更新基础冷却和伤害成长字段。
- 构建、导出、SEO 通过。对照 .206 校验 803 个基础定义和 4818 个等级/进化状态的旧检查点恢复。隔离 Edge 源码页验证队员敏捷 0.8、耐力 0.5 和火花等四项技能详情。8000 本地构建 c8cbd1614a。
- 招募定向测试与两项伤害成长测试通过。敏捷、并行技能、炮台、平衡组合测试 21 通过、7 失败，失败项在 .206 隔离基线同样失败，涉及节拍器、冷却叠加、职业与属性羁绊、特性公式等。通用特性测试 54 通过、22 失败，数量与上版相同，未逐条比对。

### v0.43.0-alpha.206 — 2026-12-29

- 炮台开火间隔统一为 max(0.2 秒，基础间隔 / (1 + 35% × 射速升级次数 + 速射弹链 50% + 三蜜蜂 40%) / 二级召唤倍率)。通用炮台进化的射速提升也按一次 +35% 计算。保留未截断的基础间隔与加成，旧远征检查点按技能等级与进化状态恢复射速。实际发射时再次检查最短间隔。
- 构建、导出、SEO 生成通过。9 项炮台测试、2 项召唤羁绊测试与三蜜蜂组合测试通过。25 个技能共 150 个等级和进化状态与 .205 对比，伤害、冷却、数量和爆炸半径一致，旧状态恢复后的间隔与新实例一致。隔离 Edge 源码页确认封顶后装备弹链不降速，199 ms 未再次射击，201 ms 再次射击。8000 本地构建版本 32e2c18efb。
- 通用特性测试 54 项通过、22 项失败，与上版数量一致，未逐条比对。最短间隔限制每座炮台的齐射频率，不限制每轮的子弹数量。实际频率受模拟帧步长影响。

### v0.43.0-alpha.205 — 2026-12-29

- 饱腹替身、巨神哨台主收益换为伤害，第一副收益为数量上限，保留第二副收益。通用炮台 4 级获得爆炸半径 +40 和容量 +1，5 级伤害 +40%。旧远征检查点按等级与进化状态适配。
- 未改变伤害结算与射速公式。射速按间隔连乘，速射弹链单独附加 0.08 秒下限。实测终极蜂巢哨台在二级召唤下，装备前后间隔分别为 0.04271484375 秒和 0.08 秒，存在负收益。重型炮管与升级基础增伤加算，二级召唤炮台伤害和一级职业最终增伤分别乘算。
- 7 项炮台测试通过。隔离 Edge 源码页实测两项生得技能与通用替身逐级升级、进化和开场射击。构建、数据导出与 SEO 生成通过。通用特性测试 54 项通过、22 项失败，涉及多重鳞片、账号持久化及联机等，未逐项比对。

### v0.43.0-alpha.204 — 2026-12-28

- 开场与回收时在可视区域随机挑选炮台位置，检查边界、障碍和其他炮台的距离。空间紧张时优先选择采样中间距最大的有效位置，若所有采样均无效则回退视野中心。
- 引入 Pixel Search 的 6 张地雷素材，来源见 assets/mines/NOTICE.md。地雷、普通炮台和强化炮台按技能属性缓存 18 色像素贴图，强化态增加金环。
- 召唤一级持续时间加成替换为索敌范围，沿用原层数曲线，0/400/800 层为 +30%/+60%/+90%。影响炮台锁定、地雷投放自动寻敌和落地触发，不扩大爆炸半径。炮台子弹寿命不足以覆盖强化射程时按射程补足。保留数量加成和二级效果。
- 6 项炮台与地雷测试及 3 项召唤羁绊测试通过，未跑完整回归。隔离 Edge 源码页验证六座炮台分散部署与三组各 18 种渲染。构建、导出、SEO 生成通过，8000 本地服务返回新构建和地雷素材。未验证公网联机。

### v0.43.0-alpha.203 — 2026-12-28

- 25 个 turret 技能开战首帧按容量常驻部署，施法按所属角色及技能编号逐座累积强化轮数。多目标及散射整轮强化，无目标不消耗。矩形场地按长边一半判断回收，圆形按半径，无边界按视口长边一半。施法时只重放超距炮台，保留射击计时和强化轮数。
- 爆破弹在首次触敌或普通弹飞行寿命终点爆炸，基础半径 80，伤害 500%，不叠加直击。实体障碍仍可阻挡。持续时间升级换成半径 +40，旧远征存档按技能等级和进化状态恢复。独立 Z 招式演出不变。
- 图鉴、详情、公告同步更新。普通和强化贴图取自 Pixel Search 739688、739690，来源见 assets/turrets/NOTICE.md。
- 构建、数据导出、SEO 生成通过。tools/test_turrets.cjs 4/4 通过。隔离 Edge 本地源码页验证双炮台开场、施法前后两种贴图、升级半径 120、命中移除。未验证公网联机。通用特性测试通过 53 项、失败 23 项，火焰之躯单独复测通过，其余失败未逐项对比。英文静态技能页部分进化说明沿用西语。

### v0.43.0-alpha.202 — 2026-12-28

- 为 508 组队长特性配置定位和技能标签，按技能映射职业羁绊。标签用于检索，不改变战斗、羁绊计数或生得技能。新特性需同步维护标签。
- 图鉴支持点击标签、分类筛选、检索特性名称与说明、以空格组合关键词和 # 编号精确搜索。全文搜索可能匹配说明中提及的条件，标签筛选只匹配已配置的分类。
- 构建、数据导出、SEO 生成通过。新增标签测试 3/3 通过。隔离 Edge 横屏验证图鉴 966 只、区域打击 54 只、晴天与陨石组合 7 只、战后成长 19 只、标签清空与编号搜索。标准构建游客页检索蜂蜜返回 415、416。
- tools/test_abilities.cjs 通过 54 项，失败 22 项，涉及多重鳞片、调试奖励、账号持久化、联机特性等。本次未逐项核对基线或修复。

### v0.43.0-alpha.201 — 2026-12-28

- 队员按实际出战槽位向统一减伤倍率池加算。2 号位 +25%，每后移一位再加 5 个百分点，9 号位起 +60%。空位不压缩，队长、候补不享受。详情展示该项。仅有此项时，伤害除以 1.25 至 1.60。
- 生得技能按固定表与职业分组核对，966 个形态中区域打击 42 个，涉及 25 个技能 ID，详见[名录](AREA_INNATE_ALPHA_201.md)。
- 新增 10 件唯一道具和原创像素图标。近战及冲刺共用破阵胸甲（开场护盾 45%，12 秒）、格挡绑带（出招后减伤倍率 +45%，2 秒）、止血纱布（命中治疗 8，间隔 1 秒）、背水护符（半血以下减伤倍率 +60%）、回春药囊（受伤存活且不足 35% 生命时恢复 20%，每场一次）。
- 炮台新增贯甲钻头（穿透 +2）、破片弹帽（首次伤害向 65 码内至多 4 个其他敌人溅射 40%）。地雷新增感应绊线（触发半径 +24 码，超时全额伤害）、碎星雷壳（55 码外圈造成 60% 伤害）。集群瞄镜为两类共用，目标 100 码内另有至少 2 个敌人时增伤 +50%。
- 标准构建、导出、SEO 通过，图鉴共 274 件道具。唯一道具和职业羁绊等专项 11 项通过，覆盖换位、空位、治疗间隔、护盾、地雷分区命中及穿透弹单次溅射。隔离浏览器验证队员受到 10 点纯伤时，2、3、9、10 号位依次损失 8、7.6923、6.25、6.25 点生命，10 件道具均可获取，队员开场护盾为 45%。未进行整局生存率或群伤基准测试。

### v0.43.0-alpha.200 — 2026-12-28

- 将原技能商店直接关联的 10 组队长特性改为远征战后被动。天秤偶一组原本仅移除购招代价，本版也给予精英路线成长。通用消费特性和未接入旧柜台的设计不改。
- 胜利结算时按家族累计，不要求连胜。每场最多随机升级队长一个未进化且未满级的招式 1 级，最高 5 级。超额只保留不足一次的余数。全满时保留一次，之后有合格技能的胜场自动兑现。额外生命和蜂蜜不因满级而丢失。进度随本局存档，旧档从零开始。
- 特性卡与战后结算显示条件及进度，结算列出技能名与新等级。以下等级为结算时训练家等级。

| 家族根编号 | 解锁等级 | 达标条件与额外收益 |
| --- | --- | --- |
| 280 | 1 | 队长携带至少 2 个技能获胜 3 次 |
| 311 | 1 | 队长携带电系或辅助技能获胜 2 次 |
| 316 | 1 | 胜场累计击杀 60 只，另加全队最大生命 3，训练家 3 级起改为 5 |
| 343 | 1 | 精英或首领战合计胜利 2 次 |
| 351 | 5 | 经历天气的战斗获胜 1 次 |
| 352 | 1 | 开战时金币低于 10 的胜场累计 2 次 |
| 415 | 5 | 胜场采集 6 滴蜂蜜，额外给予 1 滴，仍受单场 10 滴上限约束 |
| 494 | 5 | 全歼胜利 2 次 |
| 509 | 1 | 胜场累计偷取 6 金币 |
| 568 | 5 | 胜场累计收集 10 份废料 |

- 构建、导出、SEO 及 4 项专项测试通过，覆盖全部家族、门槛、重复结算、进度序列化、满级保留和旧商店禁用。隔离浏览器验证溶食兽两战累计 60 击杀，详情及结算进度一致，撞击升至 2 级且全队最大生命 +5。通用特性测试 54 通过、22 失败，未逐项归因。

### v0.43.0-alpha.199 — 2026-12-28

- 手机小队候补卡按内容高度排版，固定头像，名称与星级分行，候补区可滚动。神秘的蛋购买卡按视口缩小蛋图标，1 至 3 颗均单行显示。
- 关闭小队时恢复 training 阶段，复用已有修炼草稿和使用状态。保留命运换招、技能修炼和专精。
- 移除队长专属招式交易柜台、货架生成、买招、付费升级、出售、吞食和相应交易回调。旧档技能保留，旧货架失效。招募、道具、许愿、黑珍珠及其他结算保留。保留特性设计原文，在特性页标明交易效果停用，未替换失效收益。

- 标准构建、导出、SEO 通过。隔离浏览器验证 4 种手机视口的候补布局、横屏蛋卡、连续 3 次关闭小队后换招草稿一致及旧货架不可交易。未使用实体手机。第三至第五世代队长测试 22 通过、4 失败（上一版均可复现），其中交易及相邻机制专项 5 项通过。通用特性测试 53 通过、23 失败，未逐项比对。

#### 技能商店关联队长特性

下表按进化家族和共享特性归类。每行仅列涉及技能商店的部分，其他能力仍按原规则生效。

| 宝可梦 | 特性 | 受影响部分 |
| --- | --- | --- |
| 拉鲁拉丝、奇鲁莉安、沙奈朵、艾路雷朵 | 心灵感应商机推演 | 柜台升级半价和出售全额返款，修炼候选加成保留 |
| 正电拍拍、负电拍拍 | 正负串联天使投资 | 购招返现 |
| 溶食兽、吞食兽 | 大胃王废品回收 | 吞食已购招式、退款和对应生命成长 |
| 天秤偶、念力土偶 | 古代遗迹考古淘金 | 购招价格 +20% 的代价消失 |
| 飘浮泡泡 | 气象研究所科研基金 | 天气战后的柜台免费升级 |
| 变隐龙 | 变色迷宫商铺大掌柜 | 额外技能货架及购招折扣 |
| 三蜜蜂、蜂女王 | 甜蜜工蜂三重军令分红 | 购招赠蜜 |
| 比克提尼 | 胜利之星必胜金榜 | 柜台升级半价 |
| 扒手猫、酷豹 | 恶作剧顺手牵羊神偷 | 购招免单 |
| 破破袋、灰尘山 | 恶臭吞食战地废品回收 | 出售招式全额退款 |

通用消费特性仍可作用于符合条件的其他商品或消费。

| 宝可梦 | 特性 | 关联机制 |
| --- | --- | --- |
| 跳跳猪、噗噗猪 | 黑珍珠财富抵押高利贷 | 借款支付 |
| 爱心鱼 | 心之鳞片千额代金券 | 鳞片抵扣与触发升级 |
| 基拉祈 | 天恩千年彗星许愿签 | 首批货架免单预算，独立许愿升招保留 |
| 霏欧纳、玛纳霏 | 沧海王子心灵互换打捞 | 全店折扣和鳞片 |
| 阿尔宙斯 | 创世石板制裁光砾 | 一次性免单券 |
| 探探鼠、步哨鼠 | 锐利目光哨兵搜寻 | 全店折扣 |
| 齿轮儿、齿轮组、齿轮怪 | 工业齿轮流水线 | 商品折扣 |
| 美洛耶塔 | 天籁巡演票房 | 刷新与消费返现 |

第一、二世代设计原文另有穿山鼠、穿山王（裂地坚爪，招式限制）、梦幻（万物始源，全招式池）、图图犬（写生杰作，刷新金色技能选项）。这三组没有接入原交易柜台，未改其战斗或修炼逻辑。

### v0.43.0-alpha.198 — 2026-12-27

- 技能类型果实按同类累加后独立相乘。属性果实保留在 C7，辅助果实继续放大辅助效果，羁绊衍生直接伤害不吃技能类型果实。
- 远征卡包新增宝箱扩选，开局快照最多 2 层。从第 2 轮起每层增加 1 个战利品宝箱候选，保留原掉落，额外候选沿用幸运与解锁规则，排除重复和待开箱唯一道具。每箱可领取 1 件或遗弃，候选不足时按实际数量展示。命运宝箱不变。
- 构建、导出、SEO 和 4 项专项测试通过。隔离浏览器实测伤害 200 → 210 → 252，两层权限三选一，第三件入包并记入战利品。战斗表现与伤害分区测试 16 通过、4 失败，上一版同样失败。特性测试本次 54 通过、22 失败，上一版 53 通过、23 失败，失败项均有基线记录，火焰之躯用例结果波动。

### v0.43.0-alpha.197 — 2026-12-24

- 修正 alpha.196 八类招式加强产生的小数。基础威力、升级加伤百分比和结算后的技能威力向上取整，详情预览与实际出招使用相同值。取整后的 B1 基础与升级追踪继续用于加算，避免将升级误计入独立乘区。
- 511 个招式共 2,555 个等级威力核对为整数且不低于前版，PP、冷却、数量、范围与其他参数一致。水炮基础威力 35，首级伤害提升 57%，5 级威力 80，本地浏览器预览与实际结算一致。
- 标准构建、数据导出、SEO 通过。倍率和加算追踪测试通过，联合区域与绽放测试为 7 通过、4 个历史失败，用例与 alpha.196 相同。未重跑完整对单 DPS 基准。

### v0.43.0-alpha.196 — 2026-12-24

- 仅加强八类招式的基础伤害与正向升级伤害成长。近战 1.05／1.08／1.12，冲刺 1.07／1.12／1.18，能量柱 1.18／1.25／1.40，连锁 1.08／1.16／1.24，场地残留 1.08／1.13／1.20，定点绽放 1.35／1.55／1.85，扩散光环 1.25／1.45／1.75，地雷 1.08／1.15／1.25。三个系数分别用于基础伤害、2～3 级伤害增量、4～5 级伤害增量。公开与生得技能统一生效，超武额外倍率、PP、命中次数和其他参数沿用原规则。
- 比对 803 个招式逐级数值，511 个命中加强范围，其他机制字段一致。不限 PP 单靶基准 1,577 项逐条匹配方案试算。本地浏览器核对招式升级文案、详情面板和实际数值，新增倍率测试、构建、数据导出和 SEO 通过。
- 五组扩展回归 14 项通过，24 项历史失败与 alpha.195 用例一致。两项绽放伤害断言已按新数值更新，其旧冷却和范围断言仍失败。未进行多目标实战平衡性测试。

### v0.43.0-alpha.195 — 2026-12-24

- 五品队员的羁绊层数型双攻、双防、全属性三类特性，开战时分享自身结算后的物攻、特攻、物防、特防和最大生命的 30%。仅对开战时其他已出战且存活的非神兽队员生效。分享值加在接收者各乘区之后，先读取所有来源面板再同时应用，持续 999 秒或至战斗结算。
- [单体 DPS 基准](SINGLE_TARGET_DPS_ALPHA_195.md) 覆盖 1,577 个形态与星级组合，分别使用正常 PP 和不限 PP 两组 30 秒模拟，按品质列出样本数及中位数。场景为固定单靶，无羁绊、道具和状态跳伤，数据不代表实战追击、多目标和长期战斗。
- 本地隔离浏览器验证两名分享者的快照叠加、排除队长及神兽、到期回收。通过标准构建、数据导出、SEO 生成与新增分享测试，复跑正常 PP 基准与报告源数据逐行一致。队员特性、战斗面板及能力测试合计 83 项通过，25 项历史失败与 alpha.194 对照一致。

### v0.43.0-alpha.194 — 2026-12-24

- **技能类成长果实基础效果翻倍**（[js/systems/expedition-growth.js](js/systems/expedition-growth.js)、[js/data/expedition-cards.js](js/data/expedition-cards.js)）：
  - 全部 9 种技能类果实（`projectile`、`melee`、`beam`、`chain`、`area`、`bloom`、`orbit`、`summon`、`buff`）的基础效果由 `1%` 提升至 `2%`（继续按果实品质倍率 `×1 / ×1.2 / ×2 / ×3 / ×5` 放大），同步更新 `damageFactor`、`buffFactor`、选果卡片文案、结算 `summary().skills` 与卡包/备战描述。
- **职业羁绊 1 级新增独立最终伤害乘区与无视 40% 属性抵抗**（[config/economy_config.json](config/economy_config.json)、[js/systems/squad-bonds.js](js/systems/squad-bonds.js)、[js/entities/enemy.js](js/entities/enemy.js)、[js/systems/combat.js](js/systems/combat.js)、[AGENTS.md](AGENTS.md)）：
  - 除 `buff`（辅助）外的全部 8 个职业羁绊（投射物、近战、能量柱、连锁、区域打击、绽放、环绕、召唤）在激活 1 级羁绊后新增两条效果：
    1. **独立羁绊最终伤害乘区**：`tier1FinalDamage = [0.3, 0.6, 1.0]`（沿用 `[0, 400, 800]` 层三段插值与 800 层后 25% 斜率），在 `Enemy.prototype.hurt` 中作为独立乘区累乘（不与基础增伤加算池合并）。
    2. **无视 40% 属性抵抗**：`tier1ResistIgnore = 0.4`，在 `Combat.typeK` 中对 `0 < k < 1` 的属性克制倍率按 `1 - (1 - k) × (1 - 0.4)` 结算（例如 `0.5 → 0.7`、`0.25 → 0.55`、`0.3 → 0.58`；中立与克制不变）。
  - 同步更新小队职业羁绊卡片与羁绊图鉴（`tiersFor`、`describeAt`）的三语文案与叠层数值高亮，并更新 `AGENTS.md` 最终伤害乘区公式记录。
- **验证**：
  - 新增并运行单元测试 `node --test tools/test_skill_fruits_class_bonds.cjs tools/test_fate_events.cjs tools/test_champion_road.cjs tools/test_server.cjs`，全部通过。
  - 完整构建 `node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 并重启本地服务冒烟确认。

### v0.43.0-alpha.193 — 2026-12-24

- **无极汰那免疫黑雾扣血**（[js/systems/expedition.js](js/systems/expedition.js)）：
  - 在黑潮狂躁每秒 2% 静默掉血结算中排除 `e.eternatus`，确保无极汰那 BOSS 在「直面黑潮」「第 60 天双 BOSS」与「共抗黑潮」战斗中不受黑雾扣血影响。
- **命运事件池重配与 6 个全新命运子事件**（[js/systems/fate-events.js](js/systems/fate-events.js)、[js/systems/expedition-rules.js](js/systems/expedition-rules.js)、[config/economy_config.json](config/economy_config.json)、[js/systems/expedition.js](js/systems/expedition.js)、[js/systems/expedition-growth.js](js/systems/expedition-growth.js)、[js/systems/squad.js](js/systems/squad.js)、[js/ui/squad-ui.js](js/ui/squad-ui.js)、[js/entities/enemy.js](js/entities/enemy.js)、[js/entities/player.js](js/entities/player.js)、[js/systems/combat.js](js/systems/combat.js)、[js/systems/expedition-save.js](js/systems/expedition-save.js)、[js/game.js](js/game.js)、[css/expedition.css](css/expedition.css)、[dev.html](dev.html)）：
  - 现有 8 个命运子事件权重统一设为 `128`，保持触发后权重折半（`×0.5`）；「招式联结」（`fate-link`）增加前置条件：仅当队长拥有至少 2 个技能时才进入抽取池。
  - **发现宝藏！**（`fate-treasure`，权 `128`）：开启宝箱随机获得 1 个特殊道具；若编队中存在爱冒险的宝可梦则额外再获 1 个道具。
  - **以物易物**（`fate-barter`，权 `128`）：仅当玩家持有非无限特殊道具（`def.infinite === false`）时出现，可选 1 件置换为不同的随机特殊道具。
  - **发现树果庄园！**（`fate-berry-manor`，权 `64`）：从全树果池（包含开战前未启用或未解锁的果子）随机生成 6 张树果卡片，依次点击食用后出现「再来一批！」，费用按 `10 / 20 / 30 / ... G` 递增。
  - **树果种植活动**（`fate-berry-plant`，权 `64`）：支付 `5G` 后从 7 种果树中三选一种植到当前周期战场（切周期重置），每场战斗首次靠近触发一次：樱子果树（全员技能增伤 +50% 基础乘区 20s）、零余果树（全员减伤倍率 +50% 20s）、桃桃果树（全员每秒回血 +40 20s）、莓莓果树（全员暴击率 +50% 20s）、利木果树（立即恢复全队 50% 最大生命）、柿仔果树（全员敏捷基础乘区 +50% 20s）、木子果树（全队无敌 5s）。
  - **神秘的蛋**（`fate-mystery-egg`，权 `64`）：花费 `10G / 20G / 30G` 购买 1 / 2 / 3 颗占用候补席槽位的神秘蛋（放生返还 `5G`）；每颗随机 `10–30` 天孵化，到期弹出独立孵化动画窗；结果分布为 `25%` 1★ 随机、`35%` 1★ 队伍已有、`25%` 2★ 随机、`10%` 3★ 随机、`5%` 1★ 随机**超凡宝可梦**（战斗中带旋转彩虹光晕与星点特效、小队卡片带彩虹描边与 `✦ 超凡` 徽章，从等级获得的属性成长翻倍，合成升星继承超凡标记）。同时开放命运及非战斗事件阶段进入小队编辑/放生。
  - **趣味竞赛**（`fate-contest`，权 `64`）：三选一（「格斗大赛」/「赛跑大赛」/「选美大赛」）并支付 `10G` 入场费后选择 1 只宝可梦参赛；`30%` 直接获胜，否则有优势 `50%` / 无优势 `10%` 获胜；胜出得 `20–30G` + 1 随机道具，落败返还 3 颗随机树果。
- **胜利文案与 UI 文案精简原则**（[AGENTS.md](AGENTS.md)、[js/systems/expedition.js](js/systems/expedition.js)、[js/ui/expedition-loot-ui.js](js/ui/expedition-loot-ui.js)、[js/ui/squad-ui.js](js/ui/squad-ui.js)）：
  - 战斗胜利横幅与战利品面板中的「全灭敌人」「全歼敌人」统一调整为「出征成功」。
  - 在 `AGENTS.md` 固化「UI 文案精简原则」，并裁剪远征休整、小队、日程及新命运事件中的冗余解释性副标题与提示段。
- **验证**：
  - 新增并运行单元测试 `node --test tools/test_fate_events.cjs tools/test_champion_road.cjs tools/test_server.cjs`，全部通过。
  - 通过隔离无头 Edge 端到端验证全部 6 个新命运事件、候补席神秘蛋放生 `+5G`、独立孵化动画窗、超凡卡片/光晕、战场果树渲染与无极汰那在黑潮黑雾中血量 `17747 -> 17747` 零扣血，0 页内报错。
  - 完整构建 `node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 并重启本地服务冒烟确认。

### v0.43.0-alpha.192 — 2026-12-24

- **冠军之路黑潮追逐节奏与翻盘上限平衡**（[js/systems/champion-road.js](js/systems/champion-road.js)、[js/ui/champion-road-ui.js](js/ui/champion-road-ui.js)、[tools/test_champion_road.cjs](tools/test_champion_road.cjs)、[js/data/changelog.js](js/data/changelog.js)、[js/data/lang-zh.js](js/data/lang-zh.js)）：
  - 调整玩家战斗移动区间：`COMBAT_CLEAR_MIN_MOVE = 20`（压线清场保底 1 格）、`COMBAT_MAX_MOVE = 160`（剩余时间 `≥ 65%` 满额 8 格，超时仍为 `0`）；非战斗日保持 `NON_COMBAT_MOVE = 100`（5 格）。
  - 调整黑潮三周期速度：`TIDE_SPEEDS` 由 `[90, 110, 180]` 调整为 `[100, 140, 150]`（第 2 天起前进），使第一周期顺畅发育可轻松领先 ~20 格、即便有 3 场压线清场亦仅临近被追；第二周期清图偏慢则在中期（约第 29 天）被反超，清图较快则周期末被追至身前约 5 格；第三周期非极速清图将很快被反超，持续极速清图方可极限领跑。
  - 新增黑潮最大领先上限 `MAX_TIDE_LEAD = 160`（8 格），防止被无限甩开导致放弃抵抗，阵容成型后连续极速清图（`+160` vs `140/150`）仍可正面追回摆脱黑潮。
- **验证**：
  - `node --test tools/test_champion_road.cjs tools/test_server.cjs` 22/22 全部通过。
  - 完整构建 `node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 并重启本地服务生效。

### v0.43.0-alpha.191 — 2026-12-23

- **冠军之路黑潮追击节奏调整**（[js/systems/champion-road.js](js/systems/champion-road.js)、[js/ui/champion-road-ui.js](js/ui/champion-road-ui.js)、[tools/test_champion_road.cjs](tools/test_champion_road.cjs)、[js/data/changelog.js](js/data/changelog.js)、[js/data/lang-zh.js](js/data/lang-zh.js)）：
  - `TIDE_START_DAY` 从第 `3` 天调整为第 `2` 天（第 1 天自由推进，第 2 天起黑潮开始移动）。
  - `TIDE_SPEEDS` 三个周期速度由 `[50, 70, 80]` 调整为 `[90, 110, 180]` 单位/天，并同步更新准备页规则说明文案与进度条提示。
- **验证**：
  - `node --test tools/test_champion_road.cjs tools/test_server.cjs` 22/22 全部通过。
  - 完整构建 `node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 并重启本地服务生效。

### v0.43.0-alpha.190 — 2026-12-23

- **怪物抗性减免新增 10% 保底机制**（[js/entities/enemy.js](js/entities/enemy.js)、[tools/test_enemy_defense.cjs](tools/test_enemy_defense.cjs)、[js/data/changelog.js](js/data/changelog.js)、[js/data/lang-zh.js](js/data/lang-zh.js)）：
  - 在 `Enemy.prototype.mitigateDamage` 中，先结算减伤率得到 `afterDr = amount × (1 - effectiveDr)`，再结算固定抗性时由 `Math.max(1, afterDr - res)` 调整为 `Math.max(1, afterDr * 0.1, afterDr - res)`，确保经抗性减免后的伤害最低保留减伤后伤害的 `10%`（例如原始伤害 `100`、减伤 `60%`、抗性 `50`：`afterDr = 40`，保底造成 `40 × 0.1 = 4` 点伤害）。
- **验证**：
  - `node --test tools/test_enemy_defense.cjs tools/test_monster_level.cjs` 全部通过（含 `100 / 60% DR / 50 Res -> 4`、部分超限 `100 / 0% DR / 95 Res -> 10` 及极小伤害保底 `1` 用例）。
  - 完整构建 `node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 通过。

### v0.43.0-alpha.189 — 2026-12-23

- **大幅下调单次事件基础分并同步重校战利品得分**（[js/systems/difficulty.js](js/systems/difficulty.js)、[js/data/changelog.js](js/data/changelog.js)、[js/data/lang-zh.js](js/data/lang-zh.js)）：
  - 将 `G.Difficulty.score` 中的单次事件基础分由 `450` 下调至 `25`（60 天约 `1,500` 基础分，占比由 ~55% 降至 ~15%），使战斗击败 + 速清合计占比回到 ~52%–55%。
  - 同步按比例重校 `computeLootScore(captainLevel, specialItems)`：队长等级 `lv × 50`，特殊道具改为首领 `180` / 唯一与羁绊 `85` / 常规 `65`，保持 60 天常规局战利品分稳定在约 ~30% 占比。
- **验证**：
  - `node --test tools/test_champion_road.cjs tools/test_server.cjs` 22/22 全部通过（含 60 天局战利品分占比 24%–36% 区间校验）。
  - 完整执行 `node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 并重启本地服务生效。

### v0.43.0-alpha.188 — 2026-12-23

- **开发者调试面板新增联盟段位调整功能**（[js/ui/developer.js](js/ui/developer.js)、[server/server.cjs](server/server.cjs)、[tools/test_champion_road.cjs](tools/test_champion_road.cjs)）：
  - 在 F2 开发者调试面板中新增「联盟段位调整」区块，实时显示当前联盟段位与星数／冠军之路阶数，提供目标段位下拉选择（`R1–R8`）与三个快捷操作：**「提升 1 段」**（未满 R8 时晋升至下一段位，满 R8 后递增冠军之路阶数至 P20）、**「+1 星」** 与 **「设为所选段位」**，自动同步发放段位奖励并刷新主菜单、徽章与远征准备页。
  - 在非生产环境下新增 `/api/dev/set-league-rank` 调试接口（生产环境返回 `404`），确保本地登录账号调整段位后与 SQLite 存档一致，不因同步回滚。
  - 标准生产构建保持剔除 `js/ui/developer.js` 与 `/dev.html`。
- **验证**：
  - `node --test tools/test_champion_road.cjs tools/test_server.cjs` 全部通过（含 `/api/dev/set-league-rank` 的 `set / star / up` 用例）。
  - 无头 Edge 验证 `/dev.html` 开启 F2 调试面板后点击「提升 1 段」「+1 星」「设为所选段位」，段位徽章与奖励实时更新且 0 页面报错。

### v0.43.0-alpha.187 — 2026-12-23

- **远征开局流程重做与对局锁定**（[js/systems/expedition.js](js/systems/expedition.js)、[js/systems/expedition-save.js](js/systems/expedition-save.js)、[js/game.js](js/game.js)、[css/expedition.css](css/expedition.css)）：
  - 移除准备界面中的「生成本局世代」预抽按钮，配置完成后直接点击「开始游戏」立即开启并锁定对局（写入 `gen-roll` 检查点，不可退回重随，退出即视为结束本局）。
  - 新增三格世代滚动轮盘界面（`showGenRoll`），抽取「队长所属世代 + 2 个随机世代」后原底部主按钮切换为「开始出征」进入日程表。
  - 若已有未结束的远征存档，点击「开始游戏」时弹出确认提示，确认后调用 `G.ExpeditionSave.abandonSavedRun()` 与 `/api/run/abandon` 立即结束旧对局并开启新局。
- **计分规则重构（移除生存分，新增速清分与战利品分）**（[js/systems/difficulty.js](js/systems/difficulty.js)、[js/game.js](js/game.js)、[js/ui/run-ui.js](js/ui/run-ui.js)、[server/server.cjs](server/server.cjs)）：
  - 移除 `survival` 时间生存分（`survival = 0`）；首领击杀得分调整为 `100`（小怪 `1` / 精英 `5` / 首领 `100` / 裂隙 `120`）。
  - 新增 `speedClear` 速清分：单场战斗全歼清场后按剩余时间发放 `0–1×` 本场清怪分（首领战 `0–2×`，剩余时间 `≥ 50%` 封顶）。
  - 新增 `loot` 战利品分（`computeLootScore(captainLevel, items)`）：队长等级 `lv × 220` + 持有特殊道具（首领道具 `850` / 唯一与羁绊道具 `420` / 常规道具 `320`），常规 60 天局占比约 30%；结算界面 `#scr-over` 更新为「击败 / 速清 / 事件 / 战利品」四段堆叠比例条，后端 `checkRun` 同步支持新计数并兼容旧载荷。
- **冠军之路系统与黑潮／无极汰那终局玩法**（[js/systems/champion-road.js](js/systems/champion-road.js)、[js/ui/champion-road-ui.js](js/ui/champion-road-ui.js)、[js/systems/expedition.js](js/systems/expedition.js)、[js/entities/enemy.js](js/entities/enemy.js)、[js/net/server-client.js](js/net/server-client.js)、[js/systems/save-sync.js](js/systems/save-sync.js)、[js/ui/developer.js](js/ui/developer.js)、[server/store.cjs](server/store.cjs)、[server/domain.cjs](server/domain.cjs)、[server/server.cjs](server/server.cjs)、[tools/champion_road_admin.cjs](tools/champion_road_admin.cjs)、[tools/test_champion_road.cjs](tools/test_champion_road.cjs)）：
  - **后端总开关与管理员工具**：在 SQLite 新增 `server_config` 与 `champion_road_medals` 表，默认关闭（`champion_road_enabled = 0`，未开启前所有客户端不显示入口），可通过 `CHAMPION_ROAD_ENABLED=1`、`/api/admin/champion-road` 或 `node tools/champion_road_admin.cjs enable|disable|season <id>` 控制；`/api/config`、`/health` 与 `/session` 同步状态至客户端。
  - **准备页独立页签、赛季冠军阵容与荣誉殿堂**：晋升 `R8 殿堂大师` 且总开关开启后显示独立「冠军之路」页签（黑曜紫绯主题，以规则说明卡替代难度卡，锁定 N8）；通关后为队长所属进化家族颁发本赛季冠军勋章并计入荣誉殿堂，同赛季禁止重复作为队长出战；新增荣誉殿堂弹窗（个人阶按本赛季勋章数排行，家族阶保留占位页）。
  - **黑潮追击与狂躁环境**：前 2 天自由推进，第 3 天起黑潮以 `50 / 70 / 80` 单位/天（按周期递增）追击，非战斗日玩家 `+100`（每 20 单位 1 格），战斗日按剩余时间 `0–120`（`≥ 65%` 满额，超时 `0`）；日程表顶部展示独立黑潮进度条。被超越后战场覆盖轻量预烘焙黑雾，怪物进入狂躁（伤害 `+50/100/150%`、移速 `+10/30/50%`、每秒静默流失 `2%` 当前生命且对首领生效），战后地面经验直接归入队长且额外获得 `5/10/15%` 随机道具掉落。
  - **休整「直面黑潮」、第 60 天双首领与第 61 天「共抗黑潮」**：黑潮状态下休整三卡并排新增「直面黑潮」90 秒特殊首领战（巨型固定无极汰那，`+400%` 体型、远程弹幕、2× 周期首领攻血、`+30%` 减伤、`+30` 抗性、每 10 秒召唤 `5/8/10...` 波次；击败后黑潮消散，超时扣 3 点训练家生命、本日不前进并保留血量比例且每日回血 `1%`）。第 60 天若仍处黑潮则开启 180 秒阿尔宙斯 + 无极汰那双首领战（阿尔宙斯存活时无极汰那锁血最低 `5%`）；若未处黑潮且尚未击败无极汰那，通关第 60 天后解锁第 61 天「共抗黑潮」180 秒终局战（四角圣柱每 20 秒赐福其一，停留 2 秒全队满血并在 5 秒后降下 5 道圣光柱各造成 5% 最大生命伤害并击破生得护盾），并实现无极汰那由内而外放射光柱接全屏白屏渐隐的击败演出。
- **验证**：
  - 单元测试：`node --test tools/test_champion_road.cjs tools/test_server.cjs` 全部 `22/22` 通过（覆盖新计分与 ~30% 战利品占比、总开关默认关闭与管理员切换、R8 门禁与赛季家族锁定、黑潮与无极汰那数值状态机、荣誉殿堂排行与跨赛季重置、全套服务端回归用例）。
  - 无头 Edge 9 场景端到端视觉与功能验证：总开关关闭态准备页、开局世代轮盘与未结束对局确认弹窗、冠军之路准备页（黑曜紫绯横幅与规则卡 + 锁定家族）、荣誉殿堂弹窗、日程表黑潮进度条、休整三卡「直面黑潮」、巨型无极汰那实机战斗与黑雾、第 61 天「共抗黑潮」四角圣柱 + 白光击败演出、新四段得分结算页，均 0 页面报错。
  - 完整构建与生产冒烟：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 与生产入口验证通过。

### v0.43.0-alpha.186 — 2026-12-23

- **远征结束结算界面全面升级：完整局内构筑档案与图形化数据呈现**（[js/systems/expedition-growth.js](js/systems/expedition-growth.js)、[js/systems/expedition-damage.js](js/systems/expedition-damage.js)、[js/game.js](js/game.js)、[dev.html](dev.html)、[js/ui/run-ui.js](js/ui/run-ui.js)、[css/expedition.css](css/expedition.css)）：
  - **局内成长快照与果实稀有度记录**：
    - `G.ExpeditionGrowth` 在选果时向 `run.fruitBonuses` 记录选择总次数 `picks` 与 5 档品质计数 `rarities`（随存档检查点自动持久化），新增 `G.ExpeditionGrowth.summary(pl)` 导出基础属性果、暴击／爆伤果、属性／技能／站位果及品质分布汇总。
    - `G.ExpeditionDamage` 新增 `actorDamage(p)` 精确返回单名单位整局伤害；`G.Game.endRun()` 在结算前构建不可变 `build` 快照，完整捕获出战／备战阵容（星级、品质、DP、招式、单人伤害）、已激活特殊／属性／职业羁绊、持有特殊道具、训练家潜能与神眷选择，以及全部果实成长。
  - **图形化数据与构筑档案展示（`#scr-over`）**：
    - **顶部图形化总览条（`#over-hero`）**：包含远征天数 SVG 进度圆环（含 C1–C3 / 无尽周期节点、训练家生命条与耗时／战斗数）、冒险得分 SVG 堆叠比例条（击败／生存／事件三色构成与倍率／新纪录徽章），以及击败数／首领／宝可币／总伤害四宫格。
    - **最终阵容与激活羁绊（`#over-squad`）**：含阵容属性占比彩带、出战单位卡片网格（立绘、品质色顶边、星级、DP、招式、伤害占比微缩条与最高伤害 `MVP` 标识）、备战仓库条及特殊／属性／职业羁绊胶囊栏。
    - **伤害分布环形图与互动成长面板**：左栏在 `#over-damage` 之上新增 SVG 环形占比图与 Top 5 图例；右栏分块展示「本局潜能（含神眷时刻）」「局内果实成长（7 项属性水平柱状图 + 属性／技能／站位果胶囊 + 五档品质分布堆叠条）」与「本局持有道具（图标陈列格 + 点击／悬停详情预览栏）」。非远征模式与旧单测自动回退至原 `#over-stats` 统计网格。
- **验证**：
  - 无头 Edge 视觉巡检（桌面 `1280×800` 上/中/下屏 + 手机竖屏 `390×844`）覆盖 6 出战 + 2 备战、三类激活羁绊、5 潜能 + 神眷、7 项果实柱状条 + 品质分布、交互道具预览及 SVG 进度环 / 伤害甜甜圈：`overflowX: 0`，滚动区与底栏间距 ≥ 10px，0 页面报错。
  - 单元测试：`node --test tools/test_fish_quips.cjs` 中 `showOver` 结算 DOM 与文案测试及 `tools/test_bloom_perf.cjs` 全部通过。
  - 完整构建产物：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 与生产构建冒烟验证全部通过。

### v0.43.0-alpha.185 — 2026-12-23

- **局内界面统一升级为深色半透明玻璃风格（保留主菜单与顶栏）**（[dev.html](dev.html)、[css/expedition.css](css/expedition.css)、[js/ui/run-ui.js](js/ui/run-ui.js)、[js/ui/league-rank-ui.js](js/ui/league-rank-ui.js)、[js/data/lang-en.js](js/data/lang-en.js)、[js/data/lang-zh.js](js/data/lang-zh.js)）：
  - **作用域隔离**：通过 `:where(#scr-over, #scr-pause, #scr-backpack, #scr-victory, #scr-item, #scr-bond, #scr-specialization, #scr-journey, #scr-squad, #scr-levelup, .squad-modal, .talent-modal, .prep-info-modal) .btn` 与 `.inrun-overlay` / `.inrun-panel` 类统一翻新点击「开始游戏」后的局内所有旧深蓝 `.box`/`.btn` 界面，`#scr-menu` 主菜单与 `#topbar` 顶栏保持原样不受影响。
  - **逐页视觉与结构重塑**：
    - **远征结算页（`#scr-over`）**：重构为桌面端双栏驾驶舱布局（左侧：大肥鱼碎碎念 + `#over-league-slot` 联盟段位评定 + 战利品胶囊；右侧：单行远征天数卡 + 冒险得分 + 核心统计网格 + 伤害统计），按胜负动态切换凯旋金 / 结束绯红主题与眉标，头尾固定、中间内容独立滚动，杜绝底部按钮遮挡。
    - **战斗暂停页（`#scr-pause`）**：新增快捷键胶囊条、全宽音频滑块区（`#pause-sound`）、网格化特殊道具一览（空时自动隐藏）以及主次分明的操作区（全宽金色「继续」+ 三列次级按钮）。
    - **战斗背包（`#scr-backpack` + `#backpack-open`）**：更换左侧书签按钮为深色玻璃胶囊，主面板重构为双栏卡片式结构，加入队长精灵框、独立滚动区与固定页眉页脚。
    - **通关抉择弹窗（`#scr-victory`）**：改为金色荣光主题面板、段位解锁胶囊与等宽双按钮行动栏。
    - **局内三选一 / 招式联结 / 技能专精（`#scr-item`、`#scr-bond`、`#scr-specialization`）**：与新版升级果子界面对齐为统一深色玻璃多列卡片模态框（含专属主题眉标、快捷键角标与悬停高光）。
    - **杂项细节与层级修复**：统一翻新局内成就弹窗（`.ach-pop.box`）与日程设置按钮（`.journey-settings-button`）；将 `.scr.inrun-overlay` 层级提升至 `z-index: 30`，修复 `#expedition-damage`（`z-index: 22`）悬浮窗遮挡局内弹窗的问题；补齐桌面端、手机竖屏（`<= 820px`）与手机横屏（`max-height: 520px`）响应式规则及 `body.calm` 减弱动画兼容。
- **验证**：
  - 无头 Edge 自动化视觉巡检（桌面 `1280×800` 与手机竖屏 `390×844`）覆盖 `#scr-backpack`、`#scr-pause`、`#scr-item`、`#scr-bond`、`#scr-specialization`、`#scr-victory`、`#scr-over`（凯旋/失败/竖屏）共 9 组截图并人工复核：`#scr-menu` 保持原 3px 旧框，全部局内弹窗 `z-index: 30 > #expedition-damage: 22`，无横向溢出、无底栏重叠、0 页面报错。
  - 完整构建产物：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部通过，并完成生产构建首页与中文更新日志冒烟验证。

### v0.43.0-alpha.184 — 2026-12-22

- **绽放类技能与高频受击路径深度性能优化**（[js/systems/expedition-rules.js](js/systems/expedition-rules.js)、[js/systems/trainer-talents.js](js/systems/trainer-talents.js)、[js/data/leader-medals.js](js/data/leader-medals.js)、[js/systems/leader-abilities.js](js/systems/leader-abilities.js)、[js/data/items.js](js/data/items.js)、[js/systems/special-bonds.js](js/systems/special-bonds.js)、[js/systems/type-bonds.js](js/systems/type-bonds.js)、[js/systems/unique-items.js](js/systems/unique-items.js)、[js/systems/expedition-damage.js](js/systems/expedition-damage.js)、[js/systems/abilities.js](js/systems/abilities.js)、[js/core/audio.js](js/core/audio.js)、[js/entities/enemy.js](js/entities/enemy.js)、[js/systems/combat.js](js/systems/combat.js)、[js/entities/fx.js](js/entities/fx.js)）：
  - **定位并消除高频命中 O(N) 性能地雷**：
    - `G.ExpeditionRules.next(dex)` 增加按图鉴号懒加载的冻结数组缓存，`G.TrainerTalents.outgoing(p)` 在 `sum('nfeDmgBonus') === 0` 时直接短路返回，消除此前每次敌人受击全量扫描 `Object.values(G.EVOLUTION_PATHS)`（约 1,000+ 条）的开销（实测 `Talents.out` 由 `1.56 ms/帧` 降至 `0.04 ms/帧`，降幅 `97.4%`）。
    - `G.LeaderMedals.unlocked(dex, save)` 改为按进化家族预缓存该家族对应 `1–3` 个宝石 ID 后 O(1) 查表，消除此前高练度全宝石账号（500+ 枚特性宝石）每次受击经各世代钩子反复执行 `Object.keys(save.abilityMedals).some(...)` 的巨大开销。
    - `G.Items.count(p, id)` 先检 `p?.specialItems?.[id]` 再判队长 `noItems`；`Enemy.hurt()` 与 `Combat.hit()` 统一先求一次 `leaderActive` 并在未激活时跳过全世代队长特性查询；`G.LeaderAbilities.team(p)` 对队长走 O(1) 快速分支；`G.SpecialBonds.forActor(p)` 增加按阵容引用缓存的 `WeakMap` 合并结果；`G.TypeBonds.beforeHit` / `afterHit` 共享只读空上下文并优先按攻击者自身 1–2 个属性与羁绊层级短路；`G.UniqueItems.outgoingBonus` / `onHit` 对无道具或无关技能类型提前返回；`G.ExpeditionDamage.record()` 仅在精灵形态变更时刷新元数据；`G.Abilities.electricField()` 移除每次 `filter` 数组分配；`G.Audio.sfx()` 预缓存静态 `SAMPLE_CACHE` 对象并跳过冗余对象构造。
  - **大半径空间查询与绽放波环步进扫怪**：
    - `G.EnemyMgr.queryCircle` 新增零分配回调版 `forEachInCircle` 与自适应线性快路径（当待查网格单元数超过当前存活敌人数 `list.length` 时直接线性遍历，消除大半径光环每次数百至上千次空网格 `Map.get`）。
    - 修复 `EnemyMgr.key(cx, cy)` 旧版 XOR 哈希在原点附近对称坐标（如 `(1, 1)` 与 `(-1, -1)`）发生碰撞导致同一敌人被重复检索的问题，替换为无碰撞整数映射 `(cx + 1048576) * 2097152 + (cy + 1048576)`。
    - `Combat.updateFields()` 中 `bloomwave` 改为按扩张步距（`>= 14px`）、时间间隔（`>= 50ms`）或终帧执行零分配扫怪（保留 100% 命中覆盖与印记结算，单波查询次数降低约 6×）；`triggerBloomMark` 溅射改用 `forEachInCircle`。
  - **绽放特效轻量化**：
    - `G.FX.drawBloomBurst` 改为按调色板预烘焙 `128×128` 离屏花冠贴图缓存（替代每帧每个引爆花朵执行 12 条 `quadraticCurveTo` 贝塞尔路径）；`G.FX.spark` 与 `G.FX.dmgText` 在队列已满时首行提前返回；`Combat.drawGroundFields` 将同帧绽放地面波环绘制上限收紧为 `12`（超过 6 个时省略光环内圈二次描边）。
- **验证**：
  - 单元测试：`node --test tools/test_bloom_perf.cjs tools/test_monster_level.cjs tools/test_enemy_defense.cjs tools/test_nursery_rework.cjs tools/test_dev_rank.cjs` 共 16/16 通过（验证进化缓存、500+ 宝石 O(1) 解锁校验、大小半径网格/线性查询完全等价及无重复碰撞）。
  - 真机有头 Edge GPU 帧耗时对比（140 怪密集贴脸 + 高频绽放双光环三新星）：带探针场景下 Bloom Tier 1 由 `84.0 FPS (11.91 ms/帧)` 提升至 `127.2 FPS (7.86 ms/帧)`，Bloom Tier 2 由 `80.1 FPS (12.48 ms/帧)` 提升至 `125.1 FPS (7.99 ms/帧)`，`Combat.updateFields` 由 `6.93 ms/帧` 降至 `2.59 ms/帧`（`-62.6%`），`Enemy.hurt` 由 `5.53 ms/帧` 降至 `1.80 ms/帧`（`-67.4%`）；全 519 枚特性宝石解锁且队长特性激活的无探针原生实测：Bloom Tier 1 `106.8 FPS`，Bloom Tier 2 `118.2 FPS`。
  - 完整构建产物：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部通过。

### v0.43.0-alpha.183 — 2026-12-22

- **孵蛋系统与孵蛋小屋全面重做**（[js/systems/nursery-rules.js](js/systems/nursery-rules.js)、[server/store.cjs](server/store.cjs)、[server/social-services.cjs](server/social-services.cjs)、[server/server.cjs](server/server.cjs)、[js/net/server-client.js](js/net/server-client.js)、[js/ui/nursery-ui.js](js/ui/nursery-ui.js)、[css/dashboard-ui.css](css/dashboard-ui.css)）：
  - **进驻小屋规则重做**：进驻时长固定为 8 小时（`STAY_MS = 8h`）且不再可被局内加速缩短；父本与母本每有 1 只闪光体，后代闪光概率 `+1%`（0/1/2 只对应 `0% / 1% / 2%`）；进驻结束后点击领取产出宝可梦蛋并放入孵蛋小屋，后代 8 项 IV、继承项、闪光判定及 Mega 判定均在蛋生成时于服务端锁定。
  - **孵蛋小屋（最多 8 颗蛋）与三项操作**：新增 `nursery_eggs` 与 `egg_gifts` 数据表及 `/nursery/egg/incubate`、`/nursery/egg/hatch`、`/nursery/egg/recycle`、`/nursery/egg/gift`、`/nursery/egg-gifts/claim` 接口：
    - **开始孵化**：同一时间仅允许 1 颗蛋处于 `incubating`，时长随蛋组变化（2–12 小时）；远征结算时每经过 1 个完整周期（20 天）加速当前孵化中蛋 1 小时；破壳后发放已锁定个体的宝可梦并展示 8 项 IV 成果卡。
    - **回收**：销毁该蛋并返还服务端随机 `500–2000` 宝可梦币。
    - **赠送**：仅未孵化蛋可赠送给已添加好友，每日北京时间最多主动赠送 2 次；好友可在好友邮箱（`#fr-inbox`）与孵蛋小屋顶部横幅中领取入窝（满 8 颗时安全保留于邮箱）。
  - **可视化选怪与程序化蛋渲染**：新增可视化宝可梦筛选弹窗（支持名称／编号搜索、18 属性筛选、15 蛋组筛选、仅看闪光与排序，选择父本时自动过滤兼容蛋组）；新增 `G.NurseryUI.renderEggNode()` 程序化 SVG 蛋渲染，按 18 属性主色／花斑色、15 蛋组专属花纹与闪光蛋虹彩光晕／星芒动画区分呈现。
- **验证**：
  - `node --test tools/test_nursery_rework.cjs tools/test_server.cjs` 21/21 通过（覆盖固定 8h 不可缩短、闪光遗传 +1%/亲本、8 蛋容量上限、单蛋孵化与跨周期 −1h 加速、500–2000 回收、每日 2 次赠蛋与邮箱领取）。
  - 完整构建与 2 玩家无头 Edge 浏览器端到端实测通过。

### v0.43.0-alpha.182 — 2026-12-22

- **队长特性及主动 Z 招式统一受对应特性宝石解锁控制**（[js/systems/leader-abilities.js](js/systems/leader-abilities.js)、[js/data/leader-medals.js](js/data/leader-medals.js)、[js/ui/leader-abilities-ui.js](js/ui/leader-abilities-ui.js)、[js/systems/expedition.js](js/systems/expedition.js)、[js/ui/dex-ui.js](js/ui/dex-ui.js)、[js/ui/developer.js](js/ui/developer.js)、[css/dashboard-ui.css](css/dashboard-ui.css)）：
  - 在 `G.LeaderAbilities.active()` 中统一要求 `G.LeaderMedals.unlocked(captain.dex)` 为真，并导出 `G.LeaderAbilities.unlocked(dex)`；未解锁对应家族特性宝石（`save.abilityMedals`）时，全世代（Gen 1–9）队长特性被动/代价/进阶、主动 Z 充能与施放、战斗 HUD Z 按钮及 `Z` 快捷键均不生效，且远征队长 `sync()` 保持清空旧版单特性避免串扰。
  - 更新 `leader-medals.js` 的中英西说明为「解锁该进化链的队长特性及主动Z招式」；更新五段特性卡片（未解锁时五段统一置灰并标注「需解锁特性宝石」）、出征准备页队长特性槽与五段轨道按钮、图鉴概览状态标签及 `F2` 调试面板「解锁特性宝石并充满主动Z」动作。
- **验证**：
  - 完整执行 `node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 通过。
  - 无头 Edge 浏览器实测 `/dev.html`：未解锁皮卡丘特性宝石时出征准备页与五段卡片显示未解锁锁定态、进战 `LeaderAbilities.active() === false`、`factor`/`profile`/`activate`/`hud` 全部不生效；解锁对应特性宝石后立即切换为激活态、五段卡片解除锁定、特性属性生效且主动 Z 可充能施放。

### v0.43.0-alpha.181 — 2026-12-22

- **调试面板新增「解锁全部难度」与本地测试段位结算支持**（[js/ui/developer.js](js/ui/developer.js)、[js/game.js](js/game.js)、[js/net/server-client.js](js/net/server-client.js)、[server/server.cjs](server/server.cjs)）：
  - 在本地源码调试面板（`F2`，标准构建自动排除）新增「解锁全部难度」按钮（`unlockAllDifficulties`），一键解锁 1★–8★ 并即时刷新主菜单与远征准备页；本地非生产服务新增 `POST /api/dev/unlock-difficulties` 同步服务端存档（生产模式 `origin || NODE_ENV==='production'` 强制返回 `404`）。
  - 修复远征局中 `clean()` 的 `pl.maxHp > 50000` 误杀问题（上调至 `5000000`），并修复自建服务端下游客模式（`G.DB.guest === true`）因误判 `G.DB.mode === 'server'` 导致段位结算一直卡在「联盟认证中」的 Bug；同时允许本地单人调试远征胜利正常计入联盟段位（`LeagueRank.settle`）与难度通关解锁（服务端仅在非生产模式下接受 `devAllowRank: true`）；排行榜（`G.Ranking`、`run_scores`、`time_scores`）仍严格禁止调试局提交。
- **联盟训练家卡文案同步**（[js/ui/league-rank-ui.js](js/ui/league-rank-ui.js)）：
  - 将 R1–R7 评级展示从旧版 `HP ≥70 / 40..70 / <40` 修正为现行 4 点训练家生命阈值（`HP ≥ 3 / 2 ≤ HP < 3 / 0 < HP < 2`）。
- **验证**：
  - `node --test tools/test_dev_rank.cjs tools/test_server.cjs` 20/20 通过（覆盖本地一键解锁 1★–8★、调试远征胜利计入段位且排行榜零写入、生产模式 404 屏蔽与 `devAllowRank` 忽略）。
  - 完整构建与本地浏览器实测通过。

### v0.43.0-alpha.180 — 2026-12-22

- **隐藏全局怪物经验值与怪物等级系统（方案 C，以 1★ 为 `1.00×` 基准）**（[config/economy_config.json](config/economy_config.json)、[js/systems/expedition-rules.js](js/systems/expedition-rules.js)、[js/systems/expedition.js](js/systems/expedition.js)、[js/systems/trainer-talents.js](js/systems/trainer-talents.js)）：
  - 在远征 `run` 中维护全局隐藏状态 `monsterLv`（初始 `1`）、`monsterXp`（初始 `0`）、`monsterPotentialMult`（初始 `1.0`）以及防重结算标记 `monsterXpSettledDay` / `monsterCycleXpSettled`，不向玩家界面暴露；旧检查点读档通过 `ensureMonsterState` 自动按天数、难度与已选潜能推导兜底等级与倍率。
  - 采用固定 `100` 经验每级平滑升级曲线，取消原 `wave()` 的 `cycleBoost` / `withinFactor` 拼接公式与静态 `DIFF_HP`，改由怪物等级线性计算生命（`4.0625 + 0.40625 × hpGrowthMul × (L - 1)`）、伤害（`1.0 + 0.013 × dmgGrowthMul × (L - 1)`）与移速（`min(1.80, 1.0 + 0.0011 × (L - 1))`）。
  - 经验来源按固定基础值 × 经验倍率（`cycleXpMult × monsterPotentialMult`）结算：非战斗节点 `+30`，战斗胜利 `+60`（每日 `30` + 战斗通关 `30`），战斗失败 `+0`，进入新周期时按新周期倍率发放随难度递增的跨周期基础经验（`320 → 820`）；周期倍率 `C1=1.0 / C2=4.5 / C3=11.4 / C4+=11.4×1.80^(c-3)`；选择训练家潜能按品质累加倍率（`silver +0` / `great +0.03` / `ultra +0.06` / `master +0.10`）。
- **1★–8★ 难度生命/伤害成长、2★–8★ 伤害减免与 8★ 递增抗性词条**（[config/economy_config.json](config/economy_config.json)、[js/systems/difficulty.js](js/systems/difficulty.js)、[js/entities/enemy.js](js/entities/enemy.js)、[js/ui/difficulty-ui.js](js/ui/difficulty-ui.js)、[css/dashboard-ui.css](css/dashboard-ui.css)、[js/data/lang-en.js](js/data/lang-en.js)、[js/data/lang-zh.js](js/data/lang-zh.js)）：
  - 1★–8★ `hpGrowthMul` 为 `[1.00, 1.15, 1.38, 1.65, 1.98, 2.35, 2.75, 3.20]`、`dmgGrowthMul` 为 `[1.00, 1.15, 1.30, 1.48, 1.68, 1.90, 2.15, 2.40]`、`baseCycleEndXp` 为 `[320, 370, 430, 490, 560, 640, 720, 820]`。
  - 为 2★–8★ 怪物分别赋予 `+2%、+6%、+10%、+15%、+20%、+25%、+30%` 伤害减免（与初始 10% 减伤率按累乘合并，且怪物等级本身不影响减伤率）。
  - 8★ 词条由「受击概率减速并驱散增益」（`Difficulty.onHurt` 改为无效果）更换为「怪物获得逐渐提升的抗性」（每级怪物等级提供 `+1` 固定抗性；1★–7★ 抗性不受等级影响）。
  - 出征准备页 `.threat-meters` 同步改为 2×2 四项真实仪表（敌方生命成长、敌方伤害成长、敌方伤害减免、敌方移动速度），并更新 8★ 词条中英西文案。
- **验证**：
  - `node --test tools/test_monster_level.cjs tools/test_enemy_defense.cjs` 8/8 通过（覆盖经验规则、战斗失败不涨经验、幂等结算、潜能倍率、1★–8★ 线性成长与跨周期经验、+2%–+30% 累乘减伤、8★ 每级 +1 抗性与无减速驱散、旧存档兼容）。
  - 完整执行 `node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 通过。
  - 无头 Edge 浏览器实测 `/dev.html` 出征准备页（1★/2★/8★ 四项威胁仪表与 8★ 递增抗性词条）、局内经验/跨周期流转、8★ 实怪 `37%` 减伤与 `42` 点抗性及 DOM 无怪物等级泄露均全部通过。

### v0.43.0-alpha.179 — 2026-12-22

- **冰系羁绊冰冻特效强化**（[js/entities/enemy.js](js/entities/enemy.js)、[js/systems/type-bonds.js](js/systems/type-bonds.js)）：
  - 新增预烘焙离屏半透明多面冰晶纹理 `getIcePrisonTex()`，对处于冰系羁绊冰冻或 `freezeT > 0.28` 的敌人绘制覆盖全身的冰晶冰棺、地面寒霜光环与高光十字星芒（解冻前 `0.35s` 轻微闪烁提示，无 `shadowBlur`）；触发冰冻时追加寒霜扩散环与冰屑迸溅，解冻时触发碎冰粒子，并在头顶图标以 `❄` 区分冻结与未满层霜冻。
- **三类连锁伤害特效差异化**（[js/entities/fx.js](js/entities/fx.js)、[js/systems/combat.js](js/systems/combat.js)、[js/systems/type-bonds.js](js/systems/type-bonds.js)）：
  - 新增 `G.FX.chainArc(x1, y1, x2, y2, style, opts)` 独立绘制三种连锁：
    - `classic`（原版连锁技能）：按招式属性配色的单向交错弧形光带 + 内白芯 + 落点波纹环。
    - `relay`（二级连锁羁绊／脱手延迟连锁）：洋红／金双色高拱棱镜弧与菱形串珠节点 + 目标菱形锁印；在 `drawAirFields` 中同步绘制 `0.12s` 延迟跳动期间在空中滑行的棱镜光珠与旋转锁定框。
    - `electric_bond`（电系羁绊闪电链）：多段锯齿高压电弧 + 中段分叉电枝 + 金／青／白三层高对比配色 + 落点电光星爆。
- **取消怪物双防并重做「减伤率 + 抗性」防守体系**（[js/entities/enemy.js](js/entities/enemy.js)、[js/systems/type-bonds.js](js/systems/type-bonds.js)、[js/systems/leader-sinnoh.js](js/systems/leader-sinnoh.js)、[js/systems/leader-hoenn.js](js/systems/leader-hoenn.js)、[js/systems/leader-unova.js](js/systems/leader-unova.js)）：
  - 取消怪物受击时对 `defense` / `spdef` 的除法结算（保留种族字段仅供下载特性等只读判定），属性羁绊直接衍生伤害同样移除平均双防除数。
  - 新增 `Enemy.BASE_DAMAGE_REDUCTION = 0.10`（初始减伤率 10%）与 `Enemy.BASE_RESISTANCE = 0`（初始抗性 0），提供 `addDamageReduction` / `removeDamageReduction` / `damageReductionRate`（累乘合并：`1 - Π(1 - r_i)`）、`addResistance` / `removeResistance` / `resistanceValue`（累加合并）及统一入口 `mitigateDamage(amount, penetration, opts)`。
  - 全部原有「无视防御 / 破防」效果（属性羁绊龙 3／火枪／草棘／裂甲／冰镐、独特道具、全世代队长特性含丰缘／神奥／合众破防）统一归口为 `penetration` 并按 `effectiveDr = drRate × (1 - pen)` 削减怪物减伤率，不改动现有文案；抗性在减伤率之后固定抵扣伤害（正伤害保底 `1`）。
- 验证：新增单元测试 [tools/test_enemy_defense.cjs](tools/test_enemy_defense.cjs)（4/4 通过：初始 10% 减伤／0 抗性、双防不再影响伤害、30%+40% 累乘得 58% 减伤、50% 减伤遇 40% 穿透得 30% 减伤、100+200 累加抗性固定减伤 300 与真伤穿透）；隔离 Edge 浏览器实景战斗截图与实时数值校验通过（`d1=d2=900`、`dMult=420`、`dRes=700`，冰晶冰棺与三类连锁特效肉眼可清晰分辨）；标准构建、数据导出与 Python 3.14 SEO 页面生成通过。未进行公网联机测试。

### v0.43.0-alpha.178 — 2026-12-22

- 移除局外原「交易所（寄售商店）」，迭代为全新「神秘商店」系统（保留界面路由与账号存档迁移安全，服务启动时自动取消旧 `exchange_listings` 在售挂单并退还对应物品）：
  - **周期池与映射引擎**（[server/exchange.cjs](server/exchange.cjs)、[server/store.cjs](server/store.cjs)、[server/server.cjs](server/server.cjs)、[server/domain.cjs](server/domain.cjs)）：
    - 按北京时间（UTC+8）每日 `10:00` 与 `22:00` 刷新周期，每期在数据库 `mystery_shop_cycles` 持久化独立生成的 500 格商品池与 500 格折扣池；玩家进入任意商店时根据 `(cycleId, hostUid)` 确定性映射到 10 个不重复池位并配对同位置折扣。
    - 完整落地 13 类商品权重池（宝可梦球 ×1/×5/×20、抽奖券/十连券、特性宝石 ×1/×10、具体 Mega 进化石、具体生得技能学习机、具体队长特性宝石、宝可梦币 ×10000、大师球及暂未开放的随机闪光蛋占位）与 6 档折扣权重池（原价/9折/8折/5折/2折/1折）；品类池先按总权重命中后再随机抽取具体实例；折后单价采用 `Math.ceil(price * discount)` 向上取整。
    - 新增 `mystery_shop_invites` 与 `mystery_shop_purchases` 表：支持好友分享与原子接受邀请（每期每名房主最多 3 名好友接受，超额标记 `full` 并拒接，跨周期标记 `expired`）；限购按 `(cycle_id, host_uid, buyer_uid, slot_idx)` 计数，每位玩家在本人与所有好友共享商店内均享有完全独立的购买上限；Mega 进化石、技能学习机（同步检查研究 3 `diff5` 解锁）与队长特性宝石防重复购买，随机闪光蛋占位拦截购买。
  - **技能学习机解锁与存档同步**（[js/core/db.js](js/core/db.js)、[js/systems/research.js](js/systems/research.js)）：新增 `save.tmUnlocked` 字段并接入 `normalize` / `merge` 与 `G.Research.unlockedInnateTMs`，神秘商店购得的生得技能学习机立即进入对应属性可学技能库。
  - **前端系统、界面与样式**（[js/systems/exchange.js](js/systems/exchange.js)、[js/ui/exchange-ui.js](js/ui/exchange-ui.js)、[dev.html](dev.html)、[css/dashboard-ui.css](css/dashboard-ui.css)、[js/data/lang-en.js](js/data/lang-en.js)、[js/data/lang-zh.js](js/data/lang-zh.js)）：
    - 重构为「本期货架」「分享商店」「历史邀请」三页签，头部展示「万」单位缩写联盟币与 10:00/22:00 实时刷新倒计时，支持在本人商店与已接受好友共享商店间一键切换及单买/批量快购。
    - 修复购买/分享/接受邀请后因在 `busy` 复位前调用 `refresh()` 导致按钮短暂置灰的问题，并优化移动端头部数值折行。
- 验证：新增隔离内存库测试 [tools/test_mystery_shop.cjs](tools/test_mystery_shop.cjs)（3/3 通过：北京时间 10:00/22:00 边界、500 格池与 10 格 UID 映射、3/3 邀请满额失效、跨周期过期、房主与好友独立限购、防重复购买及占位拦截）；`node --test tools/test_server.cjs` 18/18 全通过；隔离 Edge 双账号端到端实测通过（0 控制台/页面报错，桌面与移动端截图验收通过）；标准构建、数据导出与 Python 3.14 SEO 页面生成通过。未进行公网联机测试。

### v0.43.0-alpha.177 — 2026-12-22

- 新增捕捉品质的高个体数量并行判定规则（取旧均值规则与新计数规则中的较高档位）：
  - [js/systems/nobility.js](js/systems/nobility.js)：`classifyIv(iv)` 在保留原 8 维均值规则（`>15` 稀有 / `>20` 史诗 / `>28` 传说 / `≥30.5` 神话）基础上，新增 `≥29` 项数规则（`≥1` 普通、`≥2` 稀有、`≥3` 史诗、`≥4` 传说、`≥6` 神话），取两者较高品质并返回 `highCount`。
  - [js/systems/capture.js](js/systems/capture.js) 与 [js/ui/homestead-ui.js](js/ui/homestead-ui.js)：捕捉结果透传 `ivHighCount` 并在结算品质徽章旁显示 `≥29×N`。
- 将除勋章折算（`nobility.js` `×10`）外全部联盟币产出渠道提升至原来的 10 倍：
  - [js/systems/research.js](js/systems/research.js) 与 [js/ui/dex-ui.js](js/ui/dex-ui.js)：`TASK_LEAGUE_COINS` 从 `200` 调整为 `2000`。
  - [js/systems/league-rank.js](js/systems/league-rank.js)：`TIER_REWARDS` 与 `TIER_MILESTONES` 段位奖励从 `1000–10000` 调整为 `10000–100000`（合计 `405,000`）。
  - [js/data/achievements.js](js/data/achievements.js)：成就默认联盟币奖励从 `50 / 80 / 120 / 200` 调整为 `500 / 800 / 1200 / 2000`。
- Node 规则断言验证（全部边界用例与 10× 数值核对）、标准构建、数据导出与 Python 3.14 SEO 页面生成通过。未进行公网联机测试。

### v0.43.0-alpha.176 — 2026-12-22

- 修复 `Player.update` 中 `TypeError: this.power.def.off is not a function` 连续 180 帧报错导致对局中止崩溃的根因（祭坛或妖精羁绊道具赋予的 `captain.power` 跨战保留并被 `ExpeditionSave` 的 `JSON.stringify` 剥离了 `def.on` / `def.off` 函数，读档进入下一战到期时持续抛错）：
  - [js/entities/player.js](js/entities/player.js)：新增 `clearPower()`，先清空 `this.power` 再按 `id`/`name` 从 `G.Interact.POWERS` 回查实时定义并安全调用 `off(this)`，`addPower` 与 `Player.update` 均统一经由 `clearPower()` 结算。
  - [js/systems/expedition-save.js](js/systems/expedition-save.js)：`hydrate()` 恢复角色时自动将已被 JSON 剥离函数的 `p.power.def` 重新绑定至 `G.Interact.POWERS` 中的实时定义，兼容已有旧存档。
  - [js/systems/expedition.js](js/systems/expedition.js)：`finishBattle()` 战斗结束时调用 `run.captain?.clearPower?.()` 及时清理本场临时祭坛／妖精之力。
  - [js/systems/difficulty.js](js/systems/difficulty.js)：8★ 虚弱驱散（`onHurt`）统一改用 `p.clearPower()` 安全移除临时之力。
- 隔离 Edge 浏览器复现回归测试（模拟 JSON 序列化剥离 `power.def.off` 后在 `Player.update` 到期结算，校验 `power === null` 且 `damageBonus` 精确归位，0 报错）通过；标准构建、数据导出与 Python 3.14 SEO 页面生成通过。未进行公网联机测试。

### v0.43.0-alpha.175 — 2026-12-22

- 排查并修复多类战斗崩溃与稳定性隐患：
  - **绽放连环引爆栈溢出防护**（[js/systems/combat.js](js/systems/combat.js)）：`onEnemyBloomDeath` 此前将 `addBloomStacks` 的 `depth` 重置为 `0`，在密集波次中配合绽放二级羁绊与 `u_bloom_seedpod` 击杀扩散可引发无限递归（`RangeError: Maximum call stack size exceeded`）。改为模块级共享 `bloomRecursionDepth`（上限 4，`finally` 恢复）统一约束 `triggerBloomMark` 与 `onEnemyBloomDeath`。
  - **帧内清场导致的 `undefined` 崩溃修复**（[js/systems/hazards.js](js/systems/hazards.js)、[js/systems/combat.js](js/systems/combat.js)、[js/entities/projectile.js](js/entities/projectile.js)、[js/entities/enemy.js](js/entities/enemy.js)）：在 `Hazards.update`、`Combat.updateFields`、`Combat.resolve`、`Projectiles.update` 及 `EnemyMgr.update` 的倒序／正序遍历中补充越界与空元素检查，并在 `Hazards.update` 改用 `indexOf` 移除，避免队长在遍历中途阵亡或触发 `clear()` 导致读取 `undefined` 抛出 `TypeError`。
  - **击退上限、持续伤害循环与画布／坐标防护**（[js/entities/enemy.js](js/entities/enemy.js)、[js/systems/type-bonds.js](js/systems/type-bonds.js)、[js/world/world.js](js/world/world.js)、[js/game.js](js/game.js)、[js/entities/player.js](js/entities/player.js)、[js/systems/judgment.js](js/systems/judgment.js)）：
    - 限制敌方击退向量模长 `<= 1200` 并过滤非有限值；
    - 为属性羁绊 `chillTick` / 常驻剧毒 `poison.tick` / 恐惧 `fear.tick` 的 `while` 循环补充有限值校验与单帧 20 次上限，防止异常时间步或倍率引发死循环卡死；
    - 为 `TypeBonds.burst` 与 BOSS 生得护盾 `ellipse` 补充正有限半径校验（同时修复生得护盾 8 段弧线共用 `beginPath` 连线），为全部新增离屏纹理补充 `getContext('2d')` 空值保护；
    - `World.getChunk` 拦截非有限坐标防止缓存 `'NaN,NaN'` 区块，`setArena(null)` 退出矩形场地时清理残留区块缓存，`drawScene` 绘制完成后释放 `drawPool` 对象引用避免跨战保留引用。
- 单元测试（有限场地 5/5、首领抗性 2/2、新版属性羁绊与受击击退全通过）及隔离 Edge 浏览器专项崩溃回归测试（多预警中途清场、100 怪绽放二级 + 种子荚连环引爆、50 次高频击退限幅、`NaN` 区块查询与实时战斗）全部通过，0 报错；标准构建、数据导出与 Python 3.14 SEO 页面生成通过。未进行公网联机测试。

### v0.43.0-alpha.174 — 2026-12-22

- 按照 `docs/mockups/expedition-prep-redesign.html` 的 V2 图形化出征驾驶舱布局重置远征战前准备界面（全部绑定游戏实时数据，支持中／英／西三语及桌面／手机竖屏／手机横屏响应式布局）：
  - [js/systems/expedition.js](js/systems/expedition.js)：重写 `prepCaptain`、`prepFruits`、`prepCandidates`、`prepItems` 与 `setup`。左列提供队长立绘舞台、起始招式／已装备特性／起始携带 3 装备槽、基于实时个体修正属性的 SVG 6 维雷达图（点击弹出 8 维属性进度条弹窗）与队长五段特性星轨（点击弹出完整 `LeaderAbilitiesUI.card` 弹窗）；右列整合为 3 页签配置舱（带 SVG 卡池纯度环与分类筛选的成长果实图块、3 地区槽位卡与可点击详情的本局候选网格、使用真实图标的 4 列道具池网格）；底部保留固定摘要芯片与返回／生成本局世代／本局宝可梦／出发操作栏，并在重渲染时保持页签与筛选状态。
  - [js/ui/difficulty-ui.js](js/ui/difficulty-ui.js)：升级 `prepCard`，采用单行 8 档阶梯色难度条（未解锁星级可点击预览词条而不改动当前已选难度）、敌方生命／伤害／移速三项威胁仪表条以及完整词条徽章墙（本级新增词条置顶并带 `NEW` 标记），同时保留隐藏 `#menu-difficulty` 下拉框兼容性。
  - [css/dashboard-ui.css](css/dashboard-ui.css)：替换第 18 节 `.journey-prep-shell` 样式并新增 `.prep-info-modal`、桌面双列驾驶舱、手机竖屏 3 页签切换与手机横屏双栏紧凑布局样式。
- 标准构建、数据导出、Python 3.14 SEO 页面生成与隔离 Edge 浏览器实测（`1280×720` 桌面、`390×790` 手机竖屏、`844×390` 手机横屏；验证雷达图与 8 维弹窗、五段特性弹窗、未解锁 7★ 词条预览、道具池 264 图标、生成 3 地区槽位与出发按钮）通过，0 报错。未进行公网联机测试。

### v0.43.0-alpha.173 — 2026-12-21

- 全面优化战斗渲染与每帧 GC 热点：
  - [js/systems/expedition.js](js/systems/expedition.js)：刷怪地面预警按档位（普通/精英/首领）预烘焙 `64 × 64` 光晕与虚线环贴图，移除逐预警 `createRadialGradient`、`setLineDash` 与 `measureText`，四角刻度合并为单次路径绘制。
  - [js/systems/type-bonds.js](js/systems/type-bonds.js)：属性羁绊爆发（火爆/暗黑聚怪等）按颜色缓存 `64 × 64` 径向光晕贴图，移除逐帧 `createRadialGradient`。
  - [js/entities/enemy.js](js/entities/enemy.js)：绽放印记 `1–10` 层预烘焙为 10 张「静态花朵图标 + 层数数字」离屏徽章（每怪每帧仅 1 次 `drawImage`，彻底移除 `strokeText`/`fillText`）；BOSS 生得护盾改为预烘焙光晕贴图 + 分段弧线，移除逐帧 `createRadialGradient` 与 `setLineDash`。
  - [js/systems/judgment.js](js/systems/judgment.js)：移除全部 3 处 `ctx.shadowBlur`，预烘焙战斗红色暗角贴图并将 16 道射线渐变提升到循环外复用。
  - [js/entities/player.js](js/entities/player.js) 与 [js/ui/hud.js](js/ui/hud.js)：传送光柱与核心渐变预烘焙为 `8 × 64` 离屏贴图；HUD 顶部经验条渐变按窗口宽度缓存。
  - [js/game.js](js/game.js) 与 [js/world/world.js](js/world/world.js)：`drawScene` 深度排序改用模块级 `drawItems` + `drawPool` 对象池，`visibleProps` 复用数组并将视口裁剪边距从 `70` 收紧至 `48`，减少外围密集树林引发的每帧临时分配。
- 单元测试（有限场地、属性羁绊、首领抗性、受击击退共 17/17）通过；标准构建、数据导出、Python 3.14 SEO 页面生成与隔离 Edge 浏览器 `/`、`/dev.html` 实测通过，0 报错。未进行公网联机测试。

### v0.43.0-alpha.172 — 2026-12-21

- 修复残血时严重掉帧问题：移除 [js/game.js](js/game.js) 中重复调用的第二遍 `hurtEdge()`，并将残血红幕（`hurtEdge`）、最后 20 秒倒计时红幕（`battleTimerEdge`）、雾气暗角与 [js/world/world.js](js/world/world.js) 环境暗角（`drawVignette`）全部改为一次性预烘焙 `128 × 72` 离屏画布，每帧以单次 `drawImage` 拉伸绘制，避免非等比缩放径向渐变的全屏高开销光栅化。
- 标准构建、数据导出、Python 3.14 SEO 页面生成与隔离 Edge 浏览器 `/`、`/dev.html`（含低血量与暗角渲染）回归核对通过，0 报错。未进行公网联机测试。

### v0.43.0-alpha.171 — 2026-12-21

- 在 [js/systems/combat.js](js/systems/combat.js) 中新增 `moveKnock(m)` 统一按技能类别赋予基础击退（覆盖全部公有及生得技能，并修复能量柱原先硬编码 `0` 的问题）：
  - 保持 0 击退：`nova`（新星）、`chain`（连锁）、`trail`（路径）、`buff`（辅助）。
  - 梯度排序：近战 `melee`（≥100）/ 冲刺 `dash`（≥95）> 环绕 `orbit`（72）> 陨石 `meteor`（60）/ 地雷 `mine`（58）/ 光环 `aura`（52）/ 能量柱 `beam`（50）/ 炮台 `turret`（48）> 回旋镖 `boomerang`（34）/ 扇形 `cone`（32）/ 投射物 `projectile`（30）；命中后继续叠加 `×2.5` 击退倍率。
- 有限场地与战斗单元测试 5/5 通过（含全部 15 类技能击退梯度断言）；标准构建、数据导出、Python 3.14 SEO 页面生成通过。未进行公网联机测试。

### v0.43.0-alpha.170 — 2026-12-21

- 毒系羁绊剧毒移除持续时间倒计时（`left`），施加后持续存在至目标阵亡或阶段结束；同步更新状态图标判定与三语羁绊说明。
- 属性羁绊单元测试 8/8 通过（新增 30 秒持续不衰减验证）；标准构建、数据导出、Python 3.14 SEO 页面生成通过。未进行公网联机测试。

### v0.43.0-alpha.169 — 2026-12-21

- 毒系羁绊剧毒持续时间由 4s 提升至 8s；当剧毒层数叠至满层（`d.n >= toxicCap()`）时，剧毒结算伤害额外提高 50%（`×1.5`）。同步更新三语羁绊说明。
- 特殊道具「腐蚀颅骨（`bond_poison_skull`）」与「速效毒剂（`bond_poison_brew`）」的每层剧毒基础倍率加成由 `+5% / +10%` 调整为 `+3% / +5%`，同步更新三语说明。
- 对 BOSS 生效的原版中毒改为先结算 15% 百分比折算、再应用队长双攻之和 30% 的单跳上限（`fractionBeforeCap: true`）；其他百分比伤害（如梦魇）保留原顺序。
- 移除怪物头顶绽放印记的动态多花瓣绘制，改为单张静态花朵图标与层数数字显示（[js/entities/enemy.js](js/entities/enemy.js)）。
- 首领抗性、属性羁绊与有限场地 3 组单元测试 15/15 通过；标准构建、数据导出、Python 3.14 SEO 页面生成与隔离 Edge 浏览器 `/`、`/dev.html` 回归核对通过。未进行公网联机测试。

### v0.43.0-alpha.168 — 2026-12-21

- 羁绊层数三段插值节点统一调整为 `[0 / 400 / 800]`（属性羁绊 `js/data/type-bonds.js` 原为 `0/100/300`，职业羁绊 `config/economy_config.json` 原为 `0/200/500`）；超过 800 层后的叠层斜率统一衰减为 `0–800` 层平均斜率的 25%。同步更新羁绊图鉴预设预览节点。
- 属性二级羁绊（6 人）扩大至全队/全效果的层数阈值由 `> 100` 提高至 `> 240`（涵盖 `tier2Eligible`、冰 6 控制延长、毒 6 全持续伤加速、超能 6 全属性增伤与妖精 6 月晕光环），同步更新三语羁绊与道具说明。
- 从羁绊层数获得收益的 5 类队员特性阈值提高至原来的 250%：`indep_bond_type_atk` / `indep_bond_type_def` / `indep_bond_class_stat` / `indep_legendary_all` 由每 10 层调整为每 25 层，`indep_mythical_revive` 由每 50 层调整为每 125 层，同步更新三语文案。
- 原版所有附带中毒效果的技能（`combat.js` 命中与弹道结算）触发中毒的概率由 100% 下调至 25%，原版中毒叠加层数上限由 8 层下调至 5 层（`enemy.js`）。
- 7 组单元测试（属性羁绊、小队特性、有限场地与新战斗规则、首领抗性、敌人受击、自动模式、商店与技能池）全部通过（45/45）。标准构建（`app.min.js?v=1a5f470807`）、数据导出、Python 3.14 SEO 页面生成及隔离 Edge 浏览器 `/`、`/dev.html` 回归核对通过。未进行公网联机测试。

### v0.43.0-alpha.167 — 2026-12-21

- 原版中毒单跳上限由队长双攻之和的 200% 下调为 30%，基础跳频由 0.6s 改为 1.0s，并改用 `dotRate('legacy_poison')` 使二级毒羁绊在 100 层前不加速原版中毒（>100 层后仍随全部持续伤害加速）。毒系羁绊剧毒基础倍率由 `[10%/20%/30%]` 下调为 `[3%/6%/10%]`，持续时间由 5s 降为 4s。
- 远征有限场地由 `48 × 32` 扩大至 `60 × 40` 格（`1920 × 1280 px`），略微增加场内岩石、树木、宝箱、特殊物件与草丛数量并保持 `5 × 5` 宽体 BFS 全图单连通；外围改为连续地面叠加随机密集树林边界，并以 `arenaContains` / `isFree` / `collide` / `clampToArena`（含 Z 冲刺）构成绝对空气墙禁止任何方式穿越。镜头基础视野拉近 25%（`VIEW_W = 614`、`MIN_VIEW_H = 336`），即便设置最宽缩放（50%）单屏可见面积也不超过 `60 × 40` 全图的 34.5%（落在 25%–35% 区间）。
- 玩家及小队成员新增受击免疫击退计时 `kbImmune`，每次获得受击/格挡/气势披带无敌时同步设为无敌时间的 2 倍；免疫击退期间再次受伤仍结算伤害但不触发击退。我方全部技能命中敌人时的击退幅度统一提升至原来的 250%。
- 非首领战（普通战、精英战）刷怪改为 3 波渐进节奏：开局 2s、12s、22s 后各在 3s 内逐渐刷出总数的 40%、30%、30%；若下一波预定时间前场上怪物已全部清理，则立即刷新下一波并将该波数量提升至原数量的 125%（同步更新总计数与清场判定）。重绘地面刷怪预警为光环充能与四角收敛提示（首领/精英保留精简倒计时牌）。
- 7 组单元测试（有限场地与新战斗规则、首领抗性、敌人受击、属性羁绊、自动模式、小队特性、商店与技能池）全部通过（45/45）。标准构建（`app.min.js?v=cf322ba4de`）、数据导出与 Python 3.14 SEO 页面生成通过。隔离 Edge 浏览器核对生产 `/` 加载 0 报错，并在 `/dev.html` 实测 `60 × 40` 场地、最宽视野占比 `0.345`、空气墙钳制、3 波刷怪（1s 时 0 只、5.2s 时第 1 波 11 只全出且第 2 波 0 只、提前清场立即触发第 2 波并按 125% 增至 10 只）以及新版预警绘制无报错。未进行公网联机测试。

### v0.43.0-alpha.166 — 2026-12-21

- 远征战斗场地改为 `48 × 32` 格（`1536 × 1024 px`）的有限矩形竞技场，经典 20 分钟、联机与圆形裂隙场地保持原样。新增 `G.World.setRectArena`、`G.World.refreshRectProps`、`G.World.clampToArena` 与矩形边界相机钳制，漂浮、队长穿墙与飞行敌人在矩形外边界均强制钳制；自动模式走位加入边界与角落轻量避让惩罚。
- 精简矩形场地内部障碍物（2–5 座小型 2×2/2×1 掩体、2–3 处面积上限 ≤ 6.5% 的小型水域、6–8 块可破坏岩石、少量树木/宝箱/特殊物件与草丛），外墙与实体障碍之间留足 5 格（160 px）通行间隙，并以 `5 × 5` 格宽体四邻域 BFS 从中心 `(0, 0)` 校验并自动修复孤立死区，确保大体型宝可梦全图单连通通行。
- 远征周期地图与 18 种属性主题（`G.Tiles.ARENA_THEMES` / `arenaBiome(cycleType)`）绑定：同一周期共用同一 `cycleMap`（种子、属性主题与地形布局），每场战斗开始时通过 `refreshRectProps()` 刷新可破坏物件并将队长与相机居中到 `(0, 0)`，敌人刷新限制在矩形场地内部；跨周期切换后抽取新周期属性与种子并重新生成场景。存档快照同步持久化 `rectArena` 与 `cycleMap`。
- 新增 `tools/test_finite_arena.cjs` 验证 18 属性 × 10 种子（180 张场地）尺寸、主题、稀疏度、5×5 宽体 BFS 单连通、硬边界钳制、同周期刷新可破坏物件、跨周期重新生成及快照恢复；与自动模式、受击击退、首领抗性、属性羁绊、小队特性、商店技能池共 7 组测试 43/43 通过。标准构建（`app.min.js?v=1f71ec1f9d`）、数据导出与 Python 3.14 SEO 页面生成通过。隔离 Edge 浏览器核对生产 `/` 加载无报错、`/dev.html` 远征 `48 × 32` 矩形场地、属性主题匹配、28 名敌人全在场内生成、边界与相机钳制以及同周期下一战岩石刷新恢复。未进行公网联机测试。

### v0.43.0-alpha.165 — 2026-12-21

- 敌人基础伤害统一乘 2.5。远程与首领招式沿用生成后的倍率，经典终局阿尔宙斯的生命百分比攻击同步提高。联机敌人和攻击使用主机已结算数值。
- 敌方攻击实际扣除生命时队长和小队成员获得 0.16 秒击退，按本次失血量最多推开 40 码。使用攻击方向或来源位置，沿途检查障碍物和场地边界。队长受击震屏冲量由 0.38 提高为 0.8～1.12，继续遵循减少震屏设置。
- 伤害、难度、首领抗性及战斗结算四组测试 45/45 通过。隔离浏览器核对敌人基础伤害、弹道命中、震屏、区域攻击和击退遇墙。标准构建、数据导出、SEO 生成及生产页面加载通过。能力测试 59/76，17 项失败与 alpha.164 相同。扩展远征品质测试仍有 6 项历史失败，与 alpha.162 对照一致。未进行公网联机或全程数值平衡测试。

### v0.43.0-alpha.164 — 2026-12-21

- BOSS 眩晕、冻结、麻痹、定身、恐惧、沉默及限时减速按类别独立抗性。命中起计实际时长×2，重复施加直接拒绝，不刷新原控制或延长抗性。先天护盾破裂的强制瘫痪、瞬时位移和持续标记附带的被动减速保留原机制。
- 按当前、最大或已损生命计算的伤害对 BOSS 取 15%，中毒、梦魇按原上限封顶后再折算。替换冻结、恐惧旧首领衰减，攻击倍率型剧毒及羁绊直伤不变。
- 标准构建、数据导出、SEO 通过。首领抗性、伤害、属性羁绊、特殊道具、首领计分测试 40/40 通过。隔离浏览器验证控制重入、不同控制并存、百分比与直伤及一万生命一层中毒（普通 121，首领 18）。能力测试 59/76，失败 17 项与 alpha.159 日志一致。未穷举所有队长组合。

### v0.43.0-alpha.163 — 2026-12-21

- 近战与冲刺队员自身离队上限为攻击范围×6，限制在 500 至 1200 码。已锁定目标相对队员及队长的有效距离放宽 25%，首次索敌保持四倍。丢失目标原地搜索 1 秒，PP 不足或自身越界立即归队，归队期间不重新接敌。
- 近战半径在其他修正后增加碰撞半径超出 14 码部分的一半，上限 12 码。树木不再阻挡移动、寻路和通行检测，保留投射物碰撞。
- 标准构建、导出、SEO 通过。隔离浏览器核对凤王初始半径 71.84、重新接敌与等待归队，验证树木及岩石碰撞。五组回归测试 22 通过、27 失败，另测树木通过。对照 alpha.162 同组 20 通过、27 失败，失败用例一致。未覆盖所有地图与招式组合。

### v0.43.0-alpha.162 — 2026-12-21

- 自动模式仅接管队长移动，移除当前技能栏强制释放，保留原点击、开关、自动释放逻辑及手动走位。同步三语设置和公告。
- 标准构建、数据导出、SEO 生成及自动模式测试 2/2 通过。隔离浏览器在 dev.html 验证自动走位、手动覆盖和点击单次释放。
- 近战行为排查（未调整）：浏览器中固定满 PP、单目标、无射程修正，凤王和穿山鼠初始攻击半径均为 63，距队长 330、敌距队长 377 时出击，队长反向移动 2 后均归队，移回仍归队。仅复现边界条件，未复现原战局。

### v0.43.0-alpha.161 — 2026-12-21

- 85 件属性道具说明标注羁绊前置条件，其中 4 件标注六人档位。保留 23 件独立效果的原说明，未修改战斗逻辑。
- 标准构建、数据导出、SEO 生成及羁绊测试 8/8 通过。浏览器核对图鉴 108 条、条件数量及暗黑施加概率文案，未逐件复查游戏内排版。

### v0.43.0-alpha.160 — 2026-12-21

- 统一 108 件属性道具的说明格式，直接标出增减量及距离单位，移除策略点评。仅调整文本，未改变战斗计算。
- 标准构建、导出、SEO 生成和羁绊测试 8/8 通过。浏览器检查图鉴 108 条及半径、寄生倒计时示例，未逐件复查游戏内排版。

### v0.43.0-alpha.159 — 2026-12-21

- 远征新增 108 件单局不重复的属性特殊道具，按队长持有情况生效。草 10、电 9、火和飞行各 7、水冰格斗毒妖精各 6，其余九系各 5。提供中英西三语名称、说明和属性／功能标签。数据导出共 264 件。
- 草系支持快爆与延时叠层，电系支持多跳、少跳翻倍与逐跳增伤。羁绊直伤的专用暴击、穿透与招式加成分开计算。岩屑基础上限 5，碎石袋与山岩匣可叠加到 20。原格斗眩晕没有独立首领衰减，巨兽战锤改为对首领和传说额外延长 1.5 秒。
- 图标来自 [Pixel Search](https://huggingface.co/spaces/cfahlgren1/pixel-search)，108 个独立图标在本地加载。检索词、素材编号见 js/data/bond-items.js，来源说明见 new_texture/pixel-search/NOTICE.md。
- 标准构建、数据导出及 Python 3.14 SEO 生成通过。属性羁绊、特殊道具、伤害分区、商店、小队特性、训练家天赋六组测试 72/72 通过。隔离浏览器核对 108 件中文道具与图标、商店购买和去重、火种爆炸普通／暴击／双倍防御伤害（46／69／23）。
- 已知限制：能力测试 59/76 通过，17 项失败与 alpha.155 留存日志的失败用例一致。尚未遍历全部组合或进行长局平衡性测试。

### v0.43.0-alpha.158 — 2026-12-20

- 仅火种爆炸、寄生爆炸、闪电链各跳和恶系聚怪爆发标记 typeBondDirect。保留同属性平均双攻、星级权重、固定系数及层数倍率。按原触发者自身属性计算果实，按伤害属性匹配道具，两者加算后乘原始属性相性。跳过天气、通用增伤、超能力易伤和 Boss 破盾眩晕增伤等额外倍率。
- 各目标独立判定 5% 暴击，暴击伤害固定 1.5 倍。采用物防与特防内部倍率的算术平均值，独立穿透为 0。保留目标护盾、Mega 和 Boss 减伤。中毒、生命流失、王冠脉冲与普通攻击沿用原结算。
- 验证：test_damage_buckets、test_type_bonds_v2、test_expedition_damage、test_trainer_talents、test_pool_and_shop 共 51/51 通过。修正伤害快照测试的三只合成前置条件。标准构建、数据导出、Python 3.14 SEO 生成成功。
- Edge 本地 dev.html 使用内存数据库、固定随机值和测试敌人验证火种爆炸，常规、暴击、双防均值翻倍时分别扣血 28、41、14，与预期一致。其他三种直伤通过自动化测试覆盖，未做整局平衡模拟。

### v0.43.0-alpha.157 — 2026-12-20

- 商店、小队列表和卡池隐藏蛋组标签，移除小队蛋组页签及卡池蛋组选项。商店候选与队员详情保留蛋组信息，底层标签及匹配数据不变。
- 属性羁绊触发图标移至空中绘制层，状态提示与范围爆发独立限频。火种引爆显示扩散火环、火焰和余烬，恶系显示收缩波纹，补充多种状态首次施加和龙鸣阶段提示。保留弱化特效设置、40 条队列上限及战斗数值。
- 18 种徽章、18 种王冠和全属性共鸣仅在队长 trainerRank 达到 3 后进入候选，包括重掷与断点待选项。普通与强化计数均为 +1，伙伴赠送、脉冲不变。旧局已发放的徽记不做回溯扣除。更新三语说明及公告。
- 验证：test_pool_and_shop、test_squad_traits、test_trainer_talents、test_type_bonds_v2 共 46 项通过。将旧减伤测试期望同步为现行 1/(1+减伤倍率) 公式，未改动减伤逻辑。标准构建、数据导出及 Python 3.14 SEO 生成成功。
- 隔离内存数据库与 Edge 本地 dev.html 验证商店和小队卡片及详情，二星与三星分别抽取 120 组候选，二星无计数潜能，三星可出现。通过强制连续触发火种检查战斗画面。未覆盖全部设备与高密度战斗帧率。

### v0.43.0-alpha.156 — 2026-12-20

- 49 个招募家族改为全队每招募 2 只触发一次，进度随断点保存。49 个自身击杀家族改为精英关卡胜利时触发，基础倍率为 3，乘以品质和星级后向下取整。保留旧覆盖 ID 映射和小队 90 击杀事件。战斗离场动画期间的特性资源计入战报。
- activeTags 和 topActiveType 统一要求属性羁绊计数至少为 3。33 个刷新家族改为下 N 次刷新各减 1 金币，次数累加，最低 0，按正常刷新推进价格阶梯。免费次数优先，余额不足不扣折扣。旧存档已有的免费次数及队长技能免费刷新保留。
- 同步配置导入、三语特性说明、图鉴、商店及公告。标准构建、数据导出和 Python 3.14 SEO 生成成功，导入校验覆盖 509 个家族、966 只宝可梦。
- 验证通过：test_squad_traits、test_type_bonds_v2、test_pool_and_shop 合计 30/30。Edge + Playwright 在内存数据库和本地 dev.html 验证招募、2/3 人门槛、精英胜负、清空测试波次后的胜利战报及刷新折扣扣费。
- 已知限制：test_abilities 17 项、test_economy 1 项失败，原版 alpha.155 隔离复测相同 18 项均失败，涉及旧能力、联机、抽卡和精英比例等断言。本次未调整这些系统，未进行整局平衡模拟。

### v0.43.0-alpha.155 — 2026-12-18

- **队员特性触发条件平替**：
  - [trait_rework_index.json](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/data/trait_rework_index.json)、[import_trait_rework.cjs](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/tools/import_trait_rework.cjs)、[squad-traits.js (data)](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/squad-traits.js)、[squad-traits.js (system)](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/squad-traits.js)、[player.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/entities/player.js) 与 [dex-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/dex-ui.js)：
    - 将 49 个家族的 `star_up`（队伍宝可梦升星时）平替为 `captain_lvl_3`（队长每提升 3 次等级），在 `Player.gainXp` 队长升级时累加 `captainLevelProgress` 触发并持久化至断点快照；保留原倍率与旧覆盖 ID 别名兼容。
    - 将 49 个家族的 `recruit_3`（每招募 3 个宝可梦）平替为 `recruit`（招募宝可梦时），每次招募宝可梦时立即触发。
- **经验罐显示整数化**：
  - [expedition-loot-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/expedition-loot-ui.js) 与 [expedition-event-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/expedition-event-ui.js) 新增整数格式化 `fmtInt`（`Math.round`），将战后结算页「宝可梦经验、拾取、罐中提取、特性、存罐、余量」及事件侧栏宝可梦经验进度全部改为整数显示（内部 `takeStoredXp` 仍保留小数精度以免损失 `+5%` 经验提取卡收益）。
- **幸运系数排除蛋组凭据加固**：
  - [run-luck.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/run-luck.js) 在 `squadTagWeights`、`filterItemsForTag` 与 `matchesMonTag` 中明确排除 `eggs` 类别，确保隐藏幸运系数仅以部署队伍的职业标签与属性标签作为优先推送凭据，绝不以蛋组作为推送依据（保持对外隐藏，不写入玩家公告）。
- **验证**：
  - 单元测试：[test_squad_traits.cjs](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/tools/test_squad_traits.cjs)（更新 `captain_lvl_3` / `recruit` 校验并新增 `RunLuck` 排除蛋组测试）、`test_type_bonds_v2.cjs`、`test_pool_and_shop.cjs`、`test_server.cjs`、`test_p2p.cjs` 全部通过。
  - 浏览器实测：使用 Playwright（Edge）验证战后经验罐小数入参渲染为纯整数、图鉴特性卡显示「队长每升3级／招募宝可梦时」、零 JS 报错。
  - 构建：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部成功。

### v0.43.0-alpha.154 — 2026-12-18

- **重写 18 种属性羁绊表述**：
  - [type-bonds.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/type-bonds.js) 重写全部 18 种属性羁绊（3 人 / 6 人共 36 条）的中／英／西三语文案，保留准确触发概率与核心因果句式（如「造成伤害20%标记敌人，被标记的敌人受到下次一般系伤害提高80%」「一般系宝可梦的最大生命提高40%（层数>100时对所有队员生效）」），去除过度压缩的生硬缩略表达与重复 `+` 号，保留全部随叠层变化数值的 `.bond-scale-val` 高亮分词。
- **修复 `formatKey` 数值重载**：
  - [type-bonds.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/type-bonds.js) 使 `G.TypeBondDefs.formatKey(key, valOrNodes, level)` 同时兼容数值入参（用于小队详情弹窗与图鉴数值预览表）和插值节点数组入参，消除两处界面中的 `NaN` 格式化缺陷。
- **验证**：
  - 单元测试：`node --test tools/test_type_bonds_v2.cjs`（新增 `formatKey` 数值/数组双入参非 `NaN` 校验）全部通过。
  - 浏览器实测：使用 Playwright（Edge）验证局外羁绊图鉴与局内小队羁绊栏新文案渲染、滑块联动与零 `NaN`、零报错。
  - 构建：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部成功。

### v0.43.0-alpha.153 — 2026-12-18

- **属性羁绊全面重置（Sheet2，3 / 6 门槛）**：
  - [type-bonds.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/type-bonds.js) 与 [type-bonds.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/type-bonds.js) 完整按 `docs/羁绊设计文档.xlsx` Sheet2 重写全部 18 种属性羁绊（移除旧版 2 / 5 机制，不做旧版兼容）：门槛改为 `3 / 6`，插值节点 `0 / 100 / 300`，支持 `level > 100` 时 6 人羁绊对全队生效的扩展判定（同时严格限定仅对应属性宝可梦计为平均攻防参与者）。
  - 实现星级权重修正与平均攻防计算：`starWeightMult(type)` 对对应属性参与者按 `1★=1 / 2★=3 / 3★=9` 求和，`W=1` 时为 `1×`、`W=54` 时线性增至 `5×`，`W>54` 后对数衰减增长（`5 + 4 * Math.log1p((W - 54) / 53)`）；`avgAttack(type)` 与 `avgDefense(type)` 分别用于火/草/电/毒/恶衍生伤害及钢系全队护盾结算。
  - 状态图标与触发特效统一采用 `G.Icons.draw(ctx, 'type:' + type, ...)` 渲染对应属性图标。
- **独立「属性羁绊乘区」与战斗／世界系统接入**：
  - [player.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/entities/player.js) 在 `attackParts`、`maxHpParts`、`defenseParts`、`agilityParts`、`staminaParts` 中引入独立 `typeBond` 加算乘区（`G.TypeBonds.statFactor(this, key)`）；接入水 6 损血回复（`missingHpRegen`）、钢 3 全队护盾吸收（`hurt` 阶段 4）与妖精 6 致命复活（`hurt` 濒死判定）。
  - [enemy.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/entities/enemy.js) 接入飞行 3 失重击退倍率（`knock` 传入目标）、龙 3 跨战龙鸣双防穿透（`penetration`）、冰 6 >100 减速延长（`controlDuration`）与毒 6 持续伤害频率提升（`dotRate`）。
  - [projectile.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/entities/projectile.js) 接入飞行 6 投射物体积放大（碰撞半径与视觉缩放）；[move-pp.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/move-pp.js) 接入钢 6 最大 PP 上限加成；[world.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/world/world.js) 在摧毁岩石时触发岩 6 攻击增益；[squad-bonds.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/squad-bonds.js) 接入冰 6 控制时长延长，并为 `tiersFor` 输出叠层数值分词数组 `parts`。
- **小队羁绊栏、羁绊图鉴与全羁绊叠层数值高亮**：
  - [squad-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/squad-ui.js)、[dex-catalog.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/dex-catalog.js)、[expedition.css](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/css/expedition.css) 与 [pokedex.css](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/css/pokedex.css) 同步更新属性羁绊 `3 / 6` 门槛、精简清晰的卡片词条展示及当前结算详情，并使用 `.bond-scale-val` 对全部属性羁绊与职业羁绊中随叠层变化的数值做高亮强调。
- **验证**：
  - 单元测试：新增 [test_type_bonds_v2.cjs](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/tools/test_type_bonds_v2.cjs) 覆盖星级权重、独立乘区、18 属性核心机制及叠层数值分词；并运行 `test_pool_and_shop.cjs`、`test_server.cjs`、`test_p2p.cjs`、`test_capture_gacha_research.cjs`。
  - 浏览器实测：使用 Playwright（Edge）验证局内小队羁绊栏（3 / 6 门槛与叠层数值高亮）及局外羁绊图鉴滑块联动与渲染无报错。
  - 构建：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部成功。

### v0.43.0-alpha.152 — 2026-12-18

- **候补仓库卡片防溢出优化**：
  - [squad-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/squad-ui.js) 与 [expedition.css](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/css/expedition.css) 为备选仓库卡片（`bench === true`）新增单行 `.squad-warehouse-head`，将宝可梦名字与星级（`★`）合并至同一行并收紧立绘尺寸与卡片内间距（同步适配横屏移动端），解决顶部加入 DP 行后候补卡片内容溢出的问题（出战编队卡片样式保持不变）。
- **移除所有玩法内容对段位的限制**：
  - [league-rank.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/league-rank.js) 将 `G.LeagueRank.rules()` 中的 `types`、`traits`、`eggs`、`eggTags` 全部设为无条件开启（`true`）；[expedition-training.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition-training.js) 移除 `permitted()` 中 `tier >= 4` 的段位门槛。从 R1 起所有属性羁绊、首领纹章、队员特性、蛋组标签／蛋组羁绊及技能修炼功能全部开放。
- **验证**：
  - 单元测试：[test_pool_and_shop.cjs](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/tools/test_pool_and_shop.cjs)（新增 R1 全内容开放校验，8/8 通过）、`test_server.cjs`（18/18）、`test_p2p.cjs`（6/6）全部通过。
  - 浏览器实测：使用 Playwright（Edge）验证备选仓库 3★ 长名字宝可梦卡片名字与星级同行且 `scrollHeight <= clientHeight` 零溢出，以及 R1 段位小队页显示全部羁绊页签与属性／蛋组／特性。
  - 构建：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部成功。

### v0.43.0-alpha.151 — 2026-12-18

- **修复「进度已在本机保留……」提示反复刷屏问题**：
  - [server-client.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/net/server-client.js)：
    - 修复 `upload()` 成功后重置 `lastError = 0` 与 `retryDelay = 2000`、紧接着 `retryRuns()` 遇到永久 4xx 失败又弹窗并 2 秒后重跑形成的死循环刷屏。
    - 新增 `isPermanentClientError(e)`：对 4xx（排除 401/408/429）永久拒绝的待补交对局回执直接清理（`removeReceipt`），对非 409 的失效 `pendingSave` 清理快照且不进入无限重试，并对同类/高频同步失败 Toast 增加 60s / 12s 防抖冷却。
  - [server.cjs](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/server/server.cjs)（`/api/run/start`）：修复选择进化形态宝可梦作为队长时 `G.MonProgression.rootFor(+d) === b.dex`（将 `rootDex` 与进化 `dex` 比较）导致误报 `400 Run not unlocked` 的问题，改为与 `rootDex` 及 `s.owned[b.dex]` 正确匹配。
  - [domain.cjs](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/server/domain.cjs)：在消耗掉当前 `partner` 的最后一张邀请函时平滑回退 `s.partner`，不再因 `400 Partner not owned` 阻塞存档同步。
- **验证**：
  - 单元测试：`node --test tools/test_server.cjs tools/test_p2p.cjs` 全部通过；重启本地自建服务 `node server/server.cjs`（`127.0.0.1:8000`）以加载最新服务端代码。
  - 构建：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部成功。

### v0.43.0-alpha.150 — 2026-12-18

- **修复低难度续档误刷生得护盾 BOSS**：
  - [difficulty.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/difficulty.js) 将 `G.Difficulty.current` 初始默认值由 `4` 修正为 `1` 并新增 `G.Difficulty.restore(stars)`。
  - [game.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/game.js)（`st.difficulty` 与 `restoreCheckpoint`）与 [expedition.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition.js)（`begin`、`startBattle`、`restoreData`）在开局、续档恢复和开战时完整保存并同步 `run.stars` / `challenge.stars` 至 `G.Difficulty.current`，防止刷新续玩 1★–3★ 远征时难度回落至 `4★` 进而误触生得护盾与 4★ 敌人倍率。
  - [boss-combat.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/boss-combat.js) 的 `innateEnabled` 在远征模式下优先读取 `run.stars` / `challenge.stars`。
- **移除远征模式中旧版时间驱动「怒气护体（`bossGuard`）」**：
  - [boss-combat.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/boss-combat.js) 将旧版 20 分钟幸存者模式遗留的 `enabled`（`e.spawnTime >= 480`）限制为非远征模式生效（`!e.expedition && !G.Expedition?.active`），避免远征累计时间超过 8 分钟后 BOSS 半血触发最高 85% 动态减伤及每秒 14% 血量硬帽（导致击碎生得护盾后仍出现巨额减伤甚至吞伤）；经典联机／非远征模式保持原逻辑兼容。
- **全面排查并修复同源时间驱动老版本遗留问题**：
  - [difficulty.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/difficulty.js)：`record` 在远征模式（`mode === 'q'`）通关阿尔宙斯时写入 `expedition: true`，并在 `normalize` / `merge` 中放行 `expedition === true`，修复 20 分钟内速通第 60 天阿尔宙斯后在重登或存档校验时因 `best <= 1200` 被误抹除 `won: true` 奖牌的问题（仍继续拦截伪造的非远征短时长通关记录）。
  - [game.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/game.js)：远征战斗 BGM 改为读取 `G.World.biome`（按天数切换），修复因旧版 240s 定时切换停用导致战斗音乐始终停在 Biome 0 的问题。
  - [expedition.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition.js)：`startBattle` 开战时调用 `G.Weather?.reset?.()`，防止旧版累计时间触发的随机天气跨天残留到下一场战斗。
- **验证**：
  - 单元测试：新增回归测试并运行 `tools/test_pool_and_shop.cjs`、`tools/test_score_boss.cjs`、`tools/test_alpha67_mechanics.cjs`、`tools/test_server.cjs`、`tools/test_p2p.cjs`、`tools/test_capture_gacha_research.cjs` 全部通过。
  - 构建：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部成功。

### v0.43.0-alpha.149 — 2026-12-17

- **家族限定均匀可学技能库（1+3+3）**：
  - [moves.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/moves.js) 重构 `G.Moves.poolFor(mon)` 并新增 `G.Moves.basePoolBreakdown(mon, save)`：每个宝可梦家族的可学技能库固定为「1 个生得技能 + 3 个主属性公有技能 + 3 个一般属性公有技能」；双属性宝可梦改为「1 个生得技能 + 3 个主属性公有技能 + 3 个次属性公有技能」（不再包含一般属性）；单一般属性宝可梦为「1 个生得技能 + 6 个不重复一般属性公有技能」。
  - 跨全图鉴 509 个家族按各属性当前使用次数最少优先、结合稳定哈希打破平局的确定性分配策略，确保所有 18 个属性公有技能在家族间的出现频次极差 `≤ 1`。
- **研究 3 解锁家族生得技能学习机（TM）与演示动画**：
  - [research.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/research.js) 将研究 3（`diff5`）奖励升级为该家族生得技能学习机 + 200 联盟币，新增 `TM_TASK_ID`、`familyInnateIds`、`tmInfoForFamily` 与 `unlockedInnateTMs`；已解锁的学习机自动合入所有包含该技能属性的宝可梦 `G.Moves.poolFor(mon)`（向后兼容旧存档已领取的研究 3）。
  - [dex-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/dex-ui.js) 与 [pokedex.css](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/css/pokedex.css) 新增学习机解锁动画弹窗（`showTmUnlockAnimation`，含属性色光盘旋转入场、冲击波环与星芒粒子，兼容静谧模式与减少动态设置），并在图鉴「招式」与「研究」页标注学习机来源与回看入口。
- **技能专精与队员技能更换两步弹窗交互**：
  - [expedition-training-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/expedition-training-ui.js) 与 [expedition.css](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/css/expedition.css) 将 `specialize` 与 `replace` 界面重构为两步流程：主界面先展示队伍宝可梦卡片及当前招式／专精状态，点击目标宝可梦后弹出独立 3 选 1 弹窗（含队长多招式切换、写生即时专精与返回重选），其余修炼模式保持原交互不变。
- **验证**：
  - 单元测试：运行全图鉴 966 物种 / 509 家族技能池均匀分布、研究 3 学习机跨同属性解锁校验、`tools/test_capture_gacha_research.cjs`、`tools/test_pool_and_shop.cjs`、`tools/test_server.cjs`、`tools/test_p2p.cjs` 全部通过。
  - 浏览器实测：使用 Playwright（Edge）本地验证图鉴研究 3 领取弹出学习机动画并即时扩充同属性招式池，以及技能专精与队员技能更换「先选宝可梦 → 弹出 3 选 1 弹窗 → 确认执行」全流程无报错。
  - 构建：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部成功。

### v0.43.0-alpha.148 — 2026-12-17

- **BOSS 曲线校准、精英波次平滑与无尽（C4+）增速对齐**：
  - [expedition-rules.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition-rules.js) 与 [expedition.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition.js) 调整 BOSS 血量公式：`def.hp` 线性斜率由 `3 × (350 + day × 24)` 下调为 `3 × (350 + day × 16)`，`sc.hp` 系数由 `×1.6` 下调为 `×1.35`，`boss/rift` 的 `kindMult` 调整为 `C1 1.15 / C2 0.72 / C3 0.55 / C4+ 0.55 × 1.04^(cycle-3)`；1★ 难度纯小队中期号（无潜能/无道具）在 D40/D60/D80 BOSS 战力比由 `0.37× / 0.24× / 0.09×` 对齐至 `0.93× / 1.01× / 0.86×`（靠走位与合理阵容可险胜）。
  - [expedition-rules.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition-rules.js) 将无尽期（C4+）`cycleBoost` 底数由 `3.0` 调整为 `2.15`（`13.2 × 2.15^(cycle-3)`），使 C3→C4 怪物需求增幅（普通 `2.61×` / BOSS `2.78×`）与纯小队滚雪球增速（P2 `2.13×–2.54×` / P3 `2.32×–2.81×`）匹配。
  - [expedition-rules.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition-rules.js) 与 [economy_config.json](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/config/economy_config.json) 平滑 C2–C3 精英波次：`elite` 的 `kindMult` 由 `1 / 1.3 / 1.6` 调整为 `1 / 1.08 / 1.15`，`eliteEnemyRatioByCycle` 由 `[0.25, 0.35, 0.5]` 调整为 `[0.2, 0.25, 0.3]`（C3 精英相对同日普通波次由 `6.4×` 回落至 `3.2×`）。
- **属性羁绊衍生伤单位错位修复**：
  - [type-bonds.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/type-bonds.js) 为 `base(type)` 与钢系 `contact` 反伤补齐技能倍率量级系数 `SKILL_SCALE = 12`（对齐普攻技能 `m.dmg` 量级），解决属性羁绊衍生伤害长期不足 `0.7%` 的量级错位问题。
- **升级果实系统修复、稀有度分级、幸运偏好与战前禁用界面**：
  - [league-rank.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/league-rank.js) 取消 `advancedFruits` 的 R4 段位隐藏锁（已通过卡包解锁即可生效），修复满卡包毕业号在低段位或特定组合下刷不出技能果实的问题；[expedition-growth.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition-growth.js) 同步修复 `berries` 基础全队果实未对队长生效的问题。
  - [expedition-growth.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition-growth.js)、[levelup.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/levelup.js)、[run-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/run-ui.js) 与 [style.css](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/css/style.css) 新增升级果实 5 档稀有度（普通 `×1` 35%、优良 `×1.2` 50%、稀有 `×2` 10%、史诗 `×3` 4%、传说 `×5` 1%）及对应卡片渐变背景色与徽标，按实际倍率同步缩放显示数值与生效属性；接入本局隐藏幸运系数（`RunLuck`）对出战阵容标签的技能／属性果实偏好。
  - [db.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/core/db.js)、[domain.cjs](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/server/domain.cjs)、[expedition.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition.js) 与 [expedition.css](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/css/expedition.css) 在战前准备界面新增「成长果实禁用设置」（`prepFruits`），支持按单个或分类一键启用／禁用任意已解锁的非基础果实并持久化至存档（基础三果固定启用）。
- **移除 BOSS 道具池中的技能专精与技能联结道具**：
  - [items.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/items.js) 移除 BOSS 道具 `masterytm`（专精学习机）与 `linker`（技能联合器）及 `rewardChoices()` 中的特殊白名单；[developer.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/developer.js) 调试按钮改为直接递增 `specTokens`。
- **验证与构建**：
  - 300 局 D1–D80 蒙特卡洛复测（1★ 纯小队无潜能无道具）：P2 D60 通关率由 `4.7%` 提升至 `45.0%`（含神眷 `53.3%`），P3 D60 通关率由 `38.0%` 提升至 `85.0%`（含神眷 `95.0%`）、D80 存活率由 `0.7%` 提升至 `31.7%`。
  - 单元测试：`node --test tools/test_server.cjs`（18/18）、`tools/test_p2p.cjs`（6/6）、`tools/test_pool_and_shop.cjs`（5/5）全部通过。
  - 本地 Edge Playwright 实测验证：战前果实禁用 UI（39 枚非基础果实含 9 枚技能果实、点击禁用持久化）、R1 满卡包稳定刷出技能果实、被禁用果实零漏出、6000 次抽样稀有度分布 `35.7% / 49.2% / 10.1% / 4.0% / 1.0%`、5 档卡片样式、队长吃基础果实、`TypeBonds.base` `×12` 与 BOSS 道具移除全部通过。
  - 构建产物：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部通过。

### v0.43.0-alpha.147 — 2026-12-17

- **精英战斗失败不再掉落道具**：
  - [expedition.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition.js) 修复 `finishBattle()` 中 `run.kind === 'elite'` 未校验 `cleared` 的缺陷，改为 `cleared && run.kind === 'elite'`，确保精英战斗超时或队长阵亡失败时掉落 `0` 件道具，仅全歼胜利后才发放精英道具奖励。
- **裂隙失败不损失训练家生命及提示修正**：
  - 核查裂隙超时（`beginBattleOutro(false)`）与队长阵亡（`onCaptainDown()`）两条路径，均保持 `damage.applied = 0`（不扣除训练家生命）；同步修正 [expedition.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition.js)（`finishBattle` 备注与 `showBattleResult` 横幅）及 [expedition-loot-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/expedition-loot-ui.js) 战报页中对裂隙失败的文案，明确显示「不损失训练家生命」。
- **核查与清理 `0.25` 等小数训练家生命残留**：
  - 全局核查确认当前新对局已不存在任何恢复、抵扣或损失 `0.25`／小数训练家生命的生效机制（初始生命 `4`、未清场扣 `1`、护心护盾抵消 `1`、应急伤药箱 `+1`/`+1`、神眷时刻回 `1` 均为整数）。
  - 清理 [trainer_talents.json](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/config/trainer_talents.json) 中已禁用潜能 `gold_blaze_instinct` 残留的 `battleEndHealSquadHp: 0.25 / 0.5` 字段，并将 [developer.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/developer.js) 调试输入框步长调整为 `1`。
- **更新日志、构建与验证**：
  - 更新 [changelog.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/changelog.js) 与 [lang-zh.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/lang-zh.js)；在 [test_battle_result.cjs](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/tools/test_battle_result.cjs) 新增裂隙超时／队长阵亡不损训练家生命、精英战失败不掉道具与精英全歼正常掉道具的回归测试。
  - 单元测试：`node --test tools/test_battle_result.cjs tools/test_expedition_supplies.cjs` 全部通过。
  - 构建产物：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部通过。

### v0.43.0-alpha.146 — 2026-12-17

- **队伍页面与商店页面队员宝可梦卡片最上方新增 DP 值显示**：
  - [squad.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/squad.js) 新增无副作用的 `previewMember(dex, rank, moveId)` 工厂函数（保持 `nextId` 不变），与 [squad-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/squad-ui.js) 的 `showCandidateDetail()` 共享同一预览数据源。
  - [player-stats.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/player-stats.js) 新增 `dp(p)` 与 `dpForCandidate(dex, rank, moveId)`：严格沿用 `player.js:attackFor()` 的实战双攻混合权重（特攻技能 `spa × 0.65 + atk × 0.35`，物攻技能 `atk × 0.65 + spa × 0.35`）与详情面板 `PlayerStats.move(p, m)` 的技能倍率／冷却时间，按 `Math.round(attackBlend × power ÷ cd)` 取整输出（不显示小数），不计入道具等战斗临时或最终增伤乘区；辅助类技能返回 `null` 并显示 `DP —`。
  - [squad-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/squad-ui.js) 在队伍页面出战与候补队员卡片（不含队长）最上方新增 `.squad-card-dp` 行；[expedition.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition.js)（宝可梦商店与野外探险）及 [expedition-market-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/expedition-market-ui.js)（流浪商人）在招募宝可梦卡片最上方新增 `.shop-card-dp` 行，并在 [expedition.css](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/css/expedition.css) 适配桌面端、手机竖屏与手机横屏排版。
- **更新日志、构建与验证**：
  - 更新 [changelog.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/changelog.js)（西语／英语）及 [lang-zh.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/lang-zh.js) 中文映射；在 [test_pool_and_shop.cjs](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/tools/test_pool_and_shop.cjs) 新增 DP 计算、取整、辅助返回 `null`、升星增长及不受最终增伤道具影响的单元测试。
  - 单元测试：`node --test tools/test_pool_and_shop.cjs tools/test_expedition_supplies.cjs` 全部通过。
  - 构建产物：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部通过。
  - 浏览器自动化验证（Playwright Headless Edge）：验证宝可梦商店、流浪商人、队伍出战与候补队员卡片最上方均正确渲染整数 DP（队长卡不显示 DP），并与点击展开该宝可梦详情面板后的 `attackFor × power ÷ cd` 完全一致，全程 `0` page errors。

### v0.43.0-alpha.145 — 2026-12-17

- **移除「长征之路卡包」永久加成「凯旋补给（`expedition:clearHeal`）」**：
  - [expedition-cards.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/expedition-cards.js) 从 `PERKS` 中移除 `clearHeal`（「凯旋补给」）。
  - [card-packs.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/card-packs.js) 将 `expedition:clearHeal` 标记为 `legacyClearHeal`（`retired: true`），移出「长征之路卡包」可抽取列表，同时兼容历史存档与旧待选卡包平滑迁移。
  - [expedition-supplies.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition-supplies.js) 在 `battleEnd()` 中移除全歼后的 `clearHeal` 训练家生命回复逻辑，确保新旧对局均不再触发战后自动回血。
- **更新日志、构建与验证**：
  - 更新 [changelog.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/changelog.js) 与 [lang-zh.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/lang-zh.js)，并在 [test_expedition_supplies.cjs](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/tools/test_expedition_supplies.cjs) 新增 `clearHeal` 退役及全歼不回血断言。
  - 单元测试：`node --test tools/test_expedition_supplies.cjs tools/test_server.cjs` 全部通过。
  - 构建产物：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部通过。

### v0.43.0-alpha.144 — 2026-12-16

- **新增购买宝可梦特效、音效与动画**：
  - [expedition-event-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/expedition-event-ui.js) 新增共享的 `playRecruitFx()` 与 `playItemBuyFx()`，仅采用 GPU 合成属性（`transform`/`opacity`），并在 `860ms` 内自动销毁 DOM 节点；自动尊重低动效设置（`G.Settings.get('calm')`）与系统 `prefers-reduced-motion: reduce`。
  - [expedition.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition.js)（宝可梦商店 `buy()`、野外探险捕获）与 [expedition-market-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/expedition-market-ui.js)（流浪商人招募、命运道具商店购买）接入购入特效与 `G.Audio.sfx('buy')`：卡片原地触发品质色双层扩散波环、星点粒子、`+1 已入队`／`★ 合成升星！` 浮标、已购卡片高光、金币栏脉冲，以及飞向顶部「查看小队」按钮并触发抵达弹跳反馈的精灵球光球。
- **新增商店刷新与开单卡牌重新出现动画**：
  - [expedition.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition.js) 与 [expedition-market-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/expedition-market-ui.js) 通过一次性动画标记（`shopRefreshAnim`／`marketRefreshAnim`）驱动 `.shop-cards-grid.is-refreshing` + `.shop-mon-card.shop-card-deal`（按 `--deal-idx` `0/1/2` 错峰 `70ms` 入场 + 扫光伪元素）。
  - 仅在进入宝可梦商店、手动刷新宝可梦商店、刷新命运道具商店或选定流浪商人服务时触发；切换锁定整店或购买卡片不会误触重播。样式集中位于 [expedition.css](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/css/expedition.css)。
- **统一远征升级果子名称与文案为「全队xxxx」**：
  - [levelup.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/levelup.js)、[expedition-growth.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition-growth.js)、[expedition-cards.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/expedition-cards.js)、[run-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/run-ui.js) 与 [lang-zh.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/lang-zh.js)／[lang-en.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/lang-en.js) 将远征升级的全部成长果子（生命／双攻／双防／暴击／爆伤／属性／技能／号位／激素）统一为 `全队xxxx` 命名、标签与描述，移除「半效」「现有及未来队员」等旧文案（数值成长倍率保持不变）。
- **移除战后随机邀请宝可梦机制与结算栏目**：
  - [expedition.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition.js) 移除 `battleCompanion()` 调用与 `lootCompanionPreview()`，`finishBattle()` 固定置空 `run.companion` 与 `run.companionOffer`，同时将本局宝可梦池弹窗与准备页来源标注由「商店／战后邀请」统一为「商店」。
  - [expedition-loot-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/expedition-loot-ui.js) 移除结算页的 `companion()` 区块（「同行伙伴」栏目）；`economy_config.json` 将 `earlyCompanionBattles` 与 `clearCompanionChance` 归零，[league-rank.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/league-rank.js) 将 `companionChance` 归零。
  - [expedition-cards.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/expedition-cards.js)、[card-packs.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/card-packs.js) 与 [expedition-supplies.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition-supplies.js) 从「长征之路卡包」退役 `expedition:inviteChance`（「伙伴亲和」），旧存档平滑兼容并使 `inviteBonus()` 恒返 `0`。
- **更新日志、构建与验证**：
  - 更新 [changelog.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/changelog.js)（西语／英语）及 [lang-zh.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/lang-zh.js) 中文映射。
  - 单元测试：`node --test tools/test_expedition_supplies.cjs tools/test_pool_and_shop.cjs tools/test_server.cjs`（33/33 通过）与 `node --test tools/test_battle_result.cjs`（10/10 通过）。
  - 构建产物：`node tools/build.js`（`app.min.js?v=d988ad34d4`）、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部通过。
  - 浏览器自动化验证（Playwright Headless Edge）：验证 `http://127.0.0.1:8000/` 生产页加载与 `v0.43.0-alpha.144` 更新日志可见；验证宝可梦商店／命运道具商店／流浪商人的购买特效节点生成与自动清理、刷新错峰入场（及锁店／购买不误触重播）、升级果子卡片全部为 `全队xxxx` 且无 `半效`/`未来` 文案、战后结算无同行伙伴栏目且全程 `0` page errors。
  - 已知限制：当前仓库内 `test_abilities.cjs` 存在历史遗留用例与主干改动无关，本版本未触及特性模块。

### v0.43.0-alpha.143 — 2026-12-16

- **新增「命运」事件（权重 2）并清理常规事件池**：
  - [economy_config.json](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/config/economy_config.json) 与 [expedition-rules.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition-rules.js) 移除常规地图事件池中的道具商店（`item-shop`）、流浪商人（`peddler`）、野外探险（`wild`）、技能修炼（`training`）与宝可梦训练室（`pokemon-training`），新增「命运」事件（`fate`，权重 `2`；常规随机行权重现为 `battle: 10 / elite: 2 / shop: 5 / rest: 1.875 / fate: 2`，保留起点、关底 BOSS 与每周期 1 格裂隙区域）。
  - [expedition-rules.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition-rules.js) 与 [expedition.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition.js) 实现 8 个等权（初始 `1.0`）子命运事件池，每次触发后该子事件本局权重衰减为原来的 `50%`（`×0.5`）：
    1. **道具商店**：[expedition-supplies.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition-supplies.js) 出售 `3` 件唯一道具，单次进店仅可刷新 `1` 次，售价随天数线性递增（第 1 天 `12G` → 第 60 天及之后 `36G`）。
    2. **流浪商人**：沿用 5 种定向招募服务与 3 格宝可梦货架。
    3. **野外探险**：沿用免费捕获与仓库暂存规则，遭遇数量固定为 `3` 只。
    4. **队长技能修炼**：可选队长技能强化或队长新技能学习。
    5. **队员技能更换**：可选更换一名队员的技能。
    6. **技能专精**：可选专精一个技能；同时在 [specialization.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/specialization.js)、[expedition-training.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition-training.js)、[items.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/items.js) 与 [specialization-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/specialization-ui.js) 全局移除所有途径专精技能时的满级前置限制。
    7. **技能联结**：可选将队长的两个技能合并联结。
    8. **宝可梦训练室**：沿用特训、孵蛋与宝可梦突破功能。
- **统一全部非战斗事件 UI 布局**：
  - [expedition-event-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/expedition-event-ui.js) 抽出通用两栏壳层 `shell()`，[expedition.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition.js)（休整、野外探险）、[expedition-market-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/expedition-market-ui.js)（道具商店、流浪商人）、[expedition-training-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/expedition-training-ui.js)（命运技能修炼各子事件）与 [pokemon-training.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/pokemon-training.js)（宝可梦训练室）全部统一为新版宝可梦商店同款顶栏、左侧主舞台＋底部操作坞、右侧远征状态栏与移动端自适应布局（样式见 [expedition.css](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/css/expedition.css)）。
- **每周期固定属性与普通战斗 50% 刷出**：
  - [expedition-rules.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition-rules.js) 与 [expedition.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition.js) 为每个周期随机指定一种固定属性（新周期自动切换并提示）；本周期所有普通战斗刷新敌人时 `50%` 概率刷出该属性宝可梦，并在日程表、全部非战斗事件顶栏／侧栏、小队进度面板及战斗 HUD 全程可见。
- **更新日志与测试**：同步更新 [changelog.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/changelog.js)、[lang-zh.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/lang-zh.js)、[lang-en.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/lang-en.js) 与 [test_expedition_supplies.cjs](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/tools/test_expedition_supplies.cjs)。
- **验证**：
  - 单元测试 `test_expedition_supplies.cjs`、`test_economy.cjs`、`test_pool_and_shop.cjs`、`test_run_luck_and_shop.cjs`、`test_hearts_divine_grace.cjs`、`test_special_bonds.cjs` 共 40/40 通过。
  - 构建产物 `node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部成功。
  - 无头 Edge Playwright 验证 `/`（含 `v0.43.0-alpha.143` 公告）与 `/dev.html`：日程表固定显示周期属性且无已移除常规事件；休整与 8 个子命运事件全部采用 `.shop-redesign` 统一两栏布局且无横向溢出；命运道具商店 3 件唯一道具、第 1 天 12G 与仅限刷新 1 次生效；野外探险固定 3 只；Lv.1 技能可直接专精；普通战斗 200 次刷怪实测周期属性占比 `55.5%`（`111/200`）；无前端运行时报错。

### v0.43.0-alpha.142 — 2026-12-11

- **削弱光环类技能**：
  - [moves.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/moves.js)（`BLOOM_BALANCE.aura`）与 [combat.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/combat.js) 将公有光环类技能基础范围降至原来的 `75%`（`480 → 360`），基础冷却时间增加 `100%`（`2.0s → 4.0s`）。
  - [fixed-skills.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/fixed-skills.js) 将全部 36 个光环类生得技能的基础 `radius` 同步缩减至 `75%`（四舍五入）、基础 `cd` 同步增加 `100%`（×2）。
  - 同步更新 [changelog.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/changelog.js) 与 [lang-zh.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/lang-zh.js)。
- **验证**：按用户要求跳过自动化测试与浏览器测试；已完成 `node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 构建与产物检查。
- **已知限制**：`tools/test_bloom_rework.cjs` 中旧光环数值断言未随本次免测改动同步更新。

### v0.43.0-alpha.141 — 2026-12-11

- **小队页面新增「持有道具」按钮与本局特殊道具总览弹窗**：
  - [squad-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/squad-ui.js) 在小队编队页工具栏（`.squad-mode`，「本局宝可梦」按钮旁）新增 `#squad-items-btn`（「持有道具」按钮及当前持有总件数角标），点击打开 `#squad-items-modal` 弹窗展示本局队长持有的全部特殊道具（按唯一特殊道具 → 首领道具 → 可叠加道具及叠加件数排序）。
  - 弹窗展示每个道具的图标、本地化名称、叠加层数（`×N`）、唯一／首领标识、统一标签徽章与完整效果描述；顶部汇总持有种类与累计件数（若存在未消耗的专精学习器、招式连结器或队长特性禁用道具状态亦同步提示），并提供按分类（全部／唯一／首领／可叠加）、按当前持有标签与按关键词的即时筛选及重置功能。
  - [game.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/game.js) 在弹窗开启期间屏蔽底层 `T` 快捷键误关小队界面；[squad-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/squad-ui.js) 将 `itemsModalOpen` / `closeItemsModal` 接入 `back()` 与 `close()` 返回栈，按 `Esc` 或点击遮罩仅关闭道具弹窗并恢复焦点。
  - [expedition.css](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/css/expedition.css) 补充按钮与弹窗桌面／移动端响应式样式；同步更新 [changelog.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/changelog.js)、[lang-zh.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/lang-zh.js) 与 [test_pool_and_shop.cjs](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/tools/test_pool_and_shop.cjs)。
- **验证**：
  - 单元测试 `node --test tools/test_pool_and_shop.cjs tools/test_run_luck_and_shop.cjs tools/test_economy.cjs` 22/22 全部通过（含 `SquadUI.collectRunItems` 对唯一／首领／叠加道具排序、标签与待用代币验证）。
  - 构建产物 `node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部成功。
  - 无头 Edge Playwright 验证生产 `/`（含 `v0.43.0-alpha.141` 公告）与 `/dev.html` 桌面（`1280×760`）及移动竖屏（`390×844`）：空状态提示、8 种／12 件持有道具角标与汇总、分类／关键词筛选及重置、`Esc` 仅关闭弹窗且保留小队页面，均无横向溢出与前端报错。
- **已知限制**：超矮移动端横屏视口（`max-height: 520px`）下 `.squad-mode` 与「本局宝可梦」按钮一并隐藏以保障编队网格空间。

### v0.43.0-alpha.140 — 2026-12-11

- **重构宝可梦商店 UI 布局**：
  - 依据设计原型在 [expedition.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition.js)（`renderShop`）与 [expedition.css](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/css/expedition.css)（`.shop-redesign`）重构商店页面：桌面端采用「紧凑顶栏（标题／金币胶囊／小队快捷按钮）＋ 左侧 3 张等高招募卡与底部操作栏 ＋ 右侧 304px 远征状态栏（训练家经验与 5 色品质概率条、队长经验、训练家生命／护心护盾／队长生命、可点击交互的已激活潜能精灵球与详情盒）」两栏布局；同时移除冲突的旧 `.shop-room` 移动端规则，并在 [expedition-event-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/expedition-event-ui.js) 及战利品页切换时同步清理 `shop-redesign` / `is-locked` 类。
  - 移动端竖屏提供顶部可折叠状态条＋微缩品质概率条、3 张横向等高卡片与底部操作栏；移动端横屏提供 3 列紧凑卡片与单列右侧状态栏。
  - 标签区 `.shop-card-tags` 固定预留两行高度（桌面 `58px`、竖屏 `42px`、横屏 `40px`），单行标签自动居中，双行标签不再引起卡片高度抖动。
  - 移除界面中所有冗余说明文案，统一使用「训练家生命」称呼。
- **修复战后非战斗界面掉帧与卡顿**：
  - [expedition.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition.js) 与 [expedition-damage.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition-damage.js) 在非战斗状态跳过无效 DOM 属性重复写入与每帧数组分配，并在 `finishBattle` 中清理残余粒子特效 `G.FX.clear()`；[backpack-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/backpack-ui.js) 与 [squad-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/squad-ui.js) 增加 `classList.toggle` 状态守卫。
  - [game.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/game.js) 在全屏覆盖层（日程表／商店／编队／主菜单）开启时隐藏 `#game` 画布并跳过后台特效／动画步进与无意义重绘，单人弹窗暂停仅按状态变化重绘一次。
  - [ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/ui.js) 缓存精灵立绘像素裁剪框（`willReadFrequently`）、在静态画布首次绘制完成后移出 `live` 循环并将 UI 动画步进节流至约 `20 FPS`。
  - [dev.html](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/dev.html) 为 `#journey-content` 添加 `translate="no"` 避免 `i18n` MutationObserver 重复遍历已本地化节点；[style.css](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/css/style.css)、[trainer-talents.css](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/css/trainer-talents.css)、[league-rank.css](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/css/league-rank.css) 与 [expedition.css](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/css/expedition.css) 移除全屏 `backdrop-filter: blur()` 及全局 `body:has(...)` 选择器，并将匹配标签动画改为伪元素 `opacity` 合成层动画。
- **宝可梦商店刷新阶梯定价**：
  - [economy_config.json](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/config/economy_config.json) 新增 `shop.maxRefreshCost: 10`；[economy.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/economy.js) 实现 `baseRefreshTier(paidCount)` 并在 `refreshCost` 中按本次访问付费刷新次数递增：`1G × 2`（第 2–3 次）、`2G × 3`（第 4–6 次）、`3G × 4`（第 7–10 次）、`4G × 5`（第 11–15 次）……封顶 `10G`（叠加潜能减费与队长特性，保底 1G）。
  - [expedition.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition.js) 每次进入商店重置 `shopPaidRefreshes = 0` 并恢复首刷免费（`shopFreeRefreshes` 基础 1 次 + 特殊羁绊免费次数）；仅付费刷新递增阶梯计数。
- **更新日志与测试**：同步更新 [changelog.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/changelog.js)、[lang-zh.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/lang-zh.js)、[test_economy.cjs](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/tools/test_economy.cjs) 与 [test_pool_and_shop.cjs](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/tools/test_pool_and_shop.cjs)。
- **验证**：
  - 单元测试 `node --test tools/test_economy.cjs tools/test_pool_and_shop.cjs tools/test_run_luck_and_shop.cjs tools/test_expedition_supplies.cjs tools/test_hearts_divine_grace.cjs tools/test_special_bonds.cjs tools/test_auto_mode.cjs tools/test_damage_buckets.cjs tools/test_server.cjs` 75/75 全部通过。
  - 构建产物 `node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部成功。
  - 无头 Edge Playwright 验证生产 `/`（含 `v0.43.0-alpha.140` 公告）与 `/dev.html` 桌面（`1280×760`）、移动竖屏（`390×844`）与移动横屏（`844×390`）：三端卡片高度完全一致（桌面 `440.1px`、竖屏 `139.6px`、横屏 `299.6px`）、单行标签垂直居中偏移 `0px`、无水平溢出、无冗余文案、右侧潜能球交互正常、商店实时刷新严格按 `免费 → 1G×2 → 2G×3 → 3G×4 → 4G` 扣费且再次进店重置；战后日程表与编队界面静置 `RecalcStyleCount = 0`、`LayoutCount = 0`、`#game` 画布隐藏、`G.FX` 清空，商店界面 `LayoutCount = 0`，无前端运行时错误。
- **已知限制**：当商店中存在匹配当前小队的 `.journey-tag-match` 呼吸微光标签时，Chromium 仍会为伪元素 `@keyframes` 记录轻量 `opacity` 动画滴答（`LayoutCount = 0`，每帧主线程耗时 `< 0.1ms`）。

### v0.43.0-alpha.139 — 2026-12-11

- **「应急伤药箱」升为金色并移除强化版本**：[trainer_talents.json](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/config/trainer_talents.json) 将 `silver_potion_kit`（应急伤药箱）调整为金色品质（`ultra` / 高级球级 `#ffd568`），效果为立即恢复 `1` 点训练家生命并提升 `1` 点训练家生命上限，彻底移除 `enhanced` 强化分支（持有灵感印章选择时不再消耗印章或触发强化）。
- **「护心护盾」调整为单场抵消 1 点生命损失并移除卡包永久加成**：
  - [expedition-supplies.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition-supplies.js) `absorb` 调整为持有护盾时抵消下一场战斗的最多 `1` 点训练家生命损失，且无论胜负或是否受伤，在下一场战后一律将 `squadShield` 清零（仅持续 `1` 场战斗）；[expedition-loot-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/expedition-loot-ui.js) 战利品页同步提示护盾抵消与单场到期。
  - [expedition-cards.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/expedition-cards.js) 与 [card-packs.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/card-packs.js) 移除并退役 `expedition:startShield`（「护心护盾」），从「长征之路卡包」抽池剔除并归一化旧存档（`begin` 不再付与开局永久护心护盾）。
- **移除「逆境本能」**：[trainer_talents.json](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/config/trainer_talents.json) 将 `gold_blaze_instinct` 标记为 `"enabled": false` 移出活跃潜能池；[trainer-talents.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/trainer-talents.js) 移除对应的低血攻速／暴击加成与战后回血钩子。
- **重做「圣灰奇迹」**：[trainer_talents.json](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/config/trainer_talents.json)、[trainer-talents.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/trainer-talents.js) 与 [expedition.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition.js) 调整 `master_sacred_ash` 仅在队长阵亡（`rescueCaptain`）时触发（整局限 1 次）：清除场上与待刷出的非 BOSS 敌人，恢复队长 `100%` 全部生命值并付与无敌继续战斗，不再恢复训练家生命或拦截训练家生命归零结算。
- **统一称呼为「训练家生命」**：同步更新 [expedition.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition.js)、[expedition-loot-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/expedition-loot-ui.js)、[divine-grace.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/divine-grace.js)、[trainer-talents-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/trainer-talents-ui.js)、[developer.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/developer.js)、[league-rank-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/league-rank-ui.js)、[run-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/run-ui.js)、[game.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/game.js)、[expedition-cards.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/expedition-cards.js) 及 [trainer_talents.json](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/config/trainer_talents.json) 中的中／英／西三语文案为「训练家生命 / Trainer HP / PS de entrenador」，替换旧「心／小队生命」表述。
- **构建与验证**：`node --test tools/test_expedition_supplies.cjs tools/test_hearts_divine_grace.cjs`（14/14 通过）、`test_trainer_talents.cjs`（14/15 通过，仅 1 项与 `gold_eviolite` 减伤公式变更相关的既有旧断言未在本版修改）以及 `test_economy.cjs`、`test_special_bonds.cjs`、`test_auto_mode.cjs`、`test_run_luck_and_shop.cjs`、`test_damage_buckets.cjs`、`test_server.cjs`（58/58 通过）；`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 与 `git diff --check` 通过；无头 Edge Playwright 对 `/` 生产构建与 `/dev.html` 实机验证金色「应急伤药箱」无强化、圣灰奇迹队长复活不回训练家生命、单场护心护盾到期及「训练家生命」界面文案通过且控制台报错为 0。

### v0.43.0-alpha.138 — 2026-12-11

- **队伍专属特殊羁绊过滤**：[squad-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/squad-ui.js) 特殊羁绊标签页改为按当前队伍持有家族（`队长 + 队员`）过滤，仅显示当前拥有宝可梦相关的特殊羁绊；暂无匹配时给出明确提示。
- **局外羁绊图鉴收录 72 项特殊羁绊**：[dex-catalog.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/dex-catalog.js) 在局外「羁绊图鉴」中接入全部 72 项特殊羁绊（总计 114 项 = 18 属性 + 9 职业 + 15 蛋组 + 72 特殊羁绊），顶部支持 5 类标签切换、特殊羁绊 G1–G9 世代快速筛选、按名称/效果/成员搜索，以及所需家族静态头像展示与一键跳转宝可梦图鉴。
- **移除训练家生命局外成长**：[expedition-cards.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/expedition-cards.js) 移除 `expedition:maxHp`（「生命扩容」），[card-packs.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/card-packs.js) 将其设为 `retired: true` 移出「长征之路卡包」抽池并兼容旧存档归一化，[expedition-supplies.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/expedition-supplies.js) `maxHp` 固定返回初始 4 心（保留局内训练家潜能提升心上限机制）。
- **验证**：[test_expedition_supplies.cjs](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/tools/test_expedition_supplies.cjs) 等 71 项单元与回归测试全部通过；无头 Edge Playwright 实机验证局外「羁绊图鉴」114/114 与 72 项特殊羁绊 G1–G9 筛选、单队长开局仅显示关联特殊羁绊（1 项「关都御三家」）、旧存档携带 `expedition:maxHp` 仍保持 4 心且卡包已剔除，页面报错为 0。

### v0.43.0-alpha.137 — 2026-12-11

- **羁绊栏 UI 布局与多级条目拆分**：
  - 属性羁绊（[type-bonds.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/type-bonds.js)）与职业羁绊（[squad-bonds.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/systems/squad-bonds.js) `tiersFor`）的多级效果在 [squad-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/squad-ui.js) 中拆分为独立层级条目，已生效等级高亮显示，未生效等级以灰色弱化呈现。
  - 为属性、职业、蛋组及不同世代/类别的特殊羁绊赋予差异化色调渐变与左侧色条背景，移除统一纯色背景；调整右栏宽度至 `312px`，限制标题与标签页单行不换行（`white-space: nowrap`），解决「特殊羁绊」标签及部分较长特殊羁绊标题换行问题。
- **特殊羁绊静态图标与描述精简**：
  - [ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/ui.js) `sprite` 新增 `static: true` 静态绘制模式，[squad-ui.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/ui/squad-ui.js) 特殊羁绊改为以 34×34 静态宝可梦头像显示需求成员（已上阵亮色打勾、未上阵灰阶半透，悬停提示名称）。
  - 精简全部 72 项 [special-bonds.js](file:///d:/GuguFiles/AIWorkspace/PokeSurvivor-Next/js/data/special-bonds.js) 与属性/职业羁绊描述文案为更短自然表达（如「超梦的最终伤害 +80%」、「鳃鱼龙与鳃鱼海兽的技能冷却速度 +65%」）。
- **验证**：`node --test tools/test_special_bonds.cjs tools/test_hearts_divine_grace.cjs tools/test_auto_mode.cjs tools/test_economy.cjs tools/test_damage_buckets.cjs tools/test_run_luck_and_shop.cjs`（44/44 通过）；无头 Edge Playwright 验收 R4 全羁绊标签页（属性/职业多级灰暗区分、特殊羁绊 60 个静态图标、0 文本成员、0 换行标题、差异化渐变背景、页面 0 报错）；`build.js`、`export_data.js`、`make_seo_pages.py` 与 `git diff --check` 通过。

### v0.43.0-alpha.136 — 2026-12-10

- **72 项同世代家族特殊羁绊**：新增 `js/data/special-bonds.js` 与 `js/systems/special-bonds.js`，覆盖 Gen 1–9 共 72 项家族特殊羁绊（每世代 8 项，每项由 2–4 个同世代家族组成）。不设层数与二级羁绊，上阵凑齐全部指定家族后生效；按 `AGENTS.md` 固化乘区接入 `player.js`、`combat.js`、`enemy.js`、`actor-status.js`、`squad-traits.js` 与 `economy.js`，并在小队面板新增「特殊羁绊」标签页（`squad-ui.js`）与商店提示徽章（`expedition.js`）。
- **训练家 4 心生命体系、出征失败与神眷时刻**：将 `config/economy_config.json` `initial.squadHp` 从 100 调整为 4 颗心，同步重构 `expedition-cards.js`、`expedition-supplies.js`、`trainer_talents.json` / `trainer-talents.js`、`league-rank.js`、`leader-unova.js`、`expedition-loot-ui.js` 与 `developer.js` 的生命/护盾/恢复/结算阈值。单场未能清理全部敌人（`!cleared`）或队长倒下记为「出征失败」并扣除 1 颗心（保留正常局内收益结算）。当训练家心数首次归零（在「圣灰奇迹」之后）触发每局仅一次的「神眷时刻」（`js/systems/divine-grace.js`）：恢复 1 颗心并弹出三选一「神眷潜能」（改头换面：全部持有伙伴变为受品质上限约束的 +1 星随机宝可梦；重振旗鼓：5 个带阵容偏好的合法特殊道具 +30 金币 +10 训练家经验；强劲增援：随机 3★ 神兽宝可梦，满额时支持待领取横幅）。
- **队长自动模式**：新增 `js/systems/auto-mode.js`，接入 `settings.js`、`move-control.js`、`player.js`、`hud.js`、`settings-ui.js` 与 `game.js`。开启后（快捷键 `H`、HUD 按钮或设置开关）队长自动释放当前选中槽位技能，并每 1.0 秒进行一次移动方向决策（75% 最优避伤、15% 保持原向、10% 随机方向），手动移动、Mega、Z 招式、队长主动与主动道具均保留手动操作。
- **构建与验证**：`node --test tools/test_special_bonds.cjs tools/test_hearts_divine_grace.cjs tools/test_auto_mode.cjs`（9/9 通过），回归测试 `test_economy.cjs`、`test_expedition_supplies.cjs`、`test_battle_presentation.cjs`、`test_levelup.cjs`、`test_pool_and_shop.cjs`、`test_run_luck_and_shop.cjs`、`test_server.cjs`、`test_damage_buckets.cjs`（合计 85/85 通过，其中 `test_league_rank.cjs` 与 `test_trainer_talents.cjs` 已同步 4 心数值，两处更早版本遗留的旧版 v4 金币特质/旧减伤公式断言除外）。`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 构建生成通过；无头 Edge Playwright 对打包产物 `/` 与源码 `/dev.html` 实机验证 72 项羁绊、特殊羁绊页签、4 心 HUD、商店、自动模式走位与神眷时刻弹窗通过，页面错误为 0。

### v0.51.3 — 2026-11-30

- **资源归档与双向索引**：新增 `tools/organize_icon_resources.cjs`，读取确认后的合组选择并整理到 `new_texture/selected/`。146 个已确认条目与 33 个原生图标条目合计 179 项，对应 153 份资源（120 PNG、33 SVG）；按 RGBA 去重，保存资源→条目、条目→资源、含义、源码绑定、文件/像素哈希与像素绘制定义。
- **金币指定覆盖**：使用本地 `coin-269975-16px.png` 原始字节，统一关联金币收益、开局金币和通用 `coin` 货币别名；覆盖记录单独保存在索引中，原始选择文件保留用于追溯。确认合并的 13 组保持一致，明确保留分开的倍速选择继续保留。
- **交付与追溯**：提供 `index.json`、双向 `index.md`、`definitions.json`、原始确认映射、来源说明及可搜索的资源预览。未修改游戏源码、规则、存档、画面或构建产物；原下载文件和候选目录保持原样。
- **验证**：图标工具/合组/归档测试 16/16 通过，覆盖双向索引完整性、金币覆盖、已选映射与合组一致性、PNG 校验和、调色板往返、原生定义、源码绑定与损坏输入拒绝。隔离无头 Edge 验证 153 份图片解码及尺寸、金币关联、条目搜索和桌面/手机布局，页面异常为 0。`git diff --check` 通过。
- **已知限制**：资源包状态为 `selected-not-applied`，实际游戏接入另行进行。两组不同果实含义共用图片及 2×/3× 倍速共图按确认结果保留并记录，未重新代选。原有特性测试仍为 63/76 通过、13 项失败，失败集合与此前基线一致。只有工具、资源和文档变更，未运行游戏构建。

### v0.51.2 — 2026-11-30

- **图标按含义合并重选**：新增 `config/icon-semantic-groups.json`、`tools/icon_semantics.cjs` 与 `reselect` 命令，修正上轮按条目分别提供候选造成的跨入口造型不一致。读取已完成的 146 项选择，建立 14 个含义组、覆盖 39 个位置，其余 107 项完整保留。不同占位图用途不会因原先共用星星、树果、宝石等就自动合并。
- **审阅页面**：生成独立的 `new_texture/pixel-search/reselect.html` 和 `semantic-review.json`，先展示该组先前选过的图片，可展开其他成员候选；每组明确重选一次并同步全组，或明确保留原来不同的选择。展示用途区别、选择进度、下一组定位和浏览器本地进度恢复；保留输入文件、原预览、原候选清单与已有素材包。
- **完整映射导出**：新选择格式 schema 2 保留全部 146 个条目，记录合并别名与保留分开的组；导出器兼容 schema 1/2，校验完整组决策、候选来源及同组一致性，支持复用同组候选。相同含义允许同图，不同含义的同图选择保留并记录复用诊断。未修改游戏源码、存档、画面或构建版本。
- **验证**：图标工具与合组单元测试 10/10 通过；隔离无头 Edge 验证 14 组初始未代选、候选解码、筛选、桌面/手机布局、进度恢复、整组同步、单组保留与完整 146 项导出，页面异常为 0；在隔离输出目录离线导出 146 项素材定义通过。输入选择与 107 个保留项逐项核对一致，`git diff --check` 通过。
- **已知限制**：分组是可审阅的造型含义约定，部分跨道具/权限或队长/小队的分组作用对象不同，页面明确说明且可保留原选择。原有特性测试再次为 63/76 通过、13 项失败，失败用例集合与 v0.51.1 的未修改基线一致；本轮不修复无关系统。只有工具/素材审阅页面改动，未运行游戏构建。

### v0.51.1 — 2026-11-30

- **图标审计与 Pixel Search 素材工具**（`pokemon_skill_pools_refactor` 分支的工具/素材迭代，不修改游戏构建版本）：新增 `tools/audit_icons.cjs`、`tools/pixel_search_icons.cjs`、关键词配置、操作说明与 JSON/Markdown 盘点。覆盖道具、主动道具、升级、永久强化、主菜单、去重后的卡包选项与未压缩源码字面量引用。
- **盘点结果**：179 个语义条目、75 个原生 UI 图标定义；1 个未定义图标 `lens`（精英侦察镜），50 个道具没有按 ID 定义的专属图，19 个条目显式使用星星；20 组共用图标涉及 130 个条目。原生 UI 图标无像素完全重复，7 组轮廓相同；14,009 个 assets 图像文件有 1,980 组文件字节重复（多为宝可梦素材，未删除）。10 个文字设置控件与名片 emoji 不作为缺图。
- **素材补齐**：固定 Pixel Search 上游提交 `9687c39d60881ba80208e671ba12ac216019b1d0`，使用原站搜索引擎/词向量与压缩像素页。146 个补图任务每项下载 4 张候选，共 584 张 16×16 透明 PNG；保存来源 sprite 编号、关键词、文件与 RGBA 哈希及 CC0 来源说明。候选保存在 `new_texture/pixel-search/`，缓存不入库，原先手工下载的 3 张贴图保持原样。
- **审阅与导出**：提供离线筛选预览、候选改选、选择 JSON 下载和兼容现有像素绘制器的 `pal`/`rows` 导出。146 张默认建议图按 RGBA 去重，状态保持 `proposed-unreviewed`，未经人工确认；不接入游戏，不替换任何现有图标、属性徽章或数值。
- **验证**：工具单元测试 5/5 通过；隔离无头 Edge 检查 146 项/584 张 PNG 可解码、默认图不重复、中文筛选、候选改选、选择导出及桌面/手机布局，无页面异常；离线导出 146 项 `icon-pack.json` 通过；`git diff --check` 通过。没有游戏源码或页面变更，未运行游戏构建。
- **已知限制**：搜索结果是待审阅素材，描述和画面不一定一致；属性果实、槽位数字等抽象概念需要按外观选择或调整关键词。`node --test tools/test_abilities.cjs` 在未修改的现有游戏源码/测试基线上为 63/76 通过、13 项失败（勋章/抽取/旧存档/联机特性断言），本轮未修改这些系统；工具新增的 5 项测试独立通过。

### v0.43.0-alpha.135 — 2026-12-08

- **训练家 6 级后持续升级 & 移除商店购买编队位置**：
  - `config/economy_config.json`、`js/systems/economy.js`、`js/systems/expedition-rules.js`、`js/systems/trainer-talents.js`、`js/systems/expedition.js`、`js/ui/developer.js`：将 6 级 `xpToNext` 设为 `30` 并新增 `postMaxLevelXpStep: 2`（7 级起按 `32, 34, ...` 线性递增所需经验），移除 `maxLevel()` 6 级封顶，7 级及以上每升 1 级继续提供 `+1` 编队上限并触发对应等级的天赋抽取（`dropOddsFor(level)` 在 6 级以上沿用 6 级掉落权重表）。
  - 禁用 `G.Economy.buyPopCap()` 与 `G.Economy.buyLicense()`，并从宝可梦商店渲染中移除 `#journey-expand` 与 `#journey-license` 编队扩编购买按钮（保留旧存档中已持有的扩展字段兼容逻辑）。
- **队长升级奖励 / 果子三选一 UI 现代风格重构**：
  - `dev.html`、`css/style.css`、`js/ui/run-ui.js`、`js/systems/expedition-growth.js`、`js/systems/levelup.js`：将 `#scr-levelup` 重构为与当前局内天赋/宝箱界面一致的深蓝毛玻璃弹窗与 3 列横向卡片网格，为 `TEAM_STATS` 与远征各类果实接入专属像素图标与分类主题色（保留 `levelCards()` 中文标题长度 `<= 4` 约束），并完善桌面端（`1280×800`）、移动横屏（`844×390`）与移动竖屏（`390×844`）响应式排版。
  - 更新 `tools/test_economy.cjs`、`tools/test_trainer_talents.cjs` 与 `js/data/changelog.js`。
- **验证**：
  - 构建与产物：`node tools/build.js`（`app.min.js?v=8a12aa6776`）、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部成功。
  - 单元测试：`tools/test_economy.cjs`（13/13）、`tools/test_levelup.cjs`（10/10）、`tools/test_pool_and_shop.cjs`（2/2）、`tools/test_run_luck_and_shop.cjs`（5/5）合计 30/30 全部通过；`tools/test_trainer_talents.cjs` 中 Lv.2–7+ 持续升级及天赋权重用例通过（原有 `frontline shields` 用例为前置基线差异）。
  - 本地无头 Edge 验证：`index.html` 与 `dev.html` 启动及布局检查通过，验证 Lv.6→Lv.7→Lv.8 经验阈值（30→32→34）与编队上限（7→8→9）、商店扩编按钮移除、桌面/横屏/竖屏三端果子三选一面板零溢出，且无页面异常。

### v0.43.0-alpha.134 — 2026-12-08

- **隐藏「幸运系数」与流派倾向刷新系统（不对外公布）**：
  - 新增 `js/systems/run-luck.js` 并接入 `dev.html`、`js/core/db.js`、`server/domain.cjs`、`js/game.js`、`js/systems/expedition.js`、`js/data/items.js`、`js/systems/expedition-supplies.js`、`js/systems/hoenn-market.js`、`js/systems/unova-market.js`、`js/systems/leader-kalos.js`。
  - 每局远征开局随机基础幸运值 `0–100`；账户持久化字段 `expeditionLossStreak` 记录远征连败次数，每连败 1 局 `+10` 点（上限 `+30` 点），远征通关后清零；R1–R4 段位幸运系数再分别乘以 `1.6 / 1.4 / 1.2 / 1.1`（R5+ 为 `1.0`），并随本局存档保存与恢复。该机制为内部隐藏设定，不向游戏 UI 或公告暴露。
  - 道具抽取（战斗掉落、宝箱补位、Boss 三选一、道具商店、丰缘/合众/卡洛斯相关道具获取）与宝可梦商店每个槽位初始化/刷新时，均独立按幸运系数触发流派倾向刷新：分段线性概率 `0 → 10%`、`150 → 30%`、`300 → 35%`（超 300 封顶 35%）。触发后仅按当前出战小队（不含候补仓库与背包）已累积的职业与属性标签线性加权抽取目标标签，并在原有全部合法性约束（品质概率、库存、3★ 封锁、卡包启用、唯一性等）下抽取匹配对象；若无合法匹配对象则该次幸运刷新失效并平滑回退普通合法随机。
- **移除低段位商店已有宝可梦保底 & 商店初始槽位改为 3**：
  - `js/systems/league-rank.js`、`js/systems/expedition.js`：移除 R1/R2 手动刷新第 4/8 次必定出队伍已有宝可梦的 `pityEvery` / `pityShop` 机制。
  - `config/economy_config.json`、`js/systems/expedition.js`、`css/expedition.css`：将 `shop.unitSlotCount` 由 `5` 调整为 `3`，更新商店底部说明与桌面/移动端 3 格网格排版。
- **全量旧道具补充标签**：
  - `js/data/items.js`、`js/data/starter-items.js`、`js/data/breakthrough-items.js`、`js/data/expedition-cards.js`、`js/data/unique-items.js`：为全部 59 个旧道具（16 基础道具、18 属性增伤道具 + 7 进阶常规道具、10 BOSS 突破道具、8 远征补给道具）补齐标签；扩展 `G.Items.tagLabel()` 支持 `economy`（经济）、`growth`（成长）、`utility`（功能）及 18 种属性标签，同时保持 `G.UNIQUE_ITEM_TAGS` 原有 28 核心标签结构不变。
- **全界面明确标注 15 种具体技能类型**：
  - `js/data/moves.js`：新增 `G.Moves.KIND_LABELS` 与 `G.Moves.kindLabel()` 统一输出 15 种技能具体分类（投射物、回旋镖、扇形、近战、冲刺、能量柱、连锁、陨石、路径、新星、光环、环绕、地雷、炮台、增益）。
  - 同步更新 `js/ui/skill-detail.js`、`js/ui/squad-ui.js`、`js/systems/expedition.js`、`js/ui/expedition-market-ui.js`、`js/ui/expedition-training-ui.js`、`js/ui/trainer-talents-ui.js`、`js/ui/backpack-ui.js`、`js/systems/levelup.js`、`js/ui/dex-ui.js` 与 `css/expedition.css`，清晰区分具体技能类型（如「扇形」）与职业羁绊大类（如「投射物」）。
- **验证**：
  - 构建与产物：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部成功。
  - 单元测试：`tools/test_run_luck_and_shop.cjs`（5/5 通过）、`tools/test_server.cjs`（18/18 通过）、`tools/test_unique_items.cjs`（4/4 通过）、`tools/test_bloom_rework.cjs`（6/6 通过）、`tools/test_projectile_tier7_bond.cjs`（3/3 通过）、`tools/test_damage_buckets.cjs`（17/17 通过）；`tools/test_league_rank.cjs` 中更新后的低段位保底移除及服务器段位结算等核心用例通过。
  - 本地无头 Edge 验证：启动页面并核对 3 格商店渲染、旧道具标签、技能类型标签（扇形/回旋镖等）与控制台零报错。
  - `git diff --check` 通过。

### v0.43.0-alpha.133 — 2026-12-08

- **投射物 2 级羁绊折返时机调整（极限距离或极限寿命触发）**：
  - `js/entities/projectile.js`：移除原先 `recallDist = Math.max(150, Math.min(320, sp * life * 0.55))` 的短距离硬上限与提前折返逻辑；改为按 `maxDist`（若显式指定）或完整飞行距离 `sp * life` 结算极限距离，并将 `bondRecall` 触发检查前置到 `p.t >= p.life` 移除判定之前，使投射物完整飞至极限距离、极限寿命（`p.t >= p.life`）或屏幕外裁剪边界且仍有穿透次数（`p.pierce > 0`）时才进入折返召回状态（`recalling = true`）。
  - 折返细节修正：返程寿命按实际返程距离动态延长（`Math.max(2.5, distBack / Math.max(80, sp) * 2.2 + 1.0)`），确保长射程投射物能完整飞回发射者；返程期间暂停 `homing` 索敌以避免拉扯；未折返且具备穿透次数的 `bondRecall` 投射物在接近极限寿命时保持不透明以消除折返闪烁；短射程扇形（`cone`）投射物不再受旧 `150px` 下限阻碍，可正常在极限寿命时折返。
  - `js/systems/squad-bonds.js`：同步更新投射物 2 级羁绊的中/英/西三语文案（说明投射物飞行至极限距离或极限寿命后若仍有穿透次数则折返召回）。
- **验证**：
  - 构建与产物：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部成功。
  - 单元测试：`node --test tools/test_projectile_tier7_bond.cjs`（3/3 通过，覆盖中段不提前折返、极限寿命折返并返程消失、0 穿透直接消散、短射程扇形折返、显式 `maxDist` 折返、出屏边界折返）；同步更新 `tools/test_alpha67_mechanics.cjs` 的投射物折返断言；回归运行 `tools/test_bloom_rework.cjs`、`tools/test_unique_items.cjs`、`tools/test_damage_buckets.cjs` 全部通过。
  - `git diff --check` 通过。
- **已知限制**：`tools/test_alpha67_mechanics.cjs` 其余两项与 `tools/test_class_bond_thresholds.cjs` 一项属于早期版本遗留基线差异，与本次投射物折返改动无关。

### v0.43.0-alpha.132 — 2026-12-07

- **绽放流派后期渲染性能优化（消除掉帧与画面闪白重绘）**：
  - `js/entities/enemy.js`：敌人头顶 1–10 瓣绽放印记改为离屏小图缓存 `bloomMarkSprite(marks, col)`（22×22 像素缓存，最多 128 项），每帧每怪仅执行 1 次 `ctx.drawImage()`，消除原本每怪每帧多瓣 `save/restore` 与贝塞尔描边导致的 GPU 命令缓冲溢出。
  - `js/entities/fx.js`：将 `blooms` / `bloomArcs` 上限分别收紧为 `16` / `12`，`drawBloomBurst()` 将 6 外瓣与 6 内瓣各自合批为单次 `beginPath()` + `fill()`，移除循环内嵌套 `save/restore` 与逐瓣描边，飘散花屑改为轻量 `fillRect`。
  - `js/systems/combat.js`：`drawGroundFields()` 对 `bloomwave` 限制单帧最多绘制 16 道波环，移除大椭圆 `fill('evenodd')` 与 `setLineDash` 高开销路径操作，改为轻量双线/单线椭圆描边；2 级羁绊传导最大深度收紧至 `3`。
- **绽放爆炸伤害固定 300%（1 级羁绊 `[400% / 500% / 600%]`）与队长双攻结算**：
  - `config/economy_config.json`、`js/systems/squad-bonds.js`、`js/systems/combat.js`：满 10 层绽放标记爆炸倍率固定为 `300%`（1 级绽放羁绊在 0/200/500 层分别提升至 `400% / 500% / 600%`，唯一道具加成仍按基础加算叠加），并统一按队长当前显示物攻 + 特攻之和（`Enemy.captainAttackSum(cap)`）及队长为施法者结算，结果独立计入 `status:bloom`（绽放伤害）。
- **新星 / 光环数值与全范围挂标调整**：
  - `js/data/moves.js`、`js/data/fixed-skills.js`、`js/systems/combat.js`、`js/ui/skill-detail.js`：
    - 新星基础范围降至原 40%（公有 `32`，43 个生得按主偏好 `30–38`）、基础倍率降至原 30%（公有 `5.4`，生得 `4.8–6.0`），索敌距离保底 `320`，波环范围内所有敌人均可获得绽放印记（每波环最多 4 个，优先保留主目标）。
    - 光环基础倍率降至原 70%（公有 `14.7`，36 个生得 `13.3–16.8`），移除 80%–100% 外圈限制，波环范围内所有敌人均可获得绽放印记（最多 6 个，配合 `u_echo_ring` 可达 8 个）。
- **新增唯一道具「落英种荚（`u_bloom_seedpod` / S75）」**：
  - `js/data/unique-items.js`、`js/data/unique-item-icons.js`、`js/entities/enemy.js`、`js/systems/combat.js`：新增唯一道具 `u_bloom_seedpod`（标签 `['nova','aura','attack']`，配套专属 16×16 像素图标 `pixel:bloom_seedpod`），带有绽放标记的敌人被击败时，其身上一半（向上取整）的绽放标记随机分配给周围 200px 内的存活敌人（可触发 10 层连锁爆炸）。
- **验证**：
  - 单元测试：`node --test tools/test_bloom_rework.cjs tools/test_unique_items.cjs tools/test_damage_buckets.cjs tools/test_area_balance.cjs` 全部通过（30/30）。
  - 构建与产物：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部成功。

### v0.43.0-alpha.131 — 2026-12-07

- **绽放标记 10 层花瓣叠加机制与独立伤害统计**：
  - **10 层叠加与满层爆炸**（`js/entities/enemy.js`、`js/systems/combat.js`、`config/economy_config.json`、`js/data/unique-items.js`、`js/ui/skill-detail.js`）：
    - 绽放标记由单层即爆改为最高叠加 **10 层**（任意敌人通用），每多 1 层在敌人头顶花冠上多绽出 1 片花瓣（1–9 瓣渐进填满，7+ 层呼吸加快预警）。
    - 叠满 10 层时自动消耗全部 10 层并触发盛开花朵爆炸，造成基础 **200%** 的小范围溅射伤害（1 级绽放羁绊在此基础上加算 `+80% / +150% / +250%`，总计 `280% / 350% / 450%`；唯一道具 `u_nova_accel_ring` / `u_flame_domain` 仍按基础加算叠加）。
  - **绽放伤害独立统计**（`js/systems/expedition-damage.js`、`js/systems/combat.js`）：绽放爆炸伤害标记 `statusKind: 'bloom'`，在伤害统计面板独立归入 `status:bloom`（「绽放伤害」 / `Bloom damage` / `Daño de floración`），不再混入宝可梦直伤行，总伤害保持守恒。
- **光环类技能基础范围 +100% 与外圈标记上限提高至 6 名**：
  - `js/data/moves.js`、`js/data/fixed-skills.js`、`js/systems/combat.js`：公有光环基础范围由 `240` 翻倍至 **`480`**，36 个生得光环基础范围同步翻倍至 `460 / 550 / 470`；光环 80%–100% 外圈标记目标上限由 3 名提升至 **6 名**（配合 `u_echo_ring` 可达 8 名）。
- **2 级绽放羁绊重设计**：
  - `config/economy_config.json`、`js/systems/squad-bonds.js`、`js/systems/combat.js`：5 种不同绽放宝可梦激活 2 级羁绊后，绽放印记满 10 层爆炸时眩晕主目标 **2 秒**（BOSS 按统一 `bossStunFactor = 0.5` 为 1 秒），并向附近（200px 内）其他存活敌人**随机分配 6 层绽放印记**（可触发连锁引爆，设有深度安全上限）。
- **验证**：
  - 单元测试：`node --test tools/test_bloom_rework.cjs tools/test_unique_items.cjs tools/test_damage_buckets.cjs tools/test_area_balance.cjs` 全部通过（29/29）。
  - 构建与产物：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部成功。

### v0.43.0-alpha.130 — 2026-12-07

- **绽放系技能全面重做（新星 `nova` / 光环 `aura` + 绽放标记系统）**：
  - **新星（公有与战斗机制）**（`js/data/moves.js`、`js/systems/combat.js`、`js/systems/move-pp.js`、`js/ui/skill-detail.js`）：
    - 基础数值统一为倍率 `18×`、冷却 `1.2s`、范围 `80`、索敌数量 `2`、基础 PP `5`；成长元素调整为技能倍率、冷却时间、范围与索敌数量（移除旧的弹速/穿透/弹道寿命/子弹尺寸及旧版 `applyBloomBalance` 二次乘算）。
    - 释放时选择周围最多 `count` 名敌人，在主目标脚下释放向外展开的轻量波环；命中带有绽放标记的敌人时额外触发 `50%` 小范围溅射伤害并消耗 1 层标记，波环结束后对主目标添加绽放标记（同帧/同波防自引爆与防乒乓重复触发）。
  - **光环（公有与战斗机制）**（`js/data/moves.js`、`js/systems/combat.js`、`js/systems/move-pp.js`）：
    - 基础数值统一为倍率 `21×`、冷却 `2.0s`、范围 `240`、基础 PP `5`；成长元素为技能倍率、冷却时间与范围。
    - 以自身为中心向外推进大范围波环，命中带有绽放标记的敌人时触发额外小范围溅射伤害并消耗 1 层标记，随后对 `80%–100%` 外圈内的最多 `3` 名敌人添加绽放标记。
  - **绽放类职业羁绊重做**（`config/economy_config.json`、`js/systems/squad-bonds.js`）：
    - 1 级（3 种不同宝可梦）：绽放标记额外溅射伤害提高至 `[80% / 150% / 250%]`（按羁绊层数节点插值），保留削弱生得护盾效率 `+150%`。
    - 2 级（5 种不同宝可梦）：绽放标记被消耗时随机向附近（160px 内）一名其他存活目标传导添加 1 层绽放标记；BOSS 敌人至多可叠加 `5` 层绽放标记（每次触发消耗 1 层，额外伤害不变）。
  - **视觉特效美化**（`js/entities/fx.js`、`js/systems/combat.js`、`js/entities/enemy.js`）：
    - 新星波环采用 6 瓣轻盈花冠波纹 + 落点星芒闪光；光环波环采用通透推进波面 + 80%–100% 外圈旋转虚线提示带 + 12 枚波峰光珠；敌人头顶显示缓慢旋转的 5 瓣绽放标记花印（BOSS 多层附带光点与 `×N` 徽标）。
    - 绽放标记引爆新增 `G.FX.bloomBurst`（6 外瓣 + 6 错位浅亮内瓣反旋重瓣花朵盛开 + 金色花蕊星芒 + 6 枚飘散花屑，单对象纯路径低开销绘制）及 2 级羁绊传导弧线 `G.FX.bloomArc`，全部遵循 `dimSkillFx` 开关。
  - **唯一道具、专精、队长适配与 79 个生得技能重设计**（`js/data/unique-items.js`、`js/systems/unique-items.js`、`js/data/fixed-skills.js`、`js/systems/specialization.js`、`js/systems/leader-abilities.js`、`js/systems/leader-hoenn.js`、`js/systems/leader-z-moves.js`）：
    - 重调新星 S48–S52（`u_nova_accel_ring` 绽放标记额外伤+40%/溅射范围+50%、`u_supernova_core` +50%伤、`u_starburst_core` 索敌+2、`u_pulse_pacer` 冷却速度+35%、`u_nebula_sphere` 范围+50%/基础PP+2）与光环 S53–S56（`u_echo_ring` 范围+45%/外圈标记上限+2、`u_flame_domain` +50%伤/光环触发标记伤+30%、`u_hf_chime` 冷却速度+40%、`u_siphon_censer` 减速与回复）。
    - 全部 43 个新星生得技能与 36 个光环生得技能按新基准与主偏好（伤害/索敌数/范围/冷却）重新设计参数、成长偏好与描述，并同步修正 `specialization.js` 与队长技能的范围映射。
- **验证**：
  - 单元测试：`node --test tools/test_bloom_rework.cjs tools/test_unique_items.cjs tools/test_damage_buckets.cjs tools/test_area_balance.cjs` 全部通过（29/29）。
  - 构建与产物：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部成功。
  - 隔离无头 Edge 验证：分别加载正式构建页 `/` 与调试源码页 `/dev.html`，核对新星/光环基础参数与 PP=5、绽放羁绊三语说明、43 个新星与 36 个光环生得技能注册完整，并在真实 Canvas 2D 渲染 `bloomBurst` / `bloomArc` 帧循环无页面/脚本异常。

### v0.43.0-alpha.129 — 2026-12-07

- **异常状态 DoT 标记、伤害统计独立归栏与单跳上限**：
  - **中毒/灼烧/梦魇标记与上限**（`js/entities/enemy.js`、`js/systems/abilities.js`）：
    - 新增 `Enemy.captainAttackSum(fallback)` 按与面板一致口径换算队长当前显示物攻+特攻之和；`Enemy.prototype.hurt()` 新增 `attack.statusCap` 终段硬上限检查。
    - `enemy.js` 中毒跳伤补充 `typeBondFraction: true`、`poisonDot: true`、`statusKind: 'poison'` 与 `statusCap`，修复中毒误吃全套通用出伤增伤乘区的问题，并将中毒单跳伤害限制为不超过队长双攻之和的 `200%`。
    - `enemy.js` 与 `abilities.js` 灼烧跳伤补充 `statusKind: 'burn'`；`abilities.js` 梦魇（`baddreams`）对 BOSS 的单跳伤害同步加上不超过队长双攻之和 `200%` 的上限并标记 `statusKind: 'nightmare'`（对普通敌人的 5% 当前生命扣血逻辑保持不变）。
  - **伤害统计独立显示异常状态**（`js/systems/expedition-damage.js`）：`ExpeditionDamage` 新增独立状态行 `status:poison`（中毒伤害）、`status:burn`（灼烧伤害）、`status:nightmare`（梦魇伤害），保留羁绊行（`typebond-*`）与宝可梦本体直伤行分离，维持总伤害守恒。
- **技能持续时间（`dur`）改入基础加算乘区**：
  - `js/data/moves.js`：`instance()` 初始化 `baseDurBase` / `baseDurBonus` / `baseDurPenalty`，`applyMods()` 与 `combineInnateStep()` 将 `dur` 百分比提升改为基础加算（负代价 `< 1` 保持独立累乘），修正多段升级/超武下持续时间连乘膨胀。
  - `js/systems/combat.js`、`js/systems/unique-items.js`、`js/systems/leader-hoenn.js`、`js/systems/mega.js`：`Combat.resolveMove()` 将百分比 `dur` 提升归入同一基础加算池，同时通过 `durFlat` 保留固定秒数加成（如破片雷壳 `+2s`、丰缘虫系增益持续时间加成）不被折算为百分比。
- **路径首跳双计移除与路径/地雷基础 PP 调整**：
  - `js/systems/combat.js`：`spawnTrailField()` 将初始 `tick` 由 `0` 改为 `windup > 0 ? 0 : 0.5`，移除路径投射物命中目标后下一帧立刻结算第 0 帧池水伤害的双计。
  - `js/systems/move-pp.js`：将 `trail`（路径）与 `mine`（地雷）的基础最大 PP 统一调整为 `2`。
- **验证**：
  - 单元测试：`node --test tools/test_damage_buckets.cjs tools/test_unique_items.cjs tools/test_area_balance.cjs` 全部通过（24/24），覆盖中毒 200% 上限、梦魇对 BOSS 200% 上限、伤害统计异常状态独立归栏、`dur` 基础加算与固定秒数兼容、路径取消首跳双计及路径/地雷基础 PP=2。
  - 构建与产物：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部成功。

### v0.43.0-alpha.128 — 2026-12-07

- **三项独立特效开关（击败特效 / 削弱我方技能特效 / 减少环境特效）**：
  - **设置存储与界面**（`js/core/settings.js`、`js/ui/settings-ui.js`）：新增本地设备偏好项 `koFx`（默认 `true`，开启击败特效）、`dimSkillFx`（默认 `false`，削弱我方技能特效）与 `reduceEnvFx`（默认 `false`，减少环境特效），并在「设置 → 画面」新增「特效开关」分栏与三语（简中/英/西）文案。
  - **击败特效开关（`koFx`）**（`js/entities/fx.js`、`js/entities/enemy.js`）：关闭后跳过敌人倒下时的 `koSplash` 飞溅粒子、光环、闪光死亡环及微震顿帧，保留倒下精灵动画、音效、掉落与击杀结算。
  - **削弱我方技能特效（`dimSkillFx`）**（`js/entities/projectile.js`、`js/entities/fx.js`、`js/systems/combat.js`、`js/game.js`）：开启后将我方投射物/环绕物、能量柱、斩击、地面区域/地雷/陨石/炮台以及队长特性/属性羁绊/Z 招式等我方特效图层统一淡化至 `0.36×` 透明度并跳过我方弹道拖尾与多重残影；敌方弹幕、预警与环境伤害源保持 100% 清晰。
  - **减少环境特效（`reduceEnvFx`）**（`js/systems/weather.js`、`js/world/world.js`、`js/game.js`）：开启后将天气粒子数量降至 18%、天气色调与雾气暗角降至 35%，并跳过水面/熔岩闪烁动画、草丛晃动、泉水星点、祭坛脉冲与屏幕暗角。
- **验证**：
  - 单元测试：`node --test tools/test_vfx_settings.cjs tools/test_pool_and_shop.cjs tools/test_battle_presentation.cjs` 全部通过（8/8）。
  - 构建与产物：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部成功。
  - 隔离无头 Edge 验证：打开「设置 → 画面」核对三项特效开关的简体中文标题、默认状态（`koFx=true`、`dimSkillFx=false`、`reduceEnvFx=false`）、点击切换后的即时状态与刷新持久化，以及正式构建页 `/` 无控制台/页面报错。

### v0.43.0-alpha.127 — 2026-12-07

- **本局宝可梦筛选弹窗、商店卡片等高统一、商店点击查看详情与队伍已有标签闪烁**：
  - **本局宝可梦按钮与多维筛选**（`js/systems/expedition.js`、`js/ui/squad-ui.js`、`js/game.js`、`css/expedition.css`）：在编队页面（`#squad-pool-btn`）与开局生成本局世代后的战前准备页（`#prep-pool-btn` / `#prep-footer-pool-btn`）均提供「本局宝可梦」入口，打开 `#expedition-pool-modal` 查看本局三世代池内所有「可招募」与「战斗遭遇」宝可梦；支持按 **属性（type）**、**标签（职业羁绊 `skill:*` 与蛋组 `egg:*`）**、**稀有度（1–5 品 quality）** 及关键词组合筛选与一键重置，且点击可招募卡片可直接查看完整宝可梦详情。
  - **宝可梦商店卡片高度统一**（`js/systems/expedition.js`、`css/expedition.css`）：为商店每张 `.journey-product` 预留固定高度的 `.journey-card-status` 状态条（无论是否显示「队伍已有 / 可合成升星」），统一桌面/平板/手机端卡片高度与内部特性滚动区、标签区、招式行及底部按钮区排版，确保同屏 5 张卡片像素等高对齐。
  - **商店卡片点击查看宝可梦详情**（`js/ui/squad-ui.js`、`js/systems/expedition.js`）：新增只读预览弹窗 `G.SquadUI.showCandidateDetail()`（`#squad-preview-dialog`，不影响 `Squad.roster`/`formation`/`unitPool`），在宝可梦商店点击任意宝可梦卡片（排除购买/招募券按钮）或键盘确认均可打开完整详情（立绘、品质倍率、标签、队员特性、预估属性及可交互招式详情），并统一 `Escape` 分层关闭顺序。
  - **商店队伍已有标签闪烁**（`js/systems/expedition.js`、`css/expedition.css`）：`G.Expedition.tags(p, { highlightSquad: true })` 将属性、蛋组与职业标签拆分为独立徽章（`data-tag-kind="type|egg|skill"`），对比 `G.SquadBonds.count()`，凡已在当前出战队伍中存在的标签添加 `.journey-tag-match`（`data-squad-match="true"`）并播放金色呼吸闪烁动画（遵循 `prefers-reduced-motion`）。
- **验证**：
  - 单元测试：`node --test tools/test_pool_and_shop.cjs tools/test_battle_presentation.cjs`（4/4 通过）。
  - 构建与产物：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部成功。
  - 隔离无头 Edge 端到端验证：实测开局生成世代后打开「本局宝可梦」弹窗并执行属性/标签/稀有度组合筛选、编队页面打开「本局宝可梦」弹窗、宝可梦商店 5 张卡片（含「队伍已有 / 可合成升星」及不同标签行数）`getBoundingClientRect().height` 完全一致、点击商店卡片弹出 `#squad-preview-dialog` 完整详情、与队伍已有标签匹配的 `.journey-tag-match` 徽章正确触发 `shopTagPulse` 闪烁且非匹配标签不闪烁，页面与脚本错误为 0。

### v0.43.0-alpha.126 — 2026-12-07

- **潜能选择动效、全歼结算彩纸、战后慢动作与离场过渡、结算前开宝箱界面**：
  - **训练家潜能入场与选择动画**（`css/trainer-talents.css`、`js/ui/trainer-talents-ui.js`、`tools/build.js`）：为潜能弹窗补充遮罩渐入、面板弹性入场、图标球弹入、三卡错峰流光发牌及单卡刷新翻转动画；选择潜能时锁定输入并播放 460ms 确认动效（选中卡上浮高光闪烁、其余卡缩放淡出），兼容冷静模式与 `prefers-reduced-motion`，并将 `css/trainer-talents.css` 纳入 `tools/build.js` 构建指纹与缓存失效替换。
  - **全歼结算彩纸庆祝**（`js/ui/expedition-loot-ui.js`、`css/expedition.css`）：当 `battleCleared === true` 首次渲染战后结算界面时，启动全屏无交互 `<canvas id="expedition-confetti">` 彩纸喷射庆祝动画（左/右/中三股彩带物理抛物下落与翻转淡出，单场仅触发一次，离开结算或重置自动清理，遵循冷静模式与减少动态设置）。
  - **战后 1.5s 慢动作与 1.0s 敌方移除 / 我方传送过渡**（`js/systems/expedition.js`、`js/game.js`、`js/entities/player.js`、`js/systems/squad.js`、`js/entities/enemy.js`）：单场战斗结束（全歼或计时归零）进入 `battle-outro` 阶段，先在 `slowmo` 子阶段运行 1.5 秒真实时间、固定 `0.5×` 模拟速度（完全不受 `runSpeed` 倍速影响），期间提前快照小队扣血与队长生命比例、我方全员免疫伤害、击杀敌人仅播倒下特效而不计入击杀/掉落/捕捉/扣血变动且暂停拾取；随后在 `depart` 子阶段 1.0 秒真实时间内冻结战斗，所有剩余敌方播放缩放消散光环移除动画、我方队长与出战队员播放青白传送光柱升空动画；完成后再依次显示大字报（1.5s）并进入奖励与结算流程。
  - **结算前道具开宝箱界面与特殊战利品依次闪光**（`js/systems/expedition.js`、`js/game.js`、`js/ui/expedition-loot-ui.js`、`css/expedition.css`）：远征战中及战后掉落的非 BOSS 三选一道具在拾取时暂存于 `run.pendingChestItems`（自动对已拥有或已排队的唯一道具去重重随，不提前写入背包与 `run.loot`；BOSS 奖励箱三选一逻辑保持不变）；结算前弹出独立 `#expedition-chest-modal` 开宝箱界面，依次晃动并弹开宝箱展示每个道具的图标、类型、标签与效果，由玩家选择「接收道具」（支持 `1`/`Enter`）或「遗弃道具」（支持 `2`/`Backspace`）；全部处理完毕后进入结算界面，已接收的宝箱道具在「特殊战利品」栏通过 `.loot-item-flash` 按序错峰闪光登场。
- **验证**：
  - 单元测试：`node --test tools/test_battle_presentation.cjs`（2/2 通过）、`node --test tools/test_damage_buckets.cjs tools/test_unique_items.cjs tools/test_expedition_supplies.cjs tools/test_server.cjs` 全部通过；`tools/test_battle_result.cjs` 适配新 `battle-outro` 流程后 9/10 通过（仅余既有 `restChoice` 基础训练家经验断言基线差异）。
  - 构建与产物：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 全部成功。
  - 隔离无头 Edge 端到端验证（`http://127.0.0.1:8000/dev.html` 与 `http://127.0.0.1:8000/`）：实测潜能入场与点击选择动画状态、3× 倍速下战后 1.5s 固定 0.5× 慢放免伤/零收益与 1.0s 离场进度、开宝箱界面逐一接收与遗弃、结算页特殊战利品 `.loot-item-flash` 依次闪光及全歼彩纸 `<canvas id="expedition-confetti">` 渲染，页面与控制台错误为 0。

### v0.43.0-alpha.125 — 2026-12-07

- **日程表残留浅色滤镜修复、地雷基础 PP=1 与局外 PP 上限移除、98 件唯一构筑道具实装**：
  - **日程表浅色滤镜修复**（`js/systems/expedition.js`、`js/ui/expedition-event-ui.js`）：修复首日点击事件触发 `route-picking` 过渡后未在 `clearEventSelect()`、`header()` 与 `ExpeditionEventUI.room()` 清理 `#journey-content` 上的 `route-picking` 样式类及 `--pick-accent` 变量，导致自第 2 天起日程表所有格子持续套用 `opacity:.28; filter:saturate(.55)` 浅色滤镜的问题。
  - **地雷基础 PP=1 与移除局外 PP 上限加成**（`js/systems/move-pp.js`、`js/data/upgrades.js`、`js/systems/card-packs.js`）：将地雷（`mine`）基础最大 PP 调整为 `1`；退役并移除初心者卡包与局外成长中的 `skill:maxpp`（旧版最多 `+6` 固定最大 PP，曾导致队长地雷显示为 8 点 PP），`Upgrades.perks()` 固定返回 `maxPpBonus: 0`，保留 `legacyMaxPp` 以兼容旧存档平滑归一化。
  - **98 件唯一构筑道具全量落地**（`js/data/unique-items.js`、`js/systems/unique-items.js`、`js/data/unique-item-icons.js`、`tools/unique_item_icons.cjs`、`js/entities/player.js`、`js/entities/enemy.js`、`js/systems/combat.js`、`js/systems/move-pp.js`、`js/systems/boss-combat.js`、`js/systems/squad.js`、`js/data/items.js`、`js/ui/expedition-market-ui.js`、`js/ui/backpack-ui.js`、`js/ui/expedition-loot-ui.js`、`js/ui/run-ui.js`、`css/expedition.css`、`dev.html`、`tools/export_data.js`）：
    - 完整落地 24 件宝可梦属性/编队协同道具（`A01–A24`）与 74 件覆盖全部 15 类技能细分属性的专项道具（`S01–S74`），均为每局唯一（`infinite: false`），百分比数值提升统一归入对应基础加算乘区（双攻、最大生命、双防、移速、敏捷、耐力、冷却速度、减伤倍率、B1 技能倍率、非区域/区域范围池、C3–C7 最终增伤池）。
    - 建立 28 个统一标签体系（2 定位 + 11 属性机制 + 15 技能形态，无孤立标签，每标签复用 ≥ 3 次），并在道具商店、背包、选卡、战利品卡片展示中文/英文/西语标签。
    - 基于固定提交 `cfahlgren1/pixel-search` 索引编写 `tools/unique_item_icons.cjs`，为每件道具抓取 5 张 16×16 候选贴图（共 490 张）并生成交互式确认页 `new_texture/unique-items/preview.html` 与一键回写命令 `apply --selection`；默认首张互异像素贴图已内置至 `js/data/unique-item-icons.js`。
- **验证**：新增 `tools/test_unique_items.cjs`（4/4 全量覆盖 98 件道具、28 标签、去重贴图、地雷 PP=1 与局外 `skill:maxpp` 移除）；回归 `test_damage_buckets.cjs`（12/12）、`test_squad_pp_schedule.cjs`（6/6）、`test_expedition_supplies.cjs`（9/9）、`test_battle_stats.cjs`（13/13）、`test_area_balance.cjs`（3/3）、`test_server.cjs`（18/18）合计 65/65 全部通过；完成标准构建、数据导出与 SEO 生成，并使用无头 Edge 实测 `/`、`/dev.html`（含第 1 天→第 2 天日程滤镜清除与 98 道具渲染）及 `new_texture/unique-items/preview.html`（490 张 PNG 全部解码正常，0 报错）。

### v0.43.0-alpha.124 — 2026-12-07

- **最大生命乘区归并、路径削弱与地雷释放迭代**：
  - **最大生命统一加算池**（`js/entities/player.js`、`js/systems/squad.js`、`js/systems/expedition-quality.js`、`js/systems/squad-traits.js`、`js/systems/trainer-talents.js`、`js/systems/type-bonds.js`、`js/systems/leader-abilities.js`、`js/systems/leader-hoenn.js`、`js/systems/leader-sinnoh.js`、`js/systems/leader-unova.js`、`js/systems/hoenn-market.js`、`js/systems/mega.js`、`js/systems/progression-mon.js`）：新增 `Player.maxHpParts()` 与 `Player.syncMaxHp(preserveRatio)`，将除队员品质星级（`quality`）和 Mega（`×1.5`）外的全部最大生命百分比增益（成长、旧小队、潜能 `hpMult`、队员特性、各世代队长特性）统一归入单一基础加算池，负向代价独立累乘，并消除各模块各自直接乘改 `maxHp` 造成的叠乘漂移。
  - **路径技能削弱**（`js/systems/move-pp.js`、`js/data/moves.js`）：全部公共与生得路径（`trail`）技能基础 PP 降至 `1`（原 `2`），基础持续时间直接减少 `50%`。
  - **地雷技能迭代**（`js/systems/move-pp.js`、`js/data/moves.js`、`js/entities/projectile.js`、`js/systems/combat.js`）：由脚下部署改为发射无伤害投射物（`mineCarrier`），命中敌人（零伤害不触发受击）或到达极限距离/墙体时在落点附近小范围随机部署对应数量地雷；部署后需 `2s` 启动（带启动进度环，启动前不可踩爆），基础 PP 降至 `2`（原 `5`），基础地雷数量 `+1`（`2 → 3`），持续时间降至 `4s`，基础冷却增加 `100%`（`×2`）。
- **验证**：新增最大生命统一加算池、路径削弱、地雷投射物部署与 `2s` 启动单元测试；回归 `test_damage_buckets.cjs`、`test_squad_pp_schedule.cjs`、`test_battle_stats.cjs`、`test_area_balance.cjs`、`test_mega_system.cjs`、`test_pp_stats.cjs`、`test_abilities.cjs` 对应核心用例与 `test_server.cjs`；运行完整构建（`build.js`、`export_data.js`、`py -3.14 tools/make_seo_pages.py`）与无头 Edge 校验 `/` 与 `/dev.html`（0 报错）。

### v0.43.0-alpha.123 — 2026-12-05

- **耐力、双防、移速、非区域技能范围、技能冷却速度与玩家受击减伤倍率重构**：
  - **耐力基础加算池**（`js/entities/player.js`）：新增 `staminaParts()`，合并 S1（成长与旧小队成长）+ S2（队员特性 `SquadTraits.factor`）+ S3（队长特性 `LeaderAbilities.factor`）为单一加算池（`< 1` 负代价独立），保留 S0（潜能基础耐力 `%`）、S4（Mega `×1.3`）、S5（非主槽/队员 `×0.5`）、S6（队员职业羁绊 `SquadBonds.stamina`）独立。
  - **技能冷却速度体系**（`js/data/moves.js`、`js/systems/specialization.js`、`js/data/items.js`、`js/systems/trainer-talents.js`、`js/systems/leader-abilities.js`、`js/systems/combat.js`、`js/systems/player-stats.js`、`js/entities/player.js`）：
    - 技能基础 `cd`（`baseCd`）不再变动，`最终冷却时间 = 技能基础 CD ÷ 技能冷却速度`；
    - `cooldownSpeedParts(pl, m)` 按 `敏捷乘区(1/agilityCooldown) × 基础乘区(1 + 升级/超武/局外cdMul/专精正项/潜能/队长正项/特性冷却速率) × 减益乘区(专精负项/队长负项/懒惰等按等效速率独立累乘) × 其他乘区(节拍器 ×1.05)` 结算；
    - 同步将升级阶梯、超武、天生技增量、专精、祭坛与节拍器三语文案统一为「技能冷却速度提高/降低」。
  - **双防基础加算池**（`js/entities/player.js`）：新增 `defenseParts(key)`，合并 D1（成长/招式 Buff）+ D2（训练家潜能 `defFactor`）+ D3（队员特性）+ D4（队长特性）为单一加算池（`< 1` 负代价独立），D5（Mega `×1.5`）保持独立。
  - **玩家受击四阶段结算与统一减伤倍率池**（`js/entities/player.js`、`js/systems/abilities.js`、`js/systems/type-bonds.js`、`js/systems/trainer-talents.js`、`js/systems/squad-support.js`、`js/systems/leader-abilities.js` 及城都/丰缘/神奥/合众/卡洛斯/阿罗拉队长模块）：
    - 严格按「原始伤害（含属性克制×天气×电场）→ 基础伤害（`÷ 有效双防`，`pure` 跳过双防）→ 有效伤害（`÷ (1 + ∑减伤倍率) × 独立易伤乘区`）→ 最终伤害（护盾吸收与单次上限）」结算（仅影响玩家阵营）；
    - R1–R9 全部正面减伤直接平移数值归入同一减伤倍率加算池并移除旧 80% 上限；同步更新突击背心、防尘护目镜、辅助羁绊、5 钢羁绊与训练家潜能三语文案为「减伤倍率提高 X%」。
  - **移速基础加算池**（`js/entities/player.js`）：新增 `speedParts()`，合并 V1（成长/Buff/潜能）+ V2（`spdMul`/下载成长/讲究围巾）+ V3（特性疾走）+ V5（队员特性）+ V6（队长特性）为单一加算池（`< 1` 减速代价独立），保留 V4（5 电属性羁绊）、V7（Mega `×1.2`）与 V8（天气/地形/减速/漂浮/Z 定身）独立。
  - **非区域技能范围加算池**（`js/data/moves.js`、`js/systems/combat.js`）：`radius`/`width`/`size`/`life` 合并 G0（升级）+ G1（超武）+ G2（专精）+ G5（潜能）+ G6（队长特性，含 Mega 队长正向翻倍）为各字段单一加算池，保留 G3（职业羁绊）、G4（龙属性羁绊）、G7（穿透成长、Mega Z 招式 `×1.5`）与 360° 扇角 `arc` 独立。
  - **规则文档**：同步扩展 `AGENTS.md` 中的「数值乘区约定」。
- **验证**：新增/扩展 `tools/test_damage_buckets.cjs` 覆盖耐力、冷却速度、双防、玩家四阶段减伤倍率、移速、非区域技能范围；同步回归 `test_battle_stats.cjs`、`test_pp_stats.cjs`、`test_area_balance.cjs`、`test_mega_system.cjs`、`test_squad_pp_schedule.cjs`、`test_abilities.cjs` 对应核心用例及 `test_server.cjs`；运行完整构建（`build.js`、`export_data.js`、`py -3.14 tools/make_seo_pages.py`）与本地无头 Edge 校验 `/` 和 `/dev.html`（0 报错）。

### v0.43.0-alpha.122 — 2026-12-05

- **双攻、技能倍率与最终伤害乘区归并加算重构**：
  - **双攻基础加算池**（`js/entities/player.js`）：新增 `attackParts(key)`，将 A1（成长/潜能/旧小队成长/招式 Buff）+ A2（全局 `atkMul`/普通特性 `attackBonus`）+ A3（队员特性 `SquadTraits.factor`）+ A4（队长特性 `LeaderAbilities.factor`）的正向增益合并为同一基础加算池；仅保留 A5（Mega `×1.5`）、A6（队员品质/星级 `ExpeditionQuality.ad`）与减益/代价项（`attackDebuff`、`< 1` 系数）独立乘算；`attackFor` 移除 `overclock` 转为纯 65/35 混合双攻。
  - **技能倍率 B1 池合并与加算**（`js/data/moves.js`、`js/systems/combat.js`）：`G.Moves` 新增 `baseDmgBase` / `baseDmgBonus` / `baseDmgPenalty` 使升级、超武及生得 `damage` 步长改为同池加算；`G.Combat.resolveMove` 将 A7（技能超频 `overclock`）与 B4（队长特性技能倍率 `LeaderAbilities.move` 正向增益）并入 B1 加算池，保留 B2（专精）、B3（职业羁绊）及 `< 1` 负面代价独立乘算。
  - **最终出伤 C3–C7 合并加算**（`js/systems/type-bonds.js`、`js/entities/enemy.js`）：将 C4（龙、5 钢、一般、超能、5 妖精全部拆开）与 C3（队长出伤）、C5（普通特性/道具）、C6（潜能出伤）、C7（远征果实）的正向增益合并为同一加算乘区，`< 1` 代价与 `0` 倍免疫独立结算；C1（克制×天气）、C2（暴击）与 C8（敌方防御/护盾）保持独立。
  - **长期数值乘区约定**（`AGENTS.md`）：固化「未明确提及『独立』或『结算』的属性提升默认归入对应基础加算乘区，减益/代价项保留独立乘区」开发准则。
- **验证**：
  - 单元测试：新增 `tools/test_damage_buckets.cjs`（3/3 通过），同步更新 `tools/test_battle_stats.cjs` 与 `tools/test_pp_stats.cjs` 对应断言；联合 `test_area_balance.cjs`、`test_mega_system.cjs`、`test_squad_pp_schedule.cjs`、`test_server.cjs` 全部通过。
  - 构建与实测：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 与 `git diff --check` 全部通过；重启本地服务并在无头 Edge 校验生产页/源码页（0 页面异常）及新双攻/B1/C3–C7 数值链路一致。

### v0.43.0-alpha.121 — 2026-12-05

- **区域打击技能范围乘区整合、8区域羁绊膨胀下调与陨石前摇延长**：
  - **区域打击单一加算乘区**（`js/data/moves.js`、`js/systems/combat.js`、`js/systems/player-stats.js`）：
    - 在 `G.Moves` 中为 `meteor`/`trail` 维护 `areaRadiusBase` / `areaRadiusBonus`，技能升级、超武进化及生得 `radius` 偏好步长改为同池加算；
    - 新增 `G.Combat.resolveMove` 统一修饰管线（同步接入 `tickMove`、`run` 与 `G.PlayerStats.move`），将专精、龙属性羁绊、训练家潜能、队长特性（含 Mega 翻倍）等全部非 8 区域羁绊的范围增幅以加算合入同一乘区。
  - **8 区域打击羁绊膨胀调整为 ×2**（`config/economy_config.json`）：`classBonds.area.maxRadiusMultiplier` 由 `3` 调整为 `2`，保持独立终乘，羁绊描述与实战同步生效。
  - **陨石类基础前摇延长 50%**（`js/systems/combat.js`）：新增 `METEOR_BASE_FALL = 0.75`（原 `0.5s` × 1.5；8 区域羁绊下对应 `1.5s`）。
- **验证**：
  - 单元测试：新增 `tools/test_area_balance.cjs`（3/3 通过，校验公共与生得流星/路径加算升级、多源统一加算乘区、`PlayerStats.move` 一致性、非区域技能不受影响、8 区域 `×2` 独立终乘与 `0.75s`/`1.5s` 陨石落点时间），联合 `test_class_bond_thresholds.cjs`、`test_squad_pp_schedule.cjs`、`test_server.cjs` 全部通过。
  - 构建与实测：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 与 `git diff --check` 全部通过；重启本地服务并在无头 Edge 校验 `maxRadiusMultiplier === 2`、`METEOR_BASE_FALL === 0.75` 与加算范围计算（0 页面异常）。

### v0.43.0-alpha.120 — 2026-12-05

- **PP 耗尽 1 秒填装前摇与 15 类技能基础最大 PP 调整**：
  - **1 秒填装前摇**（`js/systems/move-pp.js`）：新增 `RELOAD_DELAY = 1` 及状态字段 `reloadDelay` / `exhausted` / `exhaustNeed`；技能经 `consume`/`spend` 耗尽 PP 时触发 1 秒填装前摇，`MovePP.tick` 在前摇结束前不回复 PP，前摇耗尽后剩余 `dt` 正常衔接回复；期间重复尝试施法不重置前摇倒计时。
  - **15 类技能基础最大 PP 重设**（`js/systems/move-pp.js` `BASE_MAX`）：近战 `15`、冲刺 `10`、增益 `10`、投射物 `24`、扇形 `5`、回旋镖 `12`、能量柱 `5`、连锁 `12`、光环 `12`、新星 `3`、流星 `3`、路径 `2`、环绕 `16`、地雷 `5`、炮台 `3`。
- **验证**：
  - 单元测试：更新并扩展 `tools/test_squad_pp_schedule.cjs`、`tools/test_pp_stats.cjs`、`tools/test_parallel_skills.cjs`、`tools/test_manual_aim.cjs`、`tools/test_specialization.cjs`、`tools/test_special_items.cjs`、`tools/test_breakthrough.cjs`，联合 `tools/test_server.cjs` 全部通过。
  - 构建与实测：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 与 `git diff --check` 全部通过；重启本地服务并用无头 Edge 校验全部 15 类基础最大 PP 与 1 秒前摇（0 页面异常）。

### v0.43.0-alpha.119 — 2026-12-05

- **队员宝可梦 PP 机制重做与头顶 PP 进度条**：
  - **禁止施法期自然回蓝与空蓝锁停**（`js/systems/move-pp.js`）：针对全部队员宝可梦（`p.isSquadMember === true`），在非回充状态下 `MovePP.tick` 不再自然回复 PP；当 PP 耗尽进入 `refilling` 状态后，`consume`/`spend` 禁止释放技能并启动全速回充，直至 `current >= max`（100%）才解锁恢复施法；兼容 `orbit` 付费周期、`bondbeam` 持续扣蓝及近战/冲刺 `SquadAssault` `refill` 整备状态，队长 PP 机制保持不变。
  - **血条上方 PP 进度条**（`js/systems/squad.js`）：`Member.draw` 在队员血条上方新增 `28×3` PP 进度条（正常施法期 `#ffd23f`，空蓝回充锁定期 `#ff8a7b`，倒地 `#64748b`），星级标识同步上移至 PP 条上方。
- **远征日程表交互与休整事件权重调整**：
  - **0.8s 事件选择与放大展开动画**（`js/systems/expedition.js`、`css/expedition.css`）：新增 `EVENT_SELECT_MS = 800` 与 `pickEvent`，点击日程表可达事件后锁定其他节点并生成独立展开层 `.route-event-overlay` / `.route-event-card`，按事件主色调播放 0.8s 选中高亮、居中放大展开与淡入过渡动画后再进入对应事件（保留同步 `choose(row, col)` 接口及减弱动画兼容）。
  - **休整事件权重下调至 75%**（`config/economy_config.json`、`js/systems/expedition-rules.js`）：`eventWeights.rest` 由 `2.5` 下调为 `1.875`（无配置回退表同步由 `5` 下调为 `3.75`）。
- **验证**：
  - 单元测试：新增 `tools/test_squad_pp_schedule.cjs`（覆盖队员无自然回蓝、空蓝锁停至 100%、环绕与近战整备兼容、头顶 PP 条位置/配色绘制、休整权重 1.875 分布），并与 `test_pp_stats.cjs`、`test_parallel_skills.cjs`、`test_economy.cjs`、`test_expedition_supplies.cjs`、`test_battle_result.cjs`、`test_pokemon_training.cjs`、`test_server.cjs` 联合运行通过。
  - 构建与实测：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 与 `git diff --check` 全部通过；无头 Edge 实测远征日程表点击触发 0.8s 展开层并正确切入事件、战斗场景队员 PP 机制与进度条正常（0 页面异常）。

### v0.43.0-alpha.118 — 2026-12-05

- **绽放类技能基础数值平衡**：
  - **基础冷却与伤害调整**（`js/data/moves.js`）：新增 `BLOOM_BALANCE = { cdMult: 1.8, dmgMult: 2.1 }` 与 `applyBloomBalance`，统一对全部绽放类技能（`kind` 为 `nova`、`aura`、`bloom`，涵盖 36 个公共招式与 79 个生得技能）应用基础冷却延长 80%（`cd × 1.8`）与基础伤害提高 110%（`dmg × 2.1`）。
  - **兼容与派生缩放**：非绽放类技能数值不变；技能实例化（`G.Moves.instance`）、升级阶梯（`G.Moves.levelUp` / `levelsFor`）、超武进化、图鉴详情与数据导出（`tools/export_data.js`）均自动继承调整后的基础数值。
- **验证**：
  - 单元测试：`tools/test_battle_stats.cjs` 新增绽放类公共/生得技能精确 `×1.8` 冷却、`×2.1` 伤害与非绽放技能不变断言，并同步更新 `tools/test_innate_skills.cjs` 的绽放基线比对；运行相关战斗/羁绊/Z招式/Mega/服务端回归测试。
  - 构建产物：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 与 `git diff --check` 全部通过；无头 Edge 实测页面与绽放招式实例数值正常（0 页面异常）。

### v0.43.0-alpha.117 — 2026-12-05

- **队长专属 Mega 进化系统**：
  - **获取权限与 3 星固定潜能**（`js/systems/mega.js`、`js/systems/equipment.js`、`js/systems/trainer-talents.js`、`js/ui/equipment-ui.js`、`js/ui/dex-ui.js`）：
    - 仅面向队长宝可梦（队员不持有 `megaState`）；支持在同进化链家族开局携带 Mega 进化石获得 Mega 权限。
    - 队长在远征中达到 3 星（训练家 Lv.5）且未装备 Mega 石且自身家族存在可用 Mega 形态时，该次潜能选择首次刷新固定出现 1 次「获得Mega权限」（`mega_access`，不污染 57 张常规潜能池；手动单卡刷新可换出）；选择后赋予本局 Mega 权限并覆盖原携带道具栏位（清空 `activeItem`）。
  - **6 点能量规则与存档持久化**（`js/systems/mega.js`、`js/systems/expedition.js`、`js/entities/enemy.js`、`js/systems/expedition-save.js`）：
    - 能量上限 `6` 点；全清普通战斗 `+1`、全清精英战斗 `+2`、击败任意 BOSS 回满 `6` 点；仅携带 Mega 进化石时每天额外固定回复 `+1` 点（仅靠潜能获得权限不触发每日回能）；移除旧版按时间/击杀杂兵自动充能。
    - 能量满 6/6 后可随时按 `F` 键或点击 HUD Mega 按钮开启；远征存档节点同步保存与恢复 Mega 权限与当前能量。
  - **30 秒 Mega 形态与全维战斗机制**（`js/systems/mega.js`、`js/entities/player.js`、`js/entities/vfx.js`、`js/systems/combat.js`、`js/systems/leader-abilities.js`、`js/systems/leader-z-moves.js`、`js/systems/boss-combat.js`）：
    - 变身对应 Mega 形态持续 `30s`：生命/双攻/双防结算 `150%`、速度 `120%`、敏捷/耐力 `130%`，每秒回复 `10%` 最大生命；开启与结束时均触发 `320px` 大范围击退与短暂眩晕（普通/精英 `1.5s`、BOSS `0.9s`）。
    - 队长技能特效与 Z 招式切换为蓝紫配色（`PAL.mega` 与 `#7c6cff`）；通过 `installLeaderHooks` 包装 Gen 1–9 队长特性链，Mega 期间队长特性提供的技能效果增幅（射程/范围/击退/敏捷/频率/暴击/伤害等）翻倍；Z 招式技能范围提高 `50%`（`×1.5`）；对 BOSS 生得护盾削弱效率提高 `100%`（`×2.0`）。
  - **HUD 与本地调试**：战斗 HUD 改为清晰展示 `N/6` 与蓝紫进度条；本地源码调试面板新增「解锁全部 Mega 石」与「队长 Mega 满能量」测试按钮。
- **验证**：
  - 单元测试：`node --test tools/test_mega_system.cjs tools/test_equipment.cjs tools/test_trainer_talents.cjs tools/test_economy.cjs tools/test_base_buffs.cjs tools/test_server.cjs`（全部通过）。
  - 构建产物：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 与 `git diff --check` 全部通过；无头 Edge 浏览器实测开启/运行/结束 Mega 与 3 星潜能选择流程（0 页面异常）。

### v0.43.0-alpha.116 — 2026-12-05

- **宝可梦家园容量上限限制为 100 只**：
  - **容量与保护机制**（`js/systems/homestead.js`、`js/systems/capture.js`、`js/ui/developer.js`、`server/domain.cjs`）：将 `G.Homestead.MAX_ENTRIES` 调整为 `100`，客户端新增与服务端 `G.Homestead.normalize` 统一限制上限为 `100`；超出上限时优先淘汰最早的未锁定条目以保护 `locked: true` 宝可梦，若 100 个栏位全部锁定则拒绝覆盖并提示家园已满。
  - **界面容量显示**（`js/ui/homestead-ui.js`、`js/ui/menu.js`）：主菜单家园副标题、家园顶栏休息计数与「家园全览」弹窗标题同步显示 `当前数量 / 100`。
- **验证**：
  - 单元测试：`node --test tools/test_nobility_system.cjs tools/test_v0_43_108_features.cjs tools/test_server.cjs`（覆盖 100 上限截断、满员锁定保护、全锁拒绝覆写与服务端存档校验，全部通过）。
  - 构建产物：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 与 `git diff --check` 全部通过；无头 Edge 浏览器实测 `N / 100` 展示及核心流程通过（0 页面异常）。

### v0.43.0-alpha.115 — 2026-12-05

- **宝可梦家园全新 UI 布局与交互迭代**：
  - **顶部简洁化与绿色爵位进度条**（`dev.html`、`js/ui/homestead-ui.js`、`css/dashboard-ui.css`）：移除原家园标题下方的球数/保底胶囊条；顶部新增绿色联盟训练家爵位栏（`#hs-nobility-bar`），仅显示爵位等级与当前经验进度条（及「爵位详情」入口），不显示眩晕加成、每日补给及距下次奖励差距。
  - **左侧竖向列表与「家园全览」锁定**（`js/systems/homestead.js`、`js/ui/homestead-ui.js`）：左侧展示竖向滚动的家园宝可梦列表，并在列表栏头新增「家园全览」按钮（`#hs-overview-btn`），打开原网格浏览弹窗（`#homestead-overview-overlay`）支持一键锁定/解锁（`entry.locked`）与快速定位；服务端 `server/domain.cjs` 通过 `G.Homestead.normalize` 自动同步并校验 `locked` 字段。
  - **右侧浅蓝主操作台、左右轮播与三色按钮**：中央主舞台（`#hs-main-stage`）两侧展示上一只/下一只宝可梦预览卡与绿色左右切换箭头（支持键盘 `←`/`→`），下方排列深红「精灵球捕捉」、粉红「十连捕捉」、紫色「大师球捕捉」三枚按钮，操作台底部展示当前精灵球与大师球数量且不显示保底计数。
  - **十连排除规则与捕捉率调整**（`js/systems/capture.js`、`js/systems/homestead.js`）：新增 `G.Homestead.batchCandidates`，十连捕捉自动排除已锁定（`locked: true`）与闪光（`shiny: true`）宝可梦；精灵球基础捕捉率提升至 `10%`（`0.10`），保底起始次数从 `50` 次下调至 `20` 次（连续失败满 20 次后每次递增 `+2%`）。
  - **获得勋章飞入爵位进度条动效**（`js/ui/homestead-ui.js`、`css/dashboard-ui.css`）：单只或批量捕获结算获得联盟勋章后，`playMedalFlyAnimation` 从主舞台宝可梦位置迸发金色勋章沿二次贝塞尔弧线飞向顶部爵位进度条，同步驱动进度条填充、经验数字增长与升级弹出动效（支持减弱动效开关与切页自动清理）。
- **验证**：
  - 单元测试：`node --test tools/test_nobility_system.cjs tools/test_v0_43_108_features.cjs tools/test_capture_gacha_research.cjs tools/test_namecard_rank_rewards.cjs tools/test_exchange_gacha.cjs tools/test_server.cjs`（全部通过）。
  - 构建产物：`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 与 `git diff --check` 全部通过。
  - 无头 Edge 浏览器实测：验证新版家园布局、绿色爵位条不显示冗余三项且全页不显示保底文案、左右绿色箭头与竖向列表切换、「家园全览」锁定与十连自动跳过锁定及闪光宝可梦、单只/十连捕获后金色勋章飞入进度条动画与进度增长，控制台与页面异常为 `0`。

### v0.43.0-alpha.114 — 2026-12-03

- **神兽/幻兽联盟勋章 ×5/×3 倍率与联盟币 ×10 联动**：
  - **神兽与幻兽识别倍率**（`js/systems/nobility.js`、`js/systems/capture.js`）：`G.Nobility` 新增 `MYTHICAL_DEX`（21 只幻之宝可梦）及 `speciesKind` / `speciesMedalMult` 判定；捕获神兽（`leg: true` 且非幻兽）时 `captureMedals` 结算联盟勋章 ×5，捕获幻兽时 ×3。
  - **联盟币 ×10 发放**（`js/systems/nobility.js`、`js/ui/homestead-ui.js`、`js/ui/nobility-ui.js`）：`G.Nobility.addMedals` 每次发放 `gain` 联盟勋章时同步向 `save.leagueCoins` 累加 `gain * 10`（受 `1e8` 上限保护），家园单只/十连结算框与爵位说明同步展示勋章倍率及联动获得的联盟币并即时刷新顶栏。

### v0.43.0-alpha.113 — 2026-12-03

- **十连捕获逐只展示成功结算与移除重播／演示按钮**：
  - **批量捕获逐只展示**（`js/ui/homestead-ui.js`、`js/ui/capture-stage.js`）：`G.CaptureStage` 实例新增 `showSuccessIdle` 方法；批量（最高十连）同屏捕捉动画播放完毕后，若存在捕获成功的宝可梦，自动切换至单只特写舞台依次展示每只成功宝可梦的完整结算界面（实时 PMD 待机动画、品质逐级跃迁、8 项个体与联盟勋章），通过「下一只 (i/N)」衔接并在末尾附上本批次汇总。
  - **界面精简**（`js/ui/homestead-ui.js`、`js/ui/capture-stage.js`）：移除家园顶栏「捕捉演出演示」入口及单抽／批量结算中的「重播演出」按钮。

### v0.43.0-alpha.112 — 2026-12-03

- **捕捉指示条 0–100 循环变速、捕获后宝可梦待机与个体值词条修正**：
  - **0–100 单向循环变速滚动**（`js/ui/capture-stage.js`）：重构 `planTrajectory` 与 `gaugeSpeedStats`，指针改为从 `0 → 1`（`0–100%`）反复正向循环滚动，速度曲线由初始常速平滑提速至中段峰值再按四次方平滑减速至 `0` 并精确停在预设 `finalPos`，移动时附带速度感尾迹。
  - **捕获成功待机展示**（`js/ui/capture-stage.js`）：`successBurst` 后半段精灵球轻移至侧前方并保持柔和发光，被捕获宝可梦跃回场地中央并在 `done` 阶段持续播放实时 PMD `Idle` 待机动画。
  - **个体值词条与索引对齐**（`js/ui/homestead-ui.js`）：对齐 `progression-mon.js` 与 `dex-ui.js` 的真实个体值定义（`iv[0]=生命`、`iv[1]=物攻`、`iv[3]=特攻`、`iv[4]=物防`、`iv[5]=特防`、`iv[2]=速度`、`iv[6]=敏捷`、`iv[7]=耐力`），移除错误的「暴击」「射程」标签并修正 `ivRaised` 提升高亮索引。

### v0.43.0-alpha.111 — 2026-12-03

- **重制宝可梦家园 2D 精灵球捕捉演出、十连同屏与独立演示剧场**：
  - **2D 捕捉演出引擎**（`js/ui/capture-stage.js`、`dev.html`、`js/main.js`）：新增 `G.CaptureStage`（并导出全局 `playCapture({ success, seed })` 接口），采用 `requestAnimationFrame` 真实时间状态机（约 7.0s）与 `visibilitychange` 后台切回 `dt` 钳制保护。实现景深林间草地、摇曳草叶与浮光、宝可梦实时 PMD 待机动画、蓄力抛物线投球、局部星闪与 `78ms` 命中顿帧、能量轮廓包裹→轻微拉伸→弯曲流线残影吸入、重力挤压双回弹扬尘、场景融合捕捉指示条（含红色成功区间）、三段不同节奏晃动、暗场聚焦悬念停顿，以及成功锁定星光彩带／失败接缝漏光挣脱跳回的完整演出。
  - **严格结果与动画分离及多实例同屏**：起手前由 `planTrajectory(success, seed)` 与 `mulberry32(seed)` 确定性规划全程粒子及指针轨迹，前半段（飞行及前两轮晃动）成功与失败完全一致不泄底，指针最终经缓动平滑停在红色区域内（成功）或外（失败）；内置 Web Audio 轻量合成音效、静音与减弱震动/闪光选项（兼容 `prefers-reduced-motion`），共享单 `rAF` 调度器支持 10 个以上实例同屏播放。
  - **家园接入、批量十连与演示台**（`js/ui/homestead-ui.js`、`css/dashboard-ui.css`）：重做单只捕捉剧场（点击「投出精灵球／大师球」淡出起手，演出结束后衔接个体品质逐级跃迁、8 项个体、联盟勋章与重播按钮），并在家园顶栏新增「批量／十连精灵球捕捉」同屏模式及「🎬 捕捉演出演示」独立演示台（支持播放成功、播放失败、确定性重播、十连同屏演示、音效与减震开关，适配桌面横屏与手机竖屏无重叠裁切）。

### v0.43.0-alpha.110 — 2026-12-03

- **联盟爵位界面字段修复与调试功能扩展**：
  - **修复 `undefined` 显示**（`js/systems/nobility.js`、`js/ui/nobility-ui.js`）：`G.Nobility.view` 补充导出 `xpNext`（等同 `need`）与 `dailyBalls`（等同 `dailyPokeballs`），并在 `G.NobilityUI.render` 添加兜底取值，修复爵位面板及家园顶栏中的 `undefined` 显示问题。
  - **开发者模式扩展**（`js/ui/developer.js`）：货币增减列表加入 `pokeball`（精灵球）与 `masterball`（大师球）读写支持，并在调试面板新增「获取精灵球 +10」「获取大师球 +1」「随机将宝可梦加入家园」快捷操作；若家园/爵位界面开启中则同步刷新视图。

### v0.43.0-alpha.109 — 2026-12-03

- **联盟训练家爵位、眩晕直传家园、品质跃迁揭示与每日邮箱**：
  - **直接移送与结算展示**（`js/systems/capture.js`、`js/systems/homestead.js`、`js/game.js`、`js/ui/run-ui.js`）：击败普通（基础 `0.05%`）与精英（基础 `0.5%`）宝可梦触发眩晕后不再生成场上停留点，直接进入玩家家园并提示「`xx`已经被移送到宝可梦家园中休息」；击败首领晕倒后仍需靠近停留 5 秒移送。对局及远征检查点（`checkpoint` / `restoreCheckpoint`）持久化本局移送列表，结算界面 `#over-homestead` 展示本局移送的全部宝可梦。
  - **随机 8 个体与品质逐级跃迁动画**（`js/systems/nobility.js`、`js/core/db.js`、`js/ui/homestead-ui.js`、`css/dashboard-ui.css`）：家园捕获成功均匀随机 8 项 1–31 个体值（`grant` / `grantFamily` / `grantShiny` 新增 `ivOverride`，已拥有物种按项取 `max(old, new)`），按均值划分 `Common (≤15]` / `Rare (15,20]` / `Epic (20,28]` / `Legendary (28,30.5)` / `Mythic [30.5,31]`；捕捉界面弹窗按逐级跳跃光效从普通一路跃变揭示最终品质与 8 项个体明细。
  - **联盟勋章、爵位经验与每 5 级眩晕加成**（`js/systems/nobility.js`、`js/ui/nobility-ui.js`）：捕获失败固定奖励 50 联盟勋章，捕获成功基础 200 勋章并按品质叠加（`≥史诗 +200`、`≥传说 +500`、`≥神话 +3000`）。Lv.1–20 升级所需勋章按 `level * 50` 从 50 递增至 1000，Lv.20+ 固定 1200；每 5 级获得一次基础眩晕倍率加成（Lv.1–100 每次 `+2%`，Lv.100+ 每次 `+0.5%`）；Lv.1–200 每 40 级解锁 1 个二段式后缀称号（`见习勋爵`、`星辉男爵`、`秘境子爵`、`冠冕伯爵`、`创世大公`），集成至 `G.Namecard` 与名片编辑器。
  - **每日登录奖励邮箱与服务端同步**（`js/systems/mailbox.js`、`js/ui/mailbox-ui.js`、`dev.html`、`js/ui/ui.js`、`js/ui/menu.js`、`js/main.js`、`server/domain.cjs`）：新增独立 `#scr-mail` 邮箱界面及顶栏红点提醒，每个日历日首次登录／回到主菜单自动发放 1 封爵位补给邮件（1–20 级含 10 精灵球，20 级以上每提升 20 级 +10 球），支持单领与一键领取；服务端 `domain.cjs` 载入 `nobility.js` / `mailbox.js` 并对爵位进度、邮箱记录及后缀称号解锁执行边界校验。
- **验证与构建**：
  - 新增 `tools/test_nobility_system.cjs` 并同步更新 `tools/test_capture_gacha_research.cjs`，连同 `test_namecard_rank_rewards.cjs`、`test_exchange_gacha.cjs`、`test_v0_43_108_features.cjs` 与 `test_server.cjs` 全部通过（38/38）。
  - 执行 `node tools/build.js`（`app.min.js`）、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py`、Playwright 无头浏览器实测验证与 `git diff --check`。

### v0.43.0-alpha.108 — 2026-12-03

- **二段式称号、11 项新研究任务、宝可梦家园双球捕抓、战斗末段警示与无限阿尔宙斯队位**：
  - **二段式称号**（`js/systems/namecard.js`、`js/ui/namecard-ui.js`、`css/namecard.css`、`server/domain.cjs`）：称号拆分为「修饰前缀（`titlePrefix`，含默认前缀、`xx最爱的` 研究前缀及形容词类成就）+ 身份后缀（`titleSuffix`，含段位、成就与 `xx训练家`／`xx之友`）」双槽自由组合（`pair:PRE|SUF`），同时兼容历史单段称号及服务端校验与长度限制放宽（96/64 字符）。
  - **宝可梦研究改版**（`js/systems/research.js`、`js/ui/dex-ui.js`、`js/entities/player.js`、`js/systems/leader-z-moves.js`、`js/systems/z-moves.js`、`js/systems/squad.js`、`js/systems/progress.js`、`js/game.js`）：替换为 11 项家族任务——队长通关 1/3/5/6/7/8 星难度（8★ 奖励头像）、队员升 3★ 10 次、队长击败裂缝 BOSS 10 次、释放 Z 招式 1000 次（奖励后缀 `xx训练家`）、全 8 项个体达到 30+（奖励前缀 `xx最爱的`）与释放生得技能 100000 次（奖励后缀 `xx之友`），每项保持 +200 联盟币；生得/Z 施放采用内存累计并在战后/暂停/存档统一落盘以避免战斗期 I/O 抖动。
  - **精灵球精简与双来源**（`js/systems/capture.js`、`js/core/db.js`、`js/world/world.js`、`js/entities/pickup.js`、`js/systems/league-rank.js`、`js/ui/league-rank-ui.js`、`js/systems/exchange.js`、`js/ui/exchange-ui.js`、`server/exchange.cjs`）：仅保留 `pokeball`（精灵球）与 `masterball`（大师球），旧版 `greatball`（×2）/`ultraball`（×5）及交易所旧挂单自动折算迁移；撤除战后随机掉球，地图大型宝箱 `bigchest` 以 30% 概率掉落可拾取精灵球（战结束时自动回收地上残留精灵球），段位 `TIER_MILESTONES` R5 与 R8 首次达成各赠送 1 枚大师球。
  - **宝可梦家园独立局外界面**（`js/systems/homestead.js`、`js/ui/homestead-ui.js`、`dev.html`、`js/ui/ui.js`、`js/ui/menu.js`、`css/dashboard-ui.css`）：战斗晕倒宝可梦停留 5 秒后改为直接安置进 `#scr-homestead`（保留 24 小时超时清理），每只仅限尝试捕捉 1 次（失败立即离开）；精灵球基础捕获率 2%（全账号失败 50 次后每次递增 +2%，捕获成功后清零），大师球 100% 捕获且不影响保底计数。
  - **最后 20s／10s 警示 & 每 60 天阿尔宙斯**（`js/game.js`、`js/systems/expedition.js`、`css/expedition.css`、`js/systems/economy.js`、`js/systems/expedition-supplies.js`、`js/ui/expedition-loot-ui.js`）：最后 20 秒与最后 10 秒触发屏周红色渐变脉冲与 `#journey-status` `data-timer-warn`（10 秒内强化脉冲框、中央倒数横幅与逐秒提示音）；第 60 天起每逢 `day % 60 === 0`（60/120/180…天）Boss 节点固定遭遇阿尔宙斯（#493），每次击败后为本局 `arceusSquadSlots` 永久追加 `+1` 队伍位置（无上限）。
- **验证与构建**：
  - 新增 `tools/test_v0_43_108_features.cjs` 并同步更新 `tools/test_capture_gacha_research.cjs` 与 `tools/test_exchange_gacha.cjs`；运行上述套件连同 `test_namecard_rank_rewards.cjs`、`test_expedition_supplies.cjs` 与 `test_server.cjs` 全部通过（35/35）。
  - 执行 `node tools/build.js`（`app.min.js`）、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 与 `git diff --check` 通过。
  - 通过本地 Playwright 无头浏览器分别在 `http://127.0.0.1:8000/` 正式构建版与 `dev.html` 实机验证主菜单「宝可梦家园」进入/退出、二段式称号组合预览、图鉴 11 项研究任务卡片、交易所双球过滤、家园大师球捕捉流程，以及战斗剩余 15s / 5s 时的 `data-timer-warn="20"`／`"10"` 状态切换，全程零控制台与页面异常。

### v0.43.0-alpha.107 — 2026-12-03

- **固拉多（#383）队长特性调整与 Lv.5 灼烧破盾强化**：
  - `js/systems/leader-hoenn.js`：移除固拉多 `desolate` 基础被动中火/地面属性 +80% 增伤（以及大日照自带的火属性天气增伤倍率），保留永久大日照与每 0.5 秒全场灼烧；在 `move(p, m)` 中新增仅对固拉多队长自身（`p === captain()`）生效的绽放类技能（`aura`、`nova`、`bloom`）溅射范围 `+100%`（`radius` / `size` / `nova` 的 `speed` 与 `visualScale` ×2）；导出 `burnShieldMultiplier(owner)`（在 `five` 激活后返回 `burnShield: 3`）。
  - `js/entities/enemy.js`、`js/systems/abilities.js`、`js/systems/type-bonds.js`、`js/systems/boss-combat.js`：为常规灼烧、特性灼烧及火系羁绊燃尽（`ignite`）的 DOT 伤害统一标记 `burnDot: true`；`G.BossCombat.damage` 读取 `G.LeaderHoenn.burnShieldMultiplier(e.burnOwner || e.lastAttacker)`，使 Lv.5「焦土熔岩」下灼烧 DOT 对 Boss 生得护盾的削减倍率提升 +200%（3×）。
  - `config/leader_abilities_gen3.json`、`tools/import_leader_gen3.cjs` & `js/ui/dex-ui.js`：更新 `#383` 固拉多 `five.hoenn.burnShield = 3`、`source.core`/`advances`、`description.zh` 及中英精简 `display` 展示文案（含「灼烧对生得护盾的削减量提高200%」），并在图鉴「概览」卡中完整拼接多行进阶描述避免截断第二条效果。
- **验证与构建**：
  - 在 `tools/test_leader_gen3.cjs` 新增固拉多 `#383` 单元测试（验证火/地属性增伤归 1、自身绽放翻倍而队友不变、Lv.5 下灼烧对 Boss 生得护盾造成 3× 削减），`tools/test_leader_gen3.cjs`（8/8）与 `tools/test_leader_descriptions.cjs`（1/1，覆盖全 9 世代 508 家族）全部通过。
  - 更新 `js/data/changelog.js` 与 `js/data/lang-zh.js`，运行 `node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 与 `git diff --check` 通过，并在本地 `http://127.0.0.1:8000/` 无头浏览器验证 `#383` 固拉多图鉴特性卡显示正常且零控制台报错。

### v0.43.0-alpha.106 — 2026-12-03

- **GPU 负载持续偏高、精灵缓存回收与生得技能前期战斗性能优化**：
  - `js/entities/player.js`：移除 `Player.draw` 对队长与上阵队友每帧设置 `ctx.shadowColor` / `ctx.shadowBlur = 9` 导致的 GPU 离屏高斯模糊着色器开销，改为轻量的脚底青色光圈描边（0 模糊着色器）。
  - `js/core/sprites.js`、`js/systems/expedition.js`、`js/systems/spawner.js`：将精灵图集 LRU 上限 `MAX_SHEETS` 从 `420` 降至 `220`（`IDLE_MS = 20000`），新增 `G.Sprites.trim(keepDexes, maxKeep)` 释放过时贴图（清空 `src` 以便浏览器回收 `WeakMap` 白色/灰色/黑色全表离屏画布与 GPU 纹理）；`G.Sprites.preload` 支持按动作子集预加载，野怪与常规敌人不再一次性预加载全部 7 张动作表；在退回主菜单（`Backdrop.restore()`）及战后缓存超 `140` 张时自动裁剪保留当前相关精灵，并在 `Expedition.reset()` / `DexUI.close()` 清理隐藏 DOM 中的大量节点与精灵 `<canvas>`。
  - `js/game.js` & CSS（`css/dashboard-ui.css`、`css/pokedex.css`、`css/expedition.css`、`css/namecard.css`）：在非战斗远征页面（`state === 'journey'`）与主菜单被全屏子页面遮挡时彻底跳过底层主画布绘制；主菜单 `Backdrop.render` 节流至 `30 FPS`；缓存 `hurtEdge` 与雾天 `fogG` 径向渐变（不再每帧重建）；移除全屏弹层/工具栏的实时 `backdrop-filter: blur(...)` 合成开销。
  - `js/entities/fx.js`：优化生得技能高并发特效渲染——`drawBeam` 分段步进翻倍、`drawSlash` 与 `drawRing` 使用 `2×` 图元并收敛上限、伤害飘字用双次偏移 `fillText` 替代高开销的矢量路径 `strokeText`。
- **验证与构建**：
  - 新增 `tools/test_gpu_perf_guards.cjs` 并通过全部断言；复跑 `tools/test_squad_drag_perf.cjs` 与 `tools/test_squad_traits.cjs`（15/15）均通过。
  - 实机无头 Edge 基准对比（`1280×800`）：主界面 `drawImageCalls` 从 `14,198` 降至 `3,496`（-75.4%）、`ScriptSec` 从 `0.369s` 降至 `0.157s`；远征日程界面底层渲染 `drawImageCalls` 从 `16,224` 与 `shadowBlurDraws` `312` 均降至 `0`。
  - 更新 `js/data/changelog.js` 与 `js/data/lang-zh.js`，重新运行 `node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 通过；通过浏览器实测 `http://127.0.0.1:8000/` 完成「主菜单 -> 远征精英战斗 -> 暂停保存返回主菜单 -> 打开图鉴（966 图鉴页签与精灵正常加载） -> 返回主菜单」全流程，视觉与功能正常且零控制台/页面报错。

### v0.43.0-alpha.105 — 2026-12-03

- **队伍管理界面与卡片拖拽性能优化**：
  - `js/ui/reorder-grid.js`：重构指针拖拽热路径，使用单个 `requestAnimationFrame` 合帧处理高频 `pointermove`；幽灵卡片定位改为 `left: 0; top: 0` + 缓存 `halfW`/`halfH` 的 `transform: translate3d(...) rotate(-4deg)`，移除每次移动对 `offsetWidth`/`offsetHeight` 的同步回流读取；拖拽开始时一次缓存滚动容器（`.squad-battle-scroll`、`.squad-warehouse-strip`）与全部 `[data-squad-drop]` 矩形边界（按倒序匹配优先内层目标，并保留 0×0 虚拟 DOM 测试的 `document.elementFromPoint` 回退）；边缘自动滚动仅在处于边缘热区且发生实际滚动时续订下一帧。
  - `css/expedition.css`：移除 `#scr-squad`（改为 `rgba(5,20,35,.95)`）和 `.squad-modal`（改为 `rgba(3,14,36,.88)`）的实时全屏 `backdrop-filter: blur(...)`；将 `.squad-drag-ghost` 从 `filter: drop-shadow(...)` 改为 `box-shadow: 0 12px 24px #001b35aa` 与 `will-change: transform`；在 `.squad-drag-active` 期间禁用卡片/槽位/按钮 `transition` 并在 `.squad-pick` 上关闭 `pointer-events`；为 `.squad-field-slot, .squad-reserve-slot` 增加 `contain: layout style`。
  - `js/ui/ui.js`：为 `G.UI.tick(dt)` 的画布精灵维护 `drawKey`（动画名、帧索引、方向、剪影、阴影、贴图就绪状态、画布尺寸），非闪光精灵在同一动画帧内跳过 `clearRect` 与 `drawImage`；在 `document.body.classList.contains('squad-drag-active')` 且已绘制首帧时暂停后台头像重绘。
  - `js/game.js` & `js/ui/squad-ui.js`：`#scr-squad` 全屏遮罩开启期间（`G.SquadUI?.isOpen?.()`）跳过主循环中的 `render()` / `Backdrop.render(...)` 底层全屏重绘，并在拖拽期间跳过 `G.SquadUI.tick()` 的羁绊与详情轮询。
- **验证与构建**：
  - 新增 `tools/test_squad_drag_perf.cjs` 并通过全部断言（验证 `rAF` 合并 40 次连续 `pointermove`、零 `offsetWidth`/`offsetHeight` 与零 `elementFromPoint` 读取、`translate3d` 位移、`0×0` 回退，以及 `G.UI.tick` 同帧跳过、`squad-drag-active` 暂停和闪光粒子的连续重绘）。
  - 运行 `node tools/test_squad_traits.cjs`（15/15 通过）；`node --test tools/test_abilities.cjs` 与 `node tools/test_squad_bonds.cjs` 仅余既有的上游/早期阈值重构基线差异（未改这些逻辑）。
  - 更新 `js/data/changelog.js` 与 `js/data/lang-zh.js`，运行 `node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 通过；通过隔离无头浏览器在 `http://127.0.0.1:8000/` 实测进入远征并打开 `#scr-squad`，验证将队伍 2 号位宝可梦拖至候补仓库再拖回 2 号位（期间 `body.squad-drag-active` 与 `.squad-drag-ghost` `translate3d(...)` 生效且释放后干净清理）及打开/关闭详情弹窗，全程零控制台或页面报错。

### v0.43.0-alpha.104 — 2026-12-02

- **第 2–9 世代生得新 Z 招式系统统一实装**（`js/systems/leader-z-moves.js`、`js/systems/leader-johto-z.js`、`js/systems/leader-hoenn-z.js`、`js/systems/leader-sinnoh-z.js`、`js/systems/leader-unova-z.js`、`js/systems/leader-kalos-z.js`、`js/systems/leader-alola-z.js`、`js/systems/leader-galar-z.js`、`js/systems/leader-paldea-z.js`）：
  - 将 `leader-z-moves.js` 的 `runGen1InnateZ` 泛化为面向全 9 世代的 `runInnateZ`（`L._innateZ` / `L._innateZResolve`），并解除 `activate()` 的仅限 Gen 1 限制：第 2–9 世代全部 434 个队长家族（连同第 1 世代共 508 家族 / 966 形态）释放主动 Z 时统一按当前进化与形态生得技能模板演出 `2.2s–5.3s` 强化 Z 招式、切换 18 系专属 Z 炫彩调色板，并获得「施法全程 + 结束后 2 秒」队长无敌与八角 Z 护盾。
  - 新增 `resolveEffectiveType` 支持第 4 世代洛托姆家电形态切换（`#479`）与第 5 世代黑白酋雷姆（`#646`）/ 盖诺赛克特属性卡带（`#649`）动态切换 Z 属性配色与特效；为各世代 Z 投射物与直伤自动附加 `johtoZ`/`hoennZ`/`sinnohZ`/`unovaZ`/`kalosZ` 标记及单次施法 Token，确保既有跨代首领 `≤65%` 伤害预算、Z 击杀返还/回蓝与击杀触发词条继续生效。
  - 精简重构第 2–9 世代 `leader-*-z.js` 调度模块（含补齐丰缘 `hoenn338` 键），由 `L._innateZ` 统一承担主 Z 几何与视觉演出，同时保留各世代关键战术与 Lv.3/Lv.5 进阶联动（护盾、解控、天气、反伤池、痛觉池净化、濒死救援、棘背龙后暴露、卡洛斯/帕底亚持续回复队列等）。
  - 升级 `tools/polish_leader_all_desc.cjs` 读取 `js/data/fixed-skills.js` 为全 9 世代 508 家族生成统一的 `[Innate Z · 技能名]` / `【技能名·Z】` 双语 `display.active[0]` 文案，同步更新 `config/leader_abilities_gen2..9.json` 与 `tools/desc_gen2..5.json`（保留 `source`/`description` 原记录）。
- **验证与构建**：
  - 新增 `tools/test_innate_z_gen2_9.cjs`（3/3 通过）：验证全 508 家族 Z 调度注册完整（`zKinds.length === 508`）、第 2–9 世代多模板时长（`2.2s–5.3s`）/ Z 炫彩 / 施法+2 秒无敌窗口、洛托姆/酋雷姆/盖诺赛克特动态属性切换与进化切换。
  - 运行 `node --test tools/test_leader_descriptions.cjs`（1/1 通过，508 家族校验）、`tools/test_leader_abilities.cjs`（9/9 通过）、`tools/test_leader_gen2.cjs`（6/6 通过）、`tools/test_leader_gen3.cjs`（7/7 通过）、`tools/test_leader_gen4.cjs`、`tools/test_leader_gen5.cjs`、`tools/test_leader_gen6..9.cjs`（全部 Z 招式调度与首领预算测试通过；Gen 4/5/6/7/8/9 存在与本改动无关的既有非 Z 用例失败：`gen4` 树苗龟普攻充能、`gen5` 商店阶段限制、`gen6..9` 默认利息与诊所购买经验，沿袭分支既有基线）。
  - 更新 `js/data/changelog.js`、`js/data/lang-zh.js`，运行 `node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 通过；并用浏览器实机验证 `http://127.0.0.1:8000/` 图鉴中第 2/3/9 世代特性弹窗文案及零控制台错误。

### v0.43.0-alpha.103 — 2026-12-02

- **调整部分职业羁绊二级生效数**（`config/economy_config.json`、`js/systems/squad-bonds.js`、`js/ui/dex-catalog.js`、`js/ui/squad-ui.js`）：
  - 在保持一级阈值 `3` 不变的基础上，为 `classBonds.projectile`（`[3, 6]`）、`classBonds.melee`（`[3, 6]`）、`classBonds.bloom`（`[3, 5]`）、`classBonds.area`（`[3, 8]`）、`classBonds.orbit`（`[3, 8]`）设置各自二级阈值；其余职业维持默认（`beam` / `chain` / `summon` 为 `[3, 7]`，`buff` 为 `[3, 5]`）。
  - `G.SquadBonds` 新增 `thresholds(kind)` 并用 `isTier2(b)` 替代 `agilityPct`、`move`、`afterHit` 中的硬编码 `tier === 7` 判断；`state(kind).tier` 在达到二级时返回对应二级阈值（5/6/7/8），`describeAt` 动态显示各自二级所需数量。
  - 同步更新 `js/ui/dex-catalog.js`（图鉴职业羁绊徽章与 `thresholds` 展示）和 `js/ui/squad-ui.js`（队内羁绊计数分母）以读取 `G.SquadBonds.thresholds`。
- **验证与构建**：
  - 更新 `tools/test_projectile_tier7_bond.cjs` 适配投射物 6 人二级阈值，新增 `tools/test_class_bond_thresholds.cjs` 校验全部 9 个职业的一/二级阈值、`state().tier`、未达标/达标时的战斗效果门控及描述文本；`node --test tools/test_class_bond_thresholds.cjs tools/test_projectile_tier7_bond.cjs` 3/3 通过。
  - 更新 `js/data/changelog.js`、`js/data/lang-zh.js`，运行 `node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 通过。

### v0.43.0-alpha.102 — 2026-12-02

- **加强 7 投射物职业羁绊**（`config/economy_config.json`、`js/systems/squad-bonds.js`、`js/systems/combat.js`）：
  - 在 `classBonds.projectile` 新增 `pierceBonus: 3`、`critDamageMultiplier: 1.5` 配置。
  - `G.SquadBonds.move` 在 `b.kind === 'projectile' && b.tier === 7` 时为 `v.pierce` 增加 `+3` 并设置 `v.bondCritFactor = 1.5`；`G.Combat` 的 `critMul` 将 `m?.bondCritFactor || 1` 乘入暴击伤害倍率（尊重 `G.LeaderAlola.finalCrit` 上限），并同步更新 `describeAt` 三语文案。
- **验证与构建**：
  - 新增 `tools/test_projectile_tier7_bond.cjs`（2/2 通过）：验证 6 人（3 阶）不触发、7 人（7 阶）对 `projectile` / `cone` / `boomerang` 的穿透 +3、暴击 1.5 倍暴击伤害倍率及与焦距镜（`zoomlens`）叠加、队长与 Z 招式隔离均符合预期。
  - 更新 `js/data/changelog.js`、`js/data/lang-zh.js`，运行 `node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 通过。

### v0.43.0-alpha.101 — 2026-12-02

- **建筑卡住超 5 秒敌方宝可梦满状态预警重刷**（`js/entities/enemy.js`、`js/systems/expedition.js`、`js/game.js`）：
  - 在 `Enemy` 新增 `wallStuckT` / `wallAnchorX` / `wallAnchorY` 计时追踪与 `resetFullState(x, y)`：当非飞行敌人与墙壁或实心建筑碰撞且无法有效脱离锚点（28px 内）持续达到 `5s`（冰冻/眩晕/正常贴身静止不触发），由 `EnemyMgr.update` 将其移出战场（不计击败、不触发掉落、联机通知 `enemyGone(e, false)`），重置为满血、清空全部异常/羁绊状态与新实体 ID。
  - 在远征战斗中通过 `G.Expedition.requeueEnemy(enemy, anchor)` 将重置后的敌人放入 `run.pendingSpawns`（2 秒地面预警圈，且计入波次未清空判定，不重复计入 `run.spawned`）；在非远征/联机房主模式通过 `G.EnemyMgr` 内置 `pendingRespawns` 与 `drawWarnings(ctx)`（接入 `game.js` 地面绘制层）同样显示 2 秒预警后在玩家附近空旷位置刷新。
- **验证与构建**：
  - 新增 `tools/test_stuck_respawn.cjs`（3/3 通过），覆盖非远征 5 秒移除/满状态重置/2 秒预警重刷、远征 `requeueEnemy` 重入 `pendingSpawns`、冰冻与自由移动不误触发。
  - 无头 Edge 访问 `/dev.html` 实测远征战斗卡墙重刷全流程通过（`QA_STUCK_RESPAWN_PASS`，0 页面异常）。
  - 更新 `js/data/changelog.js`、`js/data/lang-zh.js`，执行 `node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 通过。

### v0.43.0-alpha.100 — 2026-12-02

- **战斗大量怪物同屏 CPU 占用与掉帧优化**（`js/world/world.js`、`js/entities/enemy.js`、`js/game.js`、`js/systems/pathing.js`、`js/systems/squad.js`、`js/systems/type-bonds.js`、`js/systems/abilities.js`、`js/systems/leader-abilities.js`、`js/systems/weather.js`、`js/systems/expedition.js`）：
  - **世界地形与碰撞零字符串查询**（`js/world/world.js`）：新增数字区块索引 `dataByNum`、单槽热缓存 `getChunk` 与区块内每格实心道具数组 `solidAt`，消除 `terrainAt`/`propAtTile`/`collide` 每帧高频 `cx+','+cy` 与 `tx+','+ty` 字符串分配；`collide` 首轮无碰撞立即早退（免除第二遍扫描），同时缓存 `drawVignette` 径向渐变。
  - **怪物主循环与空间网格**（`js/entities/enemy.js`、`js/game.js`）：`EnemyMgr.rebuildGrid` 复用桶数组并移至 `e.update` 后、移除 `game.js` 中紧随其后的重复 `rebuildGrid` 调用；`EnemyMgr.separate` 在累积 6 个相邻挤压后外层立即跳出；`Enemy.updateAI` 内联距离与单位向量计算、复用单次 `nearestPlayer` 并在 `Enemy.draw` 中为非淡出存活怪物省略多余 `ctx.save/restore`。
  - **小队与寻路**（`js/systems/pathing.js`、`js/systems/squad.js`）：远征模式下距队长 180px 内的队友复用队长 BFS 寻路场（7 次 BFS 降至 1 次）；缓存 `G.Squad.deployed()` 与 `G.Squad.actors()` 数组避免每帧数千次临时数组分配，并将 `Squad.tick` 中的 `refresh()` 节流至 0.15s 或存活位掩码变化时即时触发。
  - **每怪每帧系统快路径**（`js/systems/type-bonds.js`、`js/systems/abilities.js`、`js/systems/leader-abilities.js`、`js/systems/weather.js`、`js/systems/expedition.js`）：`TypeBonds` 在无 `typeBondState` 时直接返回且 `drawEnemy` 在无图标时跳过 `ctx.save` 与 `ctx.font` 赋值；`Abilities.enemyTick` 仅在队伍存在 `baddreams` 时查询天气/液面；`LeaderAbilities.enemyTick` 改用 O(1) 距离判断替代 `queryCircle` 并在无相关状态/光环时早退；`Weather.speedFor` 在无天气时直返 `1`；`Expedition.tick` 改用 `some` 做 O(1) 存活检测。
- **构建与验证**：
  - 浏览器（无头 Edge，全 6 名随行伙伴）同条件性能基准对比：100 怪 1× 由 `48.0 FPS` 升至 `56.1 FPS`（`World.collide` `0.61→0.16 ms/f`、`Path.update` `0.56→<0.05 ms/f`、`Squad.tick` `1.63→0.68 ms/f`）；180 怪 1× `EnemyMgr.update` 由 `3.93→2.76 ms/f`、`Enemy.update` 由 `3.07→2.11 ms/f`、`World.collide` 由 `0.97→0.29 ms/f`；180 怪 3× 保持 `33.1 FPS`（软件渲染器下 `EnemyMgr.update` `6.42 ms/f`）。
  - 单元测试 `test_difficulty.cjs`、`test_agility_cooldown.cjs`（11/11）、`test_expedition_supplies.cjs`（9/9）全部通过；构建 `node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 通过。
- **已知限制**：`test_expedition_damage.cjs` 第 15 行（4 vs 5）为此前 3 合 1 改版后的既有旧断言失败，与本次性能优化无关。

### v0.43.0-alpha.99 — 2026-12-02

- **开局随行品质 1 伙伴与「随行伙伴」卡包**（`js/data/expedition-cards.js`、`js/systems/expedition-supplies.js`、`js/systems/expedition.js`）：
  - 在 `G.ExpeditionCards.PERKS`（`long-march` 长征之路卡包）新增 `expedition:startCompanion`（随行伙伴 / Starting Companion，上限 `max: 3`），每张提供开局随机品质 1 宝可梦 +1；并补全 `ES` 西班牙语映射与 `tools/qa_expedition.cjs` 商店人数断言。
  - 新增 `G.ExpeditionSupplies.grantStartingCompanions(s)`，在 `G.Expedition.begin(captain)` 完成 `unitPool` 与 `LeaderAbilities` 初始化后调用，默认加入 1 只（连同卡包加成合计 `1..4` 只）来自当前池品质 1 家族的随机伙伴并扣减对应卡池库存，随行信息写入首日日程提示与初始存档节点。
- **调试面板一键解锁卡包同步与多倍速/候补栏位生效修复**（`js/net/server-client.js`、`js/ui/developer.js`、`js/game.js`）：
  - 在 `G.Server` 暴露 `markPackDirty()` 并跟踪 `inFlight` 状态：当调试面板执行 `unlockAllCards()` 时标记 `packDirty = true`（并在未发送状态同步更新 `pendingSave.localPacks = true` 而不篡改飞行中请求的 `base` 快照），确保 `/api/save` 通过 `localPacks` 校验并立即 `flush()`，解决服务器模式下 `speed:1.5/2/3` 与 `expedition:reserve:1..4` 在 600ms 定时保存或 `/api/run/start` 时被静默回滚的问题。
  - `unlockAllCards()` 同步刷新活动远征中的 `run.permanentPerks.reserveSlots` 以及已打开的设置、小队与卡包界面。
  - `G.Game.setSpeed` 新增允许 `'journey'` 非战斗远征状态切换倍速，且 `G.Game.expeditionResume()` 恢复战斗前从 `G.Settings.get('runSpeed')` 同步有效倍速（遵循解锁权限与联机房主权限）。
- **构建、发布与验证**：
  - 更新 `js/data/changelog.js`、`js/data/lang-zh.js`，运行 `node tools/build.js`（`185` 脚本、`app.min.js?v=55a9537814`）、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 通过。
  - 单元测试 `test_pack_server.cjs`（1/1）、`test_sync_recovery.cjs`（12/12）、`test_server.cjs`（18/18）、`test_card_packs.cjs`（7/7）、`test_debug_recent.cjs`（2/2）、`test_icon_resources.cjs`（6/6）、`test_expedition_supplies.cjs`（9/9）共 55/55 全部通过；`test_abilities.cjs` 保持 63/76 通过（13 项既有基线失败未变）。
  - 隔离 `:memory:` 服务端 + 无头 Edge 访问 `/dev.html` 实测通过（`QA_DEV_SPEED_PASS`）：账号登录点击 F2 一键解锁后 `speed:*`、`expedition:reserve:1..4` 与 `expedition:startCompanion` 持久写入服务端并于刷新后保留，设置 `3×` 进入远征、`'journey'` 态改 `2×`、进入战斗按 `V` 切回 `3×`（实测流速约 `2.95×`）、`/api/run/beat` 与 `RESERVE_LIMIT = 8` 及开局 4 份品质 1 随行均正常；新鲜账号未解锁卡包开局自动加入 1 只品质 1 伙伴并上阵，局中解锁后 `RESERVE_LIMIT` 立即变为 `8`。
- **已知限制**：`tools/test_expedition.cjs` 仍保留历史远征配置改动前的 17 项旧失败；`tools/qa_expedition.cjs` 仅更新开局伙伴数断言（第 19 行），未重跑全语种全流程浏览器 QA。

### v0.43.0-alpha.98 — 2026-11-30

- **彻底移除战斗画布灰阶滤镜与屏幕外倒地队友空绘**（`js/core/sprites.js`、`js/systems/squad.js`）：
  - 将 `G.Sprites.gray(img)` 由 `x.filter = 'grayscale(1)'` 改为使用可复用暂存画布（`willReadFrequently: true`）进行单次整型亮度计算，再写入独立 GPU 缓存画布并按 `WeakMap` 复用（同时拦截 `0×0` 无效图集并仅在跨域像素受限异常时兜底滤镜），彻底消除战斗渲染路径上的 `CanvasRenderingContext2D.filter` 依赖与潜伏读回风险。
  - 在 `G.Squad.Member.draw(ctx)` 中为倒地状态（`this.dead`）增加 `G.Camera.sees(this.x, this.y, 70)` 视口裁剪，倒地队友移出镜头后跳过离屏绘制与星级描边文本。
- **构建与验证**：
  - `node tools/build.js`、`node tools/export_data.js` 与 `py -3.14 tools/make_seo_pages.py` 全部成功（输出 `js/app.min.js?v=129c130185`，185 scripts，9151 KB；966 只宝可梦、803 招式、59 道具、130 成就、18 竞技场、1883 条翻译；20 个 SEO 页面与英文版 `en/`）。
  - 隔离内存服务下有头 GPU Edge 帧率压测（`PROD_ALIVE` 及 `DEAD_0`~`DEAD_5` 与自然受击倒地 `deadCount=5, captureCount=3`）全部稳定在 `99.1~101.5 FPS`（`avgMs: 9.85~10.09`、`maxMs: 12.7~18.4`、`filterSets: 0`）。
  - `node --test tools/test_pokemon_training.cjs tools/test_expedition_supplies.cjs tools/test_expedition_save.cjs` 22/22 全部通过。
- **已知限制**：
  - 本地 8000/8001 服务及 Chromium 实机未再复现「倒下 3 只后 ≤10 FPS」的现象；若玩家此前在同源端口开启旧页面，`version.json` 响应头此前带 `max-age=3600` 或浏览器仍运行旧版缓存资源，需强刷页面确认已加载 `js/app.min.js?v=129c130185`。

- **手机端离线测试版 APK**（`android/offline/AndroidManifest.xml`、`tools/build_android_offline.cjs`）：
  - 升级离线包清单与测试发放阈值至 `versionCode=98`、`versionName=0.43.0-alpha.98-offline`（`androidOfflineTestGrant=98`，保持无 `INTERNET` 权限与独立测试包名 `com.gugusb.pokesurvivor.offlinetest`），并支持在 `platforms/android-35` 缺席时自动回退至最高可用已安装平台（本机使用 `platforms/android-36/android.jar` 与 `build-tools/36.0.0`）。
  - 执行 `node tools/build_android_offline.cjs --sdk D:\GuguFiles\AIWorkspace\PokeSurvivor\tools\cache\android-sdk\sdk --java D:\Env\Java\ms-17.0.16` 生成 `tools/cache/android-offline/PokeSurvivor-Next-alpha.98-offline.apk`（`87,240,840` 字节，SHA-256 `83c26b7c9f221b51aabc86f83e5ce062574276ee3fb7ce51946e39ff1fc56543`）。
  - `apksigner verify` v2/v3 签名校验通过（当前工作区新生成 `offline-test.p12`，证书 SHA-256 `67a58b02d53cc7ed7af7d6927b1ccadbf7c539d9e5b5480a49f8800d464b196e`）；`node tools/check_android_apk.cjs` 通过（`entries: 14073`、`resourcesCompression: 0`、`resourcesOffset: 1572`）。
  - 无头 Edge 触屏横屏（`844×390`）验证离线网页 `tools/cache/android-offline/assets/web`：首次引导、测试资源发放（`coins=999999999`、`leagueCoins=999999`、`t1=99999`、`t10=99999`、`gems=99999`、三类精灵球各 `999`）、联网入口隐藏、`dev` 模块剥离、图鉴三模与远征战斗均正常，`fps: 101.8`、`errors: []`；未连接真机安装运行 APK 本体。

### v0.43.0-alpha.97 — 2026-11-30

- **修复倒地／晕倒宝可梦导致急剧掉帧**（`js/core/sprites.js`、`js/systems/squad.js`、`js/entities/player.js`、`js/ui/ui.js`）：
  - 在 `G.Sprites` 新增基于 `WeakMap` 的单次离线图集缓存 `gray(img)` 与 `black(img)`，并在 `Animator.draw` 中直接通过 `opts.gray` / `opts.black` 绘制预处理离屏图集，同时合并重复的 `sheet()` 查询，将图集缓存上限 `MAX_SHEETS` 从 `200` 调整至 `420`（`IDLE_MS = 25000`）以减少激战与 `Faint` 图集频繁驱逐重建。
  - 移除 `G.Squad.Member.draw(ctx)` 中每帧全画布 `ctx.filter = 'grayscale(1)'` 与 `Player.draw(ctx)` 中倒地状态下仍启用的 `ctx.shadowBlur = 9`，并将 `G.UI.tick` 剪影分支的每帧 `ctx.filter = 'brightness(0)'` 改为复用 `opts.black` 缓存绘制。
- **修复并强化宝可梦升星动画**（`js/ui/squad-ui.js`、`css/expedition.css`）：
  - 在 `showNextRankUp()` 弹窗打开时立即预载前后形态精灵表并调用 `G.UI?.tick?.(0)` 完成首帧绘制，新增 `.rankup-burst` 金色星爆光晕与星级弹出动画（`@keyframes rankup-burst` / `rankup-stars`），展示窗口由 `1800ms` 调整为 `2400ms`（支持「继续」与 `Esc` 随时跳过）。
  - 修复系统开启 `prefers-reduced-motion: reduce` 或游戏内 `calm` 模式时原样式强制隐藏 `.rankup-before` 并禁用全部关键帧导致升星过渡完全消失的问题，改为柔和淡出／淡入过渡（`rankup-calm-out` / `rankup-calm-in`）。
- **验证**：
  - `node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 构建与导出通过（`app.min.js?v=4310aafcf1`）；`node --test tools/test_pokemon_training.cjs` 9/9 通过。
  - 无头 Edge 实机对比测试 `/dev.html`（60 帧 `requestAnimationFrame` 均值）：修复前 3 名倒地队友导致单帧耗时由 `9.96ms`（`100.4 FPS`）飙升至 `19.99ms`（`50.0 FPS`）；修复后在 `gray`/`black` 缓存命中下，活体基线 `9.97ms`（`100.3 FPS`）、3 名倒地队友 `10.00ms`（`100.1 FPS`）、倒地队友 + 4 只场内晕倒可捕捉宝可梦 `10.00ms`（`100.0 FPS`），零 `pageerror`。
  - 实机验证正常模式（`rankup-fuse` / `rankup-reveal` / `rankup-burst` / `rankup-stars`）及 `prefers-reduced-motion: reduce`（`rankup-calm-out` / `rankup-calm-in`，`.rankup-before` 保持可见）与前后画布非零像素绘制。

### v0.43.0-alpha.96 — 2026-11-30

- **流浪商人特殊招募严格遵循训练家等级品质上限**（`js/systems/unit-pool.js`、`js/systems/expedition-supplies.js`、`js/ui/expedition-market-ui.js`、`tools/test_expedition_supplies.cjs`）：
  - 在 `G.UnitPool` 新增 `maxQuality(level)` 与 `drawOwned(members, rng, level)` 品质上限过滤；未传 `level` 保持兼容，传入训练家等级时（Lv.1→Q1、Lv.2→Q2、Lv.3→Q3、Lv.4→Q4、Lv.5–6→Q5）仅从不超过上限的家族中抽取旧友复制体。
  - 修复 `highStar(s, rng)` 原本忽略 `s.trainerLevel` 直接遍历全卡池的漏洞，改为按 `G.Economy.levelRow(s.trainerLevel).odds` 分品质桶加权抽取并严格受当前训练家等级最高品质约束（无符合库存的 3★ 家族时降级尝试 2★）。
  - 在 `G.ExpeditionSupplies.merchant(s, mode)` 中将 `owned`、`stars`、`skill`、`type` 及兜底补槽统一锁定在 `s.trainerLevel` 上限；仅 `quality`（「品质优选」）保留高品质刷新特权，以 `Math.min(G.Economy.maxLevel(), s.trainerLevel + 1)` 配合 `[0.25, 0.5, 1, 2, 4]` 权重提供 +1 档品质（如 3 级时可刷新出 Q4）。
  - 同步更新「品质优选」三语服务说明并在 `tools/test_expedition_supplies.cjs` 补充 Lv.3 全模式品质上限及 `quality` 模式 +1 档放行回归测试。
- **验证**：
  - `node --test tools/test_expedition_supplies.cjs tools/test_economy.cjs` 21/21 全部通过。
  - `node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 构建与 SEO 导出通过（`app.min.js?v=32ca5d61ea`）。
  - 无头 Edge 浏览器实机验证 `/` 与 `/dev.html`：确认 5 项流浪商人服务与更新后的「品质优选」描述渲染、Lv.3 下 `stars`/`owned`/`skill`/`type` 最高仅出 Q3、`quality` 可稳定滚出 Q4 且不超过 Q4、`390×844` 移动端无横向溢出（`mobileOverflow: 0`），零 `pageerror`。

### v0.43.0-alpha.95 — 2026-11-30

- **修复图鉴横向世代／分类条无法查看或翻阅后续世代的问题**（`dev.html`、`css/pokedex.css`、`js/ui/dex-ui.js`）：
  - 在 `#dex-gens` 外包裹 `#dex-gen-wrap` 并新增左右翻页箭头 `#dex-gen-prev` / `#dex-gen-next`（依据横向溢出自动显隐，左右端点以半透明防抖动占位），同时将原隐藏滚动条改为细长可见横向滚动条。
  - 为 `#dex-gens` 绑定鼠标滚轮横向滚动（`deltaY -> scrollLeft`）、鼠标左键拖拽平移防误触点击、触摸原生滑动与 `Resize`/`MutationObserver` 自动同步。
  - 切换筛选条件或选择第 6–9 世代时保留横向滚动位置，并基于 `getBoundingClientRect` 将激活页签自动维持在视口可见范围内（宝可梦、道具、羁绊三大图鉴共用，切换一级模式自动重置至左侧）。
- **验证**：
  - `node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 构建与 SEO 导出通过（`app.min.js?v=77aaa5561d`）。
  - 无头 Edge 浏览器实机验证 `/`（`1366×860` 与 `390×844`）：确认鼠标滚轮（`scrollLeft: 0 -> 260`）、左右箭头、点击第 9 世代帕底亚保持可见（`sl: 270`、`firstDex: 906`）以及道具图鉴条溢出箭头均正常，零 `pageerror`。

### v0.43.0-alpha.94 — 2026-11-30

- **146 项游戏图标全面换新**（`js/ui/icons.js`、`js/data/items.js`、`js/data/starter-items.js`、`js/data/breakthrough-items.js`、`js/data/expedition-cards.js`、`js/data/upgrades.js`、`js/systems/levelup.js`、`js/systems/card-packs.js`、`js/ui/menu.js`、`tools/test_icon_tools.cjs`）：
  - 按 `new_texture/selected/index.json` 与 `definitions.json`（素材来源 `Angais/pixel-art-atlas-1.4m`，CC0 1.0），将 120 份精选 16×16 像素纹理嵌入 `G.Icons.UI`，并将通用 `G.Icons.UI.coin`（含 `--ico-coin` CSS 变量）更新为 `pixel:269975` 定制金币纹理。
  - 逐条替换全部 146 项非原生条目绑定（首领道具 7 项、属性初始道具 25 项、突破道具 10 项、远征专属道具与果实/津贴/扩充/事件卡 60 项、永久成长 11 项、升级选项 3 项、主菜单入口 8 项、卡包条目 22 项），清除原有星形/莓果通用占位，同时完整保留全部 33 项既有原生携带道具与界面的 `existing-native` 绘制定义。
  - 更新 `tools/test_icon_tools.cjs` 中 `metronomeitem` 与 `elitescout` 的图标断言并与 `new_texture/selected/NOTICE.md` 保持署名兼容。
- **验证**：
  - `tools/audit_icons.cjs` 清单审计全部 179 条图标定义通过（`missingIconNames: 0`、`missingInventoryEntries: 0`、`explicitStarEntries: 0`）。
  - `node --test tools/test_icon_resources.cjs tools/test_icon_semantics.cjs tools/test_icon_tools.cjs tools/test_card_packs.cjs tools/test_levelup.cjs` 全部通过。
  - `node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 构建导出通过。
  - 无头 Edge 浏览器端到端验证 `/`、`/dev.html`、`/en/`：确认 `--ico-coin` 为 16×16 SVG、主菜单 13 枚图标与道具图鉴 89 枚图标正常解码、`G.Icons.UI` 共 195 项全图集 Canvas/SVG 绘制与多端布局正常，零 `pageerror`。

### v0.43.0-alpha.93 — 2026-11-30

- **第一世代（关都 74 家族）远征 Z 招式重做**（`js/systems/leader-z-moves.js`、`js/systems/leader-abilities.js`、`config/leader_abilities_gen1.json`、`tools/test_leader_abilities.cjs`）：
  - **充能与触发**：Z 招式充能继续绑定队长特性规则（`120s` 基础充能、`d.charge.event` 双倍充能加速及家族勋章解锁条件），第 2–9 世代 Z 招式实现保持不变。
  - **生得技能 Z 招式匹配执行**：在第一世代队长释放主动 Z 时，根据当前形态生得技能（`G.FIXED_SKILLS` / `G.INNATE_SKILLS` 及 `zMeta.profile`）执行对应 Z 招式，覆盖全部 14 类攻击型模板（`aura`、`cone`、`beam`、`nova`、`melee`、`boomerang`、`dash`、`mine`、`chain`、`orbit`、`trail`、`meteor`、`projectile`、`turret`）以及 2 组辅助型生得技能的 Z 圣域脉冲演出，随进化形态切换属性与模板，并保留原有 3/5 级进阶词条对 Z 的联动增强。
  - **施法期及结束后 2 秒队长无敌**：在 `G.LeaderAbilities` 新增 `zGuardUntil = zUntil + 2` 与 `beforeHurt` 队长全免伤判定，队长在 Z 施法完整演出期间及结束后 2 秒内免疫所有伤害，并在空中渲染图层绘制动态八角 Z 护盾（末 0.5 秒闪烁提示结束）。
  - **长时施法与特效大幅强化**（`js/entities/vfx.js`、`js/entities/fx.js`、`js/entities/projectile.js`、`js/systems/combat.js`、`js/game.js`）：
    - 全部第一世代 Z 模板重做为 `2.2s–5.3s` 多段长时施法演出。
    - 新增 18 种属性专属 Z 炫彩调色板（`G.VFX.PAL.z_*` / `G.VFX.zPal`）更换 Z 期间技能特效颜色，实装弹幕/法球双层残影、加粗光线外缘与残影斩击、双层落点预警圈与地面旋转 Z 法阵，并将技能覆盖范围放大至 2.2×–5×。
    - 同步更新 `config/leader_abilities_gen1.json` 74 组主动 Z 的 `zh`/`en` 双语展示文案。
- **验证**：
  - `node --test tools/test_leader_abilities.cjs tools/test_leader_descriptions.cjs`（10/10 通过），新增覆盖 8 类第一世代生得 Z 模板的时长、专属 Z 配色及施法+结束 2 秒无敌窗口回归用例。
  - `node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 构建导出通过。
  - 无头 Edge 浏览器端到端验证 `/dev.html`、`/`、`/en/`：确认图鉴特性页签与更新弹窗文案同步、真实远征战斗中 Z 时长 `2.2s–5.3s` / Z 配色 / Canvas 绘制 / 施法+2 秒无敌及零 `pageerror`。

### v0.43.0-alpha.92 — 2026-11-30

- **宝可梦图鉴新增远征队员特性展示**（`js/systems/squad-traits.js`、`js/ui/dex-ui.js`、`css/pokedex.css`）：
  - 在 `G.SquadTraits` 提取无全局状态依赖的 `textFor(def, n)` 文案格式化接口，在 `G.DexUI` 概览与特性装备页签中统一展示当前宝可梦家族的远征队员特性。
  - 卡片展示品质标签、触发时机/独立型分类、效应类型及 R3 段位解锁提示，支持 `★ / ★★ / ★★★` 星级切换预览不同星级下的特性描述与数值。
- **图鉴一级菜单与道具图鉴 / 羁绊图鉴**（`dev.html`、`js/ui/dex-ui.js`、`js/ui/dex-catalog.js`、`css/pokedex.css`）：
  - 在图鉴顶部新增一级导航栏 `#dex-top-nav`，支持切换「宝可梦图鉴（默认）」「道具图鉴」「羁绊图鉴」；沿用双栏英雄横幅、悬浮胶囊标签与右侧筛选网格的统一视觉风格，并支持桌面端与手机横/竖屏（含 `#topbar` 安全间距适配）。
  - **道具图鉴**：汇总 `116` 项道具与携带装备（携带主动道具、常规被动、卡包基础增益、首领/裂隙专属、远征专属、18 种 Z 招式石与 Mega 进化石），支持按解锁状态/首领/远征/叠加规则/子分类筛选、搜索、查看机制详情与获取途径，并支持跳转卡包或对应 Mega 宝可梦图鉴。
  - **羁绊图鉴**：汇总 `42` 项羁绊（18 种属性羁绊、9 种职业羁绊、15 个种族蛋组），在 `G.SquadBonds` 新增 `describeAt(kind, n, tier)` 共用全段效果格式化；支持层数滑块与预设档位实时预览插值数值，以及在「关联宝可梦」页签点击一键跳转至宝可梦图鉴。
- **验证**：
  - `node --test tools/test_squad_traits.cjs`（15/15 通过）；`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py` 构建导出通过。
  - 无头 Edge 浏览器端到端实机验证 `/dev.html`、`/`、`/en/`（桌面 `1366×860`、竖屏 `390×844`、横屏 `844×390`）：确认队员特性星级切换、道具图鉴检索与跳转、羁绊图鉴滑块预览与宝可梦跳转及三端排版正常，零 `pageerror`。

### v0.43.0-alpha.91 — 2026-11-30

- **备战席 4→8 格扩展与两列八格排版**（`js/data/expedition-cards.js`、`js/systems/card-packs.js`、`js/systems/expedition-supplies.js`、`js/systems/squad.js`、`js/ui/squad-ui.js`、`css/expedition.css`）：
  - 在「长征之路」卡包新增 4 张备战扩展卡 `expedition:reserve:1..4`（单卡 +1 备战上限，4 张全部解锁后由初始 4 格升至 8 格）。
  - `G.Squad.reserveLimit()` 动态读取当前局远征补给 `reserveLimit`（4–8），并调整 `.squad-warehouse-strip` 为 2 列多行紧凑布局以容纳两列八个备战格。
- **卡包九折百连随机直抽**（`js/systems/card-packs.js`、`server/server.cjs`、`js/ui/card-packs-ui.js`、`css/style.css`）：
  - 新增 `G.CardPacks.drawBulk(s, rng, id, 100)` 与服务端 `/api/packs/action` `count === 100` 支持：按 `Math.floor(price * count * 0.9)` 原子扣费，若剩余卡数不足 100 则抽取剩余全部；直接随机抽取不进入三选一队列，并在 UI 中展示集中汇总回执 `.pack-bulk-receipt`。
- **宝可梦升星三合一改造**（`config/economy_config.json`、`js/systems/squad.js`、`js/systems/expedition.js`）：
  - 将 `mergeCopies` 由 `2` 调整为 `3`；`G.Squad.consolidate()`、`canRecruit()` 与 `Member.poolCopies`（`1 / 3 / 9`）及商店「可合成升星」标记（需已持有至少 `mergeCopies - 1 = 2` 个同名同星同伴）统一适配三合一。
- **训练家潜能池与单卡刷新改造**（`config/trainer_talents.json`、`js/systems/trainer-talents.js`、`js/ui/trainer-talents-ui.js`、`css/trainer-talents.css`）：
  - 禁用 `silver_exp_share`（「战斗经验值+1」）与 `ultra_reroll_master`（「有概率刷新更高品质宝可梦」），生效潜能池共 `57` 个；全潜能强制单局持有上限 `1`，获取后在后续刷新与升级发牌中不再出现。
  - 重构 `G.TrainerTalents.reroll(s, serial, index, rng)` 与单卡刷新按钮（支持 `Shift+1/2/3` 快捷键），仅重随指定的单张潜能槽位并维持原槽位顺序。
- **队员特性解耦重构 v4.0.0 与 Buff -20% 并入 Stacker**（`docs/TRAIT_DECOUPLING_PROPOSAL.md`、`data/trait_rework_index.json`、`js/data/trait-rework.js`、`js/data/squad-traits.js`、`js/systems/squad-traits.js`、`docs/TRAIT_CATALOG.md`、`tools/import_trait_rework.cjs`、`tools/export_squad_traits.cjs`）：
  - 移除训练家经验条件收益及原 Plan B 的 `v3_*` 16 套条件模板；确立 7 类正交触发条件（每类严格 49 个家族：`day_end` ×1、`squad_kill_90` ×1、`recruit_3` ×1、`xp_gain_3` ×1、`kill_30` ×1、`rest_end` ×2、`star_up` ×2）与 10 类通用条件收益（经济 `gold`/`mon_xp`/`free_refresh`、叠层 `bond_self`/`bond_adjacent`/`bond_max_type`、Buff `heal_captain`/`stat_atk_spa`/`stat_agi_sta`/`stat_crit`），并保留 6 个独立型特性（`166` 家族 / `244` 物种）。
  - 将约 20% Buff 家族（`-23` 家族 / `-36` 物种，`114 → 91`）并入 Stacker 叠层类（`154 → 177`，`59/59/59` 均分），保持全图鉴非终端∶终端 `368:141` 家族、`773:193` 物种（`80.02% : 19.98%`）。

### v0.43.0-alpha.90 — 2026-11-29

- **966 形态 / 509 家族生得技能体系与公有技能池分离**（`tools/generate_innate_skills.cjs`、`js/data/fixed-skills.js`、`js/data/moves.js`、`js/data/support-skills.js`、`js/data/starters.js`、`js/systems/squad.js`、`js/systems/progression-mon.js`、`js/systems/expedition-training.js`、`js/systems/leader-hoenn.js`、`js/systems/leader-sinnoh.js`、`js/systems/leader-unova.js`）：
  - 根据 `docs/INNATE_SKILLS_GEN1-9_PROPOSAL.json` 生成全部 `509` 个家族、`529` 个形态变体（共 `966` 条图鉴编号映射）的生得技能数据写入 `js/data/fixed-skills.js`，替换所有初始伙伴、自选主角与远征队员的默认初始技能；原有 `G.Moves.ALL` 与 `G.Moves.POOL` / `poolFor(mon)` 严格保留为「公有技能」池，生得技能不混入随机学习池。
  - 在 `G.Moves` 引擎层实现 `INNATE_DELTAS`（`m1 / c1 / c2` 四级阶梯与 `2*m1 + c1 + c2` 超武突破公式，含近战扇角 `+60°` 上限 `360°`）、`levelsFor(id)`、`syncInnateForm(p, oldDex, newDex)`（跨形态进化改变主属性时按新形态 Lv.1 模板重算并保留当前等级与超武/专精元数据，不累乘旧形态收益），以及 `tags/mech` 对接丰缘/神奥/合众队长机制标签（`punch`、`sound`、`whip`、`kick`、`contrary-leaf-storm` 等）。
  - 更新 `js/data/support-skills.js` 使其基于 `G.FIXED_SKILLS` 派生全部 `70` 个辅助型生得技能形态而不覆写生得技能表；更新 `js/systems/expedition-training.js` 使具有 `evoMod` 的生得辅助技能在突破时使用其设计超武数值。
- **详情界面的可交互技能按钮与全面详情弹窗**（`js/ui/skill-detail.js`、`js/ui/squad-ui.js`、`js/ui/backpack-ui.js`、`js/ui/dex-ui.js`、`css/expedition.css`、`dev.html`）：
  - 将「查看详细信息」面板（`#squad-detail`）中的技能卡改造为可交互按钮 `.squad-skill-btn`，区分显示「生得」/「公有」徽标与引导提示；同时在战斗背包（`#scr-backpack`）与图鉴招式页签（`#scr-dex`）接入统一的技能详情弹窗 `G.SkillDetail.open(...)`。
  - 点击技能按钮后弹出 `#squad-skill-dialog`，展示图标、生得/公有属性与机制标签、Lv.1 基础参数、当前实战冷却/倍率/PP 与专精、`m1/c1/c2` 成长顺序、Z 招式设计预览及 `Lv.1 → Lv.5` + `超武` 完整升级成长表（高亮当前等级，支持 `Esc` 仅关闭技能弹窗而不退出宝可梦详情）。
- **测试、构建与验证结果**：
  - 新增 `tools/test_innate_skills.cjs`，并更新 `tools/test_fixed_skills.cjs` 与 `tools/test_training_support.cjs`；运行通过 `test_innate_skills.cjs`（5/5）、`test_fixed_skills.cjs`（4/4）、`test_training_support.cjs`（9/9）、`test_levelup.cjs` 与 `test_battle_stats.cjs`（`test_abilities.cjs` 与 `test_leader_gen9.cjs` 中的既有关卡/抽卡测试按既有分支状态存在预存差异，与本次生得技能改动无涉）。
  - 执行 `node tools/build.js`、`node tools/export_data.js`，并使用 Playwright 在 Microsoft Edge 中对 `dev.html` 与打包版 `index.html` 实机验证图鉴与远征详情页交互弹窗零报错通过。本机未安装 Python 3.14（`py` 命令不可用），故未重新生成 `make_seo_pages.py` 静态 SEO 页面。

### v0.43.0-alpha.89 — 2026-11-28

- **开局编队上限与新经验曲线**（`config/economy_config.json`、`js/systems/expedition.js`）：
  - 开局编队上限由 `1` 提升至 `2`（Lv.1–6 对应 `2–7` 编队上限，Lv.5 扩容至 `8`）；所有非战斗事件（商店、技能修炼、野外探险、宝可梦训练室、休整）结束固定获得 `1` 点训练家经验；休息营地「锻炼」额外 `+2` 经验（含结束保底共计 `3` 点，睡觉共计 `1` 点）；重算并降低 Lv.1→2 及全段升级经验为 `6 / 16 / 24 / 26 / 28`（总计 `100 XP`），使第一周期末专注冲级达 Lv.4（常规 Lv.3）、第二周期末专注冲级达 Lv.6。
- **精英波比例、1G 刷新与经验罐 5 倍容量**（`config/economy_config.json`、`js/systems/expedition.js`、`js/systems/expedition-supplies.js`）：
  - 精英战斗由全员精英改为按周期 `25% / 35% / 50%` 比例均匀晋升精英怪（`eliteEnemyRatioByCycle`）；商店基础刷新费用降至 `1G`（无尽第 5 周期起 `2G`）；经验罐基础存储容量由 `1000` 提升 5 倍至 `5000`。
- **移除默认利息并转为唯一首领道具**（`js/data/expedition-cards.js`、`js/systems/economy.js`、`js/systems/expedition-supplies.js`、`js/systems/trainer-talents.js`、`js/ui/expedition-loot-ui.js`）：
  - 移除远征默认战斗利息，新增唯一远征首领道具「联盟存折」（`interestbond`，`boss: true, unlock: true, infinite: false, expeditionOnly: true`）加入「长征之路」卡包；解锁并在局内首领奖励获得后方激活利息结算，未持有时战报隐藏利息项且潜能池屏蔽「定期储蓄」。
- **休整独立图标与学技能标签/图标**（`js/systems/expedition.js`、`js/ui/expedition-training-ui.js`、`js/ui/trainer-talents-ui.js`、`js/systems/levelup.js`、`css/expedition.css`、`css/trainer-talents.css`）：
  - 日程表休整事件独立使用 `⛺` 图标及青绿边框底色以区分野外探险（`❧`）；技能修炼室与训练家潜能选招界面展示新招式图标及属性、职业羁绊、伤害类别标签。
- **验证**：
  - `node --test tools/test_economy.cjs tools/test_expedition_supplies.cjs tools/test_trainer_talents.cjs tools/test_boss_chests.cjs tools/test_pack_server.cjs tools/test_server.cjs`（59/59 通过）。
  - `node tools/build.js`、`node tools/export_data.js` 与本地网页实测验证（`dev.html` 及生产 `/` 零报错；本机未安装 Python 3.12+，未重跑 `make_seo_pages.py`）。
  - 手机离线测试版 APK：`node tools/build_android_offline.cjs` 构建 `PokeSurvivor-Next-alpha.89-offline.apk`（`versionCode=89`，沿用 `alpha.74` 同一签名证书 `eaad4e88…`，`apksigner verify` v2/v3 通过，`check_android_apk.cjs` 14073 项通过）。

### v0.43.0-alpha.88 — 2026-11-28

- **放生宝可梦获得金币特效**（`js/ui/squad-ui.js`、`css/expedition.css`）：
  - 在详情页放生按钮与拖拽放生区触发 `playReleaseGoldFx()`：播放 `coin` 音效、弹出金色 `+1 G` 飘字、生成飞向 `.squad-wallet` 的金币粒子并触发金币栏高亮动画（兼容 `calm` 与 `prefers-reduced-motion`），放生提示补充 `(+1 G)`。
- **原买经验队员特性改为每获得 3 点训练家经验触发**（`data/trait_rework_index.json`、`js/data/trait-rework.js`、`tools/import_trait_rework.cjs`、`js/systems/squad-traits.js`、`js/systems/economy.js`、`docs/TRAIT_CATALOG.md`）：
  - 将原 26 个 `buy_xp` 家族统一改为 `conditionId: 'xp_gain_3'`（1× 数值倍率，中/英/西三语文案）；`G.Economy.addXp()` 触发 `G.SquadTraits.trainerXpGained(gain)` 累计 `xpProgress` 并每满 3 点触发一次 `xp_gain_3`（带递归锁防止 `exp@xp_gain_3` 自循环，且 `xpProgress` 写入远征本地存档快照）。
- **统一商店宝可梦售价 3G / 放生返还 1G**（`config/economy_config.json`、`js/systems/expedition.js`、`js/ui/squad-ui.js`）：
  - 1–5 品质 `unitTiers` 全部统一为 `cost: 3`、`sellValues: [1, 1, 1]`；商店概率条改为按品质（`1品`–`5品` / `Q1`–`Q5`）标注，拖拽放生槽注明 `(+1G)`。
- **手机端商店免上下滑动排版优化**（`js/systems/expedition.js`、`js/ui/expedition-event-ui.js`、`css/expedition.css`）：
  - 为宝可梦商店增加 `.shop-room` 作用域与紧凑卡片头尾结构（`.journey-product-head` / `.journey-product-foot`），横屏（`max-height: 520px`）采用全屏单行 5 卡固定视口布局，竖屏（`max-width: 660px`）采用全屏 `2×2 + 通栏第 5 卡` 固定视口网格，单屏完整呈现全部 5 名伙伴信息、概率条与控制栏，零纵向滚动。
- 验证：
  - `node --test tools/test_economy.cjs tools/test_squad_traits.cjs tools/test_trainer_talents.cjs tools/test_developer_journal.cjs` 全部通过（59/59）。
  - 无头浏览器实机验收与截图核验：横屏 `844×390`（`scrollHeight === clientHeight === 382`）与竖屏 `390×844`（`scrollHeight === clientHeight === 834`）均零纵向滚动，全部 5 卡标价 `3 金币`、概率显示 `1品`–`5品`，放生实测 `+1 G` 飘字与金币粒子特效正常渲染，零 JS 报错。
  - 已运行 `node tools/build.js` 与 `node tools/export_data.js` 更新构建产物；本机未安装 `py` 启动器，未执行 `make_seo_pages.py`。

### v0.43.0-alpha.87 — 2026-11-28

- **6 级训练家/商店经验体系与移除买经验**（`config/economy_config.json`、`js/systems/economy.js`、`js/systems/expedition.js`、`js/systems/squad.js`、`js/systems/expedition-save.js`）：
  - 移除商店买经验（`buyXp` 置为禁用，商店隐藏 `#journey-upgrade` 按钮），并将训练家/商店等级由 10 级精简为 6 级（Lv.1–Lv.6，每级 +1 编队上限至 6；升级所需经验 `10 / 16 / 22 / 26 / 30`，累计 104 XP；全周期最高 Lv.6，不再锁定于无尽第 4 周期；旧存档读档自动向下钳位）。
  - 重排 6 级商店品质概率表与道具解锁等级（`TACTIC` Lv.3、`EMBLEM` Lv.4、`POP_CAP` Lv.5），同步将队长进化节点（`captainEvolutionLevels: [1, 3, 5]`）与队长特性进阶节点（`leader-abilities.js`、`leader-sinnoh.js`、`leader-unova.js`、`hoenn-market.js`、`leader-abilities-ui.js`、`developer.js`）由 Lv.5/Lv.8 映射为 Lv.3/Lv.5，玛机雅娜 `xpRebate` 改为进店首次返利。
  - 将 26 个原 `buy_xp` 触发的队员特性家族迁移至 `rest_end`（`data/trait_rework_index.json`、`js/data/trait-rework.js`、`docs/TRAIT_CATALOG.md`）。
- **休息营地事件正式加入地图池**（`config/economy_config.json`）：
  - 在 `eventWeights` 中加入 `rest: 2.5`（同步微调 `wild: 3`），日程地图正常生成休息营地节点，支持睡觉（恢复队长 50% 生命）或锻炼（+3 训练家经验）并触发所有 `rest_end` 队员特性。
- **等级提升奖励随机化重构**（`config/trainer_talents.json`、`js/systems/trainer-talents.js`、`js/ui/trainer-talents-ui.js`、`js/systems/levelup.js`、`js/systems/expedition-growth.js`）：
  - 更新训练家潜能 6 级品质掉落概率表（Lv.2–Lv.6），取消单槽强锁固定分类（消除单卡池 100% 固定出场），改为逐槽独立按本级概率抽品质并全池随机抽取（同次最多 1 张属性羁绊卡、同类软降权 `0.45×`、跨级近期已见卡降权 `0.3×`、柔化队长属性亲和权重），卡片顶栏展示各自品质标签。
  - 宝可梦升级奖励新增跨次连续防重复降权（`0.3×`）并修复 `offer(pl, 0)` 边界，远征已解锁属性/技能/槽位果实扩展至最多 2 个不同目标槽位。
- 验证：
  - `node --test tools/test_economy.cjs tools/test_trainer_talents.cjs tools/test_levelup.cjs tools/test_squad_traits.cjs tools/test_developer_journal.cjs` 全部通过（69/69）。
  - 无头浏览器实机端到端验证：确认 6 级商店无买经验按钮、地图正常生成休息营地、休息锻炼 +3 XP 并触发 `E4 休整作业` 填经验罐 +20、升级至 Lv.3 弹出多品质随机潜能且重掷刷新 3 张全新卡，零 `pageerror` 与游戏报错。
  - 已运行 `node tools/build.js` 与 `node tools/export_data.js` 更新构建产物；本机未安装 `py` 启动器，未执行 `make_seo_pages.py`。

### v0.43.0-alpha.86 — 2026-11-28

- 按 `TRAIT_COMPOSITION_REBALANCE_GDD.md` 方案 B（Plan B）重新分配远征队员特性并实装全部 16 套新模板运行时逻辑：
  - 数据源与导出链路（`data/trait_rework_index.json`、`js/data/trait-rework.js`、`js/data/squad-traits.js`、`tools/import_trait_rework.cjs`、`tools/export_squad_traits.cjs`、`docs/TRAIT_CATALOG.md`）：
    - 升级至 `version: "3.0.0"`（Plan B），替换 1–4 品质 190 个终端家族（401 物种），冻结全部 143 个 5 品质家族（194 物种），保留 6 个 3/4 品质终端家族（`#4 小火龙`、`#775 树枕尾熊`、`#84 嘟嘟`、`#207 天蝎`、`#751 滴蛛`、`#884 铝钢龙`，共 12 物种），达到物种口径 773∶193（80.02%∶19.98%）、家族口径 368∶141（72.30%∶27.70%）。
    - 附带 `legacyV2` 变更根映射，确保既有 v2 远征存档续玩沿用旧特性表，新开远征采用 v3 特性表。
  - 运行时与系统接入（`js/systems/squad-traits.js`、`js/entities/player.js`、`js/systems/combat.js`、`js/systems/leader-abilities.js`、`js/ui/expedition-loot-ui.js`）：
    - 经济型 E1–E5：跟队工资（每 2 场胜利战后 1G，全队单场上限 1G，顺延队列与每持有者单份待领上限，结算面板显示待顺延工资）、战斗记录（80 普通施法战后 +1 训练家经验，单人 1/全队 2 限额）、清扫笔记（20 击杀战后 +20/30/40 宝可梦经验，单人 2 次/场，触发时锁定星级值）、休整作业（休息结束填充经验罐 20/30/40，受容量限制）、采购助手（3 场胜利 +1 免费商店刷新，全队每周期上限 2 次，排除流浪商人）。
    - 主动叠层手 S1–S5：练招积累（20 施法→触发招式职业）、属性磨炼（25 施法→首属性）、邻位配合（30 施法→邻位去重属性/职业，不含蛋组）、击破积累（15 击杀→主技能职业）、主力供能（30 击杀→全队最高层属性，固定顺序打破平局）；统一含每游戏秒 1 次限频、未激活/超限门槛前停靠与 `extraCast` 排除（`combat.js` 为连发/回响/反击撞击标记 `extraCast: true`）。
    - Buff 手 B1–B6：鼓舞邻位（双攻 +4%–12.8%，8s/12s CD）、节奏指挥（下一次普通招式基础敏捷 +6%–18%，接入 alpha.83 `agilityExtra`，6s 或施法后移除/12s CD）、守备照看（双防 +6%–19.2%，8s/12s CD，不改减伤）、邻位急救（6 施法治疗生命比例最低邻位 2% 自身最大生命，单次≤受疗者 3%，共享 3%/s 治疗限速）、开场护航（每战斗日一次，邻位 3%/4%/5% 白盾 8s，与队长特性共享 40% 白盾上限）、补给接力（25 施法为普通 PP 比例最低邻位主技能回 1 PP，10s CD，只补缺口且不解除归队禁攻）。
- 验证：
  - `node tools/export_squad_traits.cjs` 校验 509 家族 / 966 物种及全部各星数值通过。
  - `node --test tools/test_squad_traits.cjs` 全部 26/26 项通过（覆盖静态方案 B 分布、全部 16 套新模板、冷却/上限/平局/停靠边界与 v2/v3 存档兼容）；`test_agility_cooldown.cjs`（11/11）、`test_expedition_save.cjs`、`test_league_rank.cjs`、`test_pokemon_training.cjs`、`test_training_support.cjs` 均通过。
  - 无头浏览器端到端验证（隔离内存 SQLite + R5 测试账号）：校验商店特性显示、B4/B5/B6/E1/S1 实战触发、存档退出并续玩恢复 `schemaVersion === '3.0.0'` 与进度，零 `pageerror` 与游戏控制台报错。
  - 已运行 `node tools/build.js` 与 `node tools/export_data.js` 更新构建产物；本机未安装 `py` 启动器，未执行 `make_seo_pages.py`。

### v0.43.0-alpha.85 — 2026-11-28

- 加固远征本地存档序列化与恢复流程，彻底防止 `Converting circular structure to JSON`（例如旧版地面区域 `owner -> Member -> lastPatch` 环）导致保存失败：
  - `js/systems/expedition-save.js`：`stringify()` 改为基于祖先栈（`stack` + `raw` 双栈，兼容 `Set`/`Map` 自引用与非循环共享 DAG 对象）的防环序列化，并在序列化与 `actor()` / `savedRun` 采样阶段统一过滤实时战斗实体实例（`G.Player`、`G.Squad.Member`、`G.Enemy`、`G.Sprites.Animator`）。
  - 扩充 `actor()` 忽略列表（新增 `idleTarget`、`lastAttacker`、`owner`）并在 `hydrate()` 恢复旧存档时自动清除残留临时字段（`lastPatch`、`idleTarget`、`target`、`lastAttacker`、`owner`）。
  - `js/systems/combat.js`：`clearFields()` 清理地面区域时同步清空残留的 `lastPatch` 引用。
- 回归验证：
  - 扩展 `tools/test_expedition_save.cjs` 新增循环结构（`patch.owner = member; member.lastPatch = patch`）、实时实体泄漏、自引用 `Set`/`Map`、非循环共享对象保留以及 `hydrate()` 清理旧版临时字段的回归测试；`node --test tools/test_expedition_save.cjs tools/test_namecard_rank_rewards.cjs tools/test_agility_cooldown.cjs tools/test_developer_journal.cjs` 全部通过（24/24）。
  - 已运行 `node tools/build.js` 与 `node tools/export_data.js` 更新构建产物；本机环境未安装 `py` 启动器，未执行 `make_seo_pages.py`。

### v0.43.0-alpha.84 — 2026-11-28

- 新增自定义玩家名片系统及其个性化展示（`js/systems/namecard.js`、`js/ui/namecard-ui.js`、`css/namecard.css`，纳入 `tools/build.js` 缓存指纹与 `server/domain.cjs` 服务端校验）：
  - 实时名片横幅支持展示圆形头像与头像框、带联盟段位徽标（R1–R8 / R8·P#）与称号的名牌盒、带进度条的陈列柜徽章、注册日期、站立宝可梦伙伴（支持异色）及 6 格徽章边框栏。
  - 自定义编辑器提供 8 大个性分类（头像［训练家/宝可梦］、头像框、称号、背景［卡包主题+成就/段位场景］、名牌［18 种全免费属性样式+边缘］、陈列柜［图鉴/异色/勋章/段位/18 属性登记进度］、徽章边框［自动/段位边框］、伙伴选择）、一键随机与 3 套造型预设，支持主菜单、顶部昵称胶囊、任务→个人资料与联盟训练家卡多入口打开。
  - 公开资料卡（`G.ProfileUI.showData` 与 `GET /api/profile`）接入完整名片横幅与联盟段位展示，服务端 `sanitize` 严格校验各装扮解锁条件防止伪造未解锁段位奖励，同时修复游客模式下点击「查看公开资料卡」无响应与游客名未本地化为「游客」的问题。
- 联盟训练家卡（`js/systems/league-rank.js`、`js/ui/league-rank-ui.js`）补充一次性段位奖励体系与卡片展示：
  - 新增 `TIER_MILESTONES`、`unlockedTitles`、`unlockedFrames`，并扩展 `syncRewards`：除 R2–R8 与冠军之路 P1 一次性联盟币（1000–10000）外，R4–R8 及 P1 依次解锁专属称号（`道馆馆主`、`联盟准天王`、`联盟四天王`、`联盟冠军`、`殿堂大师`、`冠军之路开拓者`），R7 与 R8 额外解锁限定头像框（`炽焰冠军框`、`星辰殿堂框`）。
  - 联盟训练家卡逐段位展示一次性奖励与已领取状态，并在左侧个人栏提供「自定义玩家名片」快捷入口。
- 验证：`node --test tools/test_namecard_rank_rewards.cjs tools/test_league_rank.cjs tools/test_developer_journal.cjs tools/test_exchange_gacha.cjs tools/test_server.cjs`（38/38 全部通过）；本地 `http://127.0.0.1:8000/` 实机浏览器验收通过（联盟训练家卡奖励胶囊无换行重叠、左侧按钮首屏可见、名片编辑实时预览与保存、公开资料卡完整渲染、0 JS 报错）；`node tools/build.js` 与 `node tools/export_data.js` 通过（本机未注册 `py` 启动器，未执行 `make_seo_pages.py`）。

### v0.43.0-alpha.83 — 2026-11-28

- 敏捷与冷却结算体系重构及 10 项数值/机制平衡调整：
  1. **节拍器（`metronomeitem`）**：在 `js/data/starter-items.js` 标记为唯一道具（`infinite: false`），效果调整为冷却 `×0.95`；在 `js/data/items.js` 与 `js/systems/expedition-supplies.js` 全面落实 `infinite === false` 唯一获取限制（掉落/奖励箱/商店均不重复产出）。
  2. **先制之爪（`quickclaw`）**：从 `Items.cooldownFactor` 移除，改为 `Items.agilityBonus(p) = 5 * count`（每层 +5 额外敏捷），更新西/英/中文描述。
  3. **冷却缩短乘区统一**：在 `js/systems/trainer-talents.js`（`cdrPct` 按条目相乘）、`js/systems/combat.js`（新增并导出 `cooldownFactor(pl, m)`）、`js/systems/player-stats.js` 与 `js/entities/player.js` 统一以剩余冷却时长相乘叠加（例：`-10%` 与 `-30%` 叠加为 `0.90 × 0.70 = 0.63` 原冷却）。
  4. **连携主将（`gold_captain_link`）**：在 `config/trainer_talents.json` 与 `js/systems/trainer-talents.js` 重构为队长每次施法使最近 2 名存活队员获得不叠加增益（+20% 基础敏捷，作为额外敏捷，释放技能后移除；强化版 3 名存活队员 +40% 基础敏捷）。
  5. **移除旧版局外 `stat:cd`（`+3%/级`）效果**：在 `js/data/upgrades.js`、`js/systems/card-packs.js` 与 `js/ui/card-packs-ui.js` 移除 `L('cd') * 0.03` 与 `legacyAgility` 加成（保留旧存档兼容反序列化）。
  6. **投射物职业羁绊（`projectile`）**：在 `config/economy_config.json` 与 `js/systems/squad-bonds.js` 将敏捷节点由 `[0.5, 1, 1.5]` 调整为 `[0.2, 0.5, 0.8]`（按层数插值），并导出 `agilityPct(p, m)` 汇入敏捷加成乘区，更新描述为「基础敏捷」。
  7. **超能力 5 羁绊（`psychic`）**：在 `js/systems/type-bonds.js` 与 `js/data/type-bonds.js` 为命中超能层数 `>100` 触发 2 秒全体队员敏捷 `+100%` 的效果增加 10 秒内置冷却（`psychicCdUntil`，纳入存档快照与恢复）。
  8. **岩石 5 羁绊（`rock`）**：在 `js/systems/type-bonds.js` 与 `js/data/type-bonds.js` 将落石引爆效果改为 2 秒内全队岩石属性成员敏捷 `+10` 点（上限 10 层 = `+100`，作为额外敏捷，`rockStacks` 纳入存档快照与恢复）。
  9. **小队个体词条——传说全属性（`indep_legendary_all`）**：在 `js/systems/squad-traits.js`、`data/trait_rework_index.json` 与生成的 `js/data/trait-rework.js` 中将其属性加成范围限定为 `hp`、`atk`、`spa`、`defense`、`spdef`（不再加成 `agility`、`stamina`、`spd`），同步更新 60 个传说家族描述。
  10. **敏捷最终结算公式优化**：在 `js/entities/player.js`（新增 `agilityParts(m)`）与 `js/systems/squad.js` 重构为 `finalAgility = baseAgility × (1 + 乘区累加) + 额外值`（基础值为原始种族敏捷 × 个体乘区；各百分比乘区累加而非连乘；额外值不享受敏捷乘区）。
- 验证：新增 `tools/test_agility_cooldown.cjs`（11/11 通过），连同 `test_squad_traits.cjs`、`test_permanent_stats.cjs`、`test_card_packs.cjs`、`test_expedition_supplies.cjs`、`test_exchange_gacha.cjs`、`test_server.cjs`、`test_developer_journal.cjs` 全部通过；`node tools/build.js` 与 `node tools/export_data.js` 通过（本机未注册 `py` 启动器，未执行 `make_seo_pages.py`）。

### v0.43.0-alpha.82 — 2026-11-28

- 沿用 `v0.43.0-alpha.81` 图鉴的双色斜纹横幅、悬浮胶囊页签与深色层次卡片风格，新增 `css/dashboard-ui.css`（纳入 `tools/build.js` 缓存指纹）并统一重构 14 个核心界面：
  - 游戏卡包（`#scr-upgrades`）、宝可梦抽卡（`#scr-gacha`）、特性抽卡（`#scr-gacha.is-ability`，独立紫蓝主题切换）、交易所（`#scr-exchange`）、任务/成就/档案（`#scr-goals`）、挂机收益（`#scr-offline`）、孵蛋屋（`#scr-nursery`）、好友（`#scr-friends`）、排行榜（`#scr-rank`）、设置（`#scr-settings`）、更新内容（`#scr-news`）、支持界面（`#scr-support`）、联盟训练家卡（`.league-overlay` / `.league-card`）与远征战前准备界面（`#journey-content.journey-prep-shell`）。
- 合并难度选择进入远征前准备界面：
  - 从主菜单 `#scr-menu` 移除拥挤的 `.difficulty-picker`，保留清爽的开始按钮。
  - 在 `js/ui/difficulty-ui.js` 新增 `prepCard(onChange)`，并在 `js/systems/expedition.js` 的 `setup()` 双栏战前准备面板中直接嵌入 1★–8★ 交互难度网格，实时更新得分倍率、难度特性、R4+ 计分提醒与跨级 `+1★` 提示，同时在底部固定栏实时汇总队长与所选难度（并保留兼容隐藏 `#menu-difficulty` / `#difficulty-note` 与 `.journey-prep-actions button:last-child` 选择器）。
- 验证：`node --test tools/test_exchange_gacha.cjs tools/test_server.cjs tools/test_developer_journal.cjs` 全部通过；`node tools/build.js` 与 `node tools/export_data.js` 通过（当前终端未注册 `py` 启动器，未执行 `make_seo_pages.py`）。

### v0.43.0-alpha.81 — 2026-11-28

- 参考双栏展示图鉴布局全面重构游戏内图鉴界面（保留并完整接入本项目全部玩法模块）：
  - 新增 `css/pokedex.css` 与 `js/ui/dex-ui.js`（`G.DexUI`），并在 `dev.html`、`js/ui/menu.js`、`css/style.css`、`tools/build.js` 中接入构建与缓存指纹。
  - **左侧展示面板**：双属性斜切条纹 Hero 横幅（编号、世代/稀有度标签、持有/邀请函状态、研究进度条、可点击局内进化链 `Lv.8 / Lv.25`、发光立绘展台、异色切换与 SVG 六维基础种族值雷达图），悬浮胶囊 6 页签直接切换（无需嵌套弹窗）：
    1. **概览**：队长特性基础被动与代价、主动 Z 招式与 5/8 级进阶摘要、4 张彩色斜纹代表招式卡（初始招式 + 招式池）、底部种族值/IV/研究/1★–8★ 难度通关汇总条。
    2. **招式**：完整可学招式池双栏卡片（初始标记、超武进化条件、物理/特殊/变化分类、伤害/冷却/范围/穿透/持续/异常指标）。
    3. **数值**：8 项实战属性条与个体值（`IV 1–31`）+ 右侧对局实时生效面板（含敏捷冷却倍率、耐力 PP 回复速率与原作六维 BST）。
    4. **属性**：实时按 `G.Types.mult` 计算弱点/抵抗/克制倍率芯片，右侧展示进化家族与共享属性已拥有统计及可点击图鉴缩略图。
    5. **特性装备**：携带道具/Mega 进化石/Z 招式石选择器、Mega 进化形态预览及完整队长特性五段卡与勋章装配。
    6. **研究**：柔和总结横幅、4 阶段宝可梦研究里程碑卡片（领取 +200 联盟币、佩戴称号/头像）与 1★–8★ 难度奖牌展示。
  - **右侧列表面板**：顶部分类胶囊（全部 / 已拥有 / 未拥有 / 异色 / Mega）、名称与编号即时搜索、稀有度筛选抽屉、随机挑选、横向世代切换条、属性渐变卡片网格与底部收集进度条 + 3 项快捷跳转（出战中 / 可领研究或推荐 / Mega 图鉴）。支持 `Enter` 设为主力伙伴与方向键切换，兼容桌面端、手机横屏与竖屏。
- 验证：
  - 内置浏览器于 `1440×860` 实机打开 `/dev.html` 完整验收全部 6 个页签、名称搜索、随机切换与修正后的样式细节，零控制台/页面错误，无横向溢出。
  - `node --test tools/test_exchange_gacha.cjs tools/test_server.cjs` 21/21 通过；`node tools/build.js` 与 `node tools/export_data.js` 通过（当前终端未注册 `py` 启动器，未执行 `make_seo_pages.py`）。

### v0.43.0-alpha.80 — 2026-11-28

- 修复使用邀请函伙伴（`invites[dex] > 0` 且尚未永久捕捉 `owned[dex]`）时，云存档同步（含交易所寄售前的 `flush`）与开局校验报 `Partner not owned` 的问题：
  - `server/domain.cjs`：在 `sanitize()` 中规范化 `s.invites`，并允许 `s.partner` 为 `s.owned[dex]` 或 `s.invites[dex] > 0`。
  - `server/server.cjs`：开局校验同步允许邀请函伙伴；`js/core/db.js` 存档合并同步保留邀请函伙伴；`js/net/server-client.js` 补充错误中文翻译。
  - `tools/test_exchange_gacha.cjs`：补充邀请函伙伴上传存档并寄售的回归断言。
- 验证：`node --test tools/test_exchange_gacha.cjs tools/test_server.cjs` 21/21 全部通过；`node tools/build.js` 与 `node tools/export_data.js` 通过（当前终端未注册 `py` 启动器，未执行 `make_seo_pages.py`）。

### v0.43.0-alpha.79 — 2026-11-27

- 重构特性抽卡（Gen 1–9 全开放 + 新卡池概率 + 特性勋章兑换券）：
  - `js/systems/ability-gacha.js` 与 `js/ui/gacha-ui.js`：动态读取全部九个世代（Gen 1–9）队长特性家族，卡池调整为 **2% 概率获得本世代队长特性勋章**（该世代所有家族等权均分，每家族权 1）+ **98% 概率获得本世代宝可梦邀请函**（保留 0.1% 金色精灵球与 70 抽 5★ 保底）；重复抽中已有家族的特性勋章时，自动发放该家族的 **特性勋章兑换券**（`save.abilityVouchers[medalId]`）。
- 新增货币「联盟币（`leagueCoins`）」及多渠道获取：
  - 存档与同步接入 `js/core/db.js`、`js/systems/save-sync.js`、`server/domain.cjs` 及顶部状态栏（`dev.html`、`js/ui/ui.js`）。
  - 宝可梦研究任务（`js/systems/research.js`）：每完成并领取 1 项研究任务奖励 **200 联盟币**。
  - 联盟段位首达奖励（`js/systems/league-rank.js`）：首次达到 `R2–R8` 及冠军之路首通（`p1`）依次发放 `1000 / 1500 / 3000 / 4000 / 5000 / 6000 / 8000 / 10000` 联盟币（幂等记录于 `leagueRankRewards`，老存档打开主菜单自动补发）。
  - 成就奖励（`js/data/achievements.js`、`js/systems/progress.js`）：按成就档位附加 `50 / 80 / 120 / 200` 联盟币。
- 新增交易所（寄售商店）：
  - 后端原子交易（`server/store.cjs`、`server/exchange.cjs`、`server/server.cjs`）：新增 `exchange_listings` 表与 `/api/exchange`、`/api/exchange/list`、`/api/exchange/buy`、`/api/exchange/cancel` 接口（`BEGIN IMMEDIATE` 原子扣款/放货/防自买/防重复购买已拥有勋章，响应禁用缓存）。
  - 支持寄售商品与最低价：特性宝石（100）、特性勋章兑换券（2000，购买后立即解锁该家族特性勋章并消耗）、普通球（50）、超级球（200）、高级球（1000）。
  - 前端系统与界面（`js/systems/exchange.js`、`js/ui/exchange-ui.js`、`js/net/server-client.js`、`js/ui/menu.js`、`css/style.css`）：选购页按商品种类展示最低价与在售数量，点开后按价格升序展示所有在售项及寄售者，并支持寄售上架与下架退回（同时兼容本地/游客模式演示）。
- 验证：`node --test tools/test_exchange_gacha.cjs tools/test_server.cjs` 全部通过；`node tools/build.js` 与 `node tools/export_data.js` 通过（当前终端未注册 `py` 启动器，未执行 `make_seo_pages.py`）。

### v0.43.0-alpha.78 — 2026-11-27

- 完成全九世代 508 个队长特性家族（Gen 1–9）的标准化、精简与精确数值化展示文案：
  - 新增 `tools/polish_leader_all_desc.cjs`（统一编译 Gen 6–9 的 187 家族实际运行时参数与 Z 几何，并整合 `tools/desc_gen2.json`–`tools/desc_gen5.json` 经逐一核对实装逻辑的 247 家族与 Gen 1 的 74 家族），在 `config/leader_abilities_gen1..9.json` 统一写入 `display.{zh,en}.{base,active,cost,five,eight}` 字段（中文单条 ≤90 字、英文 ≤158 字，零代码标识/Markdown 泄漏，主动 Z 均采用现行 120 秒基础充能＋对应事件双倍加速说明），完整保留原 `source` 与 `description` 追溯字段。
  - 更新 `js/ui/leader-abilities-ui.js`：卡片优先按分条列表渲染 `display`，同时对已规范化家族不再堆叠冗长的内部平衡估算附注，统一在卡片底部展示一行通用上限说明（持续治疗 ≤3%/s、白盾 ≤40%、穿甲 ≤60%、BOSS 控制减半、精英/BOSS 单次 Z 总伤 ≤65% 主招 10 秒伤）。
  - 新增全 508 家族描述质量回归测试 `tools/test_leader_descriptions.cjs`。
- 验证：`node --test tools/test_leader_descriptions.cjs tools/test_leader_abilities.cjs tools/test_leader_gen2.cjs tools/test_leader_gen3.cjs tools/test_leader_gen4.cjs tools/test_leader_gen5.cjs tools/test_leader_gen6.cjs tools/test_leader_gen7.cjs tools/test_leader_gen8.cjs tools/test_leader_gen9.cjs` 80/82 通过（其中 Gen 1/2/3/5/6/7/8/9 与全量 508 家族描述测试全绿，Gen 4 余 2 项为 `alpha.66` 改为 `chargeBoost` 后旧测试未推进 `tick` 的历史遗留断言）；`node tools/build.js` 与 `node tools/export_data.js` 通过（当前终端未注册 `py` 启动器，未执行 `make_seo_pages.py`）。

### v0.43.0-alpha.77 — 2026-11-27

- 规范化并精简游戏内第一世代（关都）全部 74 个队长特性家族描述：
  - 新增批量生成脚本 `tools/polish_leader_gen1_desc.cjs`，在 `config/leader_abilities_gen1.json` 中为全 74 家族写入标准化中英文 `description.zh` / `description.en`（严格对齐 `leader-abilities.js` 与 `leader-z-moves.js` 的实际运行数值，涵盖百分比增减、范围/冷却/持续/上限及 Z 威力与 `120s + 1s 双倍加速` 充能行，保留原 `source` 与所有运行时参数不变）。
  - 更新 `js/ui/leader-abilities-ui.js`：支持数组形式的分条 `<li>` 渲染，非中文语言优先回退至 `description.en`，并修正通用回退充能文案由旧 60 秒改为现行 120 秒基础充能规则。
  - 在 `tools/test_leader_abilities.cjs` 新增全 74 家族中英文五段描述完整性、长度与零代码符号泄漏断言。
- 验证：`node --test tools/test_leader_abilities.cjs tools/test_leader_gen9.cjs` 通过；`node tools/build.js` 与 `node tools/export_data.js` 通过（当前终端未注册 `py` 启动器，未执行 `make_seo_pages.py`）。

### v0.43.0-alpha.76 — 2026-11-27

- 落地第九世代（帕底亚）全部 52 个队长特性家族（`#906` 新叶喵至 `#1024` 太乐巴戈斯，源设计文 `LEADER_ABILITIES_GEN9.md`），九个世代队长特性全部完成落地（总计 508 个手动 Z 调度）：
  - 新增配置、估算文档与导入工具：`config/leader_abilities_gen9.json`、`docs/LEADER_ABILITIES_GEN9_BALANCE.md`、`tools/import_leader_gen9.cjs`、`tools/test_leader_gen9.cjs`。
  - 新增运行时与手动 Z：`js/systems/leader-paldea.js`、`js/systems/leader-paldea-z.js`，并在 `dev.html`、`js/core/leader-abilities-config.js`、`tools/leader_config.cjs`、`js/entities/enemy.js`、`js/systems/combat.js`、`js/systems/leader-kalos.js`、`js/systems/leader-alola.js`、`js/systems/weather.js`、`js/ui/hoenn-market-ui.js`、`js/ui/leader-kalos-ui.js`、`js/ui/settings-ui.js` 接入全套帕底亚专属钩子与 9 种定制 Z 几何。
  - 保留 `alpha.66` 120s 基础充能 + 对应事件双倍加速、3% 最大 HP/s 共享治疗队列、40% 白盾与 60% 穿甲上限、非零属性倍率 `0.3–2.4` 钳制（保留 `0×` 免疫）、每精英/BOSS 65% 主招 10 秒理论伤害共享总预算；跨代进化（`#979/#980/#981/#982/#983/#1011/#1019/#1018`）继续归属前代根家族，3 条未定量设计子规则在 `LEADER_ABILITIES_GEN9_BALANCE.md` 与界面规则栏显式暂缓标注。
- 验证：`node --test tools/test_leader_gen9.cjs tools/test_leader_gen8.cjs tools/test_leader_gen7.cjs tools/test_leader_gen6.cjs tools/test_leader_abilities.cjs tools/test_alpha67_mechanics.cjs tools/test_battle_stats.cjs tools/test_capture_gacha_research.cjs` **74/74 全部通过**；`node tools/build.js` 与 `node tools/export_data.js` 通过（当前终端未注册 `py` 启动器，未执行 `make_seo_pages.py`）。

### v0.43.0-alpha.75 — 2026-11-27

- 落地第八世代（伽勒尔与洗翠）44 个队长特性家族（源设计文 `LEADER_ABILITIES_GEN8.md`，SHA-256 `5f6e1152...`），完整保留 `alpha.67`–`alpha.74` 既有玩法与移动端改动：
  - 新增配置与文档：`config/leader_abilities_gen8.json`、`docs/LEADER_ABILITIES_GEN8_BALANCE.md`、`tools/import_leader_gen8.cjs`、`tools/test_leader_gen8.cjs`。
  - 新增运行时与手动 Z：`js/systems/leader-galar.js`、`js/systems/leader-galar-z.js`，并在 `dev.html`、`js/core/leader-abilities-config.js`、`tools/leader_config.cjs`、`js/entities/enemy.js`、`js/systems/combat.js`、`js/systems/leader-abilities.js`、`js/systems/leader-alola.js`、`js/systems/leader-kalos.js`、`js/systems/leader-kalos-z.js`、`js/systems/weather.js`、`js/ui/hoenn-market-ui.js`、`js/ui/leader-kalos-ui.js`、`js/ui/settings-ui.js` 接入全套钩子与界面规则说明。
  - 保留 120s 基础充能 + 对应事件双倍加速、3% 最大 HP/s 共享治疗队列、40% 白盾与 60% 穿甲上限、每精英/BOSS 65% 主招 10 秒理论伤害共享总预算，以及 10 条暂缓子规则显式标注。
- 验证：`node --test tools/test_leader_gen8.cjs tools/test_leader_gen7.cjs tools/test_leader_gen6.cjs tools/test_leader_abilities.cjs tools/test_alpha67_mechanics.cjs tools/test_battle_stats.cjs tools/test_capture_gacha_research.cjs` **66/66 全部通过**；`node tools/build.js` 与 `node tools/export_data.js` 通过（当前终端未注册 `py` 启动器，未执行 `make_seo_pages.py`）。

### v0.43.0-alpha.74 — 2026-11-24

- 手机端横屏（`max-height: 520px && min-width: 520px`）等比例缩放与防遮挡优化：
  - 战斗内 HUD 与触屏控件（`js/core/touch.js`、`js/ui/hud.js`、`js/systems/expedition.js`、`js/systems/expedition-damage.js`、`css/style.css`、`css/expedition.css`）：缩小横屏摇杆半径（上限 42px）、技能槽尺寸（34–40px）与图标比例，队长主动 Z 改为横向紧贴放置不向上侵入中屏；顶部状态栏合并为单行窄条、侧边背包/小队按钮瘦身、训练家经验与伤害统计浮动面板在矮屏横屏下默认折叠并支持一键展开。
  - 局内非战斗界面横屏紧凑重排（`css/expedition.css`、`css/trainer-talents.css`、`css/style.css`）：日程地图改为全屏三栏工作台、商店 5 格单行横排、编队与羁绊固定三栏（两行 10 格同屏可见）且详情弹窗改为 4 列属性横版、升级选卡与训练家潜能改为横向卡片排布、战利品结算与背包保持双栏横排，显著减少上下翻页。
- 修复单次战斗结算页与技能修炼室无法滑动：`js/systems/expedition.js`（`renderLoot`）与 `js/ui/expedition-training-ui.js` 在渲染前移除残留的 `route-room` 类名，并在 `css/expedition.css` 显式启用 `overflow-y: auto` 与 `touch-action: pan-y`。
- 离线测试 APK（`android/offline/AndroidManifest.xml`、`tools/build_android_offline.cjs`）：沿用测试包名 `com.gugusb.pokesurvivor.offlinetest` 与既有测试签名证书（`offline-test.p12`，证书 SHA-256 `eaad4e88...`，与 `alpha.68` `db0b6d55...` 同证书），`versionCode` 升至 `74`（`0.43.0-alpha.74-offline`），测试包内首次升级/开档发放测试资源（999,999,999 金币、99,999 单抽/十连券、99,999 特性宝石与各 999 精灵球；正式网页构建不含测试发放）。
- 验证：`node --test tools/test_alpha67_mechanics.cjs tools/test_battle_stats.cjs tools/test_capture_gacha_research.cjs` 24/24 通过；`node tools/build.js`、`node tools/export_data.js` 与 `node tools/build_android_offline.cjs`（v2/v3 签名校验与 `check_android_apk.cjs` 校验）全部通过。

### v0.43.0-alpha.73 — 2026-11-24

- 优化远征敌人生命成长曲线并补齐 N1–N8 难度生命梯度（`js/systems/expedition-rules.js`）：
  1. 分轮回「呼吸感 S 型」生命成长：轮回阶梯由 `3^(cycle-1)` 调整为 `C1=1.0 / C2=4.0 / C3=13.2 / C4+=13.2×3^(cycle-3)`；轮回内斜率分段为 `C1: 1+0.95·t^1.8`、`C2: 1+1.25·t^1.65`、`C3+: 1+0.90·t^1.45`，在 D15–20（2★成型）与 D32–40（3★/超武成型）保留玩家明显超越怪物增速的爽感窗口，并在 C3 放缓斜率避免压死后期减速的玩家。
  2. 普通/精英波次在 Day 36 刷怪数封顶（`168`）后增加平滑补偿 `1 + 0.015·max(0, day-36)`；精英战按轮回附加 `1.0 / 1.30 / 1.60` 生命倍率；BOSS/裂隙 BOSS 按轮回附加 `0.95 / 1.15 / 1.28 / 1.28×1.12^(cycle-3)` 倍率。
  3. 新增远征专属 N1–N8 难度生命表 `DIFF_HP = [0, 0.65, 0.82, 1.00, 1.15, 1.35, 1.65, 2.05, 2.60]`（不改变经典模式 `Difficulty.factors`），修复原 N2–N8 敌人血量完全一致的问题。
- 单元测试与模拟复验：在 `tools/test_alpha67_mechanics.cjs` 新增第 10 项单测覆盖 1–120 天单调性、跨轮回台阶、精英/BOSS 轮回乘区与 N1–N8 严格递增梯度。`node --test tools/test_alpha67_mechanics.cjs tools/test_battle_stats.cjs tools/test_capture_gacha_research.cjs` 24/24 通过；`node tools/build.js` 与 `node tools/export_data.js` 通过（当前终端未注册 `py` 启动器，未执行 `make_seo_pages.py`）。

### v0.43.0-alpha.72 — 2026-11-24

- 职业羁绊与技能数值平衡调整（`config/economy_config.json`、`js/systems/combat.js`、`js/data/moves.js`、`js/systems/boss-combat.js`、`js/systems/squad-bonds.js`）：
  1. 削弱二级召唤·炮台：`fireRateMultiplier` 由 `3` 下调至 `2`（+100% 射速），`turretDamage` 由 `[0.2, 0.5, 1]` 下调至 `[0.1, 0.3, 0.5]`。
  2. 二级能量柱维持光柱 PP 消耗翻倍（每 0.5s 消耗 `2` PP）。
  3. 区域打击一级羁绊 `agility` / `stamina` 加成由 `[0.8, 1.5, 2.5]` 下调至 `[0.2, 0.5, 1]`。
  4. 光环（`aura`）基础伤害 +25%，新星（`nova`）基础伤害 +20%。
  5. 地面痕迹（`trail`）基础持续时间削弱 50%（由 `×2` 回调至 `×1`）。
  6. 绽放类技能（`nova` / `aura`）新增削弱 BOSS 生得护盾效率 +150%（`2.5×`，与属性克制叠乘），同步更新羁绊说明文案与单元测试 `tools/test_alpha67_mechanics.cjs`。
- 复评模拟：`turret` T2(500层) 对单倍率由 `15.80×` 降至 `9.12×`，`beam` 由 `9.17×` 降至 `7.53×`，`meteor` 由 `3.85×` 降至 `2.74×`，`trail` 由 `847–1196` DPS 降至 `341.0` DPS，`aura` (`giga-drain`) T0/T2(500层) 由 `56.8 / 180.4` 升至 `69.8 / 220.4` DPS。
- 验证：`node --test tools/test_alpha67_mechanics.cjs tools/test_battle_stats.cjs tools/test_capture_gacha_research.cjs` 全部通过；`node tools/build.js` 与 `node tools/export_data.js` 通过（当前终端未注册 `py` 启动器，未执行 `make_seo_pages.py`）。

### v0.43.0-alpha.71 — 2026-11-24

- 调整 `trail` 地面痕迹类技能基础冷却（`js/data/moves.js`）：由原值 200%（×2）延长至 400%（×4），保持 DoT 持续时间 ×2 与范围 ×1.5 不变；同步更新 `tools/test_alpha67_mechanics.cjs`。
- 验证：`node --test tools/test_alpha67_mechanics.cjs` 7/7 通过；`node tools/build.js` 与 `node tools/export_data.js` 通过。

### v0.43.0-alpha.70 — 2026-11-24

- 修复晕倒宝可梦导致游戏崩溃：`js/systems/capture.js` 将 `f.anim.tick(dt)` 更正为 `f.anim.update(dt)`。
- 补全 BOSS「生得护盾」外观与血条显示：`js/entities/enemy.js` 新增护盾激活/破盾眩晕/充能中三态本体结界视觉效果与 BOSS 头顶血条下方护盾/充能条；`js/ui/hud.js` 强化顶部 BOSS 血条下方的护盾/充能进度条可读性。
- 修复 BOSS 战后商店存档续玩失败：`server/server.cjs` `/run/start` 改为优先放行本账号已存在对局并兼容邀请函开局；`js/game.js` 容错处理 `G.Server.restoreCheckpoint` 同步异常，避免阻断本地远征存档恢复。
- 裂隙驱逐不扣生命：`js/systems/expedition.js` 在 `run.kind === 'rift' && !cleared` 结算时将小队伤害置零。
- 移除对局内主动刷闪/出闪提示事件：`js/systems/spawner.js`、`js/systems/rift.js`、`js/entities/enemy.js`、`js/ui/hud.js` 移除刷闪横幅提示、屏外异色指示箭头、旧裂隙 1/512 高概率刷闪与击杀异色自动弹提示发放。
- 验证：`node --test tools/test_alpha67_mechanics.cjs tools/test_capture_gacha_research.cjs tools/test_battle_stats.cjs` 23/23 通过；`node tools/build.js` 与 `node tools/export_data.js` 通过。

### v0.43.0-alpha.67 — 2026-11-24

- 调整 `master_infinite_pp`（`config/trainer_talents.json`、`js/systems/trainer-talents.js`、`js/entities/player.js`）：移除 `cdrPct` 与免 PP，改为提高 200% 初始耐力（强化版 400%）。
- 重写投射物二级羁绊与加强绽放二级羁绊（`js/systems/squad-bonds.js`、`js/entities/projectile.js`、`js/systems/combat.js`）：投射物飞行至一定距离后若仍有穿透次数则召回发射者，穿透耗尽后消失；绽放二级羁绊附带 50% 减速。
- 新增两条训练家升级潜能（`config/trainer_talents.json`、`js/systems/trainer-talents.js`、`js/systems/expedition.js`）：品质 1 `silver_quick_stock`（+4 免费刷新、+2 金币）与品质 3 `ultra_instant_three_star`（下次商店招募品质 1–3 宝可梦立即升 3 星）。
- 强化全单位属性克制（`js/data/types.js`）：基础克制修正提至 `2.0`（上限 `4.0`），基础抵抗修正改为 `0.5`（下限 `0.25`）。
- 精英战斗属性倾向与侦察道具（`js/systems/expedition-rules.js`、`js/systems/expedition.js`、`js/data/expedition-cards.js`）：每个精英战节点生成固定 `eliteType`，战斗中 80% 敌人为该属性；远征者卡包新增唯一局内道具 `elitescout`（精英侦察镜），持有后在日程地图显示精英战属性。
- BOSS 生得护盾（`js/systems/boss-combat.js`、`js/entities/enemy.js`、`js/entities/player.js`、`js/ui/hud.js`）：难度 > 3 时按轮回赋予 100/300/1000 点生得护盾；存在期间非克制伤害降至 40%、技能频率 +40%，受击按 `1 * typeMult` 扣盾；破盾后进入 8s 眩晕且受到伤害 +20%；眩晕结束后进入充能阶段（10点/秒，命中队长/非队长分别获得 40%/20% 最大充能，满充能恢复护盾），HUD 同步显示护盾/眩晕/充能条。
- 重做 `trail` 地面痕迹技能（`js/data/moves.js`、`js/systems/combat.js`）：基础 CD ×2、DoT 持续 ×2、范围 ×1.5，释放改为发射慢速投射物，命中敌人后炸开生成范围 DoT。
- 验证：`node --test tools/test_alpha67_mechanics.cjs tools/test_battle_stats.cjs tools/test_capture_gacha_research.cjs` 23/23 通过；`node tools/build.js` 与 `node tools/export_data.js` 通过。
- 已知限制：`py` 启动器未在当前 shell 中注册，未重跑 `make_seo_pages.py`；未执行真机或浏览器实玩测试。

### v0.43.0-alpha.66 — 2026-11-24

- 修复远征存档序列化循环引用：`js/systems/expedition-save.js` 的 `actor(p)` 排除 `lastPatch`、`abilityState`、`leaderState`、`megaState`、`zState`，避免 `player.lastPatch -> owner -> player` 导致 `JSON.stringify` 失败。
- 修复对局内横幅残留：`js/game.js` 在远征战斗中跳过 `G.Spawner.update` 时补充调用 `G.Spawner.tickBanner(dt)`，确保加成宝珠等通知按倒计时正常消失。
- 优化战场与手机端界面：
  - `js/systems/expedition.js` 移除日程页超大当日选项卡片（`.route-day-focus`），仅保留日程大地图；手机端 `.journey-route` 高度提升至 `56dvh`。
  - 合并战场顶部基础信息至 `#journey-status` 并突出本局剩余时间，`js/ui/hud.js` 在远征模式移除总生存时间绘制，并将 BOSS 血条 `y` 坐标动态置于 `#journey-status` 下方，避免手机端遮挡。
  - 左侧 `#expedition-progress-hud` 增加折叠按钮与 `.collapsed` 样式，战斗中可随时收缩。
  - `css/expedition.css` 放大手机端编队详情弹窗（`.squad-detail`）。
- 修复视距导致的屏外敌人箭头缺失：`js/systems/expedition.js` 的 `drawEnemyPointers` 改为按实际屏幕投影坐标判断屏外敌人，并覆盖追击、激怒及全部刷出后的清场阶段。
- 调整 Z 招式充能机制：`js/systems/leader-abilities.js` 改为固定 120s 基础冷却，`event()` 命中充能条件时叠加 1s 双倍充能加速状态（`chargeBoost`），释放 Z 时清零。
- 移除旧版传说宝可梦专属特性勋章：`js/data/abilities.js` 的 `byDex` 仅保留非传说 5 星特性条目，移除压迫感、心灵感应等旧传说特性勋章列表。
- 重新打包离线测试 APK：`android/offline/AndroidManifest.xml` 升至 `versionCode="66"`、`versionName="0.43.0-alpha.66-offline"`，沿用原测试包名与 `offline-test.p12` 签名证书以支持覆盖安装与存档继承。
- 验证：`node --test tools/test_battle_stats.cjs tools/test_capture_gacha_research.cjs` 16/16 通过；`node --test tools/test_leader_abilities.cjs tools/test_leader_gen6.cjs tools/test_leader_gen7.cjs` 30/30 通过；`node tools/build.js` 与 `node tools/export_data.js` 通过；`node tools/build_android_offline.cjs` 生成 `PokeSurvivor-Next-alpha.66-offline.apk`，v2/v3 签名与 `check_android_apk.cjs`（14070 条目、resources.arsc 未压缩且 4 字节对齐）通过。
- 已知限制：本轮未在实体 Android 设备上执行覆盖安装与触控实机验证；`py` 启动器未在当前 shell 中注册，未重跑 `make_seo_pages.py`。

### v0.43.0-alpha.65 — 2026-11-24

- 基于 `v0.43.0-alpha.64`（21a7aa1）在独立分支 `codex/leader-gen7` 实装阿罗拉54个队长家族，不合并已弃用界面分支。既有六代队长、招式与进化路线保留。
- `config/leader_abilities_gen7.json` 保存五段原文、来源SHA256和独立运行参数；54项实施前收益估算与试玩调整见 `docs/LEADER_ABILITIES_GEN7_BALANCE.md`，可由 `tools/import_leader_gen7.cjs` 重建。
- 基础被动及代价开局生效，训练家5／8级进阶；家族勋章解锁手动Z，沿原行为充能、单发且跨战保留。严格保留拳海参灰血／睡睡菇孢子充能条件，低级缺少事件时不会额外自动充能。
- 接入电引擎、共享／自身击杀叠特攻、吸水承伤、延迟痛觉清除、全队回旋与多阶段Z。追加电弧、回响和特殊反击不递归触发；全队Z共用首领预算，战斗治疗沿用3%最大生命／秒队列，白盾40%、穿甲60%上限。
- 按确认：鳍鳍最终暴伤1.5倍上限覆盖装备、果实、专精、羁绊及强制暴击；恶食大王仅队长亲手击杀获得本局跨战物攻、封顶35%；玛机雅娜／虚吾伊德／四颚针龙改叠特攻，分别35%／30%／30%上限，四颚针龙另有20%冷却加速上限。
- 试玩经济：花疗环环全队连续满血10秒获得下次商店一次免费刷新；玛机雅娜每次宝可梦商店首次成功购买经验返1G。自然补给4份果实／2份根茎，额外Z果实每次3份、每战6份上限，战后发放、不回充Z；进度沿用本机日程节点存档。
- 验证：第七世代11／11（覆盖54个Z实际伤害、有限性、充能、归属、跨战保存、返款与共享预算）；第六世代11／11（含37个Z回归）；既有特性76／76；服务器隔离数据库18／18，合计116／116。Edge隔离账号实际验证原文卡、手动Z、精英三选一、存档续玩、严格充能与真实商店返款。标准构建、数据导出、SEO生成完成；标准网页验证中文、内嵌新目录及开发者入口关闭。
- 已知限制：收益估算为静态比较，未宣称完成全构筑60天实战平衡验证；充能必须满足原事件，部分Z需5级机制后才可充能。复用现有技能和特效素材，无专属新美术；未部署生产服务。

### v0.43.0-alpha.64 — 2026-11-23

- 基于 `v0.43.0-alpha.63`（8ce2a8e），在独立分支 `codex/leader-gen6` 实装卡洛斯37个队长特性家族；保留既有世代规则和仙子伊布原伊布家族规则。
- `config/leader_abilities_gen6.json` 保留五段式原文及SHA256；逐项实施前估算、离群值调整和确认口径见 `docs/LEADER_ABILITIES_GEN6_BALANCE.md`。主要调整高频击杀免伤、每次施法护盾、回响重复乘区、部分Z总预算，以及黏黏宝和蒂安希的启动收益。
- 复用现有队长、领域、Z调度、支付结算、物品和存档接口；补齐防御标准化转伤、延后Buff同步、全图与局部压制取最大、溢出治疗转盾、一次性精英道具三选一及正确利息显示。
- 按确认：补给生成即充能、战后给治疗/PP、加速延续下战；受限Z治疗共享3%最大生命/秒队列，剩余部分在战斗结束后兑现；哲尔尼亚斯群救援每场一次且不降低存活成员生命；黏黏宝基础近战实际受伤也充能；0.3—2.4属性倍率钳制只用于第六世代且保留0倍免疫。携带药水保留完整排队额度，吸血不无限储存。
- 验证：第六世代关键检查11/11（包含37个Z实际伤害与有限性），既有特性76/76，上一世代76个Z回归通过，服务器隔离数据库18/18。实际Edge隔离账号验证原文卡、火狐狸手动Z、钥匙圈道具三选一及领取存档、哲尔尼亚斯救援、治疗队列和小队生命。标准构建、数据导出与SEO生成完成；标准网页验证内嵌第六世代数据、中文显示及开发者入口封闭。
- 已知限制：收益为静态比较，不代替全构筑60天实战DPS；条件不足时对应Z不会自动充能。复用既有特效素材，无新增专属美术；无生产部署。

### v0.43.0-alpha.63 — 2026-11-23

- 基于最新 `v0.43.0-alpha.62`（0c7b1f1）实现第五世代76个队长特性家族；独立分支 `codex/leader-gen5`，保留274招式池、65/35物特结算、捕捉、邀请函和研究系统，不合并已弃用界面分支。
- `config/leader_abilities_gen5.json` 保留全部五段式原文、源文件SHA256和独立运行数值。逐家族实施前收益估算见 `docs/LEADER_ABILITIES_GEN5_BALANCE.md`；经济、多段攻击和叠层离群值已调整。新增模块复用现有队长、领域、伤害、状态、商店支付收据和存档接口。
- 按确认取消命中率设计；驹刀小兵使用本场战略小队生命最低比例、开战重置；藤藤蛇补充飞叶风暴专属唱反调入口；岩殿居蟹直接受伤上限25%；差不多娃娃只追加本局宝可梦经验；保姆曼波只治疗存活濒死成员。
- 酋雷姆5级商店免费配置黑白形态，盖诺赛克特准备/商店选择卡带；跨战保留配置，不消费宝可梦、不改变永久进化。补齐小嘴蜗与敏捷虫的家族共享，包含跨世代进化成员。
- 所有特性额外金币与治疗掉落改战后结算，免单以商品标识缓存，退款以真实支付收据为准，重复结算不会再次发奖。Z单命中保持30%主招10秒预算，单次施放对同一精英/BOSS总预算65%。
- 验证：特性与第四世代兼容检查85/85、服务器隔离数据库检查18/18；第五世代76家族全部Z运行及关键边界检查通过（伤害上限结算位置修正后单独复测）。本地Edge隔离账号实际验证原文卡片、手动Z、小队生命、开战节点续玩、酋雷姆商店配置、盖诺赛克特战前卡带；标准页面确认中文、内嵌第五世代数据、无公开G及开发者入口。按约定完成build/export/SEO。
- 已知限制：收益表为静态估算，非全构筑通关DPS实测；充能依构筑行为校准为约60游戏秒，缺少相应行为时不会自动充能。复用现有领域/位移/粒子表现，不新增专属美术资源。

### v0.43.0-alpha.62 — 2026-11-23

- 重构宝可梦获取、捕捉、扭蛋、图鉴与研究系统：
  - 新增局内晕倒宝可梦与独立捕捉界面（[js/systems/capture.js](file:///C:/Users/Gugusb/.gemini/antigravity/worktrees/PokeSurvivor-Next/pokemon_skill_pools_refactor/js/systems/capture.js)、[js/ui/capture-ui.js](file:///C:/Users/Gugusb/.gemini/antigravity/worktrees/PokeSurvivor-Next/pokemon_skill_pools_refactor/js/ui/capture-ui.js)）：击败普通/精英/非阿尔宙斯 BOSS 分别有 0.02%/0.2%/100% 概率晕倒 20s（每场上限 1/3/1），停留 5s 后暂停进入捕捉动画，消耗库存宝可梦球捕捉（1 次机会），成功后永久解锁该家族；移除旧版击败概率直接入库逻辑。
  - 新增远征“裂隙区域”事件（[js/systems/expedition-rules.js](file:///C:/Users/Gugusb/.gemini/antigravity/worktrees/PokeSurvivor-Next/pokemon_skill_pools_refactor/js/systems/expedition-rules.js)、[js/systems/expedition.js](file:///C:/Users/Gugusb/.gemini/antigravity/worktrees/PokeSurvivor-Next/pokemon_skill_pools_refactor/js/systems/expedition.js)）：每轮次固定刷新 1 个，BOSS 必为神兽/幻兽或 Mega 宝可梦，超时驱逐、击败后可捕捉。
  - 扭蛋系统改造（[js/systems/gacha.js](file:///C:/Users/Gugusb/.gemini/antigravity/worktrees/PokeSurvivor-Next/pokemon_skill_pools_refactor/js/systems/gacha.js)、[js/systems/ability-gacha.js](file:///C:/Users/Gugusb/.gemini/antigravity/worktrees/PokeSurvivor-Next/pokemon_skill_pools_refactor/js/systems/ability-gacha.js)、[js/ui/gacha-ui.js](file:///C:/Users/Gugusb/.gemini/antigravity/worktrees/PokeSurvivor-Next/pokemon_skill_pools_refactor/js/ui/gacha-ui.js)）：移除常规出闪，改为发放“邀请函”并记录最大个体值；使用邀请函出战消耗 1 张且使用随机个体值；拥有宝可梦后库存/新增邀请函转为宝可梦币；0.1% 隐藏概率进化为金色精灵球直接解锁并有 20% 概率闪光，闪光解锁整条家族闪光皮肤。
  - 移除 `ZAccess.acquired` 累计重复解锁 Z 招式；移除招式突破卡包中的 Z 招式并将剩余内容并入初心者卡包（[js/systems/card-packs.js](file:///C:/Users/Gugusb/.gemini/antigravity/worktrees/PokeSurvivor-Next/pokemon_skill_pools_refactor/js/systems/card-packs.js)）。
  - 优化图鉴界面为精简信息 + 分栏详情弹窗（[js/ui/menu.js](file:///C:/Users/Gugusb/.gemini/antigravity/worktrees/PokeSurvivor-Next/pokemon_skill_pools_refactor/js/ui/menu.js)），并新增宝可梦研究系统（[js/systems/research.js](file:///C:/Users/Gugusb/.gemini/antigravity/worktrees/PokeSurvivor-Next/pokemon_skill_pools_refactor/js/systems/research.js)）用于解锁和佩戴称号、头像。
- 新增并运行 [tools/test_capture_gacha_research.cjs](file:///C:/Users/Gugusb/.gemini/antigravity/worktrees/PokeSurvivor-Next/pokemon_skill_pools_refactor/tools/test_capture_gacha_research.cjs)（4/4 通过）、`test_card_packs.cjs`（6/6 通过）、`test_league_rank.cjs`（9/9 通过）与 `test_abilities.cjs`；执行 `node tools/build.js` 与 `node tools/export_data.js`。

### v0.43.0-alpha.61 — 2026-11-23

- 优化联盟段位结算与难度提示规则：
  - `G.LeagueRank.preview`（[js/systems/league-rank.js](file:///C:/Users/Gugusb/.gemini/antigravity/worktrees/PokeSurvivor-Next/pokemon_skill_pools_refactor/js/systems/league-rank.js)）接收本局难度 `stars`（由 [js/game.js](file:///C:/Users/Gugusb/.gemini/antigravity/worktrees/PokeSurvivor-Next/pokemon_skill_pools_refactor/js/game.js) 与 [server/server.cjs](file:///C:/Users/Gugusb/.gemini/antigravity/worktrees/PokeSurvivor-Next/pokemon_skill_pools_refactor/server/server.cjs) 传入）：到达 `R4` 及以上时，仅当 `stars >= before.tier` 才计入加星/推进；低于段位返回 `reason: 'difficulty'` 且不加分。
  - 当当前段位低于挑战难度（`before.tier < stars`）且在常规升星阶段通关时，额外奖励 `+1 ★`（单局最高 `4 ★`），同步放宽 `records` 校验上限至 `4` 星。
  - 在 [js/ui/difficulty-ui.js](file:///C:/Users/Gugusb/.gemini/antigravity/worktrees/PokeSurvivor-Next/pokemon_skill_pools_refactor/js/ui/difficulty-ui.js)、[js/systems/expedition.js](file:///C:/Users/Gugusb/.gemini/antigravity/worktrees/PokeSurvivor-Next/pokemon_skill_pools_refactor/js/systems/expedition.js) 与 [js/ui/league-rank-ui.js](file:///C:/Users/Gugusb/.gemini/antigravity/worktrees/PokeSurvivor-Next/pokemon_skill_pools_refactor/js/ui/league-rank-ui.js) 增加低难度提示、跨级加星说明及结算展示。
- 在 [tools/test_league_rank.cjs](file:///C:/Users/Gugusb/.gemini/antigravity/worktrees/PokeSurvivor-Next/pokemon_skill_pools_refactor/tools/test_league_rank.cjs) 新增 R4+ 难度限制与跨级加星测试并全部通过（9/9）；执行 `node tools/build.js` 与 `node tools/export_data.js`。

### v0.43.0-alpha.60 — 2026-11-23

- 基于 `v0.43.0-alpha.58` 规整并补全全属性技能池：在 `js/data/moves.js` 中为全部 18 个属性补充缺失的技能类型，使每个属性在 15 种技能机制（`projectile`、`melee`、`beam`、`orbit`、`nova`、`aura`、`boomerang`、`chain`、`mine`、`meteor`、`turret`、`dash`、`trail`、`cone`、`buff`）中均至少有 1 个招式（总计 274 个招式）；未改动宝可梦个体技能池（`js/data/fixed-skills.js`）。同步补充 `js/entities/vfx.js` 视觉映射及 `js/data/lang-en.js`、`js/data/lang-zh.js` 英文/简中词条。
- 移除超武进化改变技能名称与物理/特殊结算分类的设定：`G.Moves.evoInfo` 与 `G.Moves.evolve` 保留原 `damageClass`，进化后统一使用 `Súper-{name}`（英文 `Super-{name}`、简中 `超-{name}`）。
- 调整 `Player.attackFor(move)` 属性收益：从仅结算物攻或特攻改为结算 `65%` 本技能对应属性 + `35%` 另一攻击属性（物理技 `atk * 0.65 + spa * 0.35`，特殊技 `spa * 0.65 + atk * 0.35`）。
- 更新 `tools/test_battle_stats.cjs` 与 `tools/test_base_buffs.cjs` 断言并新增 18×15 技能池覆盖与进化规则测试；执行 `node tools/build.js`、`node tools/export_data.js` 及单元测试验证。

### v0.43.0-alpha.47 — 2026-11-21

- 修复用户反馈小米15 Pro无法安装单机APK的问题。检查alpha.45/46最终APK确认：自定义ZipDex重打包将aapt2原本STORED的resources.arsc重新压为DEFLATED；Android11+在target>=30时会拒绝这种APK，签名验证通过不代表可安装。ZipDex现保留未压缩条目的存储方式、尺寸及CRC，随后再执行4字节对齐与签名，不下调target或要求手机关闭安全校验。
- 同时发现Windows版aapt2将部分素材路径写为反斜杠。重打包阶段统一为正斜杠，保证Android AssetManager可按web/index.html及网页相对路径读取；这是安装成功后打开离线游戏的必要修正。
- 新增tools/check_android_apk.cjs，检查最终签名APK的ZIP结构、资源表未压缩且4字节对齐、STORED条目对齐、Android路径规范及离线HTML/JS入口；构建自动执行，失败不报告成功。旧alpha.46真实成品可稳定复现resources.arsc压缩校验失败。沿用同一测试包名和签名，versionCode升为47，保留本机测试赠送和存档规则。
- 本轮仅修复Android打包与版本公告，不改战斗数值；保留工作区未完成标题界面及用户设计文档，独立快照构建，无生产部署。标准构建指纹e55446679f，导出57件道具并顺序生成SEO。最终APK资源表STORED/偏移1572且4字节对齐，全部ZIP条目CRC、素材路径和HTML/JS入口通过；zipalign检查与v2/v3签名验证通过，证书与alpha.46相同，SHA-256为0ef437fb7e0280aad8c14f0407b3e953122dddf53d6a1b14685411f77a9985b6。从最终APK提取的网页实际完成自动本地账号、测试资源、十连、重载保持消费和远征启动，无外部请求及G暴露。本机缺少硬件虚拟化加速，Android15软件模拟器未能进入可安装状态，已关闭测试进程；未声称模拟器或小米实机安装成功，仍需用户设备验证。


### v0.43.0-alpha.46 — 2026-11-21

- 按用户最新规则，逆境本能移除击杀回血。战斗结束后先计算剩余敌人造成的小队伤害，仍存活且小队生命严格低于当前生命上限30%时恢复5点；恰好30%不触发，0生命不复活，恢复后允许超过30%。普通/精英/BOSS生存与全歼均可触发，每场仅一次，先于全歼永久补给恢复结算。
- 保留原低于50%生命时的攻速和暴击加成。灵感印章强化版沿用独立强化设计，战后恢复10点、触发阈值仍为30%；中/英/西潜能描述及结算治疗来源同步更新。按本场日程天数去重，检查点恢复/重新渲染不会重复触发；旧存档继续使用新定义，无需重新领取潜能。
- 必要验证：22项潜能与补给检查通过，覆盖击杀不回血、20/30/29.9生命阈值、120上限百分比、0生命不复活、5/10点恢复及重复调用不叠加。隔离内存SQLite账号的网页实测：20生命经存活怪物扣10后恢复5，最终15；结算来源可见，重绘不重复回血。未改动账号API或宝可梦特性系统，不重复跑无关整套测试。
- 标准构建、数据导出与SEO及离线APK按独立快照更新，保留另一份未提交标题界面及用户设计文档；本轮不部署。APK仍为Android8+、无网络权限、本机测试档首发1亿宝可梦币与10000单抽券。标准构建指纹7ca2a94f3d，导出57件道具并顺序生成SEO；正式封装网页启动/手动存档退出重载/调试封装检查通过。APK v2/v3签名校验通过，沿用alpha.45同一测试证书、versionCode升至46，可覆盖安装保留本机数据；离线封装网页自动赠送、实际十连、消耗持久化和日程启动检查通过。APK SHA-256为3311b3c6e02e03c65751fe51cbea1f201d917bb2b25a2918c653d94c9417f208，未进行真机安装验证。


### v0.43.0-alpha.45 — 2026-11-21

- 长征之路改为60种卡、121份有限内容。果实拆为暴击/爆伤、18属性、9职业（辅助强化效果）、2—10号位、激素共39张独立权限；属性/职业/槽位各共享一个奖励外层权重，只从已解锁且可用的目标中抽取。旧整类权限等价展开，继续保留旧槽位权限对未来更大编队的收益；未领取的旧三选一也可继续领取。新增卡片支持自建账号共用规则与原禁用机制。
- 新增永久份数：起始金币+1×3、BOSS属性情报×1、起始小队护盾+2×10、生命上限+2×10、开局宝可梦等级+1×5、全歼恢复小队生命1×1、经验罐容量+10%×20、提取量+5%×10、全歼邀请率+1个百分点×10。开局冻结本局加成，续玩不重复发放；基础经验罐上限1000，最高3000，提取比例从1升至1.5，实际提取量同时从罐内扣除。容量满时只记录实际入罐量。护盾在原单回合伤害上限之后抵消损失，并在生命栏/结算显示。
- 新增6种需卡片解锁且可禁用的道具：急救背包（战后队长恢复25%已损生命）、灵感印章（消费后强化下一次有效潜能选择）、学习护符（每件经验+5%可叠加）、经验补给器（全歼填罐10%容量）、返利卡（获得后每5次成功刷新+1G）、野外笔记（探索结束+1训练家经验）。原可叠加道具和学习护符为无限供应；其余新增道具本局获得后永久标记，消耗后不可再次购买或通过掉落领取。野外额外经验与日结均去重并沿用潜能升级队列。
- 道具商店和流浪商人均需对应卡片解锁，所有段位可出现；分别从原宝可梦商店权重分走20%和10%，未解锁的份额仍留给原商店。道具店4份无限道具+1份合法限量道具，同一道具本局价格为ceil(10×1.2^购买次数)。商人先选服务再固定展示：已有职业偏好、已有属性偏好、至少2张已有进化链、至少2张高星、品质偏好；无刷新。高星按两合一实际2/4张库存与造价计费，周期加价为+2/+3/+5G；不能兑现保证时不锁定服务。退出归还未售库存，存档保持货架、服务、购买次数与限购记录。新商店沿用精修事件界面，支持PC/手机与查看小队。
- 57项有效训练家潜能逐项提供明确强化版效果和中/英/西说明，选择前展示最终效果；印章仅在选择成功时消费，强化状态随实例保存。德文投资强化为投入全部金币，未来20天回收本金150%，不额外扩大回收倍数。较低数值更优的规则另行设计（利息门槛6G、归队响应0.05秒、首购25%原价），布尔权限保持原范围；超越极限直接授予5级技能，圣灰仍每局一次。完整数值见config/trainer_talents.json的enhanced字段。
- 普通全歼特殊道具数改为0，精英获胜固定1件，地图普通/大箱子在远征中停止掉特殊道具，保留击杀BOSS奖励。周期BOSS基础生命乘3，七种技能的准备时间减半；冲刺飞行、跳跃滞空、收招及非BOSS射线技能时序保留。
- 用户追加的环绕调整：二级羁绊索敌半径为结算环绕半径150%；按发射时原环绕切线起步，航向偏角以0.22秒时间尺度衰减到发射时目标方向，不持续追踪。无视地形，固定穿透2次（最多3名不同敌人），伤害仍为环绕伤害1.2倍，不套投射物职业加成；冷却补整圈与已发射物独立保留。
- 用户反馈的小队生命回到50已定位到“逆境本能”低于半血时每击杀回复0.2的既有规则。无该治疗时20点小队生命不会重置；保留潜能规则，但限制仅战斗中触发且精确封顶半血，避免越界与结算清理触发，并在本场结算列出该来源累计治疗量。
- 新增独立Android单机测试工程和可复现构建脚本：Android8+，横屏、无网络权限，本机自动测试账号，首次赠送1亿宝可梦币和10000单抽券，重启不重复发放；保留本机收藏和远征续玩。赠送仅写入离线构建副本，正式网页不带赠送/自动登录；签名私钥和APK留在忽略的缓存目录。未接入生产账号、云数据库或部署。
- 必要验证：果实/潜能21项、补给迁移/库存/价格/存档边界7项、职业与环绕21项、BOSS准备时序1项、约定特性76项、隔离内存SQLite服务端18项均通过（共144项）。本地独立账号实际验证两类商店、服务选择前隐藏货物、购买后小队返回、手动保存退出续玩保持库存价格、强化投资的预览和实付、普通战斗无道具、20点生命的合法全歼恢复；PC与390px截图检查无横向溢出。
- 标准构建指纹6026e7cd38，导出57件道具并顺序生成SEO；正式封装网页启动、资源、手动保存退出重载续玩、G不暴露及无调试入口检查通过。APK 69.62 MiB，Android8+/target35，无INTERNET权限，v2/v3签名校验通过，SHA-256为7d1659250b90bae7dd98b4c8317716c25e5c94c2bec0b63b695cb97f6299aea9。离线封装网页实际完成自动本机账号、首次1亿/1万券、十连消耗、重启保持消耗和远征日程，未产生外部请求；实体Android设备安装与触控手感需要后续实机试玩。工作区另有未完成的标题界面修改及用户设计文档，本轮独立暂存与构建，不纳入该版本；未完成的“事件-”条目没有自行补写。


### v0.43.0-alpha.44 — 2026-11-21

- 落地用户确认的联盟段位与UI范围：R1初阶训练家至R8殿堂大师，名称/颜色按本轮表格；R1—R7每3星晋升，累计21星到达R8。完成第60天后，在整局最终退出结算读取实际run.squadHp：≥70为SSS/+3，40至不足70为S/+2，0至不足40为A/+1。提前退出、队长死亡、小队全灭、调试/不合格对局均不发星，永不减星降级。第60天选择继续远征不提前发放，最终失败仍为0。
- 达到R8后，从下一次以R8开始的远征起，每次成功最终结算推进冠军之路1阶，最高20阶，满阶停止增加。常规阶段溢出星数在R8截断，不直接换成冠军之路阶数。按开局赛道认定，避免旧低段位检查点转化成高阶进度；本轮冠军之路为段位荣誉进度，未引入额外敌人难度/协议词缀、履历、晋升资源奖励等GDD后续内容。
- 新增leagueRank v1正收益结算票据，以现有对局ID去重；本地账号随既有存档保存，游客段位与既有游客收藏一样临时保存，原游客提示同步说明；合并独立票据时不重复计星。自建账号仅在/run/end原子结算并返回认证结果，/run/beat及/run/bonus不发段位进度；重复结束返回原结果。账号上传与三方重整保留服务端段位权威，不接受客户端直接伪造晋升；断网沿用现有结算重试队列，确认前仅显示待认证。旧账户默认R1，不追溯补发历史段位。
- 远征摘要补充小队生命与开局段位，沿用现有对局与账号数据结构，无数据库表迁移。通关判定兼容第60天限时生存：已有3次BOSS击杀，或已完成60次日程事件均可确认终局进度，不再强迫击杀全部BOSS。仍使用客户端现有进度上报与验证，不增加服务端战斗模拟。
- 新增金属联盟徽章、训练家卡、八段位陈列、冠军之路20阶轨迹、精确生命评级条件和结算星星/授勋动画，支持键盘焦点/Esc及减少动态效果。PC/手机适配；主菜单、战前准备、日程表有入口，日程主布局继续独立滚动。远征结束画面隐藏旧模式的难度进度行，避免与联盟段位混淆。
- 用户追加并确认的开局段位规则：R1仅职业羁绊，R2开放属性羁绊，R3开放队员特性与宝可梦训练室，R4开放蛋组羁绊、技能修炼及其余进阶选项。基础战斗/商店/休息/探索/训练家潜能保留，永久卡包权限仍需取得；四种权限果实须R4可用。属性/蛋组分支、队员特性、属性徽章奖励、类型羁绊专属潜能、未开放事件与空孵蛋面板直接隐藏，不显示锁定占位或段位说明。属性本体信息保留，蛋组标签从R3开始供训练材料匹配使用。
- R1/R2成功手动刷新（付费或免费）按本局跨店累计，每第4/8次保证至少一张队员已有进化链的一星商品，含候补、不含队长；不新增额外卡片库存，不提供已满三星链，按该品质正常定价。已有匹配商品时直接满足，无合法库存时保留正常货架；保底按已有队员定向选取，不使用常规品质抽样权重。前三场战斗固定邀请不变，之后仍需全清理，R1/R2邀请概率60%/40%，R3+保持20%。上述数值仅技术记录，正常UI与游戏公告不显示隐藏扶持或限制。
- 开局段位及刷新计数沿用run检查点保存；老日程中尚未开放的训练节点替换成休息，正停留在该类事件的检查点也恢复为休息。关闭分支的羁绊与特性同时停止后台生效，移除旧属性继承的额外生命；已有孵蛋数据和已取得伙伴保留，不删除玩家收益。用户原始GDD及其他未提交文档保持原样。
- 必要验证：8项段位边界/去重/合并/赛道/事件过滤/库存保底/关闭特性与羁绊/隔离认证检查，76项约定特性检查及18项隔离服务端检查通过。内存SQLite独立账号的PC/390px训练家卡与日程截图已检查，无横向溢出；实际打开训练家卡、R1/R2隐藏分支与商店保底、R3特性/训练室、完成第60天后结束并获SSS晋升、账号重载保持段位均通过。未操作玩家真实存档或生产数据库。
- 标准构建、数据导出与SEO生成通过（最终指纹eead207866），正式页面本机保存/重载续玩、小队入口、原对局ID、两类经验条与调试封装检查通过；同步51件道具的双语SEO索引。本轮无部署。后续的履历、奖励、敌人段位倍率和冠军之路难度词缀仍未实现。

### v0.43.0-alpha.43 — 2026-11-21

- 远征宝可梦升级池新增六类简洁选项。暴击果实为全队（含队长、候补及后续加入伙伴）暴击率+1个百分点，爆伤果实为暴击倍率+0.02；原有三种队员半效果子规则保留。
- 长征之路卡包新增fruit:type/skill/slot/hormone四张永久权限卡，卡包价格保持5000G，保留原四张训练权限及已有抽取记录。属性、技能、槽位各为单个w=1候选，抽中后才实例化目标，避免18属性/9职业/多槽位稀释其他选项。属性和职业目标以持有队长及队员（含候补）已有标签权重3、其他权重1抽取；可重复选择并按次数加算。
- 属性果实按宝可梦自身属性增加伤害1%，技能果实按统一职业类型增加技能伤害1%，同属适用目标的增幅相加后进入独立乘区，保持原宝可梦伤害归属。辅助职业遵循用户补充：增益招式效果幅度+1%，不改变持续时间、层数上限或独立特性/羁绊治疗。
- 槽位改造仅抽取已解锁队员位置，编号与编队一致（队长1号位不参与）。生命、双攻、双防、移速、敏捷、耐力各增加基础成长层1%；奖励绑定位置，换人、候补、升星及回读时按差额同步，不重复累积。位置生命变化保持当前生命比例，避免换位回血。
- 激素果实可重复叠加，每次排队+10临时PP；下一场开战仅发给当场队长和上阵队员，非战斗事件不消耗，战后未用完部分清除。PP消耗优先扣除激素对应备用额度，保留其他来源备用PP；持续技能维护消耗也采用同一账目。
- 新奖励保存在run.fruitBonuses，沿用已有本机检查点，无存档格式升级；演员位置成长和激素剩余额度随现有实体字段保存。战斗中重读开战节点重新发放一次对应额度，不能叠领。
- 移除生命宝珠定义、掉落与奖励池、施法扣血及伤害加成。旧存档持有的已退休道具不再生效或显示在背包/战利品中；不修改其他道具。
- 必要验证：6项新果实机制、10项升级池、76项约定特性及18项隔离服务端检查通过，原卡包有限池定向回归通过。内存SQLite独立账号实际选择奖励、显示辅助效果、保存后重载、开启战斗与重读开战节点，确认权限/永久奖励/位置成长保留、激素仅发一次且战后只清除对应额度；升级界面截图已检查，无页面错误。标准构建、数据导出及SEO生成通过（构建指纹d1546fd382）；正式页面保存/重载续玩检查通过，原对局ID、两类经验条及调试封装正常。

### v0.43.0-alpha.42 — 2026-11-21

- PC日程表在1000px及以上窗口采用左资源/中日程/右进度三栏，外框高度适配视口，不再让经验、金币、通知和孵蛋持续堆高主栏目。左栏含金币、查看小队、训练家/宝可梦经验、双方生命、潜能入口、经验罐；右栏含周期/天数/BOSS倒计时、世代、上场战况、旅途通知与孵蛋进度/领取入口。
- 中栏仅保留下一天卡牌与日程地图；地图占用剩余高度并独立滚动，支持键盘聚焦滚动，选项仍自动定位到当前可选行。左右侧栏内容较多时独立滚动；低于1000px回到纵向布局，手机保留整体滚动。
- 必要验证：隔离内存SQLite账号的本地网页检查1280×720、1366×768、1920×1080及390×844，无横向溢出。三个PC尺寸外框无需上下滚动，常规左栏信息完整可见，地图可独立滚动；实际打开/关闭小队、选择休息并返回日程，通知位于右栏，无页面错误。已检查桌面与手机截图。
- 不修改经济、战斗、存档或孵化规则。标准构建、数据导出与SEO生成通过（构建指纹b68762e83d）；正式页面保存/重载续玩及小队入口检查通过，两类经验条、原对局ID和调试封装正常。未触及用户Excel及其他设计文件。

### v0.43.0-alpha.41 — 2026-11-21

- 新增统一金币显示格式，向下取整后按当前语言分组展示；覆盖日程、战斗HUD、商店、编队、特殊事件、技能修炼、潜能钱包/投资预览/回收进度以及战后金币总额与公式。
- 仅隐藏小数，不修改局内余额、投资分期、收入结算和本机存档精度；经验、生命等非金币数值沿用原格式。各项金币独立向下取整显示，存在多项小数收入时显示分项之和可能与显示总额相差1G。
- 必要验证：隔离内存SQLite账号的本地网页验证7处金币展示，137.5G显示137、10.575G收益显示10，底层金额仍精确保留，2.5经验仍显示2.5，无页面错误。标准构建、数据导出与SEO生成通过。

### v0.43.0-alpha.40 — 2026-11-21

- 得文公司风险投资保留向下取整扣除当前50%金币，以实际本金建立独立合约；从获得后的第1至20个游戏日结算，合计返还本金150%。包含休息、商店、训练等非战斗日；每日按累计应收减已收，保留6位小数避免小本金损失，多份合约独立记账，重复结算不再发放。替换旧4天战斗工资+1，收益归入战后公式/日程通知；潜能页展示回款进度。
- 用户确认先做本机、按账号隔离的一局续玩，战斗中保存开战节点。新增format=1本地检查点，游客、用户名本地账号及服务端UID分别分区；不上传局内快照、不保存认证凭据。主菜单新增继续远征，设置新增远征存档页、手动保存和保存并返回主菜单，日程及特殊事件可直接进入设置，暂停菜单退出远征改为保存返回；主动结束、失败及最终结算删除检查点，新开局替换旧档前确认。
- 初始出发建立检查点，第5/10/15等日完成后自动保存，pagehide尽力同步保存。日程/商店/野外/休息/技能修炼/宝可梦训练室/战利品可恢复；战斗/结果过渡及升级阶段回到最近安全节点，战斗固定从本关开始重打，战利品领取前后刷新安全节点避免升级时退出需要重打。设置显示节点、保存时间及游戏版本。本轮不实现战斗现场或跨设备云续玩；游客收藏仍临时，仅远征检查点留在浏览器。
- 保存队长与上阵/候补实体、真实编队空位、形态/个体修正后的数值、永久成长、招式及联结/突破/专精/超限、PP和控制状态、特性施法/击杀累计及升星触发记录、已激活羁绊层数、共享果子、属性羁绊附加生命、全局伤害统计、商店货架/锁定/卡池库存、野外邀请、技能随机候选、孵蛋、投资/潜能/待选奖励、日程已结算集合及运行时计分时钟。地图按种子和破坏记录重建，渲染对象/函数/敌人/飞行物不进存档，恢复后重建实例及引用。
- 沿用服务端原对局ID和既有start/beat校验，不新增服务端API/账号存档字段、不重置账户进度。保存暂停不提前结束或结算本局；本机票券登记上界及BOSS账户奖励记录随对局保留，防止回读节点重复入账。解析拒绝不兼容格式、非法宝可梦/技能/槽位、方法覆盖等；写入失败保留原值并提示，不把损坏文件自动删除。暂未承诺不兼容大版本自动迁移，受浏览器存储空间和站点数据清理影响。
- 必要验证：18项本地存档/投资及潜能检查、76项约定特性回归、18项隔离服务端检查共112项通过。隔离内存SQLite/Edge实际保存后重载登录并续玩，核对金币、受伤、形态、编队、PP、专精、特性计数、羁绊/成长、卡池、孵蛋、伤害、投资及原服务端ID；验证第5天自动保存、战斗重打、商店锁定与原货架、野外邀请和技能候选不重掷、战利品恢复不重复发奖、存储配额失败保留旧档、主动结束删除检查点。桌面及390px设置页无横向溢出，截图已检查；未操作玩家真实存档或生产数据库。
- 标准构建、数据导出、SEO及正式页面保存后刷新续玩检查通过；构建指纹7e0564ab68，原对局ID、两类经验条及调试全局封装正常，无页面错误。仅修改远征分支，保留用户Excel和其他未提交设计文件。

### v0.43.0-alpha.39 — 2026-11-21

- 完整采用用户data/trait_rework_index.json v2.0.0，509家族/966物种，独立356/条件153。源文件SHA256为c6ef9e1f7fcd1b7e0527af63f40482561b12d73f424bad66c8ee66164a9bdd00。保留原JSON内容；新增确定性导入工具校验覆盖、重复、进化链、品质及所有1527个星级取值（509×3），生成浏览器数据；标准构建自动导入，数据导出同步带特性索引。当前目录由export_squad_traits工具生成，旧GDD注明历史状态。
- 新修正为星级1/1.5/2，品质1/1.2/1.5/1.6/2，条件休息/升星×2，数值向下取整。运行时直接取JSON对应星级的整数，不重复乘权重；同进化链固定，进化和换招保留，替换原叠层/经济/终端目录及按buff强制覆盖的旧辅助特性。队长特性勋章保持独立。
- 接入6种独立效果：邻位施法治疗、每10层自身已激活属性双攻/双防、每10层职业敏捷耐力、神兽每10层全部8属性及体型、幻兽及凤王每50层复活。10/50层按完整组数结算，未设计激活门槛的蛋组不作为有效燃料；属性/职业按当前参与且已激活计算。实时因子缓存随羁绊修订更新，生命保留受伤比例，不逐帧叠加，离开出战后移除常驻加成；视觉与碰撞尺寸同步。纯属性增伤继续记本人技能伤害。
- 用户确认新表所有资源收益启用；6类条件及11类收益全部接入。施法/击杀为自身累计100/30，跨战斗和进化保留；成功战斗/休息每天只发一次，只有上阵存活持有者触发；升星由全队队员合成/突破及队长训练家进化升星触发，禁止重放材料和同一升星事件。成功付费买经验才触发对应特性。
- 邻位为编队前后各1名，不含自身，包含队长且不依赖战场距离；共享同一已激活羁绊去重加一次。最高层属性从全队激活属性中选一条，同层按固定属性顺序。永久双攻/敏耐/暴击写入本局受益实体，进化保留、不补发后加入者；双攻按面板原始属性点转换到内部攻击单位，暴击按百分点。全属性包含生命、双攻、双防、移速、敏捷、耐力，不含暴击；复活每场重置额度、3模拟秒满血复活，倒计时不随暂停推进。
- 移除玩家特性名/定位/分类/公式展示，商店、编队、训练和战利品共用中英西最终数值描述；保留详情中的上阵生效提示。新收益进入战后金币/训练家经验/宝可梦经验统计，统计与发奖分开避免重复；休息获得宝可梦经验升级会领取原升级奖励再回日程。输出记录器双防快照读取实际结算值；未改遥测协议或服务端数据结构。
- 必要验证：新特性14项、相关战后/训练/辅助28项及约定76项特性勋章回归共118项通过。隔离内存SQLite/Edge验证商店买经验返金、休息收益、实际Combat施法达100次加层、邻位治疗、50层两次复活额度、3秒满血复活、神兽体型增长、最终说明、战后收益去重、战后/休息经验升级奖励及回日程，390px详情无横向溢出，截图已检查。未进行长局数值平衡或大规模性能结论。
- 标准构建、数据导出及SEO通过，构建指纹31108d5b2f；正式页面进入远征、打开编队及80px手机头像、单列羁绊、经验条、调试全局封装检查通过，无页面错误。本轮按请求纳入特性JSON，不纳入用户Excel、新装备GDD、设计分配生成器及其他未授权设计文件，未操作生产账号或真实存档。

### v0.43.0-alpha.38 — 2026-11-21

- 按用户修正将PC编队页定义为外框固定、子栏目独立滚动。出战队伍恢复alpha.34五列蛇形队列及纵向大卡片，头像固定94px，不随队伍人数缩小；名额按真实解锁数量生成，向下增加行数和路径，20席为四行。窄桌面采用三列84px、手机两列80px；手机保留纵向页面排列，但三个栏目均提供内部滚动。
- 候补继续放在左栏，头像扩大为70px，卡片最小150px高，超过可视区域后在栏目内滚动。右侧羁绊恢复单列展开，标题17px、效果14px，直接展示已结算数值；标签分类及信息弹层保留，潜能列表也可在栏内滚动。
- 调整编队和刷新资料保存出战/仓库滚动位置，羁绊同分类刷新保存自身位置。拖动靠近出战区或仓库上下边缘持续自动滚动，结束/取消/销毁时取消动画循环；Escape仅取消当前拖动，避免被全局输入同时解释为退出编队。点击卡片查看详情与放生目标保持。
- 必要验证：隔离内存SQLite/Edge在中/英/西语下验证3/10/14/20席、五列蛇形及新增行、94px头像、单列17px羁绊、标签完整显示，1280×720外框无纵横溢出。真实滚轮分别滚动三个栏目且不牵动其他栏目或主布局；验证边缘拖动自动滚动、Escape取消、换位、刷新后滚动位置保留、卡片点击与键盘详情。390px无横向溢出，截图已检查。未更改战斗、特性与存档规则。
- 标准构建、数据导出、SEO及正式页面进入远征和打开编队检查通过；构建指纹abe048c98c，手机头像80px、单列羁绊、两类经验条及调试全局封装正常，无页面错误。用户Excel和装备/特性设计资料不纳入提交。

### v0.43.0-alpha.37 — 2026-11-21

- 编队卡片按用户指定重排为左右两栏：左侧头像与名称，右侧第一行属性图标与星级，第二行完整蛋组和职业标签。队长展示所有已掌握招式对应的去重职业；候补使用相同信息结构。长名称显示省略并保留悬浮全名及详情，标签允许换行、不截断；英/西语属性使用图标与悬浮全名，中文宽屏同时显示属性文字。
- 取消大队伍隐藏属性的旧样式，桌面按3列或4列布置，手机两列；调整头像密度、仓库宽度和经验区布局，在20席下为标签保留空间。点击卡片内形象、名称、标签或边框均打开现有完整详情；拖动仍由原组件处理并抑制误点。
- 必要验证：隔离内存SQLite/Edge验证中文、英语、西语下3/10/14/20席的标签、星级及卡片几何范围；1280×720检查内容不越过卡片边框，390px手机无横向溢出。实际点击头像/名字/标签、键盘打开资料及拖动交换位置通过；未修改战斗、特性与存档逻辑，不重复无关回归。
- 标准构建、数据导出、SEO与正式页面冒烟通过；构建指纹20029dc677，正式页面进入远征、经验条显示及调试全局封装正常，无页面错误。用户设计文档与数据文件保持原样。

### v0.43.0-alpha.36 — 2026-11-20

- 远征治疗果子在普通掉落、脚本生成、远端加入和拾取结算处统一拦截；其他模式保留原掉落。移除阶段结束时队长15%最大生命的免费恢复，队员战间恢复及技能/道具/潜能治疗规则保留。日程、编队和事件侧栏展示队长当前生命。
- 休息独立为REST事件，基础经验0。睡觉恢复队长50%最大生命；锻炼获得3点训练家经验，单次选择后推进日程，避免套用野外事件的额外经验。双方均不消耗金币。
- 新增共享事件界面，野外探索、休息、宝可梦训练室沿用技能修炼室的深蓝卡片、标题、钱包与资料栏；保留免费捕获、满仓等待、孵蛋和可重复突破流程。日程以三张可达目的地卡展示当前选择，原完整路线图压缩为可滚动总览；移除利息提示，实际利息结算保持。
- 小队编辑器改为左侧纵向候补仓库、中间出战阵型、右侧羁绊与操作。只生成实际解锁名额，按容量自适应列数与卡片密度；突出星级、头像及品质，外部不再显示招式，详情仍可查看。羁绊改紧凑摘要与独立信息弹层，放生区保留独立拖放目标；手机使用纵向滚动布局。
- 全局按钮增加指针/键盘点击亮度与粒子环，覆盖原生按钮并复用原点击音效，低动态模式使用淡入淡出；效果放在独立浮层，不妨碍拖放或页面切换。输入框、选择框及文本编辑保持原键盘行为。品质1—5统一白/蓝/紫/橙/红，队伍、商店、事件与训练资料统一边框及高品质光泽。
- 必要验证：战后/休息/掉落与训练相关19项检查通过；隔离内存SQLite和Edge实际验证睡觉、键盘锻炼、伤势延续、全部治疗果子入口、三类事件、日程卡牌、低动态反馈与拖放放生/候补/归队。3/10/14/20席编队在桌面完整展示，1280×720检查无整页及羁绊列表纵向溢出；390px手机无横向溢出，截图已检查。手机仍允许纵向滚动，超过20席的可读性未作为本轮实测结论。
- 标准构建、数据导出、SEO生成及正式页面冒烟通过；构建指纹dc2abe94d3，正式页面可进入远征且两类经验条显示正常，调试全局与模块未暴露，无页面错误。仅修改远征分支，未纳入用户Excel、新装备/特性设计文件、个人存档或生产账号数据。

### v0.43.0-alpha.35 — 2026-11-20

- 技能修炼重做：队长强化按1→3→5分档；队员1/2/3星初始技能等级为1/3/5，取消三星自动超武及属性技能自动翻倍。商店、野外和战利品的一级预览同步为Lv.1。训练家潜能的额外等级仍重复最后升级项，已正式突破的超武继续按原免PP潜能规则处理。
- 用户确认每次事件只执行一项，原长征之路专精/联结/突破权限保留，除专精外沿用免费。满级技能允许队长与所有队员突破，材料为另一名自身属性匹配招式属性的三星队员；双属性有其一即匹配，属性提升招式改用一般系。材料可来自上阵或候补，禁止使用目标自己与队长作消耗材料；校验先于变更，消耗不算放生、不产金币或送别特性。普通招式沿用现有超武，属性提升沿用最大增益层数×2。
- 5级技能允许专精，包括队长与队员；现有每技能5次上限保留。每个招式实例的价格为ceil(5×1.5^已有专精数)，即5/8/12/17/26G。金币不足不修改招式、不扣令牌、不消耗事件次数。换招会重置该招式的专精价格。
- 队员换招按自身可学池固定抽3个不同且未掌握的招式；返回、取消和切换目标不重掷，下一次事件重新抽取。允许保留原技能且不消耗本次操作。更换保留旧等级（含潜能额外等级）及既有超限，清除突破与专精，重置旧环绕物/场地/飞行物，补满新技能PP，职业与特性立即重算。候选不足3个时展示实际可学数量，不填入非法招式。
- 新增确定性辅助家族分配：95/966物种（9.83%），1—5品各19种，同链统一，全部来自原投射物/回旋/扇形家族；优先考虑耐久/辅助倾向，保留原品质及神兽品质。覆盖表为js/data/support-skills.js，原用户fixed-skills.js及来源校验保留，分配说明见SUPPORT_SKILL_ASSIGNMENTS.md。数据导出、后续品质生成工具接入辅助覆盖表；队长起始招式不变。
- 当前掌握属性提升招式的队员统一为治愈共鸣，施法恢复140世界单位内存活友方（含自身）的生命，底数自身最大生命2%，继续乘星级×品质权重。换成非辅助技能后恢复家族原特性。属性技能作用对象按用户确认保持自身及编队前后各1名；原30%队伍增益系数保留，队长已有特性勋章不替换。
- 辅助职业3人激活全队实体减伤，层数0/200/500对应5%/10%/15%，节点间插值及500后半斜率沿用；二级5人生效，其他职业仍3/7。仅存活上阵辅助队员每5游戏秒生成1绷带，优先治疗低于50%血量且血线最低的友方（含队长），治疗量为存活上阵辅助队员最大生命总和10%。可连续消耗直到无低血友方；健康时保留，战斗切换清空，不在候补/暂停/结算时生成。配置集中于classBonds.buff；新增施法绿色治疗环、生命回复数字和持有绷带数量提示。
- UI采用与战利品相同的深蓝卡片风格，包含项目导航、球品质边框/头像、技能等级跃迁、随机卡片、专精价格、三星材料资料与明确确认按钮，锁定项显示权限，手机使用横向项目栏和纵向卡片。一次有效操作后照常结算训练家经验并回日程。
- 必要验证：9项新规则与辅助分配检查通过；相关特性/专精/潜能及约定76项特性回归合计132项通过，职业21项和原训练用例2项通过。隔离内存SQLite/Edge实际验证1→3→5、5/8G专精、确认前禁止无材料突破、消耗三星九尾、换招保留等级/清空突破专精/更新职业、返回不刷新候选、施法治疗及5秒绷带、3/5辅助减伤；桌面与390px手机无横向溢出，截图已检查。
- 标准构建、数据导出、SEO生成与正式页面冒烟通过，构建指纹8f2db68c5a。仅改远征分支，未触碰用户Excel及新装备GDD、个人存档或账号协议。140治疗半径、绷带战斗内储存及最低血线优先属于本轮可调整实现口径；辅助、超武与专精叠加尚需长局数值体验。

### v0.43.0-alpha.34 — 2026-11-20

- 职业羁绊一级仍3人，二级由6改7，队长计数但不受益、不同名字去重、候补不计数保持。统一更新state.tier、职业说明、编队分母、颜色/技能改造/近战吸血及持续光柱的动态门槛检查；7人失去一名后光柱停止维持。门槛配置在classBonds.thresholds=[3,7]，对属性及蛋组羁绊不作调整。
- 前三场成功战斗固定申请伙伴；第4场起只在全歼时进行一次20%概率判定，普通、精英、BOSS同口径，超时生存不再获得随机伙伴。前3场保留优先未持有家族与有限卡池，卡池耗尽用虚拟赠送兜底；后续奖励优先本场出现且符合当前商店品质上限的基础形态，无符合项时随机兜底，赠送不向卡池虚增副本。移除旧精英奖励按高一级商店取卡的越级品质口径。
- 精英基础训练家经验4→2，与普通战相同；仅精英全歼额外+2，生存2/全歼4，学习装置等潜能经验另加。结算传入明确的battleCleared，报告保存baseXp及clearXpBonus并由三合一收益栏展示，settleDay保证同一天不重复。金币、普通/BOSS基础经验及敌人经验掉落不改动。
- 潜能按外层类别权重、内层阵容属性权重两步抽取。所有typeBondOffset及captainOmniTag卡合为单组，组总权重2，等同一张普通非属性卡，18个属性变体不再累加为18份权重；组内继续依据队长属性、阵容人数和层数定向。保留原三槽定位、同品质三选一、已见卡排除及不足3张新卡不扣重掷规则，未加入新卡或重启宝可梦经济特性。
- 必要验证：55项相关定向检查及76项约定特性回归通过，覆盖6人不触发/7人触发、持续光柱降档清理、前3场保底、后续生存无伙伴、20%边界、BOSS全歼及卡池空赠送、精英经验与幂等、1/18种羁绊变体总权重一致及火系定向。隔离内存SQLite/Edge实测8场奖励情形、精英基础2+全歼2的结算展示、潜能模态选卡，以及7人职业界面、真实穿透/配色、环绕补充、BOSS眩晕和炮台3目标。
- 标准构建、数据导出、SEO生成及生产页面冒烟通过，构建指纹cc47ee606d。仅迭代codex/expedition-next，未修改用户Excel、原始GDD、服务器账号协议或真实存档。权重合并保留已有三槽与重掷规则，因此新卡不足时仍可能出现多个不同属性的羁绊选项，不另设每手数量硬上限。

### v0.43.0-alpha.33 — 2026-11-20

- 重排远征战斗结算为桌面7:2双栏，右侧复用前六名伤害统计，保留整局/本场切换与收起、大头和属性色占比条。左侧依次为成功生存/全歼标题、小队生命、本场三类收益、特殊战利品、伙伴资料和下一步。窄屏改为纵向，小道具每行2件，桌面最多3件。
- 小队生命显示当前值、战前→实际扣血后数值、红色斜纹损失段、剩余普通/精英/BOSS数量与各自伤害、扣血上限及截断。圣灰或潜能带来的后续恢复独立注明，保留实际损失段；队长战后血量百分比另配小血条。首次进入结算清除日程表旧滚动位置，领取/查看小队返回时保留浏览位置。
- 金币以settlement.totalGoldGained显示真实战斗结算收入，列出工资、投资、利息、连胜、逆境、精英奖励等非零组成，利息显示开战资金/阈值向下取整及上限；避免将战后潜能即时赠金混入战斗工资。宝可梦经验在gainXp按实际倍率记账，仅当前远征队长的战斗/奖励阶段累计；提取经验罐计入实际所得，存罐单列，不伪作已领取经验。训练家经验及两条等级进度一起显示，0收益仍显示。
- 特殊战利品包含实际道具图标、名称、数量和说明；保留抽奖券、宝箱、特性宝石、进化石及卡包差额，BOSS徽章选择内嵌其中。伙伴左列为形象/名字/品质/星级/领取放生按钮，右列为属性/蛋组/职业标签、固定技能与特性。满仓整理、领取、直接放生、徽章必选、下一步升级/日程的既有流程保持。
- 必要验证：7项战斗结果定向回归通过。隔离内存SQLite/Edge实际完成正常生存结算、12敌扣血上限10、经验倍率后55.5、三合一收益与金币公式、7:2几何比例、每行最多3物品、前六名榜单/切换/折叠、领取伙伴、查看小队返回、无损全歼、BOSS徽章解锁下一步及返回日程；桌面1440×900、1024×720及390×844手机无横向溢出，截图已检查。
- 标准构建、数据导出、SEO生成及生产页面冒烟完成，构建指纹cf68183a49。仅修改远征分支，未改动用户Excel、账号协议或真实存档；不新增经济收益，不改变伤害或经验成长公式。大量特殊道具、长特性说明或较小屏幕仍允许纵向滚动，保持全部信息可读。

### v0.43.0-alpha.32 — 2026-11-20

- 仅迭代codex/expedition-next：屏外剩余敌人指示围绕队长脚下显示，按12个角向扇区合并数量，保留普通战追赶阶段的触发条件。
- 实现TRAINER_TALENTS_GDD全部三期范围，经用户确认暂缓特性觉醒、战备战术扩容。配置59条，其中57条可选；包含18种徽章、18种王冠及四球种通用潜能。等级2—10逐级按文档概率决定品质，同次三卡不重复，按羁绊/主将、战力、运营定向发牌；本次升级所有已见卡均排除重掷，不足3张新卡时禁用且不扣次数。
- 潜能挂在本次远征run上；连续升级逐个排队，商店买经验立即锁定并展示，战斗结算在战利品前展示，进化动画先结束再选卡。新增球种主题、双语卡名、即时效果预览、键盘选择/R重掷、焦点限制、手机滚动布局及HUD/小队潜能列表；满仓赠送伙伴保留，战斗期间不领取。
- 银球接入补给、全员双攻/移速、胜利额外训练家经验和经验罐、小队生命上限/治疗、集结减伤、8G利息和前排护盾。前排取编队前2名队员，护盾按游戏时间持续12秒；集结保护不覆盖主动出击者。金球接入属性计数与赠送一星、实际未最终进化形态增减伤、VIP、低小队生命攻速/暴击/击杀治疗、主将施法联动冷却、投资和双墙。
- 高级球接入属性王冠独立范围脉冲（96世界单位内其他敌人、主命中实际伤害含护盾的40%，对应属性成员使用非本系招式造成克制时同样触发，无递归、归对应属性羁绊、保留敌盾）、队长3级招式自选/满槽替换、三星招式额外等级/超武免PP、战术大师。满槽替换包含该槽联结招式；额外等级重复最后一次实际升级项，刷新不重复增长。大师球接入极巨化王牌、已出现羁绊计数+1、整局一次圣灰、队员无限PP与35%冷却缩减、西尔佛收购。
- 经济口径按用户调整：即时金币和投资每次胜利金币底数均为1G；投资只覆盖取得后的4个日历日。既有宝可梦经济特性继续暂停。商店仍不卖道具且全商品一星；战术大师按槽20%提升一个品质，西尔佛保底五品质。正常走有限卡池预留，保底在库存耗尽/已有三星时允许本局候选中的无卡池副本商品；不会凭空返还库存。品质赠送优先本局候选及商店品质限制，找不到对应属性时才回退全图鉴同品质范围。
- 极巨化基础生命/双防、判定范围和外观接入实际结算，生命增量保持比例、反复刷新不复利；当前引擎本身无对玩家的击退路径，免击退沿用该行为。圣灰在队长或小队致死时恢复40小队生命，队长至少40%生命并保留更高现有生命，清除非BOSS含预警单位，不产生伪击杀、经验或掉落；BOSS保留。
- 必要验证：12项潜能定向测试、76项特性回归通过；隔离内存SQLite/Edge页面验证商店升级、跨级队列、重掷防重/不足禁用、桌面/手机无横溢、4槽招式替换、潜能收藏、属性赠送、脚下指示、致死保护及战后潜能先于战利品。标准构建、数据导出、SEO生成及正式构建冒烟通过，最终构建指纹8aad6cab35，生产G保持封闭且无开发入口。
- 限制：当前远征本来不支持中途持久存档，潜能也仅作用于当前远征；本次未实现远征断点恢复。新增数值尚需实际长局平衡体验。未改动用户Excel、真实存档、服务器账户协议或已弃用界面分支。原始GDD作为设计来源纳入版本，用户后续澄清优先于其原始数值。

### v0.43.0-alpha.31 — 2026-11-20

- 全部战斗基础阶段增加15游戏秒。普通战为原基础公式min(60,24+day×1.2)+15，之后保留20秒追赶；精英基础45秒、总75秒，BOSS基础60秒、总105秒。激怒从新的基础阶段结束时开始，每10秒增加移速的规则不变。参数集中在battleTiming，使用baseExtensionSeconds=15。
- 取消依赖击杀腾位的64只活怪上限；每关仍按固定总数生成，普通/精英最多168只，BOSS仍只生成1只。按累计游戏时间计算应生成额度，在max(4,原基础公式×0.15)即4—9秒内安排整波预警；2秒预警完成后正式入场，提前完成刷怪，不随新增的15秒放慢。失败的放置不消耗额度，下次更新追赶进度。
- 随机24次放置失败时，补充以队长为中心的确定性环形有效地面搜索。全部候选都阻塞时保留额度重试，不在非法地形强行生成。正常可通行地图下最后一批预警在基础时间结束前完成，既有总数、敌人属性、伤害及战后扣小队生命规则保持不变。
- 必要验证：7项test_battle_result定向检查通过，覆盖增加15秒、跨日数固定总量、168只均存活仍能完成生成、无额外补怪、激怒及普通战结果/经验罐兼容。隔离内存SQLite/Edge中文触屏qa_spawn_pacing实际验证第1天普通28只、第100天普通168只（3倍速）和精英168只（1倍速）、第20天BOSS1只（3倍速），整波已入场时均早于基础截止，预警队列为空；随机24次失败后的确定性落点及完整2秒预警检查通过。正式构建实际进入远征、原界面正常、G封闭，无页面错误。
- 同步旧限时回归脚本至精英75/BOSS105秒，更新ES/EN公告、中文翻译和版本号。标准build/export/SEO成功，构建指纹c62ff83de8。未修改用户Excel、真实存档或弃用的新界面分支。

### v0.43.0-alpha.30 — 2026-11-20

- 记录本次远征实际完成的战斗数，前3场（包含精英和BOSS）均提供1名申请入队的伙伴，优先抽取尚未持有的进化家族。保留之后原有非BOSS战后奖励。个人池缺货时按品质限制生成兜底申请，不虚增卡池副本；满仓时保留申请，可打开编队整理后领取，重复领取受阻。
- 普通战基础工资改为第1/2/3/4+轮3/4/5/6G；精英和BOSS工资不变。按用户确认保留开战钱包每10G产1G、最多5G的利息口径，以及既有连胜/逆境等结算。5档品质购买费用由1—5G改为2—6G，招募概率栏同步实际费用；出售价格保持不变。
- economicTraitsEnabled=false暂停全部队员经济特性的金币、招募折扣、免费刷新和定向招募券；描述直接标注暂停，不删除特性分配、不影响叠层/终端特性或队长勋章。旧经济特性算法回归用例明确启用开关，另验证默认暂停时所有经济收益入口均被阻止。
- 小队初始生命100，仅本次远征有效。每场战后对实际场上与预警中的存活远征敌人按对象去重计数，普通/精英/BOSS分别1/2/10伤害，BOSS分类优先；未生成敌人不计。第1/2/3+轮单场伤害封顶10/20/30，先扣小队生命再发战后奖励；归零立即进入失败结算，不发本场胜利奖励、不触发第60天通关，输出记录器记为defeat。队长倒下保留原有失败规则。
- 战斗HUD、日程、事件与编队经验面板均显示小队生命，战利品显示剩余敌人分类数量、原始伤害对应的封顶伤害和前后生命。失败结算标题标注小队生命耗尽。新局恢复100，不跨日自然恢复，不变更宝可梦自身HP计算。
- 必要验证：经济、特性定向检查及项目要求的test_abilities合计105项通过。隔离内存SQLite/Edge中文手机页面qa_squad_health验证：3场连续申请成功领取，第3场BOSS且个人池清空仍可兜底；第1场1普通+1精英+1预警BOSS合计13伤害按上限扣10，生命100→90；后续90→89→79；商店费用等于品质+1；小队生命1→0进入真实over失败页且不会出现战后领取页。纯规则覆盖第2轮20伤害、第3及后续30伤害、死亡敌人排除、重复对象去重、0剩余扣0与3/4/5/6工资。正式构建实际进入远征、原界面和双经验条正常、G保持封闭。
- 标准build/export/SEO成功，构建指纹bbdaa130e4，同步ES/EN公告与中文翻译。未操作真实玩家数据库、用户Excel文档或弃用的新界面分支。

### v0.43.0-alpha.29 — 2026-11-20

- 参考Brotato成熟波次60秒、最终BOSS波90秒的节奏（https://brotato.wiki.spellsandguns.com/index.php?title=Waves），精英总时长60秒、BOSS总时长90秒；分别从30秒、45秒开始激怒。普通战时长、总刷怪数量与刷怪速率保持不变。配置集中在economy_config.json的battleTiming。
- 激怒移速初始为原速1.5倍，每10个游戏秒递增0.25倍，伤害保持1.5倍。根据累计时间计算档位，替换上档移速倍率；同档不重复更新，保留敌人自身的额外速度变化，晚出现敌人直接使用当前档位。倒计时持续显示并标明激怒档位；累计时长截断至关卡时限。
- 精英、BOSS超时后按成功生存过关，先播放1.5现实秒成功生存字幕，再走原战利品、升级和日程流程；工资、精英2件通关道具、BOSS徽章及免费商店正常发放。生存不增加BOSS击杀数，不生成击杀宝箱，不触发全歼或击杀周期BOSS特性。第60天生存成功设置远征完成标记（既有arceus/cashout字段），允许正常通关结算；实际击杀计数仍为零。最后时刻已击杀但尚在消失动画的BOSS优先按击败结算。
- 必要验证：test_battle_result.cjs原5项通过，补充最后时刻BOSS击杀用例单独通过；覆盖普通战字幕/经验罐兼容、30/40/50秒移速档位、保留自身速度变化、晚刷怪、限时结束和不重复叠乘。隔离内存SQLite/Edge中文页面qa_survival_enrage.cjs通过：精英60秒生存获得工资8和2件道具，3倍速BOSS90秒生存获得工资12、3枚徽章候选与免费商店，60天BOSS生存获得工资20并开放通关；三个场景BOSS击杀与宝箱为0，HUD显示剩余时间和激怒2档，结算后可继续日程。正式构建实际进入远征、经验条正常、window.G封闭，无页面错误。
- 构建时浮动terser@5解析到不存在的5.51.3，已固定为此前本机验证成功的5.51.2并使用缓存构建。标准build/export/SEO成功，指纹5d063a23d0；同步ES/EN公告及中文翻译。未合并弃用的新界面，未修改用户Excel文档和真实玩家存档。

### v0.43.0-alpha.28 — 2026-11-20

- 按用户指示弃用远程alpha.27新界面，不合并该分支或其旧版玩法。后续开发分支为codex/expedition-next，从已完成alpha.26与本轮功能继续；原分支及标签仅保留历史，不重写。

- 商店按本局队长、上阵与候补中的进化家族显示“队伍已有”高亮；同家族同星且可合成的队员显示“可合成升星”。使用背景与徽标，保留品质边框；购买、整理编队后重新计算提示，已售商品不高亮。
- 合成升星、训练室突破及训练家等级触发的队长进化接入独立升星展示。保存前后形态与星级快照，连续二星/三星升级按队列分别展示；没有新形态的升星也显示。每段1.8现实秒，可点击继续或Esc跳过，包含前形态聚拢、新形态出现与星级反馈。重置远征时清理队列及计时器，兼容系统减少动效设置。
- 新增共用训练家/宝可梦双经验条，分别标明等级、当前经验和升级所需经验。战斗左侧HUD、日程、战利品、事件和编队中显示；商店将经验条与购买、刷新等按钮置于同一固定工具区，购买后立即更新进度、金币与等级并提示所得经验，保留整店商品。显示当前周期上限/MAX，手机窄屏及低高度屏幕分别适配。
- 小队职业羁绊说明由当前实际层数、配置与生效档位生成，移除0/200/500节点和三档数值列表；展示当前百分比、连锁数量和已有二级效果。属性羁绊移除0/100/300成长预览，直接展示已激活档位的当前插值数值，数量按实战取整，护盾间隔与概率等按实际限制显示。结算规则与数值成长曲线保持不变。
- 修复野外探索满仓领取失败仍售出/自动折算的问题：只有招募成功才标记已领取；失败时保留遭遇和卡池预留，可进入可编辑小队整理、返回同一批伙伴继续领取。满仓可合成仍允许领取，已领取防止重复；离开按钮明确标记跳过尚未领取伙伴。不新增跨事件候补仓库。
- 必要验证：原职业羁绊定向测试19项通过，单枚地雷用例明确count=1排除随机多枚范围重叠后单独通过；未扩大到全量测试。隔离内存SQLite/Edge中文触屏完成tools/qa_squad_feedback.cjs：已有/候补/家族提示、经验购买跨级与固定工具区、二星/连续三星/无新形态/队长动画、350层125%与800层175%实时说明、火150层97.5%持续伤害及975%爆炸系数、战斗/日程/编队双经验条；检查手机与桌面截图无横向溢出。tools/qa_wild_capacity.cjs验证满仓不丢遭遇/金币/卡池预留、未整理返回、页面内放生后返回领取、防重复、满仓合成及正常离开。生产页实际进入远征且双经验条可见，window.G封闭，无页面运行错误。
- 标准build/export/SEO成功，构建指纹ea6e4f3922；同步ES/EN公告及中文翻译。未改动用户的羁绊Excel文档、账号存档结构或战斗平衡参数。

### v0.43.0-alpha.26 — 2026-11-19

- 接入Gugusb提供的Pokemon Survivors SFX Pack，原样纳入33个PCM16/mono/44100Hz WAV（671762字节）。15类原始技能分别匹配cast/hit，普通、精英和BOSS分别匹配击杀音效；素材映射及署名见assets/audio/pokemon-survivors-sfx/README.md。
- 玩家释放入口保留原始kind，不再把回旋、扇形、连锁、陨石等音效合并到其他职业。敌人受伤与护盾受击携带技能类型，地雷爆炸/陨石落地使用各自hit音效，增幅成功施加时播放buff_hit。环绕按实际冷却支付PP补圈时发声，移除本地固定1.6秒的重复施法声。
- 首次交互解锁Web Audio后4路并发预加载，解码结果复用；播放不等待下载、不补播过期攻击，失败时立即使用原合成音并以10秒间隔允许重试。采样速率固定1，倍速不变调；遵循原音效总线、静音和音量设置。采样声部总数18、同文件3，按实际结束清理，命中/击杀可优先替换释放声；各技能类别限频，保留原UI与音乐。
- 静态服务补充audio/wav MIME。同步ES/EN公告及中文翻译、版本号和标准构建；旧经验罐回归脚本移除已由专用采样验证替代的合成波形断言。
- 必要验证：node tools/qa_sfx_pack.cjs通过；隔离内存SQLite、Edge中文触屏页面实际进入远征，33文件HTTP内容与本地素材一致、33个解码缓存复用、15类释放/命中、2次环绕真实补充、地雷/陨石落地与增幅音效、三类击杀及重复死亡防重、静音/零音量、3倍速采样速率1全部通过；压力峰值18声部且最终全部回收，404素材合成回退且无补播/重复请求，页面无运行错误。生产入口启动并保持window.G封闭。标准build/export/SEO成功，构建指纹1b018fa475。
- 范围与限制：不变更技能数值、伤害归属、掉落或存档结构；未扩展联机受击消息的音效元数据，远端无类型的通知沿用通用打击声。未在实体移动设备或外接音响验证混音，音量参数集中在audio.js供后续试听调整。

### v0.43.0-alpha.25 — 2026-11-19

- 环绕投掷索敌改为以施法者为中心、半径等于结算环绕半径×1.1，替换以单个环绕物为中心的固定420范围；投掷伤害由原环绕伤害3倍降为1.2倍，保留整圈冷却补充、直线飞行、无视地形及首次接触删除。
- 从普通击败、BOSS经验奖励和场景掉落路径移除炸弹与磁铁拾取物，并在统一生成/远端添加入口阻止再次生成；保留经验、治疗、票券及装备本身的磁吸属性，未把移除的掉落概率转移为额外治疗。
- 按用户确认的新统计口径，属性/职业/特性纯增伤、穿透放大、环绕发射及持续光柱均归原宝可梦。只有独立新增攻击（如火爆炸、额外闪电链等typebond来源）单列羁绊；既有斩杀来源保留。实际伤害与DPS总量保持守恒，历史记录不回写，文档标明按版本区分口径。
- 二级区域打击的陨石本体绘制倍率随溅射半径同步从1倍成长至3倍。地面持续伤害在外围环带均匀采样：外半径max(160,最终溅射半径)×2，内半径为最终溅射半径×1.1；最多尝试16个有效地面位置，全部阻塞则本次不生成，不再退回脚下。
- 加强击败反馈：常规/首领基础粒子36/56，主体碎片3—4个艺术像素，增亮碎片、中心闪点及短促扩张环；碎片寿命0.35—0.6个现实秒，扩张环0.18现实秒，避免3倍速下过快消失。可见击败的0.07轻震与16毫秒短顿共用200毫秒现实间隔；兼容减少动效设置，继续遵守350/800/1400粒子预算，无无限堆积。
- 必要验证：环绕/区域/归属定向检查，5项伤害账本、2项特性伤害兼容、3项DPS记录器、掉落入口及2项击败反馈时钟/限流/预算检查通过。隔离内存SQLite/Edge中文手机实际验证124环绕半径对应136.4索敌、1.2倍伤害、禁止拾取物、135宝可梦技能伤害+20独立火伤害、陨石成长2倍时本体绘制倍率3（原1.5）、外围落点及3倍速130毫秒后仍存在击败碎片；标准构建启动及运行时私有化验证通过，未执行全项目全量测试。
- 更新三语公告、职业/DPS口径说明及前后端版本元数据；130脚本标准构建、数据导出和Python 3.12 SEO生成通过，指纹f628b7cfda。未部署生产，未修改真实玩家存档，未纳入用户Excel改动。

### v0.43.0-alpha.24 — 2026-11-19

- 新增本次远征内的宝可梦经验罐。战斗结束时移除地面未收集的xp/xpBig并按原始面值储存；结算期间奖励箱新生成的地面经验也入罐，不再自动升经验。后续战斗每拾取X点原始经验，额外提取min(X,罐内余额)，未用完储备跨日保留，重开远征清零。两部分合并后只经过一次原生经验倍率计算；训练室及其他战外经验不触发提取，不影响训练家经验。
- 结算新增本场存入/提取数，日程、结算和战斗HUD显示经验罐余额。保留1.5秒战斗结果字幕及其后的战利品/升级流程，防止结算自动拾取绕过经验罐。
- 环绕投掷物在首次敌人接触后显式删除；即使外部修改穿透数，或招式伤害计算返回0，也不会继续穿过后续敌人。保留直线、地形穿透、三倍环绕伤害及环绕分类。
- 施法按招式家族改用较低音高和低频噪声，命中使用18毫秒高通噪声及26毫秒短音，命中最小间隔35毫秒；护盾实际受伤也播放命中反馈，音量/静音及并发限制沿用原流程。击败粒子改为被击败者精灵配色，由本地Idle/Walk单帧提取最多3种颜色；缓存最多512种形态/闪光组合且不持有额外图像，取色失败回退属性色。短寿命重力飞溅沿用特效数量预算，并兼容低特效与减少动效设置。
- 必要验证：3项战斗结束/经验罐检查、2项首敌碰撞检查及2项既有护盾/慢启动兼容检查通过。隔离内存SQLite/Edge中文手机页面实际验证经验罐60→40→0、原始经验1:1提取、1.5倍经验仅结算一次、训练排除、日程/战利品余额；验证小火龙/皮卡丘/卡比兽真实精灵配色和卡比兽击败粒子取色来源，原生Web Audio施法音高418Hz与命中26毫秒衰减参数及音频上下文运行。标准构建启动与私有运行时检查通过，未运行全项目全量测试。
- 更新三语公告、职业说明及前后端版本元数据；130脚本标准构建、数据导出和Python 3.12 SEO生成通过，指纹dece7b2ef7。未部署生产，未修改玩家真实存档，未纳入用户Excel改动。

### v0.43.0-alpha.23 — 2026-11-19

- 六人环绕改为每次原技能冷却结束且成功支付PP时补满完整一圈，旧的未发射部分由新一圈替换；移除按单个位置命中后等待1.2秒的独立补充，飞行中的上一轮不占新一轮位置。双重施放/回响仍各自产生副环，原冷却、PP消耗和三人环绕规则保留。
- 按用户明确口径，瞄准后直线投出，不追踪；无视地形、0敌人穿透，命中沿途第一个敌人后消失并造成原环绕伤害3倍，可由非瞄准目标拦截。采用线段与圆的首次接触顺序判定，避免格网枚举顺序导致后方敌人抢先受击。伤害类别保留原招式口径，技能kind、来源及羁绊分账仍为orbit，不再次享受投射物职业成长或额外穿透。
- 飞行对象从附着环绕物独立出来，跳过墙体/道具碰撞与出屏幕清理，不因PP耗尽、clearOrbs或临时副环结束而删除；仍在命中、飞行1.5秒到期、所属队员被移除或战斗结束时正常清理。速度420/索敌范围420保留，移除不再使用的追踪及回补延迟配置。直线投掷允许敌人躲开，并非保证命中。
- 必要验证：4项环绕定向检查覆盖整圈冷却补充、已有飞行独立存续、直线/地形穿透/首敌拦截/三倍环绕伤害、PP耗尽及副环到期；3项既有双重施放和Z环绕兼容检查通过。首敌顺序检查先复现旧枚举顺序失败，再验证修复。隔离内存SQLite/Edge实际页面在3倍速、同时六人环绕/投射物激活及数量/穿透专精条件下验证6个完整环绕物、冷却再补6个、PP耗尽后保留飞行、绕过障碍和屏外清理、首敌受击及orbit/0穿透分类；标准构建启动与私有运行时检查通过。未执行全项目全量测试。
- 更新三语公告、职业说明及前后端版本元数据；130脚本标准构建、数据导出和Python 3.12 SEO生成通过，指纹cd6b3bb14b。未部署生产，未修改真实玩家存档，未纳入用户Excel改动。

### v0.43.0-alpha.22 — 2026-11-19

- 修复投射物二级连续穿透后的尺寸无上限指数增长。回旋使用999次内部穿透额度，旧实现会使碰撞半径膨胀，并在World.propsInCircle中生成巨量地图区块、在敌人格网中遍历大量空格，最终阻塞主线程。新增maxSizeMultiplier=6、maxRadius=128，生成时即应用半径上限，后续碰撞尺寸和绘制尺寸同步封顶。
- 尺寸与伤害成长分离：封顶后伤害仍按有效穿透×1.2增长；保留浮点乘区余量，羁绊伤害贡献按实际倍率记录。碰撞查询前剔除非有限坐标/半径/伤害和非正半径投射物，避免异常对象进入空间查询。
- 必要验证：先添加回旋80次穿透的回归检查并确认旧实现失败，修复后4项定向检查通过，覆盖普通/回旋/扇形穿透、实体物/草丛、尺寸封顶/伤害继续成长、异常数值剔除和初始超大尺寸。隔离内存SQLite/Edge实际模拟回旋160次穿透，半径稳定36、绘制倍率6，50次真实地图/敌人查询及绘制约3.7毫秒，3倍速继续运行无页面错误；标准构建启动及运行时私有化检查通过。未运行全项目全量测试。
- 更新三语公告、职业说明及前后端版本元数据；130脚本标准构建、数据导出、Python 3.12 SEO生成通过，指纹4bc013a581。保留alpha.21战斗结束1.5秒字幕流程。未部署生产，未操作真实玩家存档，未纳入用户Excel改动。

### v0.43.0-alpha.21 — 2026-11-19

- 战斗时间耗尽或敌人全灭时进入独立结果展示阶段，分别显示“时间结束”或“全灭敌人”的屏幕大字幕。按现实时间停留1500毫秒，独立于战斗倍速、卡帧和游戏时钟；期间暂停战斗、阻止战斗快捷键和编队入口，随后恢复既有战利品收取、升级及日程/BOSS商店流程。
- 字幕提供中文、英语和西班牙语，手机自适应，区分时间耗尽的蓝白配色和全歼的金色配色；重开、退出或重置时清理展示状态，避免旧回调恢复旧对局。使用主循环推进展示，无额外异步定时器。
- 必要验证：2项定向检查覆盖两种结果、1500毫秒边界、展示期间不推进战斗/不提前结算以及重置取消。隔离内存SQLite/Edge中文手机实际验证1倍速超时、3倍速全歼，字幕分别约1516/1515毫秒，战利品与日程正常衔接，T/Esc不会打断；标准构建入口启动和运行时私有化检查通过。未执行全项目全量测试。
- 更新三语公告及前后端版本元数据，130脚本标准构建、数据导出和Python 3.12 SEO生成通过；构建指纹f46aca1c2b。未部署生产，未操作玩家真实存档，未纳入用户Excel改动。

### v0.43.0-alpha.20 — 2026-11-19

- 统一职业为投射物、近战、能量柱、连锁、区域打击、绽放、环绕、召唤，增幅暂不激活。原技能物理执行类型保留，统一职业用于编队去重计数、技能介绍、特性叠层/终端燃料、突破材料、野外匹配和DPS快照。队长计数但不受益，效果仅作用于上阵队员及对应技能，Z招式排除。
- 职业从0层开始，3/6人数激活。新数值按0/200/500层线性插值，500层后按末段一半斜率继续增长，保留10000层存储上限。能量柱与连锁既有战斗机制保留。投射物二级移除旧随机效果，改为每次消耗穿透后伤害、碰撞半径和绘制尺寸各乘1.2，回旋和扇形共用规则；原伤害及羁绊增伤分账保持守恒。
- 新增近战敌群敏捷/吸血、区域打击长前摇与渐扩范围、绽放增伤/范围/眩晕、环绕追踪发射及延迟补充、召唤持续时间/数量上限与炮台多目标/射速及地雷强化。二级使用独立职业配色，保留伤害元素。眩晕对所有敌人生效，BOSS时长减半，阻止移动、技能推进和接触攻击；已有场景攻击继续结算。
- 首轮参数集中在配置classBonds并逐项记录于[CLASS_BONDS.md](CLASS_BONDS.md)：近战180范围内每敌10%敏捷/2%吸血、最多10名；陨石1秒前摇/轨迹1秒预警；环绕索敌420、速度420、飞行1.5秒、回补1.2秒；召唤每人每招式同一施放通道最多128个。500层后不封顶增幅，实战平衡仍待后续数据调整。
- 必要验证：12项职业战斗定向检查、16项队员特性、9项训练室、3项DPS快照检查通过；按约定执行76项特性勋章检查，其中一项旧投射物测试夹具补齐既有remove接口后定向复测通过。额外覆盖多物理类型共用职业的叠层去重及突破材料匹配。未运行全项目全量测试。
- 隔离内存SQLite和Edge中文手机页验证统一职业单行6/6展示、真实施放/碰撞的穿透成长、职业配色绘制、BOSS地雷眩晕1秒、环绕回补等待、炮台三个目标，以及标准构建入口无公开G/调试模块。三语公告、130脚本标准构建、数据导出、Python 3.12 SEO生成通过；构建指纹cffccfc0d1；同步服务端包版本为alpha.20，不改变依赖或服务端功能。未部署生产，未修改玩家真实存档，未纳入用户正在编辑的Excel文档。

### v0.43.0-alpha.19 — 2026-11-19

- 队长与队员每级自动成长统一读取配置 `levelGrowth`：基础生命、物攻、特攻各1%，不自动增加双防、敏捷、耐力或速度。既有果子、装备、技能与特性独立加成沿用原规则，后加入队员同步共享等级成长。
- 新增后台平衡遥测，复用实际生命/护盾伤害账本，按战斗游戏时间记录平均DPS及最高5秒滑窗DPS，短于5秒按实际时长。保留开战、结束、峰值时的独立队伍/羁绊快照和伤害来源，含天数、版本、训练家/宝可梦等级、品质/星级分布、技能/专精/超限/槽位、装备、临时增益和属性。
- 新增独立SQLite表和账号绑定上报接口，以对局和天数去重，允许已结束对局补传。客户端失败缓存和异步重试不阻塞对局；游客仅本机保留。管理员在排行榜管理页的远征输出记录中筛选并导出JSON/CSV。记录仅为客户端平衡数据，不作为排行榜或伤害验证成绩。默认排除调试记录，保留90天/最多10000条，注销清除对应服务端和本机记录。见 `docs/DPS_RECORDER.md`。
- 必要验证：2项成长/果子定向检查、3项记录器检查、3项接口权限/幂等/校验/保留/注销检查，以及开发约定要求的18项服务器、76项特性测试通过。隔离内存SQLite/Edge中文手机实际验证1%成长、禁用属性不增长、1500伤害/约10秒的自动上传、200峰值DPS和20层火羁绊快照、管理员详情/筛选及JSON/CSV下载；标准入口启动和私有调试API检查通过。未运行全项目全量测试。
- 完成三语公告、标准构建130脚本、数据导出与Python 3.12 SEO生成，指纹 `fde76b98cd`。本地试玩数据库通过只读连接在新增表前快照至Web根目录外，然后重启本地服务；不部署生产、不操作真实玩家存档。限制：客户端上报不能代替服务端战斗验证，强制关闭可缺失未结束战斗；本机存储/队伍快照与服务端保留均有上限，导出供后续分析而非本轮自动调参。


### v0.43.0-alpha.18 — 2026-11-19

- 修复BOSS后免费商店保留playing状态的问题。所有商店进入时切换journey状态；从小队返回路线/商店/战利品时按当前远征阶段重绘对应界面，兼容恢复旧的playing状态，避免商店隐藏后空白战场无法继续。
- 按用户最新反馈取消战斗金币掉落收益。新增配置 `combatGoldDrops=false`，远征金币与额外宝藏在统一掉落入口不再生成，包括敌人、地形和BOSS箱来源；旧拾取记录不入战利品，结算传入的波次金币不计入收益。经验、道具、抽奖券保留，工资、利息、连胜/逆境及特性收入不变，非远征掉落规则不变。
- 必要验证：11项经济定向测试通过，包括精英工资18G且忽略掉落金币、远征不生成金币/宝藏、经验/道具与非远征金币仍可用。隔离内存SQLite/Edge中文手机实际复现旧版查看小队后无界面；修复后通过20/40/60天真实奖励箱、升级和道具选择、徽章、免费商店、小队往返、离店、下一场计时推进，覆盖60天继续无尽与旧playing状态恢复。离店不额外扣金币或推进天数，掉落记录与入账均为0。未运行全项目全量测试。
- 完成三语公告、标准构建129脚本、数据导出及Python 3.12 SEO生成，构建指纹 `5f09e13494`。浏览器以受控击败和日程跳转验证交接流程，不是全程实战或数值平衡测试；不修改真实存档或生产服务。


### v0.43.0-alpha.17 — 2026-11-19

- 新增宝可梦训练室，与技能修炼平分原3权重，各为1.5，不增加二者合计频率。特训提供一条当前等级经验（沿用经验倍率），队员同步成长，正常排队弹出升级奖励；与训练家经验分开。
- 孵蛋可选队长或队员，按选择时的进化家族记录一星基础形态，远征总天数+10的日终尝试入队。亲本离队、进化或跨周期不影响计时；满仓时保留待领取，路线页显示进度和领取入口。入队沿用固定技能、品质与两合一规则。
- 长征之路卡包新增一张永久宝可梦突破权限，原三张技能权限保留。突破仅针对未满3星的队员，另外两名不同的同星队员分别匹配目标蛋组、技能类别；执行前重新校验全部条件，再一次性消耗。突破沿用形态、属性、技能等级、随机分支及自动合成，允许同事件重复；选择突破后不能切换特训/孵蛋。队长不参与突破或作为材料。
- 商店以外事件取消金币消耗。技能修炼所有选项（含第4轮超限）每次事件免费选择一项，权限与有效目标条件继续生效。商店的招募、刷新、经验、扩容与执照费用保留。同步更新卡包中关于修炼收费的旧说明。
- 成员记录实际卡池份额，合成时相加。孵化副本不扣池、出售不增加池；突破不凭星级制造池份额，材料退回其实际份额但不发出售金币或触发放生经济特性。既有星级售价及套利取舍保持，详见 `docs/ECONOMY.md`。
- 必要验证：8项训练室测试、10项经济测试、2项卡包/免费修炼定向检查，以及开发约定要求的76项特性、18项隔离服务器测试通过。中文手机隔离内存SQLite/Edge实际验证权限锁、经验与奖励弹窗、连续两次材料突破、满10天孵化、零金币技能修炼及商店仍扣费；标准根入口与私有调试API检查通过。未运行全项目全量测试。
- 标准构建129脚本、数据导出和Python 3.12 SEO生成通过，指纹 `6525677d87`。试玩数据库在升级前快照至Web根目录外；不提交设计表、数据库、临时锁文件或截图，不部署生产服务。此轮孵蛋只在当前远征内有效，特训经验量与徽章/售价仍属于试玩数值。


### v0.43.0-alpha.16 — 2026-11-19

- 按经济规范接入外部 `config/economy_config.json`、局内经济管理和个人有限卡池。配置源码异步加载，标准构建嵌入同一JSON快照，构建指纹随表变化。实现细则与本轮取舍见 `docs/ECONOMY.md`。
- 战斗工资按周期查表；基础利息只看开战钱包，最多5G。按队长结战血线计算压制连胜、逆境及精英奖励，拾取收齐后按天一次入账。远征金币掉落读配置为每份1G，不重复计为局外币，击杀不直接再发金币。非战斗不发工资或基础利息，经济特性的每日收入也限定战斗日，其他特性数值保留。
- 训练家经验独立于队长战斗经验，4G买4XP，等级决定1—10人口和品质概率；前三轮上限9级，经验可保留至第4轮解锁10级。队长在训练家5/8级自动进化，已选择的形态不回退；解决自动进化与既有临时变身交接。编队显示可扩展到10人以上的槽位。
- 商店固定5个宝可梦位，按品质概率及家族剩余库存加权抽取。未买卡在刷新时退池；3星家族过滤，出售退还实际1/2/4张。进店自动刷新并赠一次免费刷新，整店锁定跳过进店刷新，手动刷新解除锁定，优先用本店免费次数再用特性次数；经验购买不刷新。第5轮起刷新3G。
- 野外探险替换休整，可免费捕获2—3个卡池伙伴，优先匹配激活羁绊；战后普通/精英捕获也改用有限卡池，精英用等级+1概率。候补满时折原价金币并退池。BOSS增加金色属性徽章三选一（对应属性生效数+1）及不占天数的免费商店，保留第60天结束/继续无尽入口。
- 技能修炼改6/10/15G档位，第4轮开放递增价技能超限，所选伤害技能每次+5%；10级商店开放递增人口执照。保留原道具战利品和BOSS箱。按用户回复，不卖道具、保持两合一和原星级属性倍率、售价完全沿用文档、不增加Mega。原售价在两合一规则下可以升星出售获利，作为已知待迭代项保留；其他经济特性未全量重新平衡。
- 必要验证：10项经济/卡池/形态测试、16项小队特性与商店资源检查、76项要求的特性测试通过。隔离内存SQLite/Edge中文手机流程覆盖工资利息/掉落一次入账、购买经验、锁店跨日和手动刷新、野外捕获、训练经验、20/60天BOSS徽章与免费商店、继续无尽、队长进化、人口执照、重复超限及伤害倍率；标准根入口启动和私有调试API检查通过。未运行全项目全量测试或长期数值平衡测试。
- 标准构建128脚本、数据导出及Python 3.12 SEO生成通过，最终指纹 `ece9293729`。验证使用受控战斗结束和日程跳转，不操作真实账号/生产服务。临时脚本、截图、数据库及用户正在编辑的设计表不提交。


### v0.43.0-alpha.15 — 2026-11-19

- 远征商店所有槽位改为1星宝可梦邀请，不再生成或出售道具。战前准备中的BOSS道具来源提示同步更正为BOSS奖励。
- 普通战全清发放1个随机道具，超时存活不发放；精英战获胜发放2个。复用现有普通道具池，排除BOSS道具并遵循道具解锁/禁用状态；逐个独立抽取，允许重复。通过原掉落收集流程入账并显示在战利品中，BOSS奖励机制沿用原规则。
- 单件锁定改为整店开关，跨访问保留全部商品及已购空位。锁定时禁用刷新且不扣金币或免费次数，解锁后恢复刷新。升级不主动刷新，新远征重置锁定。
- 必要验证：1项商店资源定向Node测试通过，覆盖整店跨访问保留、已购状态、锁定不扣资源、解锁免费刷新、招募失败不扣券及新局重置。中文版手机尺寸隔离内存SQLite/Edge页面检查通过，实际点击整店锁、购买、离店再访、升级和解锁刷新；受控普通超时/全清及精英获胜分别产生0/1/2个普通道具，实际收集后战利品计数一致，页面错误为零。未进行全量测试。
- 标准构建125脚本、数据导出和Python 3.12 SEO生成通过，构建指纹 `293fe18212`。浏览器战斗使用受控结束条件，非长时间平衡性测试；测试数据库、截图与临时脚本不提交。


### v0.43.0-alpha.14 — 2026-11-19

- 战前准备页增加队长的基础属性与个体修正、装备特性、起始招式和携带物。生成路线后按本局地区显示可招募伙伴及战斗遭遇，可搜索与分页。道具依实际许可状态分为可用、已禁用及未解锁。
- 编队放生区独立于候补仓库，滚动时保持可达。拖放以松手坐标判定，候补接收区限定在仓库列表。
- 普通战保留原刷怪配额和节奏，截止时间延长 20 秒。末段敌人移速 ×1.30，屏外敌人在画面边缘标记，相近方向合并为数量。精英和首领不因倒计时结束而通关，超过原标准时间后，敌人移速 ×1.35、伤害 ×1.50，增幅每只仅施加一次。
- 战后从已经实际刷出的物种按进化家族去重抽取 1 星伙伴，品质上限按商店等级的最高可刷新品质。商店 Lv.1／Lv.2／Lv.3 以上对应 3／4／5 品上限，允许抽到上限品质。没有合格遭遇时从本局地区补抽，必要时从图鉴补抽合格伙伴。
- 四项定向 Node 测试和中文版手机尺寸隔离浏览器检查通过，覆盖战前候选和禁用状态、跨候补到放生的松手命中、普通战末段、精英与首领激怒、招募优先和补抽上限。标准构建、数据导出与 Python 3.12 SEO 生成通过，指纹 `5d1c60a8ad`。手机输入和计时均使用受控浏览器场景验证。

### v0.43.0-alpha.13 — 2026-11-19

- 远征升级移除队长和队员的敏捷与耐力成长。队长每级增加 3% 基础物防与特防，等于原提升量的 30%。队长生命与双攻每级增加 10%，队员生命、双攻与双防每级增加 5%。
- 战利品招募卡显示实际入队的基础形态、品质边框、1 星、固定招式与等级、伤害类别、属性、蛋组、职业和特性。招募卡排在输出榜前面。
- 实时、战利品、结算的整局与本场输出榜都只渲染前六名。总伤害与占比仍以全部来源计算。
- 通过成长定向测试和中文手机尺寸浏览器流程，覆盖招募预览与实际入队的一致性，以及八个伤害来源时三个页面的前六名和正确分母。完成标准构建、数据导出和 Python 3.12 SEO 生成，构建指纹 `a2e10ad640`。浏览器验证使用隔离数据库和受控伤害数据。

### v0.43.0-alpha.12 — 2026-11-19

- 伤害账本新增整局/本场两个独立范围，原生命与护盾实际损失、羁绊/特性倍率拆分及处决归因继续沿用。每次开战清空本场并记录天数，整局保留此前及已离队成员贡献；非战斗事件保留最近一场。本场角色形态元数据在实际记录时更新，战后合成不会把上一场头像改成新形态。默认 `snapshot()` 保留整局兼容性，最终结算保存两份深拷贝及场次，后续清账不改变已结束的结果。
- 实时面板、战利品页及最终结算统一支持范围切换、头像、伤害值、占比条和收起/展开。占比以所选范围全部实际伤害为分母，宝可梦用自身属性颜色（双属性双色），属性羁绊用对应属性色，职业羁绊/特性用实际伤害元素的比例分色；零伤害安全显示0%。保留羁绊及特性独立行，名称过长省略并提供完整提示。
- 头像复用原Idle素材，裁去透明边距并优先展示上半身。按行ID复用按钮和头像，200ms刷新仅更新必要内容及顺序，收起状态与各页面范围选择在当前页面会话保留；三种页面独立控制，滚动区域限制高度并适配手机横竖屏。统计头像创建不消耗战斗共享随机数，不因刷新重复注册动画。
- 验证：583项完整Node回归通过，新增5项覆盖双范围清账、归因守恒、离队历史、进化身份、元数据深拷贝、无效输入及处决来源。隔离内存SQLite、独立Edge完成中英西PC/手机及中文横屏7组实际页面流程：两场受控伤害的整局7500/本场1000、实际非空头像与属性条、占比和100%、持续刷新时收起/按钮身份/范围保持、战后回看、最终结算切换和全局账本清空后的结果稳定；头像构建随机调用为0，页面错误为零。人工检查中文手机实时、收起及结算截图；标准根入口和/en/三语检查旧调试偏好、F2禁用及玩法启动通过。
- 标准构建指纹 `782e822647`，125脚本；依次完成build、数据导出、Python3.12.14 SEO生成（内置运行时满足3.12+要求）。更新三语公告及版本号；本地8002试玩服务升级前快照原数据库至Web根目录外，不提交测试账号/数据库/截图或其他设计Excel，无生产部署及联网协议改动。
- 限制：本场保留最近一次战斗，下一次开战更新；选择与收起偏好保存在本页内存。头像近景采用现有素材通用裁切，未逐一人工检查全部966个物种；手机验证为浏览器模拟。此轮不处理关闭战场后的整局恢复或严格倍速战况一致性。

### v0.43.0-alpha.11 — 2026-11-19

- 落地独立远征品质，不覆盖账号抽卡rarity或个体值。509条家族固定同品质，87只神兽/幻兽固定5品；966物种按193/193/193/193/194配额分配，优化18属性及14种固定初始技能行为的边际数量，当前每项档间最大差5。确定性生成器重跑哈希一致；完整分配及偏差见 [EXPEDITION_QUALITY_ASSIGNMENTS.md](EXPEDITION_QUALITY_ASSIGNMENTS.md)，规则见 [EXPEDITION_QUALITY.md](EXPEDITION_QUALITY.md)。
- 商店、编队、候补、详情、战后伙伴和队员生命条边框统一使用白/绿/蓝/紫/金品质色。商店宝可梦固定1星，升级改为提高高品质概率，按档抽取后对家族去重选择，避免长进化链重复占权；缺档按可用权重归一化。原锁定/免费刷新/折扣/招募券保留，基础费用按新品质计算，特性品质权重同步读取新体系。
- 所有队员入口按星级绑定1/2/3进化阶段，缺少后续形态时保留当前形态；升星分支随机。同链不同分支的同星成员可继续合成，保留主体路径和已修炼技能；每次形态改变重读实际形态基础属性与该形态收藏个体值。逐格采用截图15组AD/HP显示数值，在原成长等结算后乘队员双攻和生命，不应用于队长。生命比例、倒下状态及刷新幂等保留，详情显示最终乘区。
- 远征升级与进化赠送果子缩减为生命/双攻/双防三类：沿用半效果与全体现有/候补/未来队员共享，实际每份6%基础生命、5%基础双攻、4%基础双防。移除远征移速/敏捷/耐力/最大PP/备用PP果子入口及发放接口；保留原等级10%/5%成长、队长修炼及非远征兼容逻辑。
- 近战与位移队员新增随队/出击/返回/整备循环，索敌为修正后真实攻击距离4倍，离队界限6倍并限制在300—1200游戏距离。离队及返回只停止自然PP恢复，水系羁绊、道具、备用PP及其他回复保留。PP不足一次施放或距离过远/目标丢失后归队，到位充满正常PP才可再次索敌攻击；额外容量不作为整备门槛，2游戏秒阻塞归队继续有效。使用真实命中距离避免旧索敌缓冲造成空挥，双倍PP消耗剩1点时正常返回，避免停在外面无可用招式。
- 验证：578项完整Node回归通过，新增12项覆盖品质全表/传奇/分布、15组倍率、形态与实际个体值、分支合成、6级商店概率、合并果子、近战/位移、离队自然恢复、外部PP回复及耗费不足边界。隔离内存SQLite和独立Edge的中英西PC/手机完成品质招募、锁定升级刷新、全1星商店、小火龙→火恐龙→喷火龙及形态个体值、近战/位移实际命中、PP耗尽归队整备、自然充满后再出击、原生战后果子选择与晚加入收益；页面错误为零。人工检查中文手机商店、详情、三果子奖励截图，标准根入口及/en/三语的旧调试偏好、F2和游戏启动回归通过。
- 标准构建指纹 `5587a19ddc`，125脚本；依次完成build、数据导出（含品质映射）和Python3.12.14 SEO生成，本机内置运行时满足3.12+要求。本地8002试玩服务已升级，升级前在Web根目录外快照原试玩数据库；不提交临时账号、数据库或其他正在编辑的设计Excel，不修改稳定版游戏文件，无生产部署。
- 限制：家族一致、传奇锁定及稀少标签使品质/属性/技能交叉组合不能全部精确等量；当前采用全形态边际平衡，不等同每个世代或1星根形态池完全等量。出击沿用现有碰撞、局部寻路与阻塞回收，复杂地形和自然长局仍需试玩调优；手机为浏览器模拟。未实现后续形态重选系统、关闭战场后的恢复或严格倍速战况一致性。

### v0.43.0-alpha.10 — 2026-11-19

- 接入远征队员特性，替换旧首属性全队支援，保留队长特性勋章。首轮目录30项（15叠层/9经济/6终端）；966物种按509条进化链固定分配，同链含分支共享特性。目录严格5:3:2，家族255/153/101、物种502/285/179；保留家族一致，不声称物种精确配额。可用 `node tools/export_squad_traits.cjs` 再生 [目录与分配表](TRAIT_CATALOG.md)，完整规则见 [TRAIT_SYSTEM_GDD.md](TRAIT_SYSTEM_GDD.md)。
- 权重沿用1/2/3阶与1—5品（1/1.2/1.5/2/2.5），金额/层数/终端效果乘总权重，刷新和招募券等次数只乘阶级。仅上阵存活者生效，只叠自己的已激活标签，保留6位小数、金币余数跨事件累计。日终、全歼、精英通关、商店、周期BOSS、放生及合成事件均防重复；精英按事件通关一次，在战后恢复之前判断存活。利息使用事件前钱包快照，不受编队遍历顺序影响。
- 加入实际招式命中/暴击/受伤/击杀事件，剔除羁绊二次伤害、装备及无效命中，护盾全吸收不算生命受伤。终端接入独立增伤、冷却（上限40%）、实际判定与预览范围（上限+300%）、普通敌人斩杀（血线最高50%，精英/BOSS改为线内额外增伤）及每场重置的基础生命白盾。特性伤害在原账本独立归因，实际损失守恒；间接加速/范围收益仍计宝可梦。
- 免费刷新优先消费且保留锁定，招募券可免费选择当前商店一个宝可梦，满仓/失败不消耗。议价最多50%、只影响招募。商店与详情展示三语名称、权重、触发及终端换算系数；本地化文本保留分行，手机单列/平板双列避免窄卡片挤压。源码F2可指定测试特性，正式构建继续剔除开发模块，调试局不提交排行。
- 验证：566项完整Node回归通过（含特性、账号、存档及能力测试），本轮16项覆盖目录/家族、权重、小数、触发边界、资源事务、合成后新权重、伤害守恒及终端数值；最后对特性/能力92项复验通过。隔离内存SQLite及独立Edge浏览器完成中英西PC/手机实际日终叠层、精英仅一次、免费刷新、周期BOSS招募券消费、480%白盾实际吸收10伤害、76.8%独立增伤及40%冷却曲线；页面错误为零。人工检查中文手机商店、详情与盾值截图；正式根入口及/en/三语的旧开发偏好、F2禁用及玩法启动回归通过。
- 标准构建指纹 `ec6082ab06`，122脚本；依次执行build、数据导出与Python3.12.14 SEO生成（本机无py3.14启动器，内置运行时满足3.12+）。本地8002试玩服务升级前已在Web根目录外快照测试数据库；不修改稳定版游戏、生产环境或玩家真实存档，不提交其他正在编辑的设计Excel。
- 限制：首轮数值与家族自动分配仍需自然长局调优；蛋组/其余未设计职业没有激活规则，不参与叠层与燃料。微观事件计数、层数、资源和白盾仅在本局保留，未增加关闭战场后的恢复；手机验证为浏览器模拟，不代替真机性能及严格倍速一致性验证。无生产部署。

### v0.43.0-alpha.9 — 2026-11-18

- 为远征队员和商店接入提供的fixed-skills.js固定初始技能表，966项完整覆盖当前966只宝可梦；技能ID全部有效，属性均属于各自形态。导入时只解析数字编号和技能ID，不执行外部脚本；保存原始文件SHA-256用于追溯，运行时映射冻结。
- 新招募、战后领取及商店邀请使用相同默认技能来源；商店根据最终出售形态和阶级先确定技能，再按所见内容购买，保留2/5/超武的阶级成长。队长起手与学习池保持原规则，技能修炼仍可更换队员技能；合成保留当前技能及其按阶级强化，包括此前修炼的招式，不回写默认表。
- 按提供的表保留伊布、喵喵/喵头目、狃拉/大狃拉、太阳珊瑚/魔灵珊瑚四组不同属性分支的技能差异，不擅自强行覆盖。具体边界见 [FIXED_SKILLS.md](FIXED_SKILLS.md)。启动检查纳入固定技能表，数据导出同步提供映射，补齐中英西公告与版本信息。
- 验证：550项完整Node回归通过，新增5项覆盖全表/属性/合法池、普通家族与分支例外、队长不变、各阶固定招募、修炼后合成保留；随后特性/远征/本轮整合及固定技能专项124项复验通过。隔离内存SQLite及独立Edge浏览器的中英西PC/手机实际确认队长妙蛙种子仍用藤鞭、默认队员与商店用剧毒、战后领取固定、修炼回藤鞭后合为三阶妙蛙花仍保留并成为超武。检查中文手机详情截图；正式根入口及/en/三语的旧调试偏好、开发者入口/F2及玩法启动回归通过，页面错误为零。
- 标准构建指纹 `83f618bbec`，120脚本；依次完成build、数据导出与Python3.12.14 SEO生成（本机无py3.14启动器，内置运行时满足3.12+）。未修改稳定版游戏文件、生产账号或联网协议；不把其他正在编辑的设计表纳入本版本。
- 限制：本表定义默认初始技能，不限制修炼技能池，不重设已修炼/合成中的招式；四组表内分支并非整家族只有一个技能。手机验证使用浏览器模拟，未替代自然长局及全部真机验证。未增加战场关闭后的队伍恢复或账号存档字段。

### v0.43.0-alpha.8 — 2026-11-18

- 整合远征14项调整：隐藏零贡献标签，战利品放弃/下一步和该阶段详情放生去除二级确认，虫系继承排除移速；扩大商店及编队字号，优化手机换行和滚动；逐件商品锁定支持跨刷新与商店保留，商店升级不刷新商品；有移动目标但受阻超过2游戏秒的队员寻找合法位置归队。
- 新增整局伤害账本及右侧实时/结算展示，累计实际生命和护盾损失，排除过量伤害。宝可梦与属性/可直接分离的职业羁绊伤害分列，离队历史保留；印记、易伤、龙/钢增幅、近战额外倍率等可分离增益按倍率贡献拆分，不重复统计。攻击速度或范围改变带来的间接收益仍计入宝可梦伤害。
- 复现火系五档二次点燃爆炸，保留原触发机制；增加双色属性特效、爆炸冲击、五档反馈及20ms轻微停顿/震屏，连续触发节流并尊重减少晃动设置。波次预算/血量/时限不变，部署目标时段由前60%缩短至前25%；敌人可在队长附近合法空地预告，严格等待2游戏秒后生成，BOSS同样预告。无合法空地不扣生成预算；总在场加队列上限64沿用。
- 升级按队长10%、队员5%叠加基础属性×个体修正，排除移速。升级仅提供全体现有/未来队员的半效果子，包含PP上限与备用PP；保留进化方向，进化附带果子也使用同一共享规则。后台同步不会重复补发已消费备用PP，倒下成员不会因成长被意外恢复生命。
- 新增技能修炼日程事件，权重10/2/5/5/3；一次付费操作后结束，可免费离开，仅成功操作扣局内金币。基础费用依次为强化160、学习260、更换180、专精500、联结650、突破700，每后续周期加首周期价格25%。突破要求技能满级及存在原超武，不要求旧果子前置；替换队员技能保留阶级，清理旧攻击。专精与联结改走修炼购买，保留原技能条件和槽位规则。
- 新增长征之路有限卡包，每次5000账号宝可梦币，专精/联结/突破三张永久权限卡各一张；沿用有限三选一、本地即时操作和后台幂等合并。需配套新前后端，未加入BOSS随机库存掉落。补齐中英西公告、操作文案与规则说明，详见 [EXPEDITION_ITERATION.md](EXPEDITION_ITERATION.md)。
- 验证：545项完整Node测试通过，新增成长/晚加入/半效果子/伤害归因/有限新包/修炼扣费/满级突破/受阻归队/生成预警等12项回归。中英西PC和手机隔离内存SQLite网页完成锁定刷新、升级保留商品、零标签过滤、两秒预警、火系爆炸伤害与反馈、实时及结算伤害、直接下一步和六类修炼付费操作；人工查看商店、手机伤害面板和英文修炼截图。正式根入口及/en/三语开发者模块/F2/旧调试偏好回归通过。
- 标准构建指纹 `e72cae3c8f`，119脚本；依次执行build、export_data及Python3.12.14 SEO生成（本机无py3.14启动器，使用满足3.12+要求的内置运行时）。仅维护Next，无生产部署或玩家生产数据写入，设计表的其他本地编辑不纳入本版本。
- 限制：价格、事件比例及战斗数值为首轮试玩平衡，触屏验证为浏览器模拟；预算受64在场/预警上限及回合超时约束，可能未全部部署。整局战场关闭后恢复、倍速严格一致性仍不在本轮范围；实时时间卡帧不代表固定时步修复。性能与自然长局平衡需后续实机验证。

### v0.43.0-alpha.7 — 2026-11-18

- 接入18属性羁绊：不同名上阵成员按各属性分别统计，达到2/5名累计解锁；队长、倒下与候补计数沿用原规则。默认0层使用基础效果，0/100/300层按已有设计节点插值，后续沿末段斜率增长；层数仅存在本局，未加入自然增长途径。设计表与完整数值、作用目标见 [TYPE_BONDS.md](TYPE_BONDS.md)。
- 完成印记、点燃、潮湿返PP、荆棘、感电连锁、冰霜冻结、近期受伤恢复、中毒传播、共享碰撞护盾、风压、超能易伤、虫系继承与阶段牺牲、悬岩、恐惧、龙系增幅与龙星群、持续伤害复制、钢系反伤及首尾增幅、妖精治疗与处决。新增伤害记录来源与次级标识，控制递归触发；多段技能返PP按原始施放去重。阶段切换清理持续场及临时继承，队员恢复沿用原流程，局外收藏不变。
- 编队提供属性2/5档说明和0/100/300层成长预览；F2支持分别设置属性层数、生成同属性测试队员及重置阶段状态。原五职业羁绊与其0层关闭语义保留；蛋组及未设计职业仍只统计。新增中英西公告与版本信息。
- 完整 Node 回归533项通过；随后特性、远征、职业、属性及正式资源隔离专项140项复验通过。属性专项20项覆盖全部18属性、阈值、原始施放去重、次级伤害、Boss/精英差异和阶段恢复；补齐测试难度接口桩，并纠正钢系非首尾成员及妖精最低生命目标的测试场景。
- 隔离内存SQLite和独立Edge浏览器完成中英西PC/手机18属性的调试编队、100层设置、实际伤害管线、编队说明及成长预览；五职业实际战斗/伤害/PP回归通过。检查中文桌面/手机截图和手机容器宽度。正式根入口与/en/通过三语旧调试偏好、F2、设置入口和玩法启动回归，页面错误为零。
- 标准构建指纹 `edceafa7df`，依次完成构建、数据导出及SEO生成。当前环境无Python3.14启动器，使用已验证的内置Python3.12.14（满足脚本3.12+要求）生成SEO页面。修复搬迁后的Next Git worktree目录映射，仅开发远征分支，未修改稳定版游戏文件、部署或操作生产账号。
- 限制：数值及同属性存活成员双攻之和×30%的伤害基准沿用首轮实现，需自然长局平衡与真机验证；浏览器战斗使用明确的隔离测试编队与目标，不代表全部自然遭遇验证。倍速战况一致性是独立待处理项，本轮未修改时步。未新增账号存档字段或P2P协议，未开放蛋组及其余职业效果。

### v0.43.0-alpha.6 — 2026-11-17

- 新增本局 SquadBonds：48 条标签分别按宝可梦当前名字去重统计生效数，层数独立保存于远征状态、不写入账号。开局每条 1 层，不自动增长；本轮暂按队长参与、倒下者保留、候补排除，3/6 档累计解锁，实际强化仅作用于上阵队员对应普通技能。层数采用对数递减收益，详细首轮参数、默认规则与作用边界见 SQUAD_BONDS.md。
- 实现五条职业：投射物的半属性结算后敏捷/耐力增强与五选一不稳定命中；近战的范围/索敌一致放大、按实际存活敌人数计算额外伤害；能量柱加长与每 0.5 秒耗 PP 维持；环绕每次 PP 的维持窗口延长、旋转加速与减速；连锁增加跳数、敏捷、延迟自主跳跃与短暂停顿，允许未完成连锁与新释放并存。沿用原有技能特效、元素、暴击、伤害类别、墙体/竞技场阻挡及攻击者归属。
- 不稳定预算在生成时固定为 1+初始额外穿透，避免新增穿透无限触发；弹射不会同帧跨目标命中，爆炸不递归触发。光柱补绘不造成伤害，维持费用通过独立 spend 接口消耗正式/临时 PP，不当作新施放，不使用待命 PP 药剂或免耗掷骰。死亡、离场、目标失效、墙体、失去阈值与清场处理对应持续场。连锁已命中目标不重复跳，等待目标先死亡时可另寻目标；BOSS 停顿改为短减速。Z 与队长原技能不被增强，强行不被附加状态绕过。
- 编队页分开显示生效数、层数、3/6 档说明与激活状态，未设计标签不凭空给予增益；用 revision 刷新避免持续重建控件。技能详情纳入真实羁绊范围、敏捷与耐力结算。源码 F2 新增分条设置 0—10000 层及替换为六名合法技能测试队员的入口，保持调试局排除排行榜；标准构建继续排除整个开发模块。
- 验证：513 项完整 Node 测试通过；新增不同名去重、不同进化名、倒下/候补、层数独立与重置、原半属性曲线、队长/Z 隔离、近战实判范围/拥挤加伤、光柱间隔与持续 PP/药剂边界、清理条件、环绕时长/伤害间隔/减速、并行延迟连锁和五种不稳定效果预算等回归。中文/英文/西语 PC 与手机使用隔离账号/SQLite，在真实源码战斗中分别通过 F2 设置层数与六人测试编队，实际触发五类效果、伤害与 PP 消耗，核对层数/阈值界面与窄屏截图，页面错误为零。
- 标准构建三语 PC/手机编队、拖拽、属性弹窗和暂停回归通过；根入口与 /en/ 的生产构建保持无开发模块、设置入口和 F2。依次运行 build、export_data、Python 3.14 SEO，构建指纹 `1fed4ad15f`；差异检查通过。本地 8002 独立试玩数据库先备份后重启，未部署生产服务或修改稳定 main。
- 限制：层数自动获取、其他 43 条羁绊和 6 人以上新档位尚未设计；本轮数值及队长/倒下计数规则是可调整首轮方案。模拟触屏及隔离战斗不能代替全部真机与自然长局平衡验证，未新增服务器字段或联网战斗协议。

### v0.43.0-alpha.5 — 2026-11-17

- 编队候补仓库旁新增放生槽；上阵/候补队员均可用鼠标或触屏把手直接拖入，立即移除本局伙伴并更新编队、候补计数、支援和持续攻击。复用详情放生的成员校验与刷新逻辑，保留详情按钮的确认流程；拖放不新增确认弹窗。队长没有可拖拽身份，战斗只读页不显示放生槽，拖至槽外不放生。
- 在隔离浏览器验证收藏不受放生影响时发现旧隐式注册问题：Member 继承 Player 构造器时调用 DB.ivOf，未拥有物种会被创建为局外收藏。给 Player 增加可选的显式初始个体值参数，普通队长构造默认行为不变；队员从收藏记录只读取得个体值，未拥有者使用八项最低值，升阶读取同样不调用会写入的接口。新增覆盖未拥有队员连续升阶、放生、已拥有个体值保留的回归，修复不迁移或删除历史收藏。
- 整理 docs/SQUAD_TAGS.md：18 属性、15 蛋组、15 技能类型，共 48 项，保留内部 ID 与羁绊效果设计留白，说明双标签、队长多技能去重、倒下成员和候补的当前统计规则；不擅自添加羁绊效果。
- 验证：502 项完整 Node 测试通过（含特性、队员、账号/存档、服务器与联机回归）；新增本局队员招募/升阶/放生不点亮收藏且保留已有个体值的测试。源码和标准构建均通过中文/英文/西语 PC、手机的真实鼠标/触屏 Pointer 拖放：上阵与候补放生、槽外拖放不删除、无多余确认弹窗、队长保护、仓库数字刷新、返回商店不重抽、不改收藏以及战斗页无放生槽。截图核对桌面/手机布局，320px 验证无容器横向撑宽，页面错误为零。
- 依次执行标准构建、数据导出、Python 3.14 SEO，构建指纹 `fc655262e4`；差异检查通过。本地 8002 独立试玩数据库先备份后重启，继续保留源码 F2 入口；未发布到生产。
- 限制：放生不可找回本局成员，不影响局外收藏；历史误点亮记录不会自动删除。浏览器触屏模拟不等同全部真机验证。未部署生产服务、未操作真实玩家存档；稳定 main 保持不变。

### v0.43.0-alpha.4 — 2026-11-17

- 新增远征战后战利品页，按回合统计局内金币、经验、宝可梦币、抽奖券、BOSS 箱、拾取道具及已确认的永久战利品。收尾递归收拢剩余拾取物，先打开 BOSS 箱、收齐其生成的奖励，避免漏记箱内经验和金币。每场最多产生一只待领取队员，不再战斗中直接加入；确认领取或主动放弃后才进入成长选择。没有伙伴掉落也正常进入战利品页。
- 远征战斗中仅累积升级次数，升级/进化方向选项、技能联合、专精及 BOSS 道具选择统一延后至战利品确认后；经验与实际等级继续正常累计，同步队员等级。成长选择处理完毕后才恢复队员、返回日程或进入第 60 天胜利结算。旧生存及联机的选项时机不变。
- 候补仓库上限 4，上阵空位可直接接收伙伴；没有空位且不能同种同阶合成时禁止领取/购买。待领取奖励保留，允许从战利品页进入编队、打开详情放生后回来领取；购买失败不消耗金币和商品。满仓禁止将上阵成员直接转入候补，但可等量交换。放生不可作用于队长，只影响当前远征，并清除该队员的飞行物、持续场与支援增益。
- 队员一/二/三阶分别使用 2 级、5 级及原有超武招式；合成时保留技能并提升，直购高阶伙伴立即使用相应强度。无原超武的属性招式三阶采用满级、最大叠层翻倍。编队卡片常驻展示技能名与属性/蛋组/职业标签，完整属性仍只在点击后弹窗中展示。
- 商店生成商品时固定形态、等阶、技能和价格，购买前可见技能名、等级/超武及职业标签，往返编队不重抽。商店 1 至 6 级的二/三阶合计出率依次为 0/15/35/55/75/90%；详细概率与价格见 EXPEDITION.md。高阶商品按合成规则推进可用物种进化，购买时按广告中的形态/等阶/技能创建，同种同阶合成仍保留原伙伴招式。
- 小队属性招式按编队顺序支援自身与前后各一位存活相邻伙伴，每个目标获得原幅度的 30%；持续时间与层数保留，目标处显示原有增益特效。队首/队尾少一个目标，倒下者不被跳过以寻找更远伙伴，候补不受益。拖动换位即时改变支援邻接关系；无小队的旧模式保留原规则。
- 队长停步后，存活队员从蛇形队列靠拢至周围各自方向，并随机小步行走，持续播放 Walk；移动恢复后重建跟随路线。目标/位移检查障碍与封闭场地边界，远距离使用现有寻路方向；倒下成员与候补不参与晃动，暂停界面不推进移动。保留行走帧连续性、施法动画及半敏捷/耐力结算。
- 验证：501 项完整 Node 回归通过，新增阶级技能/原超武、四格仓库与合成/放生、购买失败无扣费、商店技能预抽与高阶概率、停步聚拢/真实 Walk 帧、障碍/场地边界/寻路方向、相邻 30% 增益和释放者飞行物清理等用例。三语 PC/手机源码实际完成战斗中升级不弹窗、战后 BOSS 箱收拢、最多一只伙伴、满仓放生后返回领取、防重复领取、战利品确认后成长选择和相邻增益触发；对编队容器而非仅文档补做窄屏横向溢出检查，并查看截图修复 grid 子项最小宽度导致的撑宽。
- 三语源码/标准构建 PC 与手机验证独立编队、鼠标/触屏拖放、常驻技能/标签、详情与战斗只读暂停，旧计时宝箱及动画回归通过。源码中文 PC/手机加速推进至第 60 天，分别验证双倍结算和继续第四周期不消耗机会；根入口与 /en/ 的三语生产构建检查无开发者模块、设置入口及 F2，页面错误为零。依次执行标准构建、数据导出、Python 3.14 SEO，构建指纹 `7ae5207e78`。本地 8002 试玩数据库先独立备份后重启，不接触稳定或生产服务。
- 边界：上述新增玩法仅作用于独立单人远征维护线，未新增服务器存档字段或联机协议；旧低概率永久捕获与本局队员分开结算。高阶商店概率及费用为首轮平衡值；触屏验证使用浏览器模拟，阶段推进使用隔离测试数据，不能代替全部真机与自然长局平衡验证。未部署生产服务，稳定 main 与玩家真实存档未修改。

### v0.43.0-alpha.3 — 2026-11-17

- 修复队员没有施法动画：主次技能结算身份与动画播放分离，队员仍按 50% 敏捷/耐力结算，却可播放其招式对应的原有动作。修复行走停帧：跟随路径按距离采样，队员追上路径点后的短暂停步曾反复切换 Idle/Walk、重置帧；加入 0.18 秒行走保持和实际位移速度平滑，方向在攻击与移动间正确切换。真实 Animator 回归验证 Walk/Shoot 帧连续推进、Faint 保持终帧；界面精灵也持续播放动作。
- 小队从日程/商店侧栏迁至独立页面，按提供的参考图组织为蛇形出战区、右侧标签/实际支援统计、下方候补仓库。新增本地 Pointer 拖拽组件，鼠标可直接拖动，触屏使用圆点把手；移除排序按钮，支持交换出战位置、候补替换、转入候补和拖回空位，队长固定。编队使用显式槽位，允许空位，不再强制将所有候补顶到前排；招募、同阶合成、扩编和特性重算与槽位一致。
- 属性不再常驻界面：仅点击宝可梦后弹出详情子窗口，展示八项当前属性、实际战斗倍率、队员半属性结算值、PP/冷却、技能、特性和标签。Esc 优先关闭详情，再关闭小队页，T 直接返回。战斗中新增小队按钮与 T 快捷键，单人暂停查看，禁止战斗中改阵；关闭后恢复来源页面/战斗，不刷新商店商品或扣费。标签栏不虚构尚未设计的羁绊加成，仅展示标签数量和已实现的支援。
- 修复远征模式跳过整个 Interact 导致计时宝箱无法开启的问题；恢复原地形物件交互，靠近 3.5 秒打开大宝箱，离开则进度衰减，小队/详情界面暂停时不推进。祭坛、泉水和陷阱沿用原有交互，旧裂隙、事件和审判流程仍由远征阶段规则隔离。
- 按设计将远征敌人生命改为上一版本的五倍，普通/精英波次总数量及单位时间自然刷新量翻倍，波次时限和同时在场上限保留；BOSS 仍为周期末一只，生命同样五倍。原生存/联机模式不改这组数值。
- 验证：491 项完整 Node 测试通过，新增真实素材动画、半属性详情、计时宝箱、五倍生命/双倍刷新、显式编队空位、候补替换与合成槽位保持等回归。三语源码 PC/手机实际完成鼠标/触屏 Pointer 拖放、交换、移入候补、拖回空位、点击详情和战斗只读暂停；通过蓝色友军实际绘制的 Walk 源帧坐标变化验证行走，通过实际 Shoot 状态验证施法，并打开自然生成的计时宝箱、验证暂停不会推进进度。
- 标准构建三语 PC/手机重复验证编队、拖拽、弹窗详情、战斗入口、暂停/恢复及 320px/横屏布局；生产根入口与 `/en/` 保持无开发者模块、设置入口及 F2，浏览器错误为零。三语远征流程回归通过，中文 PC/手机使用隔离数据加速走过第 60 天，分别验证双倍结算和继续第四周期不消耗机会。依次执行标准构建、数据导出、Python 3.14 SEO，构建指纹 `a9a56c130a`；差异检查通过。
- 限制：小队仍仅用于当前单人远征，未新增联网战斗协议或账号字段。手机测试为浏览器触屏模拟，非全部真机保证；阶段收尾用隔离数据加速，不代表自然游玩平衡性验证。未部署生产服务、未操作真实玩家存档；8002 试玩继续使用独立本地数据库，稳定 `main` 不变。

### v0.43.0-alpha.2 — 2026-11-17

- 在 `codex/gameplay-next` 接入默认单人小队远征：出发前选择已拥有形态为队长，展示本局三个世代；队长保留原属性、装备和升级体系。成员从本局捕获或商店邀请即时获得，单一随机可学技能固定 1 级，等级跟随队长，敏捷/耐力各按最终值 50% 进入原结算曲线，独立自动攻击且不受队长手动瞄准或点击释放设置影响。
- 初始编队含队长 4 位，商店升级至 6 级可扩为 9 位；候补保留、箭头调整顺序和上阵成员。两个同种同阶队员两两合成，进化至一个合法下一阶段，最高 3 阶。成员带完整属性/蛋组/实际技能类型标签；按已确认方案提供首属性决定的支援特性，随等阶强化，倒下仍生效，候补不生效；标签羁绊奖励暂不实现。
- 全队沿队长历史路线蛇形跟随；敌人能索敌成员，接触、弹幕和预警均可伤害成员。队长死亡失败，队员倒下变灰、停火，阶段结束恢复生命和 PP；蓝色轮廓荧光区分友军。修复共用弹幕列表总以队长结算暴击、类型和击杀来源的问题，友方弹幕按各自 owner 结算。
- 日程每周期 21×7（起点加 20 天），起点第一行第四列，每次仅可进入下一行相邻列。普通日事件权重战斗/精英/商店/待设计为 10:2:5:5；待设计事件暂为休整。波次有限生成，全歼或到时结算，全歼额外奖励；精英波次含召唤物全部精英化。保留同属性波次规则，其他遭遇限本局世代。
- 每 20 天末整行 BOSS，第 60 天固定可击败的阿尔宙斯；BOSS 必须击败，不可等待超时胜利。周期生命/攻击基数分别 ×3/×1.8，并保证跨周期边界不回落。击败第 60 天阿尔宙斯授予现有难度奖牌及解锁下一难度；立即结算保留原每难度一次的双倍宝可梦币，其他战利品不翻倍；继续后进入第四周期、关闭本局即时领取窗口，不消耗尚未领取的永久机会。
- 独立局内金币用于邀请、购买、商店升级和刷新，不支出账号宝可梦币。商店至少一个邀请和一个道具位，随等级提高稀有度、商品槽位和编队；满级开放五星，商品边框按八项收藏个体值总和区分白/蓝/紫/橙/红。
- 自建服务新增 `q` 对局和兼容迁移 `runs.expedition`，共享客户端/服务端的进度与难度胜利规则，沿用幂等结算及每难度双倍收据。旧 `s` 对局仍保留 20 分钟规则；远征不写入旧生存得分/时间榜，但保留通关数量进度。新增三语公告、远征 UI 及规则文档，构建/SEO 对新样式同步版本指纹。
- 验证：485 项完整 Node 测试通过，新增日程边界、事件权重、周期成长、队员单技能与半敏捷/耐力、合成/标签、倒下支援、候补调序、生命差值、蛇形路径、个体值边框、真实伤害归属、阿尔宙斯胜利及隔离 HTTP 双倍收据等回归。源码三语 PC/手机实际完成邀请、扩编、调序、并行攻击、成员倒下恢复；中文实际逐日走过三周期，分别验证第 60 天立即双倍结算、继续进入第四周期且不消耗双倍机会。浏览器中周期收尾使用隔离测试数据加速，不能视为完整自然游玩平衡性结论。
- 正式构建中/英/西三语 PC/手机入口、世代预览、日程及横竖屏/320px 布局验证通过；生产配置下根入口与 `/en/` 均不加载开发模块、不显示调试设置且 F2 无效，浏览器错误为零。依次执行标准 build、数据导出及 Python 3.14 SEO，构建指纹 `ec88ac8c43`，两个正式入口均携带新样式指纹；差异检查通过。本地独立 8002 数据库外部备份后重启 alpha.2 服务，稳定 `main` 工作区保持干净。
- 限制：新小队当前仅单人；保留的旧联机路径不带小队。待设计事件暂为休整，标签暂不提供羁绊奖励。未提供战斗中关闭浏览器后的整局恢复；需要新前后端配套，不兼容将新前端直接连接稳定版旧服务。所有测试均使用隔离内存数据库，本地试玩使用独立端口和数据库；未部署生产服务或写入真实玩家存档。数值为首版可试玩基线，需继续实战调整。

### v0.43.0-alpha.1 — 2026-11-16

- 从已发布的 v0.42.0 建立玩法迭代分支 `codex/gameplay-next`，使用独立 worktree `D:\GuguFiles\AIWorkspace\PokeSurvivor-Next`；原目录与 `main` 保留稳定维护。
- 新增 [GAMEPLAY_NEXT.md](GAMEPLAY_NEXT.md)，明确分支用途、版本标签、后续推送流程与本地试玩隔离约定。
- 验证：新分支起点与 v0.42.0 一致；检查改动仅涉及上述开发文档，原稳定目录与分支保持不变；`git diff --check` 通过。
- 限制：本标签仅标记新维护线初始化，游戏运行时仍为 v0.42.0；未新增玩法、启动第二个试玩服务或部署生产。纯文档变更无需游戏构建、游戏内公告或玩法回归。

### v0.42.0 — 2026-11-16

- 卡包新增金币/库存十连，连续十轮三选一，每轮扣费并自动提供下一轮候选；保存轮次、稳定候选编号和当前已付费选择。刷新/中途离开可继续，卡池尾部不足十张时自动缩短，未开的轮次不预扣。
- 开包、选卡、道具池切换和名片装扮在本地即时执行，不等待服务器响应。操作立即写本机缓存，约 5 秒闲置合并上传，连续操作约 30 秒尝试一次；兼容普通同步与退出上传，一轮十连的开包/选择可只用一个 `/save` 请求。失败回执复用幂等编号，保留期间新增选择。
- SaveSync 新增卡包合并：等级/库存边界、已解决候选记录、多个已付费未选候选、局内新增库存与本机消耗同时保留；重复候选不重扣费用、不重发资源。多设备消耗最后一张有限卡时，合并超额领取并退还相应费用/库存，撤回超额资源奖励。抽卡结果信任本地，不重放服务端随机抽取，保留基本结构与库存范围检查。旧客户端调用的 `/packs/action` 兼容保留。
- `/health` 发布本地卡包同步能力，`/save` 使用显式 `localPacks` 协议标志。旧普通上传仍不能改写卡包；新前端遇旧服务时将卡包变更留本机，避免只扣金币却丢卡，后端升级后重试。
- 宝可梦百连合并为一个按钮，默认优先使用最多十张十连券，剩余次数用单抽券补齐；不足总券数不扣费。按钮显示实际组合费用，每十抽保底与五星累计保底保留。特性百连仍消耗宝石。
- 新增十连、库存十连、尾部不足十张、资源不足、刷新续抽、混券百连、并发最后库存退款、重复候选、断网立即选卡和单次合并请求等回归；更新旧浏览器脚本等待后台保存而非假定逐次同步。
- 验证：完整 `node --test tools/test_*.cjs` 471 项通过，随后 19 项卡包/同步专项复验通过；真实 HTTP 用例确认十连开包/选择合并为一次 `/save`，断网/丢回包/重登不重扣或丢后续候选。源码与正式构建中/英/西浏览器实际完成断网十连、刷新从第 4 次续选、后台落库精确扣 8000、单一百连按钮使用六张十连券加四十张单抽券，逐次 `/packs/action` 请求为零。初心者包旧动画、名片、道具池及局内成长回归通过；招式突破包两种构建/三语的 Z 装备、道具与六级成长通过。正式三语入口验证无开发者模块、设置入口和 F2 面板。按顺序执行 build、数据导出、Python 3.14 SEO；本地 8001 试玩库外部备份后更新服务，`git diff --check` 通过。
- 限制：新卡包流程需要新前后端配套；尚未部署生产服务，未操作真实玩家存档。删除浏览器本机数据仍会丢失未同步选择。本地随机与普通收益接受客户端记录，不是完整反作弊系统。

### v0.41.0 — 2026-11-16

- 修复普通存档一旦版本变化就永久进入 conflict、禁止后续上传的问题。新增共享 SaveSync 三方合并：未变字段保留远端、资源按本机增减量合并、收藏与个体值保留新增/更好值。普通数据保留结构/范围检查，不模拟验证每笔战斗收益；勋章、卡包、挂机游标等仍按服务端事务处理。
- 普通上传持久化唯一操作编号、基线和快照，服务端新增 save_operations 去重表。服务端已提交而回包丢失时重试同一编号，避免二次增减货币；上传期间追加的本机修改在回执后保留并另行提交。重登时可恢复不同版本的待上传副本；旧版没有基线的缓存仅能保守合并，无法精确重建历史丢失增减。
- 单人开局不等待联网握手，断网时也可继续开局/结算；使用稳定 run ID，补传 start 可幂等重试。对局记录不因另一局开始而作废；取消两分钟心跳过期、两小时上限和服务器秒差预算硬门槛，接受客户端游戏时长（结构上限七天）。迟到快照保留已收到的较新时间和计数，不回退/重复发奖。仍校验权限、调试标记及计数范围，分数公式仍在服务端计算，但不是完整服务器反作弊验证。
- 多局结算写入本机持久队列，兼容旧版单条待传记录，在线/重开页面/退避重试时补传；单条失败不阻塞后续结算。上传失败仅首次轻提示，不持续打断战斗；每局约 60 秒心跳与合并存档，本地提交即时缓存，结束时立即尝试上传。普通存档上传与排行榜结算分开，一项失败不会永久封锁另一项。
- 卡包、孵蛋和礼物等共享交易若遇存档版本竞争，自动重读合并并有限重试，更新基线后再计算奖励差额，避免把其他设备收益再加一次。保留服务器事务、购买费用与库存权限控制。
- 同账号多个社交 WebSocket 共存，新连接不再以“另一设备登录”关闭旧连接。主连接负责组队信令，关闭后自动转交；注销仅关闭对应会话，封禁/恢复账号关闭全部相关连接。健康 P2P 通道不因短时信令重连而主动销毁，战斗房间保留较长恢复窗口，防止长局被无关社交连接中断。
- 新增隔离恢复回归：保存成功后丢回包、追加修改、多设备资源/收藏合并、不同版本重登、断网开局、多局补传、六小时断联、两小时以上对局、迟到快照、重复社交连接与共享卡包竞争。中/英/西语实际浏览器完成两局离线结算与恢复，精确核对金币和回执数量；正式构建验证抽卡、卡包与速度权限不回退。
- 验证：完整 `node --test tools/test_*.cjs` 460 项通过，包括 8 项新增真实 HTTP/客户端恢复用例；中/英/西源码浏览器完成两局离线开局/结算、联网补传及精确钱包核对，两个页面保持登录。标准构建中/英/西完成卡包、两类百连抽和速度权限；四人真实 WebRTC、断线重连、并行技能及双人正式构建通过，战斗中转为零。正式三语入口无开发者模块、F2/设置入口。按顺序完成 build、数据导出与 Python 3.14 SEO 生成，`git diff --check` 通过；本地 8001 预览库先在仓库外备份后更新 Node 服务，未触碰生产服务。
- 限制：未部署生产服务或读取真实玩家存档；本地预览库在仓库外备份后重启。升级必须同时发布网页和 Node 服务并重启以创建去重表，不需删除数据库。尚未结算的战斗不支持关闭浏览器后恢复战场；清理浏览器数据会丢失尚未补传的本机副本。新数据可恢复不代表能够追溯还原旧版已丢失的战果。

### v0.40.0 — 2026-11-16

- 敌人每轮阵型独立有 50% 概率采用同属性波次，从当前阶段可用属性中等概率选择一种，该波次普通刷新 85% 选取该属性、15% 选取其他属性。流式刷新沿用当前波次，潮涌重新成波；特殊事件属性群聚优先，BOSS、总数量、低难度方向及远程占比规则保留。
- 普通抽卡与特性抽卡支持 100 连；普通可花 100 单抽券或 10 张十连券，特性消耗 100 宝石。每十抽独立保留至少四星保证，五星保底连续累计。百连滚轮展示十份高稀有奖励，随后完整展示全部 100 份。
- 正常对局游戏时长严格超过 180 秒，结算时按游戏秒 ×6 加速玩家正在参与的自有/好友孵蛋；蛋中途开始只计对局重叠部分，最多加速至完成，不储存剩余时长。共享蛋计时统一更新，通知双方；结算重试不会重复加速。
- 普通 BOSS 10%、裂缝 BOSS 20% 独立机会获得一包，初心者/招式突破比例 75%/25%。自建账号由服务端随机并按累计击败计数幂等记账，心跳或结算收取；非服务端试玩沿用本地随机。卡包页增加库存开包按钮，仅消耗库存，候选跨刷新保留。卡池集齐时保留未开库存，暂不可开启。
- 结算独立展示本局抽奖券、特性宝石、Mega 石（含重复）、卡包及孵蛋加速；金币与捕获结果保留原有栏目。服务端延迟回执更新当前结算，旧对局回执不覆盖新对局。
- 初心者包新增 1.5×/2×、招式突破包新增 3× 永久账号权限；两包分别 139/544 张实体卡。设置及 V 键仅选择已解锁速度，设备记住偏好，每局重检权限，已有偏好不赠送权限。联机房主决定速度，服务端按房主权限和分段实际时长核算，队友无需各自持有。1.5× 使用分数时步，菜单、结算及精灵展示按实时时间动画。
- 画面设置新增默认关闭的敌方弹幕/攻击预警红色统一开关，绘制时替换调色板，保留攻击属性、命中与联机数据；友方普通和 Z 特效不改色。手机顶部栏允许换行，卡包滚动区域限制在视口内。
- 玩家受到实际攻击时增加约 35ms 的实时时间停顿和轻微震屏；环境/天气持续损伤不触发停顿，无敌、闪避或免疫不触发。单人暂停模拟，联机只保留本地画面、继续模拟与联网。生命低于 50% 出现覆盖四侧的红色脉动，强度随血量下降增加，恢复后解除；减少晃动与闪光关闭停顿、减弱震屏并改为淡色静态边缘。
- 服务端新增 runs.run_rewards / speed_owner 字段，通过兼容迁移保留旧记录；卡包库存与速度权限不能通过普通存档上传伪造。测试使用隔离内存数据库；未操作线上账号或部署生产服务。
- 验证：完整 `node --test tools/test_*.cjs` 452 项通过（包括特性、抽卡、服务器、P2P、倍速与受击反馈）；隔离 Edge 源码及标准构建中/英/西语完成库存开包、百连抽两类、速度设置、手机布局；源码实际受击/结算验证。`qa_p2p_browser.cjs` 四人 WebRTC、分片重组、重连及并行环绕通过，`qa_release_mode.cjs` 标准中/英/西入口无开发者模块、F2/设置入口。按顺序完成构建、数据导出与 Python 3.14 SEO 生成；本地 8001 试玩库先外部备份后重启新服务。
- 限制：浏览器联机仅验证本机隔离客户端，不能视为公网 NAT 或服务器容量结论。孵蛋中途开始且对局多次变速时，重叠部分按该局平均游戏速度折算。现有游戏客户端上报的击败计数使用既有单调与上限检查，未新增完整服务器战斗模拟。

### v0.39.0 — 2026-11-16

- 所有已学习技能槽并行运行，选中槽为主要槽，联合槽内所有招式共享主要身份；其余槽为次要槽。主要技能使用完整敏捷/耐力，次要技能使用最终属性值的一半后分别经过原冷却/PP曲线，不直接将冷却翻倍或恢复速度减半，伤害、技能等级、PP上限及其他增益保持各自规则。主要组优先结算共享临时PP与下一次施放类道具。
- 所有槽冷却持续推进。选主槽只改变主次身份，保留计时与已有环绕物，移除旧换槽35%冷却跳变；普通攻击动画优先展示主要招式。默认始终释放全部槽；切换释放按槽独立开关，默认开启，切到暂停槽会开启，点击当前主槽只暂停该槽；点击释放可为多个槽独立排队，并保留其他环绕招式当前持续周期。Z选择/吟唱依旧独占普通施放流程。
- PP按各技能释放/暂停状态使用70%/150%倍率及精神力加成，主次角色与释放状态切换均保留1秒恢复惯性。例：最终耐力200，主要基础4PP/s、次要按100耐力基础3PP/s；都处于释放状态时分别为2.8与2.1PP/s。敏捷160时主要CD×0.6、次要80敏捷CD×1。技能栏主/副标记、设置说明及背包各技能结算属性/冷却同步更新，手机采用短标记防止重叠。
- P2P状态末尾增加有界的存活环绕招式列表，记录ID、等级、进化状态和实际再次命中间隔；接收端检查目录类型、重复、等级及有限间隔后同步，兼容缺省字段的旧单环绕快照。队友主槽换成普通技能、暂停/耗尽其中一个环绕时，其他环绕仍持续显示，远端不消耗本地PP。网络沿用P2P直连，无新增服务器战斗中转或存档字段迁移。
- 验证：439项完整自动测试通过，包括主次曲线、并行多槽/联合槽、独立开关与点击队列、PP惯性、环绕保留及快照校验；原“未选技能冻结”预期改为新规则，精神力对主动暂停招式的PP加成仍单独验证，位移保护测试保留真实目标距离以覆盖并行位移。隔离内存数据库的源码与标准构建完成中英西PC/手机网页实测：通过实际升级选项学会第二招，校验背包主次属性1:0.5、点击更换主槽；源码同时运行四招（含两种环绕），检查各自PP消耗及显示，复查横竖屏和320px布局。
- 四人隔离浏览器WebRTC实测每人同时运行两个环绕，队友见到全部效果，并验证单槽暂停/恢复的同步；分片、升级、重连、房主退出和无服务器战斗中转通过，标准构建两人联机及生产开发者模式隔离回归通过。本机P2P验证不代表公网NAT成功率，手机测试使用浏览器触屏模拟。未操作生产账户或部署服务。
- 标准构建指纹 `adc0ae0807`，106脚本、52道具数据导出、Python3.14 SEO及差异检查通过，新增三语公告并同步版本元信息。本地试玩可直接刷新静态资源，账号服务规则无需重启。

### v0.38.0 — 2026-11-16

- 设置/操作加入设备本地的手动索敌开关，默认关闭。开启后WASD移动、方向键瞄准，支持对角方向；松开瞄准保留最后角度，移动不覆盖攻击朝向，角色朝向及浅蓝指示线跟随瞄准。关闭后完整沿用原自动索敌和方向键移动规则。输入框内不读取瞄准键，关闭设置清除隐藏表单焦点。
- 手动模式的普通定向攻击可对空释放并正常消耗PP；连锁首目标从所指方向前方寻找，陨石选择前方目标或落向前方。方向性Z招式记录手动发射角度，连锁Z首目标跟随发射方向；环绕、持续区域、追踪等技能保留自身机制。联机继续使用既有朝向/施放角度字段，观察者的连锁首段按收到角度选择，避免转向背后；未新增网络消息、战斗中转或权限变更。
- 触摸控制拆分移动与瞄准两个独立指针，左侧保留浮动移动杆，右侧固定瞄准杆；默认自动模式右侧显示自动标识，不接管攻击方向。整合Pointer事件和Touch后备路径，按钮双事件去重；抬指/取消/失焦/尺寸变化及切换操作模式清理相应状态，非战斗和阿尔宙斯演出不展示轮盘。
- 手机四个技能槽排列在右侧轮盘左边，携带道具位于上方；主动道具、Mega及Z共用同一位置。未学习槽显示序号，保留已学习技能的PP、CD、联合技能和Z蓄力反馈。按钮和触摸命中区域来自同一布局，适配320px窄屏、横屏及安全区域，PC技能栏位置保留。
- 验证：433项完整自动测试通过，新增键盘分离、方向保留、自动模式回归、对空施放PP、前方连锁、触摸向量、Z发射角度和远端连锁方向检查。隔离内存数据库的源码及标准构建中英西桌面/手机网页实测开关默认值和保存、PC移动与瞄准、双指移动/瞄准与第三指换技能/用道具、独立抬指和90秒道具冷却；检查390×844、844×390和320×568布局及PP不重叠，人工检查截图。正式构建的设置/F2回归通过。
- 标准构建指纹 `8a6234034a`，106脚本、52道具数据导出、Python3.14 SEO及差异检查通过。同步设置“关于”版本号和三语公告。测试为桌面浏览器触摸模拟，不替代Android/iOS真机验证；未改玩家存档、部署站点或操作生产服务。本地试玩读取新静态文件即可，不需要重启账号服务。

### v0.37.1 — 2026-11-16

- Z使用权限卡增加整条进化链的宝可梦形象与本地化名字，覆盖抽取候选、领取回执和卡包目录；包含所有分支、单物种家族以及未拥有成员，范围与实际Z权限的进化链判定一致，不展示为错误的线性进化关系。复用现有SpriteCollab素材和菜单动画/可见性管理，无新增外部素材。
- 卡包目录支持按任意家族成员的本地化名称检索权限卡，例如搜索喷火龙能找到小火龙家族，搜索仙子伊布能找到伊布家族。保留目录延迟加载和每页30张，形象使用自适应网格，窄屏自动换行并保留全部成员；名称可见且适配辅助读取。
- 验证：93项特性/抽卡相关测试通过；隔离数据库源码及标准构建中英西网页验证小火龙三阶段、伊布九成员分支、拉鲁拉丝双分支和梦幻单物种家族，检查实际画布有图像、成员名搜索、候选/回执均显示形象，以及320px窄屏无水平溢出。人工检查普通进化链与伊布窄屏截图。沿用新卡包扣费、装备、道具开关及成长流程回归。
- 标准构建指纹 `530dd33a5d`，105脚本、52道具数据导出、Python3.14 SEO及差异检查通过；正式构建仍排除开发者模块，本地源码保留F2。本次仅调整展示和版本元信息，无权限/库存迁移及服务端玩法变更；本地试玩直接读取更新后的静态资源，未操作生产服务或账号。

### v0.37.0 — 2026-11-16

- 新增招式突破卡包，每抽2700金币，沿用有限库存三选一；初心者包保持800金币。新包含509条进化链的Z使用权限、四类技能成长各6张和10件BOSS道具解锁卡，共543张实体卡。获得任意途径Z权限后自动剔除待抽卡，覆盖分支和未来获得的同链物种；付费候选失效时替换有效卡，全部失效退款，刷新不重复收费。两包分别统计库存，共用单个持久化待选交易。
- PP上限每级+1、基础敏捷及耐力每级+5%、PP留存率每级+3个百分点，均全账号生效；留存概率与专精相加并限制在100%。旧敏捷卡已取得收益精确折为新等级加差额，未领取卡从初心者包移出；已付费旧候选可继续领取，旧商店退款不重复执行。迁移与领取由服务端权威保存，普通存档上传不能改写库存；领Z卡后客户端立即合并权限以供装备，旧设备保存不能删除权限。
- 新道具：逃脱按键、红牌、客房服务、爽喉喷雾、打空保险、大根茎、紧绑束带、大地膜、白色香草、充电电池；围绕触发式保护、技能就绪、槽位切换、过量治疗、PP代付等交互，加入普通BOSS及裂缝BOSS奖励箱，解锁前/关闭时不进入池，普通自动战利品不包含它们。实际规则、叠加限制和迁移例子见 [CARD_PACKS.md](CARD_PACKS.md)。复用现有图标，保留原署名。
- 卡包页面新增第二包入口、类型标签和搜索/分页目录；全员成长增加四类六级进度，道具池可管理35件解锁道具。目录延迟渲染，每页30张，保留开包/选卡动画和收藏管理层级。中英西文案及改版公告已补齐。
- 联机特殊道具快照由固定32种上限改为按52件实际目录限长，仍校验ID及数量；减速命中回复PP沿用现有权威、可去重的奖励回执，未新增战斗中转或协议类型。
- 验证：427项完整自动测试通过，覆盖存档退款/精确迁移、并发扣费、两包有限耗尽、已有权限剔除、付费候选替换/退款、10件道具真实伤害/PP/槽位交互、跨设备权限保留及联机库存；其中包括特性、服务器和P2P必需测试。隔离内存数据库的源码及标准构建中英西网页实测新包2700扣费、三类卡标签、搜索、领取Z后立即装备、道具开关、六级成长和320px布局；源码实际开局验证PP上限、敏捷、留存和白色香草。初心者包三语回归覆盖扣费、重载续选、动画、主题、额外开局等级及成长。
- 四人隔离浏览器P2P实测连接、帧分片、升级选择、重连、房主退出与无战斗中转通过；仅代表本机网络，不等于公网NAT成功率或服务器容量。正式构建继续排除开发者模块，源码本地保留F2；生产模式页面/F2回归通过。一次并行网页检查登录等待超时，加入无敏感信息诊断后独立重跑三语流程通过，未复现。
- 标准构建指纹 `b2890ea29c`，105脚本、52道具数据导出、Python3.14 SEO及依赖安装通过。备份隔离试玩库至仓库外后重启本地8001预览；未部署站点或修改生产账户/数据库。

### v0.36.1 — 2026-11-15

- 抽卡与管理分层：主页面展示初心者包与开包／选卡流程，独立入口进入二级收藏管理，内部再分全员成长／道具池／名片；保留返回卡包与返回主菜单，修改招式屏蔽／槽位后仍停留在收藏管理并保留所选宝可梦。卡片加入属性成长／道具解锁／资源补给／名片装扮色签及用途说明，覆盖候选、卡包目录、收藏和领取回执。
- 加入开包摇晃、逐张翻牌、选中高亮与收牌、未选退回及领取成功展示。等待提交与动画期间禁用重复操作，服务器持久化及事务规则不变；未选择时重载不重新收费／抽牌。降低动态效果和减少闪烁设置使用简化动画，状态提示支持读屏。
- 原 Repertorio（开局技能储备）调整为开局额外等级：每级开局 +1 等级，排入正常升级奖励，只直接学会初始招式。stat:moves 编号、已取得卡牌和一张库存沿用，不重置／重复发卡。组队按既有共享等级规则采用房主的开局等级，并同步全队升级选择。
- 验证：415 项自动测试通过，旧开局额外技能预期更新为额外等级。隔离内存数据库的源码中英西网页验证类型标签、主次导航、开包与翻牌的实际 CSS 动画、收牌状态与回执、费用及库存、重载续选、主题与道具管理、320px 窄屏；开局确认为等级 2、一个初始招式，并完成一次正常升级选择后继续游戏。标准构建同样进行中英西实测，保持无开发者模块。
- 构建指纹 `a3ed127a22`，构建、42 道具数据导出、Python 3.14 SEO、依赖安装及差异检查通过。更新中英西公告、技术记录和 [CARD_PACKS.md](CARD_PACKS.md)。本地源码保留 F2，正式构建及生产访问限制保留。测试使用隔离账号／数据库；未部署或写入生产服务。

### v0.36.0 — 2026-11-15

- 基于本地最新 v0.35.3 实现有限卡包，主菜单“游戏卡包”替换逐进化链强化商店，旧直接购买接口禁用。保留原属性换算函数，属性卡收入改为全账号共享，现有及未来宝可梦均受益。招式偏好与屏蔽配置迁到全员成长页，不再显示旧购买控件。
- 首包“初心者包”共 145 张实体／50 种卡：13 类旧强化按原上限各提供一张／级，共 90 张；25 张原作道具权限；100 张单抽券的奖励卡 10 张、20 枚特性宝石的奖励卡 10 张；10 张名片主题。每次 800 金币按剩余实体卡加权翻开最多三张，仅领取一张消耗库存，另两张退回；可出现不同实体但同类型，末尾不足三张时按余量显示。无重置或免费换牌。
- 按用户最后确认，旧强化金币退还、等级全部清零。首次迁移依保存等级及旧逐级价格累计退款，收藏、IV、道具、成绩、偏好保留；使用独立版本标记防重复退款。超过钱包上限的退款保留待退额度。历史无交易账本，退款依据现存强化记录，无法重建更早已丢失的购买历史；不将旧等级转换为新卡。
- 25 种新道具包含 18 种属性伤害增强，以及焦点镜、对焦镜、博识眼镜、力量头带、防尘护目镜、节拍器、光之黏土；实际接入伤害类型、暴击、冷却、环境承伤与增益时长。解锁默认开启，可单独关闭未来掉落；原有 17 种基础道具保留。房主奖励含本机未解锁道具时改用自身可用池，直接收到未解锁普通物品时回退到基础物品，避免绕过权限。头像名片主题各一张，在公开资料展示白名单内的主题色／背景／徽记，保留角色预设说明。
- 服务端保存有限库存、未选三张、序号和权限，扣费／领取／开关／装扮走事务及存档版本校验。普通存档提交不能重写卡牌权限；并发重复请求不重复扣费／领奖。刷新重载继续相同待选，网络回复更新保留无关的本机编辑。游客／旧本地账户可本地使用，跨设备权威状态以自建账号服务为准；沿用已有币值存档边界，不宣称全面战斗反作弊。
- 验证：415 项自动测试通过，包含特性、服务器、有限卡包耗尽、准确退款及上限待退、剩余卡退回、资源总额、伪造进度拒绝、并发扣费／重复领取和道具匹配效果。隔离内存数据库、独立账号的源码／正式构建中英西六组真实网页验证三次收费、重载续选、权限开关、主题公开展示、最后卡牌耗尽、320px 布局和实际开局全员属性成长；页面异常为零。
- 标准构建指纹 `1f99e12a97`，继续排除开发者模块与设置入口；生产源码／调试模块访问限制保留，未使用 --expose。构建、42 种道具数据导出、Python 3.14 SEO、依赖安装与差异检查通过。公告补齐中英西及一段“大肥鱼の碎碎念”。物品身份参考 PokeAPI 原始目录，本作效果自主设计，完整卡包与 25 项道具数值见 [CARD_PACKS.md](CARD_PACKS.md)。所有测试使用隔离数据；本地 8001 试玩使用独立的 tools/cache/preview-v0.36.0.sqlite，不连接玩家真实存档。未连接或部署生产服务器。


### v0.35.3 — 2026-11-14

- 在 v0.35.2 基础上将生产开发者模式移除：标准 JS 构建排除 `js/ui/developer.js`，主入口和英文入口均删除开发者设置标签。启动及设置兼容缺少调试模块，旧浏览器开发者偏好不会启用调试、无敌或 F2 面板。本地源码仍保留调试模块。
- 配置 PUBLIC_ORIGIN 或 NODE_ENV=production 的服务对调试页面及模块的规范化路径返回 404；正常网页、资源、账号和存档逻辑保留。发布约束写入 AGENTS.md 和 SELF_HOSTING.md，后续部署沿用。
- 验证：全量回归中既有 406 项通过，新增生产／本地资源隔离两项在修正英文 SEO 入口后重跑通过。独立内存库网页检查主入口与英文入口的三语界面、旧调试偏好、设置入口、F2 与正常战斗。标准构建、数据导出、Python 3.14 SEO 和差异检查通过，构建指纹 `a7553abf55`。生产部署记录单独保存于私有运维目录，升级前保留数据库快照与旧版本。
- 限制：移除开发者工具不等于服务器权威战斗或阻止第三方修改客户端；已下载的历史客户端不受追溯修改。

### v0.35.2 — 2026-11-03

- 在游戏内支持页、主菜单左下角与西／英静态支持页显示游戏交流群号 `1130271119`。结算时以 15% 概率在大肥鱼碎碎念下方显示群号；使用共享群号配置，未邀请成功时保留原结算内容。补齐英文／简中文案与本版公告。
- 验证：群号及结算概率边界单测、源码／正式构建中英西网页验证覆盖主菜单显示、支持页显示、结算显示／隐藏和窄屏布局。构建、数据导出、Python 3.14 SEO、自动测试及差异检查通过，检查推送远端分支与标签一致。未修改存档、排行榜、账号或联机数据，未部署公网服务。

### v0.35.1 — 2026-11-02

- 公告收尾与每次结算栏目统一为「大肥鱼の碎碎念」，重写全部 64 句结算台词及 40 篇既有改版收尾，并增加本版公告。角色自述改为海边／开发室的鲸鱼娘小助手，固定开发者及玩家称呼，轮换使用睡眠、饮食、鲸尾、日常衣物、海边收藏、手账和照顾伙伴等意象；三语团队介绍、角色简介及称号同步，不再在玩家自述中介绍技术身份。客观共同开发署名、原作者与素材署名保留。
- 结算抽取改为每类独立的洗牌袋，同类八句全部出现后才进入下一轮，跨轮次也不连续重复，不增加存档字段。结局分类、胜利后倒下判定、奖励与排行榜不变。角色档案内容通过可信目录即时展示，不重建账号、不改已有战绩或玩家存档。后续角色用语及形象维护规则更新至 `AGENTS.md` 与 [EDITORIAL_AND_CHARACTER.md](EDITORIAL_AND_CHARACTER.md)。
- 验证：405 项自动测试全部通过，新增覆盖分类内完整轮换、跨轮次边界、角色称呼与意象，原有账号、角色标记及结算回归保留。隔离内存数据库与临时账号完成源码／正式构建中英西六组网页验证，检查新栏目名、41 篇改版收尾、鲸鱼娘简介、八类结算、真实开始／结束、320px 窄屏与原作者赞助链接，页面异常为零；中文桌面、手机结算及角色档案截图已检查。额外源页面视觉检查等待瞬时成就提示消失后截图。
- 标准构建、数据导出、Python 3.14 SEO 与差异检查通过，构建指纹 `3766631a97`。逐项核对所有既有公告日期、标题与功能正文未变，原作者七篇公告源码尾部保持完全一致。服务与设置版本同步至 0.35.1，本地 8001 试玩重启并检查首页、资源指纹及健康接口。未部署公网服务、未写入账号库、未修改存档结构或联机传输；测试均使用隔离数据库。

### v0.35.0 — 2026-11-02

- 结算界面在标题与统计之间新增固定显示的角色对话卡片，预设 64 句，分为八类结局，支持中文／英语／西语。依据已有结算数据选择上下文，同一分类在会话内不连续重复；通关后倒下仍按已完成目标的继续挑战处理，不推断未知击败者、不改奖励和成绩。文本通过 `textContent` 写入，与原作者赞助提示的显示频率和关闭操作独立。
- 游戏内 40 篇改版公告加入逐篇不同的角色收尾，历史改版中文标题与正文调整为易读表达，保留日期、版本及功能事实；原作者七篇公告源码保持不变。新增共同开发身份说明与角色档案入口。项目身份、后续公告维护边界及技术记录的客观写作要求持久化至 `AGENTS.md`，维护规则见 [EDITORIAL_AND_CHARACTER.md](EDITORIAL_AND_CHARACTER.md)。
- 新增开发角色目录与指定数据库创建工具 `server/seed-developer-character.cjs`。资料明确标记为预设展示：64 场、18 只完整八星奖牌、最高 32 分 18 秒、最高分 251250、最高等级 86。账号使用随机安全凭据，无管理权限、无预置会话；创建幂等、冲突时停止，不向真实对局或排行榜表插入虚构记录。档案 API 仅对可信审计标记的预设角色使用展示成绩回退。
- 验证：403 项自动测试全过，覆盖三语公告／64 句对话、八类结局、HTML 安全、旧通关结算兼容、幂等账号创建、名称冲突、档案接口和无排行榜插入。独立内存数据库与临时测试账号完成源码及正式构建的中英西六组真实网页验证，覆盖公告、动态伙伴、角色预置标记、真实开始／结束、320px 窄屏结算及原作者赞助链接；源码额外验证八类结局、连续不重复及关闭赞助提示后对话保留，页面异常为零。已查看中文桌面与手机截图。
- 标准构建、数据导出、Python 3.14 SEO 与差异检查通过，构建指纹 `2534fd116a`，设置及服务包版本同步至 0.35.0。本地 8001 试玩启动并核对 HTTP 200、健康接口、结算卡片及资源指纹。创建本地角色前已在网页目录之外备份试玩数据库，并核对其他账号／存档及全部实战排行榜／对局表内容未变；账号与备份均未提交 Git。
- 限制：角色账号用于公开档案展示，不提供共享登录凭据；本次仅对明确的本地试玩库创建角色，未部署或修改公网数据库。公网服务需由维护者指定数据库并单独执行创建命令。玩法、联机传输、玩家真实成绩及存档结构未变。

### v0.34.1 — 2026-10-31

- 全部十四类 Z 招式在整槽最后一招释放完成、99.9% 移动限制解除后，统一追加 1.8 游戏秒无敌。此时可正常移动、切换及释放普通技能，Z 石仍同时进入原有 5 秒冷却；保护不被后续普通动作打断，也不逐帧刷新。冲刺原有单独落地 2 秒保护统一为本规则，融合槽的短冲刺不会提前消耗结束保护。
- 取消选招、死亡中止不额外触发结束保护。独立 Z 保护计时不覆盖原有受击／普通位移无敌，不修改技能伤害、范围、PP、充能或 P2P 传输。暂停停止倒计时，双倍速沿用游戏秒；中英西公告、设置及服务包版本更新为 0.34.1，规则同步到 [Z_MOVES.md](Z_MOVES.md)。
- 验证：394 项自动测试全过；十四类回归覆盖释放期间及结束后无敌、1.8 秒严格截止、恢复移动、融合最后一招、取消／死亡以及与常规无敌独立计时。独立内存数据库及临时账号的源码网页逐一实测十四类 Z 的结束保护、解除移动限制、背包暂停保留保护和到期后正常受伤；正式构建六类 Z 经 F2／Z／1 流程确认施放及冷却正常，页面异常为零。构建、数据导出、Python 3.14 SEO 和差异检查完成，构建指纹 `dce25b02d4`。
- 本地 8001 试玩重启为 0.34.1，重启前在网页目录外对已有试玩数据库作只读备份；首页 HTTP 200、构建指纹及健康接口版本核对通过。本次未部署生产服务，功能验证不操作玩家真实存档。

### v0.34.0 — 2026-10-31

- 加入按账号、难度保存的隐藏失败保护：短于十分钟的连续失败从第三局开始递增加点，每次增加 `5×(连败数−2)`，最多 100 点；达到 600 秒增益立即结束，严格超过 720 秒立即清空该难度记录。全部阈值按游戏顶部生存读数计算，双倍速随游戏时间推进，暂停不计时。十至十二分钟失败／主动结束会中断连败但保留系数，调试局不积累或清除，掉线不自动算失败。
- 本局冻结系数并在前十分钟提供最多经验 +30%、首领箱 Boss 道具相对概率 +80%、10% 无视致命伤害。忽略整次致命伤害，不消耗结实／气势披带，不触发此次首领吸血。普通与裂缝箱仍保留原池差异、三张不重复及网络回执去重；联机接收者使用个人系数，不更改 P2P 传输。没有新增玩家界面提示或数值，公告只描述旅途体验调整，中英西均更新。详细规则见 [FAILURE_PROTECTION.md](FAILURE_PROTECTION.md)。
- 保护记录纳入旧档默认值、校验和按记录版本合并，较新清除记录不会被旧点数恢复。自建账号由已验证对局心跳／结算更新，`/save` 不接受客户端伪造保护点数，结束与跨十二分钟清除均按对局编号去重；不增加数据库表。
- 验证：392 项自动测试全过，包含 18 项新增保护／对局／服务器回归；隔离内存数据库与临时账号的真实网页确认三次短局死亡累积、后续经验、致命伤忽略、Boss 三选一、暂停、双倍速、十分钟截止、十二分钟清除与重载保留。正式构建中英西三组背包／E 暂停／手机布局／专精共享刷新及领取详情回归通过，页面异常为零；构建、数据导出、Python 3.14 SEO 与差异检查通过，构建指纹 `56805045e1`。
- 本地 8001 试玩已重启至 0.34.0，启动前在网页目录之外对原试玩数据库作只读备份，首页 HTTP 200、版本指纹及健康接口核对通过。功能验证只使用隔离内存数据库及临时账号；本次不部署生产服务，不操作玩家真实存档，不修改联机传输。

### v0.33.0 — 2026-10-31

- 剑舞、龙之舞、高速移动按当前形态、个体值折算后的基础双攻／速度增加固定比例，与局外强化及果子在自然属性区间加算，不再以成长后的属性叠乘；通用攻击增幅、特性及伤害区间仍保留。变硬改为按基础物防、特防提供加成，不再增加额外减伤；环境、纯粹伤害与其他减伤规则不变。进化后的基础数值、Mega 有效层数、恒净之躯时长、专精威力、共用攻击池及 PP／CD 保留。
- 水流环每层每秒恢复当下已损失生命的 1.6%，沿用升级阶梯，1级叠满 6.4%、5级叠满 18.816%。满血不额外回复，生命上升后回复速率随之下降；与既有固定回复连续积分，避免帧率造成收益差异，不复活倒下宝可梦。数值设计及公式见 [BASE_STAT_BUFFS.md](BASE_STAT_BUFFS.md)。
- 背包技能贡献改为基础数值 × 当前技能比例，双防技能贡献与实际承伤除数同步。招式详情显示基础属性／已损失生命的百分比；属性技能不显示无意义的零伤害倍率或弹丸数量。新增与调整文案补齐简中／英语／西语，设置与服务包版本同步到 0.33.0。无存档结构或联机传输变更，未修改玩家数据与生产服务。
- 验证：374 项自动测试全过，新增 13 项基础属性技能／回血／进化／Mega／专精／帧率／背包与语言回归。隔离内存数据库的中英西三组真实网页验证实际施放叠层、PP、双防、按已损失生命回血、切换后持续回复、背包技能分解、百分比详情和 320px 窄屏；源码与正式构建六组背包／暂停／专精回归全过，页面异常为零。标准构建、数据导出、Python 3.14 SEO 及差异检查通过，构建指纹 `6eba83d26a`。
- 本地 8001 试玩服务已启动，启动前对已有试玩数据库在网页目录之外作只读备份；首页 HTTP 200、页面资源与版本指纹核对一致。功能测试仅使用独立内存库与临时账号；本次未部署公网服务，联机传输及存档协议不变。

### v0.32.1 — 2026-10-31

- 在主界面 PokéSurvivor 标题旁增加“GG版”像素边框标识，中英西界面保持同一版本名称；原作者署名与支持链接保留。标题随窄屏缩小，标识可换行，不挤出手机视口。
- 基于已有 v0.32.0 发布补丁，不移动或重写原标签。没有修改玩法、账号、存档结构或联机规则。
- 验证：361 项自动测试通过；隔离内存库游客流程检查源码与正式构建的中英西主界面、桌面与 320px 手机布局，标题与标识边界及页面异常检查通过。手机竖屏为顶部按钮预留间距。构建、数据导出、Python 3.14 SEO 和差异检查完成。构建指纹 `34aa67942d`；生产部署先保留数据库快照与旧版目录，实际部署结果单独记录于私有运维日志。

### v0.32.0 — 2026-10-30

- 敏捷改为经过 `(0,2.2)、(80,1)、(160,0.6)、(200,0.5)、(1280,0.25)` 的单调三次 Hermite 冷却曲线，1280 以上保持 ×0.25。仍是普通招式的独立乘区，Z 不受敏捷影响。讲究头带从所有奖励池、伤害加成、未使用 PP 停回规则与远端库存白名单移除，不删除既有账号数据。
- 加入左侧像素背包按钮与 E 快捷键：单人暂停，联机只查看而不暂停队友。显示伙伴、八项属性的基础／局外／果子／技能／其他分解及实际攻击倍率、双防承伤除数、移速、CD／冷却速度与 PP 回复；右侧展示全部招式、PP、悬停／展开详情、单一携带道具和可叠加特殊道具。桌面双栏、窄屏滚动，保留展开内容，防止实时更新打断悬停；原 E 换槽由 Tab 接替，控制说明补齐。
- Boss 道具“专精学习机”立即兑换待用机会，没有满级招式时保留；符合时先选招式，再三选一。每招式最多五次，超武进化保留；每张 7% 宝藏／93% 普通，13 个唯一宝藏与 8 个可重复普通专精，排除不适用类型与已获得唯一项。R 与升级共享本局刷新余额；选定招式后刷新不会返回重选。满额暂留机会，不丢失或强制无效选择。
- 实现伤害、范围／子弹大小、弹丸／穿透、CD、PP 上限／节约／双倍费用、独立暴击区间、位移落点震荡、吸血、PP 反馈、四种异常、双重施放与半 CD 免费余响。双重预付两次费用，不足时不先打半次；穿墙额外费用不足时保留骰值，不逐帧刷便宜费用。环绕副本独立到期，追加释放不递归；短 CD 位移保护使用含专精的实际 CD。穿墙保留裂缝和阿尔宙斯外墙；炮台／轨迹／地雷按招式与主／追加施放分别限制数量，追加轨迹不被站立防重复逻辑吞掉；环绕副本以小角度错开。普通冰冻停止移动／攻击／接触，Boss 转减速，副本计时与冻结后击败掉落正常。强行抑制命中附加效果。
- 专精不修改全局招式定义、不写入局外存档。Z 保留单次长吟唱与既有充能／PP 豁免，继承威力／范围／暴击／命中附加，不复制整段 Z 吟唱。P2P 状态追加有界专精快照、环绕副本信息和房主确认的吸血／PP 去重回执，观察端不额外伤害；同帧先应用状态再重放。开发面板新增技能满级与领取学习机，沿用单人调试及排行榜排除规则。
- 验证：361 项自动测试全过，含特性、PP、首领箱、专精 17 项场景、P2P、隔离账号／存档／排行榜测试。源码与正式构建中英西六组浏览器验证背包、E／Esc、单人暂停、属性分解、320px 窄屏、悬停详情、学习机保留／满级触发、共享 R、领取后的详情；正式构建经设置启用开发面板、技能满级／领取学习机完成真实选择，页面异常为零。四浏览器确认背包不暂停队伍、专精选择暂停及结束后全队恢复、专精范围在所有观察端一致、房主确认吸血与 PP 返回施放者，首领箱去重、进化／Mega／Z／充能回归通过；P2P 源码四人与构建二人检查通过，服务器战斗中转为零。
- 构建、导出、Python 3.14 SEO、`npm --prefix server ci` 与差异检查通过，构建指纹 `4e65e6fb70`；同步更新中英西公告、属性公式、道具说明及 [SPECIALIZATION_AND_BAG.md](SPECIALIZATION_AND_BAG.md)。本地试玩数据库重启前在网页目录之外只读备份，8001 已重启至 v0.32.0 并核对首页 HTTP 200 与构建指纹；功能测试使用隔离内存数据库和测试账号，未部署生产服务。本机联机不作为公网 NAT 成功率或云服务器容量保证。

### v0.31.0 — 2026-10-30

- 按用户目标重做耐力曲线：设最终耐力 E 不低于零，每秒基础 PP 回复 `R(E)=7−1200/(E+200)`，恢复间隔为 `1/R(E)`。零耐力仍为每秒 1 点，100／200／400／800 耐力分别为 3／4／5／5.8 点，每单位耐力边际收益递减，无限耐力趋近每秒 7 点。负值与无效输入仍按零处理；正无限值按上限处理。
- 正在使用的技能恢复惩罚从 50% 减轻为 30%，倍率由 ×0.5 改为 ×0.7。未使用技能 ×1.5、精神力对未使用技能再 ×1.2、糖果罐溢出部分再 ×0.5、一秒切换惯性、临时 PP、Z 结束补满和道具冷却保持原规则。200 耐力时，释放中每秒 2.8 点，未使用每秒 6 点；7 点上限仅作用于耐力基础区间，状态倍率之后允许更高。
- 不改变种族／个体值、果子加成、已存强化等级和任何存档字段；同一耐力会自动采用新曲线。游戏更新公告补齐中英西，当前公式同步到 [AGILITY_AND_PP.md](AGILITY_AND_PP.md) 与 [SPECIAL_ITEMS_AND_CONTROLS.md](SPECIAL_ITEMS_AND_CONTROLS.md)。
- 验证：344 项自动测试全过，更新旧 50% 倍率预期，并检查耐力 200 锚点、无限上限、负值、单调性、70%／150% 恢复、一秒双向惯性、跨帧一致性、精神力、讲究头带停回 PP、糖果罐跨阈值、备用 PP 与 Z 不耗 PP／补满规则。隔离内存数据库的源码中英西三语实测最终耐力 200 时的真实技能回复 2.8／6 点及 0.25 秒基础间隔，PP 条、融合、果子、Z 补满与竞技场边界回归通过；正式构建三语页面、PP 显示、移动和手机布局通过，页面异常为零。
- 构建、数据导出、Python 3.14 SEO、依赖安装与差异检查通过，构建指纹 `74f786228b`。所有功能测试使用独立测试账号，未操作玩家存档；未修改联机传输、未部署生产服务。

### v0.30.0 — 2026-10-30

- BOSS 奖励改为地面奖励箱，包含普通 BOSS、裂缝 BOSS 与阿尔宙斯裁决阶段的 BOSS。击败时不再直接散落对应基础经验、金币和随机特殊道具；靠近收集箱子后才生成原经验、金币、回复、磁铁及抽奖券掉落，并为每位队员各提供一次道具三选一。三张不重复，未选之前不直接加入道具；同一箱编号防重放，重复开启不复制奖励。
- 普通箱使用 10 种常规道具加讲究头带／技能联合器，共 12 种，每张先以 20% 概率尝试稀有池；裂缝箱开放全部 17 种并以 50% 概率尝试完整稀有池，剩余不足退回可用池。普通野外随机道具仍沿用原常规池。金色／紫色像素箱区分类型，附近显示中英西标签。
- 裂缝胜利原有特性宝石与 Mega 石 5% 判定结果移入箱子，在开启时发放；击败进度、捕获与击杀触发特性／Z 充能仍按击败处理。裂缝内道具选择排队，回地表后展示；未开启的裂缝箱搬到返回点旁，物品数量上限淘汰不丢弃奖励箱。队员倒下时保留待选队列，复活后处理；开新局清除箱子发奖去重状态。
- 联机由房主创建箱子、判断拾取并生成场景基础掉落，使用有界的 `bc` 奖励通知为每位成员发放一次经过道具白名单、数量、重复项和 Mega 编号检查的三选一／永久奖励。访客不自行开箱或生成基础掉落，不新增服务器战斗中转。互斥弹窗、升级、Z 吟唱与队伍暂停继续沿用原流程。
- 提供原作道具 Excel：`outputs/items-20261030-2d8e9c47/宝可梦原作道具设计表.xlsx`，同名合并后 2142 项。主表为道具名／道具描述／道具功能／道具等级，后两列 4284 个单元格全部留空并标黄；带原生筛选和冻结窗格。来源映射保留原始编号、英文标识、分类、描述类型和链接，历史特殊条目标明需确认；1490 项中文游戏描述、49 项功能摘要、603 项分类用途摘要。表格仅供用户后续设计，不自动加入游戏。详见 [ORIGINAL_ITEM_CATALOG.md](ORIGINAL_ITEM_CATALOG.md)。
- 验证：344 项自动测试全过，新增击败仅留封箱、开箱基础奖励／三选一、防重复、裂缝迁移与宝石延后、普通／裂缝池差异、访客权限／非法奖励拒绝、裁决 BOSS 箱与拾取物上限保护。真实源码页实测普通 BOSS 掉箱、走近自动开箱、三选一领取，以及裂缝胜利／返回／箱子领取；正式构建中英西三语设置、携带道具、PP／治疗与手机布局通过，最终构建再次中文冒烟通过。
- 四浏览器验证箱子在其他观察端可见，开启后每位队员各收到 3 个选项及一次裂缝宝石，重复开箱不重复发奖；进化／Mega／Z／充能／伤害与库存同步回归通过。P2P 源码四人与构建二人检查通过，服务器战斗中转为零；不以本机测试保证公网 NAT 成功率。浏览器并行检查首次登录超时后单独重跑通过。构建、导出、Python 3.14 SEO、依赖安装、差异检查通过，最终构建指纹 `51965fdc56`。
- 表格使用 bundled Artifact Tool 生成，渲染检查中文布局，ZIP/XML 复核 2142 行、空输入列、两个筛选表和冻结设置，无公式错误。所有功能测试使用隔离内存数据库与测试账号；本地试玩重启前在网页目录之外只读备份，未部署生产服务。原作资料库不宣称涵盖所有外传或每个最新版本的完整逐字描述。

### v0.29.0 — 2026-10-30

- 按用户新设定提高孵蛋的个体值继承数量：双方都是自己的宝可梦时，从八项中随机选三个不同位置继承；一方自己的、一方好友的宝可梦时，随机继承五个不同位置。每个位置独立随机取一位亲本的对应个体值，其余项仍随机生成。物种保持主亲本，原种族值表不变；本轮沿用用户此前确认的“继承个体值”机制。
- 中英西孵蛋进度说明更新为自行 3 项／好友 5 项。继承规则由前端与服务端共享，领取由服务端按开始时冻结的亲本个体值快照生成；尚未领取的蛋采用新数量，已经领取的历史报告及重复领取返回结果原样保留。计时、蛋组、闪光继承、Mega 石概率与双方各领一只保持原规则，无数据库结构迁移。
- 验证：339 项自动测试全过，包括自有／好友不同继承数量、不同位置不重复且取对应亲本值、旧三项快照扩展为八项、领取权限、亲本冻结、到期领取、防重复发奖及好友双方独立领取。隔离内存数据库中源码与正式构建实际完成好友孵蛋双方各 5 项、自有孵蛋领取 3 项，并核对数据库领取报告；手机进度／亲本／闪光／领取界面、好友邀请／礼物、Z 解锁与共用装备位、竖屏操作及构建英西语言入口回归通过。所有验证使用临时账号，未操作玩家存档。
- 孵蛋浏览器回归适配 v0.26.0 的共用装备选择控件，增加对实际领取报告 3／5 项的断言。构建、数据导出、Python 3.14 SEO 与差异检查通过，构建指纹 `bbd1766fd1`。未改变联机传输，未部署生产服务；当前规则同步到 [AGILITY_AND_PP.md](AGILITY_AND_PP.md) 与 [BATTLE_STATS.md](BATTLE_STATS.md)。

### v0.28.0 — 2026-10-30

- 强化页的六种战斗培养改为按宝可梦当前形态的基础属性（含个体值）累加：生命力每级 +3% 基础生命、力量 +4% 基础物攻和特攻、步伐 +3% 基础速度、反应 +3% 基础敏捷、护甲 +5% 基础物防和特防、光合作用每级每秒回复 0.2% 基础生命。反应经敏捷曲线影响技能冷却，护甲经双防参与对应伤害计算，不再直接扣 CD 或提供独立减伤。
- 永久培养使用与局内果子相同的基础成长区间，加成直接相加而非层层相乘；战斗攻击 buff、速度增益及额外减伤仍使用原有区间。生命初值从基础生命按成长比例计算，进化时按新形态重算成长并维持现有生命比例；光合作用随新形态基础生命更新，生命果子／Mega 增加的最大生命不额外放大该回复。
- 沿用原购买编号、价格、等级上限与进化链共享数据，已有强化等级自动采用新效果，无需重购。经验、金币、拾取范围、暴击、招式储备、刷新和禁用属于功能强化，维持原规则；没有新增耐力强化项目。六种说明和游戏更新记录补齐中英西文案。
- 验证：339 项自动测试全过，新增真实物种／个体基础值、六类成长、双防伤害入口、与果子相加／buff 分区、进化保留生命比例／重算基础加成、光合作用基准、老等级保留／进化链共享／上限约束及功能强化不变的测试。隔离内存数据库中源码、正式构建的中英西三语强化页实际购买、等级灯增加、切换同链物种、开局与页面显示通过；源码实测购买后生命／双攻／双防／敏捷／回复数值符合公式，页面及游戏帧异常为零。
- 构建、数据导出、Python 3.14 SEO 与差异检查通过，构建指纹 `f3afcd4c8f`。测试使用临时账号和独立浏览器，不操作玩家存档；未修改联机传输、未部署生产服务。此版会重新解释原有战斗强化等级，原固定生命／回血和直接减伤／缩短冷却不再叠加。

### v0.27.0 — 2026-10-30

- 新增 PP 药剂、精神喷雾两种主动道具，在图鉴统一携带道具选项中选择，和好伤药、Mega／Z 共用一个位置，沿用 0 键与点击；开局就绪，两个新道具均 90 模拟秒冷却，耐力、敏捷不影响道具冷却。
- PP 药剂使用后预备一次 20 PP 恢复，等待下一次真实普通招式发动，在支付其 1 PP 前补充；允许零 PP 招式起手，按实际发动顺序仅补一个招式，融合其他招式不分享。遵守正常上限及糖果罐溢出容量；等待目标、冷却、切换和 Z 不消耗效果，效果尚未触发时不重复消耗道具。仅局内记录，开新局重置。
- 精神喷雾立即把 15 点加入共用备用／临时 PP 池，与已有临时 PP 累加，普通招式 PP 不足时照常取用；不提高技能 PP 上限。PP 道具不受满血限制，仍禁止阵亡、远端副本、暂停或冷却中使用；好伤药原满血保护保留。两种药瓶使用蓝色和紫色像素调色板。
- 装备白名单、前端迁移与服务端保存支持两个新编号，仍按宝可梦保存且和石头互斥；已在 v0.26.0 建立的存档字段无需再次升版。新增道具名称、待生效状态与更新公告补齐中英西文本；修正静态道具页对共用装备位的描述，并列出三种主动道具。
- 验证：335 项自动测试全过，含新药零 PP 起手、上限／糖果罐、融合仅一次、等待目标不消耗、待生效不可重用、备用 PP 累加与消费、90 秒冷却及非法使用状态、装备／存档服务端校验、Z 不消耗预备 PP。源码中英西三语实际图鉴装备、0 键使用 PP 药剂后手动发动与恢复、精神喷雾增加 15 点、原好伤药和特殊道具流程通过；正式构建三语图鉴选择、普通游戏、0 键与设置／手机布局回归通过，页面与捕获游戏帧异常为零。测试使用隔离内存数据库和独立浏览器，不操作玩家账号；未修改联机传输、未部署生产服务。
- 构建、数据导出、Python 3.14 SEO 与差异检查通过，构建指纹 `41cc3c99a1`。PP 药剂补充量受技能实际可存储上限约束；精神喷雾的“过量 PP”按共用备用池实现，具体见 [SPECIAL_ITEMS_AND_CONTROLS.md](SPECIAL_ITEMS_AND_CONTROLS.md)。

### v0.26.0 — 2026-10-29

- 按用户后续修订合并携带道具位：好伤药、Z 招式石与 Mega 进化石互斥，统一在图鉴详情选择伙伴的地方设置；移除主菜单的主动道具下拉框。每只宝可梦分别记录选择，支持明确不携带；老存档保留 Mega／Z，未设置装备的宝可梦默认好伤药。开局读取图鉴选中物种的装备，不借用同进化链另一只的石头；选择最终形态并从幼体开局时仍保留该最终形态石头，Mega 按原条件待进化后启用。特殊道具背包继续整局叠加且不占此槽。
- 新增统一携带道具选择：未解锁的 Z 属性不可选，使用既有进化链 Z 权限；Mega 须拥有对应物种的石头。装备任意一种会卸下另外两种。技能栏只绘制一个装备按钮；药水 0、Mega F、Z 招式 Z 快捷键保持，携带 Mega／Z 时药水不可使用。320px 四槽技能加单个装备按钮完整展示。
- 存档版本升至 9，加入 `activeEquipped`；前端迁移／合并及自建服务保存均验证共享装备槽、合法枚举、对应 Mega 所有权与 Z 携带权限。保留主动卸下记录，旧客户端缺字段时保留原设置。装备功能补齐中英西文案。
- 治疗怪和护盾怪每只限制三次有效施放，精英同样受限。群体治疗／护盾整次计数，没有受伤目标不消耗治疗次数，刷新护盾计入次数；用完不再施放，原群体范围、治疗强度、护盾时效保持。暂存／返回地表不重置同一怪物的预算，远端副本不自行施放；不改变玩家回复与首领吸血。
- 切换释放模式中，换到不同槽位立即开启，包括切回曾暂停的槽；只有再次点击当前槽才翻转开关，仍仅当前槽攻击，融合、点击释放和 Z 吟唱沿用原规则。
- 讲究头带改为 Boss 三选一道具池奖励，从宝箱及普通首领自动掉落池排除；保留每件伤害增幅 +8 个百分点。取消普通换槽、融合换槽与 Z 选槽锁定；新副作用为释放状态下，未使用招式停止自动回 PP。后台恢复状态的一秒惯性仍正常计时，不因停回 PP 而冻结；暂停释放后恢复自然回复，勇气奖章／Z 等直接补 PP 不受影响。
- 验证：331 项自动测试全过，含特性／服务端／P2P 规则以及新支援怪预算、空施放不扣次数、精英与暂存、装备权限／互斥／旧档迁移／卸下合并、各进化分支装备、切换即开启及讲究头带 PP 副作用。源码和正式构建的中文／英文／西文实际登录、图鉴装备与权限禁选、Mega／药水／卸下选择、0 键治疗、设置、切换／点击释放、裂缝三选一、叠层道具、升级／刷新、披带消耗与手机布局均通过；源码额外实测支援怪次数耗尽、头带停回 PP 与 Z 挤占药水，页面及捕获的游戏帧异常为零。
- 四浏览器 P2P 验证进化／Mega／Z／充能／Boss／得分与物品同步通过，战斗中转为零；本机测试不代表公网 NAT 成功率。构建、数据导出、Python 3.14 SEO 和差异检查通过，构建指纹 `e6d060a6bb`。测试均使用隔离内存数据库与临时账号，未操作玩家存档、未部署生产服务。Boss 道具图标仍为占位素材；具体规则见 [SPECIAL_ITEMS_AND_CONTROLS.md](SPECIAL_ITEMS_AND_CONTROLS.md)。

### v0.25.0 — 2026-10-29

- 调整普通招式 PP：当前选中且开启释放的技能恢复速度 ×0.5，未使用技能 ×1.5；切换状态后保留原倍率一秒，跨边界按时长拆段，快速切回取消未完成转换。精神力按用户最新设定改为未使用 PP 恢复额外 ×1.2（合计基础速度 ×1.8），取消原后台冷却。
- 十种升级果子使用各自像素调色板；升级治疗改名伤药并采用瓶装图标，原 45% 恢复量保留。新增独立主动槽：主菜单出发前选择好伤药或不携带，默认好伤药，恢复最大生命 30%，30 游戏秒冷却，快捷键主键盘／数字键盘 0 或点击。满血不空耗，主动槽与 Mega／Z 共存，手机空间不足时移至技能栏左上；开发者入口上移，避免覆盖第四技能。
- 原有十一种掉落道具改为整局背包，可同时持有、多件叠加；数值收益与副作用均为原来 20%，不再替换已有物品，也不再因 Mega／Z 转为经验。暂停页展示库存、数量和简短效果。讲究头带遵照用户确认保留锁槽、伤害加算；Z 也不能绕过锁槽。气势披带按最后修订成为消耗品，一件挡一次致命伤，不设 300 秒再生或库存恢复；结实若已救命，不消耗披带。
- 裂缝胜利不再必送联合次数：保留宝石及原战斗掉落，返回地表后提供三种不同的特殊道具选择，每张有 25% 概率抽 Boss 池；可重复获得已有道具以叠加。新增技能联合器（立即一次联合机会）、幸运奖章（升级与刷新选项每件 +1）、糖果罐（每件溢出 PP 储量 +5，正常上限以上的自然恢复统一减半）、勇气奖章（每件近战发动 5% 概率恢复该槽每技能 1 PP）、喷火器（每件远程伤害命中 3% 概率普通灼伤）、捕虫网（每件捕获率 +0.02 个百分点）。Boss 道具使用临时图标，便于用户后续替换；Z 补满不会扣除已储存的溢出 PP。
- 三选一与升级、Z、联合和联机暂停流程协调，重复点击不能重复领取；只有获得联合器才增加联合机会。幸运奖章不改变原进化方向最多三个分支规则，升级数字键支持前九项，卡片较多时可滚动并点击。返回地表清除世界竞技场标记，避免旧外墙继续限制地表 Z 位移；场内外墙保护保留。
- 控制设置新增始终释放／切换释放／点击释放，默认始终释放，按用户确认仍只有当前选中槽攻击。点击和数字键统一处理，Q／E／Tab 也遵循选定操作；切换模式记住各槽开关，点击模式每个槽内招式最多保留一次待释放请求，等待 CD、PP 和目标，环绕只维持一个周期。Z 选择及长吟唱锁定继续独立。
- 联机追加有界的特殊道具库存快照，校验合法编号与正整数数量，房主只对远端伤害／灼伤应用一次效果；掉落发给拾取者，气势披带消耗后同步数量，主动药由拥有者结算。公开服务仍不开放联机。自建设定、伤药／新道具／操作说明及游戏更新日志补齐中英西文案，静态道具页和指南也移除原单件装备说明。
- 验证：317 项自动测试全过，新增恢复倍率／一秒惯性／帧率一致性／快速切回、糖果罐跨上限结算、同名叠层与锁槽、一次性披带、主动药冷却、全部 Boss 效果、三种控制模式与融合单次发动、环绕停止、奖励暂停／防重领，以及联机库存白名单／数量校验和伤害只结算一次。源码及正式构建中英西三语实际登录、局外选择、0 键治疗、设置、切换与点击释放、实体道具拾取叠加、击败真实裂缝首领并三选一、幸运奖章四选项及刷新、彩色果子／伤药、披带消耗与暂停背包通过；320px 满四技能加 Z 加主动槽未重叠，页面异常为零。单独复核正式构建登录和手机布局通过。
- 四浏览器实际 P2P 验证进化／Mega／Z／充能／Boss／得分与 PP 环绕保留，并确认库存叠层及披带消耗在其他三个观察端同步；源码四人与构建二人 WebRTC 连接回归通过，战斗中转为零。敏捷、耐力、八项 IV、Z 边界和 PP 的原网页回归通过。构建、数据导出、Python 3.14 SEO、差异检查通过，构建指纹 `20d539e3b6`。
- 本地试玩数据库已在网页目录之外做只读备份，启动 0.25.0 试玩服务。所有功能验证使用隔离账号与内存数据库，未部署生产服务。Boss 新道具仍为占位图标，后续美术替换独立进行；详细参数及规则见 [SPECIAL_ITEMS_AND_CONTROLS.md](SPECIAL_ITEMS_AND_CONTROLS.md)。

### v0.24.0 — 2026-10-29

- Boss 伤害浮字在最终显示层取整，保留真实伤害、护体计算与统计精度。Z 位移新增统一竞技场外圈检查：裂缝首领战与阿尔宙斯时刻均不能穿越外墙，落点必须在圈内可行走处；仍可穿过内部岩柱，普通地表射程保留。
- 新增敏捷、耐力：敏捷种族值等于原作速度，耐力种族值为双防平均，各有独立 IV；有效敏捷 80 为标准，独立 CD 倍率平滑收敛至 3／0.25，叠加既有冷却效果；普通短 CD 位移保护使用含敏捷的真实间隔。耐力使每点 PP 恢复间隔由 1 秒向 0.2 秒平滑收敛，所有正常取值下增加耐力均有效。
- 所有已学习招式有独立 PP，每次实际发动消耗 1 点，近战／位移／其他输出／能力提升的最大 PP 为 24／20／15／10；融合分别结算，空 PP 不发动，无目标不扣。非当前槽同样恢复，阵亡停止，跟随模拟时间；环绕每冷却周期消费一次维持，耗尽只移除本招式环绕物；敏捷也调整环绕对同一目标的再次命中间隔，已有环绕物实时更新。粗糙皮肤反击不消耗普通招式 PP。招式栏显示 PP 条和数值，融合显示各招式，共用临时 PP 单列显示；避免与初期操作提示重叠。
- 升级力量／抗性拆成物攻、特攻／物防、特防果子，生命、速度、冷却改为生命、速度、敏捷果子，另加耐力果子，全部按原始战斗基础属性比例增长；不直接写入既有攻击增幅、减伤、移速或冷却系数。新增所有技能 PP 上限 +1 和共用临时 PP +20 果子；普通 PP 不足 1 点时自动用一枚临时 PP，保留原有恢复零头。进化方向持续属性仍为三倍收益，即时储能不进入进化池；超武前置兼容双攻／双防任一种对应果子。进化重新按新形态基础属性应用已获得比例，保留平坦生命与血量比例。
- Z 的充能、强制间隔、吟唱时长及发动不受敏捷／耐力／PP 限制，不消耗临时 PP，完整释放结束后补满选中槽位所有招式 PP；取消或阵亡中止不额外补满。特性、原有永久强化、Mega 伤害与防御乘区继续独立。
- 存档版本 8：八项 IV 在旧六项后追加敏捷、耐力，旧档分别确定性继承速度 IV 与双防 IV 均值，不重掷原有值；新获取随机八项，重复获取及云合并取逐项最高。服务器接受三／六／八项合法格式并保留培养结果；孵蛋抽取八项，自行一项／好友两项不变，旧亲本快照兼容扩展，历史报告保留原长度及索引。图鉴、孵蛋报告及新增果子、日志补齐三语。空 PP 环绕的停用通过已有 P2P 状态同步；远端进化也更新新增基础属性。
- 参数及迁移细节见 [AGILITY_AND_PP.md](AGILITY_AND_PP.md)，同步更新 [BATTLE_STATS.md](BATTLE_STATS.md) 与数据生成元信息。验证：304 项自动测试全过，含独立冷却边界、PP 目标／耗尽／零头／临时池／融合／后台恢复／环绕续期、Z 忽略与整槽补满、果子乘区和进化继承、旧档／服务端保护，以及两种实际世界竞技场 16 个方向的逐帧位移边界。源码及正式构建中英西三语实际登录、八项图鉴、320px 布局、PP HUD／果子选择、融合耗 PP／Z 补满、真实裂缝和阿尔宙斯战斗位移均通过，页面异常为零；孵蛋领取／继承／闪光回归通过。四人 P2P 实际验证进化／Mega／融合 Z／充能／Boss 护体吸血／得分与空 PP 环绕全部观察端同步，另通过源码四人及正式构建二人连接回归，战斗中转为零。
- 构建、数据导出、Python 3.14 SEO 与差异检查通过；构建指纹 `597e7f1f06`。验证使用隔离账号与内存数据库，未部署生产服务。普通敌人 CD 不套用玩家新属性；本地联机回归不代表公网 NAT 成功率。客户端与自建服务端应一同升级后再使用八项存档；旧客户端不应继续混合使用。

### v0.23.0 — 2026-10-29

- 已同步核对本地、远程 main 和 v0.22.0 标签均为 `c552533fe3f5c4322f2614dac0b0c932406975eb`，在其基础上继续开发，保留六能力值、六 IV、招式分类及原有特性／Mega／Z 规则。
- 提高中后期普通首领／裂缝首领生命的成长速度和饱和值，普通敌人及首领攻击成长不变。八分钟后出生的正式首领，半血进入愤怒时按近期伤害压力增加额外减伤；跨越半血的大伤害拆段结算，普通动态减伤上限 85%，另用短时承伤预算防止同帧多弹道瞬间秒杀。停火后压力按模拟时间消退，不使用固定无敌阶段；普通／精英和审判随从不套用此保护。
- 裂缝首领从玩家实际损失生命中吸血，单次与持续回血均限额，紧张的治疗削弱继续生效。闪避、无敌及免疫不触发；接触、投射物及预警攻击保留来源，联机由房主结算回血，其他端同步愤怒、护体和生命，避免重复结算。
- 生存榜改为所有已解锁难度参与的单人冒险得分榜：普通／精英／首领／裂缝首领为 1／5／100／120 击杀分，每次击败只记一类；生存分 `floor(2t+t²/1200)`；成功完成特殊事件得 450 分，失败或重复结束不计。二十分钟 4500 击杀分、四次事件时占比恰为 5∶4∶2；实际每局不强行重分配分数。难度倍率为 0.8／1.2／1.8／2.6／3.8／5.2／7.2／10，正常一／二倍速均可参与，调试及联机成绩不混入单人榜。
- 结算金币改为得分的十分之一取整，加局内拾取，再乘财富效果；首次胜利主动结束的双倍机会保留。不再直接乘旧难度奖励倍率，额外宝藏及捕获也取消该旧倍乘。HUD 各难度均显示预计分，结算展示三部分及倍率，个人新纪录改为最佳分数；旧最长生存与勋章进度仍保存。榜单展示分数、星级和时间，角色资料改读服务器最佳分数，三语文案维持简洁。
- 新增 `run_scores` 及对局计数快照，服务器复用共同公式计算得分，不信任上传总分，检查计数单调、总击杀一致、范围和对局计时；结算重试保持幂等，管理删除当前分数不删除旧时间归档。满勋章数量榜不变；旧 `time_scores` 和角色旧时间缺少分类明细，保留但不伪造换算或自动灌入新榜。完整规则、参数、设计参考及信任边界见 [SCORE_AND_BOSSES.md](SCORE_AND_BOSSES.md)。
- 验证：290 项自动测试全部通过，包含计分权重、5∶4∶2 样本、各星倍率／金币、Boss 阈值与同帧爆发、压力恢复／帧率、实际受击与投射物吸血、服务器伪造总分／非法与倒退计数／幂等／按分排名／旧档与管理删除保护。源码及最终构建实际验证一／八星、三语、预计分、结算、服务器上榜及 320px 页面；实际 Boss 抗爆发、免疫不吸血和成功事件只记一次通过。三语角色页、普通账号／两榜／管理页及进化回归通过，截图目视检查正常，页面异常为零。
- 四浏览器 P2P 验证进化／Mega／融合 Z／队伍充能，以及队友命中首领的房主抗爆发、队友受击吸血和事件计数同步；最终构建双人联机回归通过，战斗中转为零。本机回归不作为公网 NAT 成功率或容量保证。
- 标准构建 `8c5b8cdc9b`、数据导出、Python 3.14 SEO、语法和差异检查通过。所有功能验证使用隔离内存账号；本地数据库以只读连接在网页根目录之外创建快照后，新版试玩服务在 `http://localhost:8001/` 启动，版本与构建指纹已核对。原 8000 服务未停止；本轮未部署公网或使用真实玩家记录做功能测试。


### v0.22.0 — 2026-10-29

- 全部 966 个物种导入固定 PokeAPI 提交的原作六项种族值，保留生命／移速折算比例，物攻、特攻分别使用原攻击折算曲线；新增物防、特防使用同一曲线作为承伤除数。数据与生成来源见 [BATTLE_STATS.md](BATTLE_STATS.md) 和 [BATTLE_DATA.json](BATTLE_DATA.json)，运行时无外部数据请求。
- 59 个输出技能标注物理／特殊，5 个增益技能标注变化；技能几何类型不决定攻击类别。按原作对应超武更新类别，普通技能、反击、场地、持续环绕与 Z 预算使用对应攻击属性。修复已存在环绕物在技能进化后仍携带旧分类的问题。
- 原有攻击强化、能力成长和攻击削弱统一作用双攻，伤害加算与额外乘算减伤区间保留。玩家接触／近战承伤使用物防，远程承伤使用特防；敌人按受到招式的分类结算防御，输出按物种双攻区分接触与远程相对强度。环境、持续伤害及原有纯伤害沿用既有规则；Mega 保留用户既定强化规则，不额外叠加原作 Mega 种族变身倍率。
- 存档版本升至 7，旧三项 IV 确定性扩展为六项，保留历史生命、攻击、速度并将新增三项继承原攻击 IV。新增获取独立生成六项、重复获取逐项保留最高值；本地、云端、服务端及奖励合并兼容旧格式。孵蛋在六项中抽取原有的一／两项继承位置，旧亲本快照兼容转换。同步修复孵蛋闪光奖励只显示报告而客户端未合并闪光图鉴的问题。
- 联机命中包携带超武标志，房主从招式定义重建类别并只结算一次目标防御；远端进化更新双攻、双防和移速。图鉴增加六项能力、IV 及原作种族值，技能卡、图鉴技能提示和战斗栏显示分类，相关增益与孵蛋文案补齐中英西语。
- 验证：279 项自动测试全部通过，包含原作物种完整性、物理远程招式、超武分类转换、六 IV 迁移／合并、双攻增益、两类防御、实际投射物、环绕物更新、Z 分类预算、进化属性更新与房主单次防御结算。隔离内存数据库的源码和最终构建实际验证图鉴六项、320px 显示、旧账号六 IV、真实物理／特殊投射物命中及两类承伤；孵蛋、闪光领取后图鉴保留、手机竖屏和中英西回归通过。四浏览器 P2P、进化／Mega／融合 Z／队伍充能回归通过，战斗中转为零，页面异常为零；本机验证不代表公网 NAT 或服务器容量。截图目视检查、固定数据重复生成、构建、数据导出、Python 3.14 SEO、差异检查均通过，最终构建 `3c0e39eb59`。
- 本轮未部署生产服务、未修改真实玩家存档；联机双方应使用相同版本。

### v0.21.0 — 2026-10-29

- 好友共同孵蛋时，双方领取后代分别判断对方的亲本：对方是闪光则有 2% 概率继承闪光，自己亲本的闪光不提高自己的后代概率；自行孵蛋不适用。当前图鉴已收录闪光的亲本自动以闪光形态参与。
- 服务端在开始配对时保存双方亲本闪光快照，忽略客户端伪造的标志；领取时独立结算并原子保存后代闪光图鉴记录及收获报告。重复／并发领取沿用已保存的报告，不重新掷骰、不重复计算 Z 获取次数、不覆盖已有闪光来源。物种、IV 继承与 Mega 石规则保持原有行为。
- 孵蛋亲本预览、配对与收获使用对应闪光精灵和星号，收获闪光另有提示；规则与游戏内日志补齐中／英／西三语。
- 数据库启动时兼容增加两个默认非闪光的快照字段。升级前已开始的蛋缺少历史闪光快照，继续按普通亲本结算；新开始的蛋使用新增规则，不推测旧状态，不需要删除或重置存档。
- 验证：268 项自动测试全部通过，包括双方四种闪光组合、1.9999999% 命中／2% 边界未命中、无资格与单人不触发、开孵后收藏变化不影响快照、重复领取不重抽、既有闪光保留及旧表兼容迁移。源码和最终构建以隔离内存数据库、可控服务端时钟／随机数实际完成好友邀请、配对、双方领取与闪光图鉴写入；手机 320px／390px、桌面及中英西回归通过，页面异常为零。截图目视检查正常。构建、数据导出、Python 3.14 SEO 和差异检查通过，构建指纹 `0a46d20455`。
- 本轮未部署生产服务器、未操作真实玩家数据。

### v0.20.6 — 2026-10-29

- 第二形态进化门槛由 6 级改为 8 级，第三形态由 15 级改为 25 级；两阶段链在 8 级进入最终形态，分支进化与联机形态校验使用同一规则。阶段查询复用统一门槛，避免两处等级分歧。
- 更新三语游戏内日志、进化说明，以及单人／联机／Mega／Z 相关验证脚本中的进化等级。
- 验证：261 项自动测试全部通过。隔离内存数据库的源码与最终构建实际逐级升级至 25 级，仅在 8／25 级出现进化方向；构建另测伊布 8 级三种不同方向及重抽，三倍属性和选择后形态正常。四浏览器实测进化、Mega 与 Z 显示／同步回归通过；普通账号登录、双榜与管理页回归通过，页面异常为零。构建、数据导出、Python 3.14 SEO 及差异检查通过，构建指纹 `a3d77a803c`。
- 本轮未部署生产服务器，现有局外图鉴与存档不需要迁移。

### v0.20.5 — 2026-10-28

- 六个已创建角色在排行榜、公开资料及其他公开昵称响应中使用本名；服务端仅对预定身份且拥有管理播种审计的账号应用角色档案，登录标识、账号唯一约束和既有成绩不变，客户端不能伪造此标识。资料页保留预设角色及成绩来源说明。
- 角色卡片增加独立配色、三语简介、动态搭档与属性标签；用现有精灵素材绘制通关伙伴墙。修复此前数字形态的收藏数组导致搭档不显示的问题，八星纪录读服务端成绩，通关数及伙伴墙来自既有勋章记录，上限展示十二只。
- 一般玩家保留自己的名字与收藏；个人预览也读取完整服务器资料。关闭页面或快速切换角色时忽略过期请求，失败明确显示错误。无需新增图片素材或修改数据库结构。
- 验证：261 项自动测试通过，包括角色身份／管理审计校验、两榜本名、成绩与登录标识保留、搭档格式、通关墙上限及普通账号无法伪造角色身份。源码和最终构建在中英西实际浏览器逐一打开六个角色，验证动态精灵实际绘制、两类榜单、角色说明、一般玩家预览和 320px 窄屏，页面异常为零。修复手机顶部工具栏和提示层遮挡资料页关闭按钮的层级问题，截图已目视检查。
- 标准构建 `31550c3cf0`、数据导出、Python 3.14 SEO、源码／产物语法及差异检查通过。使用隔离内存账号，不改动真实玩家数据；无需重置角色凭据或修改已生成的成绩。角色名称是公开展示名称，原账号登录标识保留以避免短名字破坏登录校验和审计追踪。

### v0.20.4 — 2026-10-21

- 修复启动时 `/api/health` 失败即自动改用本地账号的问题。正式网页始终保持服务器账号身份；网络、超时、5xx、异常响应及公共站点 404 都不会恢复旧本地会话或另建同名本地账号。回环静态试玩仅在首次明确 404 时兼容本地账号，成功连接过的同源地址记录服务器模式，之后不再自动降级。
- 账号接口区分连接故障与密码错误；连接恢复后可直接重试登录或恢复现有会话。登录页增加三语连接状态及重试按钮，沿用服务器大小写不敏感的唯一用户名和数据库约束。
- 旧本地账号／存档不删除、不覆盖、不自动合并至服务器；提供不含账号凭据的本地 JSON 备份，以及可从不同 HTTPS 地址分别访问的纯本地备份页。后续数据恢复需核对来源与玩家目标，不将可编辑的旧本地成绩导入排行榜。
- 验证：258 项自动测试全部通过，新增客户端故障／恢复、服务端同名并发注册及凭据排除回归；使用 v0.20.2 原文件在隔离 VM 复现探测失败后切成本地并同名注册成功。源码及最终构建在独立浏览器实际验证三语手机登录页：断网阻止本地注册、恢复连接、重复注册拒绝、原服务器身份、反复刷新／登出／登录、下载旧存档及数据原样保留；纯本地备份页下载及窄屏检查通过，页面异常为零。所有功能测试均使用内存账号或临时数据，未使用真实玩家存档。
- 标准构建 `653a21e71f`、数据导出、Python 3.14 SEO、源码／产物语法及差异检查通过。版本修复不修改服务器账号或玩家奖励；线上部署另保留数据库快照、旧发布目录及运维记录。不同来源的旧本地存档需要用户在原浏览器分别备份，无法由服务器直接读取或自动认定为同一份进度。

### v0.20.3 — 2026-10-21

- 结算时原有的限频支持提示保留，改为先注明本版本由 Gugusb 基于 JPTER78 的作品开发，再注明原版由 JPTER78 独立开发；赞助按钮明确为支持原作者，继续使用原来的 Ko-fi 链接，不新增赞助地址。
- 前端和服务器同时取消「曾使用正常二倍速则不参加生存榜」的限制。正常 1×、2× 及其切换后的八星单人成绩，按局内生存时间竞争同一榜单；原有计时预算、难度权限、调试排除和最长成绩规则保留，服务器仍记录是否使用过二倍速。不重算过去已经结算且未上榜的历史对局。
- 设置的画面页新增 50%～150% 相机缩放，5% 步进、默认 100%，支持即时预览和恢复默认。保存于当前设备；暂停中调整也立即生效，HUD 和菜单大小不跟随缩放。正常缩放不标记调试局；开发者视野覆盖仅在启用时优先，退出后恢复玩家设置。
- 精简结算／排行榜的技术限制说明、通关奖励长文、孵蛋规则和历史公告中的开发工具说明；挂机将「期望」改成较自然的约数标签。保留必要的奖励、状态及简短规则；没有改变孵蛋继承、Mega 石概率、奖励或排行榜计数。新增及改写文本补齐中文、英语和西语。
- 验证：252 项自动测试全部通过。更新客户端与服务器的二倍速排名用例，测试真实的二倍速计时预算、较短成绩不覆盖纪录、被排除的对局不覆盖纪录及正常速度再创新高；新增缩放保存、范围校正、重载／resize、开发视野恢复测试。
- 源码及最终构建均使用隔离账号和内存数据库，在 390px 手机视口逐一验证中／英／西三语：设置缩放、重置、暂停中调整、刷新保留、普通八星对局按 V 开启二倍速并实际结束、服务器榜单生成／页面展示、署名及原 Ko-fi 链接、结算无调试／一倍速限制长文；页面异常为零。源码另外检查相机倍率和正常对局校验，未使用玩家真实存档测试。
- 构建 `67f2a30566`、数据导出、Python 3.14 SEO、产物语法及差异检查通过。试玩服务重启前在网页根目录之外备份数据库；健康接口确认 v0.20.3、联机入口保持关闭，根页面指纹一致。


### v0.20.2 — 2026-10-20

- 对照最初使用的上游 `b297089`：普通冲刺瞬间修改坐标，每次将 `invuln` 至少刷新到 0.3 秒，未设置防连续无敌的限制。满级电光一闪冷却 0.5625 秒，进化神速后为 0.45 秒；五次普通 8% 冷却强化后约 0.2966 秒，已小于保护时长。动画中的最小 0.12 秒仅限制动画播放速度，实际施放仍可到 0.05 秒，因此不能避免连续保护。
- 按用户最终规则，普通冲刺无敌在本次实际冷却低于 0.3 秒时改为「本次实际冷却 × 0.9」，达到或超过 0.3 秒时保持 0.3 秒。实际冷却包含技能等级／进化后的基础冷却、玩家冷却乘区、0.05 秒原有计时下限、特性／Mega 冷却速率，以及懒惰本次施放的冷却惩罚；不额外触发 onCast 或改变技能释放频率。没有采用此前讨论的 1 秒共享触发限制。
- 使用独立冲刺保护计时，与受击后 0.45 秒无敌分开；较短的新保护不会截断尚未结束的旧保护。原地撞墙未位移、联机幽灵演出和强行抑制附加效果时不获得保护。熔岩、预警攻击、陷阱、阿尔宙斯接触及开发者伤害按钮仍按旧规则清除普通无敌；Mega 冲刺的 0.6 秒 70% 减伤及 Z 招式期间／冲刺结束后 2 秒无敌沿用原规则。
- 更新冲刺说明及中英西公告。251 项自动测试全部通过，新增 8 项覆盖阈值、计时下限、冷却加速及懒惰只触发一次、组合切换、受击保护、墙体／幽灵／强行、环境与阿尔宙斯绕过保护及 Z 无敌保留、Mega 减伤。既有 Mega 测试改为实际等待普通保护结束后测量减伤。
- 源码实际浏览器验证神速约 0.2966 秒冷却对应约 0.2669 秒无敌、空档可受伤、伤害／位移频率保留、组合冲刺按每次冷却计算、原地撞墙不触发；最终构建验证孵蛋双亲本／进度／收获、好友赠礼、Z 权限与竖屏开局及英西界面，无页面异常。均使用游客或隔离内存数据库，未改动真实玩家存档。
- 构建 `5b0f702d14`、数据导出、Python 3.14 SEO、产物语法及差异检查通过；重启前在网页根目录之外备份本地数据库，试玩服务健康接口确认 v0.20.2、联机入口保持关闭，根页面构建指纹一致。
- 限制：按每次施放时的冷却快照决定本次无敌，后续冷却速率变化不回溯计时；多个技能的保护可能重叠，极短保护空档也受游戏帧步长影响，不将此规则描述为所有组合都绝无连续无敌。

### v0.20.1 — 2026-10-20

- 重排孵蛋屋为庭院展示：正在孵蛋时同时展示主亲本和配对亲本的真实 Idle 精灵、名称、属性及蛋巢；不再仅列出配对亲本的名称，也不重复占用一张单独主亲本卡片。选亲本时实时预览，尺寸按帧宽高适配，收获结果展示新伙伴。
- 增加按服务器起止时间显示的孵化进度条、百分比、倒计时和孵化中／待收获状态；好友孵蛋注明参与者，保留离线继续、继承数和原领取流程。说明及邀请折叠收纳，移动端双亲本仍并排可见；320px 窄屏无横向溢出，支持减少动态效果。
- 30 秒刷新保留当前搜索、选择、折叠状态、输入焦点和滚动位置；切换亲本／孵蛋／收获状态时回到新状态顶部。亲本预览只使用现有 Idle 素材按需加载，无新增图片下载包。
- 验证：13 项孵蛋／赠礼回归测试通过；源码及最终构建实际浏览器验证选择预览、双亲本可见且画布绘制出精灵、进度 50%→100%、就绪领取及结果形象，以及桌面、390px 和 320px 页面，均无横向溢出，页面异常为零；最终构建另测英语／西语亲本选择流程。配对、计时、继承 1／2 项、奖励概率和权限规则不变。
- 构建 `e8f54a31b4`、数据导出、Python 3.14 SEO、语法和差异检查通过，已备份数据库并重启本地服务至 v0.20.1。测试均使用隔离账号、数据库和服务器时钟，未修改玩家真实存档；截图对 CSS 动画取稳定帧，精灵实际使用现有动画素材。

### v0.20.0 — 2026-10-20

- 移除手机横屏阻断层及旋转为竖屏时的自动暂停，取消全屏按钮的横屏锁定，PWA manifest 使用任意方向；保留切到后台时单人自动暂停。设置和中英游戏指南同步更新。暂时关闭正式服务的房间创建／加入／邀请／开始及组队开局，隐藏好友联机按钮和旧邀请弹窗；原 P2P 实现及历史版本保留，隔离回归用内部工厂参数启用。
- 增加进化链共享的 Z 携带权限及重复获取计数：首次点亮家族不计重复；后续同种或家族其他种类的获取，每次 20% 解锁，第六次重复保证解锁。正常／特性抽卡、闪光、捕获、救援、孵蛋均接入；不追溯无法还原的旧重复次数。解锁后可任选全部 18 种属性，不消耗石头，继续与 Mega 共槽互斥。旧版已获取开发 Z 石保留原可装备范围，旧装备保留；新增开发者按钮解锁当前已拥有家族。
- 主菜单增加孵蛋屋，登录自建账号可选择已拥有的主亲本及同蛋组亲本。使用 PokéAPI 的 966 种物种蛋组离线数据，附 BSD 3-Clause 完整声明及来源，运行时不请求外部图鉴。百变怪（#132 已在游戏）通配；未发现组仅能与好友的未发现组或任意百变怪配对。
- 按用户最终修改：自行孵蛋随机继承 **1 个不同属性**、好友孵蛋继承 **2 个不同属性**，每项从两亲本对应个体值择一，剩余项重新随机 1～31。收获物种为屋主主亲本，好友双方各领一只、分别抽取。亲本仍可出战；开始时锁定双方个体值快照，不可暂停／撤回。图鉴继续逐项保留最佳个体值，收获面板展示本次真实个体值和继承项。
- 时长按共同蛋组取较短者：虫 2h、飞行 3h、陆上／植物 4h、水中 1／水中 2／妖精 5h、怪兽／人型／水中 3／百变怪 6h、不定形 7h、矿物 8h、龙 10h、未发现 12h；百变怪配对取另一亲本蛋组。收获独立 0.5% 概率给予同家族已开放形态的 Mega 石，多形态均匀抽取，重复石不重复发放。
- 好友可自由拜访，只有当前主亲本邀请的已接受好友可放入亲本；邀请持久保存，离线上线有提醒，撤回／更换主亲本后失效。每人同时最多参与一位好友的孵蛋（至本人收获），与自身孵蛋独立；取消好友不撤销已启动的孵蛋结果，但立即失去拜访及新配对权限。
- 免费赠礼每天最多送 10 位不同好友，每位每天一次；北京时间 00:00 重置。60% 金币 200～500、25% 单抽券 1、15% 特性宝石 1；礼物无过期，好友栏可领取；注销收礼者不返还赠礼名额，赠礼者注销也不撤回已送礼物。服务端保存计时、邀请、亲本、礼物、领取凭据，使用数据库事务及存档修订号；领取接口可重试但不重复结算，客户端串行处理并保留领取期间的本机改动。
- 玩家公告精简为新系统及玩法调整，删除零散展示、素材预览、开发工具、旧 Google 恢复等无关条目；完整技术版本记录保留本文件。新增界面及公告补齐中文／英语／西语，自动更新在孵蛋及好友操作页面等待。
- 验证：243 项自动测试通过（包括特性、服务、P2P、Z 及新增孵蛋／礼物测试）。源码与最终构建均实际完成手机竖屏、触控移动（源码）、旋转不暂停（源码）、全屏不调用方向锁、离线邀请、好友孵蛋双方收获、免费赠礼、Z 权限解锁与任意属性装备；最终构建另测英语／西语界面及未发现组亲本筛选，页面异常为零。保留 P2P 的四浏览器与构建双人回归通过；进化／Mega／组合 Z／队伍充能实际浏览器回归通过，页面异常为零，仅在内部测试服务开启房间。
- 构建 `706db132f0`、数据导出、Python 3.14 SEO、源码／产物语法及差异检查通过。已在网页根目录之外备份本地数据库，重启试玩服务，健康接口确认 v0.20.0、`coopEnabled:false`，根页面指纹与构建一致。所有账号／礼物／孵蛋测试均使用隔离内存或临时数据库；未用真实玩家存档测试奖励。12 小时等待用测试服务端可控时钟验证，未实际等待 12 小时。
- 限制：孵蛋屋和好友礼物需自建账号；旧本地账号及游客无服务器孵蛋。沿用现有“每物种一份逐项最佳 IV 记录”的图鉴模型，没有引入性别、独立个体库存、亲本消耗或闪光遗传。普通抽卡／战斗掉落及 Z 重复计数沿用客户端结算，不能视为完整反作弊经济；孵蛋计时、继承和礼物领取由服务端处理。

### v0.19.0 — 2026-10-20

- 在图鉴地区标签前增加“Mega 进化”独立索引，从正式 Mega 配置去重提取宝可梦，跨地区显示目前开放的 36 只，并显示已收集数量。沿用已拥有、未拥有、闪光与稀有度筛选；索引卡片支持键盘选择，拥有者保留伙伴及进化石装备操作。
- Mega 索引允许查看未收集宝可梦的名称、外观和属性，并明确标注尚未收集；不授予所有权、不允许选择其为伙伴或操作 Mega 装备。修复旧详情无条件调用个体值辅助函数、可能将未收集物种误写为已拥有的问题，现在仅对已拥有者读取个体值。
- 切换索引／地区／筛选后选中当前可见项，结果为空时清空详情；恢复筛选保留当前索引，不显示其他地区残留详情。中英西文案、更新日志及版本号同步更新。
- 浏览器测试工具 `tools/qa_mega_index.cjs` 使用隔离内存账号，核对完整物种集合、跨地区、未收集浏览、实际装备、键盘操作、拥有／未拥有／闪光／稀有度过滤、空结果恢复与窄屏。当前索引仅包含已正式开放的 Mega 物种，不列出尚未实现的形态；无需持有对应进化石即可浏览。
- 验证：228 项自动测试通过；源码及最终构建的中英西实际页面验证通过，索引与正式配置完整 36 只一致，未收集浏览不增加所有权；实际装备／卸下、正向闪光筛选、空结果恢复与手机显示通过，页面异常为零。构建 `f8b217737e`、数据导出、Python 3.14 SEO、源码／产物语法和差异检查通过。已备份本地数据库并重启试玩服务，健康接口确认 v0.19.0；测试未操作玩家真实存档。

### v0.18.1 — 2026-10-20

- 重绘图鉴详情的八枚通关奖牌：使用内联矢量绘制绶带、刻面金属边、月桂、星形和罗马数字，沿用游戏像素字体；各星级独立配色，五星为绿宝石色、八星为红宝石色。已获得奖牌显示亮色与勾选，未获得保持暗色轮廓；标题旁增加收集数，保留原星级、通关状态和最佳时间说明。
- 奖牌支持键盘焦点、读屏标签及系统减少动态效果偏好；窄屏维持四列排列，不增加素材下载。仅修改表现，不改变通关判定、奖牌记录或宝可梦边框规则。
- “支持”页增加独立的 Gugusb 扩展开发栏目，链接 `https://github.com/Gugusb/pokesurvivor`；明确原项目作者 JPTER78，保留原 Ko-fi、GitHub Sponsors、费用和说明。游戏内弹窗与中英静态支持页均更新，补充中英西文案，原资助配置和全局署名保留。
- 验证：228 项自动测试通过；隔离内存账号实际检查零枚／三枚／八枚奖牌、320／390 像素窄屏、键盘焦点、减少动态效果与支持页链接；截图已目视检查，页面异常为零。测试工具 `tools/qa_medals_browser.cjs`，不修改玩家真实存档。
- 最终构建 `a2fd4a4564` 的中文、英语和西班牙语页面检查通过，修正窄屏状态文字溢出；中英静态支持页的原作者、两种赞助和扩展仓库链接检查通过。标准构建、数据导出、Python 3.14 SEO 生成、源码／构建语法及差异检查通过。备份本地数据库并重启试玩服务，健康接口确认 v0.18.1。

### v0.18.0 — 2026-10-20

- 补齐回旋、径向冲击波、持续光环、地雷、炮台、地面轨迹和扇形 Z；现有十四类输出技能均支持 Z。属性增益技能保持普通效果且不参与 Z 选招；混合槽只施放符合属性的输出技能，全部结束前不恢复普通技能或允许切换。
- 回旋三枚往返斩击；冲击波三轮径向弹幕；光环四秒八次脉冲；地雷六枚环形连爆并终结爆炸；三座炮台十轮跟踪射击、优先 Boss；地面轨迹主动向前铺五块场地，兼容 Z 的 99.9% 移动减速；扇形连续六轮喷射。新类型沿用各招式原有纹理、配色与粒子，保留选择子弹时间、释放无敌、充能和个人冷却。
- 全部 Z 改用按技能等级、超武和施放时攻击力计算的统一强度，普通技能数据不变。每目标每次 Z 的直接伤害上限独立计算；多弹／重叠场地／返回路径分组去重，连锁保留往返视觉但同一轮每目标仅伤害一次。陨石按照初始目标数量分配单颗威力，增加终结冲击；修复环绕内外环扩大后的伤害空隙并扩大实际环绕物。十四类具体参数见 [Z_MOVES.md](Z_MOVES.md)。
- 修正远处小型 Boss 可能位于偶数弹道中央空隙的问题：投射物保持八发扇形，中间两发追踪选定目标；径向波每轮对齐目标射线，扇形采用包含中心射线的奇数弹丸。炮台导引保持自身选定的 Boss，避免途中被近处杂兵吸走。
- 新增全目录一级／满级／超武实际投射物移动及碰撞测量、新类型完整锁定与结束、素材和远端副本无伤害、单目标连锁、重叠上限、静止轨迹及炮台锁定 Boss 的回归。`tools/qa_z_browser.cjs` 使用隔离内存环境，通过 F2、Z 和 1 快捷键实际试玩十四类并保存忽略目录截图；四人形态测试增加径向冲击波、扇形及炮台的全员可见与结束检查。
- 验证：228 项自动测试全部通过；全部 59 个输出招式在一级／满级／超武的固定中立目标直接伤害为基准的 90%–115%，远处小型 Boss 的投射物／径向波／扇形命中回归通过。隔离网页实测十四类完整释放、扣层和结束，最终构建再次实测投射物、径向冲击波、扇形、地雷、炮台与地面轨迹；四人 P2P 实测新增三类全员显示和清理，同时普通／分支进化、Mega、融合 Z、共享充能回归通过，页面异常与战斗中转均为零。
- 构建 `c9d5cf9fd0`、数据导出、Python 3.14 SEO、源码／产物语法及差异检查通过；备份本地数据库后重启服务，健康接口确认 v0.18.0。浏览器均使用隔离内存数据库／独立会话，不修改玩家真实存档、云存档或排行榜。
- 限制：固定中立目标的直接伤害对照不含走位、异常持续伤害、属性相克和融合组合；仍需实际长局平衡反馈。本机 P2P 不代表公网打洞成功率，Z 石正式来源仍沿用开发者试玩。

### v0.17.0 — 2026-10-20

- 联机 Z 充能改为全队共享：任意队员触发普通击杀、精英、Boss／裂隙 Boss 或成功事件充能奖励时，所有已连接且佩戴 Z 石的队员各获得一层；击杀者无需佩戴 Z 石，倒地待复活的佩戴者也保留收益。每人独立三层上限，溢出不储存，释放和冷却仍独立计算。
- 房主对每个来源只进行一次概率判定，沿用原获取概率和定向奖励消息，不增加战斗中转。房主发送前和接收者均按奖励 ID 去重；满层时已处理的来源不能在后续消耗后重复领取。队员收到奖励只增加自己的充能，不再次向全队广播。单人普通击杀归属、初始一层和五秒冷却规则保留。
- 更新中英西游戏更新日志、设置版本号和 Z／难度／P2P 规则文档。新增未佩戴者击杀共享、倒地队员、独立上限、房主与接收端去重、防止队员重复扩散的测试。
- 验证：222 项自动测试全部通过。四个隔离 Edge 会话实测 P2P：无 Z 石房主触发普通击杀后，两个佩戴者各增加一层；精英、Boss、事件共享、独立上限及满层后消耗不重领通过。普通进化、分支进化、房主／队员 Mega 变身还原及融合 Z 同步回归通过，页面异常为零，战斗中转为零。使用隔离内存账号与数据库，奖励入口采用受控随机数，未操作玩家真实存档。
- 构建 `283ba1e8c2`、数据导出、Python 3.14 SEO、源码／产物语法及差异检查通过。P2P 四人传输、重连、全员升级及正式构建双人战斗回归通过。备份本地数据库后重启试玩服务，健康接口确认 v0.17.0、协议 2、P2P 且禁止战斗中转。
- 限制：全队奖励面向当时已连接的成员，沿用现有断线瞬时事件不保证重放的边界；本机 WebRTC 测试不代表公网打洞成功率。

### v0.16.1 — 2026-10-19

- 修复联机普通进化只修改远端物种编号、仍使用旧动画对象的问题。接受合法进化分支后重建实际绘制用动画，保留朝向，并更新身体尺寸、碰撞半径与基础移动速度；重复快照不反复重建动画，原有分支合法性检查继续保留。
- 房主和观察者使用相同的状态/装备校验；先同步本帧物种、Mega、Z 状态，再重放该帧技能。修复 Mega 首帧攻击可能使用旧特效状态、Z 首个状态包与施法事件同时到达时漏播的问题。房主广播校验后的装备值，避免其他观察者再次读取未经校验的原始值。
- Z 远端进入冷却或切换属性时清理残留吟唱条目，避免结束后仍显示光柱/吟唱；本地招式倍率、充能与冷却规则不变。
- 修正星形 P2P 的 HUD：队员观察其他队员时显示“经房主同步”，不再将不存在的队员间直连误报为“正在连接”；延迟仅显示实际测量的链路。
- 验证：220 项自动测试通过；加强普通进化测试，直接断言真实 Animator 的精灵编号、朝向和尺寸，新增观察者 Mega 首帧/还原及融合 Z 首帧/结束回归。四个隔离 Edge 会话通过实际进化选择界面验证两段进化、伊布分支、艾路雷朵分支，所有观察者均实际绘制正确形态；房主喷火龙 X 与队员 Mega 艾路雷朵变身/还原、队员融合水枪/水炮 Z 的全员蓄力与结束同步通过，页面异常为零。
- 构建 `3ac0805b7e`、数据导出、Python 3.14 SEO、源码与差异检查通过；P2P 四人传输回归、重连与最终构建双人实战通过，战斗中转为零。使用隔离内存账号和数据库，仅控制测试样本等级/能量，不修改玩家真实存档；测试工具为 `tools/qa_form_sync.cjs`。升级前备份本地数据库，试玩服务已切换为 v0.16.1。
- 限制：以上联机验证为本机实际 WebRTC，仍不代表公网打洞成功率；不改变无中转、无房主迁移及断线瞬时事件不保证重放的既有边界。

### v0.16.0 — 2026-10-19

- 按用户 4 核 4GB、3Mbps 出口预算提供 P2P 版；原中转版保留为 `v0.15.0` 与 `codex/relay-v0.15`。当前 `main` 使用协议 2，旧版协议 1，不能混合组队。
- 新增玩家间 WebRTC 直连，房主星形拓扑，沿用房主世界模拟及已有装备/战斗校验。自建账号与房间负责受身份校验的握手，双方通道就绪才能开局。禁止客户端 WebSocket 战斗转发，不配置 TURN，不借用原作者服务，不回退到中转。
- 协商编号隔离旧消息；限制信令格式、收件人、大小、频率和总字节，重复就绪不会重复广播。可靠有序通道增加分片、组装上限、背压和重新协商，重连后同步世界。房间与 HUD 显示 P2P 状态、往返延迟，增加直连重试按钮，并更新三语隐私说明。
- 对局心跳仅返回变化的进度，在线状态改为轻量服务器更新，不再周期性上传整份存档。相关更新校验存档版本，合并时保留本机尚未同步的经济变化，防止后台请求吞掉多设备冲突。
- 验证：218 项自动测试通过，涵盖握手授权、双向就绪、拒绝战斗中转、旧协商、无 TURN、握手配额、分片/背压、进度合并和存档冲突。隔离 Edge 实测四人 WebRTC、6 万字符消息、全员升级选卡、重连世界同步、持续 100 余条战斗发送对应 0 条新增握手、房主断线结算；普通心跳响应 292 字节，战斗中转 0。最终构建 `047df1120d` 双人实战通过；账号、双榜、管理员列表和进化方向回归通过，页面异常为零。构建、数据导出、Python 3.14 SEO、源码语法及差异检查通过。
- 控制面合成测试：一万账号、100 个 WebSocket 连接、75 组握手，平均 WebSocket 出口 0.3084 Mbps、在线响应平均 198 字节、排行榜 P95 19.64 ms、RSS 101.3 MiB。是本机合成数据，不是 3Mbps 云服务器并发容量或公网直连成功率保证。
- 限制：仅本机实际直连验证；部分 NAT/防火墙网络会无法组队，需要换网络。3Mbps 仍限制集中加载素材和普通 HTTP 请求，部署应压缩、缓存静态资源；没有房主迁移、完整战斗防作弊和所有断线事件重放。详见 [P2P.md](P2P.md) 与 [SELF_HOSTING.md](SELF_HOSTING.md)。

### v0.15.0 — 2026-10-19

- 排行榜改为“满勋章通关宝可梦数量”和“八星单人生存时间”。八个难度勋章齐全的每个图鉴编号独立计数；正常通关向整条进化家族发放对应星级勋章，涵盖分支进化，继承勋章不伪造其他形态的生存时间。时间榜只接收全程一倍速、非调试的八星单人对局。
- 进化额外奖励改成独立的“进化方向”界面，仅提供三倍收益的永久属性，不抽技能或即时回血。单方向给三张属性卡；两个分支显示两个方向，更多分支随机给三个不同方向。选择后才进化，重抽保留这一模式，受属性上限约束。普通升级、慢启动额外选择与进化奖励分开串行处理。
- 修复进化覆盖已有生命上限加成、实际物种编号未更新和联机缺少相同进化奖励的问题；保留进化前生命比例，更新分支路径、装备特性、Mega 适用形态，并同步给队友。
- 新增自己的 Node.js + SQLite WAL 后端，提供用户名/密码账号、一次性展示并可轮换的恢复码、HttpOnly 会话、服务器存档、挂机事务、逐局计时验证、双倍领取凭据、好友邀请和 WebSocket 联机转发。不加载 Firebase、Google 身份验证或原站 TURN 脚本。
- 管理员从服务器命令行授权；游戏内可搜索用户、封禁/解封、处理举报和删除时间成绩。封禁与角色独立于存档，封禁撤销登录会话和联机连接。注销保留不可登录的账号标识以防复用绕过封禁。
- 勋章、解锁、领取凭据和成绩由服务器保存，客户端普通存档不可覆盖；存档采用版本比较，冲突时明确提示并保留未同步副本。排行榜取消跨账号长缓存，结束上传失败保留重试入口。
- 联机服务器校验房间权限、好友邀请、人数上限和发送者身份；房主端补充技能、状态及命中参数检查，短断线可自动重连并重新同步世界，长期房主断线结束队伍。同步实际进化形态和已保存的特性/装备。
- 修复 Service Worker 缓存认证接口响应的问题，API 禁止离线缓存；增加账号界面、隐私说明和中英西三语文案，移除旧四星榜单提示。
- 验证：全部 209 项自动化测试通过，覆盖特性/存档/难度/进化/Mega/Z/挂机/首次双倍及 10 项真实 HTTP + SQLite + WebSocket 后端集成测试；源码语法和 `git diff --check` 通过；标准构建、数据导出、SEO 生成通过，最终构建 `14c62ad294`。隔离内存数据库中实际浏览器验证两账号登录、双排行榜切换、管理员用户列表、好友邀请/加入、双人战斗、双方升级选择及房主断线后的客机结算。独立无头 Edge 进一步验证最终构建的登录、两榜、管理员列表、实际战斗中的进化卡/重抽/选择后形态，以及源码页的三倍属性应用，页面异常为零。进化规则见 [EVOLUTION_CHOICES.md](EVOLUTION_CHOICES.md)。
- 合成负载验证：10,000 账号、100 个本地 WebSocket 连接，约 8 秒，5 KB/帧、10 Hz、四人一组，测得出口 28.32 Mbps、排行榜 P95 51.68 ms、RSS 127.9 MiB；不是目标云服务器或后期长时对局容量承诺。部署、备份、选型和估算见 [SELF_HOSTING.md](SELF_HOSTING.md)。
- 限制：未部署公网服务；旧本地账号/存档不自动导入公共榜单。战斗仍由房主/客户端模拟，普通经济尚未完整迁移到服务端账本，不能宣称完全防作弊；没有房主迁移，瞬时奖励不能全部断线重放，仍需目标地域公网与长时间压力验证。

### v0.14.0 — 2026-10-18

- 正常对局存活首次超过 20 分钟后，记录通关并弹出胜利选择、暂停战斗：“结束战斗，领取双倍金币”或“继续生存，挑战最强 Boss”。每局只出现一次，Z 吟唱或现有选择结束后再展示；调试／无效／锁定难度不触发。八星显示全部通关。选择继续不消耗机会，后续死亡仍保持胜利。
- 双倍机会按账号与星级保存，每档一次、所有宝可梦共享。旧通关不视为已领取；继续、死亡及普通退出都保留机会。已领取星级的后续弹窗明确改为普通结算。金币在原有难度、幸运等计算完成并取整后 ×2，其他货币不翻倍，结算明细显示胜利倍率。
- 新增领取凭证与钱包／累计金币合并规则，旧档默认未领取，防止合并恢复机会或抹掉支付。领取时完整双倍金额与凭证一起提交：本地保存失败回滚，云账号使用 Firestore 事务、可用时结合 Web Locks，重复点击及并发设备只支付一次；保存失败可重试或继续。联机房主统一选择，队员按自身资格及剩余机会结算；暂停快照持续同步，挡住晚到战斗指令，继续恢复全队。
- 新增三语胜利弹窗及新版本更新日志，注册新界面并在结算时显式关闭，更新设置版本。完整规则见 `docs/VICTORY_CASHOUT.md`。
- 验证：九个测试文件共 191 项通过，包含新增 20 分钟选择、暂停、继续后死亡、最终金币翻倍、同星重复领取、跨宝可梦、保存失败重试、本地账号重新登录、凭证合并、模拟 Firestore 并发／失败、八星 UI、弹窗切换及联机快照／结束消息。独立 8002 游客网页用忽略缓存目录里的受控计时脚本实际验证胜利弹窗中文、继续后死亡仍胜利、下一次仍可领取、240→480 金币、同星后续仅普通结算与领取后关闭弹窗。该测试为受控计时模拟，不宣称人工等待 20 分钟；未操作用户个人存档／云账号／排行榜。
- 构建验证：`node tools/build.js`、`node tools/export_data.js`、Python 3.14 SEO 页面生成与差异检查通过；正式入口加载最新构建 `47f37f0fa7`，控制台未发现错误。关闭临时测试页与 8002 服务，移除受控计时脚本，保留原 8001 服务。
- 限制：云事务使用内存模拟测试，真实线上 Firestore 和真实双设备联机尚未试领；云领取需网络，失败保留机会。游客的领取状态随其他进度一样不跨刷新保留。

### v0.13.1 — 2026-10-18

- 修复单人生存达标后的死亡结算：超过 20 分钟，即使中途通关检查漏执行，也会在结束时根据单人存活计时兜底确认胜利、奖牌和难度解锁；正好 20:00 仍遵循原“超过 20 分钟”规则。30 分钟后被阿尔宙斯杀死不会撤销已经达到的生存目标。
- 将生存目标达标与通关记录资格分开。中途记录角色存活达标，联机已提前倒地的角色不能仅凭队伍继续到 30 分钟而获得胜利。已记录的胜利保留；开发者调试、尚未解锁难度或有效性校验失败仍不新增奖牌／解锁，并在结算说明具体原因。调试局超过目标时显示“已达标，但不计入进度”，不再与未撑过 20 分钟混为一谈。补全中英西文案与设置版本号。
- 验证：八个测试文件共 179 项全部通过。新增正常单人死亡时 19:59.99／20:00／20:00.01／30:01 边界、漏掉中途检查的兜底、调试及锁定难度、联机倒地与已达标保护、校验排除以及真实结算 UI 中文回归。独立 8002 游客页面使用仅存在于忽略缓存目录的受控计时／死亡模拟，实际调用修复后的结束流程与结算界面：正常 30:01 死亡显示胜利，返回菜单确认二星解锁；二星调试 30:01 显示达标但不计入及原因。此为自动模拟，不宣称人工游玩了 30 分钟；不操作用户账号、云存档或排行榜。构建、数据导出和 Python 3.14 SEO 生成通过。
- 限制：上一局是否开启过开发者模式尚待用户确认，原页面已不在浏览器中，不能据此确定该局被排除的原因。本版不根据总最长时间自动补发旧奖牌或解锁，既有存档未改写；正常通关规则的兜底和明确的排除说明从刷新后的新局生效。

### v0.13.0 — 2026-10-18

- 完成八星难度改版：非 Boss 接触型敌人接触玩家后停留至少 0.65 秒，速度降至 2%；1–4 星敌人倾向集中在每 30–50 秒切换的方位、远程行为相对权重降为 1:8，生成速率和数量上限保留。1–3 星敌人速度 ×0.67、1–2 星伤害 ×0.5、1 星生命 ×0.8；2／3／4／5 星的递进词条已补中英西三语。
- 取消相邻星级固定生命／攻击倍乘，改为有两分钟起步期的三次饱和成长曲线；高星增长更快、上限更高。普通怪、Boss、裂隙 Boss 及最终机制的初始成长引用统一难度函数，保留原波次、基础平衡、联机和最终翻倍机制。结算金币、捕获率与新紫色宝藏金袋掉率按 1–8 星从 ×1.00 增至 ×2.60。公式、各星级上限和时间对照表见 `docs/DIFFICULTY_REWORK.md`。
- 随机精英 1–5 星概率 0.5%，6–8 星 1%；生命 ×5、攻击 ×2、体型 ×1.5、紫色环绕特效、经验 ×5、普通掉落五次判定。召唤小怪、宝藏逃跑怪同样可成为精英，固定逃跑怪掉落 ×5；替换旧的接近数量上限时隐形加属性规则。联机同步精英标记及最终数值，客户端不重复乘算。
- 7 星每张升级选项 15%、8 星 20% 概率污染，紫框和代价提示，选择才扣本局基础最大生命 10，最低保留 1；刷新不扣，Mega 放大状态下等价扣除。8 星实际受伤 10% 概率触发清除临时增益与 50% 减速 2.5 秒、隐藏冷却 5 秒，保留永久升级和成长，尊重负面／减速免疫；修复天气扣血绕过 Z 与开发者无敌。
- Z 石开局 1 层、最多 3 层充能，同槽一次释放消耗一层、取消选招不消耗；完整释放后冷却 5 游戏秒，不随冷却恢复次数。普通击杀概率与该难度普通捕获率相同（0.2%–0.52%），精英 5%，成功特殊事件 80%，Boss／裂隙 Boss 100% 补一层；护送失败无奖励。房主发送带 ID 的定向奖励，客户端去重；Boss 和事件奖励全体存活佩戴者，其余给最后一击归属者。保留七类长吟唱、无敌、子弹时间和原版特效。
- 开发工具新增本局难度切换、精英生成与充能 +1；立即就绪会补满三层，原 2 秒冷却开关保留但不自动补次数。仅单人可用，不改变账号难度解锁，调试局不解锁奖牌／不提交排行榜。更新 `docs/Z_MOVES.md`、中英西游戏更新日志与设置版本号。
- 验证：八个测试文件共 174 项全部通过，覆盖三次成长与上限、实际生成数量不变、低星方向分布及换向、远程权重、接触停留、精英属性／掉落／联机同步、金币结算／捕获／宝藏、污染扣血、八星增益清除与天气无敌、Z 所有充能来源和网络重复奖励。独立 8002 游客页面检查源码与正式构建：精英放大与紫环、初始 Z 1/3、施放扣到 0/3、污染中文紫框、刷新无扣血、选择后最大生命 83→73、正式构建裂隙 Boss 奖励后 1/3→2/3、菜单和更新日志中文；两入口控制台未发现错误。`node tools/build.js`、`node tools/export_data.js`、Python 3.14 SEO 生成通过。测试未连接云存档／排行榜，临时测试页关闭，原 8001 服务保留。
- 限制：本次验证为短局和自动化模拟，未人工游玩完整 20 分钟平衡，也未真实双设备联机；新概率／成长参数需后续长局调校。Z 石正式来源和其余八类 Z 技能仍待设计。构建沿用工具链，显示原有 Node 子进程 shell 参数弃用提示，不影响产物生成。

### v0.12.2 — 2026-10-18

- 投射物 Z 从 5 发增加到 8 发，在原 120° 扇形内对称、等间隔发射，沿用尺寸 ×5、伤害 ×20、弹速 ×3、对敌穿透 +999 与原版特效。Z 投射物不再被墙壁、不可破坏的场景障碍阻挡，命中可破坏物仍造成伤害，但不消耗穿透次数；普通和敌方投射物保持原有阻挡规则。
- Z 选招及整段释放期间，自身普通移动速度额外乘以 0.001（减速 99.9%）；减速免疫不会抵消该施放惩罚，冰面不会保留之前的滑行惯性。取消选招或释放结束后恢复原移速，冲刺 Z 仍执行原设定的技能位移。
- 验证：157 项回归测试通过，新增覆盖穿墙及实体障碍后命中敌人、障碍不消耗穿透次数、普通投射物仍被墙阻挡、蓄力／释放减速与结束恢复、减速免疫、冰面惯性及完整冲刺距离。独立端口游客正式构建实际检查八枚原版火焰素材齐射、Z 选招时持续移动的限制，控制台无运行错误；构建、数据导出、Python 3.14 SEO 生成及差异检查通过。
- 限制：真实双设备联机仍未试玩，远端视觉沿用相同八发生成逻辑；其余未设计 Z 类型继续保持未开放。

### v0.12.1 — 2026-10-18

- Z 招式改为共用普通技能特效：能量柱复用像素光束与对应水滴、冰晶、火焰、念力环等流动粒子，随宽度放大 4 倍；环绕共用原有精灵、朝向及动画；陨石共用预警阴影、落下轨迹与岩石／冰晶素材，尺寸放大 3 倍。近战保留撞击、牙齿、爪痕、藤叶等特效，冲刺恢复对应残影素材。光束按可见区间绘制，避免 99 倍长度带来的离屏逐像素开销；伤害、范围、时长及无敌参数沿用上一版。
- 新增 Z 键启动／取消 Z 蓄力，HUD 标出 Z，F 保留兼容；输入框内不触发，未佩戴 Z 石时按 Z 不触发 Mega。
- F2 面板新增「Z 技能冷却固定 2s」开关，默认关闭、不写存档。开启即将当前剩余冷却限制为最多 2 游戏秒，此后每次完整释放结束都使用 2 秒冷却；施放时长保持原规则。仅单人开发者模式有效，关闭开发者模式会清除开关，调试局不提交排行榜。
- 验证：154 项回归测试通过，包括五种能量柱材质、三种环绕、三种陨石及不同近战／冲刺原素材，Z 快捷键与文本输入保护、重复释放的 2 秒冷却及单人限制。独立端口游客页面实际检查 Z 水炮、冰冻光束和双层叶片环绕；正式构建试玩原版岩石陨石，并按 Z 连续释放两次冲刺，确认均进入短冷却，控制台无运行错误。构建、数据导出、Python 3.14 SEO 生成和差异检查通过。
- 限制：真实双设备联机仍未试玩；Z 石来源和其余八类 Z 规则继续待设计。调试短冷却在联机时禁用。

### v0.12.0 — 2026-10-18

- 新增与 Mega 石互斥的属性 Z 石及图鉴装备入口，首版仅通过开发者面板获取。开局就绪，按 F 或点击 Z 石选招，匹配属性的七类技能进入 Z 蓄力，同槽多个匹配技能全部释放。选招时全员及世界 0.1 倍速，施放者从选招至释放结束无敌；普通施法与切换锁定到全部 Z 技能结束，随后冷却 180 游戏秒。拾取普通道具转为经验，延后升级与道具选择，保留中文、西语和英语。
- 实现投射物五发巨弹、三圈近战、固定方向光柱、双层反向环绕、持续连锁、穿地形冲刺及 30 颗陨石。按用户补充，近战三圈后蓄力 1 秒，追加半径 4.5 倍、30 倍伤害的圆形重击；冲刺结束后额外无敌 2 秒。同槽较短技能结束后不会重复瞬移或重置保护时间。
- 新增 F2「Z 招式试玩」：33 个支持的基础招式可一键替换并装备匹配 Z 石，可生成敌群、Boss，重置 Z 冷却；调试只允许单人，调试局不提交排行榜。联机加入 Z 状态、特效与选招减速同步，视觉副本不重复伤害。
- 验证：148 项特性、选卡、Mega、进化、难度、挂机与 Z 回归测试全部通过；构建、数据导出、Python 3.14 SEO 生成及差异检查通过。独立端口游客网页逐类试玩七种 Z，确认光环、特殊槽位、选招、持续锁定及结束冷却；用致命伤害调试按钮实际验证蓄力无敌，控制台无运行错误。正式构建首页及游客入口正常；检查更新说明时修复原有更新面板忽略中文语言的问题。
- 限制：Z 石正式获取方式和其余八类 Z 效果待设计；真实双设备联机未试玩，已验证远端视觉不重复伤害及共享子弹时间逻辑。具体参数与操作见 `docs/Z_MOVES.md`。

### v0.11.0 — 2026-10-17

- 实现用户设计的正义之心、恶作剧之心、不服输、涡轮火焰、兆级电压、沙之力、强行、下载、蓄电、不挠之剑、不屈之盾、无形拳和电晶体；威吓重做为近战命中附加 3 秒呵退（移速 -50%、攻击伤害 -25%）。新增 15 只宝可梦的 18 枚勋章，总计 57 只、81 枚，开放阿罗拉和伽勒尔特性卡池。
- 按用户后续调整，无形拳改为有盾目标上每次近战 30% 概率穿盾，成功时伤害增幅 +20%；失败时正常扣盾，无额外加伤，联机由主机判定一次。
- 攻击力和伤害分别同区相加，特性减伤在原有减伤后乘算；同步调整攻击卡、道具、祭坛、Mega 与联机结算，保留技能身份以区分近战和投射物，避免重复加成。
- 小幅成长默认：不挠之剑每级攻击增幅 +2%；不屈之盾每级额外承伤倍率 ×0.99；下载按五项永久属性相对基础的成长倍率比较，最低项获得基础量级 2% 强化（减伤为承伤 ×0.98），平手随机。自然、连续、联机共享和调试升级接入同一特性成长，刷新及额外选卡不触发。
- 验证：132 项特性、升级、Mega、进化、难度、挂机及素材回归测试通过；构建、数据导出、Python 3.14 SEO 生成、差异检查通过。独立端口游客网页实际验证正式构建、中文新地区卡池、指定蓄电抽卡与宝石扣除、自动装备及局内电属性免疫回血。
- 限制：真实双设备联机未试玩，已覆盖命中协议、护盾概率与伤害分区模拟测试。玩家降攻击尚无自然敌人来源，通过统一接口验证不服输；未指定沿用的其他特性和形态专属特性仍待设计。详细规则见 `docs/ABILITY_DESIGN_UNOVA_GALAR.md`。

### v0.10.7 — 2026-10-17

- 局内进化时按当前形态读取图鉴个体值；图鉴未收录的形态固定使用 `1/1/1`。
- 验证：个体值、能力和 Mega 相关 80 项测试通过；构建、数据导出、SEO 生成和差异检查通过。

### v0.10.6 — 2026-10-17

- 同一进化链的宝可梦共享局外强化，并自动合并旧存档中各形态的最高等级。
- 每个强化属性新增“一键强化”，按逐级费用一次性升至满级。
- 最终形态装备 Mega 石时，本局整条进化路线隐藏普通道具栏，拾取道具转为经验；最终进化前不积累能量，也不能通过击杀或调试充能提前发动 Mega。分支进化按所选路线匹配进化石。
- 局内每次进化按当前形态读取图鉴个体值；图鉴未收录的形态使用 1/1/1，之后收录才会使用该形态记录。
- Mega 结束后恢复本局当前的最终形态及属性，修复恢复为开局形态的问题。
- 验证：能力、Mega、进化、挂机及难度的 103 项测试通过，覆盖分支强化迁移、存档合并、精确扣费和重复购买、低阶形态限制及进化后恢复；构建、数据导出、SEO 生成。独立游客网页实际验证一键强化与共享等级、桌面及移动布局，以及 6/15 级进化、F 键发动 Mega 和结束恢复。
- 限制：联机只做协议模拟测试，未做双设备试玩；现有联机升级流程仍未接入局内物种进化。

### v0.10.5 — 2026-10-17

- 图鉴详情将每项个体值放到对应的生命、攻击、速度属性行最右侧，略收窄属性名称列以提前进度条起点。
- 个体值 1–10、11–20、21–29 分别使用浅红、浅黄、浅绿；30–31 使用流动彩色文字。
- 验证：`node --test tools/test_abilities.cjs`、构建、数据导出、SEO 生成、`git diff --check` 和本地图鉴布局检查。

### v0.10.4 — 2026-10-17

- 重复获得宝可梦时，比较新抽取的三项个体值并逐项保留最高值；抽卡结果、特性抽卡中的宝可梦奖励、局内捕获和闪光捕获会在个体值确实提高时，于宝可梦图标旁显示上升箭头。新收录物种不标为提升。
- 为存档发放接口、个体值比较和捕获结果增加自动回归覆盖；更新中英文玩家更新日志、中文词典和设置页版本号。
- 验证：`node --test tools/test_abilities.cjs`、构建、数据导出、SEO 页面生成和本地网页流程检查。
- 已知限制：未推送前不能声称远程版本已同步。

### v0.10.3 — 2026-10-17

- 全面精简玩家可见的新功能说明：特性、Mega、特性抽卡、难度、挂机收益和调试面板只保留必要的功能提示，隐藏内部倍率、概率、冷却、范围、保底次数和完整强化规则。
- 保留抽卡概率表、实时状态和调试操作标签等必要信息；图鉴个体值仍直接显示 1–31。
- 设置页版本号更新为 `0.10.3 · 2026-10-17`，同步简体中文、英语和西语映射。
- 验证：特性测试、构建、数据导出、SEO 生成和 `git diff --check` 通过；本地页面完成菜单、图鉴、抽卡、难度、设置和调试说明冒烟检查。
- 已知限制：真实双设备联机仍未在本版本重复测试；远程推送需网络可用。

### v0.10.2 — 2026-10-17

- 图鉴详情中的个体值现在只显示 HP、攻击、速度三项 `1–31` 数值，不再显示内部修正倍率；战斗属性计算保持不变。
- 验证：个体值、进化、特性、升级和难度自动测试通过，构建产物已重新生成。

### v0.10.1 — 2026-10-17

- 将进化数据扩展为本地图鉴中全部可进化物种：从 PokeAPI 生成 318 条进化链、775 条物种路线，保留伊布等分支进化的目标路线；所有路线均从首形态开始。
- 统一进化等级：6 级进入第二形态，15 级进入最终形态；两阶段链在 6 级直接进入最终形态。进化只替换基础属性，并额外提供一次技能选择。
- 从任意已拥有的进化形态开局时，按所选图鉴条目读取 IV，进化沿用这组 IV 的逐项最大值记录；新形态精灵在切换前预加载。
- 验证：进化路径完整性检查通过（966 个图鉴物种、775 个可进化物种、318 条链、0 个非法路径）；个体值、进化、特性、升级和难度自动测试通过。构建、数据导出和 SEO 页面已重新生成。
- 已知限制：分支路线按玩家在图鉴中选择的目标形态确定；进化条件仍只按等级处理，未实现道具、交易或时间条件。

### v0.10.0 — 2026-10-17

- 加入基础个体值：每只图鉴记录 HP、攻击、速度三项 1–31 个体值，重复获得逐项取最大；详情页显示个体值与倍率，旧存档自动补齐。
- 加入统一等级分档进化初版：覆盖主要御三家、伊布、快龙、火球鼠、水水獭和木守宫/火稚鸡/水跃鱼三条链，约在前五分钟完成两次进化；进化只更新基础属性并额外给一次技能选择。
- 加入捕捉初版：普通敌人 0.2%、首领和裂缝敌人 5% 概率捕捉；先记录到本局结算，结束时写入图鉴并展示。简化新增功能描述，避免把内部机制全部暴露给玩家。
- 验证：70 项既有特性/难度测试和新增个体值/进化测试通过；构建产物已同步。其余进化链在 v0.10.1 补齐。

### v0.9.2 — 2026-10-17

- 修正 v0.9.1 的错误缩放：上一版把整体下调实现为压平每星成长，反而抬高了一至三星难度。现恢复相邻星级 ×1.05/×1.03 原始成长，整条曲线统一乘 0.7（生命）与 0.8（攻击），所有星级同步降低约 30%/20%。难度测试 13 项通过，构建产物与游戏内更新日志已同步。

### v0.9.0 — 2026-10-16

- 开始游戏旁新增一至八星难度选择。保留相邻星级敌人生命 ×1.05、攻击 ×1.03 的原始成长，整条曲线统一缩放：生命 ×0.7、攻击 ×0.8（四星即旧版数值再乘 0.7/0.8）；普通敌人、首领、裂缝/Mega 首领、召唤物及最终审判攻击统一适用，联机复制不重复叠乘。账号从一星逐级解锁，正常生存严格超过 20 分钟立即通关，之后可继续生存。
- 每只本体独立记录八枚奖牌与逐星最长时间；首胜金框、通关五星绿宝石框、八档奖牌全齐红宝石框，应用于主菜单伙伴、图鉴格子及详情。图鉴显示该宝可梦挑战过的最高星级与对应最长时间。调试/跳时局不授奖，不把历史无难度纪录追溯为通关。联机按房主选择与全员共同解锁上限取最低难度。
- 已注册账号新增挂机系统：普通图鉴权重 1、闪光权重 10，金币按平方根曲线从 100 增长至 5000／小时；闪光数量决定单抽券期望 1–5／小时、特性宝石期望 0.5–2／小时。券与宝石随机结算，金币小数累积；无离线时长上限，前台活动不产出，退出/后台后返回自动结算。主菜单增加产出与结算详情，游客不发收益，首次进入仅开始计时。
- 挂机保存离开时费率、计时游标与累计已结算金额；本地支持 Web Locks 串行结算，云账号使用 Firestore 事务，重叠区间只结算一次。合并较新旧客户端时补入尚未见过的离线奖励，不重复合并；云结算失败不先发奖、不推进游标，后续重试。
- 加入正式 1×／2×：暂停菜单按钮或 V 键切换，每局默认一倍速，联机由房主设置。二倍速以两次正常物理步推进战斗/冷却/生存计时，支持正常通关；挂机仍按现实时间。原榜服务端按现实时间校验且没有难度分榜，所以仅四星、全程一倍速、未调试的正常局提交原榜，其他局正常保留通关记录并显示榜单条件。
- 存档 v6，迁移与合并新进度；中/英/西语文案、更新日志和设置版本同步。构建版本指纹纳入 CSS，并为 CSS 链接加指纹，修复浏览器缓存旧样式导致新难度布局无样式的问题。完整规则见 `docs/PROGRESSION.md`。
- 验证：113 项自动测试通过，含难度倍率、远程/召唤物只叠乘一次、20 分钟边界、奖牌/宝石框、注册存档、双倍速计时和榜单资格、挂机端点/递减收益/随机期望、小数结转、离线重登、前台无收益、并发云事务及失败重试。最终构建 6fd5933a3e、数据导出及 SEO 生成通过，构建语法及差异检查通过。
- 本地网页使用独立注册测试账号，实测一星选择/其余星级锁定、难度与开始按钮并排、真实退出重登自动到账 13 币与 1 宝石、挂机费率面板、图鉴八枚奖牌、暂停菜单 2× 与 V 键恢复 1×。三档边框通过真实图鉴组件的独立内存夹具预览，未伪造正式通关；最终网页无 error 日志。
- 限制：未真实双设备联机/云端试玩，相关路径为协议/事务模拟；没有完整连续实玩二倍速十分钟，通关边界采用自动计时验证。挂机使用客户端现实时间，服务器权威时钟尚未接入；异常关闭与前台心跳最多约 30 秒计时误差。没有部署站点、修改云规则或生产服务。

### v0.8.1 — 2026-10-16

- 优化升级奖励：输出技能、被动永久属性卡、属性增益技能按基础类别权重 5∶3∶2 抽取，再在类别内部加权选卡；使用完整合法候选池，避免候选数量改变类别比例。保留学习范围、技能禁用、栏位、增益技能数量和属性提升次数上限。
- 已学未满级技能权重从 2 起，每升一级 +0.75，新技能为 1。取消超武进化卡原先必出，权重改为 0.75，并对所在类别同步折减权重，保证满栏只剩一张超武输出卡时降权也有效；进化条件和实际效果保留。
- 每次展示都计一轮，包括刷新及慢启动额外选择：上一轮缺少已学技能升级时，下一轮至少补一张。已满级技能不参与保底；全部满级时解除保底，新技能恢复可升级后重新计数。按玩家对象独立记录，新局重置，融合及增益技能升级也适用。详细参数见 `docs/LEVELUP_CHOICES.md`。
- 验证：90 项自动测试通过（新增 10 项，含 30,000 次类别抽样、2,000 轮连续保底、真实刷新 UI、满级/满栏/融合/增益技能及唯一超武输出候选）。最终构建 e1a4c53f3a、数据导出及 SEO 生成通过。游客局实测正常升级、刷新、下一次升级；最终构建出现首轮三张全为新技能，刷新后出现已学火花升级卡，刷新次数正确扣除，浏览器无 error 日志。
- 补充中/英/西语游戏内更新日志。限制：5∶3∶2 是普通候选齐全时的基础类别概率，保底、无可用候选及超武降权会改变实际比例；不是每组三张的固定配额。联机沿用相同本地选卡入口，本轮未做真实双设备联机试玩；不修改永久存档，不部署站点。

### v0.8.0 — 2026-10-16

- 正式实现 36 个基本动作达标形态的 Mega 进化：每个正常裂缝有 20% 概率遇到等概率选出的 Mega 首领，击败后独立 5% 概率获得对应永久进化石；主菜单宝可梦详情中装备，旧版 4 个部分完成形态继续只供预览。保留原素材、许可证和署名，新增固定 PokeAPI 提交的形态类型数据，运行时无外网依赖。
- 能量上限 120，自然每秒 +1，击杀额外 +0.1、额外速率上限每秒 0.25；满能量按 F 或点击技能左侧按钮变身 60 秒，期间停止充能，基础完整循环 3 分钟。变身生命上限 ×1.3、输出 ×1.5、最终承伤 ÷1.3，类型按原形态变化，变身/还原保持生命比例，变身击退附近敌人及首领。
- 为全部 15 类技能加入临时强化和粉紫/青白特效：投射物及回旋穿透 +3、尺寸 +30%，近战冷却推进 ×1.5，能量柱宽度 ×2，陨石数量及连锁目标 ×2，环绕半径 ×1.3/速度 ×2，冲击波范围 +30%，光环/地雷半径 ×1.3，炮台射速 ×2，冲刺结束后 0.6 秒额外减伤 70%，轨迹额外伤害 ×1.4，扇形冷却 -25%，增益有效层数 ×2。具体规则见 `docs/MEGA_EVOLUTION.md`。
- 按用户实测反馈修正携带栏：携带 Mega 石即以 Mega 按钮替代普通道具栏，充能及还原后也不显示普通道具栏。普通道具拾取直接转换为当前等级基础升级所需经验的 25%，再应用经验倍率，不弹选择框；无石玩家保留原装备流程。修正按钮组及羁绊标记的位置，避免图标重叠。
- 存档升级至 v5，保存石头收藏及各本体装备，兼容旧档和收藏合并；联机同步携带石、变身、形态首领、击杀充能与掉落，普通道具转经验由房主统一结算一次。增加单人开发者获得/装备石头、充能、结束/推进计时、指定 Mega 裂缝和掉石、测试普通道具拾取工具，调试局不上榜。补充中/英/西语界面与游戏内更新日志。
- 验证：80 项自动测试通过，覆盖特性回归、素材预览、存档、36 形态类型、15 类技能、实际命中与冷却、概率边界、联机协议、经验转换及 320/758/1280 宽度 HUD 布局。构建（303e45cc1a）、数据导出和 SEO 生成通过。游客局实测 Mega 首领/掉石/正常详情装备、F 与鼠标变身、生命倍率、特效和还原；最终玩法构建实测道具转为 15 XP、无选择框、无普通道具栏、按钮不重叠，浏览器无 error 日志。
- 限制：联机为协议模拟验证，未做真实双设备测试；已释放的子弹/场地保留施法时的几何参数，统一伤害倍率按命中时状态结算。基本达标形态仍可能借用同形态的兼容动作。重复进化石不叠加、不返还货币。本轮未部署站点或修改生产服务。

### v0.7.0 — 2026-10-15

- Mega 素材范围扩展至全世代，按固定 SpriteCollab 快照的 `sprite_complete >= 1` 导入全部 36 个基本动作集达标形态；新增城都 4、神奥 4、合众 2、卡洛斯 4、阿罗拉 2、帕底亚 1，共 17 个。保留旧版 4 个部分完成预览，共 40 个可用形态，36 个有异色，532 张 PNG，约 4.76 MiB。
- 完整目录登记 96 个独立形态，X/Y/Z 独立计数，异色及替代配色/画法槽不重复计数。56 个未加入：54 个源库无局内动画，超级头巾混混与超级摔角鹰人有部分动画但未达基本标准。目录保留原始颜色玛机雅娜与米立龙姿势的独立槽，未把原始回归计为 Mega。
- 新增 `docs/MEGA_CATALOG.md` 逐项中文清单。开发者下拉列表区分基本、完整、旧版部分预览、未达标准与缺少动画；保留单人限制、视觉预览、恢复本体和不上榜规则。导入器记录源完成度，校验复用同一快照的既有文件，避免重复下载；保留各形态画师署名和动作映射。
- 验证：64 项自动测试通过；全部 532 张 PNG 的完整性、尺寸、时长、锚点、SHA-256 校验通过，全部 76 个原/异色组合的七类动作八方向取帧通过；40 个形态均有可用本体，逐项应用/还原保持战斗参数。构建（5a340a641b）、数据导出和 SEO 生成通过。本地最终构建游客实测超级路卡利欧应用/还原、异色超级米立龙及远程动作、40/96 列表状态，浏览器无 error 日志。
- 限制：正式 Mega 进化条件、获取与强化机制仍待用户设计，入口继续为开发者面板。基本达标不保证每种动作都有独立素材，缺少射击/倒下等时仍复用同形态兼容动作；仅超级大嘴娃达到源库最高完整级。

### v0.6.0 — 2026-10-15

- 按用户要求导入第一、第三世代 Mega 素材，正式 Mega 进化机制留待后续设计。固定 SpriteCollab 源提交，独立保存于 `assets/mega/`，不替换原本体素材。
- 43 个 Mega 形态条目中，23 个有可预览素材、20 个暂无局内素材；其中 22 个有异色，共 315 张动画 PNG，约 2.63 MB。所有文件附源目录、画师、动作借用记录和 SHA-256，更新总署名入口。
- 调试面板增加 Mega 列表、选择本体、局内应用/还原外观、异色及七类动作播放；HUD 明确标记素材预览。数值、属性、特性、技能、碰撞半径和正常抽卡/存档物种不变，关闭调试或进入联机恢复本体；预览局不上榜。
- 精灵渲染器支持独立形态素材路径与元数据，保留本体加载方式。新局不继承上一局的预览状态，未定义 Mega 的获得、消耗、持续时间或强化规则。
- 验证：原有 57 项测试及新增 6 项 Mega 测试全部通过；315 张 PNG 的几何、锚点、时长及校验和检查通过，全部 45 个原/异色组合、七类动作和八方向取帧验证通过。构建（965ef1dedc）、数据导出和 SEO 生成通过；浏览器实测超级喷火龙 X、超级沙奈朵、异色超级烈空坐与恢复本体，该构建无 error 日志。
- 限制：20 个形态缺少源素材；超级蜥蜴王、超级风铃铃等动作不完整，按同形态兼容动作借用并明确标注。完整列表与操作说明见 `docs/MEGA_PREVIEW.md`。本轮未实现正式 Mega 系统，未做真实双设备联机测试。

### v0.5.0 — 2026-10-15

- 实现用户本轮设计的沙隐、粗糙皮肤、心灵感应、引火、慢启动、湿润之躯、梦魇、多属性、胜利之星；重做火焰之躯并加强飘浮。细节见 `docs/ABILITY_DESIGN_SINNOH_UNOVA_KALOS.md`。
- 神奥 15 只五星宝可梦新增 20 枚勋章，合众比克提尼新增胜利之星，总计 42 只、63 枚。各地区独立保底与原物种概率保留；合众未设计物种仍抽出宝可梦，页面明确展示未全部开放及五星奖励保底。
- 沙隐复用轻金属的每层 +20% 移速、5 秒、最多 3 层加速；沙暴生效时立即及每秒增加/刷新，天气结束后按剩余时间消退。沙暴伤害免疫不影响其他天气伤害。
- 火焰之躯不再掷 30% 概率，接触受伤后对周围 120 范围施加击退与 5 秒灼伤，共用 1 秒隐藏冷却；保留既定灼伤总伤害与 Boss 击退豁免。粗糙皮肤朝攻击者发动等级 1 撞击，不占技能槽，不修改正常技能冷却。飘浮不主动引爆地面陷阱，其他单位仍可触发附近陷阱。
- 心灵感应匹配自身任一属性始终减伤 50%，实际扣血且存活后恢复 5% 最大生命，仅回血冷却 1 秒。引火由实际火属性伤害触发攻击 +50%／5 秒，重复刷新不叠加。
- 慢启动经验 ×0.7，按现有联机经验平均规则纳入团队计算；每次升级独立以 50% 概率连续选择两次，不额外升级、不递归判定。联机本地完成所有选择后才通知队伍完成。
- 湿润之躯在有效雨天清除/免疫所有现有玩家负面效果（陷阱、地形、天气减速），不抵消伤害；被气闸抑制时失效。梦魇对所有来源减速中的敌人每秒扣除 5% 当前生命，按现有伤害整数规则结算，多个梦魇不叠加。
- 多属性忽略属性克制表，天气倍率仍有效；全部伤害减免/增伤覆盖环境与玩家造成的持续伤害，联机伤害权威端只增幅一次。胜利之星统一提高自身非环绕投射物速度 30%，回旋镖保留原去程半径并提高返程速度。
- 调试伙伴/勋章列表自动包含新内容，增加同属性和火属性伤害测试按钮；保持默认关闭、仅单人调试及调试局不上榜规则。
- 验证：57 项自动测试及源码语法检查通过；构建、数据导出、SEO 生成通过。本地构建版浏览器验证神奥沙隐与合众胜利之星指定抽取、宝石扣除、沙暴加速三层、引火助燃 +50%／5 秒、慢启动同等级连续两次选卡与恢复战斗，以及合众未全部开放说明。修复实测发现的无天气空对象访问，并补充天气开始前/清除后的回归检查；最终构建（833183a82c）未出现 error 日志。
- 限制：真实双设备联机未实测；合众其余新特性和卡洛斯、形态特性等待用户设计。

### v0.4.0 — 2026-10-15

- 按用户设计实现城都、丰缘 20 只五星宝可梦的 31 枚特性勋章，总计 26 只、42 枚。压迫感、精神力、紧张感、多重鳞片复用既定规则；每只只装备一枚。
- 开放关都、城都、丰缘特性抽卡；共享宝石余额，各地区独立保底，维持各物种原抽取概率、重复勋章返还 300 金币和普通宝可梦抽卡行为。
- 天气特性首次于 40 秒触发，之后每 40 秒召唤 20 秒天气；气闸抑制全场天气伤害、减速、属性倍率和雾天暗角，但天气继续计时。确实无天气时，气闸暴击倍率由 1.5 提高至 2.25。
- 再生力在无伤 5 秒后每秒恢复 5% 最大生命；自然回复开局免疫陷阱/地形/天气减速，受伤失去免疫，无伤 20 秒恢复。实际扣血（含环境和生命宝珠）会重置无伤计时，闪避及无敌挡下的伤害不会重置。
- 懒惰按每四次有施法冷却的技能触发一次：第四次自身冷却翻倍并恢复 5% 最大生命；融合槽内每个技能分别计次，持续环绕不计作反复施法。
- 威吓命中施加 3 秒害怕，伤害降低 20%，刷新而不叠加；普通攻击、飞弹和预警范围攻击均接入。天恩每次有效伤害有 10% 概率等概率施加减速/普通灼伤/中毒/静电/紧张/害怕，伤害与击杀归属包含玩家造成的持续伤害。
- 自信每层 +10% 攻击、3 秒独立计时，最多 5 层，满层新增时替换最早到期层；轻金属每层 +20% 移速、5 秒共用计时，最多 3 层，重复刷新。两者与同属性技能 buff 的百分比加成相加。
- 恒净之躯延长技能增益与祭坛效果 50%，不延长受伤无敌或永久强化；结实在致命伤害时保留 1 HP 再回复 50%，仅实际地表阶段变更刷新次数，进出裂隙均不刷新；冰冻之躯仅在未被气闸抑制的雪天回血。
- 飘浮穿越实体墙壁/障碍，重叠期间禁止新施法并清除环绕弹，已发出的普通投射物与已放置场地仍继续；活动技能冷却继续。起止各减速 70% 持续 0.3 秒，持续穿越减速 50%，两档不叠乘。裂隙与审判场地边界仍受原有夹限约束。
- 增加特性状态 HUD、害怕图标和调试天气/受伤/致命伤害按钮；修复队友视觉投射物重复造成伤害。联机扩展天气请求、害怕状态、击杀归属和自信层数通知。
- 验证：`node --test tools/test_abilities.cjs`（43 项通过，包含全部新特性、分区卡池、存档兼容和联机协议模拟）；源码与构建产物语法检查、构建、数据导出、SEO 生成通过。本地构建版浏览器验证城都/丰缘指定勋章抽取及宝石扣除、飘浮穿越与移速状态、结实救命和地表阶段刷新、气闸天气抑制，浏览器无 error 日志。真实双设备联机尚未验证。

### v0.3.0 — 2026-10-15

- 快龙新增精神力、多重鳞片两枚勋章，总数由 9 枚增至 11 枚；每只同时只能装备一枚。旧存档保留原有内容，不自动发放新勋章。
- 精神力：所有已学技能持续冷却，未选中技能冷却到 0 后保持就绪，仍仅执行当前选中槽；包含融合槽内技能，不重复减少当前槽的冷却，不改变持续环绕技能行为。
- 多重鳞片：满血时，对接触、远程及阿尔宙斯攻击的最终伤害减半；受伤后失效，治疗回满后恢复。地形、天气等环境伤害不减免。
- 特性抽卡将快龙奖励替换为它的两枚等概率勋章；保留原种类抽取概率、独立保底、单抽/十连消耗和重复返还。普通宝可梦抽卡继续产出快龙。
- 调试伙伴、勋章和解锁五星工具包含快龙；更新中英西说明与五星保底文案。
- 城都、丰缘五星宝可梦及原版特性整理见 `docs/ABILITY_DESIGN_JOHTO_HOENN.md`，待用户逐项设计后开发。
- 验证：`node --test tools/test_abilities.cjs`（25 项通过，含后台/融合技能冷却、满血减伤与回满重触发、阿尔宙斯攻击分类与雪隐兼容、快龙卡池替换/重复返还、普通抽卡与存档重登）；源码和构建产物语法检查；构建、数据导出、SEO 生成；本地构建版浏览器完成两枚快龙勋章的指定单抽、消耗、互斥装备、学习第二技能及实战切换，浏览器无 error 日志。
- 限制：联机仍仅做协议模拟验证，未做真实双设备测试；城都和丰缘特性处于设计阶段，本版本未开放对应勋章卡池。

### v0.2.1 — 2026-10-15

- 调试面板新增视野滑块：1× 至 2×，默认 1.5×，即时改变世界可见宽高，随窗口缩放保持倍率；关闭开发者模式或进入联机恢复正常视野。偏好单独保存在本机。
- 金币、单抽券、十连券、特性宝石均可输入数量并增减；余额不低于 0，拒绝小数和无效输入，立即保存并刷新抽卡页余额，不影响保底和勋章。
- 快龙在源码中为五星稀有度而无传说标记，因此 v0.2.0 未加入特性勋章。用户提出按游戏最高档奖励纳入；精神力、多重鳞片等待逐项确认实现规则后开发。
- 验证：`node --test tools/test_abilities.cjs`（21 项通过）；构建、数据导出、SEO 生成通过；本地源码页验证四种货币增减和余额归零，构建版实际验证 1×/1.5×/2× 战斗视野及货币更新，浏览器无 error 日志。

### v0.2.0 — 2026-10-15

- 第一世代五只传说级宝可梦新增六种特性，拆分为九枚独立勋章；每只只能装备一枚，拥有宝可梦不自动解锁特性。
- 特性宝石初始赠送 10 枚，每击败一个裂隙 Boss 获得 1 枚。特性抽卡复用原有页面和动画，仅开放关都，普通奖励保留，五只传说的奖励替换为各自勋章；余额、保底与普通卡池分开。
- 迁移存档至 v4；保留宝石消费、勋章收藏、装备选择。初始赠送仅发一次，旧存档不自动解锁勋章。
- 从用户的 `PokeSurvivor-PC/combined.js` 提取 3281 条中文词条，接入原生西语/英语/简体中文语言选择，并补充新增系统的中文说明。
- 设置新增开发者开关，默认关闭；F2 展开调试面板，可补充宝石、解锁/指定/装备勋章、选择伙伴、切换无敌、加血、升级、减速、跳时间和测试裂隙 Boss。调试局不提交排行榜，联机时禁用操作。
- 本分支默认使用本地账户和本地存档；需要云功能时应配置自己的 Firebase 项目。
- 验证：`node --test tools/test_abilities.cjs`（19 项）；源码语法检查；`node tools/build.js`、`node tools/export_data.js`、`py -3.14 tools/make_seo_pages.py`；本地浏览器完成中文问答、特性单抽、互斥装备、战斗、开发者面板和裂隙胜利奖励验证。
- 限制：尚未做真实双设备联机测试，已覆盖联机协议的模拟测试。中文词典之外的少量新上游文案可能回退到英文。

## 本分支调试

- 中文入口：设置 → 画面 → 语言 → 简体中文（中文浏览器默认选择中文）。
- 开发者开关：设置 → 开发者 → 开发者模式；启用后点击右下角「调试 · F2」或按 F2。
- 资源调试会修改当前本地存档，建议使用独立测试账户或游客。游客退出后不保存。
- 视野范围：F2 面板顶部拖动滑块，1× 为正常视野，1.5× 为默认宽视野，2× 显示两倍宽高的世界范围。
- 货币增减：金币、单抽券、十连券、特性宝石各有数量输入框和 −/＋ 按钮；单次输入范围为 1 至 1000000000 的整数。
- 测试同步：选择梦幻、装备同步勋章，进入游戏后点「自身减速 3.5s」。
- 测试宝石奖励：进入游戏，点「开启裂隙战斗」，再点「击败裂隙 Boss」，胜利后宝石增加 1；胜利重复通知不会重复发奖。
- 指定勋章仍消耗宝石；获得重复勋章返还 300 金币。
- 常规构建需要 Node.js/npx；SEO 生成脚本需要 Python 3.12 或更新版本（本机使用 `py -3.14`）。

### v0.1.0 — 2026-10-14

- 开发起点：上游 `b297089`，保留源码、素材与 Git 历史。
- 建立独立开发仓库的 Git 工作流，记录每版本提交、标签、推送和验证要求。
- 增加 `AGENTS.md`，使后续开发遵循用户的持续推送要求。
- 验证：本地 HTTP 服务启动成功；游客模式进入战斗；地图、精灵、自动攻击、移动、暂停与继续正常；检查时没有浏览器 error 日志。
- 限制：尚未验证云存档和联机；本版本只建立开发基线和流程，没有改变游戏功能。

## v0.43.0-alpha.50 — 2026-11-22

- 实装关都设计正文实际的74个队长家族，配置见 config/leader_abilities_gen1.json；实施前逐家族收益估算见 LEADER_ABILITIES_GEN1_BALANCE.md。基础被动和代价开局生效，训练家5/8级解锁进阶；家族勋章解锁手动Z，兼容旧勋章，保留跨战充能。
- 复用 Combat、Player、Enemy、MovePP、Squad 和原有抽卡/账号/本机节点存档；补充普通家族勋章，重复家族勋章返还遵循对应稀有度。远征临时停用旧Z，不删除账号权限。
- 准备、详情、收藏展示五段特性，HUD增加独立键盘/触摸Z槽。
- 必要验证：7项队长机制测试（包含74种Z真实战斗接口执行），旧特性及隔离账号服务94项通过；隔离数据库本地网页验证准备、键盘Z、战斗结算和续玩，充能0.35和小队HP20均保留。
- 数值为首轮试玩配置；静态估算不是实际DPS结论。控制暂用现有定身接口表达睡眠/混乱；领域、轨迹及大范围攻击使用现有战斗几何，未新增敌人暴击系统。治疗/盾/百分比首领伤害受统一安全上限约束，调度最短0.15秒。部分进阶采用现有接口的近似表现，后续需按实际构筑继续调参及细化视觉。
- 构建：标准 build、export_data、Python 3.12+ SEO；不包含工作区中另行开发的标题/3D界面，不合并已弃用界面分支。

## v0.43.0-alpha.52 — 2026-11-23

- 移除开发者面板旧Mega/旧Z测试入口与处理器，保留正式系统；加入队长主动Z充能/施放、训练家等级、小队HP、经验罐、测试敌群和波次结算。修复旧羁绊测试队伍扩容可能无限循环的问题。
- 一键解锁全部宝可梦（保留已有IV），一键填满所有卡包内容；幂等补发票券/宝石，保留道具禁用与正常待领卡退款逻辑。开局权限按下一局生效。调试限单人并标记排除排行榜，标准构建仍排除开发模块。
- 队长说明改用原始技能类型；小火龙cone实际范围/敏捷/击退加成未变，仅修正错误显示为职业组projectile。
- 技能修炼所有段位可出现，R1—R3仅显示/允许队长学习、升级；R4起开放完整选项，保留卡包条件与每事件一次限制。已生成旧地图中被替换成休息的节点不逆向随机修改，新地图和现存training节点采用新规则。
- 必要验证：特性/开发工具/队长86项，段位8项通过；隔离本地浏览器验证新旧调试入口、全解锁、生命/经验罐、扇形文案、R1—R3两项与R4七项菜单；服务器回归18项通过；标准构建68aa935ebe、导出与SEO生成通过。


## v0.43.0-alpha.54 — 2026-11-23

- 实装第二世代设计的55个队长家族（112个形态），与关都74家族共用特性、战斗结算、勋章、招式、PP与本机节点续玩接口；新增逐家族静态收益估算及可重复导入的正文配置。
- 中文卡片显示原设计的完整五段机制；经收益复核调整的治疗、护盾、金币、力量戏法和屏障换算均同步到说明与平衡记录。基础/代价开局生效，训练家5/8级进阶，家族勋章解锁手动Z，约60秒游戏时间充能，单发上限、跨战保留。
- 未知图腾限制为绽放攻击；果然翁受伤反击主招式每成员最短1秒；布鲁致死前盾每成员每战一次；纯朴保留关卡激怒。图图犬修炼额外随机5级候选、换招可立刻学习一次专精，不受5级门槛；候选随节点存档保留，每事件仍只执行一项。
- 新增我方异常接口与本地调试：中毒、灼伤、冻结、定身、减速、减攻、强制位移均通过明确接口处理；普通敌人不额外自动获得异常附加几率。状态免疫、毒疗、魔法镜、再生及一次复活均限制于战斗角色，不修改run.squadHp。
- 必要验证：特性/队长/隔离账号服务器107项通过；末轮针对新增机制与关都兼容的14项通过，包括129种主动Z逐项执行、无羁绊时接力、控制上限与时拉比免PP。隔离本地网页验证完整中文卡、图图犬1级换招专精、手动Z、战后流程及续玩充能，未出现页面或游戏错误。
- 限制：本轮为首轮试玩数值，静态收益不等于实测构筑DPS。控制使用现有定身几何；对当前敌人不存在的闪避/潜行/临时增益，仅提供显隐或增益接口，不制造额外敌人机制。百分比首领伤害仍受统一单次预算限制，白盾上限40%，持续治疗/吸血共用3%最大生命每秒预算；瞬时治疗单独按触发冷却结算。未验证真实双设备联机与安卓安装；不包含工作区另行开发的标题/3D界面，不合并其他界面版本。

- 最终构建：标准打包e1b1e8e4a8、数据导出及Python 3.12+ SEO生成通过；构建页实际验证内嵌城都配置、完整中文卡和无全局G/开发面板。保留已存在的其他分支alpha.53标签，本轮使用alpha.54。


## v0.43.0-alpha.56 — 2026-11-23

- 读取LEADER_ABILITIES_GEN3.md的73节设计，实施前逐家族估算见LEADER_ABILITIES_GEN3_BALANCE.md；新增72个丰缘队长家族，小果然沿用城都果然翁，合计201套主动Z。原文五段逐字保存于配置source/description，界面安全呈现原文格式，另列本版本的数值调整及规则转换。
- 复用现有队长、Combat、World、Player、Enemy、PP、羁绊、勋章与节点存档接口；基础和代价开局生效，训练家5/8级进阶，家族勋章解锁手动Z，约60秒游戏时间、跨战保留1发。新增DNA互斥形态、天气转换、毒疗、虚拟猛毒、临时石柱与反伤等机制，不加入新招式。
- 已确认缺失分类映射：气象球为飘浮泡泡当前主攻，旋涡为地雷/地面轨迹聚怪区域，拳/腿按招式ID白名单，声波为巨声及超武，舍身为冲刺但不向其他队伍普加自损。太阳岩不重置日程；首领预算保留，Z击杀最多返20%一次。
- 经济队长新增商店招式柜台，技能修炼独立保留；低段位柜台同样限制为队长学习/升级。付费收据记录实际成本、券、免单和已退款状态；吞食每访店一次，负债独立记录并优先偿还。黑珍珠3G起、每战10%、封顶20G，出售一次。鳞片2/3G面值、溢出按1:1给予本局宝可梦经验；许愿一次性领取，免费预算不随刷新复制，所有新账本随本机续玩保存。
- 特性金币、治疗、宝石、香蕉、银铃、货物、遗物等均战后结算，不恢复原有禁用掉落；经济倍率只作用明确工资项，不递归放大利息/投资/其他特性收入。拉鲁拉丝仅将升级果实/队员换招扩为五选一，不改变训练家潜能。
- 必要验证：新世代、既有队长、特性和隔离账号服务合计114项通过；本地隔离网页实际验证原文与实际规则、付费买招与吞食、一次访店限制、Z施放、战后流程及本机续玩、变隐龙追兵预警和DNA低血优先，页面无游戏错误。
- 限制：首轮数值来自静态估算，不是全部构筑的实测DPS结论。当前没有通用敌方暴击/闪避系统；对应特性处理现有与显式传入接口，不给敌人额外加随机暴击。真伤仍受精英/BOSS预算保护，BOSS控制减半，持续治疗/吸血3%最大生命/秒、白盾40%上限。既有道具没有蓝紫品质，遗物奖励映射为已解锁普通道具并遵守禁用；巨金怪购买的移速/防护/冷却/恢复类属性道具额外获得同类1件，遵循原道具叠加乘区。未验证安卓或真实双设备联机。
- 保留工作区中另行开发的标题、3D页面、表格与其他设计文档；独立快照构建，不合并其他界面分支或改写已有标签。

- 末轮验证：7项丰缘针对检查通过，包含临时石柱的World碰撞、可击碎及到期清除；标准构建2b9c37aa96、数据导出与Python 3.12+ SEO生成通过。标准构建页实际显示丰缘原文与实际规则，无全局G或开发面板。


## v0.43.0-alpha.58 — 2026-11-23

- 读取LEADER_ABILITIES_GEN4.md的51节设计，新增44个神奥家族，7个溯源家族沿用前代规则；与已实装世代合计245套主动Z。完整五段原文及形态条目保存于配置source/description；逐项实施前收益估算见LEADER_ABILITIES_GEN4_BALANCE.md，实际试玩数值另列，不改写原文。
- 基础/代价开局生效，训练家5/8级进阶，家族勋章兼容已有勋章；按设计中的施法、命中、暴击、受伤、治疗等行为约60秒游戏时间充能，单发手动施放并跨战保留。骑拉帝纳进阶目标39秒，返还20%一次；非匹配招式与生成攻击不额外充能。
- 融合统计上阵实际多招式槽；大牙狸只加倍正向临时招式Buff与心情不定，不放大永久成长/装备/羁绊。结草儿/洛托姆按开战技能分布锁定本场形态，平票保留；谢米5级手动切形，2秒游戏时间间隔。战斗HUD显示当前形态或巨神热机状态。
- 艾姆利多高额伤害超过20%最大生命时，15%转移给其他存活上阵成员均分；分摊直接处理白盾与生命，不递归触发受击链。队员复活全队每场共享1次，不替代队长死亡流程。帝牙卢卡冻结敌人、敌弹与敌方攻击预警；己方弹幕、波次时钟和Z照常推进，BOSS来源时长减半。
- 复合Z将总威力均分后各结算自身属性，不把两个克制倍率相乘；必暴招式不重复乘暴击。阿尔宙斯施法时锁定属性，无目标保持原属性；8级Z随机1招至5级，不送突破或专精，并发1张完整商品免单券。券不随刷新复制、免费收据为0、不能售出兑现。
- 蜂蜜胜利后兑金币或培养属性二选一：每场最多10滴，兑币最多2/3G，培养每滴0.1%、每场1%、本局10%；工钱最多2G/战，Z金币最多1G/战；玛纳霏打捞最多3G/战。沿用既有金币/治疗战后结算、库存、禁用和购买收据接口，所有新账本随本机节点续玩保存。
- 收益复核下调原案的百分比反伤、梦魇、回血和经济收益；首领保留伤害预算、控制减半、白盾40%上限、持续治疗和吸血3%最大生命/秒。使用现有招式映射声波/拳击/鞭打/暴风雪/波导/空间攻击，实际规则注明白名单与近似映射。
- 必要验证：新世代、已有三代队长、特性与隔离账号服务123项通过；末轮针对44种Z逐项运行、复合伤害按威力均分及充能行为匹配通过。
- 限制：静态收益不是全部构筑的实测DPS；当前不存在的通用敌人暴击/闪避/光墙/技能增益只接入显式接口，不制造新的敌人机制；玛纳霏不偷取关卡成长或激怒。全屏射程有3200上限，追魂108逻辑弹合并成18个实体；尚未验证安卓或真实双设备联机。
- 保留工作区另行开发的标题、3D界面、表格及其他设计文件；基于当前分支建立独立构建快照，不合并其他界面版本，不改写已有标签。

- 本地隔离页面验证通过：原文与实际规则、蜂蜜二选一与防重领、本机保存/续玩、谢米切形、帝牙卢卡手动Z、阿尔宙斯整件免单；页面无游戏错误。标准页实测内嵌神奥配置、完整洛托姆形态说明、中文界面、无全局G/开发面板。
- 最终标准构建cc1bfb5ac0（162脚本），数据导出与Python 3.12+ SEO生成通过。末轮收紧免单券仅支付实际商品、禁止抵扣升级服务，并确认升星重建属性时保留吞噬所得永久生命。
