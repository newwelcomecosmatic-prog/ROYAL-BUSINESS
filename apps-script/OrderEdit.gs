/* ================= EDIT ORDER FROM THE MANAGER APP (no need to open the Google Sheet) =================
 * Copy of the Apps Script file "OrderEdit.gs" (new file in the Apps Script project).
 * Manager > Orders > tap an order > Edit. One save changes the Data row and keeps the rest of the system consistent:
 *   - Order taker / salesperson, name, phone, city, address: written to the Data row. Every report reads Data, so
 *     sales-by-taker, customer history, rider list etc. follow at once.
 *   - Advance / D.C: COD is worked out again (COD = AMOUNT + D.C - ADVANCE). A new or changed advance shows up in
 *     Cash > Advance approvals as pending, and reaches Cash flow only after the manager approves it (same as a new bill).
 *     If the advance of this order is ALREADY approved, the advance cannot change here: undo the approval first.
 *   - Delivery (PostEx / Rider / Leopard): status is set like a new bill (Rider / Leopard = "Booked", PostEx = not booked,
 *     PostEx sync then finds the tracking by order number). The rider list, rider day report and rider cash follow Data.
 *     Not allowed once the parcel is Delivered / Returned / Cancelled, or when PostEx has already given a tracking ID
 *     (cancel it on the PostEx portal first, then clear the tracking in the sheet).
 *   - Every change is written to a new tab "OrderEdits" (time, order, field, old, new, note) so nothing is lost.
 * Items / quantities are NOT edited here (they move stock); that stays a sheet job for now.
 *
 * Wiring (small edits):
 *   1. CORE.gs, doPost action map (after advUndo):
 *        orderGet: () => orderGet_(b.no), orderEdit: () => orderEdit_(b),
 *   2. Do NOT add orderGet / orderEdit to CACHED (the edit form must always read the live row).
 *   (Manager-only actions: nothing to add in ALLOW.)
 */
