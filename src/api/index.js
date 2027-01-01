import {readStoredSessionToken} from '@controleonline/ui-common/src/utils/storedSessionToken';
import myFetch from '@controleonline/ui-common/src/api/fetch';
import axios from 'axios';
import {env as APP_ENV} from '@env';
import { resolveAppDomain } from '@controleonline/ui-common/src/utils/appDomain';
import { resolveApiEntryPoint } from '@controleonline/ui-common/src/utils/apiEntryPoint';
import {getFreshSessionToken, ssoTenantOverride} from '@controleonline/ui-common/src/utils/ssoSession';

const MIME_TYPE = 'application/ld+json';
const DOMAIN_QUERY_PARAM_KEYS = new Set(['app-domain', 'appdomain']);

function stripDomainQueryParams(uri) {
  const value = String(uri || '');
  const hashIndex = value.indexOf('#');
  const withoutHash = hashIndex >= 0 ? value.slice(0, hashIndex) : value;
  const hash = hashIndex >= 0 ? value.slice(hashIndex) : '';
  const queryIndex = withoutHash.indexOf('?');

  if (queryIndex < 0) {
    return value;
  }

  const path = withoutHash.slice(0, queryIndex);
  const params = new URLSearchParams(withoutHash.slice(queryIndex + 1));

  for (const key of [...params.keys()]) {
    if (DOMAIN_QUERY_PARAM_KEYS.has(String(key || '').trim().toLowerCase())) {
      params.delete(key);
    }
  }

  const query = params.toString();
  return `${path}${query ? `?${query}` : ''}${hash}`;
}

// While currentCompany lives in another tenant (SSO switch, app-community#2331) the calls go to that tenant.
export const requestAppDomain = configuredDomain =>
  ssoTenantOverride()?.appDomain || resolveAppDomain(configuredDomain);

export const requestApiBase = configuredBase =>
  ssoTenantOverride()?.apiBaseUrl || configuredBase;

function encodeBasicAuth(user, password) {
  const credentials = `${String(user || '').trim()}:${String(password || '').trim()}`;

  if (credentials === ':') {
    return '';
  }

  if (typeof btoa === 'function') {
    return btoa(credentials);
  }

  if (typeof Buffer !== 'undefined') {
    return Buffer.from(credentials, 'utf8').toString('base64');
  }

  return '';
}

function resolveApiRuntimeConfig(config = {}) {
  return {
    apiBaseUrl: String(config.apiBaseUrl || requestApiBase(APP_ENV.API_ENTRYPOINT) || '').trim(),
    domain: String(config.domain || APP_ENV.DOMAIN || '').trim(),
    htaccessUser: String(config.htaccessUser || APP_ENV.HTACCESS_USER || '').trim(),
    htaccessPassword: String(config.htaccessPassword || APP_ENV.HTACCESS_PASSWORD || '').trim(),
  };
}

function buildApiUrl(apiBaseUrl, path) {
  const apiEntryPoint = resolveApiEntryPoint(apiBaseUrl);
  const entryPoint = apiEntryPoint + (apiEntryPoint.endsWith('/') ? '' : '/');
  const rawPath = String(path || '').startsWith('/')
    ? String(path || '').substring(1)
    : String(path || '');
  const normalizedPath = stripDomainQueryParams(rawPath);

  return new URL(normalizedPath, entryPoint).href;
}

function resolveRequestDevice(masterDevice, device, bodyDeviceId) {
  if (masterDevice?.id) {
    return masterDevice;
  }

  if (device?.id) {
    return device;
  }

  return bodyDeviceId ? {id: bodyDeviceId} : null;
}

async function readSmokeResponseBody(response, responseType) {
  if (responseType === 'blob') {
    return await response.blob();
  }

  if (responseType === 'text') {
    return await response.text();
  }

  const text = await response.text();

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch (error) {
    return text;
  }
}

function buildSmokeHttpError(response, body) {
  const message =
    String(body?.message || body?.error || body || response.statusText || 'Request failed')
      .trim() || 'Request failed';

  const error = new Error(message);
  error.code = response.status;
  error.status = response.status;
  error.body = body;
  return error;
}

