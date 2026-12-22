const test = require('node:test');
const assert = require('node:assert/strict');

const dbPath = require.resolve('../config/db');
const userClientPath = require.resolve('../config/userClient');
const authPath = require.resolve('../middleware/authMiddleware');

const LISTING_ID = '11111111-1111-4111-8111-111111111111';
const OPERATOR_ID = '33333333-3333-4333-8333-333333333333';
const REQUEST_ID = '22222222-2222-4222-8222-222222222222';

// Chainable stand-in for a supabase query. Every call is recorded; awaiting or
// finishing with single/maybeSingle asks `respond` for the result.
function fakeSupabase(respond, getUser) {
  const calls = [];
  const from = (table) => {
    const query = { table, ops: [] };
    calls.push(query);
    const result = () => Promise.resolve(respond(query));
    const builder = new Proxy({}, {
      get(_target, prop) {
        if (prop === 'then') return (resolve, reject) => result().then(resolve, reject);
        if (prop === 'single' || prop === 'maybeSingle') return result;
        return (...args) => {
          query.ops.push([prop, ...args]);
          return builder;
        };
      },
    });
    return builder;
  };
  return { from, calls, auth: { getUser: getUser ?? (async () => ({ data: { user: null } })) } };
}

function install(supabase) {
  require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: supabase };
  require.cache[userClientPath] = { id: userClientPath, filename: userClientPath, loaded: true, exports: () => supabase };
  require.cache[authPath] = { id: authPath, filename: authPath, loaded: true, exports: (_req, _res, next) => next() };
  for (const mod of ['../routes/requestRoutes', '../routes/listingRoutes', '../utils/notifyRequestAccepted']) {
    delete require.cache[require.resolve(mod)];
  }
}

function handlerFor(router, method, path) {
  const layer = router.stack.find((l) => l.route && l.route.path === path && l.route.methods[method]);
  const stack = layer.route.stack;
  return stack[stack.length - 1].handle;
}

function mockRes() {
  const res = {};
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => { res.body = body; return res; };
  return res;
}

const has = (query, ...op) => query.ops.some((o) => JSON.stringify(o) === JSON.stringify(op));
const updatedTo = (query, status) => query.ops.some((o) => o[0] === 'update' && o[1].status === status);

function acceptScenario({ fillResult }) {
  const existing = {
    id: REQUEST_ID, listing_id: LISTING_ID, status: 'pending', operator_id: OPERATOR_ID, message: null, created_at: 't',
    listings: { status: 'active', user_id: 'owner-1', machine_type: 'vending', city: 'Orlando' },
  };
  const supabase = fakeSupabase((q) => {
    const isUpdate = q.ops.some((o) => o[0] === 'update');
    if (q.table === 'requests' && !isUpdate) return { data: existing, error: null };
    if (q.table === 'requests' && has(q, 'eq', 'status', 'pending') && updatedTo(q, 'accepted')) {
      return { data: [{ id: REQUEST_ID, listing_id: LISTING_ID, status: 'accepted' }], error: null };
    }
    if (q.table === 'listings') return fillResult;
    return { data: null, error: null };
  });
  install(supabase);
  return supabase;
}

async function putDecision(status) {
  const router = require('../routes/requestRoutes');
  const res = mockRes();
  const req = { params: { id: REQUEST_ID }, body: { status }, user: { id: 'owner-1', role: 'location_owner' } };
  await handlerFor(router, 'put', '/:id')(req, res);
  return res;
}

test('accepting fills the listing, declines pending siblings, and notifies the operator', async () => {
  const supabase = acceptScenario({ fillResult: { data: [{ id: LISTING_ID }], error: null } });
  const res = await putDecision('accepted');

  assert.equal(res.statusCode, undefined);
  assert.equal(res.body.request.status, 'accepted');
  const listingWrite = supabase.calls.find((c) => c.table === 'listings');
  assert.ok(updatedTo(listingWrite, 'filled'));
  assert.ok(has(listingWrite, 'eq', 'status', 'active'));
  const sibling = supabase.calls.find(
    (c) => c.table === 'requests' && updatedTo(c, 'declined') && has(c, 'eq', 'listing_id', LISTING_ID)
  );
  assert.ok(has(sibling, 'eq', 'status', 'pending'));
  const notification = supabase.calls.find((c) => c.table === 'notifications');
  assert.equal(notification.ops[0][1][0].user_id, OPERATOR_ID);
});

test('losing the race to fill the listing returns 409 and restores the request to pending', async () => {
  const supabase = acceptScenario({ fillResult: { data: [], error: null } });
  const res = await putDecision('accepted');

  assert.equal(res.statusCode, 409);
  const restore = supabase.calls.filter((c) => c.table === 'requests' && updatedTo(c, 'pending'));
  assert.equal(restore.length, 1);
  assert.ok(has(restore[0], 'eq', 'id', REQUEST_ID));
  assert.equal(supabase.calls.some((c) => updatedTo(c, 'declined')), false);
  assert.equal(supabase.calls.some((c) => c.table === 'notifications'), false);
});

test('a database error while filling the listing returns 500 and restores pending', async () => {
  const supabase = acceptScenario({ fillResult: { data: null, error: { message: 'boom' } } });
  const originalError = console.error;
  console.error = () => {};
  const res = await putDecision('accepted').finally(() => { console.error = originalError; });

  assert.equal(res.statusCode, 500);
  assert.equal(supabase.calls.filter((c) => c.table === 'requests' && updatedTo(c, 'pending')).length, 1);
});

