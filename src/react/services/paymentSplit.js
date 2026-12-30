// Money is always expressed in integer cents. Decimal percentages are strings
// so the provider can encode them without floating-point rounding.
const fail = message => {
  throw new Error('Split: ' + message);
};

const identifier = value => {
  if (typeof value !== 'string' || !value.trim() || value !== value.trim()) {
    fail('identificador ou descrição inválida.');
  }
  return value;
};

const cents = value => {
  if (!Number.isSafeInteger(value) || value <= 0) fail('valor inválido em centavos.');
  return value;
};

const normalizeItem = item => {
  const amountCents = cents(item?.amountCents);
  const result = {
    id: identifier(item.id),
    description: identifier(item.description),
    amountCents,
  };
  if (item.commission === undefined) return result;
  const fee = item.commission;
  if (!fee || Object.keys(fee).length !== 1) fail('comissão ambígua.');
  if (fee.amountCents !== undefined) {
    if (cents(fee.amountCents) > amountCents) fail('comissão superior ao item.');
    result.commission = {amountCents: fee.amountCents};
  } else {
    const percent = fee.percent;
    if (typeof percent !== 'string' || !/^\d{1,3}(\.\d{1,6})?$/.test(percent) ||
        Number(percent) > 100) fail('percentual inválido.');
    result.commission = {percent};
  }
  return result;
};

export function normalizePaymentSplit(split, total) {
  const amount = Math.round(total * 100);
  if (cents(amount) / 100 !== total) fail('total com fração de centavo.');
  if (!Array.isArray(split?.recipients) || !split.recipients.length) {
    fail('informe os recebedores.');
  }
  const ids = new Set();
  let remaining = amount;
  const recipients = Array.from(split.recipients, recipient => {
    const id = identifier(recipient?.id);
    if (ids.has(id)) fail('recebedor duplicado.');
    ids.add(id);
    if (!Array.isArray(recipient.items) || !recipient.items.length) fail('faltam itens.');
    const items = Array.from(recipient.items, normalizeItem);
    const amountCents = items.reduce((sum, item) => sum + item.amountCents, 0);
    if (amountCents > remaining ||
        (recipient.amountCents !== undefined && recipient.amountCents !== amountCents)) {
      fail('total do recebedor divergente.');
    }
    remaining -= amountCents;
    return {id, items, amountCents};
  });
  if (remaining !== 0) fail('a soma dos itens não corresponde ao pagamento.');
  return {marketplaceId: identifier(split.marketplaceId), orderId: identifier(split.orderId), recipients};
}
