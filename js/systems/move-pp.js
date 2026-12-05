/* Independent PP, delayed recovery-state transitions and shared reserve PP. */
G.MovePP = (() => {
  const players=new WeakMap();
  const baseMax=m=>m.kind==='melee'?24:m.kind==='dash'?20:m.kind==='buff'?10:15;
  const max=(p,m)=>Math.max(1,Math.floor((baseMax(m)+Math.max(0,p.maxPpBonus||0))*(G.Specialization?.stats(m).maxPP||1)));
  const busy=(p,m)=>G.SquadAssault?.controls(p)&&!G.SquadAssault.canAttack(p)?false:G.MoveControl?G.MoveControl.releasing(p,m):(p.moves||[]).includes(m);
  const factor=(p,on)=>on?.7:1.5*(G.Abilities?.has(p,'innerfocus')?1.2:1);
  const squadRefilling=(p,s)=>!!(p?.isSquadMember&&s?.refilling);
  function state(p,m){
    let moves=players.get(p);if(!moves)players.set(p,moves=new WeakMap());
    let s=moves.get(m),cap=max(p,m),extra=5*(G.Items?.count(p,'candyjar')||0);
    if(!s){const on=busy(p,m),primary=p.isPrimaryMove?.(m)??true;s={current:cap,max:cap,limit:cap+extra,on,target:on,primary,targetPrimary:primary,inertia:0,refilling:false};moves.set(m,s);}
    if(s.max!==cap){s.current=cap>s.max?s.current+cap-s.max:Math.min(s.current,cap+extra);s.max=cap;if(s.current>=s.max-1e-8)s.refilling=false;}
    s.limit=cap+extra;s.current=Math.min(s.limit,s.current);return s;
  }
  function isRefilling(p,m){
    if(!p?.isSquadMember)return false;
    const s=state(p,m);
    return !!(s.refilling||(G.SquadAssault?.controls(p)&&G.SquadAssault.mode(p)==='refill'&&s.current<s.max-1e-8));
  }
  function consume(p,m){
    if(G.TrainerTalents?.noPP(p,m))return true;
    const s=state(p,m),q=G.Specialization?.stats(m)||{free:0,phase:false,double:false};
    if(squadRefilling(p,s))return false;
    if(p.ppPotionReady&&!p.remote&&p.moves.includes(m)){s.current=Math.min(s.limit,s.current+p.ppPotionReady);p.ppPotionReady=0;}
    if(G.BreakItems?.useFree(p,m)){s.plan=null;return true;}
    const base=G.LeaderAbilities?.ppCost(p,m,q.double?2:1)??(q.double?2:1),available=()=>Math.floor(s.current+1e-8)+Math.floor(p.tempPP||0);
    if(available()<base){
      G.BreakItems?.onEmpty(p,m,base-Math.floor(s.current+1e-8));
      if(available()<base){if(p.isSquadMember)s.refilling=true;return false;}
    }
    const free=Math.min(1,(q.free||0)+(p.ppRetention||0));
    if(s.plan==null)s.plan=free&&Math.random()<free?0:base*(q.phase&&Math.random()<.3?2:1);
    if(available()<s.plan){
      G.BreakItems?.onEmpty(p,m,s.plan-Math.floor(s.current+1e-8));
      if(available()<s.plan){if(p.isSquadMember)s.refilling=true;return false;}
    }
    const regular=Math.min(s.plan,Math.floor(s.current+1e-8));s.current=Math.max(0,s.current-regular);if(G.ExpeditionGrowth)G.ExpeditionGrowth.spendTemp(p,s.plan-regular);else p.tempPP=Math.max(0,(p.tempPP||0)-(s.plan-regular));s.plan=null;
    const sustainActive=m.kind==='orbit'||(m.kind==='beam'&&G.SquadBonds?.stats?.(p,m)?.tier===7);
    if(p.isSquadMember&&!sustainActive&&available()<base)s.refilling=true;
    return true;
  }
  function recover(s,amount){
    if(s.current<s.max){const normal=Math.min(amount,s.max-s.current);s.current+=normal;amount-=normal;}
    if(amount>0)s.current=Math.min(s.limit,s.current+amount*.5);
  }
  // Maintenance costs are not fresh casts: no potion, free-cast roll or cast event.
  function spend(p,m,n=1){
    if(!Number.isSafeInteger(n)||n<1)return false;if(G.TrainerTalents?.noPP(p,m))return true;
    const s=state(p,m);if(squadRefilling(p,s))return false;
    const regular=Math.min(n,Math.floor(s.current+1e-8));
    if(regular+Math.floor(p.tempPP||0)<n){if(p.isSquadMember)s.refilling=true;return false;}
    s.current=Math.max(0,s.current-regular);if(G.ExpeditionGrowth)G.ExpeditionGrowth.spendTemp(p,n-regular);else p.tempPP=Math.max(0,(p.tempPP||0)-(n-regular));return true;
  }
  function tick(p,dt){
    if(p.dead||p.remote||G.SquadAssault&&!G.SquadAssault.canRecover(p))return;
    if(p.isSquadMember){
      for(const m of p.moves){
        const s=state(p,m);
        const forceRefill=G.SquadAssault?.controls(p)&&G.SquadAssault.mode(p)==='refill';
        if(!s.refilling&&!forceRefill)continue;
        const left=Math.max(0,dt),interval=p.ppIntervalFor?.(m,false)||p.ppInterval||1;
        s.on=false;s.target=false;s.inertia=0;
        if(left>0)recover(s,left*factor(p,false)/interval);
        if(s.current>=s.max-1e-8){s.current=Math.max(s.current,s.max);s.refilling=false;}
      }
      return;
    }
    for(const m of p.moves){
      const s=state(p,m),next=busy(p,m),primary=p.isPrimaryMove?.(m)??true;let left=Math.max(0,dt);
      const interval=()=>p.ppIntervalFor?.(m,s.primary)||p.ppInterval||1;
      if(next!==s.target||primary!==s.targetPrimary){s.target=next;s.targetPrimary=primary;s.inertia=next===s.on&&primary===s.primary?0:1;}
      if(s.inertia>0){const old=Math.min(left,s.inertia);recover(s,old*factor(p,s.on)/interval());s.inertia-=old;left-=old;if(s.inertia<=1e-8){s.inertia=0;s.on=s.target;s.primary=s.targetPrimary;}}
      if(left>0)recover(s,left*factor(p,s.on)/interval());
    }
  }
  function restore(p,moves){for(const m of moves||[]){const s=state(p,m);s.current=Math.max(s.current,s.max);s.refilling=false;}}
  function add(p,moves,n){for(const m of moves||[]){const s=state(p,m);s.current=Math.min(s.limit,s.current+n);if(s.current>=s.max-1e-8)s.refilling=false;}}
  function increaseMax(p,n=1){for(const m of p.moves)state(p,m);p.maxPpBonus=(p.maxPpBonus||0)+n;for(const m of p.moves)state(p,m);}
  return {snapshot:p=>p.moves.map(m=>({...state(p,m)})),restoreCheckpoint:(p,saved)=>p.moves.forEach((m,i)=>{if(saved?.[i])Object.assign(state(p,m),saved[i]);}),baseMax,max,state,isRefilling,consume,spend,tick,restore,add,increaseMax};
})();
