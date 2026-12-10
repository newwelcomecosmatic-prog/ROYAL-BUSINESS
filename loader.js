// Shared loading animation for all apps (light version).
// - Loaded with "defer", so it never holds up the page.
// - The Lottie player + animation are only downloaded after the page has fully
//   loaded and the browser is idle, so they never compete with app data.
// - Shows only when a server request takes longer than 400 ms; hides at once.
// - Never blocks taps or typing. A tiny CSS spinner is used until the animation is ready.
(function(){
  var LIB='lottie_light.min.js'; // lottie-web 5.12.2 (MIT)
  var SRC='loader.json';
  var busy=0,showT=null,el=null,anim=null,libAsked=false;

  function build(){
    if(el)return el;
    var s=document.createElement('style');
    s.textContent=
      '#rwLoad{position:fixed;left:50%;top:50%;z-index:2147483000;transform:translate(-50%,-50%);display:none;pointer-events:none;'+
      'width:120px;height:120px;border-radius:26px;background:rgba(255,255,255,.95);box-shadow:0 10px 32px rgba(76,47,176,.2);'+
      'align-items:center;justify-content:center}'+
      '#rwLoad.on{display:flex}'+
      '#rwLoad .la{width:100px;height:100px}'+
      '#rwLoad .sp{width:42px;height:42px;border:4px solid #E9E4F7;border-top-color:#6C47D9;border-radius:50%;animation:rwSp .8s linear infinite}'+
      '#rwLoad.lt .sp{display:none}#rwLoad:not(.lt) .la{display:none}'+
      '@keyframes rwSp{to{transform:rotate(360deg)}}';
    document.head.appendChild(s);
    el=document.createElement('div');el.id='rwLoad';el.setAttribute('aria-hidden','true');
    el.innerHTML='<div class="la"></div><div class="sp"></div>';
    document.body.appendChild(el);
    return el;
  }
  function loadLib(){
    if(libAsked)return;libAsked=true;
    var sc=document.createElement('script');sc.src=LIB;sc.async=true;
    sc.onload=function(){
      try{
        build();
        anim=window.lottie.loadAnimation({container:el.querySelector('.la'),renderer:'svg',loop:true,autoplay:false,path:SRC});
        anim.addEventListener('DOMLoaded',function(){el.classList.add('lt');if(busy>0)anim.play()});
      }catch(e){}
    };
    document.head.appendChild(sc);
  }
  function show(){
    if(!document.body||busy===0)return;
    build();el.classList.add('on');if(anim)anim.play();
  }
  function hide(){
    if(!el)return;el.classList.remove('on');if(anim)anim.pause();
  }
  function start(){busy++;if(busy===1){clearTimeout(showT);showT=setTimeout(show,400)}}
  function end(){busy=Math.max(0,busy-1);if(busy===0){clearTimeout(showT);hide()}}

  // Public: RWLoad.start() / RWLoad.end() for any other slow work.
  window.RWLoad={start:start,end:end};

  var f=window.fetch;
  if(f){
    window.fetch=function(u){
      var url=typeof u==='string'?u:(u&&u.url)||'';
      if(!/script\.google(usercontent)?\.com/.test(url))return f.apply(this,arguments);
      start();
      var p;try{p=f.apply(this,arguments)}catch(e){end();throw e}
      return p.then(function(r){
        // Keep the loader on until the body is read (apps read r.text()).
        var t=r.text.bind(r),j=r.json.bind(r),done=false;
        function fin(){if(!done){done=true;end()}}
        r.text=function(){return t().finally(fin)};
        r.json=function(){return j().finally(fin)};
        setTimeout(fin,30000);
        return r;
      },function(e){end();throw e});
    };
  }

  // Download the animation only after the page is fully loaded and idle.
  function later(){var ric=window.requestIdleCallback||function(cb){return setTimeout(cb,1500)};ric(loadLib,{timeout:4000})}
  if(document.readyState==='complete')later();else window.addEventListener('load',later);
})();
