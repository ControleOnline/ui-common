import {normalizePaymentSplit} from '../paymentSplit';

const field = (value, max) => {
  if (value.length > max) throw new Error('Campo de split excede o limite Getnet.');
  return value;
};

const serializeItem = ({id, description, amountCents, commission}) => {
  const item = {id: field(id, 15), description: field(description, 80), amount: amountCents};
  if (commission?.percent !== undefined) {
    const [whole, fraction = ''] = commission.percent.split('.');
    item.transaction_rate_percent = whole.padStart(3, '0') + fraction.padEnd(6, '0');
  } else if (commission) {
    item.transaction_rate_amount = commission.amountCents;
  }
  return item;
};

export function getnetSplitRequest(split, total, type) {
  if (!['credit', 'debit'].includes(type)) {
    throw new Error('O split Getnet exige crédito ou débito.');
  }
  const plan = normalizePaymentSplit(split, total);
  const modes = new Set();
  for (const {items} of plan.recipients) {
    for (const {commission} of items) {
      if (commission) modes.add(commission.percent === undefined ? 'fixed' : 'percent');
    }
  }
  if (modes.size > 1) throw new Error('Split Getnet exige um único formato de comissão.');
  return {
    market_place_id: field(plan.marketplaceId, 36),
    order_id: field(plan.orderId, 36),
    subsellers_list_payment: plan.recipients.map(({id, amountCents, items}) => {
      if (!/^\d{1,9}$/.test(id)) throw new Error('Subseller Getnet inválido.');
      return {subseller_id: id, sale_amount_subseller: amountCents, items: items.map(serializeItem)};
    }),
  };
}

// A payment approval is not proof of settlement. Never retry a charge to
// recover missing split metadata.
export function getnetSplitResult(request, response, callerId, amount) {
  const pending = {status: 'pending_reconciliation', orderId: request.order_id};
  if (!response?.success) return {status: 'not_approved', orderId: request.order_id};
  try {
    const data = JSON.parse(response.splitPayloadResponse);
    if (response.callerId !== callerId || response.amount !== String(Math.round(amount * 100)).padStart(12, '0') ||
        data?.market_place_id !== request.market_place_id || data.order_id !== request.order_id ||
        typeof data.payment_id !== 'string' || !data.payment_id.trim() ||
        typeof data.merchant_transaction_id !== 'string' || !data.merchant_transaction_id.trim()) {
      return pending;
    }
    return {status: 'acknowledged', orderId: data.order_id, marketplaceId: data.market_place_id,
      paymentId: data.payment_id, merchantTransactionId: data.merchant_transaction_id};
  } catch {
    return pending;
  }
}
