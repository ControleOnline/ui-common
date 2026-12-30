import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import {
  SUPPLIER_INTEGRATION_LIST,
  buildSupplierRequest,
  filterIntegrationsByCategory,
  isValidWhatsappNumber,
  mergeSupplierStatus,
  parseSupplierRouteParams,
} from '../../../react/pages/supplierIntegrations.js';

const catalog = fs.readFileSync(new URL('../../../react/pages/integrationsCatalog.js', import.meta.url), 'utf8');
const page = fs.readFileSync(new URL('../../../react/pages/Integrations.js', import.meta.url), 'utf8');

const all = [{key: 'ifood'}, {key: 'asaas'}, ...SUPPLIER_INTEGRATION_LIST];

test('supplier filter lists only supplier items; default hub never shows them', () => {
  assert.deepEqual(
    filterIntegrationsByCategory(all, 'supplier').map(item => item.key),
    ['supplier-whatsapp', 'supplier-comprasparaguai'],
  );
  assert.deepEqual(filterIntegrationsByCategory(all).map(item => item.key), ['ifood', 'asaas']);
});

test('catalog spreads the supplier items and the page wires the filter and supplier context', () => {
  assert.match(catalog, /\.\.\.SUPPLIER_INTEGRATION_LIST/);
  assert.match(page, /filterIntegrationsByCategory\(INTEGRATION_LIST/);
  assert.match(page, /\/integrations\/supplier-automation\/status/);
});

test('supplier mode needs category=supplier and a people id', () => {
  assert.equal(parseSupplierRouteParams({category: 'supplier', peopleId: '12'}).isSupplierMode, true);
  assert.equal(parseSupplierRouteParams({category: 'supplier'}).isSupplierMode, false);
  assert.equal(parseSupplierRouteParams({peopleId: 12}).isSupplierMode, false);
  assert.equal(parseSupplierRouteParams(undefined).isSupplierMode, false);
});

test('activation request saves the supplier context; WhatsApp sends the number, Compras Paraguai does not', () => {
  const [whatsapp, paraguai] = SUPPLIER_INTEGRATION_LIST;
  assert.deepEqual(
    buildSupplierRequest({item: whatsapp, enabled: true, providerId: 3, supplierId: '12', whatsappNumber: ' 11997857562 '}),
    {
      path: '/integrations/supplier-automation/whatsapp/activate',
      body: {provider_id: 3, supplier_id: 12, whatsapp_number: '11997857562'},
    },
  );
  assert.deepEqual(
    buildSupplierRequest({item: paraguai, enabled: true, providerId: 3, supplierId: '12'}),
    {path: '/integrations/supplier-automation/comprasparaguai/activate', body: {provider_id: 3, supplier_id: 12}},
  );
  assert.equal(
    buildSupplierRequest({item: whatsapp, enabled: false, providerId: 3, supplierId: '12'}).path,
    '/integrations/supplier-automation/whatsapp/deactivate',
  );
});

test('status merge marks connected sources and keeps the saved number', () => {
  const merged = mergeSupplierStatus(SUPPLIER_INTEGRATION_LIST, {
    sources: [{key: 'whatsapp', connected: true, whatsapp_number: '5511997857562'}],
  });
  assert.equal(merged[0].connected, true);
  assert.equal(merged[0].whatsappNumber, '5511997857562');
  assert.equal(merged[1].connected, false);
  assert.equal(mergeSupplierStatus(SUPPLIER_INTEGRATION_LIST, null)[0].connected, false);
});

test('WhatsApp number validation', () => {
  assert.equal(isValidWhatsappNumber('(11) 99785-7562'), true);
  assert.equal(isValidWhatsappNumber('123'), false);
  assert.equal(isValidWhatsappNumber(''), false);
});
