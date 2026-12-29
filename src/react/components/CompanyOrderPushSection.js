// Company-wide switch of the new order push, shown on NotificationsPage for the manager app.
import React, {useCallback, useEffect, useState} from 'react';
import {Switch, Text, View} from 'react-native';
import {useStore} from '@store';
import {useMessage} from '@controleonline/ui-common/src/react/components/MessageService';
import {fetchPeopleConfigs} from '@controleonline/ui-common/src/react/pages/fetchPeopleConfigs';
import {
  COMPANY_ORDER_PUSH_KEY,
  isCompanyOrderPushEnabled,
} from '@controleonline/ui-common/src/react/utils/companyOrderPush';

export default function CompanyOrderPushSection({styles}) {
  const peopleStore = useStore('people');
  const configsStore = useStore('configs');
  const {showError, showSuccess} = useMessage() || {};
  const companyId = peopleStore.getters?.currentCompany?.id;
  // null while unknown: the switch is never shown with a guessed value.
  const [enabled, setEnabled] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setEnabled(null);
    if (companyId) {
      fetchPeopleConfigs({
        peopleIri: `/people/${companyId}`,
        configKeys: [COMPANY_ORDER_PUSH_KEY],
      })
        .then(items => {
          if (active) setEnabled(isCompanyOrderPushEnabled(items?.[0]?.configValue));
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [companyId]);

  const save = useCallback(
    async next => {
      setSaving(true);
      try {
        await configsStore.actions.addConfigs({
          configKey: COMPANY_ORDER_PUSH_KEY,
          configValue: next ? '1' : '0',
          people: `/people/${companyId}`,
          module: 4,
          visibility: 'private',
        });
        setEnabled(next);
        showSuccess?.('Aviso de novos pedidos da empresa atualizado.');
      } catch (error) {
        showError?.(error?.message || 'Não foi possível salvar o aviso da empresa.');
      } finally {
        setSaving(false);
      }
    },
    [companyId, configsStore, showError, showSuccess],
  );

  if (enabled === null) return null;

  return (
    <View style={styles.section}>
      <View style={styles.card}>
        <View style={styles.toggleRow}>
          <View style={styles.toggleCopy}>
            <Text style={styles.toggleLabel}>Avisar novos pedidos da empresa</Text>
            <Text style={styles.toggleHint}>
              {enabled
                ? 'Toda venda, de qualquer canal, envia push para a equipe.'
                : 'Desligado. Ninguém da empresa recebe push de novo pedido.'}
            </Text>
          </View>
          <Switch
            value={enabled}
            disabled={saving}
            onValueChange={save}
            accessibilityLabel="Avisar novos pedidos da empresa por push"
          />
        </View>
      </View>
    </View>
  );
}
