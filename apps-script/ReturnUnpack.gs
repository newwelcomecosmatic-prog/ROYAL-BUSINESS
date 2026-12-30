/* ================= UNPACKED RETURNS: LIST, 20-DAY REMINDER AND DATE-WISE REPORT =================
 * Copy of the Apps Script file "ReturnUnpack.gs" (new file in the Apps Script project). It only reads the sheet, except
 * unCancel_ / unDone_ (status of a scanned Unbooked parcel, and of an approved one), unSheet_ (the "UNPACKED" column of the Data tab) and unpackOld_ / unpackUndo_ (lines in ReturnLog).
 *
 * A returned parcel is "unpacked" when its scan (Return app) is approved by the manager, or when the manager presses
 * "Received in warehouse". Written-off parcels are closed: they are neither unpacked nor pending.
 * A parcel is "not unpacked" when UN_DAYS days have passed since its return date and it is still not unpacked. It then
 * stays in the Returns list of the tracking app and in the Return app until it is unpacked or written off. Returns that
 * the old system had already added to stock are left out (the manager has them in his own list), and so are orders
 * without items (they cannot be scanned).
 *
 * Cancelled orders whose stock went out and has not come back are in the Return app's "Not unpacked" list from the first
 * day (their goods never travelled). An "Unbooked" parcel that is scanned as a return becomes "Cancelled" (unCancel_).
 * When the manager approves a scan, an order that is still open (Booked, Self, Pending ...) becomes "Cancelled" too (unDone_).
 *
 * Parcels unpacked before this system was used: the manager marks them "UNPACKED (stock not added)" (unpackOld_, a line in
 * ReturnLog). They count as unpacked everywhere, Moves (stock) is never touched, and they cannot be scanned any more.
 *
 * Wiring in CORE.gs (small edits):
 *   1. next to "A.trackExtra = ...":  A.retUnpack = () => retUnpack_(); A.unReport = () => unReport_(b);
 *      A.unpackOld = () => unpackOld_(b); A.unpackUndo = () => unpackUndo_(b);      (manager PIN only, not in READS)
 *   2. ALLOW.track: add 'retUnpack'      (unReport is for the manager PIN only)
 *   3. READS: add 'retUnpack', 'unReport'. Do NOT add them to CACHED.
 *   4. FINAL and RETURNED: cancel+ed -> cancel(l*ed)?   so that "CANCEL" counts as cancelled (same in custStats_, Track.gs,
 *      and riderSet_, Rider.gs)
 * Wiring in RETURNS.gs:
 *   retLookup_: warn: unWarn_(st) || (RETURNED.test(st) ? ...)
 *   retSubmit_: String(b.note || '').slice(0, 300) -> unNote_(b.note, look.order.status);
 *               after setValues(rows):  unCancel_(look.order);
 * "UNPACKED" column in the Data tab (unSheet_):
 *   CORE.gs, doPost:      vtAfter_(b); return res;   ->   vtAfter_(b); unAfter_(b); return res;
 *   POSTEX.gs, autoTick:  before the CacheService line   try { unSheet_(); } catch (e) { Logger.log(e.message); }
 * TrackNotes.gs (retRows_, trackExtra_) uses unState_ from this file, so add this file first.
 */
const UN_DAYS = 20, UNBOOKED = /^un-?booked$/i, CANCELLED = /^(cancel(l*ed)?|cancal)$/i;
const unAge_ = (d, today) => Math.round((Date.parse(today) - Date.parse(d)) / 864e5);   // both 'yyyy-MM-dd'