const OE = 'OrderEdits';
const OE_HEADS = ['Time', 'Order No', 'Field', 'Old', 'New', 'By', 'Note'];
const OE_DV = ['POSTEX', 'RIDER', 'LEOPARD'];
function oeSheet_() {
  let s = sh_(OE);
  if (!s) { s = SpreadsheetApp.getActive().insertSheet(OE); s.getRange(1, 1, 1, OE_HEADS.length).setValues([OE_HEADS]).setFontWeight('bold'); s.setFrozenRows(1); }
  return s;
}
function oeCols_() {   // column index (0-based) of every Data field, found by header so an extra column in the live sheet does not break it
  const s = sh_(DATA), w = s.getLastColumn(), h = s.getRange(1, 1, 1, w).getValues()[0].map(x => norm_(x)), c = {};
  HEADS[DATA].forEach((n, i) => { const k = h.indexOf(norm_(n)); c[n] = k >= 0 ? k : i; });
  return { c: c, w: Math.max(w, HEADS[DATA].length) };
}
function oeFind_(no) {
  no = dig_(no); if (!no) throw new Error('Enter the order number');
  const C = oeCols_(), s = sh_(DATA), n = s.getLastRow(); if (n < 2) throw new Error('Order ' + no + ' not found');
  const v = s.getRange(2, 1, n - 1, C.w).getValues(), i = v.findIndex(x => dig_(x[C.c['ORDER NO']]) === no);
  if (i < 0) throw new Error('Order ' + no + ' not found');
  return { no: no, row: i + 2, x: v[i], c: C.c, all: v };
}
const oeDv_ = v => { const d = String(v || '').trim().toUpperCase(); return OE_DV.indexOf(d) >= 0 ? d : 'POSTEX'; };
function oeAdvOk_(no) { try { return avRows_().filter(x => dig_(x.no) === no)[0] || null; } catch (e) { return null; } }   // AdvanceApproval.gs
function orderGet_(no) {
  const f = oeFind_(no), x = f.x, c = f.c, st = String(x[c['STATUS']] || '').trim(), ap = oeAdvOk_(f.no), tk = {};
  f.all.forEach(r => { const t = norm_(r[c['ORDER TAKER']]); if (t) tk[t] = (tk[t] || 0) + 1; });
  return {
    no: f.no, date: fd(x[c['DATE']]), name: String(x[c['NAME']] || ''), phone: String(x[c['NUMBER']] || ''), city: String(x[c['CITY']] || ''), address: String(x[c['ADDRESS']] || ''),
    taker: String(x[c['ORDER TAKER']] || ''), items: String(x[c['ITEMS']] || '').replace(/,\s*$/, ''), amount: x[c['AMOUNT']] === '' ? (+x[c['COD']] || 0) - (+x[c['D.C']] || 0) + (+x[c['ADVANCE']] || 0) : +x[c['AMOUNT']] || 0, dc: +x[c['D.C']] || 0, adv: +x[c['ADVANCE']] || 0,
    cod: +x[c['COD']] || 0, status: st, tracking: String(x[c['TRACKING ID']] || ''), delivery: oeDv_(x[c['DELIVERY']]), final: FINAL.test(st) ? 1 : 0,
    advApproved: ap ? { id: ap.id, amt: ap.amt, recv: ap.recv } : null,
    takers: Object.keys(tk).sort((a, b) => tk[b] - tk[a]),
    log: rows_(OE, OE_HEADS.length).filter(r => dig_(r[1]) === f.no).slice(-15).reverse().map(r => ({ t: r[0] instanceof Date ? Utilities.formatDate(r[0], TZ, 'dd MMM HH:mm') : String(r[0]), f: r[2], o: r[3], n: r[4] }))
  };
}
function orderEdit_(b) {
  const e = b.o || b;
  return locked_(() => {
    const f = oeFind_(e.no), x = f.x, c = f.c, s = sh_(DATA), st = String(x[c['STATUS']] || '').trim(), fin = FINAL.test(st), chg = [], warn = [];
    const set = (k, val, label) => { const old = x[c[k]]; if (String(old == null ? '' : old).trim() === String(val).trim()) return; chg.push({ k: k, f: label || k, o: k === 'DATE' ? fd(old) : old, n: val }); x[c[k]] = val; };
    const up = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().toUpperCase();
    if (e.name != null) { const v = up(e.name); if (!v) throw new Error('Customer name cannot be empty'); set('NAME', v); }
    if (e.phone != null) { let v = String(e.phone).trim(); if (/^\d{10}$/.test(v)) v = '0' + v; set('NUMBER', v, 'PHONE'); }
    if (e.city != null) set('CITY', up(e.city));
    if (e.address != null) set('ADDRESS', up(e.address));
    if (e.taker != null) { const v = up(e.taker); if (!v) throw new Error('Order taker cannot be empty'); set('ORDER TAKER', v); }

    const oldDc = +x[c['D.C']] || 0, oldAdv = +x[c['ADVANCE']] || 0, dc = e.dc == null || e.dc === '' ? oldDc : +e.dc, adv = e.adv == null ? oldAdv : e.adv === '' ? 0 : +e.adv;
    if (!(dc >= 0) || !(adv >= 0)) throw new Error('D.C and advance cannot be negative');
    if (dc !== oldDc || adv !== oldAdv) {
      if (fin) throw new Error('Order ' + f.no + ' is ' + st + '. D.C / advance cannot change now.');
      if (adv !== oldAdv) { const ap = oeAdvOk_(f.no); if (ap) throw new Error('Advance of order ' + f.no + ' is already approved (Rs ' + ap.amt + '). Undo it in Cash > Advance approvals first, then edit.'); }
      const amt = x[c['AMOUNT']] === '' ? (+x[c['COD']] || 0) - oldDc + oldAdv : +x[c['AMOUNT']] || 0, cod = amt + dc - adv;   // old rows without AMOUNT: work it out from the old COD
      if (cod < 0) throw new Error('Advance is more than the bill. COD would be ' + cod);
      set('D.C', dc); set('ADVANCE', adv); set('COD', cod);
      if (oeDv_(x[c['DELIVERY']]) === 'POSTEX' && String(x[c['TRACKING ID']] || '').trim()) warn.push('This parcel is already booked on PostEx. Change the COD to ' + cod + ' on the PostEx portal too.');
      if (adv > oldAdv) warn.push('Advance is now pending in Cash > Advance approvals. Approve it when the money arrives.');
    }

    if (e.delivery != null) {
      const nd = oeDv_(e.delivery), od = oeDv_(x[c['DELIVERY']]);
      if (nd !== od) {
        if (fin) throw new Error('Order ' + f.no + ' is ' + st + '. Delivery cannot change now.');
        if (od === 'POSTEX' && String(x[c['TRACKING ID']] || '').trim()) throw new Error('Order ' + f.no + ' already has PostEx tracking ' + x[c['TRACKING ID']] + '. Cancel it on the PostEx portal and clear the tracking first.');
        set('DELIVERY', nd); set('STATUS', nd === 'POSTEX' ? '' : 'Booked'); set('LAST SYNCED', nd === 'POSTEX' ? '' : new Date(), 'LAST SYNCED');
        if (nd === 'POSTEX') warn.push('Book this parcel on PostEx with order number ' + f.no + '. Sync will pick up the tracking.');
      }
    }

    if (!chg.length) return { ok: 1, changed: 0, warn: warn };
    const r = f.row; s.getRange(r, c['NUMBER'] + 1).setNumberFormat('@');
    chg.forEach(ch => s.getRange(r, c[ch.k] + 1).setValue(x[c[ch.k]]));
    const now = new Date(), note = String(e.note || '').trim(), lg = oeSheet_(), log = chg.filter(ch => ch.k !== 'LAST SYNCED');
    if (log.length) lg.getRange(lg.getLastRow() + 1, 1, log.length, OE_HEADS.length).setValues(log.map(ch => [now, f.no, ch.f, ch.o instanceof Date ? fd(ch.o) : String(ch.o == null ? '' : ch.o), String(ch.n), 'Manager', note]));
    return { ok: 1, changed: log.length, fields: log.map(ch => ch.f), cod: +x[c['COD']] || 0, warn: warn };
  });
}
