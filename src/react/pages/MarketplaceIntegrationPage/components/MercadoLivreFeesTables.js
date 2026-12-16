import React, {useState} from 'react';
import {Text, TouchableOpacity, View} from 'react-native';

import {mutedColor} from './MercadoLivreInitialStockCard';
import {
  FIXED_FEE_COLUMNS,
  LOGISTIC_KEYS,
  buildFixedFeeRows,
  formatMoney,
  formatPct,
  formatPctRange,
} from '../../mercadoLivreFeesHelpers';

// Read-only tables of the "Taxas e custos" section (api-platform-integration#251, approved prototype).
const tt = (type, key) => global.t?.t('configs', type, key);
const logisticLabel = type => tt('ml_fees', LOGISTIC_KEYS[type] || 'logisticOther');

export function SubTitle({children, palette}) {
  return (
    <Text accessibilityRole="header" style={{fontSize: 16, fontWeight: '600', color: palette.text}}>
      {children}
    </Text>
  );
}

export function Hint({children, palette}) {
  return <Text style={{fontSize: 13, color: palette.textSecondary}}>{children}</Text>;
}

/** columns: [{key, label, align, flex}] · rows: [{key, ...values}] */
export function SimpleTable({columns, rows, palette, emptyText}) {
  const cell = {paddingVertical: 10, paddingHorizontal: 12, fontSize: 14, color: palette.text};
  return (
    <View style={{borderWidth: 1, borderColor: palette.border, borderRadius: 10, overflow: 'hidden'}}>
      <View style={{flexDirection: 'row', backgroundColor: mutedColor(palette.border, 0.6)}}>
        {columns.map(column => (
          <Text key={column.key} style={[cell, {flex: column.flex || 1, fontWeight: '600', textAlign: column.align || 'left'}]}>
            {column.label}
          </Text>
        ))}
      </View>
      {rows.length === 0 ? (
        <Text style={[cell, {color: palette.textSecondary, borderTopWidth: 1, borderTopColor: palette.border}]}>{emptyText}</Text>
      ) : (
        rows.map(row => (
          <View key={row.key} style={{flexDirection: 'row', borderTopWidth: 1, borderTopColor: palette.border}}>
            {columns.map(column => (
              <Text
                key={column.key}
                style={[cell, {flex: column.flex || 1, textAlign: column.align || 'left', fontWeight: column.strong ? '600' : '400'}]}>
                {row[column.key]}
              </Text>
            ))}
          </View>
        ))
      )}
    </View>
  );
}

export function FeeSummary({fees, palette}) {
  const byType = fees?.commission_by_listing_type || {};
  const shipping = Object.values(fees?.shipping_by_logistic || {});
  const shippingAvg = shipping.length
    ? shipping.reduce((sum, stats) => sum + Number(stats.avg || 0) * Number(stats.count || 0), 0) /
      Math.max(1, shipping.reduce((sum, stats) => sum + Number(stats.count || 0), 0))
    : null;
  const tiles = [
    {key: 'classic', label: tt('ml_fees', 'commissionClassic'), value: formatPctRange(byType.gold_special), hint: tt('ml_fees', 'byCategory')},
    {key: 'premium', label: tt('ml_fees', 'commissionPremium'), value: formatPctRange(byType.gold_pro), hint: tt('ml_fees', 'byCategory')},
    {key: 'shipping', label: tt('ml_fees', 'averageShipping'), value: formatMoney(shippingAvg), hint: tt('ml_fees', 'freeShippingListings')},
    {key: 'observed', label: tt('ml_fees', 'effectiveRate'), value: formatPct(fees?.observed?.total?.total_pct), hint: tt('ml_fees', 'effectiveRateHint')},
  ];
  return (
    <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 12}}>
      {tiles.map(tile => (
        <View
          key={tile.key}
          style={{flexGrow: 1, flexBasis: 200, borderWidth: 1, borderColor: palette.border, borderRadius: 10, padding: 14, gap: 4, backgroundColor: '#FCFAF8'}}>
          <Text style={{fontSize: 13, color: palette.textSecondary}}>{tile.label}</Text>
          <Text style={{fontSize: 20, fontWeight: '700', color: palette.text}}>{tile.value}</Text>
          <Text style={{fontSize: 12, color: palette.textSecondary}}>{tile.hint}</Text>
        </View>
      ))}
    </View>
  );
}

