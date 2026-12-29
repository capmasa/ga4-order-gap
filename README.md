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
