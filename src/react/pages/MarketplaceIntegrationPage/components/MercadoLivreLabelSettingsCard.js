import React, {useCallback, useEffect, useState} from 'react';
import {ActivityIndicator, Switch, Text, View} from 'react-native';

import {api} from '@controleonline/ui-common/src/api';

// "Etiquetas de envio" of the company's Mercado Livre settings (api-platform-integration#247): agency
// labels come with the simplified DANFE as a second page; by default only the label is printed. The
// labels panel of the conference display only reads this option.
const ENDPOINT = '/marketplace/integrations/mercadolivre/labels/settings';
const tt = (type, key) => global.t?.t('configs', type, key);

const MercadoLivreLabelSettingsCard = ({providerId, palette, showError, showSuccess}) => {
  const [printDanfe, setPrintDanfe] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!providerId) return undefined;
    let cancelled = false;
    api.fetch(ENDPOINT, {params: {provider_id: providerId}})
      .then(response => {
        if (!cancelled) setPrintDanfe(Boolean(response?.print_danfe));
      })
      .catch(() => {
        if (!cancelled) setPrintDanfe(false);
      });
    return () => {
      cancelled = true;
    };
  }, [providerId]);

  const toggle = useCallback(async value => {
    setSaving(true);
    try {
      const response = await api.fetch(ENDPOINT, {
        method: 'PUT',
        body: {provider_id: providerId, print_danfe: value},
      });
      setPrintDanfe(Boolean(response?.print_danfe));
      showSuccess?.(tt('marketplace_message', 'labelSettingsSaved'));
    } catch (error) {
      showError?.(tt('marketplace_message', 'labelSettingsError'));
    } finally {
      setSaving(false);
    }
  }, [providerId, showError, showSuccess]);

  return (
    <View style={{backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: palette.border, borderRadius: 12, padding: 24, gap: 12}}>
      <Text accessibilityRole="header" style={{fontSize: 18, fontWeight: '700', color: palette.text}}>
        {tt('marketplace_title', 'shippingLabels')}
      </Text>
      <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap'}}>
        <View style={{gap: 4, flexShrink: 1, minWidth: 0}}>
          <Text style={{fontSize: 15, fontWeight: '600', color: palette.text}}>
            {tt('marketplace_label', 'printDanfeWithLabel')}
          </Text>
          <Text style={{fontSize: 14, color: palette.textSecondary}}>
            {tt('marketplace_message', 'printDanfeWithLabelHint')}
          </Text>
        </View>
        {printDanfe === null || saving ? (
          <ActivityIndicator color={palette.primary} />
        ) : (
          <Switch
            accessibilityLabel={tt('marketplace_label', 'printDanfeWithLabel')}
            value={printDanfe}
            onValueChange={toggle}
            trackColor={{true: palette.primary}}
          />
        )}
      </View>
    </View>
  );
};

export default MercadoLivreLabelSettingsCard;
