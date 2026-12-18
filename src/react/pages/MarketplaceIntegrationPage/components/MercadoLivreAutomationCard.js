import React, {useEffect, useState} from 'react';
import {Text, View} from 'react-native';

import {fetchPeopleConfigs} from '../../fetchPeopleConfigs';
import MercadoLivreConfigSwitch from './MercadoLivreConfigSwitch';

// "Automação" tab of the Mercado Livre screen (ui-common#230): the automatic price switches of the company
// and the state of the Mercado Livre routines (read only; the schedule is kept in maintenance-routines).
const tt = (type, key) => global.t?.t('configs', type, key);

export const ML_ROUTINES = [
  'mercadolivre_orders_sync',
  'mercadolivre_finance_sync',
  'mercadolivre_fees_sync',
  'mercadolivre_full_replenishment_sync',
  'products_auto_manage',
  'mercadolivre_purchases_cost',
];

export const parseRoutines = value => {
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

/** "a cada minuto" / "todo dia às 04:20" / the raw expression. */
export const describeCron = expression => {
  const parts = String(expression || '').trim().split(/\s+/);
  if (parts.length !== 5) return String(expression || '');
  const [minute, hour, day, month, weekday] = parts;
  if (parts.every(part => part === '*')) return tt('ml_tabs', 'everyMinute');
  if (/^\d+$/.test(minute) && /^\d+$/.test(hour) && day === '*' && month === '*' && weekday === '*') {
    return `${tt('ml_tabs', 'dailyAt')} ${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`;
  }
  return String(expression);
};

function Section({title, children, palette}) {
  return (
    <View style={{backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: palette.border, borderRadius: 12, padding: 24, gap: 16}}>
      <Text accessibilityRole="header" style={{fontSize: 18, fontWeight: '700', color: palette.text}}>{title}</Text>
      {children}
    </View>
  );
}

export default function MercadoLivreAutomationCard({providerId, palette, showError, showSuccess}) {
  const [routines, setRoutines] = useState(null);

  useEffect(() => {
    let alive = true;
    if (!providerId) return undefined;
    fetchPeopleConfigs({peopleIri: `/people/${providerId}`, configKeys: ['maintenance-routines']})
      .then(items => alive && setRoutines(parseRoutines(items[0]?.configValue)))
      .catch(() => alive && setRoutines({}));
    return () => {
      alive = false;
    };
  }, [providerId]);

  const switchProps = {providerId, palette, showError, showSuccess, savedText: tt('ml_tabs', 'saved'), errorText: tt('ml_tabs', 'saveError')};

  return (
    <View style={{gap: 16}}>
      <Section title={tt('ml_tabs', 'priceTitle')} palette={palette}>
        <MercadoLivreConfigSwitch
          {...switchProps}
          configKey="auto-manage-price-enabled"
          label={tt('ml_tabs', 'autoPrice')}
          hint={tt('ml_tabs', 'autoPriceHint')}
        />
        <View style={{borderTopWidth: 1, borderTopColor: palette.border}} />
        <MercadoLivreConfigSwitch
          {...switchProps}
          configKey="auto-manage-price-floor-enabled"
          label={tt('ml_tabs', 'priceFloor')}
          hint={tt('ml_tabs', 'priceFloorHint')}
          warning={tt('ml_tabs', 'priceRevertHint')}
        />
      </Section>

      <Section title={tt('ml_tabs', 'routinesTitle')} palette={palette}>
        <Text style={{fontSize: 13, color: palette.textSecondary}}>{tt('ml_tabs', 'routinesHint')}</Text>
        {ML_ROUTINES.map(key => {
          const routine = routines?.[key];
          const on = Boolean(routine?.enabled);
          return (
            <View
              key={key}
              style={{flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: palette.border}}>
              <View style={{gap: 2, flexShrink: 1, minWidth: 0}}>
                <Text style={{fontSize: 14, fontWeight: '600', color: palette.text}}>{tt('ml_tabs', `routine_${key}`)}</Text>
                <Text style={{fontSize: 13, color: palette.textSecondary}}>
                  {on ? describeCron(routine.cronExpression) : tt('ml_tabs', 'routineOffHint')}
                </Text>
              </View>
              <View style={{borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: on ? '#E8F3EA' : '#F1ECE8'}}>
                <Text style={{fontSize: 13, fontWeight: '600', color: on ? '#1F6B34' : '#5E4B3F'}}>
                  {routines === null ? '…' : tt('ml_tabs', on ? 'routineOn' : 'routineOff')}
                </Text>
              </View>
            </View>
          );
        })}
      </Section>
    </View>
  );
}
