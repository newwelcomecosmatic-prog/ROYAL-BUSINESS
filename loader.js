// Shared loading animation for all apps.
// Shows the Lottie animation (loader.json) in the middle of the screen whenever
// a request to the Apps Script server is running. Falls back to a simple spinner
// if the animation can't load. It never blocks taps or typing.
(function(){
  var LIB='lottie_light.min.js'; // lottie-web 5.12.2 (MIT)
  var SRC='loader.json';
  var busy=0,showT=null,shownAt=0,el=null,anim=null,started=false;

  function css(){
    var s=document.createElement('style');
    s.textContent=
      '#rwLoad{position:fixed;left:50%;top:50%;z-index:2147483000;transform:translate(-50%,-50%) scale(.9);opacity:0;pointer-events:none;'+
      'width:132px;height:132px;border-radius:28px;background:rgba(255,255,255,.94);box-shadow:0 12px 40px rgba(76,47,176,.22);'+
      'display:flex;align-items:center;justify-content:center;transition:opacity .18s,transform .18s}'+
      '#rwLoad.on{opacity:1;transform:translate(-50%,-50%) scale(1)}'+
      '#rwLoad .la{width:112px;height:112px}'+
      '#rwLoad .sp{width:46px;height:46px;border:4px solid #E9E4F7;border-top-color:#6C47D9;border-radius:50%;animation:rwSp .8s linear infinite}'+
      '#rwLoad.lt .sp{display:none}#rwLoad:not(.lt) .la{display:none}'+
      '@keyframes rwSp{to{transform:rotate(360deg)}}';
    document.head.appendChild(s);
  }
  function build(){
    if(el)return el;
    css();
    el=document.createElement('div');el.id='rwLoad';el.setAttribute('aria-hidden','true');
    el.innerHTML='<div class="la"></div><div class="sp"></div>';
    document.body.appendChild(el);
    var sc=document.createElement('script');sc.src=LIB;sc.async=true;
    sc.onload=function(){
      try{
        anim=window.lottie.loadAnimation({container:el.querySelector('.la'),renderer:'svg',loop:true,autoplay:false,path:SRC});
        anim.addEventListener('DOMLoaded',function(){el.classList.add('lt');if(busy>0)anim.play()});
      }catch(e){}
    };
    document.head.appendChild(sc);
    return el;
  }
  function show(){
    if(!document.body)return;
    build();shownAt=Date.now();el.classList.add('on');if(anim)anim.play();
  }
  function hide(){
    if(!el||!el.classList.contains('on'))return;
    var wait=Math.max(0,350-(Date.now()-shownAt));
    setTimeout(function(){if(busy>0)return;el.classList.remove('on');if(anim)setTimeout(function(){if(busy===0)anim.pause()},200)},wait);
  }
  function start(){busy++;if(busy===1){clearTimeout(showT);showT=setTimeout(show,150)}}
  function end(){busy=Math.max(0,busy-1);if(busy===0){clearTimeout(showT);hide()}}

  // Public: RWLoad.start() / RWLoad.end() for any other slow work.
  window.RWLoad={start:start,end:end};

  var f=window.fetch;
  if(f){
    window.fetch=function(u,o){
      var url=typeof u==='string'?u:(u&&u.url)||'';
      var track=/script\.google(usercontent)?\.com/.test(url)||(typeof API!=='undefined'&&url.indexOf(API)===0);
      if(!track)return f.apply(this,arguments);
      start();
      var p;try{p=f.apply(this,arguments)}catch(e){end();throw e}
      // Keep the loader on until the body is read too (apps read r.text()).
      return p.then(function(r){
        var t=r.text.bind(r),j=r.json.bind(r),done=false;
        function fin(){if(!done){done=true;end()}}
        r.text=function(){return t().finally(fin)};
        r.json=function(){return j().finally(fin)};
        setTimeout(fin,30000);
        return r;
      },function(e){end();throw e});
    };
  }
  // Pre-build so the animation file is ready before the first request.
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){build()});else build();
})();
