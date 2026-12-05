import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

// The backend (api-platform-mcp McpTicketManager, app-community#1819) reads these exact keys.
const catalog = fs.readFileSync(new URL('../../../react/pages/integrationsCatalog.js', import.meta.url), 'utf8');

test('AI ticket manager is chosen in the ai-ticket-manager config', () => {
  assert.match(catalog, /key: 'ai-ticket-manager'/);
  for (const manager of ['github', 'jira', 'trello', 'notion']) {
    assert.match(catalog, new RegExp(`\\{value: '${manager}'`));
  }
});

test('each manager saves its credentials in a private bundle read by the API', () => {
  const bundles = {
    'ticket-github': ['TICKET_GITHUB', ['TOKEN', 'OWNER', 'REPO']],
    'ticket-jira': ['TICKET_JIRA', ['BASE_URL', 'EMAIL', 'API_TOKEN', 'PROJECT_KEY']],
    'ticket-trello': ['TICKET_TRELLO', ['API_KEY', 'TOKEN', 'LIST_ID']],
    'ticket-notion': ['TICKET_NOTION', ['TOKEN', 'DATABASE_ID']],
  };
  for (const [key, [bundle, required]] of Object.entries(bundles)) {
    const start = catalog.indexOf(`  '${key}': {`);
    assert.ok(start > 0, `${key} config missing`);
    const block = catalog.slice(start, catalog.indexOf('\n  },\n', start));
    assert.match(block, new RegExp(`bundleKey: '${bundle}'`));
    assert.match(block, /visibility: 'private'/);
    assert.match(block, /secureTextEntry: true/);
    assert.match(block, new RegExp(`requiredKeys: \\[${required.map(k => `'${k}'`).join(', ')}\\]`));
    assert.match(catalog, new RegExp(`routeParams: \\{providerKey: '${key}'\\}`));
  }
});
