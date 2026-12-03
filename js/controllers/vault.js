(()=>{
"use strict";
function create(d){
 async function loadVaultAssets(){
  const token=d.getToken()+1,category=({avatars:"avatar",covers:"cover",frames:"avatar_frame"})[d.getTab()]||"avatar";
  d.setToken(token);d.setLoading(true);d.setError("");d.setAssets([]);d.render();
  try{
   const items=await window.LunarisRooms.listAssets(category);
   if(token!==d.getToken())return;
   d.setAssets(items);
  }catch(error){
   if(token!==d.getToken())return;
   d.setError(error.message||"تعذر تحميل الصور.");
  }finally{
   if(token===d.getToken()){d.setLoading(false);d.render()}
  }
 }
 return Object.freeze({loadVaultAssets});
}
window.LunarisVaultController=Object.freeze({create});
})();