async function requestSmoke(path, options = {}, config = {}) {
  const runtimeConfig = resolveApiRuntimeConfig(config);
  const url = buildApiUrl(runtimeConfig.apiBaseUrl, path);
  const headers = new Headers(options.headers || undefined);
  const accept =
    options.responseType === 'blob' || options.responseType === 'text'
      ? '*/*'
      : MIME_TYPE;

  if (accept !== '' && !headers.has('Accept')) {
    headers.set('Accept', accept);
  }

  if (options.responseType !== 'blob' && !headers.has('Content-Type')) {
    headers.set('Content-Type', MIME_TYPE);
  }

  const sessionToken = await api.getToken();

  if (sessionToken && !headers.has('API-TOKEN')) {
    headers.set('API-TOKEN', sessionToken);
  }

  const basicAuth = encodeBasicAuth(runtimeConfig.htaccessUser, runtimeConfig.htaccessPassword);
  if (basicAuth !== '' && !headers.has('Authorization')) {
    headers.set('Authorization', `Basic ${basicAuth}`);
  }

  const appDomain = requestAppDomain(runtimeConfig.domain);
  if (appDomain !== '' && !headers.has('App-Domain')) {
    headers.set('App-Domain', appDomain);
  }

  let body = options.body;
  const hasBody =
    body !== undefined &&
    body !== null &&
    options.method !== 'GET' &&
    options.method !== 'HEAD';

  if (hasBody && typeof body !== 'string' && !(body instanceof FormData) && !(body instanceof Blob)) {
    body = JSON.stringify(body);
  }

  if (options.params) {
    const params = api.serialize(options.params);
    if (params.length > 0) {
      const urlObject = new URL(url);
      urlObject.search = params.join('&');
      return requestSmokeUrl(urlObject.toString(), {
        ...options,
        body,
        headers,
      });
    }
  }

  return requestSmokeUrl(url, {
    ...options,
    body,
    headers,
  });
}

async function requestSmokeUrl(url, options) {
  const response = await fetch(url, options);

  if (options.responseType === 'blob') {
    if (!response.ok) {
      throw buildSmokeHttpError(response, await response.text().catch(() => ''));
    }

    return await response.blob();
  }

  const responseBody = await readSmokeResponseBody(response, options.responseType);

  if (!response.ok) {
    throw buildSmokeHttpError(response, responseBody);
  }

  if (
    responseBody &&
    typeof responseBody === 'object' &&
    (responseBody['@type'] === 'Error' ||
      responseBody['@type'] === 'ConstraintViolationList')
  ) {
    throw buildSmokeHttpError(response, responseBody);
  }

  if (options.responseType === 'text') {
    return typeof responseBody === 'string' ? responseBody : '';
  }

  return responseBody;
}

