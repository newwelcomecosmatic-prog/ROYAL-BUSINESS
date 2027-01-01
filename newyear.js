// New Year greeting with fireworks, shared by all apps. Pure canvas, no library.
// Shows by itself only on 1 January 2027, Pakistan time, each time an app is opened.
// Any tap closes it. The app header also says Happy New Year that day. Any other day this file does nothing.
(function(){
  var DAY='2027-01-01',YEAR='2027',LEN=8000;
  var COL=['255,207,92','255,106,136','94,226,208','150,170,255','255,150,70','255,255,255'];

  function today(){
    try{
      var p={};new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).forEach(function(x){p[x.type]=x.value});
      return p.year+'-'+p.month+'-'+p.day;
    }catch(e){return new Date(Date.now()+5*3600000).toISOString().slice(0,10)}
  }

  function play(){
    if(document.getElementById('rwNY'))return;
    var still=window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches;
    var s=document.createElement('style');
    s.textContent=
      '#rwNY{position:fixed;inset:0;z-index:2147483001;background:radial-gradient(120% 70% at 50% 100%,rgba(74,28,92,.93),rgba(13,10,36,.96) 70%);opacity:0;transition:opacity .45s;cursor:pointer;overflow:hidden;color:#fff;text-align:center;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}'+
      '#rwNY.on{opacity:1}#rwNY canvas{position:absolute;inset:0;width:100%;height:100%}'+
      '#rwNY div{position:absolute;left:16px;right:16px;opacity:0;transform:translateY(12px);transition:opacity .7s,transform .7s}#rwNY.tx div{opacity:1;transform:none}'+
      '#rwNY .a{bottom:calc(54% + min(15vw,92px));font:italic 700 clamp(34px,10.5vw,68px)/1.1 Georgia,"Noto Serif",serif;text-shadow:0 2px 24px rgba(13,10,36,.9)}'+
      '#rwNY .b{top:calc(46% + min(17vw,104px));font:600 clamp(17px,4.6vw,24px)/1.4 system-ui,Roboto,sans-serif;color:#FFE3A3;text-shadow:0 1px 14px rgba(13,10,36,1)}'+
      '#rwNY .c{bottom:calc(22px + env(safe-area-inset-bottom,0px));font:500 14px/1.4 system-ui,Roboto,sans-serif;color:rgba(255,255,255,.8)}';
    document.head.appendChild(s);
    var o=document.createElement('div');o.id='rwNY';o.setAttribute('role','dialog');o.setAttribute('aria-label','Happy New Year '+YEAR);
    o.innerHTML='<canvas aria-hidden="true"></canvas><div class="a">Happy New Year</div><div class="b">Royal Welcome ki taraf se<br>naya saal mubarak!</div><div class="c">Band karne ke liye tap karen</div>';
    document.body.appendChild(o);
    var c=o.firstChild,x=c.getContext('2d'),W,H,pts=[],sparks=[],rockets=[],run=true,t=0,last=0,next=300,burst=false;

    function close(){
      if(!run)return;run=false;o.style.pointerEvents='none';o.classList.remove('on');
      removeEventListener('resize',size);removeEventListener('keydown',key);
      setTimeout(function(){o.remove();s.remove()},480);
    }
    function key(e){if(e.key==='Escape')close()}
    function size(){
      var d=Math.min(2,window.devicePixelRatio||1);W=o.clientWidth;H=o.clientHeight;c.width=W*d;c.height=H*d;x.setTransform(d,0,0,d,0,0);
      // Turn "2027" into points, so the sparks can fly into the shape of the number.
      var w=Math.min(W*.86,540),h=Math.round(w*.42),k=document.createElement('canvas');k.width=Math.round(w);k.height=h;
      var g=k.getContext('2d'),f=w*.42;g.font='900 '+f+'px system-ui,Roboto,sans-serif';f*=w*.97/g.measureText(YEAR).width;f=Math.min(f,h*1.25);
      g.font='900 '+f+'px system-ui,Roboto,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(YEAR,w/2,h*.53);
      var q=g.getImageData(0,0,k.width,h).data,st=w/62,list=[];
      for(var j=st/2;j<h;j+=st)for(var i=st/2;i<w;i+=st)if(q[(Math.floor(j)*k.width+Math.floor(i))*4+3]>140)list.push([W/2-w/2+i,H*.46-h/2+j]);
      pts=list.map(function(a,n){var b=pts[n],r=Math.random()*6.283,v=(.3+Math.random()*.7)*Math.min(W,480)*.55;
        return{tx:a[0],ty:a[1],ox:W/2+Math.cos(r)*v,oy:H*.46+Math.sin(r)*v,r:st*.3,p:b?b.p:Math.random()*6.283,c:Math.random()<.16?'255,255,255':'255,'+(190+Math.random()*40|0)+',90'}});
    }
    function boom(px,py){
      var col=COL[Math.random()*COL.length|0],c2=Math.random()<.4?COL[Math.random()*COL.length|0]:col,n=W<600?64:90,ring=Math.random()<.3,sp=Math.min(W,H)*(.3+Math.random()*.22);
      for(var i=0;i<n;i++){var a=i/n*6.283+Math.random()*.1,v=sp*(ring?1:.25+Math.random()*.85);sparks.push({x:px,y:py,vx:Math.cos(a)*v,vy:Math.sin(a)*v,l:1,d:.5+Math.random()*.35,c:i%2?col:c2})}
    }
    function launch(){
      var top=Math.random()<.72;
      rockets.push({x:W*(.1+Math.random()*.8),y:H+8,ty:H*(top?.07+Math.random()*.18:.68+Math.random()*.14),v:H*(1+Math.random()*.25)});
    }
    function digits(){
      var k=Math.min(1,(t-900)/1300);if(k<0)return;
      var fly=Math.min(1,k/.35),form=Math.max(0,(k-.3)/.7);fly=1-Math.pow(1-fly,3);form=form*form*(3-2*form);
      for(var i=0;i<pts.length;i++){var p=pts[i],ax=W/2+(p.ox-W/2)*fly,ay=H*.46+(p.oy-H*.46)*fly,px=ax+(p.tx-ax)*form,py=ay+(p.ty-ay)*form,tw=still?1:.72+.28*Math.sin(t/170+p.p);
        x.fillStyle='rgba('+p.c+','+(.16*tw)+')';x.beginPath();x.arc(px,py,p.r*2.3,0,6.283);x.fill();
        x.fillStyle='rgba('+p.c+','+tw+')';x.beginPath();x.arc(px,py,p.r*(.85+.3*tw),0,6.283);x.fill()}
    }
    function frame(now){
      if(!run&&!o.isConnected)return;
      var dt=Math.min(.05,(now-(last||now))/1000);last=now;t+=dt*1000;
      x.clearRect(0,0,W,H);x.globalCompositeOperation='lighter';x.lineCap='round';
      if(t>next&&t<LEN-900){launch();if(Math.random()<.35)launch();next=t+260+Math.random()*330}
      var i,p;
      if(t<900){var y=H-(H*.54)*(1-Math.pow(1-t/900,2));x.strokeStyle='rgba(255,220,140,.95)';x.lineWidth=3.5;x.beginPath();x.moveTo(W/2,y);x.lineTo(W/2,y+46*(1-t/900)+6);x.stroke()}
      else if(!burst){burst=true;boom(W/2,H*.46);setTimeout(function(){o.classList.add('tx')},650)}
      for(i=rockets.length-1;i>=0;i--){p=rockets[i];p.y-=p.v*dt;if(p.y<=p.ty){boom(p.x,p.ty);rockets.splice(i,1);continue}
        x.strokeStyle='rgba(255,225,170,.8)';x.lineWidth=2;x.beginPath();x.moveTo(p.x,p.y);x.lineTo(p.x,p.y+22);x.stroke()}
      var drag=Math.pow(.2,dt);
      for(i=sparks.length-1;i>=0;i--){p=sparks[i];p.l-=p.d*dt;if(p.l<=0){sparks[i]=sparks[sparks.length-1];sparks.pop();continue}
        p.vx*=drag;p.vy=p.vy*drag+70*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;
        x.strokeStyle='rgba('+p.c+','+Math.min(1,p.l*1.5)+')';x.lineWidth=1+p.l*2;x.beginPath();x.moveTo(p.x,p.y);x.lineTo(p.x-p.vx*.11,p.y-p.vy*.11);x.stroke()}
      digits();
      if(t>LEN)close();
      requestAnimationFrame(frame);
    }
    addEventListener('resize',size);addEventListener('keydown',key);o.addEventListener('click',close);
    size();o.offsetWidth;o.classList.add('on');
    if(still){t=99999;o.classList.add('tx');digits();addEventListener('resize',function(){if(run)digits()});setTimeout(close,LEN)}
    else requestAnimationFrame(frame);
  }

  // Small "Happy New Year 2027" line under the app name in the header. Removed by itself when the day ends.
  function header(){
    var b=document.querySelector('header .tt b,.top .tt b,header .brand b,header .hd b,header>b')||document.querySelector('#lg .card h1');
    if(!b||b.querySelector('.rwNYh'))return;
    var light=!!b.closest('.brand,#lg'),e=document.createElement('span');e.className='rwNYh';e.textContent='Happy New Year '+YEAR;
    e.style.cssText='display:block;margin-top:3px;font-size:12.5px;line-height:1.25;font-weight:700;letter-spacing:0;white-space:nowrap;color:'+(light?'#B3261E':'#FFF6D0;text-shadow:0 1px 3px rgba(40,0,0,.45)');
    b.appendChild(e);
    var sm=b.closest('.brand')&&b.parentNode.querySelector('small');if(sm)sm.style.display='none'; // no room for a third line there
    var i=setInterval(function(){if(today()!==DAY){e.remove();if(sm)sm.style.display='';clearInterval(i)}},30000);
  }

  window.RWNewYear={play:play,today:today};
  // Inside the Hub the apps are frames: only the Hub itself shows the greeting, so it never shows twice.
  // A plain page reload in the same open app does not repeat it.
  function auto(){
    if(window.RWNY_DEMO||today()!==DAY)return;
    header();
    if(window.top!==window)return;
    var k='rw_ny_'+location.pathname;
    try{if(sessionStorage.getItem(k))return;sessionStorage.setItem(k,'1')}catch(e){}
    play();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',auto);else auto();
})();
