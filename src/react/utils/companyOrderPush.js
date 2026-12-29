/*
 * Company switch of the new order push (api-platform-integration): the backend
 * sends one push per new sale of any channel unless the company config is off.
 * Each person still turns their own order push off in the preferences below.
 */
const COMPANY_ORDER_PUSH_KEY = 'notify-new-order-push';

/** Absent means on. */
const isCompanyOrderPushEnabled = value =>
  !['0', 'false', 'off', 'no'].includes(
    String(value ?? '').replace(/"/g, '').trim().toLowerCase(),
  );

module.exports = {COMPANY_ORDER_PUSH_KEY, isCompanyOrderPushEnabled};
