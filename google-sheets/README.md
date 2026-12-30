# Booking and rental profit tracking

1. Create a new Google Sheet (any name, e.g. "Amnnat Decor Bookings").
2. In the sheet: **Extensions → Apps Script**. Delete the sample code and paste in `Code.gs` from this folder.
3. Change `CHANGE-ME` to a long random password of your choice.
4. In the Apps Script editor, select `setupProfitTracking` and click **Run** once. Approve the requested spreadsheet permissions. This creates the **Item Profit Tracker** and **Rental Income Log** tabs, with rows for the current rental items. The first sheet remains the booking sheet.
5. Click **Deploy → New deployment → type: Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Click Deploy, approve the permissions, and copy the **Web app URL**.
6. In Netlify → Site configuration → Environment variables, add:
   - `GOOGLE_SHEET_URL` = the Web app URL
   - `GOOGLE_SHEET_SECRET` = the same password from step 3
7. Redeploy the site. Each new Stripe payment adds a row to the booking sheet. The profit-tracking tabs are also initialized automatically after the first booking if they have not already been created.

## Track item costs and rental income

- In **Item Profit Tracker**, enter each item's quantity owned, purchase date, initial cost, and any other costs such as repairs or cleaning.
- In **Rental Income Log**, add one row per rented item with the date, item, quantity rented, and the rental income attributable to that item. Include the booking or customer for reference.
- The tracker calculates total invested, rental income to date, rental count, net profit, amount remaining to recover, and recovery status for each item.
- Add new inventory as a row in **Item Profit Tracker**. Copy the formulas in columns G–L from an existing item row, and use the exact same item name in **Rental Income Log**.

The booking integration only receives a combined list of item names and the total Stripe payment. It cannot reliably split a payment across items, so rental income must be allocated in **Rental Income Log**. Enter only the rental portion there, not delivery, setup, or other charges.

If you edit the script later, use **Deploy → Manage deployments → Edit → New version** so the URL stays the same.
