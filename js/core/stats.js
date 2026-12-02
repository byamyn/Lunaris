(()=>{
"use strict";
function create(getRole){
 function record(win){
  try{
   const history=JSON.parse(localStorage.getItem("lg_hist")||"[]");
   history.unshift({t:Date.now(),r:getRole(),w:!!win});
   localStorage.setItem("lg_hist",JSON.stringify(history.slice(0,30)));
   const summary=JSON.parse(localStorage.getItem("lg_stats")||"{}");
   summary.p=(summary.p||0)+1;
   if(win)summary.w=(summary.w||0)+1;
   localStorage.setItem("lg_stats",JSON.stringify(summary));
  }catch{}
 }
 function readSummary(){try{return JSON.parse(localStorage.getItem("lg_stats")||"{}")}catch{return{}}}
 function readHistory(){try{return JSON.parse(localStorage.getItem("lg_hist")||"[]")}catch{return[]}}
 return Object.freeze({record,readSummary,readHistory});
}
window.LunarisStats=Object.freeze({create});
})();