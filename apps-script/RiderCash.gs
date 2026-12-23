/* ================= RIDER DAILY CASH (manager approves the rider's day cash -> Cash flow IN) =================
 * Live copy sits at the END of the Apps Script file "Rider.gs". New tab "RiderCash" is created automatically on first approval.
 * The rider's day report (Rider app) already works out: COD of delivered parcels - rider D.C - online payments = cash.
 * The rider brings that cash the next day. The manager checks it on the Rider page and approves it here.
 * Each approval is one cash IN row: dated on the RECEIVING date, and it also keeps the REPORT date.
 *
 * Wiring (already saved in Apps Script):
 *   1. CORE.gs, doPost action map (after state):
 *        riderCash: () => riderCash_(), riderCashIn: () => riderCashIn_(b), riderCashDel: () => riderCashDel_(b),
 *   2. Manager.gs, cashRows_(), just before the CASH_START line:
 *        riderCashRows_().forEach(x => r.push(x));
 *   3. Manager.gs, cash_() return: "pays" also lists riderPays_() (see Code.gs).
 *   (Manager-only actions: nothing to add in ALLOW.)
 */
const RC = 'RiderCash';
const RC_HEADS = ['Report Date', 'Received Date', 'Amount', 'Report Cash', 'Delivered', 'COD', 'Rider D.C', 'Online', 'ID', 'By', 'Note', 'Saved At'];
function rcSheet_() {
  let s = sh_(RC);
  if (!s) { s = SpreadsheetApp.getActive().insertSheet(RC); s.getRange(1, 1, 1, RC_HEADS.length).setValues([RC_HEADS]).setFontWeight('bold'); s.setFrozenRows(1); }
  return s;
}
const rcDate_ = v => { const s = String(v || '').trim(); if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Error('Select a valid date'); return s; };
function riderCashRows_() {   // used by cashRows_(): one cash IN per approved day, on the receiving date
  return rows_(RC, RC_HEADS.length).filter(x => x[0] && +x[2]).map(x => ({ d: fd(x[1]), io: 'IN', cat: 'Rider daily cash', amt: +x[2] || 0 }));
}
function riderPays_() {   // used by cash_(): approved rider days also show in "Recent payments received", on the receiving date
  return rows_(RC, RC_HEADS.length).filter(x => x[0] && +x[2]).map(x => ({ date: fd(x[1]), name: 'Rider', amt: +x[2] || 0, kind: 'RIDER', note: 'Report ' + fd(x[0]) + (x[10] ? ' · ' + x[10] : '') }));
}
function riderCash_() {   // approved days, newest report first
  return { rows: rows_(RC, RC_HEADS.length).filter(x => x[0]).map(x => ({ report: fd(x[0]), recv: fd(x[1]), amt: +x[2] || 0, expected: +x[3] || 0, delivered: +x[4] || 0,
    cod: +x[5] || 0, dc: +x[6] || 0, online: +x[7] || 0, id: String(x[8]), by: x[9], note: x[10] })).sort((a, c) => a.report < c.report ? 1 : a.report > c.report ? -1 : 0) };
}
function riderCashIn_(b) {
  const rep = rcDate_(b.date), recv = rcDate_(b.recv || fd(new Date())), amt = +b.amount;
  if (!(amt > 0)) throw new Error('Enter the amount received');
  if (recv < rep) throw new Error('Receiving date cannot be before the report date');
  return locked_(() => {
    const s = rcSheet_();
    if (rows_(RC, RC_HEADS.length).some(x => x[0] && fd(x[0]) === rep)) throw new Error('Report of ' + rep + ' is already approved. Undo it first to change it.');
    const id = nextId_(RC, 'RC', 8), r = s.getLastRow() + 1;
    s.getRange(r, 1, 1, 2).setNumberFormat('yyyy-mm-dd');
    s.getRange(r, 1, 1, RC_HEADS.length).setValues([[pd_(rep), pd_(recv), amt, +b.expected || 0, +b.delivered || 0, +b.cod || 0, +b.dc || 0, +b.online || 0, id, 'Manager', String(b.note || ''), new Date()]]);
    return { id: id, report: rep, recv: recv, amount: amt };
  });
}
function riderCashDel_(b) {
  return locked_(() => { const v = rows_(RC, RC_HEADS.length), i = v.findIndex(x => String(x[8]) === String(b.id)); if (i < 0) throw new Error('Entry not found'); sh_(RC).deleteRow(i + 2); return { ok: 1 }; });
}
