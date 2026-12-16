// Pure helpers of the "Taxas e custos" section of the Mercado Livre integration (api-platform-integration#251,
// ui-common#211). The API answers GET /marketplace/integrations/mercadolivre/fees with the snapshot of the
// queued job ml_fees_sync, the own Flex cost and the default packaging.

const FEES_JOB_TYPE = 'ml_fees_sync';

const LOGISTIC_KEYS = {
  self_service: 'logisticFlex',
  xd_drop_off: 'logisticAgency',
  cross_docking: 'logisticPickup',
  drop_off: 'logisticDropOff',
  fulfillment: 'logisticFull',
  unknown: 'logisticOther',
};

/** Logistic types shown in the fixed fee table, in this order. */
const FIXED_FEE_COLUMNS = ['self_service', 'xd_drop_off', 'cross_docking', 'fulfillment'];

const toNumber = value => {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  let text = String(value).replace(/R\$|\s/g, '');
  if (text.includes(',')) text = text.replace(/\./g, '').replace(',', '.');
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
};

const formatMoney = value => {
  const number = toNumber(value);
  return number === null
    ? '—'
    : number.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
};

const formatPct = value => {
  const number = toNumber(value);
  return number === null
    ? '—'
    : `${number.toLocaleString('pt-BR', {minimumFractionDigits: 1, maximumFractionDigits: 1})}%`;
};

const formatPctRange = stats => {
  if (!stats || stats.min === null || stats.min === undefined) return '—';
  return Math.abs(Number(stats.min) - Number(stats.max)) < 0.05
    ? formatPct(stats.min)
    : `${formatPct(stats.min)} a ${formatPct(stats.max)}`;
};

/** Text of a money field (blank for null) for an input. */
const moneyInput = value => {
  const number = toNumber(value);
  return number === null ? '' : number.toFixed(2).replace('.', ',');
};

/** Rows of the fixed fee table: one per price band edge, a column per logistic type. */
const buildFixedFeeRows = bands => {
  if (!bands || typeof bands !== 'object') return [];
  const edges = new Set();
  FIXED_FEE_COLUMNS.forEach(type => {
    (bands[type] || []).forEach(band => edges.add(Number(band.price_from) || 0));
  });
  const starts = [...edges].sort((a, b) => a - b);
  const feeAt = (type, price) => {
    const band = (bands[type] || []).find(
      item => price + 0.001 >= Number(item.price_from) && (item.price_to === null || item.price_to === undefined || price <= Number(item.price_to) + 0.001),
    );
    return band ? Number(band.fixed_fee) : null;
  };
  return starts.map((from, index) => ({
    from,
    to: index + 1 < starts.length ? Math.round((starts[index + 1] - 0.01) * 100) / 100 : null,
    fees: Object.fromEntries(FIXED_FEE_COLUMNS.map(type => [type, feeAt(type, from)])),
  }));
};

const packagingTotal = items =>
  Math.round(
    (items || []).reduce((sum, item) => sum + (toNumber(item.unit_cost) || 0) * (toNumber(item.quantity) || 0), 0) * 100,
  ) / 100;

/** Payload of POST /fees/settings from the editable fields of the screen. */
const buildSettingsPayload = ({flexPerDelivery, regions, packaging}) => ({
  flex: {
    per_delivery: toNumber(flexPerDelivery),
    regions: (regions || [])
      .filter(region => String(region.zip_from || '').trim() && String(region.zip_to || '').trim())
      .map(region => ({
        name: String(region.name || '').trim(),
        zip_from: String(region.zip_from || '').replace(/\D/g, ''),
        zip_to: String(region.zip_to || '').replace(/\D/g, ''),
        cost: toNumber(region.cost),
      })),
  },
  packaging: {
    items: (packaging || [])
      .filter(item => String(item.name || '').trim() || toNumber(item.unit_cost) !== null)
      .map(item => ({
        name: String(item.name || '').trim(),
        unit_cost: toNumber(item.unit_cost) ?? 0,
        quantity: toNumber(item.quantity) ?? 1,
      })),
  },
});

/** Editable state of the screen from the API answer (empty packaging starts with saquinho + etiqueta at 0). */
const editableFromSettings = (settings, defaultItemNames = []) => {
  const items = settings?.packaging?.items || [];
  return {
    flexPerDelivery: moneyInput(settings?.flex?.per_delivery),
    regions: (settings?.flex?.regions || []).map(region => ({...region, cost: moneyInput(region.cost)})),
    packaging: (items.length
      ? items
      : defaultItemNames.map(name => ({name, unit_cost: null, quantity: 1}))
    ).map(item => ({name: item.name, unit_cost: moneyInput(item.unit_cost), quantity: String(item.quantity ?? 1)})),
  };
};

module.exports = {FEES_JOB_TYPE, LOGISTIC_KEYS, FIXED_FEE_COLUMNS, toNumber, formatMoney, formatPct, formatPctRange, moneyInput, buildFixedFeeRows, packagingTotal, buildSettingsPayload, editableFromSettings};
