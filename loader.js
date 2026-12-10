// Shared loading animation for all apps. Pure CSS, no library, ~2 KB.
// Shows instantly whenever a request to the Apps Script server is running,
// so every click that talks to the server gives feedback right away.
// Never blocks taps or typing.
(function(){
  var busy=0,el=null;

  function build(){
    if(el)return el;
    var s=document.createElement('style');
    s.textContent=
      '#rwLoad{position:fixed;left:50%;top:50%;z-index:2147483000;transform:translate(-50%,-50%);display:none;pointer-events:none;'+
      'width:92px;height:92px;border-radius:24px;background:rgba(255,255,255,.96);box-shadow:0 10px 30px rgba(76,47,176,.22);'+
      'align-items:center;justify-content:center}'+
      '#rwLoad.on{display:flex}'+
      '#rwLoad .r{position:absolute;width:56px;height:56px;border-radius:50%;'+
      'background:conic-gradient(from 0deg,rgba(108,71,217,0),#8A6CF0 60%,#6C47D9);'+
      '-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 6px),#000 calc(100% - 5px));'+
      'mask:radial-gradient(farthest-side,transparent calc(100% - 6px),#000 calc(100% - 5px));'+
      'animation:rwSp .75s linear infinite;will-change:transform}'+
      '#rwLoad .d{width:14px;height:14px;border-radius:50%;background:#6C47D9;animation:rwPu .75s ease-in-out infinite alternate}'+
      '@keyframes rwSp{to{transform:rotate(360deg)}}'+
      '@keyframes rwPu{from{transform:scale(.6);opacity:.5}to{transform:scale(1);opacity:1}}';
    document.head.appendChild(s);
    el=document.createElement('div');el.id='rwLoad';el.setAttribute('aria-hidden','true');
    el.innerHTML='<i class="r"></i><i class="d"></i>';
    document.body.appendChild(el);
    return el;
  }
  function start(){busy++;if(busy===1&&document.body)build().classList.add('on')}
  function end(){busy=Math.max(0,busy-1);if(busy===0&&el)el.classList.remove('on')}

  // Last screen data kept on this device, so an app can show it at once while the fresh data loads.
  function snapGet(k){try{var s=JSON.parse(localStorage.getItem('rw_snap_'+k)||'null');return s&&s.d}catch(e){return null}}
  function snapSet(k,d){try{localStorage.setItem('rw_snap_'+k,JSON.stringify({t:Date.now(),d:d}))}catch(e){}}
  function snapClear(){try{Object.keys(localStorage).forEach(function(k){if(k.indexOf('rw_snap_')===0)localStorage.removeItem(k)})}catch(e){}}

  // Public: RWLoad.start() / RWLoad.end() for any other slow work.
  window.RWLoad={start:start,end:end,snapGet:snapGet,snapSet:snapSet,snapClear:snapClear};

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
})();
