/* Galar Z dispatch: executes captain Innate Z (2.2s-5.3s) while preserving Galar weather/utility effects and shared boss budgets. */
(()=>{
 const L=G.LeaderAbilities;
 const projectileHit=()=>{};
 function execute(p,d){
  const a=d.active;
  if(a.snow)G.Weather.force('snow',a.snow);
  if(a.sun)G.Weather.force('sun',a.sun);
  if(a.supplies)for(let i=0;i<Math.min(3,a.supplies);i++)G.LeaderKalos.supply(p,'fruit',true);
  if(a.captainCost)p.hp=Math.max(1,p.hp*(1-a.captainCost));
  G.LeaderKalosZ.utility(p,a);
  return L._innateZ(p,d,L.profile());
 }
 let installed=false;
 function install(){
  if(installed)return;
  const handlers={},timings={};
  for(const d of G.LeaderAbilitiesConfig.families.filter(v=>v.generation===8)){
   handlers[d.active.kind]=p=>execute(p,d);
   timings[d.active.kind]=4;
  }
  if(Object.keys(handlers).length!==44)throw Error('Expected 44 Galar Z configurations');
  L.registerZ(handlers,timings);installed=true;
 }
 G.LeaderGalarZ={install,execute,projectileHit};
 if(G.LeaderAbilitiesConfig)install();else G.LeaderAbilitiesReady=G.LeaderAbilitiesReady.then(config=>{install();return config;});
})();
