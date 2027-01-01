/* Alola Z dispatch: executes captain Innate Z (2.2s-5.3s) while preserving Alola tokens, pain purge, and tactical utilities. */
(()=>{
 const K=G.LeaderKalos,L=G.LeaderAbilities,Z=L._z,{actors}=Z;
 function execute(p,d){
  const a=d.active,t=K.now();
  if(a.captainCost)p.hp=Math.max(1,p.hp*(1-a.captainCost));
  if(a.sun)G.Weather.force('sun',a.sun);
  if(a.supplies)for(let i=0;i<Math.min(3,a.supplies);i++)K.supply(p,'fruit',true);
  G.LeaderKalosZ.utility(p,a);
  if(a.agilityBuff){K.s().agilityBuff=a.agilityBuff;K.s().buffUntil=t+(a.duration||5);}
  if(a.shape==='painPurge'){
   for(const ally of actors()){
    const b=Z.own(ally),n=Math.max(0,b.pain||0);b.pain=0;b.painRate=0;
    if(n&&a.painHeal)K.queue(ally,n*a.painHeal);
   }
  }
  return L._innateZ(p,d,L.profile());
 }
 let installed=false;
 function install(){
  if(installed)return;
  const handlers={},timings={};
  for(const d of G.LeaderAbilitiesConfig.families.filter(v=>v.generation===7)){
   handlers[d.active.kind]=p=>execute(p,d);
   timings[d.active.kind]=4;
  }
  if(Object.keys(handlers).length!==54)throw Error('Expected 54 Alola Z configurations');
  L.registerZ(handlers,timings);installed=true;
 }
 G.LeaderAlolaZ={install,execute};
 if(G.LeaderAbilitiesConfig)install();else G.LeaderAbilitiesReady=G.LeaderAbilitiesReady.then(config=>{install();return config;});
})();
