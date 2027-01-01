/* Independent PP, delayed recovery-state transitions, exhaustion reload windup and shared reserve PP. */
G.MovePP = (() => {
  const players=new WeakMap();
  const RELOAD_DELAY=1;
  const BASE_MAX=Object.freeze({
    melee:15, dash:10, buff:10,
    projectile:24, cone:5, boomerang:12,
    beam:5, chain:12, aura:5,
    nova:5, meteor:3, trail:2,
    orbit:16, mine:2, turret:3
  });
  const baseMax=m=>BASE_MAX[m?.kind]??15;
  const max=(p,m)=>{const flat=Math.max(0,p.maxPpBonus||0)+(G.UniqueItems?.maxPpFlat?.(p,m)||0)+(G.TypeBonds?.ppFlat?.(p)||0),specMul=G.Specialization?.stats(m).maxPP||1,itemMul=G.UniqueItems?.maxPpMul?.(p,m)||1,raw=(baseMax(m)+flat)*specMul*itemMul;return Math.max(1,itemMul>1?Math.ceil(raw-1e-9):Math.floor(raw));};
  const busy=(p,m)=>G.SquadAssault?.controls(p)&&!G.SquadAssault.canAttack(p)?false:G.MoveControl?G.MoveControl.releasing(p,m):(p.moves||[]).includes(m);
  const factor=(p,on)=>on?.7:1.5*(G.Abilities?.has(p,'innerfocus')?1.2:1);
  const squadRefilling=(p,s)=>!!(p?.isSquadMember&&s?.refilling);
  function triggerExhaustion(p,s,need=1){
    const empty=s.current<=1e-8;
    const delay=RELOAD_DELAY*(G.UniqueItems?.reloadDelayFactor?.(p)??1);
    if(p?.isSquadMember){
      if(!s.refilling){s.refilling=true;if(empty)s.reloadDelay=delay;s.exhausted=true;s.exhaustNeed=Math.max(1,need||1);}
    }else if(!s.exhausted&&empty){
      s.exhausted=true;s.exhaustNeed=Math.max(1,need||1);s.reloadDelay=delay;
    }
  }
  function state(p,m){
    let moves=players.get(p);if(!moves)players.set(p,moves=new WeakMap());
    let s=moves.get(m),cap=max(p,m),extra=5*(G.Items?.count(p,'candyjar')||0);
    if(!s){const on=busy(p,m),primary=p.isPrimaryMove?.(m)??true;s={current:cap,max:cap,limit:cap+extra,on,target:on,primary,targetPrimary:primary,inertia:0,refilling:false,reloadDelay:0,exhausted:false,exhaustNeed:1};moves.set(m,s);}
    if(s.max!==cap){s.current=cap>s.max?s.current+cap-s.max:Math.min(s.current,cap+extra);s.max=cap;if(s.current>=s.max-1e-8){s.refilling=false;s.reloadDelay=0;s.exhausted=false;}}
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
    if(p.ppPotionReady&&!p.remote&&p.moves.includes(m)){s.current=Math.min(s.limit,s.current+p.ppPotionReady);p.ppPotionReady=0;if(s.current>=(s.exhaustNeed||1)-1e-8)s.exhausted=false;}
    if(G.BreakItems?.useFree(p,m)){s.plan=null;return true;}
    const base=G.LeaderAbilities?.ppCost(p,m,q.double?2:1)??(q.double?2:1),available=()=>Math.floor(s.current+1e-8)+Math.floor(p.tempPP||0);
    if(available()<base){
      G.BreakItems?.onEmpty(p,m,base-Math.floor(s.current+1e-8));
      if(available()<base){triggerExhaustion(p,s,base);return false;}
    }
    const free=Math.min(1,(q.free||0)+(p.ppRetention||0));
    if(s.plan==null)s.plan=free&&Math.random()<free?0:base*(q.phase&&Math.random()<.3?2:1);
    if(available()<s.plan){
      G.BreakItems?.onEmpty(p,m,s.plan-Math.floor(s.current+1e-8));
      if(available()<s.plan){triggerExhaustion(p,s,s.plan);return false;}
    }
    const regular=Math.min(s.plan,Math.floor(s.current+1e-8));s.current=Math.max(0,s.current-regular);if(G.ExpeditionGrowth)G.ExpeditionGrowth.spendTemp(p,s.plan-regular);else p.tempPP=Math.max(0,(p.tempPP||0)-(s.plan-regular));s.plan=null;
    const sustainActive=m.kind==='orbit'||(m.kind==='beam'&&G.SquadBonds?.stats?.(p,m)?.tier===7);
    if(!sustainActive&&available()<base)triggerExhaustion(p,s,base);
    return true;
  }
  function recover(s,amount,p=null){
    const wasBelow=s.current<s.max-1e-8;
    if(s.current<s.max){const normal=Math.min(amount,s.max-s.current);s.current+=normal;amount-=normal;}
    if(amount>0)s.current=Math.min(s.limit,s.current+amount*.5);
    if(wasBelow&&s.current>=s.max-1e-8&&p)G.UniqueItems?.onPpFull?.(p);
  }
  // Maintenance costs are not fresh casts: no potion, free-cast roll or cast event.
  function spend(p,m,n=1){
    if(!Number.isSafeInteger(n)||n<1)return false;if(G.TrainerTalents?.noPP(p,m))return true;
    const s=state(p,m);if(squadRefilling(p,s))return false;
    const regular=Math.min(n,Math.floor(s.current+1e-8));
    if(regular+Math.floor(p.tempPP||0)<n){triggerExhaustion(p,s,n);return false;}
    s.current=Math.max(0,s.current-regular);if(G.ExpeditionGrowth)G.ExpeditionGrowth.spendTemp(p,n-regular);else p.tempPP=Math.max(0,(p.tempPP||0)-(n-regular));return true;
  }
  function tick(p,dt){
    if(p.dead||p.remote||G.SquadAssault&&!G.SquadAssault.canRecover(p))return;
    if(p.isSquadMember){
      for(const m of p.moves){
        const s=state(p,m);
        const forceRefill=G.SquadAssault?.controls(p)&&G.SquadAssault.mode(p)==='refill';
        if(!s.refilling&&!forceRefill)continue;
        let left=Math.max(0,dt);
        if(s.reloadDelay>0){const wait=Math.min(left,s.reloadDelay);s.reloadDelay=Math.max(0,s.reloadDelay-wait);left-=wait;if(s.reloadDelay<=1e-8)s.reloadDelay=0;}
        const interval=p.ppIntervalFor?.(m,false)||p.ppInterval||1;
        s.on=false;s.target=false;s.inertia=0;
        if(left>0)recover(s,left*factor(p,false)/interval,p);
        if(s.current>=s.max-1e-8){s.current=Math.max(s.current,s.max);s.refilling=false;s.reloadDelay=0;s.exhausted=false;}
      }
      return;
    }
    for(const m of p.moves){
      const s=state(p,m),next=busy(p,m),primary=p.isPrimaryMove?.(m)??true;let left=Math.max(0,dt);
      const interval=()=>p.ppIntervalFor?.(m,s.primary)||p.ppInterval||1;
      if(next!==s.target||primary!==s.targetPrimary){s.target=next;s.targetPrimary=primary;s.inertia=next===s.on&&primary===s.primary?0:1;}
      if(s.reloadDelay>0){const wait=Math.min(left,s.reloadDelay);s.reloadDelay=Math.max(0,s.reloadDelay-wait);left-=wait;if(s.reloadDelay<=1e-8)s.reloadDelay=0;}
      if(left>0&&s.inertia>0){const old=Math.min(left,s.inertia);recover(s,old*factor(p,s.on)/interval(),p);s.inertia-=old;left-=old;if(s.inertia<=1e-8){s.inertia=0;s.on=s.target;s.primary=s.targetPrimary;}}
      if(left>0)recover(s,left*factor(p,s.on)/interval(),p);
      if(s.exhausted&&s.current>=(s.exhaustNeed||1)-1e-8)s.exhausted=false;
    }
  }
  function restore(p,moves){for(const m of moves||[]){const s=state(p,m);s.current=Math.max(s.current,s.max);s.refilling=false;s.reloadDelay=0;s.exhausted=false;}}
  function add(p,moves,n){for(const m of moves||[]){const s=state(p,m);s.current=Math.min(s.limit,s.current+n);if(s.exhausted&&s.current>=(s.exhaustNeed||1)-1e-8)s.exhausted=false;if(s.current>=s.max-1e-8){s.refilling=false;s.reloadDelay=0;}}}
  function increaseMax(p,n=1){for(const m of p.moves)state(p,m);p.maxPpBonus=(p.maxPpBonus||0)+n;for(const m of p.moves)state(p,m);}
  return {snapshot:p=>p.moves.map(m=>({...state(p,m)})),restoreCheckpoint:(p,saved)=>p.moves.forEach((m,i)=>{if(saved?.[i])Object.assign(state(p,m),saved[i]);}),RELOAD_DELAY,BASE_MAX,baseMax,max,state,isRefilling,consume,spend,tick,restore,add,increaseMax};
})();
