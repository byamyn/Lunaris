(()=>{
"use strict";
function create(d){
 const game=d.getGame;
 function pendN(){
  const g=game();if(!g)return 0;const ph=g.phase;
  return g.players.filter(p=>{
   if(!d.isHuman(p.id))return false;
   const pm=d.viewFor(g,p.id).prompt;if(!pm)return false;
   if(ph==="NIGHT_WOLVES")return pm.kind==="wolves"&&!g.wolfVotes[p.id];
   if(ph.startsWith("NIGHT_"))return pm.kind!=="sleep"&&!pm.done;
   if(ph==="VOTE"||ph==="REVOTE")return pm.kind==="vote"&&!pm.done;
   return ph==="HUNTER_SHOT"&&pm.kind==="hunter";
  }).length;
 }
 const pending=()=>pendN()>0;
 const wait=async(ms,condition)=>{
  const end=Date.now()+ms,phase=game().phase;
  while(game()&&game().phase===phase&&Date.now()<end&&!condition())await d.sleep(250);
 };
 const left=()=>Math.max(0,(game()?.deadline||0)-Date.now());
 async function loop(){
  if(d.getRemote()||d.getRunning()||!game()||!d.getHost())return;
  d.setRunning(true);
  try{
   for(;;){
    const g=game();if(!g)break;const ph=g.phase;
    if(ph==="GAME_OVER"){d.render();break}
    if(ph.startsWith("NIGHT_")){
     d.botAI.botNight();d.render();
     if(pending())await wait(left(),()=>!pending());else await d.sleep(800);
     if(!game()||game().phase!==ph)continue;
     if(!d.dispatch({type:"TIMEOUT"}))break;
     continue;
    }
    if(ph==="DAWN"){
     d.render();await d.sleep(Math.min(g.settings.dawnMs,4000));
     if(game()&&game().phase===ph&&!d.dispatch({type:"TIMEOUT"}))break;
     continue;
    }
    if(ph==="DISCUSSION"){
     d.setSkip(new Set());d.render();
     if(d.getTalked()!==g.night){d.setTalked(g.night);d.botAI.botTalk()}
     await wait(left(),()=>game().players.filter(p=>p.alive&&d.isHuman(p.id)).every(p=>d.getSkip().has(p.id)));
     if(game()&&game().phase===ph&&!d.dispatch({type:"TIMEOUT"}))break;
     continue;
    }
    if(ph==="VOTE"||ph==="REVOTE"){
     for(const b of d.bots())if(game()&&game().phase===ph&&!game().done.includes(b.id))d.botAI.botVote(b);
     if(!game()||game().phase!==ph)continue;
     d.render();await wait(left(),()=>!pending());
     if(game()&&game().phase===ph&&!d.dispatch({type:"TIMEOUT"}))break;
     continue;
    }
    if(ph==="HUNTER_SHOT"){
     d.render();const h=g.hunterQueue[0];
     if(d.isHuman(h))await wait(left(),()=>false);else await d.sleep(1300);
     if(game()&&game().phase===ph){
      if(d.isHuman(h))d.dispatch({type:"TIMEOUT"});
      else d.dispatch({type:"HUNTER_SHOOT",actor:h,target:d.rnd(d.aids().filter(id=>id!==h))});
     }
     continue;
    }
    break;
   }
  }finally{d.setRunning(false)}
 }
 return Object.freeze({loop,pendN});
}
window.LunarisLocalGameLoop=Object.freeze({create});
})();