const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const USER = { id: '11111111-1111-1111-1111-111111111111', email: 'owner@example.test' };
const LISTING = { id: 'l1', user_id: USER.id, address: '1 Hidden St', status: 'active' };
const NOT_BEARER = ['Bearer', 'x', 'Basic user-token', 'user-token'];

let databaseAuth = [];

const supabaseStub = http.createServer((req, res) => {
  const send = (body, status = 200) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  const session = {
    access_token: 'user-token',
    refresh_token: 'refresh',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: USER,
  };
  if (req.url.startsWith('/auth/v1/token') || req.url.startsWith('/auth/v1/signup')) return send(session);
  if (req.url.startsWith('/auth/v1/user')) {
    return req.headers.authorization === 'Bearer user-token' ? send(USER) : send({ msg: 'bad jwt' }, 403);
  }
  databaseAuth.push(req.headers.authorization);
  if (req.url.startsWith('/rest/v1/profiles')) return send({ id: USER.id, role: 'location_owner' });
  if (req.url.startsWith('/rest/v1/listings')) {
    return send(req.url.includes('id=eq.') ? LISTING : [LISTING]);
  }
  return send([]);
});

const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const urlOf = (server) => `http://127.0.0.1:${server.address().port}`;

let api;
let apiUrl;

const get = (path, authorization) =>
  fetch(apiUrl + path, { headers: authorization ? { Authorization: authorization } : {} });

const post = (path, body) =>
  fetch(apiUrl + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

test.before(async () => {
  await listen(supabaseStub);
  process.env.SUPABASE_URL = urlOf(supabaseStub);
  process.env.SUPABASE_ANON_KEY = 'anon-key';
  api = http.createServer(require('../app'));
  await listen(api);
  apiUrl = urlOf(api);
  const login = await post('/api/auth/login', { email: USER.email, password: 'pw' });
  assert.equal(login.status, 200);
});

test.after(() => {
  for (const server of [api, supabaseStub]) {
    server.closeAllConnections();
    server.close();
  }
});

test('a protected route rejects a header with no bearer token after someone has logged in', async () => {
  for (const header of NOT_BEARER) {
    const res = await get('/api/profile/me', header);
    assert.equal(res.status, 401, header);
  }
});

test('a listing address stays hidden from a header with no bearer token', async () => {
  for (const header of NOT_BEARER) {
    const { listing } = await (await get('/api/listings/l1', header)).json();
    assert.equal(listing.address, undefined, header);
  }
});

test('a real bearer token still reaches the owner address', async () => {
  const { listing } = await (await get('/api/listings/l1', 'Bearer user-token')).json();
  assert.equal(listing.address, LISTING.address);
});

test('database queries use the anon key after a login and a signup', async () => {
  const signup = await post('/api/auth/signup', {
    email: USER.email,
    password: 'pw',
    role: 'operator',
    full_name: 'New User',
  });
  assert.equal(signup.status, 200);
  databaseAuth = [];

  await get('/api/listings');

  assert.deepEqual(databaseAuth, ['Bearer anon-key']);
});
