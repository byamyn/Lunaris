(()=>{"use strict";
function render({ov,ROLE,DESC,settings,help,mute}){
 const wasHidden=ov.hidden;
 if(settings){ov.hidden=false;ov.innerHTML=window.LunarisDialogs.renderSettings({mute})}
 else if(help){ov.hidden=false;ov.innerHTML=window.LunarisDialogs.renderHelp({roles:Object.keys(ROLE).map(role=>({name:ROLE[role],description:DESC[role]}))})}
 else{ov.hidden=true;ov.innerHTML="";return}
 if(wasHidden)ov.querySelector("button")?.focus({preventScroll:true});
}
window.LunarisOverlay=Object.freeze({render});
})();
