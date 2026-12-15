import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const base = 'modules/controleonline/ui-common/src/react';
const read = path => readFileSync(resolve(`${base}/${path}`), 'utf8');

test('Estoque inicial do ML only queues the preview and the load (api-platform-integration#175/#176)', () => {
  const card = read('pages/MarketplaceIntegrationPage/components/MercadoLivreInitialStockCard.js');
  assert.match(card, /\/marketplace\/integrations\/mercadolivre\/stock\/setup/);
  assert.match(card, /\/marketplace\/integrations\/mercadolivre\/stock\/initial\/preview/);
  assert.match(card, /\/marketplace\/integrations\/mercadolivre\/stock\/initial\/apply/);
  assert.match(card, /confirm: true/);
  assert.match(card, /ConfirmModal/);
});

test('integration jobs hook follows the common jobs endpoint', () => {
  const hook = read('components/integrations/useIntegrationJobs.js');
  assert.match(hook, /\/marketplace\/integrations\/\$\{providerKey\}\/jobs/);
});

test('iFood catalog sync and remote menu read go through the queue', () => {
  const page = read('pages/IFoodIntegrationPage/index.js');
  assert.match(page, /menu\/sync[\s\S]*queue: 1/);
  assert.match(page, /menu\/import[\s\S]*queue: 1/);
  assert.match(page, /IntegrationJobsPanel/);
});
