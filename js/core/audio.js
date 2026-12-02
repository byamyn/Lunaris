(()=>{"use strict";
function create(isMuted){
 let context=null;
 function tone(f,d=.25,w=0,ty="sine"){
  if(isMuted())return;
  try{
   context=context||new(window.AudioContext||window.webkitAudioContext)();
   const o=context.createOscillator(),g=context.createGain();
   o.type=ty;o.frequency.value=f;o.connect(g);g.connect(context.destination);
   const start=context.currentTime+w;
   g.gain.setValueAtTime(.0001,start);g.gain.exponentialRampToValueAtTime(.1,start+.03);
   g.gain.exponentialRampToValueAtTime(.0001,start+d);o.start(start);o.stop(start+d+.05);
  }catch{}
 }
 return Object.freeze({
  night(){tone(196,.6);tone(147,.7,.3)},
  dawn(){tone(392,.4);tone(523,.6,.25)},
  death(){tone(130,.55,0,"sawtooth")},
  vote(){tone(440,.15)},
  win(){[523,659,784].forEach((f,i)=>tone(f,.4,i*.22))},
  lose(){[330,262,196].forEach((f,i)=>tone(f,.5,i*.3))},
  tap(){tone(660,.07)}
 });
}
window.LunarisAudio=Object.freeze({create});
})();
