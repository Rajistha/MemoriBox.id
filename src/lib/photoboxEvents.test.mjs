import test from 'node:test';
import assert from 'node:assert/strict';
import { eventDays, validateEvent, summarizeTransactions, MAX_EVENT_DAYS } from './photoboxEvents.js';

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
