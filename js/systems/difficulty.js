/* Eight-star rules and smooth, bounded in-run growth. */
G.Difficulty = (() => {
  const WIN = 20 * 60;
  let current = 1;
  const level = n => Number.isInteger(n) && n >= 1 && n <= 8 ? n : 1;
  const map = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {};
  const seconds = x => Number.isFinite(x) && x > 0 ? x : 0;
  const receipt=r=>r&&Number.isSafeInteger(r.coins)&&r.coins>0&&r.coins<=1e9&&seconds(r.at);
  const factors = (n = current) => ({ hp: 0.7 * (level(n) === 1 ? 0.8 : 1), dmg: 0.8 * (level(n) <= 2 ? 0.5 : 1), spd: level(n) <= 3 ? 0.67 : 1 });
  const HP_CAP=[8,10,13,17,22,28,35,43], DMG_CAP=[1.6,2.1,2.8,3.6,4.5,5.6,6.9,8.4];
  const SCORE_MULT=[.8,1.2,1.8,2.6,3.8,5.2,7.2,10];
  const SCORE_KEYS=['normal','elite','boss','rift','events','speedClear','loot'];
  function scoreCounts(input={}) {
    return Object.fromEntries(SCORE_KEYS.map(k=>[k,Math.max(0,Math.min(2e6,Math.floor(Number(input[k])||0)))]));
  }
  const scoreMultiplier=(n=current)=>SCORE_MULT[level(n)-1];
  function computeLootScore(captainLevel=1, specialItems=null) {
    const lv=Math.max(1,Math.min(500,Math.floor(Number(captainLevel)||1)));
    const levelScore=lv*220;
    let itemScore=0, itemCount=0, bossItemCount=0;
    if(specialItems&&typeof specialItems==='object'){
      for(const [id,raw] of Object.entries(specialItems)){
        const cnt=Math.max(0,Math.floor(Number(raw)||0));
        if(!cnt)continue;
        const def=G.Items?.BY?.[id];
        const isBoss=!!def?.boss;
        const unitPts=isBoss?850:(id.startsWith('u_')||id.startsWith('bond_'))?420:320;
        itemScore+=unitPts*cnt;
        itemCount+=cnt;
        if(isBoss)bossItemCount+=cnt;
      }
    }
    return { levelScore, itemScore, itemCount, bossItemCount, total: Math.min(2e6, levelScore + itemScore) };
  }
  function score(input={},time=0,n=current) {
    const counts=scoreCounts(input);
    const kills=counts.normal+counts.elite*5+counts.boss*100+counts.rift*120;
    const speedClear=counts.speedClear;
    const events=counts.events*450;
    const loot=counts.loot;
    const base=kills+speedClear+events+loot,multiplier=scoreMultiplier(n);
    return {version:2,counts,kills,speedClear,events,loot,survival:0,base,multiplier,total:Math.floor(base*multiplier)};
  }
  const rewardCoins=points=>Math.floor(Math.max(0,points)*.1);
  function growth(t, kind='normal', n=current){
    const i=level(n)-1,x=(Math.max(0,t-120)/(900-i*50))**3,p=x/(1+x);
    const q0=(Math.max(0,t-300)/600)**2,q=q0/(1+q0);
    const h=kind==='boss'?.13+.57*q:kind==='rift'?.3+.65*q:1,d=kind==='boss'?.55:kind==='rift'?.7:1;
    const bx=(Math.max(0,t-120)/(600-i*32))**3,bp=bx/(1+bx);
    return {hp:1+HP_CAP[i]*h*(kind==='normal'?p:bp),dmg:1+DMG_CAP[i]*d*p,spd:1+Math.min(.35,Math.max(0,t)/1400)};
  }
  const rewards=()=>1; // Legacy callers receive no direct difficulty reward multiplier.
  const eliteChance=(n=current)=>level(n)>=6?.01:.005;
  const treasureChance=(n=current)=>.002*rewards(n);
  const corruptionChance=(n=current)=>level(n)>=8?.2:level(n)>=7?.15:0;
  const DIFF_DR_FALLBACK=[0,0.02,0.06,0.10,0.15,0.20,0.25,0.30];
  function expeditionProfile(n = current) {
    const s = level(n);
    if (G.ExpeditionRules?.monsterDifficultyProfile) return G.ExpeditionRules.monsterDifficultyProfile(s);
    const list = G.EconomyConfig?.monsterLevel?.difficulty;
    if (Array.isArray(list) && list[s - 1]) return list[s - 1];
    return { star: s, hpGrowthMul: 1, dmgGrowthMul: 1, baseCycleEndXp: 320, damageReduction: DIFF_DR_FALLBACK[s - 1] || 0, resistancePerLv: s === 8 ? 1 : 0 };
  }
  const damageReduction = (n = current) => Number(expeditionProfile(n)?.damageReduction) || 0;
  const TRAITS=[
    [2,'Los Pokémon se vuelven más robustos.'],[3,'Los Pokémon se vuelven más feroces.'],
    [4,'Los Pokémon se vuelven más ágiles.'],[5,'Los Pokémon tienden a rodearte.'],
    [5,'Aparecen más variedades de Pokémon.'],[6,'Aparecen más Pokémon de élite.'],
    [7,'Pueden aparecer mejoras contaminadas.'],[8,'Los Pokémon obtienen resistencia que aumenta gradualmente.']
  ];
  const traits=(n=current)=>TRAITS.filter(([at])=>level(n)>=at).map(([,s])=>s);
  function onHurt(){
    // 8★ 词条已改为怪物获得逐渐提升的抗性，不再触发受伤概率减速与驱散增益。
    return false;
  }
  function debugLevel(n){
    if(!G.Dev?.canUse())return false;current=level(n);G.Game.debugMark();
    if(G.Game.challenge){G.Game.challenge.stars=current;G.Game.challenge.eligible=false;}
    return true;
  }
  function unlocked(s) {
    let n = 1;
    while (n < 8 && s.difficulty?.cleared?.[n]) n++;
    return n;
  }
  function normalize(s) {
    const d = map(s.difficulty), cleared = {}, cashouts={};
    for (let n = 1; n <= 8; n++) if (d.cleared?.[n] === true) cleared[n] = true;
    for(let n=1;n<=8;n++){
      const r=d.cashouts?.[n];
      if(receipt(r))cashouts[n]={coins:r.coins,at:r.at};
    }
    s.difficulty = { selected: level(d.selected), cleared, cashouts };
    s.difficulty.selected = Math.min(s.difficulty.selected, unlocked(s));
    const records = {};
    for (const [dex, rows] of Object.entries(map(s.difficultyRecords))) {
      if (G.DEX_BY[dex]?.dex !== +dex) continue;
      const result = {};
      for (let n = 1; n <= 8; n++) {
        const r = map(rows?.[n]), best = seconds(r.best);
        if (best || r.inherited === true || r.expedition === true) {
          result[n] = {
            best,
            won: r.won === true && (best > WIN || r.inherited === true || r.expedition === true),
            ...(r.inherited === true ? { inherited: true } : {}),
            ...(r.expedition === true ? { expedition: true } : {})
          };
        }
      }
      if (Object.keys(result).length) records[dex] = result;
    }
    s.difficultyRecords = records;
  }
  function merge(a, b) {
    const out = { difficulty: { selected: a.difficulty?.selected ?? b.difficulty?.selected, cleared: {},cashouts:{} }, difficultyRecords: {} };
    for (const s of [a, b]) {
      for (let n = 1; n <= 8; n++) if (s.difficulty?.cleared?.[n] === true) out.difficulty.cleared[n] = true;
      for(let n=1;n<=8;n++){
        const r=s.difficulty?.cashouts?.[n],old=out.difficulty.cashouts[n];
        if(receipt(r)&&(!old||r.at<old.at||r.at===old.at&&r.coins<old.coins))out.difficulty.cashouts[n]=r;
      }
      for (const [dex, rows] of Object.entries(map(s.difficultyRecords))) {
        if (G.DEX_BY[dex]?.dex !== +dex) continue;
        const dest = out.difficultyRecords[dex] ||= {};
        for (let n = 1; n <= 8; n++) {
          const r = map(rows?.[n]); if (!seconds(r.best) && r.inherited !== true && r.expedition !== true) continue;
          const old = dest[n] || {};
          dest[n] = {
            best: Math.max(seconds(old.best), seconds(r.best)),
            won: old.won === true || r.won === true,
            ...(old.inherited || r.inherited ? { inherited: true } : {}),
            ...(old.expedition || r.expedition ? { expedition: true } : {})
          };
        }
      }
    }
    normalize(out); return out;
  }
  function select(s, n) {
    if (level(n) !== n || n > unlocked(s)) return false;
    s.difficulty.selected = n; return true;
  }
  function partyLevel(s, members) {
    return Math.min(s.difficulty?.selected || 1, ...members.map(m => level(m.difficultyLimit)));
  }
  function restore(n) {
    current = level(n);
    return current;
  }
  function begin(s, dex, requested) {
    current = requested == null ? Math.min(s.difficulty?.selected || 1, unlocked(s)) : level(requested);
    return { stars: current, dex, victory: false, eligible: current <= unlocked(s) };
  }
  function record(s, run, time, alive, clean) {
    if (!run || !run.eligible || !clean || !seconds(time) || !G.DEX_BY[run.dex]) return false;
    const rows = s.difficultyRecords[run.dex] ||= {};
    const old = rows[run.stars] || { best: 0, won: false };
    const win = alive && (run.mode==='q' ? run.expedition?.arceus===true : time > WIN);
    const isExpeditionWin = win && run.mode === 'q';
    rows[run.stars] = {
      best: Math.max(old.best, time),
      won: old.won || win,
      ...(old.expedition || isExpeditionWin ? { expedition: true } : {})
    };
    if (win) {
      s.difficulty.cleared[run.stars] = true; run.victory = true;
      for (const dex of G.MonProgression?.familyFor?.(run.dex) || [run.dex]) {
        const familyRows = s.difficultyRecords[dex] ||= {}, previous = familyRows[run.stars];
        if (dex !== run.dex) familyRows[run.stars] = {best: previous?.best || 0, won:true, inherited:true};
      }
    }
    return win;
  }
  const cashoutTotal=s=>Object.values(s.difficulty?.cashouts||{}).reduce((n,r)=>n+(receipt(r)?r.coins:0),0);
  const bonusAvailable=(s,n)=>level(n)===n&&!receipt(s.difficulty?.cashouts?.[n]);
  function claimBonus(s,run,coins){
    if(!run?.eligible||!run.victory||!s.difficulty?.cleared?.[run.stars]||!bonusAvailable(s,run.stars)||!Number.isSafeInteger(coins)||coins<=0||coins>5e8)return 0;
    s.difficulty.cashouts||={};s.difficulty.cashouts[run.stars]={coins:coins*2,at:Date.now()};
    s.coins+=coins*2;s.stats.coinsEarned+=coins*2;return coins;
  }
  function highest(s, dex) {
    const rows = s.difficultyRecords?.[dex] || {};
    for (let n = 8; n >= 1; n--) if (rows[n]?.best > 0) return { stars: n, best: rows[n].best };
    return null;
  }
  function frame(s, dex) {
    const rows = s.difficultyRecords?.[dex] || {};
    if (Array.from({ length: 8 }, (_, i) => rows[i + 1]?.won).every(Boolean)) return 'ruby';
    if (rows[5]?.won) return 'emerald';
    return Object.values(rows).some(r => r.won) ? 'gold' : '';
  }
  const completedCount = s => Object.keys(s.difficultyRecords || {}).filter(d => G.DEX_BY[d] && frame(s,+d) === 'ruby').length;
  return { WIN, level, factors, growth, expeditionProfile, damageReduction, rewards, scoreCounts,scoreMultiplier,computeLootScore,score,rewardCoins,SCORE_KEYS, eliteChance, treasureChance, corruptionChance, traits, onHurt,debugLevel,
    normalize, merge, unlocked, select, partyLevel, restore, begin, record, highest, frame,completedCount,cashoutTotal,bonusAvailable,claimBonus,
    get current() { return current; } };
})();
