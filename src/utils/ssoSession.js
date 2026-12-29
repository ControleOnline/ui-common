// Central login session (app-community#2331, SSO 3/5).
//
// In SSO mode the stored `session` keeps the usual tenant payload (GET /sso/session of the tenant API) plus:
//   session.token = central JWT (sent as API-TOKEN by readStoredSessionToken, like a legacy api_key)
//   session.sso   = { refresh_token, tenant, company, app_domain, api_domain, expired }
// The token lives 15 min: getFreshSessionToken() refreshes it at auth.controleonline.com shortly before it
// expires (single flight). When the refresh is refused the session is marked `expired`, so the login screen
// can show "Sessão expirada" with the e-mail already filled (prototype CON-1644).
// app_domain/api_domain are set when currentCompany lives in ANOTHER tenant (switchSsoCompany): the API calls
// then go to that tenant (App-Domain + API base), while mainCompany stays the company of the accessed domain.

const OBJECT_PREFIX = '__q_objt|';
const REFRESH_SKEW_SECONDS = 60;
const DEFAULT_AUTH_URL = 'https://auth.controleonline.com';

const defaultStorage = () => (typeof localStorage === 'undefined' ? null : localStorage);

const readSession = (storage = defaultStorage()) => {
  try {
    const raw = storage?.getItem?.('session');
    if (!raw) return null;
    const json = typeof raw === 'string' && raw.startsWith(OBJECT_PREFIX) ? raw.slice(OBJECT_PREFIX.length) : raw;
    const session = JSON.parse(json);
    return session && typeof session === 'object' ? session : null;
  } catch {
    return null;
  }
};

const writeSession = (session, storage = defaultStorage()) => {
  storage?.setItem?.('session', JSON.stringify(session));
};

const decodeJwtPayload = token => {
  const part = String(token || '').split('.')[1];
  if (!part) return null;
  try {
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const json =
      typeof atob === 'function'
        ? decodeURIComponent(
            Array.from(atob(padded), c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''),
          )
        : Buffer.from(padded, 'base64').toString('utf8');
    const claims = JSON.parse(json);
    return claims && typeof claims === 'object' ? claims : null;
  } catch {
    return null;
  }
};

const isSsoSession = session => !!(session?.sso?.refresh_token && session?.token);

const needsRefresh = (session, nowSeconds = Math.floor(Date.now() / 1000)) => {
  if (!isSsoSession(session) || session.sso.expired) return false;
  const exp = Number(decodeJwtPayload(session.token)?.exp || 0);
  return exp - nowSeconds <= REFRESH_SKEW_SECONDS;
};

const trimSlash = value => String(value || '').trim().replace(/\/+$/, '');

