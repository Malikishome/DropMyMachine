const test = require('node:test');
const assert = require('node:assert/strict');
const { canSeeAddress, withAddressIfAllowed } = require('../utils/addressReveal');

const OWNER = 'owner-1';
const ACCEPTED = 'operator-accepted';
const OTHER = 'operator-other';

test('canSeeAddress allows the listing owner', () => {
  assert.equal(canSeeAddress({ viewerId: OWNER, ownerId: OWNER }), true);
});

test('canSeeAddress allows an operator with an accepted request', () => {
  assert.equal(
    canSeeAddress({ viewerId: ACCEPTED, ownerId: OWNER, acceptedOperatorIds: [ACCEPTED] }),
    true
  );
});

test('canSeeAddress denies an operator who is not in the accepted list (pending, declined, none)', () => {
  assert.equal(
    canSeeAddress({ viewerId: OTHER, ownerId: OWNER, acceptedOperatorIds: [ACCEPTED] }),
    false
  );
  assert.equal(canSeeAddress({ viewerId: OTHER, ownerId: OWNER }), false);
});

test('canSeeAddress denies an anonymous viewer, even if the owner id is missing too', () => {
  assert.equal(canSeeAddress({ viewerId: null, ownerId: OWNER, acceptedOperatorIds: [ACCEPTED] }), false);
  assert.equal(canSeeAddress({ viewerId: undefined, ownerId: undefined }), false);
});

test('withAddressIfAllowed keeps the address when allowed', () => {
  const result = withAddressIfAllowed({ id: 'l1', address: '1 Main St' }, true);
  assert.deepEqual(result, { id: 'l1', address: '1 Main St' });
});

test('withAddressIfAllowed omits the key entirely when not allowed', () => {
  const result = withAddressIfAllowed({ id: 'l1', address: '1 Main St' }, false);
  assert.deepEqual(result, { id: 'l1' });
  assert.equal('address' in result, false);
});

test('withAddressIfAllowed returns null for an allowed viewer when the host left it blank', () => {
  assert.equal(withAddressIfAllowed({ id: 'l1', address: null }, true).address, null);
  assert.equal(withAddressIfAllowed({ id: 'l1' }, true).address, null);
});

test('withAddressIfAllowed does not mutate its input', () => {
  const listing = { id: 'l1', address: '1 Main St' };
  withAddressIfAllowed(listing, false);
  assert.equal(listing.address, '1 Main St');
});
