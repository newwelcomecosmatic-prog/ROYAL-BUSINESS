// Royal Business - JPG invoice, receiving slip and payment slip (same design as ROYAL-STOCK).
// Used by manager.html. Draws on a canvas in the browser, then Save JPG / Share (WhatsApp) / Close.
(function () {
  const CO = 'ROYAL WELCOME COSMETICS', ADDR = 'Main Bazar Begumkot Shahdara Lahore';
  const N = n => Math.round(Number(n || 0)).toLocaleString('en-US');
  const LG = new Image(); LG.src = 'logo.png';
  let SL = null;

  const css = document.createElement('style');
  css.textContent = '.rbov{position:fixed;inset:0;z-index:50;background:rgba(20,16,40,.82);display:flex;flex-direction:column;align-items:center;padding:16px;overflow:auto}' +
    '.rbov .pv{width:100%;max-width:560px;display:flex;flex-direction:column;gap:10px}.rbov .pv img{width:100%;border-radius:8px;box-shadow:0 8px 30px rgba(0,0,0,.4);background:#fff}' +
    '.rbov .row{display:flex;gap:8px;width:100%;max-width:560px;margin-top:10px}.rbov .row button{flex:1;margin:0;padding:11px 8px;border-radius:10px;border:0;font:600 14px system-ui,sans-serif;cursor:pointer;background:#fff;color:#241B3D}' +
    '.rbov .row button.on,.rbov .row button.pr{background:linear-gradient(135deg,#8A6CF0,#5B3CC4);color:#fff}.rbov .msg{color:#fff;font:14px system-ui,sans-serif;margin-top:8px;text-align:center}';
  document.head.appendChild(css);

  /* ---------- payment receipt (party) / payment voucher (vendor) ---------- */
  function slipCanvas(p) {
    const V = p.kind === 'v', c = document.createElement('canvas'); c.width = 800; c.height = 980;
    const x = c.getContext('2d'), T = (s, px, py, f, col, al, mw) => { x.font = f; x.fillStyle = col; x.textAlign = al || 'left'; x.fillText(String(s), px, py, mw || 720); }, AC = V ? '#0B1F3A' : '#1E8E5A';
    x.fillStyle = '#fff'; x.fillRect(0, 0, 800, 980); x.fillStyle = '#0B1F3A'; x.fillRect(0, 0, 800, 180); x.fillStyle = '#E2C15A'; x.fillRect(0, 180, 800, 6);
    if (LG.complete && LG.naturalWidth) x.drawImage(LG, 32, 34, 112, 112);
    T(CO, 164, 82, 'bold 33px Arial', '#fff', 'left', 600); T(ADDR, 164, 118, '20px Arial', '#b9c6dd'); T(V ? 'PAYMENT VOUCHER' : 'PAYMENT RECEIPT', 164, 154, 'bold 22px Arial', '#E2C15A');
    T(V ? 'VOUCHER NO' : 'RECEIPT NO', 40, 245, '18px Arial', '#6B7385'); T(p.id, 40, 285, 'bold 30px Arial', '#142036'); T('DATE', 760, 245, '18px Arial', '#6B7385', 'right'); T(p.date, 760, 285, 'bold 30px Arial', '#142036', 'right');
    x.fillStyle = '#E3E7EF'; x.fillRect(40, 315, 720, 2);
    T(V ? 'PAID TO' : 'RECEIVED FROM', 40, 365, '18px Arial', '#6B7385'); T(p.party, 40, 415, 'bold 40px Arial', '#142036');
    x.fillStyle = '#F3F5F9'; x.fillRect(40, 455, 720, 170); x.fillStyle = AC; x.fillRect(40, 455, 8, 170);
    T(V ? 'AMOUNT PAID' : 'AMOUNT RECEIVED', 76, 505, '18px Arial', '#6B7385'); T('Rs ' + N(p.amount), 76, 585, 'bold 62px Arial', AC);
    if (p.direct) { T('Payment type', 40, 730, '24px Arial', '#6B7385'); T(p.direct === true ? (V ? 'Direct payment' : 'Direct receipt') : p.direct, 760, 730, 'bold 26px Arial', '#142036', 'right'); }
    else {
      T(V ? 'Payable before payment' : 'Previous balance', 40, 700, '24px Arial', '#6B7385'); T('Rs ' + N((+p.after || 0) + (+p.amount || 0)), 760, 700, 'bold 26px Arial', '#142036', 'right');
      if (p.after < 0) { T(V ? 'Advance paid to vendor' : 'Advance received (customer credit)', 40, 760, 'bold 24px Arial', '#0B1F3A'); T('Rs ' + N(-p.after), 760, 760, 'bold 30px Arial', '#0B1F3A', 'right'); }
      else { T(V ? 'Payable after payment' : 'Balance after this payment', 40, 760, 'bold 24px Arial', '#0B1F3A'); T('Rs ' + N(p.after), 760, 760, 'bold 30px Arial', '#0B1F3A', 'right'); }
    }
    x.fillStyle = '#E3E7EF'; x.fillRect(40, 800, 720, 2); if (p.note) T('Note: ' + p.note, 40, 845, '22px Arial', '#6B7385');
    x.fillStyle = '#E2C15A'; x.fillRect(0, 894, 800, 3); T(V ? 'Payment voucher' : 'Thank you for your payment', 400, 935, 'bold 22px Arial', '#0B1F3A', 'center');
    return c;
  }

  /* ---------- wholesale invoice (half A4 or full A4) ---------- */
  function drawBill(x, b, o) {
    const k = o.k, oy = o.oy, tot = b.items.reduce((s, i) => s + i.q * i.r, 0), prev = +b.prev || 0, sh = o.hl, Y = v => oy + v * k,
      T = (s, px, py, f, w, col, al, mw) => { x.font = (w || 'normal') + ' ' + Math.round(f * k) + 'px Arial'; x.fillStyle = col || '#000'; x.textAlign = al || 'left'; if (mw) x.fillText(String(s), px, Y(py), mw); else x.fillText(String(s), px, Y(py)); },
      R = (px, py, pw, ph, col) => { x.fillStyle = col; x.fillRect(px, Y(py), pw, ph * k); }, lx = 30 + 54 * k + 14;
    if (LG.complete && LG.naturalWidth) x.drawImage(LG, 30, Y(12), 54 * k, 54 * k);
    T(CO, lx, 36, 22, 'bold', '#000', 'left', 540); T(ADDR, lx, 57, 12.5, 'normal', '#333', 'left', 540);
    T('INVOICE', 870, 36, 24, 'bold', '#000', 'right'); T('No. ' + b.id, 870, 57, 15, 'bold', '#000', 'right');
    if (b.status !== 'ACTIVE') T(b.status === 'PENDING' ? 'PENDING APPROVAL' : b.status, lx, 76, 11, 'bold', '#000');
    R(30, 84, 840, 1.6, '#000');
    T('BILLED TO', 30, 103, 10.5, 'normal', '#555'); T(b.party, 30, 126, 20, 'bold', '#000', 'left', 520);
    T('DATE', 870, 103, 10.5, 'normal', '#555', 'right'); T(b.date, 870, 126, 15, 'bold', '#000', 'right');
    R(30, 138, 840, 24, '#E4E4E4'); R(30, 138, 840, 1.2, '#000'); R(30, 161, 840, 1.2, '#000');
    T('#', 40, 155, 12, 'bold'); T('PRODUCT', 76, 155, 12, 'bold'); T('QTY', 590, 155, 12, 'bold', '#000', 'right'); T('RATE', 730, 155, 12, 'bold', '#000', 'right'); T('AMOUNT', 862, 155, 12, 'bold', '#000', 'right');
    let y = 162;
    o.items.forEach((t, i) => { T(o.off + i + 1, 40, y + 17, 13, 'normal', '#444'); T(t.p, 76, y + 17, 13.5, 'normal', '#000', 'left', 460); T(N(t.q), 590, y + 17, 13.5, 'normal', '#000', 'right'); T(N(t.r), 730, y + 17, 13.5, 'normal', '#000', 'right'); T(N(t.q * t.r), 862, y + 17, 13.5, 'bold', '#000', 'right'); R(30, y + 24, 840, .8, '#BDBDBD'); y += 25; });
    if (o.last) {
      y += 12; [['Invoice total', N(tot)], ['Previous balance', N(prev)], ['Paid now', N(b.paid)]].forEach(r => { T(r[0], 470, y + 14, 13, 'normal', '#333'); T(r[1], 862, y + 14, 14, 'bold', '#000', 'right'); y += 21; });
      y += 6; x.strokeStyle = '#000'; x.lineWidth = 2; x.strokeRect(440, Y(y), 430, 34 * k); T('PAYABLE', 452, y + 23, 14, 'bold'); T('Rs ' + N(prev + tot - b.paid), 858, y + 25, 20, 'bold', '#000', 'right', 280);
    } else T('Continued on next page...', 870, y + 16, 12, 'italic', '#444', 'right');
    R(40, sh - 50, 200, 1, '#000'); R(660, sh - 50, 200, 1, '#000'); T('Customer signature', 40, sh - 37, 10.5, 'normal', '#555'); T('Authorized signature', 860, sh - 37, 10.5, 'normal', '#555', 'right');
    R(30, sh - 26, 840, 1, '#000'); T(ADDR, 450, sh - 11, 10.5, 'normal', '#444', 'center'); if (o.page) T(o.page, 870, sh - 11, 10.5, 'normal', '#444', 'right');
  }
  function pages_(b, max, take, mk) { const items = b.items.slice(), ch = []; while (items.length > max) ch.push(items.splice(0, Math.min(take, items.length - 1))); ch.push(items); let off = 0; return ch.map((c, pi) => { const r = mk(c, off, pi === ch.length - 1, ch.length > 1 ? 'Page ' + (pi + 1) + ' of ' + ch.length : ''); off += c.length; return r; }); }
  function billFull(b) {
    const A = 1240, S0 = A / 900, H0 = 1273, k = 1.45;
    return pages_(b, 21, 26, (items, off, last, page) => { const c = document.createElement('canvas'); c.width = A; c.height = 1754; const x = c.getContext('2d'); x.scale(S0, S0); x.fillStyle = '#fff'; x.fillRect(0, 0, 900, H0); drawBill(x, b, { k, oy: 0, hl: H0 / k, items, off, last, page }); return c; });
  }
  function billHalf(b) {
    return pages_(b, 11, 16, (items, off, last, page) => { const c = document.createElement('canvas'); c.width = 1800; c.height = 1273; const x = c.getContext('2d'); x.scale(2, 2); x.fillStyle = '#fff'; x.fillRect(0, 0, 900, 637); drawBill(x, b, { k: 1, oy: 0, hl: 636, items, off, last, page }); return c; });
  }
  function billPages(b, rm) {
    if (rm === 'full') return billFull(b);
    return billHalf(b).map(hc => { const c = document.createElement('canvas'); c.width = 1240; c.height = 1754; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 1240, 1754); x.drawImage(hc, 0, 0, 1240, 877);
      x.setLineDash([10, 7]); x.strokeStyle = '#888'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(20, 880); x.lineTo(1220, 880); x.stroke(); x.setLineDash([]); x.fillStyle = '#888'; x.font = '15px Arial'; x.textAlign = 'center'; x.fillText('- - - cut here (half A4) - - -', 620, 902); return c; });
  }

  /* ---------- preview + Save JPG + Share ---------- */
  const fn = (base, n, i) => n > 1 ? base + '-' + (i + 1) + '.jpg' : base + '.jpg';
  function overlay_(html) { let o = document.getElementById('rbov'); if (!o) { o = document.createElement('div'); o.className = 'rbov'; o.id = 'rbov'; document.body.appendChild(o); } o.innerHTML = html; }
  function preview_(cs, extra) {
    return '<div class="pv">' + cs.map(c => '<img src="' + c.toDataURL('image/jpeg', .85) + '">').join('') + '</div>' + (extra || '') +
      '<div class="row"><button class="pr" onclick="RB.save()">Save JPG</button><button class="pr" onclick="RB.share()">Share</button><button onclick="RB.close()">Close</button></div><div class="msg" id="rbmsg"></div>';
  }
  function showSlip(p) { SL = { cs: [slipCanvas(p)], base: (p.kind === 'v' ? 'Payment-' : 'Receipt-') + p.id }; overlay_(preview_(SL.cs)); }
  function showBill(b, m) {
    m = m || 'auto'; const rm = m === 'half' || m === 'full' ? m : (b.items.length > 11 ? 'full' : 'half'), cs = billPages(b, rm);
    SL = { cs, base: 'Invoice-' + b.id + (rm === 'half' ? '-half-A4' : '-A4'), b };
    overlay_(preview_(cs, '<div class="row">' + [['auto', 'Auto size'], ['half', 'Half A4'], ['full', 'Full A4']].map(x => '<button class="' + (x[0] === m ? 'on' : '') + '" onclick="RB.bill(\'' + x[0] + '\')">' + x[1] + '</button>').join('') + '</div>'));
  }
  function save() { SL.cs.forEach((c, i) => setTimeout(() => c.toBlob(bl => { const a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = fn(SL.base, SL.cs.length, i); document.body.appendChild(a); a.click(); a.remove(); }, 'image/jpeg', .92), i * 400)); }
  async function share() {
    const fs = await Promise.all(SL.cs.map((c, i) => new Promise(r => c.toBlob(bl => r(new File([bl], fn(SL.base, SL.cs.length, i), { type: 'image/jpeg' })), 'image/jpeg', .92))));
    if (navigator.canShare && navigator.canShare({ files: fs })) { try { await navigator.share({ files: fs, title: SL.base }); } catch (e) { } return; }
    save(); const m = document.getElementById('rbmsg'); if (m) m.textContent = 'Share is not supported here. JPG downloaded, attach it in WhatsApp.';
  }
  window.RB = { slip: showSlip, invoice: showBill, bill: m => showBill(SL.b, m), save, share, close: () => { const o = document.getElementById('rbov'); if (o) o.remove(); } };
})();
