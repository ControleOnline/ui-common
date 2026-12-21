const {test, afterEach} = require('node:test');
const assert = require('node:assert/strict');

// iPhone install notice and push texts go through the app translator (ui-common#267).
const {PWA_TEXTS, pwaText, translateText} = require('../../../react/utils/pwaTexts');

const originalTranslator = global.t;
afterEach(() => {
  global.t = originalTranslator;
});

test('without a translator the pt-BR text is used', () => {
  global.t = undefined;
  assert.equal(pwaText('ios_step_add'), 'Escolha "Adicionar à Tela de Início".');
  assert.equal(pwaText('ios_push_needs_install'), PWA_TEXTS.ios_push_needs_install);
  assert.equal(pwaText('missing-key'), '');
});

test('a translation of the notifications store wins; a missing one is queued and pt-BR is kept', () => {
  const queued = [];
  global.t = {
    getMessageFromBuckets: (store, type, key) =>
      store === 'notifications' && type === 'message' && key === PWA_TEXTS.ios_step_share ? 'Tap Share in the Safari bar.' : '',
    // The translator fallback rewrites hyphens ("Tela de Início" stays, but "e-mail" would not).
    t: (store, type, key) => {
      queued.push([store, type, key]);
      return key.replace(/-/g, ' ');
    },
  };
  assert.equal(pwaText('ios_step_share'), 'Tap Share in the Safari bar.');
  assert.equal(translateText('Ative no e-mail'), 'Ative no e-mail');
  assert.deepEqual(queued, [['notifications', 'message', 'Ative no e-mail']]);
});

test('a translator that throws falls back to pt-BR', () => {
  global.t = {
    getMessageFromBuckets: () => {
      throw new Error('not ready');
    },
    t: () => '',
  };
  assert.equal(pwaText('ios_step_confirm'), 'Toque em "Adicionar".');
});
