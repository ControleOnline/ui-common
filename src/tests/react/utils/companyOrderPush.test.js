const test = require('node:test');
const assert = require('node:assert/strict');
const {COMPANY_ORDER_PUSH_KEY, isCompanyOrderPushEnabled} = require('../../../react/utils/companyOrderPush');

test('new order push of the company is on unless turned off', () => {
  assert.equal(COMPANY_ORDER_PUSH_KEY, 'notify-new-order-push');
  for (const value of [undefined, null, '', '1', 'true']) assert.equal(isCompanyOrderPushEnabled(value), true);
  for (const value of ['0', 'false', '"0"', 'OFF']) assert.equal(isCompanyOrderPushEnabled(value), false);
});
