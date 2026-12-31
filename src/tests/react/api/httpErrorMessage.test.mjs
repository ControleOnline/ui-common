import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// fetch.js and its message helper evaluated together in plain Node (same approach as
// systemErrorMessageBehavior.test.mjs), with a fake global.fetch.
const here = path.dirname(fileURLToPath(import.meta.url));
const read = file => fs.readFileSync(path.join(here, '../../..', file), 'utf8');
const strip = source =>
  source
    .replace(/^import[\s\S]*?from [^\n]*\n/gm, '')
    .replace(/^export default \{[\s\S]*?\n\};?[ \t]*$/m, '')
    .replace(/^export default function \(/m, 'function myFetch(')
    .replace(/^export default \w+;?[ \t]*$/gm, '')
    .replace(/^export \{[^}]*\};?[ \t]*$/gm, '')
    .replace(/^export (const|function)/gm, '$1');

const {myFetch, resolveSystemErrorMessage} = new Function(
  'APP_ENV',
  'resolveApiEntryPoint',
  'ssoTenantOverride',
  `${strip(read('react/utils/passwordPolicy.js'))}
${strip(read('react/utils/systemErrorMessage.js'))}
${strip(read('api/fetch.js'))}
return {myFetch, resolveSystemErrorMessage};`,
)({API_ENTRYPOINT: 'https://api.example.com'}, value => value, () => null);

const FRIENDLY = 'Servidor indisponível no momento. Tente de novo em instantes.';
const HTML = '<!DOCTYPE html>\n<html><body><h1>503 Service Unavailable</h1></body></html>';

const failWith = async (status, body) => {
  global.fetch = async () => new Response(body, {status});
  try {
    await myFetch('displays/1', {method: 'GET'});
  } catch (error) {
    return error;
  }
  assert.fail('expected an HTTP error');
};

test.afterEach(() => {
  delete global.t;
});

test('503 with an HTML page shows the friendly message, never the page', async () => {
  const error = await failWith(503, HTML);
  assert.equal(error.message, FRIENDLY);
  assert.equal(error.status, 503);
  assert.equal(error.body, HTML);
  assert.equal(resolveSystemErrorMessage(error), FRIENDLY);
  assert.equal(resolveSystemErrorMessage(error.message), FRIENDLY);
});

test('5xx JSON details and non-JSON 4xx bodies are not shown either', async () => {
  assert.equal((await failWith(500, JSON.stringify({detail: 'SQLSTATE[HY000]'}))).message, FRIENDLY);
  assert.equal((await failWith(404, HTML)).message, FRIENDLY);
});

test('a raw HTML string reaching the toast is replaced', () => {
  assert.equal(resolveSystemErrorMessage(HTML), FRIENDLY);
  assert.equal(resolveSystemErrorMessage({message: '<html>\n<head></head></html>'}), FRIENDLY);
});

test('4xx JSON keeps the API message', async () => {
  assert.equal((await failWith(422, JSON.stringify({detail: 'Informe o nome.'}))).message, 'Informe o nome.');
});

test('the friendly message is translated, and falls back when the key has no translation', () => {
  global.t = {t: () => 'Server unavailable', formatMessage: key => key};
  assert.equal(resolveSystemErrorMessage({status: 502}), 'Server unavailable');
  global.t = {t: (store, type, key) => key, formatMessage: key => key};
  assert.equal(resolveSystemErrorMessage({status: 502}), FRIENDLY);
});
