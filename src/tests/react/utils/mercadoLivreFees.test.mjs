import assert from 'node:assert/strict';
import test from 'node:test';

import helpers from '../../../react/pages/mercadoLivreFeesHelpers.js';

const {buildFixedFeeRows, buildSettingsPayload, editableFromSettings, packagingTotal, toNumber} = helpers;

test('reads money typed with comma or dot', () => {
  assert.equal(toNumber('12,50'), 12.5);
  assert.equal(toNumber('1.234,56'), 1234.56);
  assert.equal(toNumber('R$ 3'), 3);
  assert.equal(toNumber(''), null);
  assert.equal(toNumber('abc'), null);
});

test('fixed fee table merges the bands of every logistic type', () => {
  const rows = buildFixedFeeRows({
    self_service: [{price_from: 0, price_to: 78.98, fixed_fee: 6.5}, {price_from: 78.99, price_to: null, fixed_fee: 0}],
    fulfillment: [{price_from: 0, price_to: null, fixed_fee: 0}],
  });
  assert.equal(rows.length, 2);
  assert.equal(rows[0].fees.self_service, 6.5);
  assert.equal(rows[0].fees.fulfillment, 0);
  assert.equal(rows[0].fees.xd_drop_off, null);
  assert.equal(rows[0].to, 78.98);
  assert.equal(rows[1].to, null);
  assert.deepEqual(buildFixedFeeRows(null), []);
});

test('settings payload keeps only filled rows and numbers', () => {
  const payload = buildSettingsPayload({
    flexPerDelivery: '12,50',
    regions: [{name: 'Centro', zip_from: '01000-000', zip_to: '01999-999', cost: '9'}, {name: '', zip_from: '', zip_to: '', cost: ''}],
    packaging: [{name: 'Saquinho preto', unit_cost: '0,35', quantity: '1'}, {name: '', unit_cost: '', quantity: '1'}],
  });
  assert.equal(payload.flex.per_delivery, 12.5);
  assert.deepEqual(payload.flex.regions, [{name: 'Centro', zip_from: '01000000', zip_to: '01999999', cost: 9}]);
  assert.deepEqual(payload.packaging.items, [{name: 'Saquinho preto', unit_cost: 0.35, quantity: 1}]);
  assert.equal(buildSettingsPayload({flexPerDelivery: ''}).flex.per_delivery, null);
});

test('empty packaging starts with the default items at zero', () => {
  const editable = editableFromSettings({flex: {per_delivery: null, regions: []}, packaging: {items: []}}, ['Saquinho', 'Etiqueta']);
  assert.equal(editable.flexPerDelivery, '');
  assert.deepEqual(editable.packaging.map(item => item.name), ['Saquinho', 'Etiqueta']);
  assert.equal(editable.packaging[0].unit_cost, '');
  assert.equal(packagingTotal([{unit_cost: '0,35', quantity: '1'}, {unit_cost: '0,10', quantity: '2'}]), 0.55);
});