// One pass over ReturnScans, ReturnLog and Moves.
//   un[no] = { at, by, u, d, m, items: [{ p, sent, u, d, m, shop }] }   unpacked parcels (o: 1 = marked by unpackOld_, no items)
//   wait[no] = scanned, waiting for the manager    off[no] = date written off / never received    can[no] = can be scanned
function unState_() {
  const un = {}, wait = {}, off = {}, out = {}, inn = {}, old = {}, can = {};
  const add = (o, i) => { o.items.push(i); o.u += i.u; o.d += i.d; o.m += i.m; };
  rows_(RS, 15).forEach(r => {
    const no = +r[2]; if (!no) return;
    if (r[10] === 'PENDING APPROVAL') wait[no] = 1;
    if (r[10] !== 'APPROVED') return;
    add(un[no] = un[no] || { at: fd(r[12] || r[1]), by: String(r[9]), u: 0, d: 0, m: 0, items: [] },
      { p: String(r[4]).trim(), sent: +r[5] || 0, u: +r[6] || 0, d: +r[7] || 0, m: +r[8] || 0, shop: r[14] === 'Y' });
  });
  rows_(MV, 6).forEach(x => {
    const no = +x[1]; if (!no) return; const k = norm_(x[2]), q = +x[3] || 0;
    if (x[4] === 'OUT') { const o = out[no] = out[no] || {}; (o[k] = o[k] || { p: String(x[2]).trim(), q: 0 }).q += q; }
    else if (x[4] === 'IN') { if (String(x[5]) === 'Returned') old[no] = 1; if (String(x[5]) === 'Return received') { const o = inn[no] = inn[no] || {}; o[k] = (o[k] || 0) + q; } }
  });
  rows_(RL, 5).forEach(r => {
    const no = +r[1], t = String(r[2]); if (!no) return;
    if (/^RECEIVED/.test(t) && !un[no]) {   // manager's "Received in warehouse": what did not come back counts as missing
      const o = un[no] = { at: fd(r[0]), by: String(r[3] || 'Manager'), u: 0, d: 0, m: 0, items: [] }, got = inn[no] || {};
      Object.keys(out[no] || {}).forEach(k => { const s = out[no][k], g = got[k] || 0; add(o, { p: s.p, sent: s.q, u: g, d: 0, m: Math.max(s.q - g, 0), shop: false }); });
    } else if (/^UNPACKED/.test(t)) { if (!un[no]) un[no] = { at: fd(r[0]), by: String(r[3] || 'Manager'), u: 0, d: 0, m: 0, items: [], o: 1 }; }
    else if (/^WRITTEN OFF|NEVER RECEIVED/.test(t)) off[no] = fd(r[0]);
  });
  Object.keys(out).forEach(no => { if (!old[no]) can[no] = 1; });
  return { un: un, wait: wait, off: off, can: can };
}
// adds to a returned row (it has x.no and the return date x.rd): x.un = unpacked, x.wt = scan waits for approval, x.od = days not unpacked,
// x.wo = written off
function unMark_(x, s, today) {
  const u = s.un[x.no]; if (u) { x.un = { at: u.at, by: u.by, u: u.u, d: u.d, m: u.m }; if (u.o) x.un.o = 1; return x; }
  if (s.off[x.no]) { x.wo = s.off[x.no]; return x; }
  if (s.wait[x.no]) x.wt = 1;
  const n = unAge_(x.rd, today); if (n >= UN_DAYS && (s.can[x.no] || x.wt)) x.od = n;
  return x;
}

// Unbooked parcel scanned in the Return app: a warning before, a note for the manager, and the new status (call inside locked_)
const unWarn_ = st => UNBOOKED.test(st) ? 'This order is "Unbooked". When you send this scan, its status will change to Cancelled.' : '';
const unNote_ = (note, st) => ((UNBOOKED.test(st) ? '[Unbooked, now Cancelled] ' : '') + String(note || '')).trim().slice(0, 300);
function unCancel_(order) {
  if (!UNBOOKED.test(order.status)) return;
  const i = rows_(DATA, 7).findIndex(x => +x[0] === +order.no && UNBOOKED.test(String(x[6]).trim())); if (i < 0) return;
  sh_(DATA).getRange(i + 2, 7).setValue('Cancelled'); sh_(DATA).getRange(i + 2, 9).setValue(new Date());
}

