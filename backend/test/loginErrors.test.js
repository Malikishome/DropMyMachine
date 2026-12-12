const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const USER = { id: '11111111-1111-1111-1111-111111111111', email: 'owner@example.test' };
const UNAVAILABLE = 'Authentication service unavailable. Please try again.';

let tokenReply;

const supabaseStub = http.createServer((req, res) => {
  const send = (body, status = 200) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  if (req.url.startsWith('/auth/v1/token')) {
    if (tokenReply.destroy) return req.socket.destroy();
    return send(tokenReply.body, tokenReply.status);
  }
  return send([]);
});

const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const urlOf = (server) => `http://127.0.0.1:${server.address().port}`;

let api;
let apiUrl;
let errorCalls;
const realConsoleError = console.error;

const login = () =>
  fetch(apiUrl + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: USER.email, password: 'pw' }),
  });

test.before(async () => {
  await listen(supabaseStub);
  process.env.SUPABASE_URL = urlOf(supabaseStub);
  process.env.SUPABASE_ANON_KEY = 'anon-key';
  api = http.createServer(require('../app'));
  await listen(api);
  apiUrl = urlOf(api);
});

test.beforeEach(() => {
  errorCalls = 0;
  console.error = (logged) => {
    // supabase-js also logs the raw fetch failure itself; count only the route's log of the Auth error
    if (logged?.__isAuthError) errorCalls += 1;
  };
});

test.afterEach(() => {
  console.error = realConsoleError;
});

test.after(() => {
  for (const server of [api, supabaseStub]) {
    server.closeAllConnections();
    server.close();
  }
});

test('a rejected password gets 401 Invalid credentials', async () => {
  tokenReply = { status: 400, body: { error: 'invalid_grant', error_code: 'invalid_credentials', msg: 'Invalid login credentials' } };
  const res = await login();
  assert.equal(res.status, 401);
  assert.deepEqual(await res.json(), { message: 'Invalid credentials' });
  assert.equal(errorCalls, 0);
});

for (const status of [429, 500, 503]) {
  test(`an Auth ${status} gets 503 and is logged`, async () => {
    tokenReply = { status, body: { msg: 'upstream trouble' } };
    const res = await login();
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { message: UNAVAILABLE });
    assert.equal(errorCalls, 1);
  });
}

test('an unreachable Auth server gets 503 and is logged', async () => {
  tokenReply = { destroy: true };
  const res = await login();
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { message: UNAVAILABLE });
  assert.equal(errorCalls, 1);
});

test('a successful login returns the session', async () => {
  tokenReply = {
    status: 200,
    body: {
      access_token: 'user-token',
      refresh_token: 'refresh',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: USER,
    },
  };
  const res = await login();
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.session.access_token, 'user-token');
  assert.equal(errorCalls, 0);
});
