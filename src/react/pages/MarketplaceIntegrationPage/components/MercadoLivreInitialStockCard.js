import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {ActivityIndicator, Text, TouchableOpacity, View} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';

import {api} from '@controleonline/ui-common/src/api';
import {ConfirmModal} from '@controleonline/ui-common/src/react/components/ConfirmModal';
import {withOpacity} from '@controleonline/ui-layout/src/styles/branding';

import styles from '../../IntegrationConfigPage.styles';
import IntegrationJobsPanel from '../../../components/integrations/IntegrationJobsPanel';
import useIntegrationJobs, {isJobRunning} from '../../../components/integrations/useIntegrationJobs';

// "Estoque inicial" of the Mercado Livre integration (api-platform-integration#175): links the ERP
// warehouses to the ML stock types, queues a preview and, after confirming it, the load. Every load is the
// new mark: only sales after it take stock out.
const CREATE = '__create__';
const TYPES = ['ml_stock_preview', 'ml_stock_load'];
const TYPE_LABELS = {
  ml_stock_preview: 'Previa do estoque',
  ml_stock_load: 'Carga do estoque',
};

const SLOTS = [
  {
    key: 'own',
    title: 'Galpao proprio',
    hint: 'Anuncios que nao sao Full: Flex, agencia e coleta.',
    createLabel: 'Criar "Galpão"',
  },
  {
    key: 'fulfillment',
    title: 'Deposito Full',
    hint: 'Estoque guardado nos centros do Mercado Livre (fulfillment).',
    createLabel: 'Criar "Full Mercado Livre"',
  },
];

const formatDate = value => {
  if (!value) return '';
  const date = new Date(String(value).replace(' ', 'T'));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString('pt-BR');
};

export const describeStockResult = job => {
  const result = job?.result;
  if (!result || job.state !== 'done') return '';
  const products = result.products || {};
  const units = result.units || {};
  const parts = [
    `Proprio: ${products.own ?? 0} produto(s), ${units.own ?? 0} un`,
    `Full: ${products.fulfillment ?? 0} produto(s), ${units.fulfillment ?? 0} un`,
    `${result.changed ?? 0} mudam`,
  ];
  if (result.unlinked_listings) parts.push(`${result.unlinked_listings} anuncio(s) sem produto no ERP`);
  return parts.join(' · ');
};

