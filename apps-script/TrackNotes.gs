/* ================= ORDER TRACKING APP: OUT-TODAY LIST, REMARKS, RETURNS LIST =================
 * Copy of the Apps Script file "TrackNotes.gs" (new file in the Apps Script project).
 *
 * 1. Out for delivery stays for the day: every order seen as "Out for delivery" is written to a tab "OutLog" with
 *    today's date. The app's Out list shows all of today's orders from that tab (with their latest status), so a parcel
 *    does not disappear when PostEx changes it to Delivered / Attempted / Returned. Next day the list starts fresh.
 * 2. Remarks: anyone can add a remark on an order. Saved in a tab "Remarks" with the name of the person who wrote it.
 *    Everybody sees every remark when the order is opened. A person can delete only their own remark.
 * 3. Returns list: every order whose status has "return" in it. The day it is first seen as returned is kept in a tab
 *    "ReturnDates" (for older ones: the LAST SYNCED time of the row). The list is sorted by that return date (newest on
 *    top) and keeps a parcel for RT_DAYS days after it. Reasons are saved in a tab "ReturnReasons" (order, reason, by,
 *    time); a parcel with a reason stays in the list (in another colour) and the reason shows on the order for everyone.
 *    Admins can ask for any return-date range (retRange) to make a PDF.
 *
 * Wiring (small edits):
 *   1. CORE.gs, doPost action map (next to trackAll):
 *        trackExtra: () => trackExtra_(), retRange: () => retRange_(b, user), remarkAdd: () => remarkAdd_(b, user), remarkDel: () => remarkDel_(b, user), retReason: () => retReason_(b, user),
 *   2. CORE.gs, ALLOW: add 'trackExtra', 'retRange', 'remarkAdd', 'remarkDel', 'retReason' to the track list.
 *   3. CORE.gs, READS: add 'trackExtra' and 'retRange'. Do NOT add it to CACHED (the lists must be live).
 *   4. CORE.gs, autoTick(): after the PostEx sync line add   try { outLog_(); retLog_(); } catch (e) {}
 *      so a parcel that goes out and comes back between two app opens is still caught.
 *   5. Deploy > Manage deployments > Edit > New version > Deploy.
 * Until this is wired, the app works as before (no remarks, no Returns list).
 */
const OL = 'OutLog', RM = 'Remarks', RR = 'ReturnReasons', RD = 'ReturnDates', RT_DAYS = 30;
const TN_HEADS = { OutLog: ['Date', 'Order No'], ReturnDates: ['Order No', 'Return Date'], Remarks: ['ID', 'Time', 'Order No', 'By', 'Remark'], ReturnReasons: ['Order No', 'Reason', 'By', 'Time'] };
const OFD = /out\s*for\s*delivery/i, RET = /return/i;
function tnSheet_(n) {
  let s = sh_(n);
  if (!s) {   // two requests at the same moment can both try to make the tab: then use the one that won
    try { s = SpreadsheetApp.getActive().insertSheet(n); s.getRange(1, 1, 1, TN_HEADS[n].length).setValues([TN_HEADS[n]]).setFontWeight('bold'); s.setFrozenRows(1); }
    catch (e) { s = SpreadsheetApp.getActive().getSheetByName(n); if (!s) throw e; }
  }
  return s;
}
const tnRows_ = n => { tnSheet_(n); return rows_(n, TN_HEADS[n].length); };
const tnDate_ = v => v instanceof Date ? fd(v) : String(v || '').trim();
const tnRow_ = x => { const o = mapRow_(x), p = pxOf_(x); if (p && p.last) o.px = p; return o; };
const tnWho_ = user => String((user && user.name) || 'Manager').trim();   // the logged-in name (checked by userAuth_ in doPost)

// writes today's out-for-delivery orders to OutLog (once per order per day); drops entries older than 7 days
function outLog_(data) {
  const v = data || rows_(DATA, 20), t = fd(new Date());
  const now = v.filter(x => x[0] && x[16] !== 'RIDER' && (OFD.test(String(x[6])) || OFD.test(String((pxOf_(x) || {}).last || '')))).map(x => String(x[0]));
  if (!now.length) return now;
  locked_(() => {
    const s = tnSheet_(OL), old = tnRows_(OL), have = {}, cut = fd(new Date(Date.now() - 7 * 864e5));
    old.forEach(x => { if (tnDate_(x[0]) === t) have[String(x[1])] = 1; });
    const add = now.filter(n => !have[n]).map(n => [t, n]);
    if (add.length) s.getRange(s.getLastRow() + 1, 1, add.length, 2).setValues(add);
    if (old.length > 300 && old.some(x => tnDate_(x[0]) < cut)) {   // keep the tab small
      const keep = tnRows_(OL).filter(x => tnDate_(x[0]) >= cut);
      s.getRange(2, 1, s.getLastRow() - 1, 2).clearContent(); if (keep.length) s.getRange(2, 1, keep.length, 2).setValues(keep);
    }
  });
  return now;
}

