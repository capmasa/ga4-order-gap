import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, sample } from '../skills/ga4-order-gap/scripts/core.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const scripts = join(root, 'skills/ga4-order-gap/scripts');
const dir = mkdtempSync(join(tmpdir(), 'ga4-order-gap-'));
let count = 0;
const file = (text, name = `f${++count}.csv`) => { const p = join(dir, name); writeFileSync(p, text); return p; };
const cli = (...args) => {
  const r = spawnSync(process.execPath, [join(scripts, 'compare.mjs'), ...args], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
};
const json = (...args) => { const r = cli(...args, '--json'); assert.equal(r.code, 0, r.err); return JSON.parse(r.out); };
const fails = (r, pattern) => {
  assert.equal(r.code, 2, r.out + r.err);
  assert.equal(r.out, '');
  assert.equal(r.err.trim().split('\n').length, 1, r.err);
  assert.match(r.err, pattern);
};
const example = n => join(root, 'examples', n);
const GA = 'Transaction ID,Ecommerce purchases\n';

test('the calculation is the shared source of the web page, unchanged', () => {
  // SHA-256 of the calculation. The web page uses the same code, so change both together.
  const core = readFileSync(join(scripts, 'core.mjs'), 'utf8');
  const hash = createHash('sha256').update(core.slice(0, core.lastIndexOf('export {')).trim()).digest('hex');
  assert.equal(hash, '9fc98db866b9ee8ccaf6e62f66884d5eac6a373f9a491a16e90c7b0aeab03db9');
});

test('the example gives the text the web page gives', () => {
  // examples/output.txt was written by the code of the web page
  const [orders, ga4] = sample();
  assert.equal(readFileSync(example('orders.csv'), 'utf8'), orders + '\n');
  assert.equal(readFileSync(example('ga4.csv'), 'utf8'), ga4 + '\n');
  const r = cli(example('orders.csv'), example('ga4.csv'));
  assert.equal(r.code, 0);
  assert.equal(r.out, readFileSync(example('output.txt'), 'utf8'));
  assert.match(r.err, /Columns used: "Name", "Created at", "Payment Method", "Financial Status"/);
});

test('--json has the same numbers', () => {
  const r = json(example('orders.csv'), example('ga4.csv'));
  assert.deepEqual(r.orders, { total: 137, inGa4: 108, missing: 29, leftOut: 3 });
  assert.deepEqual(r.startDay, { day: '2026-11-15', before: { inGa4: 64, orders: 68 }, from: { inGa4: 44, orders: 69 } });
  assert.deepEqual(r.paymentMethods.filter(p => p.muchLower).map(p => p.name), ['Klarna']);
  assert.equal(r.missingOrderNumbers.length, 29);
  assert.equal(r.report + '\n', readFileSync(example('output.txt'), 'utf8'));
});

test('finds the columns of Shopify and WooCommerce exports', () => {
  const ga4 = file(GA + '#1001,1\n5001,1\n');
  const shopify = file('Name,Email,Financial Status,Paid at,Subtotal,Created at,Lineitem name,Billing Name,Payment Method,Id\n' +
    '#1001,a@example.com,paid,2026-11-01 10:00:00 +0000,10,2026-11-01 10:00:00 +0000,Cup,Made Up,Card,9001\n' +
    '#1001,a@example.com,,,,2026-11-01 10:00:00 +0000,Plate,,,\n' +
    '#1002,b@example.com,paid,2026-11-02 10:00:00 +0000,10,2026-11-02 10:00:00 +0000,Cup,Made Up,Card,9002\n');
  const s = json(shopify, ga4);
  assert.deepEqual(s.columns, { order: 'Name', date: 'Created at', payment: 'Payment Method', status: 'Financial Status', ga4: 'Transaction ID' });
  assert.deepEqual(s.missingOrderNumbers, ['1002']);
  const woo = file('Date,Order #,N. Revenue (formatted),Status,Customer,Customer type,Product(s),Items sold,Coupon(s),Net Sales,Attribution,Payment method\n' +
    '2026-11-01 10:00:00,5001,$10,completed,Made Up,new,1× Cup,1,,10,Direct,Card\n' +
    '2026-11-02 10:00:00,5002,$10,processing,Made Up,new,1× Cup,1,,10,Direct,PayPal\n');
  const w = json(woo, ga4);
  assert.deepEqual(w.columns, { order: 'Order #', date: 'Date', payment: 'Payment method', status: 'Status', ga4: 'Transaction ID' });
  assert.deepEqual(w.missingOrderNumbers, ['5002']);
});

test('columns can be given by name, position or none', () => {
  const orders = file('Ref,When,Paid with,Date\nA1,2026-11-01,Card,2025-01-01\nA2,2026-11-02,PayPal,2025-01-01\n');
  const ga4 = file('Key,Ecommerce purchases\nA1,1\n');
  const r = json(orders, ga4, '--order-col', 'ref', '--date-col', '2', '--payment-col', 'Paid with', '--ga4-col', '1');
  assert.deepEqual(r.columns, { order: 'Ref', date: 'When', payment: 'Paid with', status: null, ga4: 'Key' });
  assert.deepEqual(r.missingOrderNumbers, ['A2']);
  assert.equal(json(orders, ga4, '--order-col', 'Ref', '--ga4-col', 'Key', '--date-col', 'none').dates, null);
  fails(cli(orders, ga4, '--order-col', 'Nope'), /no column "Nope" \(--order-col\)\. Columns in the file: Ref, When/);
});

test('a missing column is named, with the fix', () => {
  const orders = file('Ref,When\nA1,2026-11-01\n'), ga4 = file(GA + 'A1,1\n');
  fails(cli(orders, ga4), /No order number column found in .*--order-col.*Columns in the file: Ref, When/);
  fails(cli(file('Order ID\nA1\n'), file('Page,Views\n/x,1\n')), /No transaction ID column found in .*"Transaction ID".*--ga4-col/);
  const r = json(file('Order ID\nA1\n'), ga4);
  assert.equal(r.notes.length, 2);
  assert.match(r.notes.join(), /No date column.*No payment method column/);
});

test('personal details in the file are not repeated', () => {
  const ga4 = file(GA + '1,1\n');
  const names = cli(file('Name,Email\nMade Up,a@example.com\nSomeone Else,b@example.com\n'), ga4);
  fails(names, /"Name" .* does not hold order numbers/);
  const headless = cli(file('77,Made Up,a@example.com\n78,Someone Else,b@example.com\n'), ga4);
  fails(headless, /does not look like column names/);
  for (const r of [names, headless]) assert.doesNotMatch(r.err, /Made Up|Someone|example\.com/);
  const none = json(file('Order ID,Email\n8,a@example.com\n9,b@example.com\n'), ga4, '--order-col', 'Email');
  assert.doesNotMatch(JSON.stringify(none), /example\.com/);
});

test('empty and broken input gives one line, not a stack trace', () => {
  const orders = file('Order ID\n1\n'), ga4 = file(GA + '1,1\n');
  fails(cli(file(''), ga4), /is empty/);
  fails(cli(orders, file('\uFEFF\n\n')), /is empty/);
  fails(cli(file(',,\n,,\n'), ga4), /is empty/);
  fails(cli(orders, file(GA)), /no rows below the column names/);
  fails(cli(file(Buffer.from('PK\x03\x04\x00\x00')), ga4), /not a plain UTF-8 CSV/);
  fails(cli(join(dir, 'absent.csv'), ga4), /Cannot open absent\.csv \(ENOENT\)/);
  fails(cli(orders), /Two files are needed/);
  fails(cli(orders, ga4, '--wat'), /--wat/);
  fails(cli(ga4, orders), /looks like the GA4 file/);
  fails(cli(file('Order ID,Note\n1,"never closed\n2,x\n'), ga4), /not closed correctly/);
});

test('quotes, commas and line breaks inside fields', () => {
  const orders = file('\uFEFFOrder ID,Note,Payment Method,Date\r\n' +
    '1,"Leave at door,\r\nring ""twice""",Card,2026-11-01\r\n' +
    '2,"a, b","Card, saved",2026-11-02\r\n');
  const r = json(orders, file('"Transaction ID","Ecommerce purchases"\r\n"1","1"\r\n'));
  assert.equal(r.orders.total, 2);
  assert.deepEqual(r.missingOrderNumbers, ['2']);
  assert.deepEqual(r.paymentMethods.map(p => p.name).sort(), ['Card', 'Card, saved']);
});

test('several GA4 files are read as one', () => {
  const orders = file('Order ID\n1\n2\n3\n');
  const one = file('# Week 1\n' + GA + '1,1\n'), two = file('# Week 2\n' + GA + '2,1\n');
  const r = json(orders, one, two);
  assert.deepEqual(r.missingOrderNumbers, ['3']);
  assert.equal(r.ga4.rows, 2);
  fails(cli(orders, one, file('Date,Transaction ID\n2026-11-01,2\n')), /different columns/);
});

// Regression tests for mistakes in earlier versions of the calculation.
test('1: a cancelled order with several rows is left out once', () => {
  const ga4 = file(GA + '1,1\n');
  const after = json(file('Name,Financial Status\n#1,paid\n#1,\n#2,voided\n#2,\n#2,\n'), ga4);
  assert.deepEqual(after.orders, { total: 1, inGa4: 1, missing: 0, leftOut: 1 });
  const before = json(file('Name,Financial Status\n#1,paid\n#2,\n#2,voided\n'), ga4);
  assert.deepEqual(before.orders, { total: 1, inGa4: 1, missing: 0, leftOut: 1 });
});

test('2: "Order ID" is chosen over a customer "Name"', () => {
  const r = json(file('Name,Order ID\nMade Up,1\nSomeone Else,2\n'), file(GA + '1,1\n'));
  assert.equal(r.columns.order, 'Order ID');
  assert.deepEqual(r.missingOrderNumbers, ['2']);
});

test('3: day and month order comes from a number above 12, or no start day is given', () => {
  const ga4 = file(GA + '1,1\n');
  const dates = (a, b) => json(file(`Order ID,Date\n1,${a}\n2,${b}\n`), ga4);
  assert.deepEqual(dates('11/05/2026', '11/13/2026').dates, { first: '2026-11-05', last: '2026-11-13' });
  assert.deepEqual(dates('05/11/2026 10:00', '13/11/2026 10:00').dates, { first: '2026-11-05', last: '2026-11-13' });
  for (const r of [dates('11/05/2026', '11/06/2026'), dates('13/11/2026', '11/13/2026')]) {
    assert.equal(r.someDatesNotRead, true);
    assert.equal(r.dates, null);
    assert.equal(r.startDay, null);
    assert.match(r.report, /Start day not checked: .*day first or month first/);
    assert.doesNotMatch(r.notes.join(), /could not be read/);
  }
  assert.deepEqual(dates('20261105', '20261113').dates, { first: '2026-11-05', last: '2026-11-13' });
  assert.match(dates('20260230', '20261313').notes.join(), /2 rows have a date in "Date" that could not be read/);
});

test('4: a file with only separators is called empty', () => {
  assert.deepEqual(parse(',,\n,,'), { head: [], rows: [] });
  fails(cli(file(',,\n,,\n'), file(GA + '1,1\n')), /is empty/);
});

test('5: "Items purchased" is not read as the number of purchases', () => {
  const r = json(file('Order ID\n1\n2\n'), file('Transaction ID,Items purchased,Ecommerce purchases\n1,3,1\n2,1,2\n'));
  assert.equal(r.ga4.countedMoreThanOnce, 1);
});

test('6: "Created at" is chosen over an earlier "Paid at"', () => {
  const r = json(file('Name,Paid at,Created at\n#1,2026-11-09,2026-11-01\n'), file(GA + '1,1\n'));
  assert.equal(r.columns.date, 'Created at');
  assert.deepEqual(r.dates, { first: '2026-11-01', last: '2026-11-01' });
});

test('7: an order number column is chosen over a customer "Name" in more files', () => {
  for (const column of ['注文番号', '注文ID', 'Order']) {
    const r = json(file(`Name,${column}\nMade Up,1\nSomeone Else,2\n`), file(GA + '1,1\n'));
    assert.equal(r.columns.order, column);
    assert.deepEqual(r.missingOrderNumbers, ['2']);
  }
});

test('8: dates with a two-digit year are not read, and the report says why', () => {
  const r = json(file('Order ID,Date\n1,11/05/26\n2,11/13/26\n'), file(GA + '1,1\n'));
  assert.equal(r.dates, null);
  assert.equal(r.startDay, null);
  assert.match(r.report, /Start day not checked: .*11\/05\/26/);
  assert.doesNotMatch(r.notes.join(), /could not be read/);
});

test('9: a start day and "not checked" are never reported together', () => {
  let orders = 'Order ID,Date\n', ga4 = GA;
  for (let i = 0; i < 60; i++) {
    orders += `${i + 1},${i === 59 ? '11/05/2026' : `2026-11-${String(1 + Math.floor(i / 3)).padStart(2, '0')}`}\n`;
    if (i < 30) ga4 += `${i + 1},1\n`;
  }
  const r = json(file(orders), file(ga4));
  assert.equal(r.startDay.day, '2026-11-11');
  assert.match(r.report, /Started around 2026-11-11.*\nSome dates were left out: /);
  assert.doesNotMatch(r.report, /Start day not checked/);
});

test('10: "First time purchasers" is not read as the number of purchases', () => {
  const orders = file('Order ID\n1\n2\n');
  const r = json(orders, file('Transaction ID,First time purchasers,Ecommerce purchases\n1,1,1\n2,0,1\n'));
  assert.deepEqual(r.orders, { total: 2, inGa4: 2, missing: 0, leftOut: 0 });
  fails(cli(orders, file('Transaction ID,First time purchasers\n1,1\n2,0\n')), /purchase metric/);
});

// Orders waiting for payment. 90 made-up orders, 5 a day. Every third is a bank
// transfer, and the 10 transfers of the last 6 days are not paid yet.
const shop = (status, statusOfRest = 'processing') => Array.from({ length: 90 }, (_, i) => {
  const d = 1 + Math.floor(i / 5), bank = i % 3 === 0;
  return { n: 5001 + i, day: `2026-11-${String(d).padStart(2, '0')}`, pay: bank ? 'Bank transfer' : 'Card', status: bank && d > 12 ? status : statusOfRest };
});
const ordersFile = list => file('Date,Order #,Status,Payment method\n' + list.map(o => `${o.day},${o.n},${o.status},${o.pay}\n`).join(''));
const ga4File = list => file(GA + list.map(o => `${o.n},1\n`).join(''));
const isPaid = o => o.status === 'processing';

test('waiting: the example matches its saved output', () => {
  const r = cli(example('waiting-orders.csv'), example('waiting-ga4.csv'));
  assert.equal(r.out, readFileSync(example('waiting-output.txt'), 'utf8'));
  assert.ok(readFileSync(join(root, 'README.md'), 'utf8').includes(r.out.slice(r.out.indexOf('Orders still waiting')).trim()));
});

test('waiting: on-hold, store sends at checkout', () => {
  const list = shop('on-hold'), r = json(ordersFile(list), ga4File(list));
  assert.deepEqual(r.orders, { total: 90, inGa4: 90, missing: 0, leftOut: 0 });
  assert.match(r.report, /- on-hold: 10 of 10 in GA4 \(100%\), counted above/);
});

test('waiting: on-hold, store sends after payment', () => {
  const list = shop('on-hold'), r = json(ordersFile(list), ga4File(list.filter(isPaid)));
  // The first count is as before: it names a day and a payment method.
  assert.deepEqual(r.orders, { total: 90, inGa4: 80, missing: 10, leftOut: 0 });
  assert.equal(r.startDay.day, '2026-11-13');
  assert.deepEqual(r.waitingForPayment.withoutThem, { total: 80, inGa4: 80, missing: 0, startDay: null, muchLower: [] });
  assert.deepEqual(r.waitingForPayment.withAllOfThem.muchLower, ['Bank transfer']);
  assert.equal(r.waitingForPayment.missingOrderNumbers.length, 10);
});

test('waiting: pending orders that GA4 has, or does not have, are told apart', () => {
  const list = shop('pending'), orders = ordersFile(list);
  const sent = json(orders, ga4File(list)), unsent = json(orders, ga4File(list.filter(isPaid)));
  for (const r of [sent, unsent]) {
    assert.deepEqual(r.orders, { total: 80, inGa4: 80, missing: 0, leftOut: 10 });
    assert.equal(r.ga4.notInOrders, 0);
  }
  assert.match(sent.report, /- pending: 10 of 10 in GA4 \(100%\), left out above/);
  assert.match(unsent.report, /- pending: 0 of 10 in GA4 \(0%\), left out above/);
  assert.equal(unsent.waitingForPayment.withAllOfThem.missing, 10);
});

test('waiting: a Shopify order with several rows counts once', () => {
  const orders = file('Name,Financial Status,Payment Method\n#1,paid,Card\n#2,pending,Bank Deposit\n#2,,\n#3,voided,Card\n#3,,\n');
  const r = json(orders, file(GA + '#1,1\n#2,1\n#3,1\n'));
  assert.deepEqual(r.statuses.map(s => [s.name, s.inGa4, s.orders, s.waitingForPayment, s.countedAbove]),
    [['paid', 1, 1, false, true], ['pending', 1, 1, true, false], ['voided', 1, 1, false, false]]);
});

test('waiting: every order pending is not called a wrong column', () => {
  const list = shop('pending', 'pending'), r = cli(ordersFile(list), ga4File(list));
  assert.match(r.out, /^No orders to compare: all 90 are cancelled, failed, pending or draft\./);
  assert.match(r.out, /Without them: no orders to compare\.\n- With all of them: GA4 has 90 of 90/);
});

test('waiting: nothing is added without such orders', () => {
  const r = json(example('orders.csv'), example('ga4.csv'));
  assert.equal(r.waitingForPayment, null);
  assert.doesNotMatch(r.report, /waiting for payment/);
  assert.equal(json(file('Order ID\n1\n'), file(GA + '1,1\n')).statuses, null);
});

const ids = 'Order ID\n';
const dated = 'Order ID,Date\n1,20261101\n';
const at = 'Transaction ID,Purchases,Date\n';
const warning = 'The two files have not been verified to cover the same period and store.';
for (const [label, a, b, pattern, ...options] of [
  ['same input', GA+'1,1', GA+'1,1', /same CSV/],
  ['missing metric', ids+'1', 'Transaction ID\n1', /purchase metric/],
  ['metric without ID', ids+'1', 'Transactions\n1', /No transaction ID/],
  ['possible customer', 'Name\nuser1', GA+'1,1', /customer names/],
  ['disjoint dates', dated, at+'1,1,20261102', /do not overlap/],
  ['hidden dates', dated, at+'1,1,2026-11-02', /do not overlap/, '--date-col', 'none'],
  ['different shops', 'Order ID,Store ID\n1,a', GA.trim()+',Shop ID\n1,1,b', /store identifiers/],
  ['half over seven days', dated+'2,20261102', at+'1,1,20261109\n2,1,20261102', /half/],
  ['order case collision', ids+'Aa\naa', GA+'Aa,1', /letter case/],
  ['GA case collision', ids+'Aa', GA+'Aa,1\naa,1', /letter case/],
  ['order reused', dated+'1,20261102', GA+'1,1', /different dates/],
  ['transaction reused', ids+'1', at+'1,1,20261101\n1,1,20261102', /different dates/],
]) test(label, () => fails(cli(file(a), file(b), ...options, '--json'), pattern));

for (const [metric, values] of [
  ['Purchases','0'], ['Transactions','0'], ['Event count,Ecommerce purchases','1,0'],
  ['Transactions,購入数','1,0'], ['Ecommerce purchases','invalid'],
]) test('ignore non-purchases in '+metric, () => {
  const r = json(file(ids+'1'), file('Transaction ID,'+metric+'\n1,'+values));
  assert.equal(r.orders.inGa4, 0);
  assert.equal(r.ga4.transactionIds, 0);
});

test('waiting uses positive counts only', () => {
  const r = json(file('Order ID,Status\n1,on-hold\n2,paid'), file('Transaction ID,Transactions\n1,0\n2,1'));
  assert.equal(r.waitingForPayment.inGa4, 0);
  assert.equal(r.statuses[0].inGa4, 0);
});

test('case is significant across files', () => {
  assert.deepEqual(json(file(ids+'Aa\n#2'), file(GA+'aa,1\n2.0,1')).missingOrderNumbers, ['Aa']);
});

test('zero matches prompts checks without exposing values', () => {
  const r = json(file(ids+'Secret'), file(GA+'2,1'));
  assert.match(r.report, /Check the selected ID columns, date range and store/);
  assert.doesNotMatch(JSON.stringify(r), /Secret/);
});

test('warning directly below summary even with zero matches', () => {
  for (const id of ['1','2']) assert.equal(json(file(dated), file(GA+id+',1')).report.split('\n')[1], warning);
});

test('exclude POS, drafts, renewals and flagged orders', () => {
  const r = json(file('Order ID,Source,Test\n1,pos,no\n2,draft,no\n3,subscription_renewal,no\n4,web,yes\n5,web,no'), file(GA+'5,1'));
  assert.deepEqual(r.orders, {total:1, inGa4:1, missing:0, leftOut:4});
});

test('ignore duplicates on excluded orders', () => {
  assert.equal(json(file('Order ID,Status\n1,voided\n2,paid'), file(GA+'1,2\n2,1')).ga4.countedMoreThanOnce, 0);
});

test('mixed payment orders count only in total', () => {
  const r = json(file('Order ID,Payment\n1,Card\n1,Cash'), file(GA+'1,1'));
  assert.equal(r.orders.total, 1);
  assert.deepEqual(r.paymentMethods, []);
  assert.match(r.report, /multiple methods: 1/);
});

test('exactly seven days is allowed and verified ranges need no warning', () => {
  const r = json(file(dated+'2,20261102'), file(at+'1,1,20261108\n2,1,20261102'));
  assert.equal(r.orders.inGa4, 2);
  assert.equal(r.report.includes(warning), false);
});

test('positive Transactions count with the metric first', () => {
  const r = json(file(ids+'7'), file('Transactions,Transaction ID\n2,7'));
  assert.equal(r.orders.inGa4, 1);
  assert.equal(r.ga4.countedMoreThanOnce, 1);
});

test('a quotation mark that is not closed stops the comparison instead of losing rows', () => {
  const ga = file(GA + '1001,1\n1003,1\n');
  const head = 'Order Number,Order Status,Date\n1001,completed,2026-12-01\n';
  fails(cli(file(head + '1002,"completed,2026-12-02\n1003,completed,2026-12-03\n1004,completed,2026-12-04\n'), ga), /not closed correctly/);
  fails(cli(file(head + '1002,"completed,2026-12-02\n1003,"completed,2026-12-03\n1004,completed,2026-12-04\n'), ga), /not closed correctly/);
  fails(cli(file(head + '1003,completed,2026-12-03\n'), file(GA + '1001,1\n"1003,1\n')), /not closed correctly/);
});

test('valid quotes still work: line breaks, doubled quotes, inch marks and spaces', () => {
  const r = json(file('Order Number,Note,Date\n1001,"two\nlines, and ""quotes""",2026-12-01\n1002,TV 24",2026-12-02\n1003,"ok" ,2026-12-03\n'), file(GA + '1001,1\n1003,1\n'));
  assert.deepEqual([r.orders.total, r.orders.inGa4, r.missingOrderNumbers], [3, 2, ['1002']]);
});

test('a status column with an unusual name is pointed out and can be chosen', () => {
  const o = file('Order Number,State,Date\n1001,completed,2026-12-01\n1002,Cancelled,2026-12-02\n1003,completed,2026-12-03\n'), ga = file(GA + '1001,1\n1003,1\n');
  const a = json(o, ga);
  assert.equal(a.orders.total, 3);
  assert.ok(a.notes.some(n => /--status-col "State"/.test(n)));
  const b = json(o, ga, '--status-col', 'State');
  assert.deepEqual([b.orders.total, b.orders.leftOut, b.orders.missing], [2, 1, 0]);
});
