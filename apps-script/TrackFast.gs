/* ================= ORDER TRACKING APP: ALL ORDERS ONCE, SEARCH ON THE PHONE =================
 * Copy of the Apps Script file "TrackFast.gs" (new file in the Apps Script project).
 * The tracking app asks for this list once at login and then every 15 minutes. It keeps the list on the phone, so
 * search, Recent, Out, Lahore and Status open at once and still work without internet. While online, every search
 * is still checked with the server in the background, so nothing new is missed.
 *
 * Sent: every order of the last TA_DAYS days, plus every older order that is not Delivered / Returned / Cancelled yet.
 * Older finished orders are still found by the normal server search.
 *
 * Wiring (small edits):
 *   1. CORE.gs, doPost action map (next to search):
 *        trackAll: () => trackAll_(),
 *   2. CORE.gs, ALLOW: add 'trackAll' to the track list, e.g.  track: ['search', 'sync', ..., 'trackAll']
 *   3. CORE.gs, READS: add 'trackAll' to the list inside CACHED.concat([...]) (it only reads, so it must not clear the
 *      cache). Do NOT add it to CACHED: the list is bigger than the 90 KB cache limit anyway.
 *   4. Deploy > Manage deployments > Edit > New version > Deploy.
 * Until this is wired, the app simply works the old way (server search only).
 */
const TA_DAYS = 120;
function trackAll_() {
  const cut = Date.now() - TA_DAYS * 864e5;
  const keep = rows_(DATA, 20).filter(x => x[0] && ((x[1] instanceof Date && x[1].getTime() >= cut) || !FINAL.test(String(x[6]).trim())));
  const keys = [], ki = {}, rows = keep.sort((a, b) => b[0] - a[0]).map(x => {
    const o = mapRow_(x), p = pxOf_(x) || {}, r = []; o.pl = p.last || ''; o.pa = p.at || '';   // latest PostEx event, so it shows offline too
    Object.keys(o).forEach(k => { const v = o[k]; if (v === '' || v === null || v === undefined || typeof v === 'object') return;
      if (ki[k] === undefined) { ki[k] = keys.length; keys.push(k); } r[ki[k]] = v; });
    return r;
  });
  return { t: Date.now(), days: TA_DAYS, k: keys, r: rows };   // packed: k = field names, r = one array per order (smaller to send)
}