// Thin client of the api-auth session endpoints (docs/technical/sso-model-and-token.md in api-auth).
const createSsoClient = ({authUrl = DEFAULT_AUTH_URL, fetchImpl = typeof fetch === 'undefined' ? null : fetch} = {}) => {
  const base = trimSlash(authUrl) || DEFAULT_AUTH_URL;
  const call = async (path, {method = 'POST', body, token} = {}) => {
    const headers = {Accept: 'application/json'};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetchImpl(`${base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    return {ok: response.ok && data?.status === 'ok', status: response.status, data: data || {}};
  };

  return {
    exchange: (code, redirectUri) => call('/sso/exchange', {body: {code, redirect_uri: redirectUri}}),
    refresh: (refreshToken, tenant, company) =>
      call('/sso/refresh', {
        body: {refresh_token: refreshToken, ...(tenant ? {tenant} : {}), ...(company ? {company} : {})},
      }),
    logout: (refreshToken, scope = 'local') => call('/sso/logout', {body: {refresh_token: refreshToken, scope}}),
    companies: (token, domain) =>
      call(`/sso/companies${domain ? `?domain=${encodeURIComponent(domain)}` : ''}`, {method: 'GET', token}),
    switchCompany: (token, tenant, company) => call('/sso/switch', {body: {tenant, company}, token}),
  };
};

// Applies a token answer of refresh/switch to the stored session. A company in another tenant moves the
// API calls to that tenant (first APP domain + its api_domain); its own tenant clears the override.
const applyTokenAnswer = (session, answer, {accessedTenant} = {}) => {
  const company = answer.company || null;
  const appDomainEntry = (company?.domains || []).find(d => String(d.type || '').toUpperCase() === 'APP') || company?.domains?.[0];
  // Only a switch (caller knows the accessed tenant) changes the override; a plain refresh keeps it.
  const decides = !!accessedTenant;
  const foreign = decides && !!answer.tenant && answer.tenant !== accessedTenant;
  return {
    ...session,
    token: answer.token,
    sso: {
      ...session.sso,
      refresh_token: answer.refresh_token || session.sso?.refresh_token,
      tenant: answer.tenant || session.sso?.tenant,
      company: company ? company.company_id : session.sso?.company ?? null,
      app_domain: decides ? (foreign ? appDomainEntry?.domain || answer.tenant : null) : session.sso?.app_domain ?? null,
      api_domain: decides ? (foreign ? appDomainEntry?.api_domain || null : null) : session.sso?.api_domain ?? null,
      expired: false,
    },
  };
};

let inFlight = null;

// Token to send on the next API call. Legacy sessions return their api_key untouched.
const getFreshSessionToken = async ({storage = defaultStorage(), client, now} = {}) => {
  const session = readSession(storage);
  if (!session) return '';
  if (!needsRefresh(session, now)) return session.token || session.api_key || '';

  inFlight =
    inFlight ||
    (async () => {
      const ssoClient = client || createSsoClient({authUrl: session.sso.auth_url});
      try {
        // keep the tenant/company of the session (it may be another tenant after a switch)
        const answer = await ssoClient.refresh(session.sso.refresh_token, session.sso.tenant, session.sso.company);
        const latest = readSession(storage) || session;
        if (answer.ok) {
          writeSession(applyTokenAnswer(latest, answer.data), storage);
        } else if ([401, 403].includes(answer.status)) {
          writeSession({...latest, sso: {...latest.sso, expired: true}}, storage);
        }
      } catch {
        // network failure: keep the current token, the next call retries
      }
    })().finally(() => {
      inFlight = null;
    });
  await inFlight;
  const updated = readSession(storage);
  return updated?.token || updated?.api_key || '';
};

// Switch currentCompany (Luiz 28/12): goes through /sso/refresh {tenant, company}, so the refresh token is
// rebound to the chosen tenant/company too (a plain /sso/switch token would fall back at the next refresh).
// `accessedTenant` = tenant of the accessed domain (mainCompany): another tenant moves the API calls there.
// Returns {ok, status, session}; 401/403 = stale or foreign selection (caller falls back to the first company).
const switchSsoCompany = async ({tenant, company, accessedTenant, storage = defaultStorage(), client} = {}) => {
  const session = readSession(storage);
  if (!isSsoSession(session)) return {ok: false, status: 0, session};
  const ssoClient = client || createSsoClient({authUrl: session.sso.auth_url});
  const answer = await ssoClient.refresh(session.sso.refresh_token, tenant, company);
  if (!answer.ok) return {ok: false, status: answer.status, session};
  const updated = applyTokenAnswer(session, answer.data, {accessedTenant});
  writeSession(updated, storage);
  return {ok: true, status: answer.status, session: updated};
};

// App-Domain / API base override while currentCompany lives in another tenant; null = use the app's own.
const ssoTenantOverride = (storage = defaultStorage()) => {
  const sso = readSession(storage)?.sso;
  if (!sso?.app_domain) return null;
  return {appDomain: sso.app_domain, apiBaseUrl: sso.api_domain ? `https://${sso.api_domain}` : null};
};

module.exports = {
  applyTokenAnswer,
  createSsoClient,
  decodeJwtPayload,
  getFreshSessionToken,
  isSsoSession,
  needsRefresh,
  readSession,
  ssoTenantOverride,
  switchSsoCompany,
  writeSession,
  DEFAULT_AUTH_URL,
};
