/* ================= RIDER PENDING REPORTS FOR THE CEO (CEO > Overview) =================
 * Copy of the Apps Script file "RiderCeo.gs".
 * The CEO sees the rider's day reports that the manager has NOT approved yet, opens the full report and
 * presses "Receive" when the rider gives him the cash. That is only a note: it does NOT go into Cash flow.
 * The manager still gives the final approval on the Rider page (riderCashIn_ in Rider.gs, tab "RiderCash"),
 * and only that approval adds the cash to Cash flow. Once the manager approves, the report leaves the CEO list.
 * New tab "RiderCashCeo" is created on the first CEO receive.
 *
 * Wiring in CORE.gs (small edits):
 *   1. doPost action map, after "riderCashDel: ...":
 *        ceoRiderPending: () => ceoRiderPending_(b), ceoRiderRecv: () => ceoRiderRecv_(b), ceoRiderList: () => ceoRiderList_(),
 *   2. ALLOW.ceo: add 'ceoRiderPending', 'ceoRiderRecv'
 *   3. CACHED: add 'ceoRiderPending', 'ceoRiderList' (kept 60 s, dropped at once after any save)
 */
const RCC = 'RiderCashCeo';
const RCC_HEADS = ['Report Date', 'Received Date', 'Amount', 'Report Cash', 'Note', 'ID', 'Saved At'];
function rccRows_() {
  return rows_(RCC, RCC_HEADS.length).filter(x => x[0]).map(x => ({ report: fd(x[0]), recv: fd(x[1]), amt: +x[2] || 0, expected: +x[3] || 0, note: String(x[4] || ''), id: String(x[5]) }));
}
function ceoRiderList_() { return { rows: rccRows_() }; }   // used by the manager's Rider page: "CEO received" badge
// Last b.days days (default 10, max 31): rider reports with delivered parcels or cash, not yet approved by the manager.
function ceoRiderPending_(b) {
  const days = Math.min(Math.max(+(b && b.days) || 10, 1), 31), done = {}, ceo = {}, now = new Date(), out = [];
  riderCash_().rows.forEach(x => done[x.report] = 1);
  rccRows_().forEach(x => ceo[x.report] = x);
  // Customer D.C (what the customer pays in the bill) per order no, from the Data tab "D.C" column. Shown next to the rider D.C.
  // The column is found by its header (so an extra column in the live sheet does not break it) and order numbers are
  // matched by their digits only ("#9414", "9414" and 9414 are the same order).
  const cdc = {}, ds = sh_(DATA), w = ds ? ds.getLastColumn() : 0;
  if (w) {
    const h = ds.getRange(1, 1, 1, w).getValues()[0].map(x => norm_(x).replace(/[^A-Z]/g, ''));
    let cn = h.indexOf('DC'), co = h.indexOf('ORDERNO'); if (cn < 0) cn = 13; if (co < 0) co = 0;
    rows_(DATA, Math.max(cn, co) + 1).forEach(x => { const n = dig_(x[co]); if (n && x[cn] !== '' && x[cn] != null) cdc[n] = +x[cn] || 0; });
  }
  for (let i = 0; i < days; i++) {
    const d = fd(new Date(now.getTime() - i * 864e5)); if (done[d]) continue;
    let r; try { r = riderReport_(d); } catch (e) { continue; }
    const t = r.totals || {}; if (!(+t.delivered || +t.cash)) continue;
    out.push({ date: d, today: i === 0, totals: t, ceo: ceo[d] || null,
      rows: (r.rows || []).map(x => ({ no: x.no, name: x.name, cod: +x.cod || 0, dc: +x.dc || 0, cdc: cdc[dig_(x.no)] != null ? cdc[dig_(x.no)] : '', online: +x.online || 0, status: x.status, remarks: x.remarks || '' })) });
  }
  return { rows: out };
}
function ceoRiderRecv_(b) {
  const rep = rcDate_(b.date), recv = rcDate_(b.recv || fd(new Date())), amt = +b.amount;
  if (!(amt > 0)) throw new Error('Enter the amount received');
  if (recv < rep) throw new Error('Receiving date cannot be before the report date');
  return locked_(() => {
    if (riderCash_().rows.some(x => x.report === rep)) throw new Error('Manager has already approved the report of ' + rep + '.');
    if (rccRows_().some(x => x.report === rep)) throw new Error('Report of ' + rep + ' is already marked received.');
    let s = sh_(RCC);
    if (!s) { s = SpreadsheetApp.getActive().insertSheet(RCC); s.getRange(1, 1, 1, RCC_HEADS.length).setValues([RCC_HEADS]).setFontWeight('bold'); s.setFrozenRows(1); }
    const id = nextId_(RCC, 'RCC', 5), r = s.getLastRow() + 1;
    s.getRange(r, 1, 1, 2).setNumberFormat('yyyy-mm-dd');
    s.getRange(r, 1, 1, RCC_HEADS.length).setValues([[pd_(rep), pd_(recv), amt, +b.expected || 0, String(b.note || ''), id, new Date()]]);
    return { id: id, report: rep, recv: recv, amount: amt };
  });
}