// Data tab, column "UNPACKED" (made after the last column on the first run): "Unpacked" beside every order that is unpacked, else empty.
// It is worked out again by order number after each approval and every 15 minutes, so sorting or deleting rows cannot leave it wrong.
function unSheet_() {
  return locked_(() => {
    const s = sh_(DATA), l = s.getLastRow(), w = s.getLastColumn(); if (l < 2) return 0;
    let c = s.getRange(1, 1, 1, w).getValues()[0].map(x => norm_(x)).indexOf('UNPACKED') + 1;
    if (!c) {
      c = Math.max(w, HEADS[DATA].length) + 1; ensureCols_(s, c); s.getRange(1, c).setValue('UNPACKED').setFontWeight('bold');
      try { unFilter_(s, c); } catch (e) { Logger.log('Data filter: ' + e.message); }
    }
    const un = unState_().un, no = s.getRange(2, 1, l - 1, 1).getValues(), R = s.getRange(2, c, l - 1, 1), cur = R.getValues();
    const want = no.map(x => [+x[0] && un[+x[0]] ? 'Unpacked' : '']), n = want.filter((x, i) => x[0] !== String(cur[i][0])).length;
    if (n) R.setValues(want);
    return n;
  });
}
function unFilter_(s, c) {   // the filter on the Data tab ends one column before: make it one wider, with the same conditions, so its sort moves this column too
  const f = s.getFilter(), r = f && f.getRange(); if (!r || r.getLastColumn() !== c - 1) return;
  const top = r.getRow(), a = r.getColumn(), rows = r.getNumRows(), cr = []; for (let i = a; i < c; i++) cr.push([i, f.getColumnFilterCriteria(i)]);
  f.remove(); const nf = s.getRange(top, a, rows, c - a + 1).createFilter();
  cr.forEach(x => { if (x[1]) nf.setColumnFilterCriteria(x[0], x[1]); });
}
// Approved scan: the parcel is back, so an order that is still open becomes "Cancelled". Delivered and Returned stay, and so does any
// PostEx status with "return" in it: PostEx turns that one into Returned, and the returns list and reports need it.
function unDone_(scan) {
  return locked_(() => {
    const r = rows_(RS, 15).find(x => x[0] === scan && x[10] === 'APPROVED'); return r ? unClose_(+r[2]) : 0;
  });
}
function unClose_(no) {   // call inside locked_
  const i = rows_(DATA, 7).findIndex(x => +x[0] === no); if (i < 0) return 0;
  const c = sh_(DATA).getRange(i + 2, 7), st = String(c.getValue()).trim(); if (FINAL.test(st) || /return/i.test(st)) return 0;
  c.setValue('Cancelled'); sh_(DATA).getRange(i + 2, 9).setValue(new Date());
  return 1;
}

// Manager app: parcels that were unpacked before (their products are in the stock count already). b.orders = order or tracking numbers.
// b.check = only look: returns what would be marked. Else one ReturnLog line per parcel. Stock (Moves) is not touched.
function unpackOld_(b) {
  const list = (Array.isArray(b.orders) ? b.orders : []).map(x => dig_(x)).filter(x => x); if (!list.length) throw new Error('Enter an order number');
  return locked_(() => {
    const v = rows_(DATA, 20).filter(x => x[0]), s = unState_(), ok = [], skipped = [], seen = {};
    list.forEach(c => {
      const x = v.find(r => dig_(r[0]) === c) || v.find(r => dig_(r[7]) === c); if (!x) { skipped.push(c + ': order not found'); return; }
      const no = +x[0], st = String(x[6]).trim(); if (seen[no]) return; seen[no] = 1;
      const why = s.un[no] ? 'already unpacked' : s.wait[no] ? 'scanned, waiting for your approval. Reject that scan first' : s.off[no] ? 'already written off' : /^delivered$/i.test(st) ? 'its status is Delivered' : '';
      if (why) skipped.push('#' + no + ': ' + why); else ok.push({ no: no, name: x[2], city: x[4], status: st });
    });
    if (!b.check && ok.length) {
      const now = new Date(), l = sh_(RL);
      l.getRange(l.getLastRow() + 1, 1, ok.length, 5).setValues(ok.map(o => [now, o.no, 'UNPACKED (stock not added)', 'Manager', 'Unpacked earlier. Status was ' + (o.status || 'empty')]));
      ok.forEach(o => unClose_(o.no));
    }
    return { ok: ok, skipped: skipped };
  });
}
function unpackUndo_(b) {   // marked by mistake: takes only that ReturnLog line away, so the parcel can be scanned again
  return locked_(() => {
    const v = rows_(RL, 5); let n = 0;
    for (let i = v.length - 1; i >= 0; i--) if (+v[i][1] === +b.no && /^UNPACKED/.test(String(v[i][2]))) { sh_(RL).deleteRow(i + 2); n++; }
    if (!n) throw new Error('Order ' + b.no + ' is not in this list'); return { ok: 1 };
  });
}
function unAfter_(b) {   // the approval is already saved: a problem here must not show as a failed save, the 15-minute run tries again
  if (b.a === 'retApprove') try { unDone_(b.scan); } catch (e) { Logger.log('Status after approval: ' + e.message); }
  if (b.a === 'retApprove' || b.a === 'returnReceive' || (b.a === 'unpackOld' && !b.check) || b.a === 'unpackUndo') try { unSheet_(); } catch (e) { Logger.log('Unpacked column: ' + e.message); }
}

