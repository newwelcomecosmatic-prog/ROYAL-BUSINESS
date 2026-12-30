/* ================= MANAGER REPORTS (Manager > Reports) =================
 * Copy of the Apps Script file "ManagerReports.gs". It only READS the sheet.
 *
 * Wiring in CORE.gs (one small edit, in the doPost action map):
 *     mgrReport: () => mgrReport_(b),
 *   (Manager only: nothing to add in ALLOW.)
 * Uses partyReport_ (PartyReport.gs), vFull_ (FullKhata.gs), oldTab_ (PartyReport.gs), rows_, norm_, fd.
 *
 * mgrReport_({t, name, from, to, status})      name / from / to / status are all optional
 *   t: 'party'  -> party khata   (no name = every party: opening, sale, received, closing)
 *      'vendor' -> vendor khata  (no name = every vendor)
 *      'shop'   -> shop products of the online bills with order no and order status (status: delivered | returned | cancelled | open)
 *      'sale'   -> parties sale: which party took which product, qty and amount (approved bills, returns deducted)
 *      'cash'   -> cash flow: every payment in and out (status: in | out)
 *      'ret'    -> return products: what came back in the unpacked parcels, usable / damaged / missing (date = approval of the scan; unReport_, ReturnUnpack.gs)
 * Every report returns the same shape, so the app draws the screen and the PDF with one piece of code:
 *   { t, title, name, from, to, kpis:[[label, value]], tables:[{title, head, num:[number columns], rows, foot, bold:[row numbers]}], notes:[] }
 */
function mgrReport_(b) {
  const iso = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s : '', o = { name: String(b.name || '').trim(), from: iso(b.from), to: iso(b.to), status: String(b.status || '') };
  if (o.from && o.to && o.from > o.to) throw new Error('"From" date is after "To" date');
  const R = { party: mrKhata_, vendor: mrKhata_, shop: mrShop_, sale: mrSale_, cash: mrCash_, ret: mrReturn_ }[b.t]; if (!R) throw new Error('Unknown report');
  o.t = b.t; return Object.assign({ t: b.t, name: '', from: o.from, to: o.to, notes: [] }, R(o));
}
function mrDay_(v) {
  if (v instanceof Date) return fd(v); const s = String(v || '').trim(), m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : s.slice(0, 10);
}
const mrIn_ = (o, d) => (!o.from || d >= o.from) && (!o.to || d <= o.to);
const mrSum_ = (a, f) => Math.round(a.reduce((s, x) => s + (+f(x) || 0), 0) * 100) / 100;
function mrFind_(tab, name, what) {
  const x = rows_(tab, 1).filter(r => norm_(r[0]) === norm_(name))[0]; if (!x) throw new Error(what + ' not found: ' + name); return String(x[0]).trim();
}

/* ---------- party / vendor khata ---------- */
// One ledger cut to the dates. up = adds to the balance (party: sale, vendor: purchase), dn = payment.
function mrLedger_(t, name, o) {
  if (t === 'party') { const r = partyReport_({ kind: 'khata', name: name, from: o.from, to: o.to });
    return { open: r.open, close: r.close, up: r.sale, dn: r.paid, rows: r.rows.map(e => ({ d: e.d, t: e.t, up: e.dr, dn: e.cr, bal: e.bal })) }; }
  // App entries dated before the last old-khata line come after it in vFull_: put them in date order, keeping each line's own effect on the balance.
  let open = 0, prev = 0, bal = 0; const rows = [], led = vFull_(name).map((e, i) => { const x = { d: e.d, t: e.t, dr: e.dr, cr: e.cr, df: e.bal - prev, i: i }; prev = e.bal; return x; });
  led.sort((x, y) => x.d < y.d ? -1 : x.d > y.d ? 1 : x.i - y.i).forEach(e => { bal = Math.round((bal + e.df) * 100) / 100; e.bal = bal; });
  led.forEach(e => { if (o.from && (!e.d || e.d < o.from)) open = e.bal; else if (!o.to || !e.d || e.d <= o.to) rows.push({ d: e.d, t: e.t, up: e.cr, dn: e.dr, bal: e.bal }); });
  return { open: open, close: rows.length ? rows[rows.length - 1].bal : open, up: mrSum_(rows, e => e.up), dn: mrSum_(rows, e => e.dn), rows: rows };
}
function mrKhata_(o) {
  const P = o.t === 'party', tab = P ? 'Parties' : 'Vendors', W = P ? 'Party' : 'Vendor', up = P ? 'Sale' : 'Purchase', dn = P ? 'Received' : 'Paid', cl = P ? 'Closing (receivable)' : 'Closing (payable)';
  if (o.name) {
    const n = mrFind_(tab, o.name, W), r = mrLedger_(o.t, n, o);
    const rows = (o.from ? [['', 'Opening balance', '', '', r.open]] : []).concat(r.rows.map(e => [e.d, e.t, e.up || '', e.dn || '', e.bal]));
    return { title: W + ' khata', name: n, kpis: [['Opening', r.open], [up, r.up], [dn, r.dn], [cl, r.close]],
      tables: [{ head: ['Date', 'Detail', up, dn, 'Balance'], num: [2, 3, 4], rows: rows, bold: o.from ? [0] : [], foot: ['', cl, r.up, r.dn, r.close] }] };
  }
  const a = rows_(tab, 1).map(x => String(x[0]).trim()).filter(Boolean).map(n => Object.assign({ n: n }, mrLedger_(o.t, n, o)))
    .filter(x => x.open || x.close || x.up || x.dn).sort((x, y) => y.close - x.close);
  const s = f => mrSum_(a, f), T = [s(x => x.open), s(x => x.up), s(x => x.dn), s(x => x.close)];
  return { title: P ? 'All parties khata' : 'All vendors khata', kpis: [['Opening', T[0]], [up, T[1]], [dn, T[2]], [cl, T[3]]],
    tables: [{ head: [W, 'Opening', up, dn, 'Closing'], num: [1, 2, 3, 4], rows: a.map(x => [x.n, x.open, x.up, x.dn, x.close]), foot: ['Total'].concat(T) }],
    notes: a.some(x => x.close < 0) ? ['A minus closing balance means advance: ' + (P ? 'the party paid more than its bills.' : 'you paid the vendor more than the bills entered.')] : [] };
}

