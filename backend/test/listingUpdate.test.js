const test = require('node:test');
const assert = require('node:assert/strict');
const { guardFilledStatus } = require('../utils/listingUpdate');

function fakeQuery() {
  const calls = [];
  const query = { neq: (...args) => { calls.push(args); return query; } };
  return { query, calls };
}

test('a status change excludes filled rows', () => {
  const { query, calls } = fakeQuery();
  assert.equal(guardFilledStatus(query, { status: 'active' }), query);
  assert.deepEqual(calls, [['status', 'filled']]);
});

test('pausing is guarded the same way', () => {
  const { query, calls } = fakeQuery();
  guardFilledStatus(query, { status: 'paused' });
  assert.deepEqual(calls, [['status', 'filled']]);
});

test('an update without status is left alone', () => {
  const { query, calls } = fakeQuery();
  assert.equal(guardFilledStatus(query, { description: 'New text', photo_url: null }), query);
  assert.deepEqual(calls, []);
});
