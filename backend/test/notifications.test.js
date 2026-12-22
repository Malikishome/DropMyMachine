const test = require('node:test');
const assert = require('node:assert/strict');
const { NOTIFICATION_TYPES, buildNotification, buildAcceptedNotification } = require('../utils/notifications');

const USER_ID = '3f2b8c1e-9a4d-4e6f-8b1a-2c3d4e5f6a7b';
const valid = {
  userId: USER_ID,
  type: 'request_accepted',
  title: 'Request accepted',
  body: 'Diana accepted your request.',
  link: '/dashboard',
};

test('buildNotification returns the insert row for valid input', () => {
  assert.deepEqual(buildNotification(valid), {
    user_id: USER_ID,
    type: 'request_accepted',
    title: 'Request accepted',
    body: 'Diana accepted your request.',
    link: '/dashboard',
  });
});

test('buildNotification accepts every planned type', () => {
  assert.deepEqual(NOTIFICATION_TYPES, ['new_match', 'request_accepted', 'new_message']);
  for (const type of NOTIFICATION_TYPES) {
    assert.equal(buildNotification({ ...valid, type }).type, type);
  }
});

test('buildNotification rejects an unknown or missing type', () => {
  assert.throws(() => buildNotification({ ...valid, type: 'request_declined' }), /type/);
  assert.throws(() => buildNotification({ ...valid, type: undefined }), /type/);
});

test('buildNotification rejects a missing or blank title or body', () => {
  for (const field of ['title', 'body']) {
    assert.throws(() => buildNotification({ ...valid, [field]: undefined }), new RegExp(field));
    assert.throws(() => buildNotification({ ...valid, [field]: '   ' }), new RegExp(field));
    assert.throws(() => buildNotification({ ...valid, [field]: 42 }), new RegExp(field));
  }
});

test('buildNotification trims title and body', () => {
  const row = buildNotification({ ...valid, title: '  Hi  ', body: '  There ' });
  assert.equal(row.title, 'Hi');
  assert.equal(row.body, 'There');
});

test('buildNotification rejects a non-UUID user id', () => {
  assert.throws(() => buildNotification({ ...valid, userId: 'not-a-uuid' }), /userId/);
  assert.throws(() => buildNotification({ ...valid, userId: undefined }), /userId/);
});

test('buildNotification turns a missing link into null', () => {
  assert.equal(buildNotification({ ...valid, link: undefined }).link, null);
  assert.equal(buildNotification({ ...valid, link: null }).link, null);
});

test('buildNotification rejects links that are not in-app paths', () => {
  for (const link of ['https://x.com', '//x.com', '/\\x.com', 'javascript:alert(1)', '']) {
    assert.throws(() => buildNotification({ ...valid, link }), /link/, link);
  }
});

test('buildNotification throws when called with no arguments', () => {
  assert.throws(() => buildNotification(), /userId/);
});

test('buildAcceptedNotification labels each machine type', () => {
  const labels = {
    vending: 'vending machine',
    atm: 'ATM',
    arcade: 'arcade machine',
    ice: 'ice machine',
    other: 'machine',
  };
  for (const [machine_type, label] of Object.entries(labels)) {
    const row = buildAcceptedNotification({ operatorId: USER_ID, listing: { machine_type, city: 'Orlando' } });
    assert.equal(row.body, `Your request for the ${label} listing in Orlando was accepted.`);
  }
});

test('buildAcceptedNotification uses an unknown machine type as given', () => {
  const row = buildAcceptedNotification({ operatorId: USER_ID, listing: { machine_type: 'kiosk', city: 'Tampa' } });
  assert.equal(row.body, 'Your request for the kiosk listing in Tampa was accepted.');
});

test('buildAcceptedNotification drops the city when blank or missing', () => {
  for (const city of ['', '   ', null, undefined]) {
    const row = buildAcceptedNotification({ operatorId: USER_ID, listing: { machine_type: 'atm', city } });
    assert.equal(row.body, 'Your request for the ATM listing was accepted.');
  }
});

test('buildAcceptedNotification never leaks other listing fields', () => {
  const listing = {
    machine_type: 'vending',
    city: 'Orlando',
    address: '123 Secret Ave',
    user_id: 'host-secret-id',
    description: 'private description',
  };
  const text = JSON.stringify(buildAcceptedNotification({ operatorId: USER_ID, listing }));
  for (const secret of ['123 Secret Ave', 'host-secret-id', 'private description']) {
    assert.ok(!text.includes(secret));
  }
});

test('buildAcceptedNotification sets the fixed row fields', () => {
  const row = buildAcceptedNotification({ operatorId: USER_ID, listing: { machine_type: 'ice', city: 'Orlando' } });
  assert.equal(row.user_id, USER_ID);
  assert.equal(row.type, 'request_accepted');
  assert.equal(row.title, 'Request accepted');
  assert.equal(row.link, '/dashboard');
});

test('buildAcceptedNotification rejects a non-UUID operator id', () => {
  assert.throws(
    () => buildAcceptedNotification({ operatorId: 'nope', listing: { machine_type: 'atm', city: 'Orlando' } }),
    /userId/,
  );
});
