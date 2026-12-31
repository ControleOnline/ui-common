import test from 'node:test';
import assert from 'node:assert/strict';

import {
  formatMoney,
  formToPayload,
  parseCompetitors,
  settingsToForm,
  toNumber,
} from '../../../react/pages/priceIntelligenceHelpers.js';

test('numbers, money and competitors', () => {
  assert.equal(toNumber('1.234,5'), 1234.5);
  assert.equal(toNumber(''), null);
  assert.equal(formatMoney(1234.5), 'R$ 1.234,50');
  assert.deepEqual(parseCompetitors('Loja A:123\n\nLoja B'), [
    {name: 'Loja A', seller_id: '123'},
    {name: 'Loja B', seller_id: ''},
  ]);
});

test('saving keeps the fields the screen does not edit', () => {
  const response = {
    intelligence: {
      enabled: false,
      max_items_per_run: 10,
      cost: {quota_usd: 500},
      channels: {shopee: {label: 'Shopee', enabled: true, fee_percent: 20, fixed_fee: 4}},
    },
    comprasparaguai: {categories: ['perfume'], interval_days: 7},
  };
  const form = {...settingsToForm(response), minMargin: '25', categories: 'perfume, caixa-de-som'};
  const payload = formToPayload(form, response, 1);

  assert.equal(payload.intelligence.max_items_per_run, 10);
  assert.equal(payload.intelligence.cost.quota_usd, 500);
  assert.equal(payload.intelligence.channels.shopee.fixed_fee, 4);
  assert.equal(payload.intelligence.min_margin_percent, 25);
  assert.deepEqual(payload.comprasparaguai.categories, ['perfume', 'caixa-de-som']);
});
