import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const source = fs.readFileSync(new URL('../../../react/pages/fiscalDfeSettings.js', import.meta.url), 'utf8');
const { resolveDfeDownload, resolveDfeAcknowledge } = await import(
  `data:text/javascript,${encodeURIComponent(source)}`
);

const certificate = {
  'receita-federal-certificate-file': '10',
  'receita-federal-certificate-password': '••••••••',
};

test('download is on by default only with a certificate; Ciência is off', () => {
  assert.equal(resolveDfeDownload(certificate), '1');
  assert.equal(resolveDfeAcknowledge(certificate), '0');
  assert.equal(resolveDfeDownload({}), '0');
  assert.equal(resolveDfeAcknowledge({}), '0');
});

test('saved settings win over the default', () => {
  const off = { ...certificate, 'fiscal-dfe-auto-download': '0' };
  assert.equal(resolveDfeDownload(off), '0');
  assert.equal(resolveDfeAcknowledge(off), '0');
  assert.equal(resolveDfeAcknowledge({ ...certificate, 'fiscal-dfe-auto-acknowledge': '1' }), '1');
  assert.equal(
    resolveDfeAcknowledge({ 'fiscal-dfe-auto-sync': 'manifest', 'fiscal-dfe-auto-acknowledge': '0' }),
    '0',
  );
});

test('older single setting is still shown', () => {
  assert.equal(resolveDfeDownload({ 'fiscal-dfe-auto-sync': 'manifest' }), '1');
  assert.equal(resolveDfeAcknowledge({ 'fiscal-dfe-auto-sync': 'manifest' }), '1');
  assert.equal(resolveDfeAcknowledge({ ...certificate, 'fiscal-dfe-auto-sync': 'sync' }), '0');
});

test('the NF-e tab offers both switches', () => {
  const catalog = fs.readFileSync(new URL('../../../react/pages/integrationsCatalog.js', import.meta.url), 'utf8');
  assert.match(catalog, /Baixar NF-e de compra automaticamente/);
  assert.match(catalog, /Ciência da operação automática/);
});
