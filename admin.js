(()=>{"use strict";
const ADMIN_ID="5f35df22-d927-4048-bbc7-988b452647c8";
const $=s=>document.querySelector(s),login=$("#login"),manager=$("#manager");
let sb=null,rows=[];
const msg=(el,text,error=false)=>{el.textContent=text;el.classList.toggle("error",!!error)};
async function init(){
 const path=location.hostname.endsWith("github.io")?"config.json":"/api/config";
 const response=await fetch(path,{cache:"no-store"});if(!response.ok)throw new Error("تعذر تحميل إعدادات الاتصال");
 const cfg=await response.json();
 sb=window.supabase.createClient(cfg.url,cfg.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
 const {data,error}=await sb.auth.getSession();if(error)throw error;
 if(data.session)await verify(data.session.user);
}
async function verify(user){
 if(!user||user.id!==ADMIN_ID){await sb.auth.signOut();login.hidden=false;manager.hidden=true;msg($("#login-error"),"هذا الحساب غير مخوّل لإدارة الأصول.",true);return}
 login.hidden=true;manager.hidden=false;await load();
}
$("#login-form").addEventListener("submit",async e=>{
 e.preventDefault();const button=e.submitter;button.disabled=true;msg($("#login-error"),"جارٍ تسجيل الدخول…");
 try{const {data,error}=await sb.auth.signInWithPassword({email:$("#email").value.trim(),password:$("#password").value});if(error)throw error;await verify(data.user)}
 catch(err){msg($("#login-error"),err.message==="Invalid login credentials"?"بيانات الدخول غير صحيحة.":err.message,true)}
 finally{button.disabled=false}
});
$("#logout").addEventListener("click",async()=>{await sb.auth.signOut();manager.hidden=true;login.hidden=false});
function publicUrl(path){return sb.storage.from("lunaris-assets").getPublicUrl(path).data.publicUrl}
async function load(){
 const {data,error}=await sb.from("asset_catalog").select("*").order("category").order("display_order").order("created_at",{ascending:false});
 if(error){$("#asset-list").textContent="تعذر تحميل المكتبة: "+error.message;return}
 rows=data||[];$("#total").textContent=rows.length;$("#active").textContent=rows.filter(x=>x.is_active).length;$("#events").textContent=rows.filter(x=>x.event_slug).length;render();
}
function render(){
 const filter=$("#filter").value;const list=rows.filter(x=>filter==="all"||x.category===filter);
 $("#asset-list").replaceChildren();
 if(!list.length){const p=document.createElement("p");p.className="muted";p.textContent="لا توجد صور في هذا التصنيف.";$("#asset-list").append(p);return}
 for(const item of list){
  const card=document.createElement("article");card.className="asset";
  const img=document.createElement("img");img.src=publicUrl(item.storage_path);img.alt=item.title||item.asset_key;
  const info=document.createElement("div");const title=document.createElement("strong");title.textContent=item.title||item.asset_key;
  const meta=document.createElement("small");meta.textContent=item.category+" · "+item.asset_key+(item.event_slug?" · حدث: "+item.event_slug:"")+(item.is_active?" · نشطة":" · مخفية");
  const actions=document.createElement("div");actions.className="asset-actions";
  const toggle=document.createElement("button");toggle.className="toggle";toggle.textContent=item.is_active?"إخفاء":"تفعيل";toggle.addEventListener("click",()=>setActive(item,!item.is_active));
  const del=document.createElement("button");del.className="danger";del.textContent="حذف";del.addEventListener("click",()=>remove(item));
  actions.append(toggle,del);info.append(title,meta);card.append(img,info,actions);$("#asset-list").append(card);
 }
}
async function setActive(item,is_active){
 const {error}=await sb.from("asset_catalog").update({is_active,updated_at:new Date().toISOString()}).eq("id",item.id);
 if(error){alert("تعذر تحديث الصورة: "+error.message);return}await load();
}
async function remove(item){
 if(!confirm("حذف الصورة نهائياً من المكتبة والتخزين؟"))return;
 const {error:dbError}=await sb.from("asset_catalog").delete().eq("id",item.id);if(dbError){alert("تعذر حذف السجل: "+dbError.message);return}
 const {error:storageError}=await sb.storage.from("lunaris-assets").remove([item.storage_path]);
 if(storageError)alert("حُذف السجل لكن تعذر حذف الملف: "+storageError.message);
 await load();
}
$("#filter").addEventListener("change",render);
$("#category").addEventListener("change",()=>{const events=$("#category").value==="avatar"||$("#category").value==="cover";$("#event-slug").disabled=!events;$("#event-start").disabled=!events;$("#event-end").disabled=!events});
$("#upload-form").addEventListener("submit",async e=>{
 e.preventDefault();const button=$("#upload-button"),status=$("#upload-status"),file=$("#file").files[0];
 if(!file)return;
 if(file.size>10*1024*1024){msg(status,"حجم الصورة يتجاوز 10 MB.",true);return}
 const category=$("#category").value,key=$("#asset-key").value.trim().toLowerCase().replace(/[^a-z0-9_-]/g,"-"),slug=$("#event-slug").value.trim().toLowerCase().replace(/[^a-z0-9_-]/g,"-");
 if(!key){msg(status,"أدخل معرّفاً صالحاً للصورة.",true);return}
 if(slug&&!(category==="avatar"||category==="cover")){msg(status,"الأحداث متاحة للافتارات والأغلفة فقط.",true);return}
 const start=$("#event-start").value?new Date($("#event-start").value).toISOString():null,end=$("#event-end").value?new Date($("#event-end").value).toISOString():null;
 if(start&&end&&new Date(end)<=new Date(start)){msg(status,"تاريخ نهاية الحدث يجب أن يأتي بعد بدايته.",true);return}
 const ext=({ "image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/avif":"avif","image/gif":"gif"})[file.type];
 if(!ext){msg(status,"صيغة الملف غير مدعومة.",true);return}
 button.disabled=true;msg(status,"جارٍ رفع الصورة…");
 const path=category+"/"+Date.now()+"-"+key+"."+ext;
 try{
  const {error:uploadError}=await sb.storage.from("lunaris-assets").upload(path,file,{contentType:file.type,upsert:false});
  if(uploadError)throw uploadError;
  const {error:insertError}=await sb.from("asset_catalog").insert({category,asset_key:key,storage_path:path,title:$("#title").value.trim()||key,event_slug:slug||null,event_starts_at:start,event_ends_at:end});
  if(insertError){await sb.storage.from("lunaris-assets").remove([path]);throw insertError}
  e.target.reset();$("#category").dispatchEvent(new Event("change"));msg(status,"تم رفع الصورة وإضافتها إلى المكتبة.");await load();
 }catch(err){msg(status,"فشل الرفع: "+err.message,true)}
 finally{button.disabled=false}
});
init().catch(err=>msg($("#login-error"),err.message,true));
})();