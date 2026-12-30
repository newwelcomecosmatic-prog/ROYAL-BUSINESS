/* ================= PARTY REPORT (Manager > Parties > Party report) =================
 * Copy of the Apps Script file "PartyReport.gs". It only READS the sheet:
 *   Parties, Bills, BillItems, Payments and the old khata tabs "K-<party name>".
 *
 * Wiring in CORE.gs (one small edit, in the doPost action map):
 *     partyReport: () => partyReport_(b),
 * (Optional, for the CEO app: add 'partyReport' to ALLOW.ceo.)
 *
 * partyReport_({name, from, to, kind:'khata'})
 *   -> complete khata: old khata lines from the "K-<party>" tab, then app bills and payments.
 *      When the K- tab exists, its last balance IS the party's Opening, so the app's
 *      "Opening balance" line is replaced by the old lines (no double counting).
 *      { kind, party, from, to, open, close, sale, paid, rows:[{d,t,dr,cr,bal,id,old}] }
 * partyReport_({name, from, to, kind:'products'})
 *   -> which products went to the party and how many (approved bills only).
 *      { kind, party, from, to, products:[{p,q,amt,rate,bills}], bills:[{id,d,total,items:[{p,q,r}]}], oldBills, qty, amt }
 */
function partyReport_(b) {
  const from = /^\d{4}-\d{2}-\d{2}$/.test(b.from || '') ? b.from : '', to = /^\d{4}-\d{2}-\d{2}$/.test(b.to || '') ? b.to : '';
  const inR = d => (!from || d >= from) && (!to || d <= to);
  const day = v => { if (v instanceof Date) return fd(v); const s = String(v || '').trim(), m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : s.slice(0, 10); };
  const ss = SpreadsheetApp.getActive(), get = (n, nc) => { const s = ss.getSheetByName(n), l = s ? s.getLastRow() : 0; return l > 1 ? s.getRange(2, 1, l - 1, nc).getValues() : []; };
  const pr = get('Parties', 2).filter(x => norm_(x[0]) === norm_(b.name))[0]; if (!pr) throw new Error('Party not found: ' + b.name);
  const party = String(pr[0]).trim(), P = norm_(party);
  const bills = get('Bills', 8).filter(x => norm_(x[2]) === P && !/^(CANCELLED|PENDING|REJECTED)$/.test(String(x[5] || '').trim().toUpperCase()));

  if (b.kind === 'products') {
    const ids = {}; bills.forEach(x => { const d = day(x[1]); if (inR(d)) ids[String(x[0]).trim()] = { id: String(x[0]).trim(), d: d, total: +x[3] || 0, items: [] }; });
    const agg = {};
    get('BillItems', 6).forEach(x => { const o = ids[String(x[0]).trim()]; if (!o) return; const p = String(x[1] || '').trim(), q = +x[2] || 0, r = +x[3] || 0, a = +x[4] || q * r;
      o.items.push({ p: p, q: q, r: r }); const g = agg[norm_(p)] = agg[norm_(p)] || { p: p, q: 0, amt: 0, bills: {} }; g.q += q; g.amt += a; g.bills[o.id] = 1; });
    const products = Object.keys(agg).map(k => { const g = agg[k]; return { p: g.p, q: g.q, amt: g.amt, rate: g.q ? Math.round(g.amt / g.q) : 0, bills: Object.keys(g.bills).length }; })
      .sort((a, c) => c.q - a.q);
    let oldBills = 0; oldTab_(ss, party).forEach(x => { if (/invoice|bill/i.test(String(x[1])) && inR(day(x[0]))) oldBills++; });
    const list = Object.keys(ids).map(k => ids[k]).sort((a, c) => a.d < c.d ? -1 : a.d > c.d ? 1 : a.id < c.id ? -1 : 1);
    return { kind: 'products', party: party, from: from, to: to, products: products, bills: list, oldBills: oldBills,
      qty: products.reduce((s, x) => s + x.q, 0), amt: products.reduce((s, x) => s + x.amt, 0) };
  }

  // ---- complete khata ----
  const ev = [], old = oldTab_(ss, party);
  if (old.length) old.forEach((x, n) => ev.push({ d: day(x[0]), t: String(x[1] || '').trim() + ' (old khata)', dr: +x[2] || 0, cr: +x[3] || 0, old: 1, k: 'A' + ('00000' + n).slice(-6) }));
  else if (+pr[1]) ev.push({ d: '', t: 'Opening balance', dr: +pr[1] > 0 ? +pr[1] : 0, cr: +pr[1] < 0 ? -pr[1] : 0, k: '0' });
  // Old lines come first: the app's bills and payments start after the import.
  bills.forEach(x => ev.push({ d: day(x[1]), t: 'Bill ' + x[0] + (+x[4] ? ' (paid ' + Math.round(+x[4]).toLocaleString('en-US') + ' cash)' : ''), dr: +x[3] || 0, cr: +x[4] || 0, id: String(x[0]), k: 'B' + x[0] }));
  get('Payments', 8).forEach(x => { if (String(x[6]).toUpperCase() === 'PARTY' && norm_(x[1]) === P)
    ev.push({ d: day(x[0]), t: 'Payment received ' + (x[3] || '') + (x[7] ? ' - ' + x[7] : ''), dr: 0, cr: +x[2] || 0, k: 'C' + x[3] }); });
  const oldN = ev.filter(e => e.old).length, rest = ev.slice(oldN).sort((a, c) => a.d < c.d ? -1 : a.d > c.d ? 1 : a.k < c.k ? -1 : 1);
  const all = ev.slice(0, oldN).concat(rest);
  let bal = 0; all.forEach(e => { bal += e.dr - e.cr; e.bal = bal; delete e.k; });
  let open = 0; const rows = [];
  all.forEach(e => { if (from && (!e.d || e.d < from)) open = e.bal; else if (!to || !e.d || e.d <= to) rows.push(e); });
  return { kind: 'khata', party: party, from: from, to: to, open: open, close: rows.length ? rows[rows.length - 1].bal : open,
    sale: rows.reduce((s, e) => s + e.dr, 0), paid: rows.reduce((s, e) => s + e.cr, 0), hasOld: old.length > 0, rows: rows };
}
// Old khata tab copied from ROYAL STOCK: "K-<party>", columns Date | Detail | Debit (Sale) | Credit (Paid) | Balance | App ref
// Lines with an "App ref" are written by VendorTabs.gs from the app's own entries. The old khata is only the lines above the first of them.
function oldTab_(ss, party) {
  const s = ss.getSheets().filter(x => norm_(x.getName()) === norm_('K-' + party))[0], l = s ? s.getLastRow() : 0;
  const all = l > 1 ? s.getRange(2, 1, l - 1, 6).getValues() : [], cut = all.findIndex(x => String(x[5]).trim());
  return (cut < 0 ? all : all.slice(0, cut)).filter(x => String(x[1] || '').trim() || +x[2] || +x[3]);
}
