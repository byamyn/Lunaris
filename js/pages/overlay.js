(()=>{
"use strict";
function render({ov,ROLE,DESC,settings,help,mute}){
 if(settings){ov.hidden=false;ov.innerHTML=window.LunarisDialogs.renderSettings({mute})}
 else if(help){ov.hidden=false;ov.innerHTML=window.LunarisDialogs.renderHelp({roles:Object.keys(ROLE).map(role=>({name:ROLE[role],description:DESC[role]}))})}
 else{ov.hidden=true;ov.innerHTML=""}
}
window.LunarisOverlay=Object.freeze({render});
})();