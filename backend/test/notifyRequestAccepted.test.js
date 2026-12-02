const test = require('node:test');
const assert = require('node:assert/strict');
const { notifyRequestAccepted } = require('../utils/notifyRequestAccepted');

const OPERATOR_ID = '3f2b8c1e-9a4d-4e6f-8b1a-2c3d4e5f6a7b';
const listing = { machine_type: 'vending', city: 'Orlando', address: '123 Secret Ave' };

function fakeClient(result) {
  const calls = [];
  return {
    calls,
    from(table) {
      return {
        insert: async (rows) => {
          calls.push({ table, rows });
          if (result instanceof Error) {throw result;}
          return result;
        },
      };
    },
  };
}

function silenceErrors(t) {
  const logged = [];
  t.mock.method(console, 'error', (...args) => logged.push(args));
  return logged;
}

test('notifyRequestAccepted inserts one built row into notifications', async () => {
  const client = fakeClient({ error: null });
  const result = await notifyRequestAccepted(client, { operatorId: OPERATOR_ID, listing });
  assert.deepEqual(result, { ok: true });
  assert.equal(client.calls.length, 1);
  assert.equal(client.calls[0].table, 'notifications');
  assert.deepEqual(client.calls[0].rows, [{
    user_id: OPERATOR_ID,
    type: 'request_accepted',
    title: 'Request accepted',
    body: 'Your request for the vending machine listing in Orlando was accepted.',
    link: '/dashboard',
  }]);
});

test('notifyRequestAccepted returns ok false on an error result and logs it', async (t) => {
  const logged = silenceErrors(t);
  const client = fakeClient({ error: { message: 'insert denied' } });
  assert.deepEqual(await notifyRequestAccepted(client, { operatorId: OPERATOR_ID, listing }), { ok: false });
  assert.equal(logged.length, 1);
});

test('notifyRequestAccepted swallows a client that throws', async (t) => {
  const logged = silenceErrors(t);
  const client = fakeClient(new Error('network down'));
  assert.deepEqual(await notifyRequestAccepted(client, { operatorId: OPERATOR_ID, listing }), { ok: false });
  assert.equal(logged.length, 1);
});

test('notifyRequestAccepted skips the insert for an invalid operator id', async (t) => {
  const logged = silenceErrors(t);
  const client = fakeClient({ error: null });
  assert.deepEqual(await notifyRequestAccepted(client, { operatorId: 'nope', listing }), { ok: false });
  assert.equal(client.calls.length, 0);
  assert.equal(logged.length, 1);
});
