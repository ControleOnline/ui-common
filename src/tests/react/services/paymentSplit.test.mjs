import {test} from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import '../../support/registerExtensionless.mjs';

register('./splitLoader.mjs', import.meta.url);
const native = globalThis.testGetnet = {};
const {runConfiguredGatewayPayment: run} = await import('../../../react/services/paymentGatewayExecution.js');
const {getnetSplitRequest} = await import('../../../react/services/Getnet/Split.js');
const item = {id: 'L1', description: 'Lavagem', amountCents: 10000, commission: {percent: '10'}};
const seller = {id: '7000001', items: [item]};
const split = {marketplaceId: 'demo', orderId: 'TESTE001', recipients: [seller]};
const args = {gateway: 'getnet', total: 100, payment: {paymentCode: 'credit'}, split};
const receipt = {market_place_id: 'demo', order_id: 'TESTE001', payment_id: 'p', merchant_transaction_id: '012'};
const approved = p => ({success: true, result: '0', callerId: p.callerId, amount: '000000010000'});

test('old APK cannot silently charge without split', async () => {
  await assert.rejects(run(args), /Atualize/);
});

test('unchanged ordinary flow', async () => {
  native.payment = async p => {
    assert.equal('splitPayloadRequest' in p, false);
    return approved(p);
  };
  const r = await run({...args, split: undefined});
  assert.equal(r.paidAmount, 100);
  assert.equal('split' in r.response, false);
});

test('credit, 10% commission, matching receipt', async () => {
  native.paymentWithSplit = async p => {
    const data = JSON.parse(p.splitPayloadRequest);
    const [recipient] = data.subsellers_list_payment;
    assert.equal(recipient.sale_amount_subseller, 10000);
    assert.equal(recipient.items[0].transaction_rate_percent, '010000000');
    return {...approved(p), splitPayloadResponse: JSON.stringify(receipt)};
  };
  const r = await run(args);
  assert.equal(r.response.split.status, 'acknowledged');
  assert.equal(r.response.split.merchantTransactionId, '012');
});

test('debit, two recipients, fixed commission and configured default', () => {
  const small = {...item, amountCents: 29, commission: {amountCents: 5}};
  const data = getnetSplitRequest({...split, recipients: [
    {...seller, items: [small]},
    {id: '2', items: [{...small, commission: undefined}]},
  ]}, 0.58, 'debit');
  const [a,b] = data.subsellers_list_payment;
  assert.equal(a.items[0].transaction_rate_amount, 5);
  assert.equal('transaction_rate_percent' in a.items[0], false);
  assert.equal('transaction_rate_amount' in b.items[0], false);
});

test('invalid split fails before any terminal call', async () => {
  let calls = 0;
  native.paymentWithSplit = native.payment = () => {calls++;};
  for (const gateway of ['cielo', 'infinite-pay', 'unknown']) {
    await assert.rejects(run({...args, gateway}), /Split indisponível/);
  }
  for (const paymentCode of ['pix','voucher','unknown']) {
    await assert.rejects(run({...args, payment: {paymentCode}}), /incompatível/);
  }
  for (const change of [{total: 99}, {total: 100.001}, {split: {}},
    {split: {...split, recipients: [seller, seller]}, total: 200},
    {split: {...split, recipients: [{...seller, amountCents: 9}]}},
    ...[{amountCents: 10001}, {percent: '101'}, {percent: '0.0000001'}, {amountCents: 20, percent: '1'}]
      .map(commission => ({split: {...split, recipients: [{...seller, items: [{...item, commission}]}]}})),
  ]) await assert.rejects(run({...args,...change}), /Split/);
  assert.equal(calls, 0);
});

test('missing, malformed or unrelated receipt is pending, never automatically charged again', async () => {
  for (const payload of [undefined, '{', '{}', JSON.stringify({...receipt, order_id: 'other'}),
    JSON.stringify({...receipt, market_place_id: 'other'})]) {
    let calls = 0;
    native.paymentWithSplit = async p => {
      calls++;
      return {...approved(p), splitPayloadResponse: payload};
    };
    const result = await run(args);
    assert.equal(result.response.success, true);
    assert.equal(result.response.split.status, 'pending_reconciliation');
    assert.equal(calls, 1);
  }
});

test('declined charge remains declined', async () => {
  native.paymentWithSplit = async () => ({success: false, result: '1', resultDetails: 'Negada'});
  await assert.rejects(run(args), /Negada/);
});

test('Getnet rejects mixed commission types across sellers', () => {
  const fixed = {...item, commission: {amountCents: 100}};
  assert.throws(() => getnetSplitRequest({...split,
    recipients: [seller, {id: '2', items: [fixed]}]}, 200, 'credit'), /formato/);
});
