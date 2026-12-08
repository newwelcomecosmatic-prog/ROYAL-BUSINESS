/* ================= STOCK KHATA (stock ledger, separate from the vendor money khata) =================
 * Copy of the Apps Script file "StockKhata.gs". It only READS the sheet: StockIn, Moves, Products.
 * Vendor money (VendorBills / VendorPay) is not touched here; stock entries never change a vendor's balance.
 *
 * Wiring in CORE.gs (two small edits):
 *   1. In the doPost action map, add:      stockLedger: () => stockLedger_(b),
 *   2. In ALLOW.ceo, add:                  'stockLedger'
 *
 * stockLedger_({})                -> { arrivals: [...latest 150 stock-in rows, newest first] }
 * stockLedger_({product: 'NAME'}) -> { product, stock, tin, tout, rows: [...running ledger, oldest first] }
 */
function stockLedger_(b) {
  const want = norm_(b && b.product);
  const inLabel = x => { const t = String(x[6] || '').toUpperCase(), sup = String(x[4] || '').trim(), nt = String(x[5] || '').trim();
    const head = t === 'BATCH' ? 'Batch ' + nt + ' received' : t === 'CASH' ? 'Market purchase (cash)' : 'Stock in';
    return head + (sup ? ' - from ' + sup : '') + (nt && t !== 'BATCH' ? ' - ' + nt : ''); };
  const sin = rows_(SIN, 7).filter(x => x[1] && +x[2]);
  if (!want) {
    return { arrivals: sin.map(x => ({ d: fd(x[0]), p: String(x[1]).trim(), q: +x[2] || 0, rate: +x[3] || 0, v: String(x[4] || '').trim(), t: String(x[6] || ''), note: String(x[5] || '') }))
      .sort((a, c) => a.d < c.d ? 1 : a.d > c.d ? -1 : 0).slice(0, 150) };
  }
  const prod = rows_(PR, 6).filter(x => norm_(x[0]) === want)[0]; if (!prod) throw new Error('Product not found in Products');
  const ev = [], grp = {};
  if (+prod[1]) ev.push({ d: '', t: 'Opening stock', i: +prod[1], o: 0, k: '0' });
  sin.forEach((x, n) => { if (norm_(x[1]) === want) ev.push({ d: fd(x[0]), t: inLabel(x), i: +x[2] || 0, o: 0, k: 'A' + n }); });
  rows_(MV, 6).forEach((x, n) => {
    if (norm_(x[2]) !== want) return; const q = +x[3] || 0, out = String(x[4]).toUpperCase() === 'OUT', ref = String(x[1] || '').trim(), d = fd(x[0]);
    if (out && /^\d+$/.test(ref)) {   // online orders: one line per day so the khata stays short
      const g = grp[d] = grp[d] || { d: d, t: '', i: 0, o: 0, k: 'B' + d, n: 0 }; g.o += q; g.n++; return; }
    ev.push({ d: d, t: (out ? (/^B\d+$/.test(ref) ? 'Party bill ' + ref : 'Out ' + ref) : (String(x[5] || '').trim() || 'Returned') + (ref ? ' (' + ref + ')' : '')), i: out ? 0 : q, o: out ? q : 0, k: 'C' + n });
  });
  Object.keys(grp).forEach(d => { const g = grp[d]; g.t = 'Online orders (' + g.n + ')'; delete g.n; ev.push(g); });
  ev.sort((a, c) => a.d < c.d ? -1 : a.d > c.d ? 1 : a.k < c.k ? -1 : 1);
  let bal = 0, tin = 0, tout = 0; ev.forEach(e => { bal += e.i - e.o; e.bal = bal; tin += e.i; tout += e.o; });
  return { product: String(prod[0]).trim(), stock: +prod[5] || 0, tin: tin, tout: tout, rows: ev.slice(-300) };
}
