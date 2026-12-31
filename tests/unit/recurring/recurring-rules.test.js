'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { dueDateForTemplate } = require('../../../src/domain/recurring/recurring-rules.js');

test('monthly recurrence clamps its due day to the last day of the month', () => {
  assert.equal(dueDateForTemplate({ frequency: 'monthly', day: 31 }, '2026-04'), '2026-04-30');
  assert.equal(dueDateForTemplate({ frequency: 'monthly', day: 31 }, '2024-02'), '2024-02-29');
  assert.equal(dueDateForTemplate({ frequency: 'monthly', day: 31 }, '2025-02'), '2025-02-28');
});

test('monthly recurrence respects inclusive start and end months', () => {
  const template = { frequency: 'monthly', day: 15, startMonth: '2026-03', endMonth: '2026-05' };
  assert.equal(dueDateForTemplate(template, '2026-02'), null);
  assert.equal(dueDateForTemplate(template, '2026-03'), '2026-03-15');
  assert.equal(dueDateForTemplate(template, '2026-05'), '2026-05-15');
  assert.equal(dueDateForTemplate(template, '2026-06'), null);
});

test('quarterly and annual recurrences only run in configured months', () => {
  const quarterly = { frequency: 'quarterly', day: 10, months: [1, 4, 7, 10] };
  assert.equal(dueDateForTemplate(quarterly, '2026-04'), '2026-04-10');
  assert.equal(dueDateForTemplate(quarterly, '2026-05'), null);
  const annual = { frequency: 'annual', day: 3, months: [9] };
  assert.equal(dueDateForTemplate(annual, '2026-09'), '2026-09-03');
  assert.equal(dueDateForTemplate(annual, '2026-10'), null);
});

test('one-off recurrence is emitted only in its exact month and day', () => {
  const template = { frequency: 'once', date: '2026-11-07', day: 7 };
  assert.equal(dueDateForTemplate(template, '2026-11'), '2026-11-07');
  assert.equal(dueDateForTemplate(template, '2026-10'), null);
});

test('unknown frequency and invalid month are rejected', () => {
  assert.equal(dueDateForTemplate({ frequency: 'weekly', day: 1 }, '2026-01'), null);
  assert.equal(dueDateForTemplate({ frequency: 'monthly', day: 1 }, '2026-13'), null);
  assert.equal(dueDateForTemplate({ frequency: 'monthly', day: 1 }, '2026-1'), null);
});


test('recurring transactions use explicit classification and never infer it from labels', () => {
  const templates = [
    { id: 'vat', accountId: 'pro', label: 'TVA 10', amount: -320, professionalCategory: 'vat', professionalTreatment: 'provision', frequency: 'monthly', day: 10, enabled: true },
    { id: 'social', accountId: 'pro', label: 'Charges Sociales 10', amount: -450, professionalCategory: 'social', professionalTreatment: 'effective', frequency: 'monthly', day: 10, enabled: true },
    { id: 'margin', accountId: 'pro', label: 'Marge', amount: -180, professionalCategory: 'provision', frequency: 'monthly', day: 10, enabled: true },
    { id: 'rent', accountId: 'pro', label: 'TVA loyer', amount: -900, frequency: 'monthly', day: 10, enabled: true }
  ];
  const rows = require('../../../src/domain/recurring/recurring-rules.js')
    .buildTransactionsForMonth(templates, [], '2026-11', { createId: (() => { let i = 0; return () => String(++i); })() });
  assert.deepEqual(rows.map(row => row.amount), [0, -450, 0, -900]);
  assert.deepEqual(rows.map(row => row.professionalAmount), [-320, 0, -180, -900]);
  assert.deepEqual(rows.map(row => row.professionalCategory), ['vat', 'social', 'provision', null]);
  assert.deepEqual(rows.map(row => row.professionalTreatment), ['provision', 'effective', null, null]);
});

test('recurring transfers create linked opposite movements and regenerate only missing legs', () => {
  const rules = require('../../../src/domain/recurring/recurring-rules.js');
  const template = { id: 't', accountId: 'a', transferAccountId: 'b', label: 'Épargne', amount: 125, frequency: 'monthly', day: 5, enabled: true };
  let id = 0;
  const options = { createId: () => String(++id), now: () => 100 };
  const rows = rules.buildTransactionsForMonth([template], [], '2027-01', options);
  assert.deepEqual(rows.map(r => [r.accountId, r.amount, r.transferRole, r.transferAccountId]), [
    ['a', -125, 'outgoing', 'b'], ['b', 125, 'incoming', 'a']
  ]);
  assert.equal(rows[0].transferId, rows[1].transferId);
  assert.notEqual(rows[0].recurringKey, rows[1].recurringKey);
  assert.equal(rules.buildTransactionsForMonth([template], rows, '2027-01', options).length, 0);
  assert.deepEqual(rules.buildTransactionsForMonth([template], [rows[0]], '2027-01', options).map(r => r.transferRole), ['incoming']);
  assert.equal(rules.buildTransactionsForMonth([{ ...template, transferAccountId: 'a' }, { ...template, amount: -1 }], [], '2027-01', options).length, 0);
});
