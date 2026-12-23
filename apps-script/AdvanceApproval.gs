/* ================= CUSTOMER ADVANCE APPROVAL (Online Bill advance -> Manager approves -> Cash flow IN) =================
 * Copy of the Apps Script file "AdvanceApproval.gs".
 * The customer sends the advance to the team's account. The Online Bill keeps it in the ADVANCE column (COD is already
 * reduced by it), but it does NOT touch cash until the manager has checked it arrived and pressed "Approve"
 * (Manager > Cash > Advance approvals). Only the approval adds it to Cash flow, dated on the RECEIVED date.
 * New tab "AdvanceApprovals" is created on the first approval. Undo deletes the approval row (advance goes back to pending).
 * Pending list starts at ADV_START (Script Property, set once to the first day of the month this went live).
 *
 * Wiring (small edits):
 *   1. CORE.gs, doPost action map (after riderCashDel):
 *        advList: () => advList_(), advApprove: () => advApprove_(b), advUndo: () => advUndo_(b),
 *   2. CORE.gs, CACHED: add 'advList'   (manager only: nothing to add in ALLOW)
 *   3. Manager.gs, cashRows_(), next to riderCashRows_():
 *        advCashRows_().forEach(x => r.push(x));
 *   5. Manager.gs, cash_() return: "pays" also lists advPays_() (approved advances, one total per day), newest date first, 30 rows.
 *   4. CEO.gs, overview_() return: add  adv: advToday_(t),
 */
const AV = 'AdvanceApprovals';
const AV_HEADS = ['Order No', 'Order Date', 'Customer', 'Phone', 'Received Amount', 'Received Date', 'ID', 'By', 'Note', 'Saved At', 'Bill Advance'];
function avSheet_() {
  let s = sh_(AV);
  if (!s) { s = SpreadsheetApp.getActive().insertSheet(AV); s.getRange(1, 1, 1, AV_HEADS.length).setValues([AV_HEADS]).setFontWeight('bold'); s.setFrozenRows(1); }
  return s;
}
function avRows_() {
  return rows_(AV, AV_HEADS.length).filter(x => String(x[0]).trim()).map(x => ({ no: String(x[0]).trim(), date: fd(x[1]), name: String(x[2] || ''), phone: String(x[3] || ''),
    amt: +x[4] || 0, recv: fd(x[5]), id: String(x[6]), note: String(x[8] || ''), adv: +x[10] || 0 }));
}
function advStart_() {   // first time: start of this month, so old bills do not flood the pending list
  let s = P('ADV_START'); if (!s) { s = fd(new Date()).slice(0, 8) + '01'; PropertiesService.getScriptProperties().setProperty('ADV_START', s); }
  return s;
}
function advCashRows_() {   // used by cashRows_(): one cash IN per approved advance, on the received date
  return avRows_().filter(x => x.amt > 0).map(x => ({ d: x.recv, io: 'IN', cat: 'Customer advance', amt: x.amt }));
}
function advPays_() {   // used by cash_(): "Recent payments received" shows one line per received date with that day's total advance
  const d = {};
  avRows_().filter(x => x.amt > 0).forEach(x => { const g = d[x.recv] = d[x.recv] || { amt: 0, n: 0 }; g.amt += x.amt; g.n++; });
  return Object.keys(d).map(k => ({ date: k, name: 'Total advance', amt: d[k].amt, kind: 'ADVANCE', note: d[k].n + (d[k].n > 1 ? ' orders' : ' order') }));
}
function advOrders_() {   // online bills that have an advance
  return rows_(DATA, 15).filter(x => String(x[0]).trim() && +x[14] > 0).map(x => ({ no: String(x[0]).trim(), date: fd(x[1]), name: String(x[2] || ''), phone: String(x[3] || ''), adv: +x[14], cod: +x[5] || 0 }));
}
function advList_() {   // Manager > Cash: pending (oldest first) and the last 30 approvals
  const ok = {}, ap = avRows_(), st = advStart_(); ap.forEach(x => ok[x.no] = 1);
  return { start: st, pending: advOrders_().filter(x => !ok[x.no] && x.date >= st).sort((a, c) => a.date < c.date ? -1 : a.date > c.date ? 1 : 0),
    approved: ap.slice(-30).reverse() };
}
function advApprove_(b) {
  const no = String(b.no || '').trim(), amt = +b.amount, recv = String(b.recv || fd(new Date())).trim();
  if (!no) throw new Error('Select an order'); if (!(amt > 0)) throw new Error('Enter the amount received');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(recv)) throw new Error('Select a valid received date');
  return locked_(() => {
    const o = advOrders_().filter(x => x.no === no)[0]; if (!o) throw new Error('Order ' + no + ' has no advance');
    if (avRows_().some(x => x.no === no)) throw new Error('Advance of order ' + no + ' is already approved');
    const s = avSheet_(), id = nextId_(AV, 'AV', 6), r = s.getLastRow() + 1;
    s.getRange(r, 1).setNumberFormat('@'); s.getRange(r, 2).setNumberFormat('yyyy-mm-dd'); s.getRange(r, 6).setNumberFormat('yyyy-mm-dd'); s.getRange(r, 4).setNumberFormat('@');
    s.getRange(r, 1, 1, AV_HEADS.length).setValues([[no, pd_(o.date), o.name, o.phone, amt, pd_(recv), id, 'Manager', String(b.note || ''), new Date(), o.adv]]);
    return { id: id, no: no, amount: amt, recv: recv };
  });
}
function advUndo_(b) {
  return locked_(() => { const v = rows_(AV, AV_HEADS.length), i = v.findIndex(x => String(x[6]) === String(b.id)); if (i < 0) throw new Error('Entry not found'); sh_(AV).deleteRow(i + 2); return { ok: 1 }; });
}
function advToday_(t) {   // CEO > Overview: advances on today's online bills, approved or pending
  const ok = {}; avRows_().forEach(x => ok[x.no] = x);
  const rows = advOrders_().filter(x => x.date === t).map(x => ({ no: x.no, name: x.name, adv: x.adv, ok: ok[x.no] ? 1 : 0, recv: ok[x.no] ? ok[x.no].amt : 0 }));
  const sm = f => rows.filter(f).reduce((s, x) => s + x.adv, 0);
  return { total: sm(() => 1), approved: sm(x => x.ok), pending: sm(x => !x.ok), n: rows.length, rows: rows };
}
