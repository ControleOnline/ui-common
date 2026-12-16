import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// The sources are ESM without extensions in imports; evaluate them together so
// the test runs in plain Node (same approach as other source-level tests).
const here = path.dirname(fileURLToPath(import.meta.url));
const read = file => fs.readFileSync(path.join(here, '../../../react/utils', file), 'utf8');
const strip = source =>
  source
    .replace(/^import[^\n]*\n/gm, '')
    .replace(/^export default \{[\s\S]*?\n\};?[ \t]*$/m, '')
    .replace(/^export default \w+;?[ \t]*$/gm, '')
    .replace(/^export \{[^}]*\};?[ \t]*$/gm, '')
    .replace(/^export (const|function)/gm, '$1');

const policySource = strip(read('passwordPolicy.js'));
const errorSource = strip(read('systemErrorMessage.js'));
const {resolveSystemErrorMessage, PASSWORD_HELP_LINES} = new Function(
  `${policySource}\n${errorSource}\nreturn {resolveSystemErrorMessage, PASSWORD_HELP_LINES};`,
)();

const MIN = 'A senha precisa ter pelo menos 6 caracteres.';
const CONFIRM = 'A senha e a confirmação devem ser iguais.';

test('change-password envelope {response: {error}} shows the API message', () => {
  const body = {response: {data: [], count: 0, error: MIN, success: false}};
  assert.equal(resolveSystemErrorMessage(body), MIN);
  // same body wrapped by fetch.js buildHttpError
  assert.equal(resolveSystemErrorMessage({message: 'Bad Request', status: 400, body}), MIN);
});

test('detail / hydra:description / description / message are read in pt-BR', () => {
  assert.equal(resolveSystemErrorMessage({title: 'An error occurred', detail: CONFIRM}), CONFIRM);
  assert.equal(
    resolveSystemErrorMessage({'hydra:title': 'An error occurred', 'hydra:description': MIN}),
    MIN,
  );
  assert.equal(resolveSystemErrorMessage({'hydra:title': 'An error occurred', description: MIN}), MIN);
  assert.equal(resolveSystemErrorMessage({message: CONFIRM}), CONFIRM);
});

test('generic title never hides the real message', () => {
  assert.equal(
    resolveSystemErrorMessage({'hydra:title': 'An error occurred', detail: MIN, status: 400}),
    MIN,
  );
});

test('axios-style response.data and violations', () => {
  assert.equal(resolveSystemErrorMessage({message: 'Request failed', response: {data: {detail: MIN}}}), MIN);
  assert.equal(
    resolveSystemErrorMessage({violations: [{propertyPath: 'password', message: MIN}]}),
    MIN,
  );
});

test('empty payload returns empty so the screen can use its own fallback', () => {
  assert.equal(resolveSystemErrorMessage(null), '');
  assert.equal(resolveSystemErrorMessage({}), '');
  assert.equal(resolveSystemErrorMessage({response: {data: []}}), '');
});

test('legacy english breach message is still translated', () => {
  assert.match(
    resolveSystemErrorMessage({detail: 'This password has been leaked in a data breach, it must not be used.'}),
    /comprometidas/,
  );
});

test('help lines no longer mention leaked passwords', () => {
  assert.equal(PASSWORD_HELP_LINES.length, 1);
  assert.doesNotMatch(PASSWORD_HELP_LINES.join(' '), /vaza/i);
});
