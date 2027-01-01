// Shared loading line for all apps. Pure CSS, no library.
// A thin line at the top of the screen shows while a request to the Apps Script server is running.
// Never blocks taps or typing.
(function(){
  var busy=0,bar=null;

  function build(){
    if(bar)return bar;
    var s=document.createElement('style');
    s.textContent=
      '#rwBar{position:fixed;left:0;right:0;top:0;height:3px;z-index:2147483000;pointer-events:none;display:none;overflow:hidden;background:rgba(255,255,255,.35)}'+
      '#rwBar.on{display:block}#rwBar i{position:absolute;top:0;bottom:0;width:40%;background:var(--rwbar,#FF8A3D);animation:rwBr 1s ease-in-out infinite}'+
      '@keyframes rwBr{from{left:-40%}to{left:100%}}';
    document.head.appendChild(s);
    bar=document.createElement('div');bar.id='rwBar';bar.setAttribute('aria-hidden','true');bar.innerHTML='<i></i>';
    document.body.appendChild(bar);
    return bar;
  }
  // Only a thin line at the top while a request runs. No centre loader.
  function start(){if(!document.body)return;build();busy++;bar.classList.add('on')}
  function end(){busy=Math.max(0,busy-1);if(!busy&&bar)bar.classList.remove('on')}

  // Last screen data kept on this device, so an app can show it at once while the fresh data loads.
  function snapGet(k){try{var s=JSON.parse(localStorage.getItem('rw_snap_'+k)||'null');return s&&s.d}catch(e){return null}}
  function snapSet(k,d){try{localStorage.setItem('rw_snap_'+k,JSON.stringify({t:Date.now(),d:d}))}catch(e){}}
  function snapClear(){try{Object.keys(localStorage).forEach(function(k){if(k.indexOf('rw_snap_')===0)localStorage.removeItem(k)})}catch(e){}}

  // Public: RWLoad.start() / RWLoad.end() for any other slow work.
  // RWLoad.quiet is kept for older pages; every request now shows the same thin top line.
  window.RWLoad={start:start,end:end,snapGet:snapGet,snapSet:snapSet,snapClear:snapClear,quiet:0};

  var f=window.fetch;
  if(f){
    window.fetch=function(u){
      var url=typeof u==='string'?u:(u&&u.url)||'';
      if(!/script\.google(usercontent)?\.com/.test(url))return f.apply(this,arguments);
      window.RWLoad.quiet=0;var q=0;
      start(q);
      var p;try{p=f.apply(this,arguments)}catch(e){end(q);throw e}
      return p.then(function(r){
        // Keep the loader on until the body is read (apps read r.text()).
        var t=r.text.bind(r),j=r.json.bind(r),done=false;
        function fin(){if(!done){done=true;end(q)}}
        r.text=function(){return t().finally(fin)};
        r.json=function(){return j().finally(fin)};
        setTimeout(fin,30000);
        return r;
      },function(e){end(q);throw e});
    };
  }
})();

// New Year greeting (1 January 2027 only, see newyear.js). Loaded without blocking the app.
if(window.top===window){var nyS=document.createElement('script');nyS.src='newyear.js';nyS.async=true;document.head.appendChild(nyS)}
