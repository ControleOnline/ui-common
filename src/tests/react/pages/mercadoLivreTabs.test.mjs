import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';

const base = resolve(dirname(fileURLToPath(import.meta.url)), '../../../react/pages');
const read = path => readFileSync(resolve(base, path), 'utf8');
const page = read('MercadoLivreIntegrationPage.js');
const tabs = read('MarketplaceIntegrationPage/components/MercadoLivreTabs.js');
const automation = read('MarketplaceIntegrationPage/components/MercadoLivreAutomationCard.js');
const configSwitch = read('MarketplaceIntegrationPage/components/MercadoLivreConfigSwitch.js');

test('ML screen is split in the approved tabs (ui-common#230)', () => {
  assert.match(tabs, /\['account', 'stock', 'fees', 'shipping', 'automation', 'history'\]/);
  assert.match(page, /MercadoLivreTabBar/);
  assert.match(page, /MercadoLivreTabContent/);
  assert.match(page, /searchParams\.set\('tab'/);
  // The cards live inside the tabs, not stacked in the page.
  assert.doesNotMatch(page, /<MercadoLivreFeesCard|<MercadoLivreLabelSettingsCard|<MercadoLivreInitialStockCard/);
  assert.doesNotMatch(page, /setMenuOpen/);
});

test('each tab holds its own options', () => {
  assert.match(tabs, /case 'stock'[\s\S]*MercadoLivreInitialStockCard[\s\S]*importSection/);
  assert.match(tabs, /case 'fees'[\s\S]*MercadoLivreFeesCard/);
  assert.match(tabs, /MercadoLivreLabelSettingsCard[\s\S]*mercadolivre-nfe-auto-emit/);
  assert.match(automation, /auto-manage-price-enabled/);
  assert.match(automation, /auto-manage-price-floor-enabled/);
  assert.match(tabs, /ml_stock_preview[\s\S]*ml_fees_sync/);
  assert.match(configSwitch, /\/configs\/add-configs/);
});

test('every label goes through the translator', () => {
  for (const source of [tabs, automation, configSwitch]) {
    assert.doesNotMatch(source, />[A-Za-zÀ-ú][^<>{}]*</);
  }
  assert.match(tabs, /tt\('marketplace_button', 'reconnectAccount'\)/);
  assert.match(tabs, /tt\('marketplace_button', 'copyWebhook'\)/);
});

test('label cache card lives in the shipping tab (ui-common#236)', () => {
  const cacheCard = read('MarketplaceIntegrationPage/components/MercadoLivreLabelCacheCard.js');
  assert.match(tabs, /function ShippingTab[\s\S]*<MercadoLivreLabelCacheCard/);
  assert.match(tabs, /ml_label_cache: 'jobLabelCache'/);
  assert.match(cacheCard, /mercadolivre-label-cache-enabled"\s+defaultOn/);
  assert.match(cacheCard, /mercadolivre-label-cache-zpl/);
  assert.match(cacheCard, /mercadolivre-label-cache-days/);
  assert.match(automation, /'mercadolivre_purchases_cost'/);
  assert.doesNotMatch(cacheCard, />[A-Za-zÀ-ú][^<>{}]*</);
});
