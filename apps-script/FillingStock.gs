/* ================= FILLING STOCK (har filling wala maal: raw maal -> filling (sachet / jar / bottle...) -> packing wala -> packet wapas) =================
 * Copy of the Apps Script file "FillingStock.gs". Same features as the old phone-only "Sachet Stock Record" app, now for every product that is filled
 * (sachet, jar, bottle, tube...),
 * but the data is now in this workbook, so the Manager app (entries) and the CEO app (report) see the same numbers.
 *
 *   Tab "FillingLog"  : one row per entry (created on the first save, never touches other tabs).
 *   Script Property "FILLING_CFG" : products (with their packing unit) + raw materials, "1 kg me kitne piece" rates, khali saman rates.
 *
 * Entry types (column Type), same as the old app:
 *   raw   = Raw maal aya (kg)                     sac  = Filling hui / piece bane (count, size g, kg)
 *   sentI = Packing ko bheja (kg -> ~pieces)     sent = (old app) sets sent for packets
 *   pk    = Packet wapas aye (count)              mat  = Khali saman (khali sachet / jar / dabi / label / box) diya or wapas
 *
 * Wiring in CORE.gs (small edits):
 *   1. doPost action map (after advUndo):
 *        fillData: () => fillData_(), fillAdd: () => fillAdd_(b), fillDel: () => fillDel_(b),
 *        fillCfg: () => fillCfg_(b), fillImport: () => fillImport_(b),
 *   2. ALLOW.ceo: add 'fillData'   (CEO only reads)
 *   3. CACHED: add 'fillData'      (dropped at once after any save, like the others)
 */
