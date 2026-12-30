// Google Apps Script: receives bookings from the Stripe webhook and adds a row.
// Setup steps are in google-sheets/README.md

const SECRET = "CHANGE-ME"; // must match GOOGLE_SHEET_SECRET in Netlify
const BOOKING_HEADERS = [
  "Received",
  "Name",
  "Items",
  "Date",
  "Time",
  "Location",
  "Payment",
  "Amount Paid",
  "Stripe Session",
];
const ITEM_HEADERS = [
  "Item",
  "Unit",
  "Qty Owned",
  "Purchase Date",
  "Initial Cost",
  "Other Costs",
  "Total Invested",
  "Rental Income",
  "Rental Count",
  "Net Profit",
  "Remaining to Recover",
  "Status",
];
const INCOME_HEADERS = [
  "Date",
  "Item",
  "Qty Rented",
  "Rental Income",
  "Booking / Customer",
  "Notes",
];
const RENTAL_ITEMS = [
  ["Serpentine Table", "item"],
  ["Chiavari Chairs", "chair"],
  ["Grad Marquee Letters", "item"],
  ["Velvet Loveseat", "item"],
  ["Backdrop Stand", "item"],
  ["Cylinder Pedestals", "item"],
  ["Gold Geometric Stands", "item"],
  ["Gold Cocktail Tables", "item"],
  ["White Box Pedestals", "item"],
  ["Wave-Shaped Stand Set with Ivory Drape Set", "item"],
  ["Pipe & Drape Backdrop Stand (Adjustable 8ft–20ft)", "item"],
  ["1 Piece 3D Backdrop Panel", "item"],
  ["Backdrop Wooden Panels", "item"],
  ["Backdrop Stand with Ivory Drapery", "item"],
  ["Backdrop Stand with Ivory Drapery (Premium)", "item"],
  ["Loveseat Couch Rental – Bridal Shower, Baby Shower, Event Decor", "item"],
  ["3D Backdrop Panel (7ft x 7ft)", "item"],
];

function getOrCreateSheet(name) {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  return spreadsheet.getSheetByName(name) || spreadsheet.insertSheet(name);
}

function ensureProfitTracking() {
  const incomeSheet = getOrCreateSheet("Rental Income Log");
  if (incomeSheet.getLastRow() === 0) {
    incomeSheet.appendRow(INCOME_HEADERS);
    incomeSheet.getRange(1, 1, 1, INCOME_HEADERS.length).setFontWeight("bold");
    incomeSheet.setFrozenRows(1);
  }

  const itemSheet = getOrCreateSheet("Item Profit Tracker");
  if (itemSheet.getLastRow() === 0) {
    itemSheet.appendRow(ITEM_HEADERS);
    itemSheet.getRange(1, 1, 1, ITEM_HEADERS.length).setFontWeight("bold");
    itemSheet.setFrozenRows(1);
  }

  const existingItems =
    itemSheet.getLastRow() > 1
      ? itemSheet
          .getRange(2, 1, itemSheet.getLastRow() - 1, 1)
          .getValues()
          .flat()
      : [];

  RENTAL_ITEMS.forEach(([name, unit]) => {
    if (existingItems.indexOf(name) !== -1) return;
    const row = itemSheet.getLastRow() + 1;
    itemSheet.appendRow([name, unit, "", "", "", ""]);
    itemSheet
      .getRange(row, 7, 1, 6)
      .setFormulas([
        [
          `=IF(A${row}="","",SUM(E${row}:F${row}))`,
          `=IF(A${row}="","",SUMIF('Rental Income Log'!$B:$B,A${row},'Rental Income Log'!$D:$D))`,
          `=IF(A${row}="","",COUNTIF('Rental Income Log'!$B:$B,A${row}))`,
          `=IF(A${row}="","",H${row}-G${row})`,
          `=IF(A${row}="","",MAX(G${row}-H${row},0))`,
          `=IF(A${row}="","",IF(G${row}<=0,"Enter costs",IF(H${row}>=G${row},"Recovered","Recovering")))`,
        ],
      ]);
  });

  const lastItemRow = itemSheet.getLastRow();
  if (lastItemRow > 1) {
    itemSheet.getRange(2, 4, lastItemRow - 1, 1).setNumberFormat("yyyy-mm-dd");
    itemSheet.getRange(2, 5, lastItemRow - 1, 4).setNumberFormat("$#,##0.00");
    itemSheet.getRange(2, 10, lastItemRow - 1, 2).setNumberFormat("$#,##0.00");
  }
  incomeSheet.getRange("A:A").setNumberFormat("yyyy-mm-dd");
  incomeSheet.getRange("D:D").setNumberFormat("$#,##0.00");
}

function setupProfitTracking() {
  ensureProfitTracking();
}

function doPost(e) {
  const data = JSON.parse(e.postData.contents);
  if (data.secret !== SECRET)
    return ContentService.createTextOutput("forbidden");

  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheet =
    spreadsheet.getSheetByName("Bookings") || spreadsheet.getSheets()[0];
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(BOOKING_HEADERS);
    sheet.getRange(1, 1, 1, BOOKING_HEADERS.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }

  // Stripe can resend an event; skip a session we already saved
  const ids =
    sheet.getLastRow() > 1
      ? sheet
          .getRange(2, 9, sheet.getLastRow() - 1, 1)
          .getValues()
          .flat()
      : [];
  if (data.sessionId && ids.indexOf(data.sessionId) !== -1)
    return ContentService.createTextOutput("duplicate");

  sheet.appendRow([
    new Date(),
    data.name,
    data.items,
    data.date,
    data.time,
    data.location,
    data.payment,
    data.amount,
    data.sessionId,
  ]);
  try {
    ensureProfitTracking();
  } catch (err) {
    console.error("Profit tracker setup failed:", err);
  }
  return ContentService.createTextOutput("ok");
}
