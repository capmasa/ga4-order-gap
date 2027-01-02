#!/usr/bin/env node
// Command line for core.mjs. Reads local files, prints the result, sends nothing.
// Plain import names, so that an old Node reaches the version message below.
import { readFileSync } from 'fs';
import { basename } from 'path';
import * as util from 'util';
import { parse, guess, order as dateOrder, day, prepareFree, freeErrors, compare, report, waiting, waitText } from './core.mjs';

const HELP = `Usage: node compare.mjs orders.csv ga4.csv [more-ga4.csv ...] [options]

Shows which store orders have no purchase in GA4, around which day the gap
started, and whether one payment method is affected.

  --order-col <name>    order number column in the orders file
  --date-col <name>     order date column, or "none"
  --payment-col <name>  payment method column, or "none"
  --status-col <name>   order status column, or "none"
  --ga4-col <name>      transaction ID column in the GA4 file
  --json                machine-readable result, with every missing order number
  --help                this text

A column can be given by its name or by its position (1 is the first).
Columns are found automatically when these options are left out.`;

class InputError extends Error {}
const fail = message => { throw new InputError(message); };
const quote = s => `"${s}"`;

function read(path) {
  const name = basename(path);
  let bytes;
  try { bytes = readFileSync(path); } catch (e) {
    fail(`Cannot open ${name} (${e.code}). Check the path.`);
  }
  if (bytes.includes(0)) fail(`${name} is not a plain UTF-8 CSV file (it may be an Excel or UTF-16 file). Export it as CSV (UTF-8) and try again.`);
  return bytes.toString('utf8').replace(/^\uFEFF/, '');
}

function table(text, name) {
  const t = parse(text);
  if (t.broken) fail(`${name} has a quotation mark that is not closed correctly, so rows could be lost. Export it again, or fix that row.`);
  if (!t.head.length) fail(`${name} is empty. Export it again with at least one row.`);
  if (!t.rows.length) fail(`${name} has no rows below the column names. Export it again for dates that have orders.`);
  return t;
}

const unnamed = head => /^column 1$/.test(head[0]);
const looksLikeData = head => !unnamed(head) && head.some(h => /@|^\W?\d+([.,]\d+)?$|^\d{4}[-/.]\d/.test(h));

// Column names go into error messages. If the first line is really an order,
// it can hold personal details, so it is not repeated.
function columns(head) {
  if (unnamed(head)) return `The file has no column names, so give a position from 1 to ${head.length}.`;
  if (looksLikeData(head)) return `The first line does not look like column names, so give a position from 1 to ${head.length}.`;
  const names = head.filter(Boolean);
  return `Columns in the file: ${names.slice(0, 80).join(', ')}${names.length > 80 ? ', ...' : ''}.`;
}

function pick(head, value, option, file) {
  const same = head.findIndex(h => h.toLowerCase() === value.trim().toLowerCase());
  if (same >= 0) return same;
  if (/^\d+$/.test(value) && +value >= 1 && +value <= head.length) return +value - 1;
  return fail(`${file} has no column ${quote(value)} (${option}). ${columns(head)}`);
}

// guess() answers 0 both for "first column" and for "not found".
// An extra blank column in front tells the two apart.
const guessId = head => head.length === 1 ? 0 : guess(['', ...head]).id - 1;

function orderColumn(A, value, file) {
  if (value) return pick(A.head, value, '--order-col', file);
  const i = guessId(A.head);
  if (i < 0) fail(`No order number column found in ${file}. Add --order-col "<column name>". ${columns(A.head)}`);
  // "Name" is the order number in Shopify, but a person in many other exports.
  if (/^name$/i.test(A.head[i]) && !A.rows.some(r => /\d/.test(r[i] || '')))
    fail(`Column "Name" in ${file} does not hold order numbers. Add --order-col "<column name>". ${columns(A.head)}`);
  return i;
}

