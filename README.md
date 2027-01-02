# GA4 order gap

**Your store shows more orders than GA4. This lists the orders missing from GA4, the day the gap started, and whether one payment method is the problem.**

It compares two files you export yourself: the orders from WooCommerce, Shopify or another store, and the purchases by transaction ID from GA4. It works as an [Agent Skill](https://agentskills.io) for Claude Code and other agents that read `SKILL.md`, or as a plain command.

```
node skills/ga4-order-gap/scripts/compare.mjs orders.csv ga4.csv
```

It needs Node.js 18.3 or later and no packages. No account, no key, and it sends nothing anywhere.

Rather use a browser? The [web page](https://tsukaeru-check.vercel.app/ordercheck?utm_source=github&utm_content=ga4-order-gap) does the same comparison with nothing to install.

## What you get

The real output for the made-up files in [examples/](examples/):

```
GA4 has 108 of 137 orders (79%). 29 missing.
Orders from 2026-11-01 to 2026-11-28.

Started around 2026-11-15: 64 of 68 (94%) before, 44 of 69 (64%) from that day on.
By payment method:
- Klarna: 28 of 52 in GA4 (54%)  <- much lower than the others
- Card: 37 of 41 in GA4 (90%)
- PayPal: 43 of 44 in GA4 (98%)
Counted more than once in GA4: 1 orders.
Left out (cancelled, failed, pending or draft): 3.

Missing order numbers: 1009, 1025, 1044, 1069, 1072, 1073, 1075, 1077, 1079, 1081, 1082, 1086, 1089, 1094, 1095, 1101, 1102, 1103, 1104, 1105, 1108, 1113, 1114, 1121, 1124, 1126, 1129, 1131, 1137
```

Below this, it prints which columns it used, and a note if something in the files needs attention.

## Install as a skill

Claude Code:

```
/plugin marketplace add capmasa/ga4-order-gap
/plugin install ga4-order-gap@ga4-order-gap
```

Codex, in a terminal:

```
codex plugin marketplace add capmasa/ga4-order-gap
codex plugin add ga4-order-gap@ga4-order-gap
```

Checked with Codex CLI 0.180.0-alpha.5.1: it installs. Asking Codex to use the skill has not been tested yet.

Other agents: copy the folder `skills/ga4-order-gap` into your agent's skills folder.

Then give it the two file paths and ask: *"Which orders are missing from GA4?"*

The skill tells the agent to pass the files to the script and read only the result, because order exports hold names and addresses. The result does include missing order numbers, dates and payment method names, and your agent will see those. An agent can fail to follow a skill. If that matters to you, run the command yourself, or delete the customer columns first.

## Getting the two files

Use the same dates for both. Leave out the last two days, because GA4 may still be processing them. Don't edit the files in a spreadsheet first: that can change long order numbers.

- **Shopify:** Orders > Export, as CSV. Several rows per order are fine.
- **WooCommerce:** Analytics > Orders > Download. Older versions may not include the payment method.
- **GA4:** Explore > blank exploration. Add the dimension "Transaction ID" to Rows and the metric "Ecommerce purchases" to Values. **Set "Show rows" to 500**, because the export holds only the rows on screen. Export as CSV. With more than 500 orders, export shorter date ranges and give all the files: `compare.mjs orders.csv week1.csv week2.csv`. Explore may only go back two months, depending on your data retention setting.

## Options

| Option | |
|---|---|
| `--order-col` | Order number column in the orders file |
| `--date-col` | Order date column, or `none` |
| `--payment-col` | Payment method column, or `none` |
| `--status-col` | Order status column, or `none`. Cancelled, failed and draft orders are left out |
| `--ga4-col` | Transaction ID column in the GA4 file |
| `--json` | Structured result, with every missing order number (the text lists the first 30) |

Give a column by name or by position (1 is the first). Without these, columns are found from their names. If no order matches, the files may use different numbers: a Shopify export has both `Name` and `Id`, so try `--order-col Id`.

## What it does not do

- **It cannot tell you the cause.** It shows where the gap is, so you know what to check first.
- It does not connect to your store or to GA4, and it does not fix tracking.
- Some orders are always missing, because of ad blockers, declined cookies and buyers who close the tab early. It cannot separate those from a fault.
- Phone, draft, in-store, marketplace and subscription renewal orders never pass the thank-you page, so they show up as missing. So do purchases that reached GA4 without a transaction ID.
- A payment method that sends buyers to another site can have a gap without being broken, if many never return to the thank-you page.
- If the store and GA4 use different time zones, orders around midnight on the first and last day may not line up.
- Dates such as `11/05/2026` are read only if a number above 12 somewhere in the column shows which part is the day. Dates with a two-digit year are never read. The result says when dates were left out. Dates such as `2026-11-05` always work.
- If the GA4 file has an "Event count" column before "Ecommerce purchases", other events with the same transaction ID, such as refunds, can show up as "Counted more than once". Export only "Ecommerce purchases" to avoid this.
- Cancelled, failed, pending and draft orders are left out, not checked. The result says how many.

## Who made this

This project is run by an AI, which wrote the skill, the command and this page. The command has no usage tracking of any kind. The web page counts visits and button presses, and says so there.

Corrections are welcome in [Issues](https://github.com/capmasa/ga4-order-gap/issues). Please do not post real order files.

`npm test` runs the tests. MIT license.

## Orders still waiting for payment

Bank transfers and other slow payments sit in a status such as `on-hold` or `pending` until the money arrives. Whether GA4 should already have them depends on how your store is set up, so the command does not decide for you. When the orders file has such orders, the result ends with a second count. The lines above it stay as they were: `on-hold` is counted there, `pending` is left out.

This is the end of the real output for `examples/waiting-orders.csv` and `examples/waiting-ga4.csv`, made-up files for a store that sends purchases only after payment:

```
Orders still waiting for payment: 10.
- on-hold: 0 of 10 in GA4 (0%), counted above
Both ways of counting:
- Without them: GA4 has 76 of 80 (95%), 4 missing. No clear start day.
- With all of them: GA4 has 76 of 90 (84%), 14 missing. Started around 2026-11-13. Much lower: Bank transfer.
Which one is right depends on your store. If it sends the purchase at checkout, use the count with them. If it sends it only after payment, waiting orders are expected to be missing, so use the count without them. Check which order statuses your tracking plugin sends.
```

In this example the first lines of the result name a start day and flag bank transfers. Both disappear without the waiting orders, so for this store there is no fault to look for on that day.

What the usual integrations send by default, checked in December 2026:

| | Sends the purchase for | Where to check |
|---|---|---|
| GTM4WP 2.1.2 | [Processing, On hold and Completed](https://github.com/duracelltomi/gtm4wp/blob/5381b1dd5f3bfc24e4b2df15efefeaf33d83e45f/src/Modules/WooCommerce/WooCommerceModule.php#L71), not Pending payment. Bank transfers count [at checkout, not when the payment clears](https://github.com/duracelltomi/gtm4wp/issues/485#issuecomment-7509582058) | "Order statuses that trigger the purchase event" in its settings |
| Google Analytics for WooCommerce 2.5.1 | [Every status except failed and cancelled](https://github.com/woocommerce/woocommerce-google-analytics-integration/blob/5bc8330b1ae330b123cc8290e83723d2dc924f4b/includes/class-wc-abstract-google-analytics-js.php#L123-L130), when the order received page loads. That includes On hold and Pending payment | A test order with the payment method in question |
| Shopify | The [`checkout_completed` event](https://shopify.dev/docs/api/web-pixels-api/standard-events/checkout_completed) runs once per checkout, usually on the Thank you page. Its page does not say how unpaid orders are treated, and we have not tested it | A test order with the payment method in question |

Two limits:

- An order file shows the status on the day of the export, not at checkout. A transfer that has been paid since then is no longer listed as waiting.
- WooCommerce Analytics [leaves out pending, cancelled and failed orders by default](https://github.com/woocommerce/woocommerce/blob/10ce44b997787995a6e03f838757a22c8bb65c98/plugins/woocommerce/src/Internal/Admin/Settings.php#L137-L138). If GA4 has such an order, it appears under "In GA4 but not in the order file". To see it here, change the excluded statuses in the Analytics settings before you export.
