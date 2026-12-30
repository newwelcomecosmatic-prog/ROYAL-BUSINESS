/* ================= KHATA TABS KEPT UP TO DATE: "V-<vendor>" and "K-<party>" =================
 * Copy of the Apps Script file "VendorTabs.gs".
 * Every vendor (Vendors tab) gets a "V-" tab and every party (Parties tab) a "K-" tab: its old khata lines (never changed)
 * and, below them, the app's own bills and payments. App lines carry the bill / voucher number in column F ("App ref").
 * FullKhata.gs and PartyReport.gs do not read those lines back, so nothing is counted twice.
 * The app lines are always worked out again from the app's own tabs (Vendors + VendorBills + VendorPay, Parties + Bills +
 * Payments), so a deleted, cancelled or corrected entry also disappears or changes here.
 * Lines typed by hand without an App ref are never deleted.
 *
 * When it runs:
 *   - after a bill / payment / approval / new name in the app (only that vendor's or party's tab)
 *   - when one of the app's own tabs above is edited by hand in the sheet (onEdit)
 *   - every 15 minutes with autoTick, if anything changed (covers rows deleted by hand and everything else)
 *
 * Wiring in CORE.gs, doPost (one small edit):
 *     return respond_(b, A[b.a]);   ->   const res = respond_(b, A[b.a]); vtAfter_(b); return res;
 * Wiring in POSTEX.gs, autoTick (one small edit, before the CacheService line):
 *     try { vtSyncAll_(false); } catch (e) { Logger.log(e.message); }
 */
const VT_ONE = { vendorBill: ['V', 'vendor'], delVendorBill: ['V', 'vendor'], vendorPay: ['V', 'vendor'], addVendor: ['V', 'name'],
  partyBill: ['K', 'party'], receive: ['K', 'name'], addParty: ['K', 'name'] };   // action -> kind of tab, input that holds the name
