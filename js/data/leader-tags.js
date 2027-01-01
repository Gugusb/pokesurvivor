/* Captain ability affinities, keyed by the shared medal family, never by innate move.
 * Roles describe beneficial passive/advanced effects. Skill keys refer to actual move
 * interactions. A similarly shaped Z animation, cost or autonomous field is insufficient.
 * Class affinities follow the game's current skill grouping and do not grant bond counts.
 */
G.LeaderTags=(()=>{
  const roles={
    output:['输出','Damage','Daño'], survival:['生存','Survival','Supervivencia'],
    economy:['经济','Economy','Economía'], growth:['成长','Growth','Crecimiento'],
    control:['控制','Control','Control'], weather:['天气','Weather','Clima'],
    support:['团队','Team','Equipo'], mobility:['机动','Mobility','Movilidad']
  };
  const families={
    1: ["output","survival","control","support","aura"], // 毒沼领域
    4: ["output","control","cone"], // 燎原烈风
    7: ["output","survival","control","beam"], // 激流重炮
    10: ["output","survival","control","nova"], // 三色鳞粉
    13: ["output","melee"], // 致命蜂刺
    16: ["output","survival","control","mobility","boomerang"], // 气流回旋
    19: ["survival","support","output"], // 绝境门牙
    21: ["output","dash"], // 钻孔穿刺
    23: ["output","survival","control","support","trail","mine"], // 毒沼盘绕
    27: ["output","survival","mobility","melee"], // 裂地坚爪
    29: ["output","survival","orbit"], // 母皇阵线
    32: ["output","control","projectile"], // 强行暴君
    37: ["output","weather","support","meteor"], // 九尾狐火
    41: ["output","survival","mobility","projectile"], // 回声吸血
    43: ["output","survival","control","weather","support","mobility","orbit"], // 花瓣狂舞
    46: ["output","survival","support","mine"], // 真菌寄生
    48: ["output","survival","beam","buff"], // 蝶舞极光
    50: ["survival","control","mobility"], // 遁地突袭
    52: ["output","survival","economy","support"], // 金运财阀
    54: ["output","survival","support","nova"], // 剧痛念力
    56: ["output","survival","mobility","melee"], // 狂怒之拳
    58: ["output","mobility","dash"], // 神速威吓
    60: ["output","control","weather","melee"], // 悠游水流拳
    63: ["output","survival","support","beam"], // 折跃念力
    66: ["output","survival","control","melee"], // 无防守旋风拳
    69: ["output","survival","cone"], // 强酸捕食
    72: ["output","survival","weather","orbit"], // 深海触壁
    74: ["output","survival","control","support","dash","nova"], // 坚石绝爆
    77: ["output","control","support","mobility","dash"], // 炽热蹄痕
    79: ["survival","support"], // 迟钝滞后
    81: ["output","survival","growth","support","orbit"], // 极磁风暴
    83: ["output","survival","melee"], // 大葱一闪
    84: ["output","mobility","projectile"], // 三首齐射
    86: ["output","survival","control","weather","beam"], // 厚脂极光
    88: ["control","output"], // 恶臭剧毒泥
    90: ["output","survival","support","projectile"], // 连续破壳刺
    92: ["output","survival","support","mobility","projectile"], // 幽冥虚体
    95: ["output","survival","melee"], // 岩崩巨碾
    96: ["output","survival","control","support","aura"], // 摄魂摆锤
    98: ["output","survival","support","mobility","melee"], // 巨钳断头台
    100: ["output","survival","support","mobility","dash"], // 极速雷爆
    102: ["output","weather","mobility","meteor"], // 投掷丰收
    104: ["output","survival","support","boomerang","melee"], // 回力骨棒
    108: ["output","survival","control","melee"], // 巨舌缠缚
    109: ["output","survival","support","aura"], // 化学气体
    111: ["output","survival","dash"], // 坚硬岩铠
    114: ["output","survival","weather","mobility","melee"], // 再生藤蔓
    115: ["output","survival","control"], // 亲子爱连击
    116: ["output","survival","weather","support","projectile","meteor"], // 狙击龙卷
    118: ["output","survival","mobility","dash"], // 避雷金角
    120: ["output","survival","support","orbit"], // 核心解析
    122: ["survival","control"], // 反射晶壁
    123: ["output","mobility","melee"], // 技师连斩
    124: ["output","survival","control","weather","mobility","cone"], // 恶魔霜吻
    125: ["output","survival","control","melee"], // 电气引擎拳
    126: ["output","projectile","meteor"], // 炎体加农炮
    127: ["output","survival","control","support","melee"], // 自信头冠夹
    128: ["output","survival","dash"], // 愤怒狂冲
    129: ["output","growth","control","melee"], // 跃鲤狂龙
    131: ["output","survival","control","beam"], // 乘风圣咏
    132: ["control","support"], // 变身幻象
    133: ["output","support"], // 九彩适应力
    137: ["output","survival","projectile","beam"], // 代码下载
    138: ["output","survival","projectile","mine"], // 多刺硬壳
    140: ["output","survival","weather","mobility","melee"], // 战斗利镰
    142: ["output","survival","mobility","meteor"], // 远古天威
    143: ["survival","support"], // 贪吃腹鼓
    144: ["output","survival","weather","support"], // 极霜神域
    145: ["output","weather","support"], // 雷霆天罚
    146: ["output","survival","weather","support"], // 涅槃不死火
    147: ["output","survival","support","melee","dash"], // 多重鳞片逆鳞
    150: ["output","survival","support"], // 精神利刃主宰
    151: ["output","support","buff","growth"], // 万物始源
    152: ["survival","control","support"], // 芳香光幕
    155: ["output","survival","support","dash","nova"], // 喷火狂怒
    158: ["output","survival","support","melee"], // 强行咬碎
    161: ["output","survival","support","mobility","dash"], // 逃跑巡逻
    163: ["output","survival","support","projectile","beam"], // 有色透镜识破
    165: ["output","survival","support","melee"], // 铁拳彗星打
    167: ["output","control","melee","trail","mine"], // 黏网剧毒刺
    170: ["output","survival","control","support"], // 蓄电深海光
    172: ["output","survival","chain"], // 超载电弧
    173: ["survival","weather","support"], // 魔法防守摇指
    174: ["output","survival","control","support"], // 好胜高歌
    175: ["output","survival","control","projectile","cone"], // 天恩空斩极意
    177: ["output","survival","control","mobility","meteor"], // 魔法反射预知
    179: ["output","control","beam"], // 棉孢灯塔
    183: ["output","survival","dash"], // 大力士水流撞
    185: ["survival","support","mobility","output"], // 坚硬岩伪装
    187: ["survival","weather","support","mobility","output"], // 穿透棉絮风
    190: ["output","control","melee","dash"], // 双尾连打技师
    191: ["output","survival","weather","mobility","beam"], // 太阳之力耀斑
    193: ["output","mobility","projectile","boomerang","cone","beam"], // 加速音波斩
    194: ["survival","control","support","output"], // 纯朴水墙湿地
    198: ["output","support","buff"], // 超幸运黑帮突袭
    200: ["output","survival","control","projectile"], // 漂浮幽冥咒
    201: ["output","survival","support","nova","aura"], // 觉醒符文阵
    202: ["output","survival","control","support"], // 踩影双倍奉还
    203: ["output","survival","support","beam","buff"], // 尾甲双生思念
    204: ["output","survival","control","weather","support","mine"], // 结实铁堡钢钉
    206: ["output","control","mobility","dash"], // 天恩直冲钻
    207: ["output","survival","control","weather","mobility","melee"], // 毒疗飞天钢钳
    209: ["output","survival","support","mobility","melee"], // 威吓猛犬咆哮
    211: ["output","weather","mobility","nova"], // 毒针自爆海胆
    213: ["survival","support"], // 力量平分力量戏法
    214: ["output","support","melee"], // 毅力百万巨角
    215: ["output","support","mobility","melee"], // 压迫三旋击
    216: ["output","survival","control","support","melee"], // 毅力赤月裂地
    218: ["output","survival","control","support","mobility"], // 熔岩硬甲壳
    220: ["output","survival","weather","support","mobility","dash"], // 厚脂冰锥轰撞
    222: ["survival","output"], // 珊瑚再生礁
    223: ["output","survival","support"], // 狙击章鱼重炮
    225: ["output","survival","economy","support","mobility","projectile"], // 神秘礼物轮盘
    226: ["survival","support","mobility"], // 水幕巨翼滑翔
    227: ["output","survival","control","melee"], // 结实钢羽撒菱
    228: ["output","survival","weather","support","melee"], // 引火诡计炼狱
    231: ["output","survival","control","support","dash"], // 结实高速滚动
    234: ["output","survival","support","melee"], // 威吓屏障角击
    235: ["output","support"], // 写生杰作
    236: ["output","control","support","melee"], // 道馆三绝技
    241: ["output","survival","control","dash"], // 胆量饮奶大滚动
    243: ["output","survival","support","mobility","chain"], // 奔雷天威
    244: ["output","survival","support","mobility","dash"], // 圣火天威
    245: ["output","survival","support","mobility","beam"], // 极光净水天威
    246: ["output","survival","weather","support"], // 扬沙岩铠暴君
    249: ["output","survival","support","beam"], // 多重鳞片气旋斩
    250: ["output","survival","weather","support"], // 再生圣火涅槃
    251: ["output","survival","support"], // 时空回溯森林庇护
    252: ["output","survival","support","mobility","melee"], // 叶刃极速居合
    255: ["output","mobility","melee","dash"], // 加速火焰连踢
    258: ["output","survival","weather","mobility","nova"], // 湿气大地重炮
    261: ["output","survival","support","mobility","melee"], // 飞毛腿狼群追猎
    263: ["output","survival","economy","mobility","dash"], // 神速拾荒跑商
    265: ["output","survival","control","support","nova"], // 双生茧化蜕壳
    270: ["output","survival","weather","support","mobility"], // 雨盘狂欢派对
    273: ["output","weather","support","mobility","cone"], // 叶绿素妖风伏击
    276: ["output","survival","mobility"], // 毅力硬撑俯冲
    278: ["output","survival","weather","support"], // 降雨暴风必中
    280: ["output","growth","control","support"], // 心灵感应商机推演
    283: ["output","survival","control","weather","support","mobility","dash"], // 水上疾走蝶舞威吓
    285: ["survival","control","output"], // 毒疗音速重拳
    287: ["output","survival","economy","mobility"], // 懒惰躺平巨富理财
    290: ["output","survival","support","mobility","melee","dash"], // 空蝉极速双生
    293: ["output","survival","control","nova"], // 爆音全屏轰鸣
    296: ["output","survival","melee"], // 厚脂猛推千手打
    299: ["output","survival","control","support","orbit"], // 强磁罗盘聚引
    300: ["output","economy","growth","control","mobility"], // 聚宝吸金财运喵
    302: ["output","survival","economy","support","dash","buff"], // 宝石矿工炼金狂
    303: ["output","survival","melee"], // 大力士钢颚重咬
    304: ["output","survival","support","melee"], // 重装铁壁碾压
    307: ["output","survival"], // 瑜伽纯力禅心连打
    309: ["output","survival","control","support","mobility"], // 避雷充能超载电网
    311: ["output","economy","growth","support","chain","buff"], // 正负串联天使投资
    313: ["output","support","buff"], // 萤火超频瞬间爆发
    314: ["output","survival","control"], // 甜香柔化软化场
    315: ["output","survival","support","projectile"], // 自然毒刺暴击花束
    316: ["output","survival","growth","support"], // 大胃王废品回收
    318: ["output","survival","mobility","melee","dash"], // 加速狂鲨血牙
    320: ["output","survival","economy","support","melee","dash"], // 远洋深海货运巨轮
    322: ["output","survival","support","meteor"], // 坚硬岩双峰地火
    324: ["survival","weather","support","output"], // 日照白雾神甲
    325: ["output","survival","economy","beam"], // 黑珍珠财富抵押高利贷
    327: ["output","survival","mobility"], // 唱反调摇晃大乱舞
    328: ["output","survival","control","weather","melee","trail","mine"], // 沙穴流沙龙卷
    331: ["output","survival","weather","mobility","melee"], // 沙隐恶之针刺伏击
    333: ["output","survival","support","meteor","trail","nova","aura","mine"], // 棉花羽翼巨龙天籁
    335: ["output","survival","mobility","melee"], // 毒暴走血色狂爪
    336: ["output","survival","support","projectile","boomerang","cone","melee"], // 猛毒尾刃宿命绞杀
    337: ["output","survival","control","orbit"], // 月核重力引力岩阵
    338: ["output","survival","weather","support","beam"], // 耀斑日炎晨光爆鸣
    339: ["output","survival","support"], // 滑溜地鸣水土共振
    341: ["output","survival","support","mobility","melee"], // 适应力巨钳狂剪
    343: ["survival","economy","growth","support"], // 古代遗迹考古淘金
    345: ["survival","support"], // 吸盘扎根硬质藤蔓
    347: ["output","survival","support","melee"], // 远古战甲十字巨镰
    349: ["output","survival","support"], // 神奇鳞片羽化绝美
    351: ["output","survival","economy","growth","weather","support"], // 气象研究所科研基金
    352: ["survival","economy","growth"], // 变色迷宫商铺大掌柜
    353: ["output","survival","control"], // 恶作剧怨念同命傀儡
    355: ["output","survival","control","support","trail","mine"], // 黑夜魔影冥府引力
    357: ["output","survival","economy","growth","weather","mobility","cone","melee"], // 阳光丰饶香蕉粮仓
    358: ["output","survival","economy","support"], // 祈福风铃双倍金赏
    359: ["output","survival"], // 超幸运灾祸一闪
    361: ["survival","control","weather"], // 冰躯雪隐双生霜华
    363: ["output","survival","weather","support","dash"], // 厚脂肪极寒滚雪球
    366: ["output","survival","economy","growth","support","mobility","melee"], // 深海黑珍珠母贝理财
    369: ["output","survival","support","dash"], // 坚硬脑壳舍身狂撞
    370: ["survival","economy","growth","support","mobility"], // 心之鳞片千额代金券
    371: ["output","survival","dash"], // 自信过度渴望飞翔
    374: ["output","survival","economy","support","mobility","melee","dash"], // 净体磁力贵金属精炼
    377: ["survival","support"], // 永恒岩核泰坦重甲
    378: ["output","survival","control"], // 不化寒冰极寒极壁
    379: ["survival","support"], // 未知合金永恒霸体
    380: ["output","survival","support","mobility"], // 心之水滴羽翼水都
    381: ["output","survival","support","projectile","cone","beam"], // 心之水滴洁净光芒
    382: ["output","survival","weather","support","chain"], // 始源之海全图大洪流
    383: ["output","survival","weather","nova","aura"], // 终结之地断崖之剑
    384: ["output","survival","weather","support","dash"], // 德尔塔气流画龙点睛
    385: ["output","survival","economy","growth","support"], // 天恩千年彗星许愿签
    386: ["output","survival","control","mobility"], // 宇宙DNA四形态质变
    387: ["output","survival","control","support"], // 大地大陆巨龟沃土
    390: ["output","survival","support","mobility","melee"], // 铁拳猛火烈焰连打
    393: ["output","survival","control","support"], // 帝王傲气坚钢寒潮
    396: ["output","survival","mobility","melee","dash"], // 舍身威吓勇鸟神风
    399: ["economy","support","mobility","buff"], // 单纯神宠秘传大工匠
    401: ["output","control","support","aura"], // 技师音律全场大协奏
    403: ["output","control","support","mobility","beam"], // 透视威吓极光雷电
    408: ["output","survival","support","dash"], // 破格铁头霸王断头槌
    410: ["survival"], // 结实护城金属重爆
    412: ["output","survival","weather","support","mobility"], // 防尘蓑衣三态环境蜕变
    415: ["output","economy","growth","support","survival","turret"], // 甜蜜工蜂三重军令分红
    417: ["output","survival","control","support","mobility","melee"], // 蓄电跟我来白色恶魔
    418: ["output","survival","weather","mobility","dash"], // 轻快浮囊双尾螺旋
    420: ["output","survival","weather","support"], // 花之礼晴天朝阳盛开
    422: ["output","survival","control","support"], // 引水吸收东西海泥浆
    425: ["output","survival","control","support","mobility"], // 轻装随风热气自爆
    427: ["output","survival","control","support","melee"], // 柔软胆量飞膝极意
    431: ["output","survival","control","support","melee"], // 厚脂不服输凶悍爪击
    434: ["output","survival","control"], // 恶臭引爆瓦斯大破裂
    436: ["output","survival","weather","support","mobility","melee","orbit"], // 耐热浮游远古青铜钟
    440: ["survival","support"], // 幸福天恩慈爱
    441: ["output","survival","support"], // 蹒跚步伐喋喋不休
    442: ["output","survival","control"], // 百零八魂锁死暗影囚牢
    443: ["output","survival","weather","support","mobility"], // 粗糙皮肤沙隐龙爪
    447: ["output","survival","mobility","melee","beam"], // 波导共鸣不屈神速
    449: ["output","survival","weather","support"], // 扬沙裂地流沙巨颚
    451: ["output","survival","support","melee"], // 狙击恶毒十字断头刺
    453: ["output","survival","control","weather","melee"], // 干燥皮肤剧毒暗袭
    455: ["output","survival","growth","support"], // 漂浮食虫强酸巨口
    456: ["output","survival","control","weather","support","mobility"], // 荧光引水深海极光
    459: ["output","survival","control","weather","support","cone","meteor","nova","aura"], // 降雪林木绝对寒潮
    479: ["output","survival","control","support","mobility","melee"], // 等离子电器超频工坊
    480: ["output","survival"], // 知识之神弱点洞悉
    481: ["output","survival","support","mobility"], // 情感之神心灵共鸣
    482: ["output","survival","melee","beam"], // 意志之神极限特攻
    483: ["output","survival","support","mobility","buff"], // 时光主宰时间咆哮
    484: ["output","survival","support","mobility","boomerang","dash","beam"], // 空间撕裂亚空断绝
    485: ["output","support","survival"], // 熔钢地核熔岩风暴
    486: ["output","survival","control","weather","support","mobility"], // 慢启动拉动大陆巨神
    487: ["output","survival","support"], // 反物质暗影潜袭毁坏
    488: ["output","survival","support"], // 新月羽毛治愈之舞
    489: ["output","survival","economy","growth","weather","support","buff"], // 沧海王子心灵互换打捞
    491: ["output","survival","growth","support"], // 暗黑噩梦深渊黑洞
    492: ["output","survival","control","support","mobility","projectile","boomerang","cone"], // 感恩之花天恩空气切
    493: ["survival","economy","support","mobility","output"], // 创世石板制裁光砾
    494: ["output","survival","economy","growth","support"], // 胜利之星必胜金榜
    495: ["output","survival","mobility"], // 唱反调青藤飞叶风暴
    498: ["output","survival","support","dash"], // 舍身烈焰刚猛猪突
    501: ["output","support","melee","dash"], // 贝壳双刃大剑绝影
    504: ["output","survival","economy"], // 锐利目光哨兵搜寻
    506: ["output","survival","economy","weather","support","mobility","melee","dash"], // 寻宝搜刮猎犬狂奔
    509: ["output","survival","economy","growth","support","mobility","melee","aura","buff"], // 恶作剧顺手牵羊神偷
    511: ["output","survival","support","projectile","cone"], // 贪吃绿林种子机关炮
    513: ["output","survival","support"], // 猛火爆燃烈焰重炮
    515: ["output","survival","support"], // 激流高压冷泉水炮
    517: ["output","survival","control"], // 预知梦境催眠食梦
    519: ["output","support","mobility"], // 超幸运锋锐神鸟斩
    524: ["output","survival","control","weather"], // 结实扬沙结晶重炮
    527: ["output","survival","support","mobility"], // 单纯爱心超声极速
    529: ["output","survival","weather","support","mobility","melee","dash"], // 拨沙钢铁旋风直冲钻
    531: ["survival","economy","growth","support"], // 白衣天使再生医保红利
    532: ["output","survival","control","support","melee"], // 毅力重工混凝土巨柱
    535: ["output","survival","weather","mobility"], // 储水毒疱大地震荡
    539: ["output","survival","control","support","melee","dash"], // 结实空手道破防刚击
    540: ["output","survival","weather","support","mobility"], // 叶绿素林木裁缝巧手
    543: ["output","support","mobility","dash"], // 加速狂飙毒角巨轮
    546: ["output","survival","support","mobility","melee","aura","buff"], // 恶作剧顺风棉花寄生
    548: ["output","survival","weather","support","mobility","orbit"], // 叶绿素蝶舞花瓣连华
    550: ["output","survival","control","support","mobility","melee","dash"], // 适应力恶徒舍身波动
    551: ["output","survival","support","mobility"], // 自信过度流氓大断头
    554: ["output","survival","control","support","mobility"], // 强行狂暴达摩禅定
    556: ["output","survival","weather","support","mobility","projectile","cone"], // 储水沙铃热带狂欢
    557: ["output","survival","support"], // 硬壳破壳崩石暴走
    559: ["output","survival","support","melee","dash"], // 蜕皮提裤铁头流氓踢
    561: ["output","survival","weather","support","buff"], // 魔法防守宇宙力量
    562: ["output","survival","economy"], // 木乃伊纯金法老拍卖
    566: ["output","survival","support","mobility","dash"], // 古代始祖狂暴绝境猛冲
    568: ["output","survival","economy","growth","control","support","mobility"], // 恶臭吞食战地废品回收
    570: ["output","survival","mobility"], // 幻影伪装暗黑暗涌斩
    572: ["output","economy","control","mobility"], // 技师连续乱打洁癖扫银币
    574: ["output","control","support"], // 踩影锁死精神冲击
    577: ["output","survival","weather","support"], // 防尘细胞核生命宝珠
    580: ["output","survival","weather","support","mobility","dash"], // 锐利白羽天鹅顺风
    582: ["output","survival","weather","support","projectile","cone","meteor","nova","aura"], // 降雪极寒双联暴风雪
    585: ["output","survival","weather","support","mobility","melee","dash"], // 四季变换食草鹿角木槌
    587: ["output","survival","control","support","mobility","dash"], // 电气引擎伏特极速滑翔
    588: ["output","survival","weather","melee","dash"], // 重装铁壁双枪骑士刺
    590: ["output","survival","control","support"], // 再生菌毯蘑菇孢子阵
    594: ["output","survival","support"], // 再生汪洋生命水流环
    595: ["output","control","mine"], // 复眼必中带电黏网阵
    597: ["output","survival","support","mobility"], // 铁刺坚壁强力荆棘阵
    599: ["output","survival","economy","control","support"], // 工业齿轮流水线
    602: ["output","survival","support"], // 绝对绝缘飘浮
    605: ["output","control","mobility","projectile","cone","beam"], // 深度解析
    607: ["output","survival","support"], // 灵魂引火
    610: ["output","support","mobility","melee"], // 绝对破格
    613: ["output","control","melee"], // 极地拨雪
    615: ["output","survival","mobility","beam","orbit"], // 六角晶棱飘浮
    617: ["output","survival","weather","support","mobility","projectile","cone"], // 轻装脱壳超音速水手里剑
    619: ["output","survival","control","support","melee"], // 流云再生力
    621: ["output","survival","control"], // 粗糙荆棘龙皮
    622: ["output","survival","control","support","mobility","dash"], // 古代动力铁拳
    624: ["output","survival","support"], // 大将之威
    627: ["output","support","mobility","dash"], // 强行天马神风
    629: ["output","survival","economy","weather","support"], // 防尘骨甲
    631: ["output","economy","projectile","cone"], // 极热吞食熔炉
    632: ["output","melee"], // 钢铁活力
    633: ["output","control"], // 三首三叉连击
    636: ["output"], // 太阳灼鳞
    638: ["output","survival","support"], // 正义之心·钢之统御
    639: ["output","control","support","melee"], // 正义之心·岩之粉碎
    640: ["output","survival","support","mobility"], // 正义之心·翠绿轻盈
    641: ["output","survival","support","mobility","projectile","boomerang","cone"], // 纯粹飓风之神
    642: ["output","survival","control"], // 雷神先制蓄电
    643: ["output","survival","support"], // 涡轮高温
    644: ["output","survival","support"], // 兆级电压
    645: ["output","survival","economy","support"], // 威吓与丰饶神威
    646: ["output","survival","control","melee","beam"], // 极寒绝对遗壳
    647: ["output","survival","support","mobility"], // 正义觉悟之剑
    648: ["output","survival","economy","support","mobility","melee"], // 天籁巡演票房
    649: ["output","control"], // 智能下载系统
    650: ["output","survival","melee"], // 防弹尖刺铁壁
    653: ["output","projectile"], // 魔术师妖火法杖
    656: ["output","survival","mobility","boomerang","dash"], // 变换自如水手里剑
    659: ["output","survival","economy","dash","meteor"], // 大力士挖地掘宝
    661: ["output","dash"], // 疾风之翼先制烈焰
    664: ["output","survival","nova"], // 复眼绚丽鳞粉
    667: ["output","economy","support","cone","dash"], // 自信过剩与王者咆哮
    669: ["output","survival","support","aura","buff"], // 花幕共生圣洁治愈
    672: ["output","survival","mobility","dash"], // 食草山羊草地疾驰
    674: ["output","survival","control","melee"], // 铁拳破胆格斗霸主
    676: ["output","survival","economy","melee"], // 毛皮大衣与时尚沙龙
    677: ["output","survival","beam"], // 超能双墙与弹幕折射
    679: ["output","survival","melee"], // 剑盾切换与王者圣剑
    682: ["output","economy","control","aura","buff"], // 芳香幕与调香工坊
    684: ["output","survival","mobility","cone","melee"], // 甜幕糖果与轻装贪吃
    686: ["output","survival","economy","control","cone","beam"], // 唱反调与颠倒契约
    688: ["output","weather","mobility","melee"], // 坚硬之爪连环破壳
    690: ["output","cone","trail"], // 适应力毒龙腐沼
    692: ["output","projectile","beam"], // 超级发射器重水炮
    694: ["output","economy","weather","mobility","chain"], // 伞蜥光伏充电理财
    696: ["output","survival","melee","dash"], // 强壮之颚硬头暴君
    698: ["output","survival","control","weather","support","mobility","beam"], // 冰冻皮肤极光降雪
    701: ["output","survival","control","mobility","dash"], // 轻装空中飞身重压
    702: ["output","economy","mobility","chain"], // 颊囊储蓄与蹭蹭麻痹
    703: ["output","survival","support","orbit"], // 结实原石与钻石卫星
    704: ["output","survival","control","weather","mobility","melee","orbit"], // 湿润黏滑雨幕巨龙
    707: ["output","survival","economy","control","support","trail","mine","buff"], // 恶作剧金库钥匙
    708: ["output","survival","support","mobility","melee","mine"], // 收获森林诅咒缠绕
    710: ["output","survival","control","mine"], // 不眠万圣夜南瓜雷阵
    712: ["output","survival","support"], // 结实极地冰川堡垒
    714: ["output","control","support","mobility","projectile","cone"], // 穿透音波与回响游击
    716: ["output","survival","support","aura"], // 妖精气场与大地掌控
    717: ["output","survival","support","projectile","melee","beam"], // 暗黑气场与死亡之翼
    718: ["output","survival","support","beam"], // 气场破坏与核心惩罚者
    719: ["output","survival","economy","support","orbit"], // 净白钻石护盾与皇室宝库
    720: ["output","survival","support","projectile","beam","orbit"], // 异次元魔术金环
    721: ["output","survival","projectile","cone","meteor","nova"], // 储水锅炉与水汽蒸汽爆发
    722: ["output","projectile"], // 远隔羽箭缝影狙击
    725: ["output","survival","cone","melee","dash"], // 威吓摔跤炽焰金勾臂
    728: ["output","survival","control","nova","aura"], // 湿润之声海妖交响
    731: ["output","economy","projectile","melee"], // 连续啄击与啄木储粮
    734: ["output","economy","melee"], // 监视伏击与巡警查抄
    736: ["output","survival","beam","chain"], // 蓄电池电磁轨道炮
    739: ["output","survival","control","melee"], // 铁拳毛蟹冰霜重锤
    741: ["output","survival","support","nova","buff"], // 舞者热辣回响共鸣
    742: ["output","survival","economy","mobility"], // 采蜜花蜜团子工坊
    744: ["output","mobility","melee","dash"], // 冲岩狼群尖石阵列
    746: ["output","survival","economy","support","projectile","nova","aura"], // 鱼群聚潮与合作社分红
    747: ["output","survival","mine"], // 不屈毒菱碉堡
    749: ["output","survival","melee","dash","meteor"], // 持久力重踏大地战马
    751: ["output","survival","control","weather","projectile"], // 水泡水幕护盾反击
    753: ["output","survival","economy","weather","mobility","melee"], // 唱反调日光花刃与园艺
    755: ["output","survival","control","support","trail","aura","mine"], // 荧光孢子吸血催眠
    757: ["output","cone"], // 腐蚀毒焰强酸穿甲
    759: ["output","survival","control","melee"], // 毛茸茸巨熊粉碎抱
    761: ["output","survival","control","mobility","melee","dash"], // 女王威严热带回旋踢
    764: ["output","survival","economy","support","aura","buff"], // 先行治疗环与岛屿诊所
    766: ["output","support","boomerang"], // 接球手树果传接橄榄弹
    767: ["output","survival","support","mobility","melee"], // 危急逃离与迎头一击
    769: ["survival","economy","support"], // 遇水凝固沙堡金库
    771: ["output","survival","support"], // 飞出的内在物极限反伤
    772: ["output","survival","melee","dash"], // ARS系统适应与多属性猛击
    774: ["output","survival","mobility","meteor"], // 界限盾壳破壳陨星
    775: ["output","survival","economy","control","melee"], // 绝对睡眠梦游木槌
    776: ["output","survival","nova"], // 硬壳陷阱接触烈焰爆破
    777: ["output","survival","support","dash"], // 避雷针刺猬滚电弹
    778: ["output","survival","support","mobility","melee"], // 画皮首击豁免与狂暴嬉闹
    779: ["output","survival","weather","melee"], // 鲜艳之躯弹幕压制与精神牙
    780: ["output","mobility","cone","nova"], // 怒火冲天龙老超声回响
    781: ["output","economy","control","melee"], // 钢能力者沉船锚捞宝
    782: ["output","survival","melee","nova"], // 防弹隔音炽魂战舞
    785: ["output","support","mobility","dash","chain"], // 电气制造者急速雷舞
    786: ["output","survival","support","beam","buff"], // 精神制造者超能光墙
    787: ["output","survival","control","melee"], // 青草制造者木槌狂野吸血
    788: ["output","survival","weather","support","orbit"], // 薄雾制造者清净水幕
    789: ["output","survival","support","dash","beam"], // 日月金属防护幻影盾
    793: ["output","survival","orbit"], // 异兽提升神经毒素环
    794: ["output","survival","control","support","melee"], // 异兽狂肌吸血重拳
    795: ["output","survival","mobility","dash"], // 异兽极速踢击刺客
    796: ["output","support","chain"], // 萤火极压连锁雷霆树
    797: ["output","survival","meteor"], // 辉夜重磅火箭陨落
    798: ["output","support","melee"], // 异兽折纸极攻脆刃
    799: ["output","survival","economy","growth"], // 吞噬黑洞巨胃吞金兽
    800: ["output","survival","support","beam"], // 棱镜装甲与光子喷涌
    801: ["output","survival","economy","growth","support","beam","nova"], // 魂心发条与花朵加农账房
    802: ["output","survival","mobility","melee","dash"], // 技术高手七星夺魂腿
    803: ["output","projectile","cone","beam"], // 异兽四颚毒龙光柱
    805: ["output","survival","support","melee"], // 异兽城墙铁壁反震阵
    806: ["output","survival","support","nova"], // 惊爆头颅舍命烈焰礼花
    807: ["output","survival","support","mobility","melee","dash"], // 蓄电等离子极速雷拳
    808: ["output","survival","economy","support","melee"], // 铁拳钢锤双拳铸币厂
    810: ["output","survival","control","melee","aura"], // 青草制造者木鼓狂击
    813: ["output","mobility","projectile"], // 自由者火焰弹射王牌
    816: ["output","survival","projectile","beam"], // 狙击手水之高穿光束
    819: ["survival","economy","mobility"], // 颊囊囤果与栗鼠储金窖
    821: ["output","survival","dash"], // 镜甲钢铠反射护卫
    824: ["output","survival","control","beam","aura"], // 幽浮虫壳光学阻弹壁
    827: ["output","economy","mobility"], // 窃贼奇袭与黑市搜刮
    829: ["output","survival","control","aura"], // 棉絮降速与再生白绒
    831: ["output","survival","economy","control","dash"], // 毛茸茸剪毛羊牧场
    833: ["output","survival","control","weather","mobility","melee"], // 强壮之颚硬壳锁咬
    835: ["output","economy","mobility","boomerang"], // 捡球猎犬极速电回旋
    840: ["output","survival","economy","mobility","cone","aura"], // 熟成苹果园与甜蜜理财
    843: ["output","survival","weather","mobility","trail"], // 吐沙扬沙与蛇螺遁地
    845: ["output","control","weather","mobility","projectile"], // 一口导弹受击反射炮
    846: ["output","survival","weather","mobility","dash"], // 螺旋尾鳍疾速水穿刺
    848: ["output","survival","nova"], // 庞克摇滚电毒大破音
    850: ["output","survival","control","cone","dash"], // 引火熔炉火焰路径长鞭
    852: ["output","survival","control","melee"], // 技术高手八爪锁擒拿
    854: ["output","economy","mobility","nova"], // 碎裂古董茶壶拍卖行
    856: ["output","survival","control","beam","aura"], // 魔法镜弹幕反弹魔女
    859: ["output","survival","support","melee","buff"], // 恶作剧假跪必中长毛铁拳
    868: ["output","survival","support","aura","buff"], // 甜幕奶油无限圣代
    871: ["output","economy","support","mine"], // 电气场地海胆放电
    872: ["output","survival","control","weather","support","mobility","beam","nova"], // 冰鳞粉特殊减伤雪舞
    874: ["output","survival","support","meteor"], // 能量点巨石阵团队强化
    875: ["survival","support","mobility"], // 结冻头碎冰极速模式
    876: ["output","survival","support","buff"], // 精神制造者管家屏障
    877: ["output","economy","mobility","melee","dash"], // 饱腹空腹气场轮与零嘴账
    880: ["output","survival","support","melee"], // 活力电喙龙威物理爆击
    881: ["output","economy","weather","mobility"], // 拨雪寒电与极地考古
    882: ["output","control","weather","mobility","melee"], // 强壮之颚鳃咬先攻斩
    883: ["output","survival","control","weather","beam"], // 储水冰冻水幕冻伤鱼
    884: ["output","survival","economy","support","beam"], // 重金属高楼激光护盾金库
    885: ["output","survival","support","mobility","projectile","dash"], // 恒净穿透双发龙箭
    888: ["output","survival","support","mobility","melee"], // 不挠之剑极速巨兽斩
    889: ["output","survival","support","melee"], // 不屈之盾圣盾钢铁壁
    890: ["output","survival","beam"], // 极巨压迫感无极毒龙炮
    891: ["output","survival","melee"], // 无形拳破盾暗冥强击
    894: ["output","support","mobility","chain"], // 电晶体极速雷电囚笼
    895: ["output","survival","cone","beam"], // 龙颚超巨血池龙能波
    896: ["output","survival","control","weather","mobility","melee"], // 苍白嘶鸣冰骑极寒重蹄
    897: ["output","survival","control","support","mobility","dash","beam"], // 漆黑嘶鸣幽灵星碎光
    898: ["output","survival","economy","support","mobility","beam","aura"], // 人马一体丰饶王者征税
    905: ["output","survival","economy","control","weather","nova","aura"], // 唱反调春风狂潮与防尘
    906: ["output","mobility","projectile","boomerang"], // 变换自如千变万花戏法
    909: ["output","survival","projectile","cone","meteor"], // 纯朴闪焰高歌咏唱
    912: ["output","survival","control","weather","support","mobility","melee","dash"], // 自信过度流水舞步
    915: ["output","survival","economy","control","mobility"], // 留香嗅探松露猎手
    917: ["output","survival","control","trail","aura","mine"], // 线阱蜘蛛丝伏击地雷网
    919: ["output","survival","melee","dash"], // 有色眼镜假面飞蝗脚
    921: ["output","survival","support","melee"], // 复生电光双拳起搏
    924: ["output","economy","support","projectile","nova"], // 鼠数儿齐心大扫除账本
    926: ["output","survival","melee"], // 焦香之躯烤炉面包盾
    928: ["output","survival","economy","control"], // 掉籽撒油橄榄果园理财
    932: ["survival","support","output"], // 洁净之盐免疫盐腌碉堡
    935: ["output","survival","melee","beam"], // 引火双骑铠炮与悔念剑
    938: ["output","survival","support"], // 电力转换蓄电弹力蛙
    940: ["output","survival","support","mobility","boomerang","dash","chain"], // 风力发电高空疾电
    946: ["output","survival","control","support","mobility","projectile","nova"], // 乘风穿越风滚幽草
    951: ["output","weather","mobility","cone"], // 叶绿素晴天辣椒双焰
    953: ["output","survival","economy","support","dash"], // 滚球祈祷复生金球账
    955: ["output","survival","economy","mobility","beam"], // 适时顺风飘浮光束
    957: ["output","economy","control","melee"], // 破格巨匠大锤搜刮
    960: ["output","survival","control","weather","mobility","projectile"], // 黏滑三头水柱潜沙连击
    963: ["output","survival","mobility","melee","dash"], // 全能变身英雄喷射重拳
    965: ["output","survival","control","mobility"], // 有毒引擎加速尾气轨迹
    967: ["output","survival","economy","support","mobility","dash"], // 断尾逃脱极速帕底亚快递
    968: ["output","survival","support","melee"], // 食土吸地重钢铁蚯蚓
    969: ["output","survival","control","trail","nova","mine"], // 毒满地晶石绽放毒雷阵
    971: ["output","survival","economy","control","melee"], // 扫墓掘骨幽灵重咬与遗宝
    974: ["output","survival","control","weather","support","mobility","dash"], // 厚脂拨雪寒冰巨鲸冲
    976: ["output","survival","mobility","melee","dash"], // 切身削血极速利刃鱼
    977: ["survival","economy","support"], // 巨型天然水盾鱼库
    978: ["output","economy","support","mobility","projectile","buff"], // 发号施令寿司大厨账本
    984: ["output","survival","weather","mobility","melee","dash"], // 古代重甲战象猛撞突破
    985: ["output","survival","control","weather","support","mobility","buff"], // 古代活性声波光墙辅助
    987: ["output","survival","weather","support","mobility","beam","nova"], // 古代活性高速特攻脆刃
    988: ["output","survival","weather","mobility","melee"], // 古代活性迎头吸血蛾拳
    989: ["output","survival","weather","support","chain"], // 古代活性电磁沙暴磁链
    991: ["output","control","mobility","cone","beam"], // 未来夸克超速冰冻水泵
    992: ["output","survival","melee"], // 未来夸克重型电磁铁拳
    994: ["output","cone"], // 未来夸克火毒等离子蛾
    995: ["output","survival","weather","support"], // 未来夸克电磁尖刺机甲
    996: ["output","survival","control","melee","dash"], // 热交换抗火巨剑突击
    1000: ["output","economy","support","survival"], // 黄金之躯超级财阀帝国
    1004: ["output","projectile","cone","beam","meteor"], // 灾厄之玉极致破防烈焰
    1005: ["output","survival","weather","support","mobility","melee","dash"], // 古代残暴弦月恶龙斩
    1006: ["output","survival","mobility","melee","beam"], // 未来夸克双刃武者剑舞
    1007: ["output","survival","weather","mobility","melee","dash"], // 绯红脉动晴天全向猛撞
    1009: ["output","survival","weather","mobility","cone","beam"], // 古代水蒸气晴水双增光炮
    1010: ["output","survival","melee"], // 未来夸克精神光剑斩
    1012: ["output","survival","economy","nova","aura"], // 款待抹茶治愈茶席
    1015: ["output","projectile","cone","beam"], // 毒锁链心灵暴毒聪明猴
    1016: ["output","survival","control","support","nova","aura","orbit","buff"], // 毒锁链美羽剧毒传播
    1017: ["output","survival","mobility","melee"], // 面影辉映棘藤棒暴击
    1024: ["output","survival","beam","nova"], // 太晶甲壳满血护壁与晶光星陨
  };
  const local=values=>values[G.I18n.lang==='zh'?0:G.I18n.lang==='en'?1:2];
  const sections={role:['定位','Role','Rol'],skill:['技能','Skill','Movimiento'],bond:['职业','Class','Clase']};
  const aliases={trail:'地面轨迹 轨迹',meteor:'天降 陨落',dash:'位移',nova:'冲击波',buff:'属性提升',boomerang:'回旋',beam:'光束',chain:'闪电链',support:'团队辅助',output:'增伤',mobility:'移动'};
  const normalize=s=>String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const label=key=>{
    const [section,id]=key.split(':');
    return section==='role'?local(roles[id]):section==='skill'?G.Moves.kindLabel(id):G.SquadBonds.label(id);
  };
  const title=section=>local(sections[section]);
  function options(){
    return {role:Object.keys(roles),skill:Object.keys(G.Moves.KIND_LABELS),bond:G.SquadBonds.ALL_KINDS};
  }
  const cache=new WeakMap();
  function entry(def){
    if(!def)return null;
    const old=cache.get(def);
    if(old?.lang===G.I18n.lang)return old;
    const tags=new Set(),groups=new Set(),words=[];
    for(const id of families[def.root]||[]){
      if(roles[id]){
        tags.add('role:'+id);
        words.push(...roles[id],aliases[id]||'');
      }else{
        tags.add('skill:'+id);
        groups.add(G.SquadBonds.group(id));
        words.push(id,...Object.values(G.Moves.KIND_LABELS[id]),aliases[id]||'');
      }
    }
    for(const group of groups){
      tags.add('bond:'+group);
      const name=G.SquadBonds.label(group);
      words.push(group,name,name+'羁绊',name+'职业羁绊','职业羁绊'+name);
    }
    for(const key of tags)words.push(title(key.split(':')[0])+label(key));
    // Index the live displayed rules, excluding superseded design drafts.
    words.push(...Object.values(def.name));
    const lesson=G.HoennMarket?.lessonText?.(def.root);
    if(lesson)words.push('战后成长 胜利成长 Victory training Entrenamiento tras la victoria',lesson);
    for(const lang of new Set(['zh','en',G.I18n.lang])){
      for(const part of ['base','cost','active','five','eight']){
        const lines=def.display?.[lang]?.[part]??def.description?.[lang]?.[part];
        if(lines)words.push(...[].concat(lines));
      }
    }
    const data={lang:G.I18n.lang,tags:[...tags],text:normalize(words.join(' '))};
    cache.set(def,data);return data;
  }
  function render(def,select){
    const row=document.createElement('div');
    row.className='captain-tags';
    for(const key of entry(def).tags){
      const section=key.split(':')[0],el=document.createElement(select?'button':'span');
      el.className='captain-tag captain-tag-'+section;
      el.dataset.leaderTag=key;
      el.textContent=(section==='role'?'':title(section)+' · ')+label(key);
      if(select){el.type='button';el.onclick=()=>select(key);}
      row.append(el);
    }
    return row;
  }
  return {entry,render,label,title,options,normalize};
})();
