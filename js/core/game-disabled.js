(()=>{"use strict";
const unavailable=()=>{throw new Error("game_system_removed")};
window.LunarisEngine=Object.freeze({
 createGame:unavailable,
 applyAction:()=>({ok:false,error:"game_system_removed"}),
 viewFor:()=>null,
 canGuardTarget:()=>false
});
window.LunarisBots=Object.freeze({create:()=>Object.freeze({
 botNight(){},botVote(){},botTalk(){},botReply(){}
})});
window.LunarisLocalGameLoop=Object.freeze({create:()=>Object.freeze({
 loop(){},pendN(){return 0}
})});
})();