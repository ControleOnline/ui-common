import assert from 'node:assert/strict';
import test from 'node:test';

import Translate from '../../../utils/translate.js';
import {hasUnsentQueuedTranslates} from '../../../utils/translatePending.js';
import {
  installLocalStorage,
  flushAsync,
  createPendingTranslateStore,
} from './translate.test.helpers.mjs';

// ui-common#310: a key read for the first time while a /translates/resolve is
// in flight joined the pending queue after the round had read it, so it was
// never sent and stayed pending (untranslated) for the whole session.

const createControlledResolver = () => {
  const calls = [];
  const resolveQueuedMessages = payload =>
    new Promise(resolve => {
      calls.push({payload, resolve});
    });
  return {calls, resolveQueuedMessages};
};

const record = (store, type, key, translate) => ({
  people: '/people/1',
  language: {language: 'pt-br'},
  store,
  type,
  key,
  translate,
});

const requestedKeys = call =>
  call.payload.requests.flatMap(group =>
    group.keys.map(key => `${group.store}:${group.type}:${key}`),
  );

const createTranslate = resolveQueuedMessages => {
  installLocalStorage();
  const translateStore = createPendingTranslateStore({resolveQueuedMessages});
  const translate = new Translate([{id: 1}], {id: 1}, {id: 1}, [], translateStore);
  // Store bootstrap discovery also calls resolveQueuedMessages; keep it out so
  // the assertions only count queued-key resolve rounds.
  translate.markStoreDiscovered('products');
  return translate;
};

test('key queued during an in-flight resolve is sent in the next round', async () => {
  const {calls, resolveQueuedMessages} = createControlledResolver();
  const translate = createTranslate(resolveQueuedMessages);

  translate.t('products', 'label', 'balancesTitle');
  await flushAsync();
  await flushAsync();

  assert.equal(calls.length, 1);
  assert.deepEqual(requestedKeys(calls[0]), ['products:label:balancesTitle']);

  // First read of a new key while round 1 is still pending.
  assert.equal(translate.t('products', 'label', 'balancesEmpty'), 'Balances Empty');
  await flushAsync();
  await flushAsync();

  assert.equal(calls.length, 1, 'round 1 is still in flight');

  calls[0].resolve([record('products', 'label', 'balancesTitle', 'Saldos')]);
  await flushAsync();
  await flushAsync();

  assert.equal(calls.length, 2, 'a follow-up round is scheduled');
  assert.deepEqual(requestedKeys(calls[1]), ['products:label:balancesEmpty']);

  calls[1].resolve([
    record('products', 'label', 'balancesEmpty', 'Nenhum saldo encontrado'),
  ]);
  await flushAsync();
  await flushAsync();

  assert.equal(translate.t('products', 'label', 'balancesTitle'), 'Saldos');
  assert.equal(
    translate.t('products', 'label', 'balancesEmpty'),
    'Nenhum saldo encontrado',
  );
  assert.deepEqual(translate.getQueuedTranslateGroups(), []);
});

test('a key sent but not answered does not loop resolve rounds', async () => {
  const {calls, resolveQueuedMessages} = createControlledResolver();
  const translate = createTranslate(resolveQueuedMessages);

  translate.t('products', 'label', 'unknownKey');
  await flushAsync();
  await flushAsync();
  assert.equal(calls.length, 1);

  calls[0].resolve([]);
  await flushAsync();
  await flushAsync();
  await flushAsync();

  assert.equal(calls.length, 1);
});

test('hasUnsentQueuedTranslates only flags keys missing from the sent payload', () => {
  const sent = [{store: 'menu', type: 'label', keys: ['a', 'b']}];

  assert.equal(hasUnsentQueuedTranslates([], sent), false);
  assert.equal(
    hasUnsentQueuedTranslates([{store: 'menu', type: 'label', keys: ['a']}], sent),
    false,
  );
  assert.equal(
    hasUnsentQueuedTranslates([{store: 'menu', type: 'label', keys: ['c']}], sent),
    true,
  );
  assert.equal(
    hasUnsentQueuedTranslates([{store: 'menu', type: 'button', keys: ['a']}], sent),
    true,
  );
  assert.equal(
    hasUnsentQueuedTranslates([{store: 'menu', type: 'label', keys: ['a']}], undefined),
    true,
  );
});
