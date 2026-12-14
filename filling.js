/* Filling stock (sachet / jar / bottle ...): shared by the Manager app (entries) and the CEO app (report).
   Data comes from Apps Script action fillData: { cfg:{products:[{n,u,ing}],rates,matRates}, log:[{id,d,t,p,i,n,kg,sz,it,pa,dr,note}] }.
   The numbers are worked out exactly like the old "Sachet Stock Record" phone app. */
(function(){
const E=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const N=n=>Number(n||0).toLocaleString('en-US');
const K=n=>(Math.round((+n||0)*100)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const U=P=>(P&&P.u)||'Sachet';
const PI=(p,i)=>p+(i&&i!==p?' '+i:'');   // 'Skin Polish Shiner', but just 'Multani Mitti' when the material has the product's name
const css='.fsk{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px}.fsk div{background:#FAF8FF;border:1px solid #ECE7F8;border-radius:12px;padding:9px 10px;text-align:center}.fsk b{font-size:19px;display:block}.fsk small{color:#7A7396;font-size:11.5px;line-height:1.25;display:block}'+
 '.fsh{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px}.fsh h2{margin:0!important;margin-right:auto!important}.fsu{display:inline-block;padding:2px 8px;border-radius:99px;font-size:11.5px;font-weight:600;background:#6C47D91f;color:#5B3CC4}'+
 '.fst td{white-space:nowrap}.tb.fst th{white-space:normal;vertical-align:bottom;line-height:1.2}@media(max-width:520px){.tb.fst td,.tb.fst th{padding:7px 3px;font-size:12px}}.fst td:first-child{white-space:normal}.fsx{background:none;border:0;color:#D6454B;font-size:18px;cursor:pointer;padding:0 4px}.fse{color:#7A7396;text-align:center;padding:24px 8px}';
function addCss(){if(document.getElementById('fs-css'))return;const s=document.createElement('style');s.id='fs-css';s.textContent=css;document.head.appendChild(s)}
function stats(D,P){const r={ing:{}};let sent=0,packed=0;
 P.ing.forEach(i=>r.ing[i]={kg:0,made:0,g:0,sent:0,stock:0});
 D.log.forEach(e=>{if(e.p!==P.n)return;const x=r.ing[e.i];
  if(e.t==='raw'&&x)x.kg+=e.kg;if(e.t==='sac'&&x){x.made+=e.n;x.g+=e.n*e.sz}
  if(e.t==='sent')sent+=e.n;if(e.t==='sentI'&&x)x.sent+=e.n;if(e.t==='pk')packed+=e.n});
 let mn=null,ms=null;P.ing.forEach(i=>{const x=r.ing[i];x.sent+=sent;x.stock=x.made-x.sent;mn=mn===null?x.stock:Math.min(mn,x.stock);ms=ms===null?x.sent:Math.min(ms,x.sent)});
 r.sent=ms||0;r.packed=packed;r.ready=mn||0;r.atPacker=r.sent-packed;return r}
function mats(D){const m={};D.log.forEach(e=>{if(e.t!=='mat')return;const k=e.p+'|'+e.i+'|'+e.it,o=m[k]||(m[k]={p:e.p,i:e.i,it:e.it,g:0,r:0,pa:{}});if(e.dr==='d')o.g+=e.n;else o.r+=e.n;if(e.pa)o.pa[e.pa]=1});
 return Object.keys(m).map(k=>{const o=m[k],P=D.cfg.products.find(p=>p.n===o.p);o.used=P?((stats(D,P).ing[o.i]||{made:0}).made):0;o.left=o.g-o.r-o.used;return o})}
function used(D){const s={};D.log.forEach(e=>s[e.p]=1);return D.cfg.products.filter(P=>s[P.n])}
function card(D,P){const s=stats(D,P),u=U(P);
 return '<div class="c"><div class="fsh"><h2>'+E(P.n)+'</h2><span class="fsu">'+E(u)+'</span></div><div class="sc"><table class="tb fst"><thead><tr><th>Maal</th><th class="n">Kg aya</th><th class="n">'+E(u)+' bane</th><th class="n">Hamare pas</th><th class="n">Kg baqi</th><th class="n">Packing pas bacha</th></tr></thead><tbody>'+
 P.ing.map(i=>{const x=s.ing[i];return '<tr><td>'+E(i)+'</td><td class="n">'+K(x.kg)+'</td><td class="n">'+N(x.made)+'</td><td class="n"><b>'+N(x.stock)+'</b></td><td class="n">'+K(x.kg-x.g/1000)+'</td><td class="n">'+N(x.sent-s.packed)+'</td></tr>'}).join('')+'</tbody></table></div>'+
 '<div class="fsk"><div><b>'+N(s.ready)+'</b><small>Packet ke liye '+E(u.toLowerCase())+' tayyar (hamare pas)</small></div><div><b class="wn">'+N(s.atPacker)+'</b><small>Packing wale se lene baqi</small></div><div><b class="ok">'+N(s.packed)+'</b><small>Packet ban kar aye</small></div></div></div>'}
function matCard(D){const a=mats(D);if(!a.length)return '';
 return '<div class="c sc"><h2 style="margin-bottom:8px">Khali saman ka hisab</h2><table class="tb fst"><thead><tr><th>Saman</th><th class="n">Diya</th><th class="n">Wapas</th><th class="n">Istemal</th><th class="n">Bacha</th></tr></thead><tbody>'+
 a.map(o=>'<tr><td>'+E(PI(o.p,o.i)+' - '+o.it)+(Object.keys(o.pa).length?'<div class="mu">'+E(Object.keys(o.pa).join(', '))+'</div>':'')+'</td><td class="n">'+N(o.g)+'</td><td class="n">'+N(o.r)+'</td><td class="n">'+N(o.used)+'</td><td class="n"><b>'+N(o.left)+'</b></td></tr>').join('')+'</tbody></table></div>'}
function dash(D,all){addCss();const ps=all?D.cfg.products:used(D);if(!ps.length)return '<div class="c fse">Abhi koi entry nahi. Manager app &gt; Filling se pehli entry karein.</div>';return ps.map(P=>card(D,P)).join('')+matCard(D)}
function text(D,e){const P=D.cfg.products.find(p=>p.n===e.p),u=U(P).toLowerCase();
 return e.t==='raw'?PI(e.p,e.i)+': '+e.kg+' kg aya':e.t==='sac'?PI(e.p,e.i)+': '+N(e.n)+' '+u+' bane ('+(Math.round(e.sz*10)/10)+'g'+(e.kg?', '+e.kg+' kg':'')+')':
 e.t==='mat'?PI(e.p,e.i)+' - '+e.it+': '+N(e.n)+(e.kg?' ('+e.kg+' kg)':'')+(e.dr==='d'?' diye ':' wapas aye ')+(e.pa||''):
 e.t==='sent'?e.p+': '+N(e.n)+' packet ke '+u+' packing ko bheje':e.t==='sentI'?PI(e.p,e.i)+': '+e.kg+' kg (~'+N(e.n)+' '+u+') packing ko diya':e.p+': '+N(e.n)+' packet wapas aye'}
const TN={raw:'Maal aya',sac:'Filling',sentI:'Packing ko',sent:'Packing ko',pk:'Packet wapas',mat:'Khali saman'};
function log(D,o){o=o||{};let a=D.log.slice();if(o.p)a=a.filter(e=>e.p===o.p);if(o.from)a=a.filter(e=>e.d>=o.from);if(o.to)a=a.filter(e=>e.d<=o.to);
 a.sort((x,y)=>x.d<y.d?1:x.d>y.d?-1:(+String(y.id).replace(/\D/g,''))-(+String(x.id).replace(/\D/g,'')));const n=a.length;a=a.slice(0,o.max||300);
 if(!a.length)return '<div class="fse">Koi entry nahi.</div>';
 return '<table class="tb"><thead><tr><th>Tareekh</th><th>Detail</th>'+(o.del?'<th></th>':'')+'</tr></thead><tbody>'+a.map(e=>'<tr><td style="white-space:nowrap">'+E(e.d)+'<div class="mu">'+TN[e.t]+'</div></td><td>'+E(text(D,e))+(e.note?'<div class="mu">'+E(e.note)+'</div>':'')+'</td>'+
 (o.del?'<td style="width:30px"><button class="fsx" title="Delete" data-id="'+E(e.id)+'" onclick="'+o.del+'(this.dataset.id)">&#10005;</button></td>':'')+'</tr>').join('')+'</tbody></table>'+(n>a.length?'<p class="mu">Pichli '+a.length+' entries (kul '+n+').</p>':'')}
function pdf(D){const J=window.jspdf;if(!J||!J.jsPDF.API.autoTable){alert('PDF library load nahi hui, internet check karein');return}
 const doc=new J.jsPDF(),NV=[76,47,176],t=new Date().toISOString().slice(0,10);let y=16;
 doc.setFont('helvetica','bold');doc.setFontSize(14);doc.text('ROYAL WELCOME COSMETICS',14,y);doc.setFontSize(10);doc.setFont('helvetica','normal');doc.text('Filling stock hisab - '+t,14,y+6);y+=12;
 used(D).forEach(P=>{const s=stats(D,P),u=U(P);
  doc.autoTable({startY:y,head:[[{content:P.n+' ('+u+')',colSpan:6,styles:{fillColor:NV,halign:'left'}}],['Maal','Kg aya',u+' bane','Hamare pas','Kg baqi','Packing pas bacha']],
   body:P.ing.map(i=>{const x=s.ing[i];return [i,K(x.kg),N(x.made),N(x.stock),K(x.kg-x.g/1000),N(x.sent-s.packed)]}).concat([[{content:'Packet ke liye tayyar: '+N(s.ready)+'   |   Packing se lene baqi: '+N(s.atPacker)+'   |   Packet ban kar aye: '+N(s.packed),colSpan:6,styles:{fontStyle:'bold'}}]]),
   theme:'grid',styles:{fontSize:9},headStyles:{fillColor:[108,71,217]},columnStyles:{1:{halign:'right'},2:{halign:'right'},3:{halign:'right'},4:{halign:'right'},5:{halign:'right'}}});
  y=doc.lastAutoTable.finalY+6});
 const m=mats(D);if(m.length)doc.autoTable({startY:y,head:[[{content:'Khali saman',colSpan:5,styles:{fillColor:NV,halign:'left'}}],['Saman','Diya','Wapas','Istemal','Bacha']],
  body:m.map(o=>[PI(o.p,o.i)+' - '+o.it+(Object.keys(o.pa).length?' ('+Object.keys(o.pa).join(', ')+')':''),N(o.g),N(o.r),N(o.used),N(o.left)]),theme:'grid',styles:{fontSize:9},headStyles:{fillColor:[108,71,217]},columnStyles:{1:{halign:'right'},2:{halign:'right'},3:{halign:'right'},4:{halign:'right'}}});
 doc.save('filling-stock-'+t+'.pdf')}
window.FS={stats,mats,dash,text,log,pdf,unit:U,addCss};
})();
