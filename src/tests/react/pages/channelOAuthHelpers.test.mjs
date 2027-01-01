import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import {
  CHANNEL_OAUTH_PROVIDERS,
  formatOAuthError,
  formatTokenExpiry,
  readOAuthResult,
  resolveAccountId,
  resolveChannelState,
  stripOAuthParams,
} from '../../../react/pages/channelOAuthHelpers.js';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');

test('state is homologation only while the platform credentials are missing and nothing is connected', () => {
  assert.equal(resolveChannelState({connected: false, configured: false}), 'homologation');
  assert.equal(resolveChannelState({connected: false, configured: true}), 'pending');
  assert.equal(resolveChannelState({connected: true, configured: false}), 'connected');
  assert.equal(resolveChannelState({connected: 'true'}), 'connected');
  assert.equal(resolveChannelState(null), 'pending');
});

test('account id is the shop for Shopee and the seller for Amazon', () => {
  assert.equal(resolveAccountId('shopee', {shop_id: 123, seller_id: 'A1'}), '123');
  assert.equal(resolveAccountId('amazon', {shop_id: 123, seller_id: 'A1'}), 'A1');
  assert.equal(resolveAccountId('amazon', {}), '');
});

test('oauth result is read from the query and removed from the return url', () => {
  const shopee = CHANNEL_OAUTH_PROVIDERS.shopee;
  assert.deepEqual(readOAuthResult(shopee, '?shopee_oauth=success'), {success: true, error: ''});
  assert.deepEqual(readOAuthResult(shopee, '?shopee_oauth=error&shopee_error=shop_already_linked'), {
    success: false,
    error: 'shop_already_linked',
  });
  assert.equal(readOAuthResult(shopee, '?amazon_oauth=success'), null);
  assert.equal(
    stripOAuthParams('https://erp.example.com/integrations?x=1&shopee_oauth=success#a'),
    'https://erp.example.com/integrations?x=1',
  );
});

test('errors and token expiry are readable', () => {
  assert.match(formatOAuthError('Shopee', 'shop_already_linked'), /outra empresa/);
  assert.equal(formatOAuthError('Shopee', 'whatever'), 'Não foi possível conectar a Shopee.');
  assert.equal(formatTokenExpiry(null), '');
  assert.equal(formatTokenExpiry('not-a-date'), '');
  assert.notEqual(formatTokenExpiry('2026-12-28T10:00:00+00:00'), '');
});

test('screen keeps the backend contract and is routed from the marketplace page and the hub', () => {
  const page = read('../../../react/pages/ChannelOAuthIntegrationPage.js');
  assert.match(page, /\/authorization-page/);
  assert.match(page, /\/status/);
  assert.match(page, /\/disconnect/);
  assert.match(page, /\/stock-inventory/);
  assert.match(page, /Integração em homologação/);
  assert.match(page, /Conectar/);
  const marketplace = read('../../../react/pages/MarketplaceIntegrationPage/index.js');
  assert.match(marketplace, /ChannelOAuthIntegrationPage/);
  const catalog = read('../../../react/pages/integrationsCatalog.js');
  assert.match(catalog, /providerKey: 'shopee'/);
  assert.match(catalog, /providerKey: 'amazon'/);
});
