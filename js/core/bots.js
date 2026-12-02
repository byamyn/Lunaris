(()=>{
"use strict";
function create(d){
 const game=d.getGame;
 function botNight(){
  const first=game();if(!first)return;const ph=first.phase;
  if(ph==="NIGHT_GUARD")for(const b of d.bots("guard")){const g=game();if(g.done.includes(b.id))continue;const ids=d.aids(),ok=ids.filter(id=>d.canGuardTarget(id,g.guard.last,ids)),sus=d.getSeerSus();d.dispatch({type:"GUARD",actor:b.id,target:sus&&ok.includes(sus)&&Math.random()<.5?sus:d.rnd(ok)})}
  if(ph==="NIGHT_SEER")for(const b of d.bots("seer")){const g=game();if(g.done.includes(b.id))continue;const known=g.seerChecks.map(c=>c.target),choices=d.aids().filter(id=>id!==b.id&&!known.includes(id));d.dispatch({type:"SEER",actor:b.id,target:choices.length?d.rnd(choices):null})}
  if(ph==="NIGHT_WOLVES"){const wolves=d.bots("wolf"),hasHumanWolf=game().players.some(p=>d.isHuman(p.id)&&p.alive&&p.role==="wolf");let target=Object.values(game().wolfVotes)[0];if(!target){if(hasHumanWolf)return;const non=d.alive().filter(p=>p.role!=="wolf").map(p=>p.id),sus=non.filter(id=>d.getSuspects().has(id));target=sus.length&&Math.random()<.6?d.rnd(sus):d.rnd(non)}for(const b of wolves){const g=game();if(!g.wolfVotes[b.id])d.dispatch({type:"WOLF_VOTE",actor:b.id,target})}}
  if(ph==="NIGHT_WITCH")for(const b of d.bots("witch")){const g=game();if(g.done.includes(b.id))continue;const victim=g.wolfTarget,save=!!victim&&!g.witch.saveUsed&&Math.random()<.6,poison=!g.witch.poisonUsed&&g.night>=3&&Math.random()<.25?d.rnd(d.aids().filter(id=>id!==b.id)):null;d.dispatch({type:"WITCH",actor:b.id,save,poison})}
 }
 function botVote(b){
  const g=game();if(!g)return;const p=d.viewFor(g,b.id).prompt;if(!p||p.kind!=="vote")return;const pool=p.targets;let target;
  if(b.role==="wolf"){const non=pool.filter(id=>game().players.find(x=>x.id===id).role!=="wolf");target=d.rnd(non.length?non:pool);const high=non.slice().sort((x,y)=>(d.getHeat()[y]||0)-(d.getHeat()[x]||0))[0];if(high&&Math.random()<.4)target=high}
  else{const known=(d.viewFor(g,b.id).seerChecks||[]).filter(c=>c.team==="wolves"&&pool.includes(c.target));if(known.length)target=known[0].target;else{const high=pool.slice().sort((x,y)=>(d.getHeat()[y]||0)-(d.getHeat()[x]||0))[0];target=high&&(d.getHeat()[high]||0)>0&&Math.random()<.6?high:d.rnd(pool)}}
  d.dispatch({type:"VOTE",actor:b.id,target});
 }
 async function botTalk(){
  const speakers=d.bots().sort(()=>Math.random()-.5).slice(0,Math.min(4,d.bots().length));
  for(const b of speakers){await d.sleep(750);if(!game())return;const g=game(),others=d.alive().filter(p=>p.id!==b.id),known=(d.viewFor(g,b.id).seerChecks||[]).find(c=>c.team==="wolves"&&g.players.find(p=>p.id===c.target).alive);let message;
   if(known){message=`أكاد أجزم أن ${g.players.find(p=>p.id===known.target).name} ذئب.`;d.accuse(known.target,2);d.setSeerSus(b.id);d.getSuspects().add(b.id)}
   else if(b.role==="wolf"&&g.night>=2&&Math.random()<.15){const t=d.rnd(others.filter(p=>p.role!=="wolf"));message=`أنا العرّافة، وكشفتُ أن ${t.name} ذئب!`;d.accuse(t.id,2)}
   else if(Math.random()<.68){const pool=b.role==="wolf"?others.filter(p=>p.role!=="wolf"):others,t=d.rnd(pool.length?pool:others);message=d.rnd([`أشعر أن ${t.name} يخفي شيئاً.`,`${t.name} هادئ أكثر من اللازم!`,`لا أثق بـ${t.name}، تصرفاته غريبة.`,`أصوّت ضد ${t.name} اليوم.`]);d.accuse(t.id)}
   else message=d.rnd(["أنا قروي بريء، صدقوني.","لا تتسرّعوا، فكّروا جيداً قبل التصويت.","الذئاب تحب الفوضى، لنرتب أفكارنا."]);
   d.post(b.name,message);d.setSay(b.id);d.tap();d.render()}
 }
 async function botReply(message,who){
  const g=game();if(!g)return;const named=g.players.filter(p=>!d.isHuman(p.id)&&p.alive&&message.includes(p.name));if(named.some(p=>p.role==="wolf"))d.getSuspects().add(d.getMe());const target=named[0];if(!target)return;
  await d.sleep(700);if(!game()||game().phase!=="DISCUSSION")return;const speaker=who||"";d.post(target.name,d.rnd([`لماذا تتهمني يا ${speaker}؟ أنا بريء!`,`هذا اتهام بلا دليل يا ${speaker}.`,"أنا؟! الذئب ليس أنا، فكّروا مجدداً."]));d.setSay(target.id);d.render();
  const allies=d.bots().filter(b=>b.id!==target.id);if(allies.length&&Math.random()<.6){await d.sleep(800);if(!game()||game().phase!=="DISCUSSION")return;const ally=d.rnd(allies),agree=Math.random()<.5;d.post(ally.name,agree?`فعلاً، ${target.name} يتصرف بغرابة.`:`${target.name} لا يبدو لي ذئباً، لنهدأ.`);if(agree)d.accuse(target.id,1);else d.getHeat()[target.id]=Math.max(0,(d.getHeat()[target.id]||0)-1);d.setSay(ally.id);d.render()}
  d.setSay(null);d.render();
 }
 return Object.freeze({botNight,botVote,botTalk,botReply});
}
window.LunarisBots=Object.freeze({create});
})();