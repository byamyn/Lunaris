(()=>{"use strict";
let client=null,channel=null,user=null,ready=false,publishableKey="",projectUrl="",onState=()=>{},onStatus=()=>{};
async function init(stateCb,statusCb){
 onState=stateCb||(()=>{});onStatus=statusCb||(()=>{});
 if(ready)return user;
 const cfgRes=await fetch("/api/config",{cache:"no-store"});
 if(!cfgRes.ok)throw new Error("تعذر تحميل إعدادات الاتصال");
 const cfg=await cfgRes.json();projectUrl=cfg.url;publishableKey=cfg.publishableKey;
 if(!window.supabase?.createClient)throw new Error("مكتبة الاتصال غير محملة");
 client=window.supabase.createClient(cfg.url,cfg.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
 let sessionResult=await client.auth.getSession();
 if(sessionResult.error)throw sessionResult.error;
 if(!sessionResult.data.session){
   const signed=await client.auth.signInAnonymously();
   if(signed.error)throw new Error("anonymous_auth_disabled");
   sessionResult=await client.auth.getSession();
 }
 const session=sessionResult.data.session;
 if(!session?.access_token)throw new Error("auth_session_missing");
 user=session.user;client.realtime.setAuth(session.access_token);
 client.auth.onAuthStateChange((_event,next)=>{if(next?.access_token)client.realtime.setAuth(next.access_token)});
 channel=client.channel("user:"+user.id,{config:{private:true}});
 channel.on("broadcast",{event:"lunaris-state"},msg=>onState(msg?.payload||{}));
 await new Promise((resolve,reject)=>{
   channel.subscribe(status=>{
    if(status==="SUBSCRIBED"){ready=true;onStatus(true);resolve();}
    else if(status==="CHANNEL_ERROR"||status==="TIMED_OUT"||status==="CLOSED"){const wasReady=ready;ready=false;onStatus(false);if(!wasReady)reject(new Error("realtime_unavailable"));}
   });
 });

 return user;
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
 if(!response.ok||result.ok===false)throw new Error(result.error||"request_failed");
 return result;
}
async function stop(){
 
 if(channel&&client)await client.removeChannel(channel);
 channel=null;ready=false;client=null;user=null;
}
window.LunarisRooms={init,request,stop,get user(){return user},get ready(){return ready}};
})();