export const api = {
  device: JSON.parse(localStorage.getItem('device') || '{}'),
  masterDevice: JSON.parse(localStorage.getItem('master-device') || '{}'),


  upload: async function (uri, formData) {
    const token = await this.getToken();
    const appDomain = requestAppDomain(APP_ENV.DOMAIN);
    const apiEntryPoint = resolveApiEntryPoint(requestApiBase(APP_ENV.API_ENTRYPOINT));
    const entryPoint = apiEntryPoint + (apiEntryPoint.endsWith("/") ? "" : "/");
    const url = new URL(uri.startsWith('/') ? uri.substring(1) : uri, entryPoint).href;
    const basicAuth = encodeBasicAuth(APP_ENV.HTACCESS_USER, APP_ENV.HTACCESS_PASSWORD);
    const headers = {
      'API-TOKEN': token,
      'App-Domain': appDomain,
      'Accept': '*/*',
      // IMPORTANTE: Deixe vazio para o Axios/Browser definir o boundary do multipart
    };

    if (basicAuth !== '') {
      headers.Authorization = `Basic ${basicAuth}`;
    }

    return axios.post(url, formData, {
      headers,
    });
  },
  fetch: async function (uri, options = {}) {
    if (typeof options.headers === 'undefined')
      Object.assign(options, { headers: new Headers() });

    // Always refresh device from localStorage in case it was set after module load
    try {
      this.device = JSON.parse(localStorage.getItem('device') || '{}');
    } catch (e) {
      this.device = {};
    }

    try {
      this.masterDevice = JSON.parse(
        localStorage.getItem('master-device') || '{}',
      );
    } catch (e) {
      this.masterDevice = {};
    }

    let token = await this.getToken();
    if (token) options.headers.set('API-TOKEN', token);

    const basicAuth = encodeBasicAuth(APP_ENV.HTACCESS_USER, APP_ENV.HTACCESS_PASSWORD);
    if (basicAuth !== '' && !options.headers.has('Authorization')) {
      options.headers.set('Authorization', `Basic ${basicAuth}`);
    }

    let bodyDeviceId = null;
    if (options.body) {
      if (typeof options.body === 'object') {
        bodyDeviceId = options.body.device || null;
      } else if (typeof options.body === 'string') {
        try {
          const parsedBody = JSON.parse(options.body);
          bodyDeviceId = parsedBody?.device || null;
        } catch (e) {
          bodyDeviceId = null;
        }
      }
    }

    const requestDevice = resolveRequestDevice(
      this.masterDevice,
      this.device,
      bodyDeviceId,
    );

    if (requestDevice?.id) {
      options.headers.set('DEVICE', requestDevice.id);

      const requestDeviceType = String(requestDevice.type || '')
        .trim()
        .toUpperCase();
      if (requestDeviceType !== '') {
        options.headers.set('DEVICE-TYPE', requestDeviceType);
      }
    }
    if (options.responseType != 'text') {
      options.headers.set('Content-Type', MIME_TYPE);
      options.headers.set('Accept', MIME_TYPE);
    }
    options.headers.set('App-Domain', requestAppDomain(APP_ENV.DOMAIN));

    if (options.body && typeof options.body != 'string') {
      options.body = JSON.stringify(options.body);
    }
    uri = stripDomainQueryParams(uri);

    if (options.params) {
      uri = this.buildQueryString(uri, options);
    }
    return myFetch(uri, options).catch(e => {
      throw e;
    });
  },
  async getToken() {
    // SSO sessions refresh the central token shortly before it expires; legacy sessions return their api_key.
    try {
      return (await getFreshSessionToken()) || readStoredSessionToken();
    } catch {
      return readStoredSessionToken();
    }
  },
  serialize(obj, prefix = '') {
    const pairs = [];

    for (const key in obj) {
      if (obj.hasOwnProperty(key)) {
        const normalizedKey = String(key || '').trim().toLowerCase();
        if (DOMAIN_QUERY_PARAM_KEYS.has(normalizedKey)) {
          continue;
        }

        const value = obj[key];
        let fullKey = prefix ? `${prefix}.${key}` : key; // Usa ponto para objetos

        if (value === null || value === undefined) {
          pairs.push(`${fullKey}=`);
        } else if (typeof value === 'object' && !Array.isArray(value)) {
          // Objeto aninhado: chama serialize recursivamente com ponto
          pairs.push(...this.serialize(value, fullKey));
        } else if (Array.isArray(value)) {
          // Array: adiciona [] e itera sobre os valores
          if (value.length === 0) {
            pairs.push(`${fullKey}[]=`);
          } else {
            value.forEach(val => {
              if (typeof val === 'object' && val !== null) {
                pairs.push(...this.serialize(val, `${fullKey}[]`));
              } else {
                pairs.push(`${fullKey}[]=${encodeURIComponent(val)}`);
              }
            });
          }
        } else {
          // Valor simples
          pairs.push(`${fullKey}=${encodeURIComponent(value)}`);
        }
      }
    }
    return pairs;
  },

  buildQueryString(uri, options) {
    const safeUri = stripDomainQueryParams(uri);

    if (options.params) {
      const params = this.serialize(options.params);
      if (params.length === 0) {
        return safeUri;
      }

      const hashIndex = safeUri.indexOf('#');
      const withoutHash = hashIndex >= 0 ? safeUri.slice(0, hashIndex) : safeUri;
      const hash = hashIndex >= 0 ? safeUri.slice(hashIndex) : '';
      const separator = withoutHash.includes('?') ? '&' : '?';

      return `${withoutHash}${separator}${params.join('&')}${hash}`;
    }

    return safeUri;
  },
  get: async function (uri, options = {}) {
    return await this.fetch(uri, {
      ...options,
      method: 'GET',
    });
  },
  post: async function (uri, body = {}, options = {}) {
    return await this.fetch(uri, {
      ...options,
      method: 'POST',
      body,
    });
  },
  put: async function (uri, body = {}, options = {}) {
    return await this.fetch(uri, {
      ...options,
      method: 'PUT',
      body,
    });
  },
  patch: async function (uri, body = {}, options = {}) {
    return await this.fetch(uri, {
      ...options,
      method: 'PATCH',
      body,
    });
  },
  delete: async function (uri, options = {}) {
    return await this.fetch(uri, {
      ...options,
      method: 'DELETE',
    });
  },
  loadSmokeIndex: async function (config = {}) {
    return await requestSmoke('/tests', {}, config);
  },
  loadArtifactBlob: async function (config = {}, artifact) {
    if (!artifact || typeof artifact !== 'object') {
      throw new Error('Artefato inválido.');
    }

    if (!artifact.url) {
      throw new Error('Artefato inválido.');
    }

    return await requestSmoke(artifact.url, {
      responseType: 'blob',
    }, config);
  },
  triggerSmokeRun: async function (config = {}) {
    return await requestSmoke('/tests/run', {
      method: 'POST',
    }, config);
  },
  execute: function (params) {
    return axios(params);
  },
};
