/* ================= TIDY TABS (helper tabs hide / show) =================
 * Copy of the Apps Script file "TidyTabs.gs".
 * The apps read and write every tab by name, and a HIDDEN tab still works exactly the same,
 * so hiding only cleans up the Google Sheet view. No data is moved, changed or deleted.
 *
 *   Visible (you work in these): Data, Products, Parties, Bills, Payments, Expenses
 *   Hidden (only for the apps):  everything in HELPER_TABS below
 *
 * Wiring in CORE.gs, onOpen() menu, before .addToUi():
 *     .addSeparator().addItem('Hide helper tabs', 'hideHelperTabs').addItem('Show all tabs', 'showAllTabs')
 * (Or run hideHelperTabs / showAllTabs once from the Apps Script editor.)
 */
const MAIN_TABS = ['Data', 'Products', 'Parties', 'Bills', 'Payments', 'Expenses'];
const HELPER_TABS = ['Items', 'Shop Items', 'Moves', 'StatusLog', 'OrderEdits', 'AdvanceApprovals',
  'StockIn', 'Deals', 'PRODUCT', 'FillingLog', 'BillItems',
  'Vendors', 'VendorBills', 'VendorPay', 'Batches', 'BatchIssues', 'RiderCash', 'RiderCashCeo'];
function hideHelperTabs() {
  const ss = SpreadsheetApp.getActive(), hidden = [];
  // main tabs first, in a fixed order, and make sure one of them is open (the open tab cannot be hidden)
  MAIN_TABS.forEach((n, i) => { const s = ss.getSheetByName(n); if (s) { s.showSheet(); ss.setActiveSheet(s); ss.moveActiveSheet(i + 1); } });
  const first = MAIN_TABS.map(n => ss.getSheetByName(n)).filter(Boolean)[0];
  if (first) ss.setActiveSheet(first);
  HELPER_TABS.forEach(n => { const s = ss.getSheetByName(n); if (s && !s.isSheetHidden()) { s.hideSheet(); hidden.push(n); } });
  say_('Hidden ' + hidden.length + ' helper tabs.' + (hidden.length ? '\n' + hidden.join(', ') : '') + '\nApps work the same. Menu > Royal Business > Show all tabs brings them back.');
}
function showAllTabs() {
  const ss = SpreadsheetApp.getActive(); let n = 0;
  ss.getSheets().forEach(s => { if (s.isSheetHidden()) { s.showSheet(); n++; } });
  say_('Shown ' + n + ' tabs.');
}
