(()=>{
"use strict";
function renderChat(talk,chat,esc){
  return `<div class="card"><h3>نقاش القرية</h3><div class="msgs" id="m">${chat.map(m=>`<div><b>${esc(m.n)}:</b> ${esc(m.t)}</div>`).join("")||'<span class="mute sm">لا كلام بعد.</span>'}</div>
  ${talk?`<form class="row" id="f" style="margin-top:8px"><input type="text" maxlength="120" placeholder="اتهم أو دافع…" aria-label="رسالتك"><button class="btn">إرسال</button></form>`:""}</div>`;
}
function renderChatBox(arr,id,placeholder,esc){
  return `<div class="msgs">${arr.map(m=>`<div><b>${esc(m.n)}:</b> ${esc(m.t)}</div>`).join("")||'<span class="mute sm">لا رسائل بعد.</span>'}</div><form class="row" id="${id}" style="margin-top:8px"><input type="text" maxlength="120" placeholder="${placeholder}" aria-label="${placeholder}"><button class="btn">إرسال</button></form>`;
}
function renderWolfChat(v,remote,wc,esc){
  return (remote&&v?.me?.role==="wolf"&&v.me.alive)?`<div class="card"><h3>همس الذئاب 🐺</h3>${renderChatBox(wc,"wf","تشاوروا سراً…",esc)}</div>`:"";
}
function renderDeadChat(v,remote,dc,esc){
  return remote&&!v.me.alive&&v.phase!=="GAME_OVER"?`<div class="card"><h3>دردشة الأموات</h3><p class="mute sm">لا يراها الأحياء.</p>${renderChatBox(dc,"df","اكتب للأموات…",esc)}</div>`:"";
}
window.LunarisGameChat={renderChat,renderWolfChat,renderDeadChat};
})();