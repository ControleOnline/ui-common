import React, {useCallback, useEffect, useState} from 'react';
import {Text, TextInput, View} from 'react-native';

import {api} from '@controleonline/ui-common/src/api';
import {fetchPeopleConfigs} from '../../fetchPeopleConfigs';
import MercadoLivreConfigSwitch from './MercadoLivreConfigSwitch';

// Label cache of the shipping tab (ui-common#236, api-platform-integration#294): the labels of the shipments
// ready to print are kept in the system, so the panel and the batch print do not wait for Mercado Livre.
const tt = (type, key) => global.t?.t('configs', type, key);
export const LABEL_CACHE_DAYS_KEY = 'mercadolivre-label-cache-days';
export const LABEL_CACHE_DEFAULT_DAYS = 15;

const cardStyle = palette => ({backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: palette.border, borderRadius: 12, padding: 24, gap: 16});

function RetentionDays({providerId, palette, showError, showSuccess}) {
  const [value, setValue] = useState('');
  const [saved, setSaved] = useState('');
  const [module, setModule] = useState(null);

  useEffect(() => {
    let alive = true;
    if (!providerId) return undefined;
    fetchPeopleConfigs({peopleIri: `/people/${providerId}`, configKeys: [LABEL_CACHE_DAYS_KEY]})
      .then(items => {
        if (!alive) return;
        const days = String(Number(String(items[0]?.configValue ?? '').replace(/\D+/g, '')) || LABEL_CACHE_DEFAULT_DAYS);
        setValue(days);
        setSaved(days);
        setModule(items[0]?.module?.['@id'] || items[0]?.module || null);
      })
      .catch(() => alive && setValue(String(LABEL_CACHE_DEFAULT_DAYS)));
    return () => {
      alive = false;
    };
  }, [providerId]);

  const save = useCallback(async () => {
    const days = Math.min(90, Math.max(1, Number(value) || LABEL_CACHE_DEFAULT_DAYS));
    setValue(String(days));
    if (String(days) === saved) return;
    try {
      await api.fetch('/configs/add-configs', {
        method: 'POST',
        body: {people: `/people/${providerId}`, configKey: LABEL_CACHE_DAYS_KEY, configValue: String(days), visibility: 'private', ...(module ? {module} : {})},
      });
      setSaved(String(days));
      showSuccess?.(tt('ml_tabs', 'saved'));
    } catch (error) {
      showError?.(error?.message || tt('ml_tabs', 'saveError'));
    }
  }, [module, providerId, saved, showError, showSuccess, value]);

  return (
    <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap'}}>
      <View style={{gap: 2, flexShrink: 1, minWidth: 0, maxWidth: 640}}>
        <Text style={{fontSize: 14, fontWeight: '600', color: palette.text}}>{tt('ml_tabs', 'labelCacheDays')}</Text>
        <Text style={{fontSize: 13, color: palette.textSecondary}}>{tt('ml_tabs', 'labelCacheDaysHint')}</Text>
      </View>
      <TextInput
        accessibilityLabel={tt('ml_tabs', 'labelCacheDays')}
        keyboardType="number-pad"
        value={value}
        onChangeText={text => setValue(text.replace(/\D+/g, '').slice(0, 2))}
        onBlur={save}
        onSubmitEditing={save}
        style={{width: 72, minHeight: 40, borderWidth: 1, borderColor: palette.border, borderRadius: 8, paddingHorizontal: 12, color: palette.text, textAlign: 'center'}}
      />
    </View>
  );
}

export default function MercadoLivreLabelCacheCard({providerId, palette, showError, showSuccess}) {
  const common = {providerId, palette, showError, showSuccess, savedText: tt('ml_tabs', 'saved'), errorText: tt('ml_tabs', 'saveError')};
  return (
    <View style={cardStyle(palette)}>
      <Text accessibilityRole="header" style={{fontSize: 18, fontWeight: '700', color: palette.text}}>{tt('ml_tabs', 'labelCacheTitle')}</Text>
      <MercadoLivreConfigSwitch
        {...common}
        configKey="mercadolivre-label-cache-enabled"
        defaultOn
        label={tt('ml_tabs', 'labelCacheEnabled')}
        hint={tt('ml_tabs', 'labelCacheEnabledHint')}
      />
      <MercadoLivreConfigSwitch
        {...common}
        configKey="mercadolivre-label-cache-zpl"
        label={tt('ml_tabs', 'labelCacheZpl')}
        hint={tt('ml_tabs', 'labelCacheZplHint')}
      />
      <RetentionDays providerId={providerId} palette={palette} showError={showError} showSuccess={showSuccess} />
    </View>
  );
}
