(()=>{
"use strict";
function create(){
 function readSummary(){try{return JSON.parse(localStorage.getItem("lg_stats")||"{}")}catch{return{}}}
 function readHistory(){try{return JSON.parse(localStorage.getItem("lg_hist")||"[]")}catch{return[]}}
 return Object.freeze({readSummary,readHistory});
}
window.LunarisStats=Object.freeze({create});
})();