export default function MercadoLivreInitialStockCard({providerId, accent = '#111827', shadowStyle, showError, showSuccess}) {
  const [setup, setSetup] = useState(null);
  const [selection, setSelection] = useState({own: null, fulfillment: null});
  const [saving, setSaving] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const {jobs, loading, refresh} = useIntegrationJobs('mercadolivre', providerId, {types: TYPES});

  const loadSetup = useCallback(async () => {
    if (!providerId) return;
    try {
      const response = await api.fetch('/marketplace/integrations/mercadolivre/stock/setup', {
        params: {provider_id: providerId},
      });
      setSetup(response);
      setSelection({
        own: response?.mapping?.own ?? null,
        fulfillment: response?.mapping?.fulfillment ?? null,
      });
    } catch (error) {
      showError?.(error?.message || 'Nao foi possivel carregar o estoque do Mercado Livre.');
    }
  }, [providerId, showError]);

  useEffect(() => {
    loadSetup();
  }, [loadSetup]);

  const lastLoadJob = jobs.find(job => job.type === 'ml_stock_load');
  useEffect(() => {
    if (lastLoadJob?.state === 'done') loadSetup();
  }, [lastLoadJob?.id, lastLoadJob?.state, loadSetup]);

  const inventories = Array.isArray(setup?.inventories) ? setup.inventories : [];
  const mapping = setup?.mapping || null;
  const lastLoad = setup?.last_load || null;
  const running = jobs.some(isJobRunning);
  const lastPreview = jobs.find(job => job.type === 'ml_stock_preview');
  const previewReady =
    lastPreview?.state === 'done' &&
    (!lastLoadJob || Number(lastPreview.id) > Number(lastLoadJob.id));
  const dirty =
    String(selection.own ?? '') !== String(mapping?.own ?? '') ||
    String(selection.fulfillment ?? '') !== String(mapping?.fulfillment ?? '');

  const saveMapping = useCallback(async () => {
    if (!selection.own || !selection.fulfillment) {
      showError?.('Escolha o galpao proprio e o deposito Full.');
      return;
    }
    setSaving(true);
    try {
      const body = {provider_id: providerId};
      SLOTS.forEach(slot => {
        if (selection[slot.key] === CREATE) body[`create_${slot.key}`] = true;
        else body[`${slot.key}_inventory_id`] = selection[slot.key];
      });
      const response = await api.fetch('/marketplace/integrations/mercadolivre/stock/setup', {
        method: 'POST',
        body,
      });
      setSetup(response);
      setSelection({own: response?.mapping?.own ?? null, fulfillment: response?.mapping?.fulfillment ?? null});
      showSuccess?.('Vinculo dos depositos salvo.');
    } catch (error) {
      const code = error?.error || error?.message;
      showError?.(
        code === 'same_inventory'
          ? 'O galpao proprio e o deposito Full precisam ser depositos diferentes.'
          : code || 'Nao foi possivel salvar o vinculo.',
      );
    } finally {
      setSaving(false);
    }
  }, [providerId, selection, showError, showSuccess]);

  const queuePreview = useCallback(async () => {
    try {
      await api.fetch('/marketplace/integrations/mercadolivre/stock/initial/preview', {
        method: 'POST',
        body: {provider_id: providerId},
      });
      await refresh();
      showSuccess?.('Previa enviada para a fila. O resultado aparece abaixo quando terminar.');
    } catch (error) {
      showError?.(error?.message || 'Nao foi possivel enfileirar a previa.');
    }
  }, [providerId, refresh, showError, showSuccess]);

  const queueLoad = useCallback(async () => {
    setConfirmVisible(false);
    try {
      await api.fetch('/marketplace/integrations/mercadolivre/stock/initial/apply', {
        method: 'POST',
        body: {provider_id: providerId, confirm: true},
      });
      await refresh();
      showSuccess?.('Sincronizacao enviada para a fila.');
    } catch (error) {
      showError?.(error?.message || 'Nao foi possivel enfileirar a sincronizacao.');
    }
  }, [providerId, refresh, showError, showSuccess]);

  const confirmMessage = useMemo(() => {
    const result = lastPreview?.result || {};
    return [
      'O ERP vai receber as quantidades atuais do Mercado Livre:',
      describeStockResult(lastPreview),
      'O estoque atual do ERP sera guardado num snapshot antes da carga.',
      'Vendas anteriores a esta carga nao baixam estoque; as seguintes baixam do deposito do tipo de envio.',
      result.changed === 0 ? 'Nenhuma quantidade muda.' : '',
    ]
      .filter(Boolean)
      .join('\n\n');
  }, [lastPreview]);

  const renderSlot = slot => (
    <View key={slot.key} style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>{slot.title}</Text>
      <Text style={styles.fieldKey}>{slot.hint}</Text>
      <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8}}>
        {[...inventories, {id: CREATE, name: slot.createLabel}].map(inventory => {
          const selected = String(selection[slot.key]) === String(inventory.id);
          return (
            <TouchableOpacity
              key={`${slot.key}-${inventory.id}`}
              accessibilityRole="button"
              activeOpacity={0.88}
              onPress={() => setSelection(current => ({...current, [slot.key]: inventory.id}))}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: selected ? accent : '#E2E8F0',
                backgroundColor: selected ? withOpacity('#FFE600', 0.22) : '#F8FAFC',
              }}>
              <Text style={styles.fieldLabel}>
                {inventory.id === CREATE ? `+ ${inventory.name}` : inventory.name}
              </Text>
              {inventory.type && inventory.id !== CREATE ? (
                <Text style={styles.fieldKey}>{inventory.type === 'fulfillment' ? 'Full' : inventory.type}</Text>
              ) : null}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );

  const button = (label, icon, onPress, disabled, busy = false) => (
    <TouchableOpacity
      accessibilityRole="button"
      style={[styles.saveButton, {backgroundColor: accent}, disabled && styles.saveButtonDisabled]}
      disabled={disabled}
      activeOpacity={0.9}
      onPress={onPress}>
      {busy ? <ActivityIndicator color="#FFFFFF" /> : <Icon name={icon} size={16} color="#FFFFFF" />}
      <Text style={styles.saveButtonText}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <>
      <View style={[styles.formCard, shadowStyle]}>
        <Text style={styles.cardTitle}>Estoque inicial</Text>
        <Text style={styles.cardSubtitle}>
          Vincule os depositos do ERP aos estoques do Mercado Livre e puxe as quantidades de la. Pode sincronizar de
          novo quando quiser: cada carga vira o novo marco e so as vendas depois dela baixam estoque.
        </Text>
        <View style={styles.fieldList}>{SLOTS.map(renderSlot)}</View>
        {button('Salvar vinculo', 'save', saveMapping, saving || !dirty, saving)}

        <View style={[styles.fieldGroup, {marginTop: 12}]}>
          <Text style={styles.fieldLabel}>Ultima carga</Text>
          <Text style={styles.fieldKey}>
            {lastLoad?.loaded_at
              ? `${formatDate(lastLoad.loaded_at)}${lastLoad.by_name ? ` por ${lastLoad.by_name}` : ''} · ` +
                `${(lastLoad.products?.own ?? 0) + (lastLoad.products?.fulfillment ?? 0)} produto(s), ` +
                `${lastLoad.units?.own ?? 0} un no proprio e ${lastLoad.units?.fulfillment ?? 0} un no Full`
              : 'Nenhuma carga feita ainda. Enquanto isso, as vendas do Mercado Livre nao baixam estoque.'}
          </Text>
          <Text style={styles.fieldKey}>
            {setup?.stock_master === 'erp'
              ? 'O ERP envia o estoque para o Mercado Livre.'
              : 'O Mercado Livre e a fonte do estoque: o ERP nao envia quantidades para la.'}
          </Text>
        </View>

        {button('Ver previa', 'eye', queuePreview, !mapping || dirty || running)}
        {button(
          'Sincronizar estoque do Mercado Livre',
          'download-cloud',
          () => setConfirmVisible(true),
          !mapping || dirty || running || !previewReady,
        )}
        {!previewReady && mapping && !running ? (
          <Text style={styles.fieldKey}>Gere a previa para conferir o que muda antes de sincronizar.</Text>
        ) : null}
      </View>

      <IntegrationJobsPanel
        title="Execucoes do estoque"
        jobs={jobs}
        loading={loading}
        onRefresh={refresh}
        describeType={type => TYPE_LABELS[type] || type}
        describeResult={describeStockResult}
        shadowStyle={shadowStyle}
      />

      <ConfirmModal
        visible={confirmVisible}
        title="Sincronizar estoque do Mercado Livre?"
        message={confirmMessage}
        onConfirm={queueLoad}
        onCancel={() => setConfirmVisible(false)}
      />
    </>
  );
}
