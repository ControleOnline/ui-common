import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';

const require = createRequire(import.meta.url);
const {
  applyTokenAnswer,
  decodeJwtPayload,
  getFreshSessionToken,
  needsRefresh,
  readSession,
  ssoTenantOverride,
  switchSsoCompany,
} = require('../../../utils/ssoSession.js');

const b64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const jwt = claims => `${b64({alg: 'HS256'})}.${b64(claims)}.sig`;
const NOW = 1_800_000_000;

const memoryStorage = initial => {
  const data = new Map(Object.entries(initial || {}));
  return {getItem: k => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v))};
};

const ssoSession = (exp, sso = {}) => ({
  id: 100,
  people: 100,
  active: 1,
  token: jwt({iss: 'auth.controleonline.com', tenant: 'a.example', exp}),
  sso: {refresh_token: 'rt-1', tenant: 'a.example', company: 1, ...sso},
});

test('decodes the central token payload (base64url, utf-8)', () => {
  assert.equal(decodeJwtPayload(jwt({tenant: 'á.example', exp: 5})).tenant, 'á.example');
  assert.equal(decodeJwtPayload('not-a-jwt'), null);
});

test('refreshes only an SSO session close to expiry; legacy sessions are untouched', () => {
  assert.equal(needsRefresh(ssoSession(NOW + 600), NOW), false);
  assert.equal(needsRefresh(ssoSession(NOW + 30), NOW), true);
  assert.equal(needsRefresh({api_key: 'legacy', token: undefined}, NOW), false);
  assert.equal(needsRefresh(ssoSession(NOW - 1, {expired: true}), NOW), false);
});

test('legacy session keeps sending its api_key without any refresh call', async () => {
  const storage = memoryStorage({session: JSON.stringify({api_key: 'legacy-key'})});
  const client = {refresh: () => assert.fail('no refresh for legacy sessions')};
  assert.equal(await getFreshSessionToken({storage, client, now: NOW}), 'legacy-key');
});

test('silent refresh rotates token + refresh token, keeps tenant/company and runs once for parallel calls', async () => {
  const storage = memoryStorage({session: JSON.stringify(ssoSession(NOW + 10))});
  const fresh = jwt({tenant: 'a.example', exp: NOW + 900});
  let calls = 0;
  const client = {
    refresh: async (rt, tenant, company) => {
      calls += 1;
      assert.deepEqual([rt, tenant, company], ['rt-1', 'a.example', 1]);
      return {ok: true, status: 200, data: {status: 'ok', token: fresh, refresh_token: 'rt-2', tenant: 'a.example'}};
    },
  };
  const [first, second] = await Promise.all([
    getFreshSessionToken({storage, client, now: NOW}),
    getFreshSessionToken({storage, client, now: NOW}),
  ]);
  assert.equal(first, fresh);
  assert.equal(second, fresh);
  assert.equal(calls, 1);
  assert.equal(readSession(storage).sso.refresh_token, 'rt-2');
});

test('a refused refresh marks the session expired (login shows "Sessão expirada")', async () => {
  const storage = memoryStorage({session: JSON.stringify(ssoSession(NOW + 10))});
  const client = {refresh: async () => ({ok: false, status: 401, data: {status: 'denied'}})};
  await getFreshSessionToken({storage, client, now: NOW});
  assert.equal(readSession(storage).sso.expired, true);
});

test('a network failure keeps the current token for a later retry', async () => {
  const session = ssoSession(NOW + 10);
  const storage = memoryStorage({session: JSON.stringify(session)});
  const client = {refresh: async () => { throw new Error('offline'); }};
  assert.equal(await getFreshSessionToken({storage, client, now: NOW}), session.token);
  assert.equal(readSession(storage).sso.expired, undefined);
});

test('switching to a company of another tenant moves App-Domain/API there; mainCompany domain is not touched', async () => {
  const storage = memoryStorage({session: JSON.stringify(ssoSession(NOW + 600))});
  const tokenB = jwt({tenant: 'b.example', company: 2, exp: NOW + 900});
  const client = {
    refresh: async (rt, tenant, company) => {
      assert.deepEqual([rt, tenant, company], ['rt-1', 'b.example', 2]);
      return {ok: true, status: 200, data: {status: 'ok', token: tokenB, refresh_token: 'rt-b', tenant: 'b.example',
        company: {tenant: 'b.example', company_id: 2, domains: [{domain: 'app.b.example', type: 'APP', api_domain: 'api.b.example'}]}}};
    },
  };
  const result = await switchSsoCompany({tenant: 'b.example', company: 2, accessedTenant: 'a.example', storage, client});
  assert.equal(result.ok, true);
  assert.deepEqual(ssoTenantOverride(storage), {appDomain: 'app.b.example', apiBaseUrl: 'https://api.b.example'});
  assert.equal(readSession(storage).token, tokenB);

  // a plain refresh keeps the override; switching back to the accessed tenant clears it
  const kept = applyTokenAnswer(readSession(storage), {token: tokenB, refresh_token: 'rt-c', tenant: 'b.example', company: {company_id: 2, domains: []}});
  assert.equal(kept.sso.app_domain, 'app.b.example');
  const back = applyTokenAnswer(kept, {token: 'x', tenant: 'a.example', company: {company_id: 1, domains: []}}, {accessedTenant: 'a.example'});
  assert.equal(back.sso.app_domain, null);
  assert.equal(back.sso.api_domain, null);
});

test('a stale or foreign selection is refused and leaves the session as it was', async () => {
  const session = ssoSession(NOW + 600);
  const storage = memoryStorage({session: JSON.stringify(session)});
  const client = {refresh: async () => ({ok: false, status: 401, data: {status: 'denied'}})};
  const result = await switchSsoCompany({tenant: 'c.example', company: 9, accessedTenant: 'a.example', storage, client});
  assert.equal(result.ok, false);
  assert.equal(result.status, 401);
  assert.deepEqual(readSession(storage), session);
  assert.equal(ssoTenantOverride(storage), null);
});
