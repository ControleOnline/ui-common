// Price intelligence screen (api-platform-integration#576/#604). Pure, so it is unit-testable.

export const toNumber = value => {
  const text = String(value ?? '').trim();
  const normalized = text.includes(',') ? text.replace(/\./g, '').replace(',', '.') : text;
  const number = Number(normalized);
  return text !== '' && Number.isFinite(number) ? number : null;
};

export const toList = value =>
  String(value || '')
    .split(/[\n,;]+/)
    .map(item => item.trim())
    .filter(Boolean);

export const formatMoney = value =>
  typeof value === 'number'
    ? `R$ ${value.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`
    : '—';

/** "Name:seller_id" per line. */
export const parseCompetitors = text =>
  String(text || '')
    .split('\n')
    .map(line => {
      const [name, seller = ''] = line.split(':');
      return {name: name.trim(), seller_id: seller.trim()};
    })
    .filter(item => item.name || item.seller_id);

export const formatCompetitors = list =>
  (list || [])
    .map(item => (item.seller_id ? `${item.name}:${item.seller_id}` : item.name))
    .join('\n');

export const settingsToForm = response => {
  const intelligence = response?.intelligence || {};
  const paraguay = response?.comprasparaguai || {};
  return {
    enabled: Boolean(intelligence.enabled),
    minMargin: String(intelligence.min_margin_percent ?? ''),
    interval: String(intelligence.interval_days ?? ''),
    importTax: String(intelligence.cost?.import_tax_percent ?? ''),
    freight: String(intelligence.cost?.freight_per_unit ?? ''),
    paraguayEnabled: Boolean(paraguay.enabled),
    categories: (paraguay.categories || []).join(', '),
    paraguayInterval: String(paraguay.interval_days ?? ''),
    channels: Object.fromEntries(
      Object.entries(intelligence.channels || {}).map(([key, channel]) => [
        key,
        {
          label: channel.label,
          enabled: Boolean(channel.enabled),
          fee: String(channel.fee_percent ?? ''),
          shipping: String(channel.shipping_cost ?? ''),
          onlyRegistered: Boolean(channel.only_registered),
          competitors: formatCompetitors(channel.competitors),
        },
      ]),
    ),
  };
};

/** Keeps every field the screen does not edit; an emptied number goes back to the API default. */
export const formToPayload = (form, response, providerId) => {
  const intelligence = response?.intelligence || {};
  const channels = {};
  Object.entries(form.channels).forEach(([key, channel]) => {
    channels[key] = {
      ...intelligence.channels?.[key],
      enabled: channel.enabled,
      fee_percent: toNumber(channel.fee),
      shipping_cost: toNumber(channel.shipping),
      only_registered: channel.onlyRegistered,
      competitors: parseCompetitors(channel.competitors),
    };
  });

  return {
    provider_id: providerId,
    intelligence: {
      ...intelligence,
      enabled: form.enabled,
      min_margin_percent: toNumber(form.minMargin),
      interval_days: toNumber(form.interval),
      cost: {
        ...intelligence.cost,
        import_tax_percent: toNumber(form.importTax),
        freight_per_unit: toNumber(form.freight),
      },
      channels,
    },
    comprasparaguai: {
      enabled: form.paraguayEnabled,
      categories: toList(form.categories),
      interval_days: toNumber(form.paraguayInterval) ?? 7,
    },
  };
};