// first day each order is seen with a "return" status; older ones get the LAST SYNCED time of the row (when PostEx last
// changed it). Returns the full map order -> 'yyyy-MM-dd' (read-only requests reuse the first read of a tab, so the new
// ones are added to the map by hand).
function retLog_(data) {
  const v = data || rows_(DATA, 20), t = fd(new Date()), cut = fd(new Date(Date.now() - 150 * 864e5)), m = {};
  tnRows_(RD).forEach(x => { if (x[0]) m[String(x[0])] = tnDate_(x[1]); });
  const add = v.filter(x => x[0] && RET.test(String(x[6])) && !m[String(x[0])] && fd(x[1]) >= cut).map(x => [+x[0], x[8] instanceof Date ? fd(x[8]) : t]);
  if (add.length) locked_(() => { const s = tnSheet_(RD); s.getRange(s.getLastRow() + 1, 1, add.length, 2).setValues(add); });
  add.forEach(a => m[String(a[0])] = a[1]);
  return m;
}
function retRows_(v, from, to) {   // returned orders whose return date is in [from, to], newest return first
  const rd = retLog_(v), out = [];
  v.forEach(x => { const n = String(x[0]), d = rd[n]; if (d && RET.test(String(x[6])) && d >= from && d <= to) out.push([d, x]); });
  return out.sort((a, b) => a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : b[1][0] - a[1][0]).map(a => Object.assign(tnRow_(a[1]), { rd: a[0] }));
}
function retRange_(b, user) {   // admin only: any return-date range, for the PDF
  if (user && !user.admin) throw new Error('Only an admin can make a date-wise returns report.');
  const ok = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  const from = ok(b.from) ? b.from : '0000', to = ok(b.to) ? b.to : '9999';
  return { rows: retRows_(rows_(DATA, 20).filter(x => x[0]), from, to), from: b.from || '', to: b.to || '' };
}
function trackExtra_() {
  const v = rows_(DATA, 20).filter(x => x[0]), t = fd(new Date()), cut = fd(new Date(Date.now() - RT_DAYS * 864e5));
  let now = []; try { now = outLog_(v); } catch (e) {}
  const outSet = {}; now.forEach(n => outSet[n] = 1);   // read-only requests reuse the first read of a tab, so add today's new ones by hand
  tnRows_(OL).forEach(x => { if (tnDate_(x[0]) === t) outSet[String(x[1])] = 1; });
  const rm = {}; tnRows_(RM).forEach(x => { if (!x[2] || !String(x[4]).trim()) return; const k = String(x[2]); (rm[k] = rm[k] || []).push({ id: String(x[0]), by: String(x[3]), note: String(x[4]), at: x[1] instanceof Date ? Utilities.formatDate(x[1], TZ, 'dd MMM, h:mm a') : String(x[1]) }); });
  const rr = {}; tnRows_(RR).forEach(x => { if (x[0] && String(x[1]).trim()) rr[String(x[0])] = { r: String(x[1]), by: String(x[2]), at: x[3] instanceof Date ? Utilities.formatDate(x[3], TZ, 'dd MMM, h:mm a') : String(x[3]) }; });
  const out = [];
  v.sort((a, b) => b[0] - a[0]).forEach(x => { if (outSet[String(x[0])]) out.push(tnRow_(x)); });
  let ret = []; try { ret = retRows_(v, cut, '9999'); } catch (e) {}   // with and without a reason; the app colours them
  return { t: Date.now(), today: t, out: out, ret: ret, rm: rm, rr: rr, rtDays: RT_DAYS };
}

function remarkAdd_(b, user) {
  const by = tnWho_(user), no = dig_(b.order), note = String(b.note || '').trim().slice(0, 500);
  if (!no) throw new Error('Order number missing'); if (!note) throw new Error('Please write the remark.');
  locked_(() => { const s = tnSheet_(RM), r = s.getLastRow() + 1; s.getRange(r, 1).setNumberFormat('@'); s.getRange(r, 1, 1, 5).setValues([[String(Date.now()), new Date(), +no, by, note]]); });
  return trackExtra_();
}
function remarkDel_(b, user) {
  const by = tnWho_(user), id = String(b.id || '');
  locked_(() => {
    const s = tnSheet_(RM), v = tnRows_(RM), i = v.findIndex(x => String(x[0]) === id);
    if (i < 0) throw new Error('Remark not found (maybe already deleted).');
    if (String(v[i][3]).trim().toLowerCase() !== by.toLowerCase()) throw new Error('Only ' + v[i][3] + ' can delete this remark.');
    s.deleteRow(i + 2);
  });
  return trackExtra_();
}
function retReason_(b, user) {
  const by = tnWho_(user), no = dig_(b.order), r = String(b.reason || '').trim().slice(0, 500);
  if (!no) throw new Error('Order number missing'); if (!r) throw new Error('Please write the return reason.');
  locked_(() => {
    const s = tnSheet_(RR), v = tnRows_(RR), i = v.findIndex(x => dig_(x[0]) === no), row = [+no, r, by, new Date()];
    if (i >= 0) s.getRange(i + 2, 1, 1, 4).setValues([row]); else s.getRange(s.getLastRow() + 1, 1, 1, 4).setValues([row]);
  });
  return trackExtra_();
}
