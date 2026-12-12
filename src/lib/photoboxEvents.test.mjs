import test from 'node:test';
import assert from 'node:assert/strict';
import { eventDays, validateEvent, summarizeTransactions, paperOf, reportBreakdown, MAX_EVENT_DAYS } from './photoboxEvents.js';

const other = { id: 'a', name: 'Nikahan', branchIds: [1, 2], startDate: '2026-12-10', endDate: '2026-12-12' };
const draft = (o = {}) => ({ name: 'Expo', branchIds: [3], startDate: '2026-12-10', endDate: '2026-12-11', ...o });

test('eventDays lists every date inclusive across a year boundary', () => {
  assert.deepEqual(eventDays('2026-12-30', '2027-01-02'), ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
});

test('eventDays returns one date for a single-day event', () => {
  assert.deepEqual(eventDays('2026-12-12', '2026-12-12'), ['2026-12-12']);
});

test('validateEvent rejects an empty name', () => {
  assert.equal(validateEvent(draft({ name: '  ' }), []).ok, false);
});

test('validateEvent rejects an event without branches', () => {
  assert.equal(validateEvent(draft({ branchIds: [] }), []).ok, false);
});

test('validateEvent rejects end before start', () => {
  assert.equal(validateEvent(draft({ startDate: '2026-12-12', endDate: '2026-12-11' }), []).ok, false);
});

test('validateEvent rejects ranges longer than MAX_EVENT_DAYS', () => {
  assert.equal(MAX_EVENT_DAYS, 92);
  assert.equal(validateEvent(draft({ startDate: '2026-01-01', endDate: '2026-04-03' }), []).ok, false); // 93 hari
  assert.equal(validateEvent(draft({ startDate: '2026-01-01', endDate: '2026-04-02' }), []).ok, true); // 92 hari
});

test('validateEvent accepts a single-day event', () => {
  assert.equal(validateEvent(draft({ startDate: '2026-12-12', endDate: '2026-12-12' }), []).ok, true);
});

test('validateEvent flags a shared branch on a shared boundary day and names the other event', () => {
  const r = validateEvent(draft({ branchIds: [2], startDate: '2026-12-12', endDate: '2026-12-13' }), [other]);
  assert.equal(r.ok, false);
  assert.match(r.error, /Nikahan/);
});

test('validateEvent allows a different branch on the same dates', () => {
  assert.equal(validateEvent(draft({ branchIds: [3], startDate: '2026-12-10', endDate: '2026-12-12' }), [other]).ok, true);
});

test('validateEvent allows the same branch on non-overlapping dates', () => {
  assert.equal(validateEvent(draft({ branchIds: [2], startDate: '2026-12-13', endDate: '2026-12-14' }), [other]).ok, true);
});

test('validateEvent ignores the event being edited', () => {
  assert.equal(validateEvent({ ...other, endDate: '2026-12-13' }, [other]).ok, true);
});

test('summarizeTransactions counts only SUCCESS and treats each as one sheet', () => {
  const txs = [
    { paymentStatus: 'SUCCESS', price: 50000 },
    { paymentStatus: 'SUCCESS', price: '20000' },
    { paymentStatus: 'PENDING', price: 30000 },
  ];
  assert.deepEqual(summarizeTransactions(txs), { revenue: 70000, count: 2, paper: 2 });
});

test('summarizeTransactions returns zeros for no transactions', () => {
  assert.deepEqual(summarizeTransactions([]), { revenue: 0, count: 0, paper: 0 });
});

test('paperOf counts an additional print as price divided by the branch print price', () => {
  const tx = { type: 'ADDITIONAL_PRINT', paymentStatus: 'SUCCESS', price: '30000', _branchId: 7 };
  assert.equal(paperOf(tx, { 7: 10000 }), 3);
});

test('paperOf counts a photo transaction as one sheet', () => {
  assert.equal(paperOf({ type: 'PHOTO_BOX', paymentStatus: 'SUCCESS', price: 50000, _branchId: 7 }, { 7: 10000 }), 1);
});

test('paperOf falls back to one sheet when the branch print price is unknown or zero', () => {
  const tx = { type: 'ADDITIONAL_PRINT', paymentStatus: 'SUCCESS', price: 30000, _branchId: 9 };
  assert.equal(paperOf(tx, {}), 1);
  assert.equal(paperOf(tx, { 9: 0 }), 1);
});

test('paperOf never returns less than one sheet for an additional print', () => {
  assert.equal(paperOf({ type: 'ADDITIONAL_PRINT', paymentStatus: 'SUCCESS', price: 1000, _branchId: 7 }, { 7: 10000 }), 1);
});

test('paperOf is zero for a transaction that was not paid', () => {
  assert.equal(paperOf({ type: 'ADDITIONAL_PRINT', paymentStatus: 'PENDING', price: 30000, _branchId: 7 }, { 7: 10000 }), 0);
});

test('summarizeTransactions adds the extra sheets of additional prints to the paper total', () => {
  const txs = [
    { type: 'PHOTO_BOX', paymentStatus: 'SUCCESS', price: 50000, _branchId: 7 },
    { type: 'ADDITIONAL_PRINT', paymentStatus: 'SUCCESS', price: 30000, _branchId: 7 },
    { type: 'ADDITIONAL_PRINT', paymentStatus: 'PENDING', price: 20000, _branchId: 7 },
  ];
  assert.deepEqual(summarizeTransactions(txs, { 7: 10000 }), { revenue: 80000, count: 2, paper: 4 });
});

const reportRows = [
  { type: 'PHOTO_BOX', paymentStatus: 'SUCCESS', price: 50000, _day: '2026-12-10', _branchId: 1, branchInformationName: 'Booth A' },
  { type: 'ADDITIONAL_PRINT', paymentStatus: 'SUCCESS', price: 30000, _day: '2026-12-10', _branchId: 1, branchInformationName: 'Booth A' },
  { type: 'PHOTO_BOX', paymentStatus: 'SUCCESS', price: 40000, _day: '2026-12-11', _branchId: 2, branchInformationName: 'Booth B' },
  { type: 'PHOTO_BOX', paymentStatus: 'PENDING', price: 40000, _day: '2026-12-11', _branchId: 2, branchInformationName: 'Booth B' },
];
const days = ['2026-12-10', '2026-12-11', '2026-12-12'];
const prices = { 1: 10000, 2: 10000 };
const pick = ({ revenue, count, photoCount, printCount, printSheets, paper, unpaid }) => ({ revenue, count, photoCount, printCount, printSheets, paper, unpaid });

test('reportBreakdown totals separate photos from additional prints and count unpaid ones', () => {
  const r = reportBreakdown(reportRows, days, prices);
  assert.deepEqual(pick(r.total), { revenue: 120000, count: 3, photoCount: 2, printCount: 1, printSheets: 3, paper: 5, unpaid: 1 });
});

test('reportBreakdown lists every event day, including days without transactions', () => {
  const r = reportBreakdown(reportRows, days, prices);
  assert.deepEqual(r.perDay.map((d) => d.day), days);
  assert.deepEqual(pick(r.perDay[0]), { revenue: 80000, count: 2, photoCount: 1, printCount: 1, printSheets: 3, paper: 4, unpaid: 0 });
  assert.deepEqual(pick(r.perDay[2]), { revenue: 0, count: 0, photoCount: 0, printCount: 0, printSheets: 0, paper: 0, unpaid: 0 });
});

test('reportBreakdown groups by branch with the highest revenue first', () => {
  const r = reportBreakdown(reportRows, days, prices);
  assert.deepEqual(r.perBranch.map((b) => [b.name, b.revenue, b.paper]), [['Booth A', 80000, 4], ['Booth B', 40000, 1]]);
});

test('reportBreakdown handles no rows', () => {
  const r = reportBreakdown([], days, prices);
  assert.equal(r.total.revenue, 0);
  assert.deepEqual(r.perBranch, []);
  assert.equal(r.perDay.length, 3);
});