function retUnpack_() {   // Return app: parcels not unpacked for UN_DAYS days and cancelled orders (oldest first), and the last 100 unpacked parcels
  const v = rows_(DATA, 20).filter(x => x[0]), today = fd(new Date()), s = unState_(), data = {};
  v.forEach(x => data[+x[0]] = x);
  const pend = retRows_(v, '0000', '9999', s).filter(x => x.od)
    .map(x => ({ no: x.no, name: x.name, city: x.city, status: x.status, rd: x.rd, od: x.od, wt: x.wt || 0 }))
    .concat(v.filter(x => CANCELLED.test(String(x[6]).trim()) && s.can[+x[0]] && !s.un[+x[0]] && !s.off[+x[0]])   // c = cancelled, rd = order date
      .map(x => ({ no: +x[0], name: x[2], city: x[4], status: 'Cancelled', rd: fd(x[1]), od: unAge_(fd(x[1]), today), wt: s.wait[+x[0]] || 0, c: 1 })))
    .sort((a, b) => b.od - a.od);
  const un = Object.keys(s.un).map(no => { const u = s.un[no], x = data[no] || []; return { no: +no, name: x[2] || '', city: x[4] || '', status: String(x[6] || '').trim(), at: u.at, by: u.by, u: u.u, d: u.d, m: u.m }; })
    .sort((a, b) => a.at < b.at ? 1 : a.at > b.at ? -1 : b.no - a.no);
  un.forEach(x => { if (s.un[x.no].o) x.o = 1; });
  return { today: today, days: UN_DAYS, pend: pend, un: un.slice(0, 100), total: un.length, old: un.filter(x => x.o).slice(0, 200) };
}

function unReport_(b) {   // Manager app: parcels unpacked from..to (by approval date), parcel-wise and product-wise
  const ok = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')), from = ok(b.from) ? b.from : '0000', to = ok(b.to) ? b.to : '9999', inR = d => d >= from && d <= to;
  const s = unState_(), data = {}, pr = {}, tot = { sent: 0, u: 0, d: 0, m: 0 };
  rows_(DATA, 20).forEach(x => { if (x[0]) data[+x[0]] = x; });
  const parcels = Object.keys(s.un).filter(no => !s.un[no].o && inR(s.un[no].at)).map(no => {
    const u = s.un[no], x = data[no] || [];
    u.items.forEach(i => {
      const k = norm_(i.p) + (i.shop ? '|S' : ''), o = pr[k] = pr[k] || { p: i.p, shop: i.shop, parcels: 0, sent: 0, u: 0, d: 0, m: 0 };
      o.parcels++; ['sent', 'u', 'd', 'm'].forEach(f => { o[f] += i[f]; tot[f] += i[f]; });
    });
    return { no: +no, name: x[2] || '', city: x[4] || '', at: u.at, by: u.by, u: u.u, d: u.d, m: u.m, items: u.items };
  }).sort((a, b) => a.at < b.at ? 1 : a.at > b.at ? -1 : b.no - a.no);
  return { from: b.from || '', to: b.to || '', parcels: parcels, products: Object.keys(pr).map(k => pr[k]).sort((a, b) => b.sent - a.sent || (a.p < b.p ? -1 : 1)), tot: tot,
    old: Object.keys(s.un).filter(no => s.un[no].o && inR(s.un[no].at)).map(Number),   // marked by unpackOld_: usable / damaged is not known
    off: Object.keys(s.off).filter(no => !s.un[no] && inR(s.off[no])).map(Number) };
}

// Run from the editor: checks the lists on the live sheet and writes only counts and order numbers to the log
function testUnpack() {
  let s = Date.now(); const u = retUnpack_(), a = Date.now() - s;
  s = Date.now(); const r = unReport_({}), b = Date.now() - s;
  s = Date.now(); const e = trackExtra_(), c = Date.now() - s;
  Logger.log('Not unpacked ' + UN_DAYS + '+ days: ' + u.pend.length + ' -> ' + u.pend.map(x => x.no + ' (' + x.od + (x.wt ? ', waiting' : '') + (x.c ? ', cancelled' : '') + ')').join(', '));
  Logger.log('Unpacked: ' + u.total + ' -> ' + u.un.map(x => x.no).join(', '));
  Logger.log('Report, all dates: ' + JSON.stringify(r.tot) + ', products ' + r.products.length + ', written off ' + r.off.length);
  Logger.log('Returns list: ' + e.ret.length + ' | ms: ' + [a, b, c].join(' / '));
}
