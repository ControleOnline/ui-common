import React, {useCallback, useEffect, useState} from 'react';
import {ActivityIndicator, Switch, Text, View} from 'react-native';

import {api} from '@controleonline/ui-common/src/api';
import {fetchPeopleConfigs} from '../../fetchPeopleConfigs';

// On/off company config ("1"/"0") of the Mercado Livre screen (ui-common#230): reads it with the official
// /configs collection and saves with /configs/add-configs, keeping the module of the stored config.
export const isOn = value => ['1', 'true', 'yes', 'on'].includes(String(value ?? '').replace(/"/g, '').trim().toLowerCase());

export default function MercadoLivreConfigSwitch({providerId, configKey, label, hint, warning, palette, showError, showSuccess, savedText, errorText, defaultOn = false}) {
  const [value, setValue] = useState(null);
  const [module, setModule] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    if (!providerId) return undefined;
    fetchPeopleConfigs({peopleIri: `/people/${providerId}`, configKeys: [configKey]})
      .then(items => {
        if (!alive) return;
        // A config never saved shows the default of the API (e.g. the label cache is on unless turned off).
        const stored = items[0]?.configValue;
        setValue(stored === undefined || stored === null || String(stored).trim() === '' ? defaultOn : isOn(stored));
        setModule(items[0]?.module?.['@id'] || items[0]?.module || null);
      })
      .catch(() => alive && setValue(false));
    return () => {
      alive = false;
    };
  }, [providerId, configKey, defaultOn]);

  const toggle = useCallback(
    async next => {
      setSaving(true);
      try {
        await api.fetch('/configs/add-configs', {
          method: 'POST',
          body: {
            people: `/people/${providerId}`,
            configKey,
            configValue: next ? '1' : '0',
            visibility: 'private',
            ...(module ? {module} : {}),
          },
        });
        setValue(next);
        showSuccess?.(savedText);
      } catch (error) {
        showError?.(error?.message || errorText);
      } finally {
        setSaving(false);
      }
    },
    [providerId, configKey, module, showError, showSuccess, savedText, errorText],
  );

  return (
    <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap'}}>
      <View style={{gap: 2, flexShrink: 1, minWidth: 0, maxWidth: 640}}>
        <Text style={{fontSize: 14, fontWeight: '600', color: palette.text}}>{label}</Text>
        {hint ? <Text style={{fontSize: 13, color: palette.textSecondary}}>{hint}</Text> : null}
        {warning ? <Text style={{fontSize: 13, color: '#8A5300'}}>{warning}</Text> : null}
      </View>
      {value === null || saving ? (
        <ActivityIndicator color={palette.primary} />
      ) : (
        <Switch accessibilityLabel={label} value={value} onValueChange={toggle} />
      )}
    </View>
  );
}