/* ---------- shop products (online bills, "Shop item" ticked) ---------- */
function mrGroup_(s) {
  s = String(s || '').trim();
  if (/return/i.test(s)) return 'returned'; if (/cancel|cancal/i.test(s)) return 'cancelled';
  return /deliver(ed)?$/i.test(s) && !/out|un-?deliver|attempt/i.test(s) ? 'delivered' : 'open';
}
function mrShop_(o) {
  const key = v => String(v == null ? '' : v).replace(/^#/, '').trim(), st = {}, L = { delivered: 'Delivered', returned: 'Returned', cancelled: 'Cancelled', open: 'In process' };
  rows_('Data', 7).forEach(x => { const k = key(x[0]); if (k) st[k] = String(x[6] || '').trim() || 'Not booked'; });
  const a = rows_('Shop Items', 6).filter(x => key(x[1]) && String(x[2]).trim()).map(x => { const k = key(x[1]), q = +x[3] || 0, s = st[k] || 'Order not found';
    return { d: mrDay_(x[0]), no: k, p: String(x[2]).trim(), q: q, r: +x[4] || 0, a: x[5] === '' ? q * (+x[4] || 0) : +x[5] || 0, s: s, g: mrGroup_(s) }; })
    .filter(x => mrIn_(o, x.d) && (!o.status || x.g === o.status)).sort((x, y) => x.d < y.d ? -1 : x.d > y.d ? 1 : +x.no - +y.no);
  const n = f => { const m = {}; a.filter(f).forEach(x => m[x.no] = 1); return Object.keys(m).length; }, all = () => true;
  const Q = mrSum_(a, x => x.q), A = mrSum_(a, x => x.a);
  const sm = Object.keys(L).map(g => { const v = a.filter(x => x.g === g); return [L[g], n(x => x.g === g), mrSum_(v, x => x.q), mrSum_(v, x => x.a)]; }).filter(x => x[1]);
  return { title: 'Shop products', name: o.status ? L[o.status] || '' : '', kpis: [['Orders', n(all)], ['Qty', Q], ['Amount', A], ['Delivered amount', mrSum_(a.filter(x => x.g === 'delivered'), x => x.a)]],
    tables: [{ title: 'Status wise', head: ['Status', 'Orders', 'Qty', 'Amount'], num: [1, 2, 3], rows: sm, foot: ['Total', n(all), Q, A] },
      { title: 'Products', head: ['Date', 'Order no', 'Product', 'Qty', 'Price', 'Amount', 'Status'], num: [3, 4, 5], rows: a.map(x => [x.d, '#' + x.no, x.p, x.q, x.r, x.a, x.s]), foot: ['', '', 'Total', Q, '', A, ''] }] };
}

/* ---------- parties sale: party > product, qty and amount ---------- */
function mrSale_(o) {
  const one = o.name ? mrFind_('Parties', o.name, 'Party') : '', bill = {}, pt = {}, pr = {}, ss = SpreadsheetApp.getActive();
  rows_('Bills', 6).forEach(x => { const id = String(x[0]).trim(), d = mrDay_(x[1]), n = String(x[2]).trim();
    if (!id || /^(CANCELLED|PENDING|REJECTED)$/i.test(String(x[5]).trim()) || !mrIn_(o, d) || (one && norm_(n) !== norm_(one))) return;
    const k = norm_(n); bill[id] = k; const g = pt[k] = pt[k] || { n: n, bills: 0, items: {}, q: 0, a: 0 }; g.bills++; });
  rows_('BillItems', 5).forEach(x => { const g = pt[bill[String(x[0]).trim()]], p = String(x[1]).trim(); if (!g || !p) return;
    const q = +x[2] || 0, a = x[4] === '' ? q * (+x[3] || 0) : +x[4] || 0, k = norm_(p);
    [g.items, pr].forEach(m => { const i = m[k] = m[k] || { p: p, q: 0, a: 0, sq: 0, sa: 0 }; i.q += q; i.a += a; if (q > 0) { i.sq += q; i.sa += a; } }); g.q += q; g.a += a; });
  const sort = m => Object.keys(m).map(k => m[k]).sort((x, y) => y.a - x.a), rate = i => i.sq ? Math.round(i.sa / i.sq) : '';   // rate of the pieces sold: returns do not change it
  const P = sort(pt), I = sort(pr), Q = mrSum_(P, x => x.q), A = mrSum_(P, x => x.a), B = mrSum_(P, x => x.bills), rows = [], bold = [];
  P.forEach(g => { bold.push(rows.length); rows.push([g.n, '', g.q, '', g.a]); sort(g.items).forEach(i => rows.push(['', i.p, i.q, rate(i), i.a])); });
  // sale of the old khata (before this app): only the amount is known, not the products
  const names = one ? [one] : rows_('Parties', 1).map(x => String(x[0]).trim()).filter(Boolean); let old = 0;
  names.forEach(n => oldTab_(ss, n).forEach(x => { if (/invoice|bill/i.test(String(x[1])) && mrIn_(o, mrDay_(x[0]))) old += +x[2] || 0; }));
  const T = [];
  if (!one) T.push({ title: 'Party wise', head: ['Party', 'Bills', 'Qty', 'Amount'], num: [1, 2, 3], rows: P.map(g => [g.n, g.bills, g.q, g.a]), foot: ['Total', B, Q, A] });
  T.push({ title: one ? 'Products' : 'Product wise (all parties)', head: ['Product', 'Qty', 'Avg rate', 'Amount'], num: [1, 2, 3], rows: I.map(i => [i.p, i.q, rate(i), i.a]), foot: ['Total', Q, '', A] });
  if (!one) T.push({ title: 'Which party took which product', head: ['Party', 'Product', 'Qty', 'Avg rate', 'Amount'], num: [2, 3, 4], rows: rows, bold: bold, foot: ['Total', '', Q, '', A] });
  return { title: 'Parties sale', name: one, kpis: [[one ? 'Products' : 'Parties', one ? I.length : P.length], ['Bills', B], ['Qty', Q], ['Amount', A]], tables: T,
    notes: ['Approved bills only. Party returns are already deducted.'].concat(old ? ['Old khata sale in these dates: Rs ' + old.toLocaleString('en-US') + '. It is not counted above because its product detail is not in this app.'] : []) };
}

/* ---------- return products: unpacked parcels, usable / damaged / missing ---------- */
function mrReturn_(o) {
  const r = unReport_(o), nm = i => i.p + (i.shop ? ' (shop item)' : ''), qt = i => i.u + i.d + i.m, a = [];
  r.parcels.slice().reverse().forEach(x => x.items.forEach(i => a.push([x.at, '#' + x.no, nm(i), qt(i), i.u, i.d, i.m])));
  const P = r.products.map(p => [nm(p), qt(p), p.u, p.d, p.m]).sort((x, y) => y[1] - x[1]), T = [3, 4, 5, 6].map(i => mrSum_(a, x => x[i]));
  return { title: 'Return products', kpis: [['Parcels', r.parcels.length], ['Return qty', T[0]], ['Usable', T[1]], ['Damaged', T[2]], ['Missing', T[3]]],
    tables: [{ title: 'Product wise', head: ['Product', 'Qty', 'Usable', 'Damaged', 'Missing'], num: [1, 2, 3, 4], rows: P, foot: ['Total'].concat(T) },
      { title: 'Date wise', head: ['Date', 'Order no', 'Product', 'Qty', 'Usable', 'Damaged', 'Missing'], num: [3, 4, 5, 6], rows: a, foot: ['', '', 'Total'].concat(T) }],
    notes: ['Date is the day the parcel was unpacked (scan approved). Qty = usable + damaged + missing.'].concat(r.off.length ? ['Written off in these dates, not counted here: ' + r.off.map(n => '#' + n).join(', ')] : [])
      .concat((r.old || []).length ? ['Unpacked earlier and stock not added, not counted here: ' + r.old.map(n => '#' + n).join(', ')] : []) };
}

/* ---------- cash flow: every payment in and out ---------- */
function mrCash_(o) {
  const a = [], add = (io, d, ty, n, amt, nt) => { d = mrDay_(d); amt = +amt || 0; if (amt && mrIn_(o, d)) a.push({ io: io, d: d, ty: ty, n: String(n || '').trim(), amt: amt, nt: String(nt == null ? '' : nt).trim() }); };
  const S = o.status;
  if (S !== 'out') {
    rows_('Payments', 8).forEach(x => add('IN', x[0], String(x[6]).toUpperCase() === 'ONLINE' ? 'Courier / online' : 'Party payment', x[1], x[2], [x[3], x[7]].map(v => String(v || '').trim()).filter(Boolean).join(' - ')));
    rows_('Bills', 6).forEach(x => { if (+x[4] && !/^(CANCELLED|PENDING|REJECTED)$/i.test(String(x[5]).trim())) add('IN', x[1], 'Party payment', x[2], x[4], 'Cash with bill ' + x[0]); });
    const ad = {}; rows_('AdvanceApprovals', 6).forEach(x => { if (!String(x[0]).trim() || !(+x[4] > 0)) return; const d = mrDay_(x[5]), g = ad[d] = ad[d] || { a: 0, n: 0 }; g.a += +x[4]; g.n++; });
    Object.keys(ad).forEach(d => add('IN', d, 'Customer advance', 'Total advance', ad[d].a, ad[d].n + (ad[d].n > 1 ? ' orders' : ' order')));   // one total per day, like the Cash page
    rows_('RiderCash', 11).forEach(x => { if (x[0]) add('IN', x[1], 'Rider cash', 'Rider', x[2], 'Report ' + mrDay_(x[0]) + (x[10] ? ' - ' + x[10] : '')); });
  }
  if (S !== 'in') {
    rows_('VendorPay', 7).forEach(x => add('OUT', x[0], 'Vendor payment', x[1], x[2], [x[3], x[6]].map(v => String(v || '').trim()).filter(Boolean).join(' - ')));
    rows_('Expenses', 4).forEach(x => add('OUT', x[0], 'Expense', x[1] || 'Other', x[2], x[3]));
    rows_('RiderPay', 3).forEach(x => add('OUT', x[0], 'Rider D.C paid', 'Rider', x[1], x[2]));
    rows_('StockIn', 7).forEach(x => { if (x[6] === 'CASH') add('OUT', x[0], 'Market purchase', x[4] || x[1], (+x[2] || 0) * (+x[3] || 0), x[1] + ' x ' + x[2]); });
  }
  a.forEach((x, i) => x.i = i); a.sort((x, y) => x.d < y.d ? -1 : x.d > y.d ? 1 : x.i - y.i);
  const T = [], tot = {};
  ['IN', 'OUT'].forEach(io => {
    if (S && S.toUpperCase() !== io) return; const v = a.filter(x => x.io === io), g = {}, W = io === 'IN' ? 'Cash in' : 'Cash out', sum = tot[io] = mrSum_(v, x => x.amt);
    v.forEach(x => { const k = x.ty + '|' + norm_(x.n), z = g[k] = g[k] || { ty: x.ty, n: x.n, c: 0, a: 0 }; z.c++; z.a += x.amt; });
    const G = Object.keys(g).map(k => g[k]).sort((x, y) => x.ty < y.ty ? -1 : x.ty > y.ty ? 1 : y.a - x.a);
    T.push({ title: W + ' - total by name', head: ['Type', 'Name', 'Entries', 'Amount'], num: [2, 3], rows: G.map(z => [z.ty, z.n, z.c, z.a]), foot: ['Total', '', v.length, sum] });
    T.push({ title: W + ' - every payment', head: ['Date', 'Type', 'Name', 'Detail', 'Amount'], num: [4], rows: v.map(x => [x.d, x.ty, x.n, x.nt, x.amt]), foot: ['', '', '', 'Total', sum] });
  });
  const st = P('CASH_START'), pre = st ? a.filter(x => x.d < st).length : 0;
  return { title: 'Cash flow', name: S === 'in' ? 'Cash in only' : S === 'out' ? 'Cash out only' : '', tables: T,
    kpis: S === 'in' ? [['Cash in', tot.IN], ['Payments', a.length]] : S === 'out' ? [['Cash out', tot.OUT], ['Payments', a.length]] : [['Cash in', tot.IN], ['Cash out', tot.OUT], ['Net (in - out)', Math.round((tot.IN - tot.OUT) * 100) / 100], ['Entries', a.length]],
    notes: pre ? [pre + ' of these entries are before ' + st + ', the day cash tracking started. They are listed here but do not change "Cash in hand" on the Cash page.'] : [] };
}
