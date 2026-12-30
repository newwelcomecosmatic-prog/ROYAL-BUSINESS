// Manager > Reports: party khata, vendor khata, shop products, parties sale, return products, cash flow. Screen and PDF.
// Server file: apps-script/ManagerReports.gs (action "mgrReport"). Uses $, esc, money, api, bals from manager.html.
const MR=(function(){
 const ST={shop:[['','All status'],['delivered','Delivered'],['open','In process'],['returned','Returned'],['cancelled','Cancelled']],cash:[['','Cash in + out'],['in','Cash in only'],['out','Cash out only']]};
 // [type, button, name list, name label, help]
 const TY=[['party','Party khata','ptl','Party','Blank party = all parties. Blank dates = complete record with the old khata.'],
  ['vendor','Vendor khata','vtl','Vendor','Blank vendor = all vendors. Blank dates = complete record with the old khata.'],
  ['shop','Shop products','','','Shop items of the online bills, with order number and order status. Date is the bill date.'],
  ['sale','Parties sale','ptl','Party','Which party took which product, how many and for how much. Blank party = all parties.'],
  ['ret','Return products','','','Which product came back and how many: usable, damaged and missing. Date is the day the parcel was unpacked (scan approved).'],
  ['cash','Cash flow','','','In: parties, advance, rider, PostEx, Leopard. Out: vendors, expenses and other payments.']];
 let t='party',last=null,seq=0;
 const iso=d=>d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
 const cell=v=>typeof v==='number'?money(v):String(v==null?'':v),range=r=>r.from||r.to?(r.from||'Beginning')+' to '+(r.to||'Today'):'Complete record';
 function pick(k){t=k;last=null;seq++;const x=TY.find(y=>y[0]===k);
  $('mrt').innerHTML=TY.map(y=>'<button class="'+(y[0]===k?'on':'')+'" onclick="MR.pick(\''+y[0]+'\')">'+y[1]+'</button>').join('');
  $('mrnb').hidden=!x[2];if(x[2]){$('mrnl').textContent=x[3]+' (blank = all)';$('mrn').setAttribute('list',x[2])}$('mrn').value='';
  $('mrsb').hidden=!ST[k];$('mrs').innerHTML=(ST[k]||[]).map(s=>'<option value="'+s[0]+'">'+s[1]+'</option>').join('');$('mrsl').textContent=k==='cash'?'Show':'Status';
  $('mrh').textContent=x[4];$('mro').innerHTML=''}
 function days(k){const n=new Date(),y=n.getFullYear(),m=n.getMonth();const v={today:[n,n],month:[new Date(y,m,1),n],last:[new Date(y,m-1,1),new Date(y,m,0)]}[k];
  $('mrf').value=v?iso(v[0]):'';$('mre').value=v?iso(v[1]):''}
 function open(){if(!$('mrt').innerHTML){days('month');pick('party')}}
 async function run(pdf){const q=++seq,o=$('mro'),bt=[$('mrv'),$('mrp')];bt.forEach(b=>b.disabled=true);o.innerHTML='<div class="c mu">Loading...</div>';last=null;
  try{const r=await api('mgrReport',{t:t,name:$('mrnb').hidden?'':$('mrn').value.trim(),from:$('mrf').value,to:$('mre').value,status:$('mrsb').hidden?'':$('mrs').value});
   if(q===seq){last=r;draw(r);if(pdf)save();else o.scrollIntoView({behavior:'smooth'})}}
  catch(e){if(q===seq)o.innerHTML='<div class="c bd">'+(/unknown action/i.test(e.message)?'Reports need the new Apps Script version (Deploy > New version).':esc(e.message))+'</div>'}
  bt.forEach(b=>b.disabled=false)}
 function draw(r){const c=(T,i)=>T.num.includes(i)?' class="n"':'';
  $('mro').innerHTML='<div class="c"><div class="r" style="align-items:center"><div><h2 style="margin:0">'+esc(r.title)+(r.name?' &mdash; '+esc(r.name):'')+'</h2><div class="mu">'+esc(range(r))+'</div></div><button class="b s sm" style="flex:none" onclick="MR.save()">Download PDF</button></div>'+
   '<div class="rpk">'+r.kpis.map(k=>'<div><small>'+esc(k[0])+'</small><b>'+money(k[1])+'</b></div>').join('')+'</div>'+r.notes.map(n=>'<p class="mu" style="margin:4px 0">'+esc(n)+'</p>').join('')+'</div>'+
   r.tables.map(T=>'<div class="c sc">'+(T.title?'<h2>'+esc(T.title)+'</h2>':'')+'<table class="tb'+(r.t==='ret'?' cmp':'')+'"><thead><tr>'+T.head.map((h,i)=>'<th'+c(T,i)+'>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+
    (T.rows.map((w,n)=>'<tr'+((T.bold||[]).includes(n)?' class="ob"':'')+'>'+w.map((v,i)=>'<td'+c(T,i)+(T.head[i]==='Date'?' style="white-space:nowrap"':'')+'>'+(T.head[i]==='Status'&&T.head[1]==='Order no'?badge(v):esc(cell(v)))+'</td>').join('')+'</tr>').join('')||'<tr><td colspan="'+T.head.length+'" class="mu">Nothing in these dates.</td></tr>')+
    (T.rows.length?'<tr class="ob">'+T.foot.map((v,i)=>'<td'+c(T,i)+'>'+esc(cell(v))+'</td>').join('')+'</tr>':'')+'</tbody></table></div>').join('')}
 function save(){const r=last,J=window.jspdf;if(!r)return;if(!J||!J.jsPDF.API.autoTable){alert('PDF library could not load. Check internet and try again.');return}
  const CO='ROYAL WELCOME COSMETICS',AD='Main Bazar Begumkot Shahdara Lahore',NV=[11,31,58],GD=[226,193,90],d=new J.jsPDF({unit:'mm',format:'a4'});
  const hdr=()=>{d.setFillColor(...NV);d.rect(0,0,210,36,'F');d.setFillColor(...GD);d.rect(0,36,210,1.2,'F');d.setTextColor(255);d.setFont('helvetica','bold');d.setFontSize(17);d.text(CO,14,18);d.setFont('helvetica','normal');d.setFontSize(9);d.setTextColor(190,200,220);d.text(AD,14,25);
   d.setFont('helvetica','bold');d.setFontSize(14);d.setTextColor(...GD);d.text(r.title.toUpperCase(),196,17,{align:'right'});d.setFont('helvetica','normal');d.setFontSize(9);d.setTextColor(255);d.text(range(r),196,25,{align:'right'})};
  hdr();let y=46;
  if(r.name){d.setTextColor(20);d.setFont('helvetica','bold');d.setFontSize(14);d.text(r.name,14,48);y=53}
  const w=182/r.kpis.length;r.kpis.forEach((k,i)=>{const x=14+w*i;d.setFillColor(247,249,252);d.setDrawColor(225,229,238);d.rect(x,y,w-(i<r.kpis.length-1?3:0),14,'FD');d.setFont('helvetica','normal');d.setFontSize(8);d.setTextColor(100);d.text(k[0],x+3,y+5);d.setFont('helvetica','bold');d.setFontSize(11);d.setTextColor(20);d.text(money(k[1]),x+3,y+11)});y+=19;
  r.notes.forEach(n=>{d.setFont('helvetica','normal');d.setFontSize(8.5);d.setTextColor(100);const l=d.splitTextToSize(n,182);d.text(l,14,y+1);y+=l.length*4+1.5});
  r.tables.forEach(T=>{if(!T.rows.length&&r.tables.length>1&&!T.title)return;if(y>250){d.addPage();y=46}
   if(T.title){d.setFont('helvetica','bold');d.setFontSize(11);d.setTextColor(20);d.text(T.title,14,y+4);y+=7}
   const cs={};T.head.forEach((h,i)=>{if(T.num.includes(i))cs[i]={halign:'right',cellWidth:h==='Qty'||h==='Bills'||h==='Orders'||h==='Entries'?16:24};if(h==='Date')cs[i]={cellWidth:22};if(h==='Order no')cs[i]={cellWidth:19}});
   d.autoTable({startY:y,theme:'grid',margin:{left:14,right:14,top:44,bottom:18},head:[T.head],body:T.rows.length?T.rows.map(a=>a.map(cell)):[[{content:'Nothing in these dates.',colSpan:T.head.length}]],foot:T.rows.length?[T.foot.map(cell)]:[],showFoot:'lastPage',rowPageBreak:'avoid',
    headStyles:{fillColor:NV,textColor:GD,fontSize:9},footStyles:{fillColor:NV,textColor:GD,fontStyle:'bold'},styles:{fontSize:9,cellPadding:2.2,lineColor:[225,229,238],textColor:[30,30,30]},alternateRowStyles:{fillColor:[247,249,252]},columnStyles:cs,
    didParseCell:k=>{if(k.section!=='body'&&T.num.includes(k.column.index))k.cell.styles.halign='right';if(k.section==='body'&&(T.bold||[]).includes(k.row.index)){k.cell.styles.fontStyle='bold';k.cell.styles.fillColor=[255,246,220]}}});
   y=d.lastAutoTable.finalY+9});
  const n=d.getNumberOfPages();for(let i=1;i<=n;i++){d.setPage(i);if(i>1)hdr();d.setDrawColor(...GD);d.setLineWidth(.6);d.line(14,283,196,283);d.setFontSize(8);d.setTextColor(100);d.setFont('helvetica','normal');d.text(AD,105,288,{align:'center'});d.text('Page '+i+' of '+n,196,292,{align:'right'})}
  d.save([r.title,r.name,r.from,r.to].filter(Boolean).join(' ').replace(/[^A-Za-z0-9]+/g,'_')+'.pdf')}
 return{open,pick,days,run,save};
})();
