(()=>{
"use strict";
function render({code}){
 const room=encodeURIComponent(String(code||""));
 return '<div class="forest-shell"><iframe class="forest-frame" src="./Lunaris-forest.html?room='+room+'&v=forest-boot-20261204-3" title="Lunaris — قرية الغابة" allow="autoplay; fullscreen" allowfullscreen></iframe><button class="forest-exit" type="button" data-a="forest-back">العودة إلى غرفة الانتظار</button></div>';
}
window.LunarisForestPage=Object.freeze({render});
})();