test('declining does not touch the listing', async () => {
  const supabase = fakeSupabase((q) => {
    const isUpdate = q.ops.some((o) => o[0] === 'update');
    if (!isUpdate) {
      return { data: { id: REQUEST_ID, listing_id: LISTING_ID, status: 'pending', operator_id: 'op-1', listings: { status: 'active' } }, error: null };
    }
    return { data: [{ id: REQUEST_ID, status: 'declined' }], error: null };
  });
  install(supabase);
  const res = await putDecision('declined');

  assert.equal(res.body.request.status, 'declined');
  assert.equal(supabase.calls.some((c) => c.table === 'listings' && c.ops.some((o) => o[0] === 'update')), false);
});

test('an already answered request returns 409 without writing', async () => {
  const supabase = fakeSupabase(() => ({
    data: { id: REQUEST_ID, status: 'accepted', operator_id: 'op-1', listings: { status: 'filled' } }, error: null,
  }));
  install(supabase);
  const res = await putDecision('declined');

  assert.equal(res.statusCode, 409);
  assert.equal(supabase.calls.some((c) => c.ops.some((o) => o[0] === 'update')), false);
});

test('a request on a listing the caller does not own returns 404', async () => {
  install(fakeSupabase(() => ({ data: null, error: null })));
  const res = await putDecision('accepted');
  assert.equal(res.statusCode, 404);
});

async function listRequests(user, rows) {
  const supabase = fakeSupabase(() => ({ data: rows, error: null }));
  install(supabase);
  const router = require('../routes/requestRoutes');
  const res = mockRes();
  await handlerFor(router, 'get', '/')({ user }, res);
  return { res, supabase };
}

const operatorRow = (status) => ({
  id: REQUEST_ID, listing_id: LISTING_ID, status, message: null, created_at: 't',
  listings: { machine_type: 'vending', city: 'Orlando', status: 'active', address: '1 Main St' },
});

test('operators get their own requests and see the address only once accepted', async () => {
  const { res, supabase } = await listRequests(
    { id: 'op-1', role: 'operator' },
    [operatorRow('pending'), operatorRow('declined'), operatorRow('accepted')]
  );

  assert.ok(has(supabase.calls[0], 'eq', 'operator_id', 'op-1'));
  const [pending, declined, accepted] = res.body.requests.map((r) => r.listing);
  assert.equal('address' in pending, false);
  assert.equal('address' in declined, false);
  assert.equal(accepted.address, '1 Main St');
});

test('hosts get requests on their own listings, with the owner user_id and address stripped', async () => {
  const { res, supabase } = await listRequests(
    { id: 'owner-1', role: 'location_owner' },
    [{
      ...operatorRow('pending'),
      listings: { machine_type: 'vending', city: 'Orlando', status: 'active', user_id: 'owner-1', address: '1 Main St' },
      profiles: { full_name: 'Op', trust_level: 1 },
    }]
  );

  assert.ok(has(supabase.calls[0], 'eq', 'listings.user_id', 'owner-1'));
  const [shaped] = res.body.requests;
  assert.equal('user_id' in shaped.listing, false);
  assert.equal('address' in shaped.listing, true);
  assert.deepEqual(shaped.operator, { full_name: 'Op', trust_level: 1 });
  assert.equal('profiles' in shaped, false);
});

test('a role that is neither operator nor location_owner gets 403', async () => {
  const { res } = await listRequests({ id: 'a', role: 'admin' }, []);
  assert.equal(res.statusCode, 403);
});

async function getListing({ viewer, acceptedFor }) {
  const listing = { id: LISTING_ID, user_id: 'owner-1', city: 'Orlando', address: '1 Main St' };
  const supabase = fakeSupabase(
    (q) => (q.table === 'listings'
      ? { data: listing, error: null }
      : { data: acceptedFor === viewer?.id && viewer ? { operator_id: viewer.id } : null, error: null }),
    async () => ({ data: { user: viewer } })
  );
  install(supabase);
  const router = require('../routes/listingRoutes');
  const res = mockRes();
  const headers = viewer ? { authorization: 'Bearer tok' } : {};
  await handlerFor(router, 'get', '/:id')({ params: { id: LISTING_ID }, headers }, res);
  return { res, supabase };
}

test('GET /api/listings/:id hides the address from anonymous viewers', async () => {
  const { res, supabase } = await getListing({ viewer: null });
  assert.equal('address' in res.body.listing, false);
  assert.equal(supabase.calls.some((c) => c.table === 'requests'), false);
});

test('GET /api/listings/:id hides the address from an operator without an accepted request', async () => {
  const { res, supabase } = await getListing({ viewer: { id: 'op-2' }, acceptedFor: 'op-1' });
  assert.equal('address' in res.body.listing, false);
  const lookup = supabase.calls.find((c) => c.table === 'requests');
  assert.ok(has(lookup, 'eq', 'status', 'accepted'));
  assert.ok(has(lookup, 'eq', 'operator_id', 'op-2'));
});

test('GET /api/listings/:id reveals the address to the operator whose request was accepted', async () => {
  const { res } = await getListing({ viewer: { id: 'op-1' }, acceptedFor: 'op-1' });
  assert.equal(res.body.listing.address, '1 Main St');
});

test('GET /api/listings/:id reveals the address to the owner', async () => {
  const { res } = await getListing({ viewer: { id: 'owner-1' } });
  assert.equal(res.body.listing.address, '1 Main St');
});
