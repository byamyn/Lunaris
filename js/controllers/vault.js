(()=>{
"use strict";
function create(d){
 async function loadVaultAssets(){
  const token=d.getToken()+1;d.setToken(token);d.setLoading(true);d.setError("");d.render();
  try{const [avatars,covers]=await Promise.all([window.LunarisRooms.listAssets("avatar"),window.LunarisRooms.listAssets("cover")]);if(token!==d.getToken())return;d.setAssets({avatars,covers})}
  catch(error){if(token!==d.getToken())return;d.setError(error.message||"تعذر تحميل الصور.")}
  finally{if(token===d.getToken()){d.setLoading(false);d.render()}}
 }
 return Object.freeze({loadVaultAssets});
}
window.LunarisVaultController=Object.freeze({create});
})();
