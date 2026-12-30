G.RankingUI = (() => {
  const $ = id => G.UI.$(id), T = (es,en,zh) => G.Server.text(es,en,zh);
  let board='ladder', token=0;
  function node(tag,cls,text){
    const el=document.createElement(tag);
    el.className=cls;
    if(text!=null)el.textContent=text;
    return el;
  }
  function boards(){
    return {
      ladder:T('Liga','Champion ladder','冠军阶梯'),
      nobility:T('Nobleza','Trainer nobility','训练家爵位'),
      survival:T('Récords','High scores','最高分')
    };
  }
  function init(){
    $('rk-mod').onclick=()=>G.ModUI.open();
    $('rk-refresh').onclick=async function(){
      this.disabled=true;
      try{await G.Server.retryRuns?.();}catch(e){G.UI.toast(T("Error","Error","失败"));}
      finally{this.disabled=false;load();}
    };
  }
  function open(){
    if(!G.SocialUI.needOnline())return;
    G.UI.show('scr-rank',true);
    $('rk-mod').classList.toggle('hidden',!G.Ranking.isAdmin());
    $('rk-refresh').textContent=T('Actualizar','Refresh','刷新');
    load();
  }
  function stats(r){
    if(board==='nobility')return ['Lv. '+r.level,r.xp.toLocaleString()+' XP'];
    if(board==='survival')return [r.score.toLocaleString(),r.stars+'★ · '+G.U.mmss(r.t)];
    const tier=G.LeagueRank.local(G.LeagueRank.TIERS[r.tier-1].name);
    return [tier,r.tier===8?'🏅 '+r.medals+' · P'+r.protocol:r.stars+' / 3 ★'];
  }
  function player(r,podium){
    const mine=r.uid===G.Server.user?.uid, [value,sub]=stats(r);
    const el=node('article',(podium?'t-podium p'+r.pos:'t-row')+(mine?' self':''));
    const profile=node('button','t-person');
    profile.onclick=()=>G.ProfileUI?.show(r.uid);
    profile.append(node('b','t-pos',r.pos===1?'♛ 1':'#'+r.pos));
    const icon=node('span','t-avatar');
    if(r.dex&&G.DEX_BY[r.dex])icon.append(G.UI.spriteCanvas(r.dex,48,44,{scale:1}));
    else icon.append(node('i','t-ball'));
    const name=node('span','t-name',r.name);

    if(r.character)name.prepend(node('small','',T('Personaje','Character','角色展示')));
    profile.append(icon,name,node('b','t-value',value),node('small','t-sub',sub));
    el.append(profile);
    if(!mine){
      const report=node('button','t-report','⚑');
      const label=T('Denunciar','Report','举报');
      report.setAttribute('aria-label',label+' '+r.name);
      report.onclick=async()=>{
        if(!confirm(label+' · '+r.name+'?'))return;
        report.disabled=true;
        try{await G.Ranking.report(board,r.uid);G.UI.toast(T('Reporte enviado','Report sent','已举报'));}
        catch(e){report.disabled=false;G.UI.toast(T("Error","Error","失败"));}
      };
      el.append(report);
    }
    return el;
  }
  async function load(){
    const id=++token, list=$('rk-list'), me=$('rk-me'), modes=boards();
    $('rk-mode').replaceChildren(...Object.entries(modes).map(([key,title])=>{
      const tab=node('button','',title);
      tab.setAttribute('aria-pressed',key===board);
      tab.onclick=()=>{if(board!==key){board=key;load();}};
      return tab;
    }));
    list.textContent=T('Cargando…','Loading…','加载中');
    me.replaceChildren();
    try{
      const data=await G.Ranking.list(board);
      if(id!==token)return;
      if(!data.season)throw Error(T('Sin conexión','Offline','未连接'));
      $('rk-season').textContent=data.season;
      $('rk-theme').textContent=data.season==='S1'?T('Invasión de la Marea Negra','Black Tide Invasion','黑潮入侵'):T('Clasificación','Rankings','赛季排行');
      const stage=node('div','t-stage');
      for(const pos of [2,1,3]){
        const r=data.rows[pos-1];
        stage.append(r?player(r,true):node('div','t-podium vacant p'+pos,'#'+pos+' · '+T('Vacante','Open','空缺')));
      }
      const results=node('div','lr-results');
      results.append(node('h3','','TOP 100'));
      list.replaceChildren(stage,results);
      for(const r of data.rows.slice(3))results.append(player(r,false));
      list.scrollTop=0;
      me.append(node('b','',T('Mi puesto','My rank','我的排名')),node('strong','',data.me?'#'+data.me.pos:T('Sin rango','Unranked','未上榜')));
      if(data.me)me.append(node('span','',stats(data.me).join('  ·  ')));
    }catch(e){if(id===token)list.textContent=T('Sin conexión','Offline','未连接');}
  }
  return {init,open};
})();
