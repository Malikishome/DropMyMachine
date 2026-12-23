const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const USER = { id: '22222222-2222-2222-2222-222222222222', email: 'new@example.test' };

let signupBody;
let profileWrites;
let signupReply;

const supabaseStub = http.createServer((req, res) => {
  let raw = '';
  req.on('data', (chunk) => (raw += chunk));
  req.on('end', () => {
    const send = (body, status = 200) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (req.url.startsWith('/auth/v1/signup')) {
      signupBody = JSON.parse(raw);
      return send(signupReply.body, signupReply.status);
    }
    if (req.url.includes('/rest/v1/profiles')) profileWrites += 1;
    return send([]);
  });
});

const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const urlOf = (server) => `http://127.0.0.1:${server.address().port}`;

let api;
let apiUrl;

const signup = (overrides = {}) =>
  fetch(apiUrl + '/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: USER.email,
      password: 'pw123456',
      role: 'operator',
      full_name: 'Pat Operator',
      ...overrides,
    }),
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
  signupBody = null;
  profileWrites = 0;
  signupReply = { status: 200, body: { id: USER.id, email: USER.email, aud: 'authenticated' } };
});

test.after(() => {
  for (const server of [api, supabaseStub]) {
    server.closeAllConnections();
    server.close();
  }
});

test('signup sends role and full_name as user metadata and never writes profiles itself', async () => {
  const res = await signup();
  assert.equal(res.status, 200);
  assert.deepEqual(signupBody.data, { role: 'operator', full_name: 'Pat Operator' });
  assert.equal(profileWrites, 0);
  assert.equal((await res.json()).user.id, USER.id);
});

test('an Auth signup error returns 400 with its message', async () => {
  signupReply = { status: 422, body: { error_code: 'user_already_exists', msg: 'User already registered' } };
  const res = await signup();
  assert.equal(res.status, 400);
  assert.equal((await res.json()).message, 'User already registered');
  assert.equal(profileWrites, 0);
});

test('an invalid role is rejected before Auth is called', async () => {
  const res = await signup({ role: 'admin' });
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { message: 'Invalid role' });
  assert.equal(signupBody, null);
});

test('migration 009 allows exactly the roles the route allows and rejects the rest', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const route = fs.readFileSync(path.join(__dirname, '../routes/authRoutes.js'), 'utf8');
  const sql = fs.readFileSync(path.join(__dirname, '../migrations/009_profile_on_signup_trigger.sql'), 'utf8');
  const quoted = (text) => [...text.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]).sort();

  const routeRoles = quoted(route.match(/VALID_ROLES = \[([^\]]*)\]/)[1]);
  const sqlRoles = quoted(sql.match(/signup_role not in \(([^)]*)\)/)[1]);

  assert.deepEqual(sqlRoles, routeRoles);
  assert.match(sql, /signup_role is null/);
  assert.match(sql, /raise exception/);
});
