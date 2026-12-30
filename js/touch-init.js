
// Set up touch handling before parsing the game bundle and compiling shaders.
(()=>{
 const root=document.documentElement;
 const isAndroid=/Android/i.test(navigator.userAgent||'');
 if(!isAndroid&&!matchMedia('(pointer:coarse)').matches&&!(navigator.maxTouchPoints>0&&matchMedia('(hover:none)').matches))return;
 root.classList.add('handheld');
 if(isAndroid)root.classList.add('android');
 const lockLandscape=()=>{try{const o=screen.orientation;if(o&&typeof o.lock==='function'){o.lock('landscape').catch(()=>{})}}catch{}};
 lockLandscape();
 window.addEventListener('pointerdown',lockLandscape,{passive:true,once:true});
 const standalone=()=>root.classList.toggle('standalone',navigator.standalone===true||matchMedia('(display-mode:standalone)').matches);
 standalone();window.addEventListener('pageshow',standalone);
 const gameplay=e=>!e.target.closest?.('#intro,#languageBackdrop,#pause,#seatPanel,#mirrorPanel,#audioPanel,#lensPanel,dialog');
 // If the browser restores an already magnified tab, allow pinching it back.
 const stopZoom=e=>{if(e.cancelable&&gameplay(e)&&!(window.visualViewport?.scale>1.01))e.preventDefault()};
 for(const event of ['gesturestart','gesturechange'])document.addEventListener(event,stopZoom,{passive:false,capture:true});
 document.addEventListener('touchmove',e=>{
   if(e.touches.length>1||e.scale!=null&&e.scale!==1)stopZoom(e);
 },{passive:false,capture:true});
 // Keep pointer events for the pedals. Suppress only their synthesized clicks.
 document.addEventListener('touchend',e=>{
   if(e.target.closest?.('#touch,#stage')&&e.cancelable)e.preventDefault();
 },{passive:false});
})();