const FL = 'FillingLog';
const FL_HEADS = ['ID', 'Date', 'Type', 'Product', 'Material', 'Qty', 'Kg', 'Size (g)', 'Item', 'Party', 'Given/Back', 'Note', 'Saved At'];
const FL_TYPES = ['raw', 'sac', 'sentI', 'sent', 'pk', 'mat'];
function flSheet_() {
  let s = sh_(FL);
  if (!s) { s = SpreadsheetApp.getActive().insertSheet(FL); s.getRange(1, 1, 1, FL_HEADS.length).setValues([FL_HEADS]).setFontWeight('bold'); s.setFrozenRows(1); }
  return s;
}
function flDefCfg_() {
  return { products: [{ n: 'Skin Polish', u: 'Sachet', ing: ['Volume', 'Shiner', 'Serum', 'Powder'] }, { n: 'Multani Mitti', u: 'Sachet', ing: ['Multani Mitti'] },
    { n: 'Urgent Facial', u: 'Sachet', ing: ['Urgent Facial'] }, { n: 'Beauty Cream', u: 'Sachet', ing: ['Cream'] }],
    rates: { Shiner: 99, Powder: 87, Volume: 47, Serum: 85 }, matRates: {} };
}
function flCfg_() {
  let c = null; try { c = JSON.parse(P('FILLING_CFG') || 'null'); } catch (e) { c = null; }
  if (!c || !c.products) c = flDefCfg_();
  c.products.forEach(p => { if (!p.u) p.u = 'Sachet'; }); if (!c.rates) c.rates = {}; if (!c.matRates) c.matRates = {};
  return c;
}
function flSaveCfg_(c) { PropertiesService.getScriptProperties().setProperty('FILLING_CFG', JSON.stringify(c)); }
function flRows_() {
  return rows_(FL, FL_HEADS.length).filter(x => String(x[0]).trim()).map(x => ({ id: String(x[0]).trim(), d: fd(x[1]), t: String(x[2]), p: String(x[3]), i: String(x[4] || ''),
    n: +x[5] || 0, kg: +x[6] || 0, sz: +x[7] || 0, it: String(x[8] || ''), pa: String(x[9] || ''), dr: String(x[10] || ''), note: String(x[11] || '') }));
}
function fillData_() { return { cfg: flCfg_(), log: flRows_(), today: fd(new Date()) }; }
function flRow_(e, id) {
  return [id, pd_(e.d), e.t, e.p, e.i || '', +e.n || 0, +e.kg || 0, Math.round((+e.sz || 0) * 1000) / 1000, e.it || '', e.pa || '', e.dr || '', e.note || '', new Date()];
}
function flCheck_(e, c) {   // validates one entry against the product list; returns a clean copy
  const t = String(e.t || ''), P0 = c.products.filter(p => p.n === String(e.p || ''))[0];
  if (FL_TYPES.indexOf(t) < 0) throw new Error('Galat entry type');
  if (!P0) throw new Error('Product nahi mila: ' + e.p);
  const d = String(e.d || fd(new Date())).trim(); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error('Tareekh sahi likhein');
  const o = { d: d, t: t, p: P0.n, i: '', n: Math.round(+e.n || 0), kg: +e.kg || 0, sz: +e.sz || 0, it: '', pa: String(e.pa || '').trim().slice(0, 80), dr: '', note: String(e.note || '').trim().slice(0, 200) };
  if (['raw', 'sac', 'sentI', 'mat'].indexOf(t) >= 0) { o.i = String(e.i || ''); if (P0.ing.indexOf(o.i) < 0) throw new Error('Raw material nahi mila: ' + o.i); }
  if (t === 'raw' && !(o.kg > 0)) throw new Error('Kg likhein');
  if (t !== 'raw' && !(o.n > 0)) throw new Error('Tadad likhein');
  if (t === 'mat') { o.it = String(e.it || '').trim().slice(0, 40); if (!o.it) throw new Error('Saman chunein'); o.dr = e.dr === 'r' ? 'r' : 'd'; }
  return o;
}
function fillAdd_(b) {
  return locked_(() => {
    const c = flCfg_(), o = flCheck_(b.e || {}, c), s = flSheet_(), r = s.getLastRow() + 1, id = nextId_(FL, 'FS', 0);
    s.getRange(r, 2).setNumberFormat('yyyy-mm-dd'); s.getRange(r, 1, 1, FL_HEADS.length).setValues([flRow_(o, id)]);
    if (o.t === 'mat' && +b.rt > 0) { c.matRates[o.p + '|' + o.i + '|' + o.it] = +b.rt; flSaveCfg_(c); }
    o.id = id; return o;
  });
}
function fillDel_(b) {
  return locked_(() => { const v = rows_(FL, 1), i = v.findIndex(x => String(x[0]).trim() === String(b.id)); if (i < 0) throw new Error('Entry nahi mili'); sh_(FL).deleteRow(i + 2); return { ok: 1 }; });
}
function fillCfg_(b) {   // op 'product': new product (unit + raw materials); op 'edit': unit / more materials; op 'rate': 1 kg me kitne piece
  return locked_(() => {
    const c = flCfg_();
    if (b.op === 'product') {
      const n = String(b.name || '').trim(), ing = (b.ing || []).map(x => String(x).trim()).filter(Boolean);
      if (!n || !ing.length) throw new Error('Naam aur maal likhein');
      if (c.products.some(p => p.n.toUpperCase() === n.toUpperCase())) throw new Error('Ye product pehle se hai');
      c.products.push({ n: n, u: String(b.unit || 'Sachet').trim().slice(0, 30) || 'Sachet', ing: ing });
    } else if (b.op === 'edit') {   // change a product's packing unit or add raw materials (old entries keep working)
      const q = c.products.filter(p => p.n === String(b.name || ''))[0]; if (!q) throw new Error('Product nahi mila');
      if (b.unit) q.u = String(b.unit).trim().slice(0, 30);
      (b.ing || []).map(x => String(x).trim()).filter(Boolean).forEach(i => { if (q.ing.indexOf(i) < 0) q.ing.push(i); });
    } else if (b.op === 'rate') { const i = String(b.i || '').trim(); if (!i) throw new Error('Maal chunein'); c.rates[i] = +b.v || 0; }
    else throw new Error('Unknown setting');
    flSaveCfg_(c); return { cfg: c };
  });
}
function fillImport_(b) {   // old phone app "Backup copy" text: { products:[{n,ing}], log:[{t,p:index,...}], rates, matRates }
  return locked_(() => {
    let x = b.data; if (typeof x === 'string') { try { x = JSON.parse(x); } catch (e) { throw new Error('Backup text galat hai'); } }
    if (!x || !x.products || !x.log) throw new Error('Backup text galat hai');
    const c = flCfg_(), have = flRows_().length;
    if (have && !b.append) throw new Error('FillingLog mein pehle se ' + have + ' entries hain. Dobara import se double ho jayegi.');
    x.products.forEach(p => {
      const n = String(p.n || '').trim(); if (!n) return; const q = c.products.filter(y => y.n.toUpperCase() === n.toUpperCase())[0];
      if (!q) c.products.push({ n: n, u: String(p.u || 'Sachet'), ing: (p.ing || []).map(String) }); else (p.ing || []).forEach(i => { if (q.ing.indexOf(String(i)) < 0) q.ing.push(String(i)); });
    });
    Object.keys(x.rates || {}).forEach(k => { if (+x.rates[k]) c.rates[k] = +x.rates[k]; });
    const pn = i => { const p = x.products[i]; if (!p) return ''; const q = c.products.filter(y => y.n.toUpperCase() === String(p.n).trim().toUpperCase())[0]; return q ? q.n : ''; };
    Object.keys(x.matRates || {}).forEach(k => { const a = k.split('|'); const n = pn(+a[0]); if (n && +x.matRates[k]) c.matRates[n + '|' + a[1] + '|' + a[2]] = +x.matRates[k]; });
    const ok = [], bad = [];
    x.log.forEach((e, k) => { try { ok.push(flCheck_(Object.assign({}, e, { p: pn(e.p) }), c)); } catch (er) { bad.push((k + 1) + ': ' + er.message); } });
    flSaveCfg_(c);
    if (ok.length) {
      const s = flSheet_(), r = s.getLastRow() + 1; let mx = 1000;
      rows_(FL, 1).forEach(y => { const m = String(y[0]).match(/(\d+)$/); if (m && +m[1] > mx) mx = +m[1]; });
      s.getRange(r, 2, ok.length, 1).setNumberFormat('yyyy-mm-dd');
      s.getRange(r, 1, ok.length, FL_HEADS.length).setValues(ok.map((o, j) => flRow_(o, 'FS' + (mx + 1 + j))));
    }
    return { added: ok.length, skipped: bad.slice(0, 20), cfg: c };
  });
}
