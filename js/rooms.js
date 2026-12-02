(()=>{"use strict";
let client=null,channel=null,user=null,ready=false,heartbeat=null,onState=()=>{},onStatus=()=>{};
async function init(stateCb,statusCb){
 onState=stateCb||(()=>{});onStatus=statusCb||(()=>{});
 if(ready)return user;
 const cfgRes=await fetch("/api/config",{cache:"no-store"});
 if(!cfgRes.ok)throw new Error("تعذر تحميل إعدادات الاتصال");
 const cfg=await cfgRes.json();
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
 channel=client.channel("user:"+user.id,{config:{private:true}});
 channel.on("broadcast",{event:"lunaris-state"},msg=>onState(msg?.payload||{}));
 await new Promise((resolve,reject)=>{
   channel.subscribe(status=>{
    if(status==="SUBSCRIBED"){ready=true;onStatus(true);resolve();}
    else if(status==="CHANNEL_ERROR"||status==="TIMED_OUT"||status==="CLOSED"){onStatus(false);if(!ready)reject(new Error("realtime_unavailable"));}
   });
 });
 heartbeat=window.setInterval(()=>{if(ready)request("heartbeat").catch(()=>{});},12000);
 return user;
}
async function request(event,payload={}){
 if(!client||!ready)throw new Error("not_connected");
 const {data,error}=await client.auth.getSession();
 if(error||!data.session?.access_token)throw new Error("session_expired");
 const response=await fetch("https://bbmrlnlymxznqyyudvld.supabase.co/functions/v1/lunaris-game",{
  method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+data.session.access_token},
  body:JSON.stringify({event,payload}),cache:"no-store"
 });
 const result=await response.json().catch(()=>({ok:false,error:"bad_response"}));
 if(!response.ok||result.ok===false)throw new Error(result.error||"request_failed");
 return result;
}
async function stop(){
 if(heartbeat)clearInterval(heartbeat);heartbeat=null;
 if(channel&&client)await client.removeChannel(channel);
 channel=null;ready=false;client=null;user=null;
}
window.LunarisRooms={init,request,stop,get user(){return user},get ready(){return ready}};
})();