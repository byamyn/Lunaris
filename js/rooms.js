(()=>{"use strict";
let client=null,channel=null,roomChannel=null,activeRoomCode="",user=null,ready=false,publishableKey="",projectUrl="",onState=()=>{},onStatus=()=>{},onRoomState=()=>{};
async function setupClient(){
 if(client)return;
 const cfgRes=await fetch("/api/config",{cache:"no-store"});
 if(!cfgRes.ok)throw new Error("تعذر تحميل إعدادات الاتصال");
 const cfg=await cfgRes.json();projectUrl=cfg.url;publishableKey=cfg.publishableKey;
 if(!window.supabase?.createClient)throw new Error("مكتبة الاتصال غير محملة");
 client=window.supabase.createClient(cfg.url,cfg.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
 client.auth.onAuthStateChange((_event,next)=>{user=next?.user||null;if(next?.access_token)client.realtime.setAuth(next.access_token)});
}
async function init(stateCb,statusCb){
 onState=stateCb||(()=>{});onStatus=statusCb||(()=>{});
 if(ready)return user;
 if(channel){try{await client.removeChannel(channel)}catch{}channel=null}
 if(roomChannel){try{await client.removeChannel(roomChannel)}catch{}roomChannel=null;activeRoomCode=""}
 await setupClient();
 const sessionResult=await client.auth.getSession();
 if(sessionResult.error)throw sessionResult.error;
 const session=sessionResult.data.session;
 if(!session?.access_token||session.user?.is_anonymous)throw new Error("account_required");
 user=session.user;client.realtime.setAuth(session.access_token);
 channel=client.channel("user:"+user.id,{config:{private:true}});
 channel.on("broadcast",{event:"lunaris-state"},msg=>onState(msg?.payload||{}));
 try {
  await new Promise((resolve,reject)=>{
   channel.subscribe(status=>{
    if(status==="SUBSCRIBED"){ready=true;onStatus(true);resolve();}
    else if(status==="CHANNEL_ERROR"||status==="TIMED_OUT"||status==="CLOSED"){const wasReady=ready;ready=false;onStatus(false);if(!wasReady)reject(new Error("realtime_unavailable"));}
   });
  });
 } catch(error) {
  ready=false;
  if(channel){try{await client.removeChannel(channel)}catch{}channel=null}
  onStatus(false);
  throw error;
 }

 return user;
}
async function subscribeRoom(code,stateCb){
 if(!client||!ready)throw new Error("not_connected");
 const nextCode=String(code||"").trim().toUpperCase();
 if(!/^[A-Z0-9]{4}-[A-Z0-9]{3}$/.test(nextCode))throw new Error("invalid_room_code");
 onRoomState=stateCb||(()=>{});
 if(roomChannel&&activeRoomCode===nextCode)return;
 if(roomChannel){try{await client.removeChannel(roomChannel)}catch{}roomChannel=null;activeRoomCode=""}
 const {data,error}=await client.auth.getSession();
 if(error||!data.session?.access_token)throw new Error("session_expired");
 client.realtime.setAuth(data.session.access_token);
 const next=client.channel("room:"+nextCode,{config:{private:true}});
 next.on("broadcast",{event:"lunaris-position"},msg=>onRoomState(msg?.payload||{}));
 try {
  await new Promise((resolve,reject)=>{
   next.subscribe(status=>{
    if(status==="SUBSCRIBED"){roomChannel=next;activeRoomCode=nextCode;resolve()}
    else if(status==="CHANNEL_ERROR"||status==="TIMED_OUT"||status==="CLOSED")reject(new Error("room_realtime_unavailable"));
   });
  });
 } catch(error) {
  try{await client.removeChannel(next)}catch{}
  if(roomChannel===next){roomChannel=null;activeRoomCode=""}
  throw error;
 }
}
async function unsubscribeRoom(){
 if(roomChannel&&client){try{await client.removeChannel(roomChannel)}catch{}}
 roomChannel=null;activeRoomCode="";
}
async function request(event,payload={},attempt=0){
 if(!client||!ready)throw new Error("not_connected");
 const {data,error}=await client.auth.getSession();
 if(error||!data.session?.access_token)throw new Error("session_expired");
 const response=await fetch(projectUrl+"/functions/v1/lunaris-game",{
  method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+data.session.access_token,"apikey":publishableKey},
  body:JSON.stringify({event,payload}),cache:"no-store"
 });
 const result=await response.json().catch(()=>({ok:false,error:"bad_response"}));
 if(response.status===409 && result?.error==="conflict" && attempt<2){
   await new Promise(resolve=>window.setTimeout(resolve,120*(attempt+1)));
   return request(event,payload,attempt+1);
 }
 if(!response.ok||result.ok===false){const failure=new Error(result.error||"request_failed");failure.details=result;throw failure}
 return result;
}
async function getCurrentProfile(){
 await setupClient();
 const {data,error}=await client.auth.getSession();
 if(error)throw error;
 const current=data.session?.user||null;
 if(!current)return null;
 user=current;
 if(current.is_anonymous)return {user:current,profile:null};
 const {data:profile,error:profileError}=await client.from("profiles").select("display_name,avatar_url").eq("id",current.id).maybeSingle();
 if(profileError)throw profileError;
 return {user:current,profile};
}
async function syncStats(){
 await setupClient();
 if(!user)return null;
 const {data,error}=await client.from("player_stats").select("games_played,wins").eq("user_id",user.id).maybeSingle();
 if(error)throw error;
 const stats={p:Number(data?.games_played)||0,w:Number(data?.wins)||0};
 try{localStorage.setItem("lg_stats",JSON.stringify(stats))}catch{}
 return stats;
}
async function listAssets(category){
 await setupClient();
 if(!["avatar","cover","avatar_frame"].includes(category))throw new Error("invalid_asset_category");
 const {data,error}=await client.from("asset_catalog")
  .select("id,category,asset_key,storage_path,title,display_order")
  .eq("category",category).eq("is_active",true)
  .order("display_order").order("created_at",{ascending:false});
 if(error)throw error;
 return (data||[]).map(item=>({...item,imageUrl:client.storage.from("lunaris-assets").getPublicUrl(item.storage_path).data.publicUrl}));
}
async function signUp(email,password,displayName){
 await setupClient();
 const {data:sessionData}=await client.auth.getSession();
 if(sessionData.session?.user?.is_anonymous)await client.auth.signOut();
 const {data,error}=await client.auth.signUp({email,password,options:{data:{display_name:displayName}}});
 if(error)throw error;
 user=data.user||null;
 return data;
}
async function signIn(email,password){
 await setupClient();
 const {data:sessionData}=await client.auth.getSession();
 if(sessionData.session?.user?.is_anonymous)await client.auth.signOut();
 const {data,error}=await client.auth.signInWithPassword({email,password});
 if(error)throw error;
 user=data.user||null;
 return data;
}
async function getDefaultAvatarUrl(){
 await setupClient();
 const {data,error}=await client.from("asset_catalog")
  .select("storage_path")
  .eq("category","avatar").eq("asset_key","default-profile").eq("is_active",true)
  .limit(1).maybeSingle();
 if(error)throw error;
 if(!data?.storage_path)throw new Error("default_avatar_not_found");
 return client.storage.from("lunaris-assets").getPublicUrl(data.storage_path).data.publicUrl;
}
async function saveProfile(displayName){
 await setupClient();
 const {data:authData,error:authError}=await client.auth.getUser();
 if(authError)throw authError;
 if(!authData.user||authData.user.is_anonymous)throw new Error("authenticated_account_required");
 const safeName=String(displayName||"Player").replace(/[<>]/g,"").trim().slice(0,14)||"Player";
 const {data:existing,error:readError}=await client.from("profiles").select("avatar_url").eq("id",authData.user.id).maybeSingle();
 if(readError)throw readError;
 const avatarUrl=existing?.avatar_url||await getDefaultAvatarUrl();
 const {data,error}=await client.from("profiles").upsert({id:authData.user.id,display_name:safeName,avatar_url:avatarUrl},{onConflict:"id"}).select("display_name,avatar_url").single();
 if(error)throw error;
 return data;
}
async function signOut(){
 await setupClient();
 const {error}=await client.auth.signOut();
 if(error)throw error;
 user=null;ready=false;
 await unsubscribeRoom();
 if(channel){try{await client.removeChannel(channel)}catch{}channel=null}
}
async function resetPassword(email){
 await setupClient();
 const {error}=await client.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin});
 if(error)throw error;
}
window.LunarisRooms={init,request,subscribeRoom,unsubscribeRoom,getCurrentProfile,syncStats,listAssets,getDefaultAvatarUrl,signUp,signIn,signOut,saveProfile,resetPassword,get user(){return user},get ready(){return ready}};
})();