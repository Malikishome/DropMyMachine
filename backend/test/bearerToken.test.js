const test = require('node:test');
const assert = require('node:assert/strict');

const { bearerToken } = require('../utils/bearerToken');

test('bearerToken returns the token from a Bearer header', () => {
  assert.equal(bearerToken('Bearer abc.def.ghi'), 'abc.def.ghi');
  assert.equal(bearerToken('bearer abc'), 'abc');
});

test('bearerToken returns null for anything else', () => {
  for (const header of [undefined, '', 'Bearer', 'Bearer ', 'abc', 'x y', 'Basic abc', 'Bearer a b']) {
    assert.equal(bearerToken(header), null, JSON.stringify(header));
  }
});
