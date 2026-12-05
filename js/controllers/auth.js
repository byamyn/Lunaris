(()=>{
"use strict";
function create(d){
 const rooms=window.LunarisRooms;
 async function submit(){
  const email=String(d.$("#auth-email")?.value||"").trim().toLowerCase(),password=String(d.$("#auth-password")?.value||""),name=d.clean(d.$("#auth-name")?.value||""),confirm=String(d.$("#auth-confirm")?.value||""),signup=d.getAuthMode()==="signup";
  d.setAuthMessage("");
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){d.setAuthMessage("أدخل بريداً إلكترونياً صحيحاً.");d.render();return}
  if(password.length<8){d.setAuthMessage("كلمة المرور يجب أن تتكون من 8 أحرف على الأقل.");d.render();return}
  if(signup&&!name){d.setAuthMessage("اكتب اسم اللاعب الذي سيظهر داخل اللعبة.");d.render();return}
  if(signup&&password!==confirm){d.setAuthMessage("كلمتا المرور غير متطابقتين.");d.render();return}
  d.setAuthBusy(true);d.render();
  try{
   const result=signup?await rooms.signUp(email,password,name):await rooms.signIn(email,password);
   if(!result.session){d.setAuthMessage("تم إنشاء الحساب. افتح رسالة التأكيد في بريدك الإلكتروني، ثم ارجع وسجّل الدخول.");d.setAuthBusy(false);d.render();return}
   const profile=await rooms.saveProfile(name||result.user?.user_metadata?.display_name||email.split("@")[0]),playerName=profile?.display_name||name||email.split("@")[0];
   d.setName(playerName);d.setAvatar(profile?.avatar_url||"");try{localStorage.setItem("lg_name",playerName)}catch{}
   d.setError("");d.setAuthMessage("");d.setAuthBusy(false);d.setScreen("lobby");d.render();
  }catch(error){
   const message=String(error?.message||"");
   d.setAuthMessage(/invalid login credentials/i.test(message)?"البريد الإلكتروني أو كلمة المرور غير صحيحة.":/user already registered|already been registered|email_exists/i.test(message)?"هذا البريد مسجّل بالفعل. انتقل إلى تسجيل الدخول.":/email not confirmed/i.test(message)?"يجب تأكيد بريدك الإلكتروني أولاً.":/password/i.test(message)&&/weak|short/i.test(message)?"كلمة المرور ضعيفة؛ استخدم 8 أحرف على الأقل.":"تعذّر إكمال العملية. تحقق من البيانات وحاول مجدداً.");
   d.setAuthBusy(false);d.render();
  }
 }
 async function forgot(){
  const email=String(d.$("#auth-email")?.value||"").trim().toLowerCase();
  if(!email){d.setAuthMessage("اكتب بريدك الإلكتروني أولاً.");d.render();return}
  d.setAuthBusy(true);d.setAuthMessage("");d.render();
  try{await rooms.resetPassword(email);d.setAuthMessage("إذا كان البريد مسجلاً، ستصلك رسالة لإعادة تعيين كلمة المرور.")}
  catch(error){d.setAuthMessage("تعذّر إرسال رسالة الاستعادة. تحقق من البريد وحاول مجدداً.")}
  d.setAuthBusy(false);d.render();
 }
 async function restore(){
  try{
   const account=await Promise.race([
    rooms.getCurrentProfile(),
    new Promise((_,reject)=>window.setTimeout(()=>reject(new Error("session_restore_timeout")),10000))
   ]);
   if(account?.user&&!account.user.is_anonymous){
    let playerName=account.profile?.display_name||account.user.user_metadata?.display_name||account.user.email?.split("@")[0]||"لاعب";
    try{const saved=await Promise.race([rooms.saveProfile(playerName),new Promise((_,reject)=>window.setTimeout(()=>reject(new Error("profile_save_timeout")),10000))]);playerName=saved?.display_name||playerName;d.setAvatar(saved?.avatar_url||account.profile?.avatar_url||"")}
    catch(error){d.setAvatar(account.profile?.avatar_url||"");console.warn("Profile bootstrap failed",error)}
    d.setName(playerName);try{localStorage.setItem("lg_name",playerName)}catch{}d.setScreen("lobby");
    rooms.syncStats().then(()=>d.render(),()=>{});
   }else{
    d.setScreen("login");
    if(location.hash.includes("error_description"))d.setAuthMessage("تعذّر تأكيد البريد الإلكتروني. افتح الرابط الأحدث في رسالة التأكيد.");
   }
  }catch(error){
   console.warn("Account restore failed",error);
   d.setScreen("login");
   if(error?.message==="session_restore_timeout")d.setAuthMessage("تعذّر استعادة الجلسة. سجّل الدخول للمتابعة.");
  }
  d.render();
 }
 async function logout(){
  try{
   if(d.getRemote()){try{await rooms.request("leave")}catch{}}
   await rooms.signOut();
   d.setRoster([]);d.setRemote(false);d.setHost(true);d.setSettings(false);d.setHelp(false);
   d.setName("");d.setAvatar("");try{localStorage.removeItem("lg_name")}catch{}
   d.setAuthMode("signin");d.setAuthMessage("");d.setAuthBusy(false);d.setError("");d.setScreen("login");d.render();
  }catch(error){d.setError("تعذّر تسجيل الخروج. حاول مرة أخرى.");d.setSettings(true);d.render()}
 }
 return Object.freeze({submit,forgot,restore,logout});
}
window.LunarisAuthController=Object.freeze({create});
})();