const VT_BILL = ['approveBill', 'rejectBill', 'cancelBill'];   // these send only the bill number
// One entry per kind: V = vendor, K = party. src = the app's own tabs the khata is worked out from; rows = the full khata, oldest first
const VT_KIND = {
  V: { tab: 'Vendors', who: 'Vendor', sig: 'VT_SIG', head: ['Date', 'Detail', 'Paid', 'Purchases', 'Payable', 'App ref'], src: () => [rows_(VD, 2), rows_(VB, 8), rows_(VP, 7)], rows: n => vFull_(n) },
  K: { tab: 'Parties', who: 'Party', sig: 'KT_SIG', head: ['Date', 'Detail', 'Debit (Sale)', 'Credit (Paid)', 'Balance', 'App ref'], src: () => [rows_(PT, 2), rows_(BL, 6), rows_(PY, 8)], rows: n => partyReport_({ name: n, kind: 'khata' }).rows }
};
// The entry is already saved when this runs, so a problem here must never show as a failed save: autoTick tries again.
function vtAfter_(b) {
  try {
    const o = VT_ONE[b.a];
    if (o) vtRun_(o[0], [b[o[1]]]);
    else if (VT_BILL.indexOf(b.a) >= 0) { const x = rows_(BL, 3).filter(r => String(r[0]) === String(b.id))[0]; if (x) vtRun_('K', [x[2]]); }
    else if (b.a === 'batchBill') vtSyncKind_('V', false);
  } catch (e) { Logger.log('Khata tabs: ' + e.message); }
}
function onEdit(e) {
  try { const n = e && e.range ? e.range.getSheet().getName() : ''; if ([VD, VB, VP].indexOf(n) >= 0) vtSyncKind_('V', false); else if ([PT, BL, PY].indexOf(n) >= 0) vtSyncKind_('K', false); }
  catch (x) { Logger.log('Khata tabs: ' + x.message); }
}
function vendorTabsNow() { const r = vtSyncAll_(true); say_('Khata tabs checked: ' + r.done + (r.failed.length ? '\nFAILED:\n' + r.failed.join('\n') : ' OK')); }   // run by hand from the editor
function vtSyncAll_(force) { const v = vtSyncKind_('V', force), k = vtSyncKind_('K', force); return { done: v.done + k.done, failed: v.failed.concat(k.failed) }; }
function vtSyncKind_(kind, force) {   // every vendor or party, only when an entry changed since the last full run
  const K = VT_KIND[kind], src = JSON.stringify(K.src());
  const sig = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, src, Utilities.Charset.UTF_8));
  if (!force && P(K.sig) === sig) return { done: 0, failed: [] };
  const r = vtRun_(kind, names_(K.tab)); if (!r.failed.length) PropertiesService.getScriptProperties().setProperty(K.sig, sig);
  return r;
}
function vtRun_(kind, names) {
  return locked_(() => {
    const ss = SpreadsheetApp.getActive(), act = ss.getActiveSheet(), failed = []; let done = 0, made = false;
    MEMO_ = {};   // the app's own tabs are read once for all names
    try {
      const real = names_(VT_KIND[kind].tab);
      names.forEach(n => { const v = real.filter(x => eq_(x, n))[0]; if (!v || failed.some(f => /timed out/i.test(f))) return;   // Google is too slow now: the next autoTick carries on
        try { if (vtTab_(ss, kind, v)) made = true; SpreadsheetApp.flush(); done++; } catch (e) { failed.push(v + ': ' + e.message); Logger.log(kind + '- tab ' + v + ': ' + e.message); } });
    } finally { MEMO_ = null; }
    if (made && act) ss.setActiveSheet(act);   // a new tab must not move the person away from the tab they are working in
    return { done: done, failed: failed };
  });
}
function vtRef_(e) { if (e.id) return String(e.id); if (!e.d) return 'OPENING'; const m = String(e.t).match(/^Payment (?:made|received) (\S+)/); return m ? m[1] : 'APP'; }
function vtTab_(ss, kind, name) {   // returns true when a new tab was made
  const K = VT_KIND[kind], tab = kind + '-' + name;
  let s = ss.getSheets().filter(x => norm_(x.getName()) === norm_(tab))[0], made = false;
  if (!s) { s = ss.insertSheet(tab, ss.getSheets().length); SpreadsheetApp.flush(); made = true; }   // adding a tab is slow in this big workbook: finish it first
  if (String(s.getRange(1, 6).getValue()) !== K.head[5]) {
    s.getRange(1, 1, 1, 6).setValues([K.head]).setFontWeight('bold').setBackground('#0B1F3A').setFontColor('#E2C15A');
    s.setFrozenRows(1); s.setColumnWidth(2, 308); s.getRange(1, 7).setValue(K.who + ': ' + name).setFontWeight('bold');
    s.getRange(1, 6).setNote('Lines with an App ref are written by the app and update by themselves. Add or correct entries in the app, not here.');
  }
  const want = K.rows(name).filter(e => !e.old).map(e => [mrDay_(e.d), e.t, e.dr, e.cr, e.bal, vtRef_(e)]);
  const l = s.getLastRow(), have = l > 1 ? s.getRange(2, 1, l - 1, 6).getValues() : [], at = [];   // at = rows that hold app lines
  have.forEach((x, i) => { if (String(x[5]).trim()) at.push(i + 2); });
  const cur = at.map(r => { const x = have[r - 2]; return [fd(x[0]), String(x[1]), +x[2] || 0, +x[3] || 0, +x[4] || 0, String(x[5])]; });
  if (JSON.stringify(cur) === JSON.stringify(want)) return made;
  const out = want.map(x => [x[0] ? pd_(x[0]) : ''].concat(x.slice(1)));   // worked out before any row is added or deleted
  while (at.length > want.length) s.deleteRow(at.pop());
  const add = want.length - at.length;
  if (add > 0) { const a = at.length ? at[at.length - 1] : Math.max(l, 1); s.insertRowsAfter(a, add); for (let i = 1; i <= add; i++) at.push(a + i); }
  for (let i = 0; i < at.length;) {   // write each unbroken block of rows in one go
    let n = 1; while (i + n < at.length && at[i + n] === at[i] + n) n++;
    const g = s.getRange(at[i], 1, n, 6);
    g.setFontWeight('normal').setFontColor('#000000').setBackground(null);
    s.getRange(at[i], 1, n, 1).setNumberFormat('yyyy-mm-dd'); s.getRange(at[i], 3, n, 3).setNumberFormat('General'); s.getRange(at[i], 6, n, 1).setNumberFormat('@').setFontColor('#888888');
    g.setValues(out.slice(i, i + n)); i += n;
  }
  return made;
}