export function CommissionTable({fees, palette}) {
  const [expanded, setExpanded] = useState(false);
  const all = fees?.commissions || [];
  const rows = (expanded ? all : all.slice(0, 5)).map((row, index) => ({
    key: `${row.category_id}-${row.listing_type_id}-${index}`,
    category: row.category_name || row.category_id,
    type: row.listing_type_name || row.listing_type_id,
    pct: formatPctRange({min: row.percentage_fee_min, max: row.percentage_fee_max}),
    items: String(row.items ?? 0),
  }));
  return (
    <View style={{gap: 10}}>
      <View style={{flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8}}>
        <SubTitle palette={palette}>{tt('ml_fees', 'commissionTitle')}</SubTitle>
        {all.length > 5 ? (
          <TouchableOpacity accessibilityRole="button" onPress={() => setExpanded(!expanded)} style={{minHeight: 44, justifyContent: 'center'}}>
            <Text style={{fontSize: 14, fontWeight: '600', color: palette.primary}}>
              {tt('ml_fees', expanded ? 'showLess' : 'showAllCategories')}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
      <SimpleTable
        palette={palette}
        emptyText={tt('ml_fees', 'noData')}
        columns={[
          {key: 'category', label: tt('ml_fees', 'columnCategory'), flex: 3},
          {key: 'type', label: tt('ml_fees', 'columnListingType'), flex: 1.4},
          {key: 'pct', label: tt('ml_fees', 'columnCommission'), align: 'right', flex: 1.6},
          {key: 'items', label: tt('ml_fees', 'columnListings'), align: 'right'},
        ]}
        rows={rows}
      />
    </View>
  );
}

export function FixedFeeTable({fees, palette}) {
  const rows = buildFixedFeeRows(fees?.fixed_fee_bands).map(row => ({
    key: String(row.from),
    range:
      row.to === null
        ? `${tt('ml_fees', 'from')} ${formatMoney(row.from)}`
        : row.from <= 0
          ? `${tt('ml_fees', 'upTo')} ${formatMoney(row.to)}`
          : `${formatMoney(row.from)} – ${formatMoney(row.to)}`,
    ...Object.fromEntries(FIXED_FEE_COLUMNS.map(type => [type, formatMoney(row.fees[type])])),
  }));
  return (
    <View style={{gap: 10, flexGrow: 1, flexBasis: 320, minWidth: 0}}>
      <SubTitle palette={palette}>{tt('ml_fees', 'fixedFeeTitle')}</SubTitle>
      <SimpleTable
        palette={palette}
        emptyText={tt('ml_fees', 'noData')}
        columns={[{key: 'range', label: tt('ml_fees', 'columnPrice'), flex: 1.8}].concat(
          FIXED_FEE_COLUMNS.map(type => ({key: type, label: logisticLabel(type), align: 'right'})),
        )}
        rows={rows}
      />
      {fees?.free_shipping_threshold ? (
        <Hint palette={palette}>{`${tt('ml_fees', 'freeShippingFrom')} ${formatMoney(fees.free_shipping_threshold)}.`}</Hint>
      ) : null}
    </View>
  );
}

export function ShippingTable({fees, palette}) {
  const rows = Object.entries(fees?.shipping_by_logistic || {}).map(([type, stats]) => ({
    key: type,
    name: logisticLabel(type),
    avg: formatMoney(stats.avg),
    range: `${formatMoney(stats.min)} – ${formatMoney(stats.max)}`,
  }));
  return (
    <View style={{gap: 10, flexGrow: 1, flexBasis: 320, minWidth: 0}}>
      <SubTitle palette={palette}>{tt('ml_fees', 'shippingTitle')}</SubTitle>
      <SimpleTable
        palette={palette}
        emptyText={tt('ml_fees', 'noShipping')}
        columns={[
          {key: 'name', label: tt('ml_fees', 'columnLogistic'), flex: 1.4},
          {key: 'avg', label: tt('ml_fees', 'columnAverage'), align: 'right'},
          {key: 'range', label: tt('ml_fees', 'columnRange'), align: 'right', flex: 1.4},
        ]}
        rows={rows}
      />
      <Hint palette={palette}>{tt('ml_fees', 'shippingHint')}</Hint>
    </View>
  );
}

export function FullTable({fees, palette}) {
  const rows = (fees?.full_billing?.months || []).map(month => ({
    key: month.period,
    period: month.period.split('-').reverse().join('/'),
    amount: formatMoney(month.amount),
    unit: formatMoney(month.per_unit),
  }));
  return (
    <View style={{gap: 10, flexGrow: 1, flexBasis: 320, minWidth: 0}}>
      <SubTitle palette={palette}>{tt('ml_fees', 'fullTitle')}</SubTitle>
      <SimpleTable
        palette={palette}
        emptyText={tt('ml_fees', 'noFull')}
        columns={[
          {key: 'period', label: tt('ml_fees', 'columnMonth')},
          {key: 'amount', label: tt('ml_fees', 'columnFullCharges'), align: 'right', flex: 1.4},
          {key: 'unit', label: tt('ml_fees', 'columnPerUnit'), align: 'right', flex: 1.2},
        ]}
        rows={rows}
      />
    </View>
  );
}

export function ObservedTable({fees, palette}) {
  const observed = fees?.observed || {};
  const rows = Object.entries(observed.by_logistic || {}).map(([type, row]) => ({
    key: type,
    name: logisticLabel(type),
    orders: String(row.orders ?? 0),
    fees: formatPct(row.fees_pct),
    shipping: formatPct(row.shipping_pct),
    total: formatPct(row.total_pct),
  }));
  return (
    <View style={{gap: 10, flexGrow: 1, flexBasis: 320, minWidth: 0}}>
      <SubTitle palette={palette}>{`${tt('ml_fees', 'observedTitle')} (${observed.days || 90} ${tt('ml_fees', 'days')})`}</SubTitle>
      <SimpleTable
        palette={palette}
        emptyText={tt('ml_fees', 'noObserved')}
        columns={[
          {key: 'name', label: tt('ml_fees', 'columnLogistic'), flex: 1.3},
          {key: 'orders', label: tt('ml_fees', 'columnSales'), align: 'right'},
          {key: 'fees', label: tt('ml_fees', 'columnFees'), align: 'right'},
          {key: 'shipping', label: tt('ml_fees', 'columnShipping'), align: 'right'},
          {key: 'total', label: tt('ml_fees', 'columnTotal'), align: 'right', strong: true},
        ]}
        rows={rows}
      />
      <Hint palette={palette}>{tt('ml_fees', 'observedHint')}</Hint>
    </View>
  );
}
