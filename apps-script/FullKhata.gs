/* ================= FULL KHATA (CEO > Parties / Vendors / Reports, Manager > Reports) =================
 * Copy of the Apps Script file "FullKhata.gs". It only READS the sheet.
 * A party's or vendor's khata = the old khata tab copied from ROYAL STOCK + the app's own entries.
 *   Party : "K-<party>"  (Date | Detail | Debit (Sale) | Credit (Paid) | Balance)  -> uses partyReport_ (PartyReport.gs)
 *   Vendor: "V-<vendor>" (Date | Detail | Paid | Purchases | Payable | App ref)
 *           Lines with an "App ref" are written by VendorTabs.gs from the app's own entries, so they are NOT read back here.
 *
 * Wiring in CEO.gs, report_(b) (one small edit):
 *     const led = party ? pLedger_(name) : vLedger_(name)   ->   const led = party ? pFull_(name) : vFull_(name)
 *
 * Both return the same rows as pLedger_ / vLedger_: [{d, t, dr, cr, bal, id}] oldest first (vFull_ adds old: 1 on old lines).
 * Old lines end with " (old khata)". With no old tab, the app ledger is returned unchanged.
 */
function pFull_(name) {
  return partyReport_({ name: name, kind: 'khata' }).rows.map(e => ({ d: e.d, t: e.t, dr: e.dr, cr: e.cr, bal: e.bal, id: e.id }));
}
// Vendor: dr = paid, cr = bill/purchase, bal = payable (same as vLedger_).
// The vendor's app Opening was set so the app balance equals the old tab's last balance, so the app's
// "Opening payable" line is replaced by the old lines. Some app bills/payments were entered before the import
// and are already in the old tab (same amount, date within 2 days): those are skipped so nothing is counted twice.
function vFull_(name) {
  const app = vLedger_(name), ss = SpreadsheetApp.getActive();
  const s = ss.getSheets().filter(x => norm_(x.getName()) === norm_('V-' + String(name).trim()))[0], l = s ? s.getLastRow() : 0;
  const all = l > 1 ? s.getRange(2, 1, l - 1, 6).getValues() : [], cut = all.findIndex(x => String(x[5]).trim());   // old khata = the lines above the first app line
  const old = (cut < 0 ? all : all.slice(0, cut)).filter(x => String(x[1] || '').trim() || +x[2] || +x[3]);
  if (!old.length) return app;
  const day = v => { if (v instanceof Date) return fd(v); const t = String(v || '').trim(), m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : t.slice(0, 10); };
  const ms = d => d ? new Date(d + 'T00:00:00Z').getTime() : NaN;
  const ev = [], used = {}; let bal = 0, last = '';
  // The old tab's own Payable column is used as the balance (e.g. "Payment (no bill)" lines did not change it there).
  old.forEach(x => { const d = day(x[0]), dr = +x[2] || 0, cr = +x[3] || 0, pb = x[4];
    bal = pb !== '' && pb !== null && !isNaN(+pb) ? +pb : bal + cr - dr; if (d > last) last = d;
    ev.push({ d: d, t: String(x[1] || '').trim() + ' (old khata)', dr: dr, cr: cr, bal: bal, old: 1 }); });
  app.forEach(e => {
    if (!e.d) return;   // app "Opening payable": the old lines replace it
    if (e.d <= last) {  // entered in the app before the import: skip if the old khata already has it
      const i = ev.findIndex((o, k) => !used[k] && o.dr === e.dr && o.cr === e.cr && Math.abs(ms(o.d) - ms(e.d)) <= 2 * 864e5);
      if (i >= 0) { used[i] = 1; return; }
    }
    bal = Math.round((bal + e.cr - e.dr) * 100) / 100; ev.push({ d: e.d, t: e.t, dr: e.dr, cr: e.cr, bal: bal, id: e.id });
  });
  return ev;
}
