---
name: ga4-order-gap
description: Compare a store's order export with a GA4 purchase export to list the orders missing from GA4, find the day the gap started, and see whether one payment method is affected. Use when a WooCommerce or Shopify store shows more orders than GA4, when purchase tracking stopped or dropped, when GA4 revenue or purchases are lower than the store's, or when someone wants to match order numbers with the GA4 transaction ID. Needs two CSV files, one from the store and one from GA4. It shows where the gap is. It cannot tell the cause, and it does not connect to the store or to GA4.
license: MIT
compatibility: Needs Node.js 18.3 or later. No packages and no network access.
---

# GA4 order gap

Find which store orders have no purchase in GA4, from two CSV exports.

## Keep the exports out of the conversation

An order export holds names, emails and addresses. **Do not open, print or search either file** (no `cat`, `head`, `grep` or file reading). Pass the paths to the script and read only its result. The script uses the order number, date, payment method and status columns, and sends nothing over the network. Its result does contain order numbers.

## Steps

1. **Get the two file paths.** If the user has no exports yet, give them the steps under "Getting the exports".

2. **Run the script** in this skill's folder:

   ```
   node <this skill's folder>/scripts/compare.mjs orders.csv ga4.csv
   ```

   The orders file comes first. Several GA4 files can follow it, for example one per week.

3. **Check the "Columns used" line** and any "Note" lines below the result. If a column is wrong or missing, choose one with `--order-col`, `--date-col`, `--payment-col`, `--status-col` or `--ga4-col`, by name or by position. An error message says which column is missing and lists the column names, so there is no need to open the file.

4. **If no order matches**, the two files probably use different numbers. A Shopify export has both `Name` (such as #1001) and `Id`, so try `--order-col Id`.

5. **Tell the user** how many orders are missing, the start day if there is one, and any payment method marked "much lower than the others". Pass on the notes and any "Check this first" line, because a cut-off GA4 export looks the same as missing orders.

Add `--json` for structured output with every missing order number. The normal output lists the first 30.

## Reading the result

- Some orders are always missing, because of ad blockers, declined cookies and buyers who close the tab before the thank-you page. A gap spread evenly over days and payment methods is usually that.
- A gap that starts on one day: ask what was updated that day (tracking plugin, theme, checkout, payment plugin).
- A gap in one payment method can be a fault. It can also be normal, if that method sends buyers to another site and many never return to the thank-you page. A test order with that method, with GA4 DebugView open, is the next check.
- Phone, draft, in-store, marketplace and subscription renewal orders never pass the thank-you page, so they show up as missing.
- "No clear start day found" means the data does not show one. Do not name a day anyway.
- "Start day not checked" or "Some dates were left out" means dates like 11/05/2026 or 11/05/26 could be day first or month first. If some were left out, the start day rests on the other orders only. Ask the user for an export with dates like 2026-11-05. Do not guess the order.
- Cancelled, failed, pending and draft orders are left out of the count, and the result says how many.

**The result shows where the gap is, not why.** Offer causes only as things to check.

## Getting the exports

Use the same dates for both, and leave out the last two days, because GA4 may still be processing them. Do not edit the files in a spreadsheet first: that can change long order numbers.

- **Shopify:** Orders > Export, as CSV. Several rows per order are fine.
- **WooCommerce:** Analytics > Orders > Download. Older versions may not include the payment method.
- **GA4:** Explore > blank exploration. Add the dimension "Transaction ID" to Rows and the metric "Ecommerce purchases" to Values. Set "Show rows" to 500, because the export holds only the rows on screen. Export as CSV. With more than 500 orders, export shorter date ranges and pass all the files.

## Orders still waiting for payment

If the result has a part called "Orders still waiting for payment", the store has orders in a status such as `on-hold` or `pending`. The lines above that part count `on-hold` and leave out `pending`. The part itself gives the numbers both without and with all of them.

- Which count is right depends on when the store sends the purchase. Do not choose for the user. Give both numbers and ask: does the store send it at checkout, or only after payment?
- **Compare the start day and the "much lower" payment method in both counts before you report them.** If they appear only with the waiting orders, say that they may just be unpaid orders and not a fault.
- Where to check: in GTM4WP, the setting "Order statuses that trigger the purchase event" (by default Processing, On hold and Completed). Google Analytics for WooCommerce sends every status except failed and cancelled. For Shopify, or if unsure, place a test order with that payment method.
- An order file shows the status on the day of the export. WooCommerce Analytics leaves out pending, cancelled and failed orders by default, so one that GA4 has shows up under "In GA4 but not in the order file".
