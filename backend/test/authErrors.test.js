const test = require('node:test');
const assert = require('node:assert/strict');

const { isAuthRejection } = require('../utils/authErrors');

test('isAuthRejection is true for a 4xx rejection of the token', () => {
  for (const status of [400, 401, 403, 404, 422]) {
    assert.equal(isAuthRejection({ status }), true, `status ${status}`);
  }
});

test('isAuthRejection is false for rate limits, server errors and network failures', () => {
  for (const status of [0, 429, 500, 502, 503, 504]) {
    assert.equal(isAuthRejection({ status }), false, `status ${status}`);
  }
});

test('isAuthRejection is false without a numeric status', () => {
  for (const error of [{}, { status: undefined }, { status: '401' }, null, undefined]) {
    assert.equal(isAuthRejection(error), false, JSON.stringify(error));
  }
});