function ga4Column(B, value, file) {
  if (value) return pick(B.head, value, '--ga4-col', file);
  const isCount = h => /^(transactions|トランザクション数|取引数)$/i.test(h);
  let i = guessId(B.head.map(h => isCount(h) ? '' : h));
  if (isCount(B.head[i])) i = -1;
  if (i < 0) i = B.head.findIndex(h => !isCount(h) && /transa[ckç]|トランザク/i.test(h));
  if (i < 0) fail(`No transaction ID column found in ${file}. In GA4 Explore, add the dimension "Transaction ID" to Rows and export again, or add --ga4-col "<column name>". ${columns(B.head)}`);
  return i;
}

const optional = (head, value, option, file, guessed) =>
  !value ? guessed : value.toLowerCase() === 'none' ? -1 : pick(head, value, option, file);

function run(argv) {
  if (!util.parseArgs) fail(`Node.js 18.3 or later is needed (this is ${process.version}). Install a newer version from https://nodejs.org.`);
  let args;
  const option = { type: 'string' };
  try {
    args = util.parseArgs({ args: argv, allowPositionals: true, options: {
      'order-col': option, 'date-col': option, 'payment-col': option, 'status-col': option, 'ga4-col': option,
      json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } } });
  } catch (e) { fail(`${e.message.split('\n')[0]} Run with --help to see the options.`); }
  const o = args.values, [ordersPath, ...ga4Paths] = args.positionals;
  if (o.help) return console.log(HELP);
  if (!ga4Paths.length) fail('Two files are needed: node compare.mjs orders.csv ga4.csv (run with --help to see the options).');

  const notes = [];
  const ordersName = basename(ordersPath), ga4Name = basename(ga4Paths[0]);
  const A = table(read(ordersPath), ordersName);
  const parts = ga4Paths.map(p => {
    const name = basename(p), text = read(p), t = table(text, name);
    if (JSON.stringify(A) === JSON.stringify(t)) fail(freeErrors.same);
    return { name, text, head: t.head, rows: t.rows.length };
  });
  for (const p of parts) if (p.head.join('|') !== parts[0].head.join('|'))
    fail(`${p.name} and ${ga4Name} have different columns. Export every GA4 file from the same exploration.`);
  if (parts.length > 1) for (const p of parts) if (p.rows >= 500)
    notes.push(`${p.name} has ${p.rows} rows, so it may have been cut off at 500. Export shorter date ranges.`);
  const B = table(parts.map(p => p.text).join('\n'), ga4Name);

  const isGa4 = t => t.head.some(h => /ecommerce purchases/i.test(h));
  if (isGa4(A) && !isGa4(B)) fail(`${ordersName} looks like the GA4 file. Give the orders file first, then the GA4 file.`);

  const g = guess(A.head);
  const c = {
    id: orderColumn(A, o['order-col'], ordersName),
    date: optional(A.head, o['date-col'], '--date-col', ordersName, g.date),
    pay: optional(A.head, o['payment-col'], '--payment-col', ordersName, g.pay),
    status: optional(A.head, o['status-col'], '--status-col', ordersName, g.status),
    tid: ga4Column(B, o['ga4-col'], ga4Name),
  };
  const prepared = prepareFree(A, B, c);
  if (prepared.error) fail(freeErrors[prepared.error]);
  const r = compare(A, B, c, prepared);
  const w = waiting(A, B, c, prepared), waitLines = waitText(w);
  // A misselected ID column can contain personal data. Suppress the list on zero matches.
  let summary = report(r);
  if (!r.hit) summary = summary.split('\nUnmatched order numbers:')[0];
  if (!r.total && r.skip && !prepared.excluded.size)
    summary = summary.replace(/^No orders to compare\. Orders left out: \d+\./,
      'No orders to compare: all ' + r.skip + ' are cancelled, failed, pending or draft.');
  const text = summary + (waitLines && '\n\n' + waitLines);

  if (looksLikeData(A.head)) notes.push(`The first line of ${ordersName} was taken as column names, but it looks like an order. That order is not counted.`);
  if (c.date < 0 && !o['date-col']) notes.push('No date column found, so there is no start day. Add --date-col if the file has one.');
  if (c.pay < 0 && !o['payment-col']) notes.push('No payment method column found, so there is no split by payment method. Add --payment-col if the file has one.');
  if (c.status < 0 && !o['status-col']) {
    const i = A.head.findIndex((h, k) => k !== c.id && k !== c.pay && /stat(e|us)|状態|状況|ステータス/i.test(h) && A.rows.some(x => /^(cancell?ed|void(ed)?|failed|draft|キャンセル|取消)/i.test((x[k] || '').trim())));
    if (i >= 0) notes.push(`Column ${quote(A.head[i])} has cancelled, failed or draft orders, but they are counted as normal orders. Add --status-col "${A.head[i]}" to leave them out.`);
  }
  if (c.date >= 0) {
    // The report itself explains dates like 11/05/26. This covers the rest, such as invalid calendar dates.
    const known = dateOrder(A.rows.map(x => x[c.date]));
    const bad = A.rows.filter(x => x[c.date] && !day(x[c.date], known) && !/\d[-/.]\d/.test(x[c.date])).length;
    if (bad) notes.push(`${bad} rows have a date in ${quote(A.head[c.date])} that could not be read, so the start day leaves them out. Use dates like 2026-11-05.`);
  }

  const name = (t, i) => i < 0 ? null : t.head[i];
  const used = { order: name(A, c.id), date: name(A, c.date), payment: name(A, c.pay), status: name(A, c.status), ga4: name(B, c.tid) };
  if (!o.json) {
    console.log(text);
    const list = [used.order, used.date, used.payment, used.status].filter(x => x !== null).map(quote).join(', ');
    console.error(`\nColumns used: ${list} in ${ordersName}; ${quote(used.ga4)} in ${ga4Name}.`);
    for (const n of notes) console.error('Note: ' + n);
    return;
  }
  const startDay = x => x.drop && {
    day: x.drop.day,
    before: { inGa4: x.drop.ah, orders: x.drop.an },
    from: { inGa4: x.drop.bh, orders: x.drop.bn },
  };
  const count = x => ({ total: x.total, inGa4: x.hit, missing: x.miss.length, startDay: startDay(x), muchLower: x.pays.filter(p => p.bad).map(p => p.name) });
  // With no match at all the wrong column may have been read, so its values are not listed.
  if (r.total && !r.hit) notes.push('No order number matches, so the numbers are not listed. Check the selected ID columns, date range and store.');
  console.log(JSON.stringify({
    columns: used,
    orders: { total: r.total, inGa4: r.hit, missing: r.miss.length, leftOut: r.skip },
    dates: r.days.length ? { first: r.days[0], last: r.days[r.days.length - 1] } : null,
    someDatesNotRead: r.amb,
    startDay: startDay(r),
    paymentMethods: r.pays.map(p => ({ name: p.name, inGa4: p.hit, orders: p.n, muchLower: p.bad, tooFewToJudge: p.n < 10 })),
    statuses: w ? w.statuses.map(s => ({ name: s.name, inGa4: s.hit, orders: s.n, waitingForPayment: s.wait, countedAbove: s.counted })) : null,
    waitingForPayment: w && w.n ? {
      orders: w.n, inGa4: w.hit, missing: w.miss.length,
      missingOrderNumbers: w.withAll.hit ? w.miss : [],
      withoutThem: count(w.without), withAllOfThem: count(w.withAll),
    } : null,
    ga4: { rows: r.rows, transactionIds: r.ga, notInOrders: r.extra, countedMoreThanOnce: r.dup },
    missingOrderNumbers: r.hit ? r.miss : [],
    notes,
    report: text,
  }, null, 2));
}

try { run(process.argv.slice(2)); } catch (e) {
  if (!(e instanceof InputError)) throw e;
  console.error('Error: ' + e.message);
  process.exitCode = 2;
}
