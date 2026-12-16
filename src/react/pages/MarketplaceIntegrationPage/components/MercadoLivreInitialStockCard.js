import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {ActivityIndicator, Modal, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {Picker} from '@react-native-picker/picker';
import Icon from 'react-native-vector-icons/Feather';

import {api} from '@controleonline/ui-common/src/api';
import {ConfirmModal} from '@controleonline/ui-common/src/react/components/ConfirmModal';

import styles from '../../IntegrationConfigPage.styles';
import IntegrationJobsPanel from '../../../components/integrations/IntegrationJobsPanel';
import useIntegrationJobs, {isJobRunning} from '../../../components/integrations/useIntegrationJobs';

// "Estoque inicial" of the Mercado Livre integration (api-platform-integration#175, ui-common#200): three
// numbered steps. 1) link an ERP warehouse to each ML stock (own warehouse; Full), 2) queue a preview,
// 3) queue the load after confirming it. Every load is the new mark: only sales after it take stock out.
const TYPES = ['ml_stock_preview', 'ml_stock_load'];
const tt = (type, key) => global.t?.t('configs', type, key);

export const SLOTS = [
  {key: 'own', type: 'sales', titleKey: 'ownWarehouse', hintKey: 'ownWarehouseHint', defaultNameKey: 'ownWarehouseDefaultName'},
  {key: 'fulfillment', type: 'fulfillment', titleKey: 'fullWarehouse', hintKey: 'fullWarehouseHint', defaultNameKey: 'fullWarehouseDefaultName'},
];

const COLORS = {
  text: '#0F172A',
  muted: '#475569',
  subtle: '#64748B',
  border: '#CBD5E1',
  line: '#E2E8F0',
  disabled: '#94A3B8',
};

const formatDate = value => {
  if (!value) return '';
  const date = new Date(String(value).replace(' ', 'T'));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'});
};

/** Warehouse type shown to people: "sales" → galpão próprio, "fulfillment" → Full (translated). */
export const inventoryTypeLabel = type => tt('ml_stock', type === 'fulfillment' ? 'typeFulfillment' : 'typeOwn');

export const inventoryLabel = inventory =>
  inventory ? `${inventory.name} (${inventoryTypeLabel(inventory.type)})` : '';

/** Why a step button is disabled (null = enabled). */
export const stepBlockers = ({selection, mapping, dirty, running, previewReady}) => {
  const complete = Boolean(selection.own && selection.fulfillment);
  const same = complete && String(selection.own) === String(selection.fulfillment);
  return {
    save: !complete ? 'chooseBothWarehouses' : same ? 'sameWarehouse' : !dirty ? 'linkSaved' : null,
    preview: !mapping || dirty ? 'saveLinkFirst' : running ? 'waitRunning' : null,
    sync: !mapping || dirty ? 'saveLinkFirst' : running ? 'waitRunning' : !previewReady ? 'previewFirst' : null,
  };
};

export const describeStockResult = job => {
  const result = job?.result;
  if (!result || job.state !== 'done') return '';
  const products = result.products || {};
  const units = result.units || {};
  const parts = [
    `${tt('ml_stock', 'typeOwn')}: ${products.own ?? 0} ${tt('ml_stock', 'productsShort')}, ${units.own ?? 0} ${tt('ml_stock', 'unitsShort')}`,
    `${tt('ml_stock', 'typeFulfillment')}: ${products.fulfillment ?? 0} ${tt('ml_stock', 'productsShort')}, ${units.fulfillment ?? 0} ${tt('ml_stock', 'unitsShort')}`,
    `${result.changed ?? 0} ${tt('ml_stock', 'changeShort')}`,
  ];
  return parts.join(' · ');
};

function StepHeader({number, title, text}) {
  return (
    <View style={{gap: 4}}>
      <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
        <View style={{width: 28, height: 28, borderRadius: 14, backgroundColor: COLORS.text, alignItems: 'center', justifyContent: 'center'}}>
          <Text style={{color: '#FFFFFF', fontWeight: '700'}}>{number}</Text>
        </View>
        <Text style={{fontSize: 16, fontWeight: '700', color: COLORS.text}}>{title}</Text>
      </View>
      <Text style={{marginLeft: 38, fontSize: 13, lineHeight: 19, color: COLORS.muted}}>{text}</Text>
    </View>
  );
}

function StepButton({label, icon, onPress, blocker, busy = false, primary = true}) {
  const disabled = Boolean(blocker) || busy;
  return (
    <View style={{marginLeft: 38, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12}}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{disabled}}
        disabled={disabled}
        activeOpacity={0.9}
        onPress={onPress}
        style={{
          minHeight: 44,
          paddingHorizontal: 18,
          borderRadius: 10,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          borderWidth: 1,
          borderColor: disabled ? COLORS.disabled : COLORS.text,
          backgroundColor: primary ? (disabled ? COLORS.disabled : COLORS.text) : '#FFFFFF',
        }}>
        {busy ? (
          <ActivityIndicator color={primary ? '#FFFFFF' : COLORS.text} />
        ) : (
          <Icon name={icon} size={16} color={primary ? '#FFFFFF' : disabled ? COLORS.disabled : COLORS.text} />
        )}
        <Text style={{fontWeight: '700', color: primary ? '#FFFFFF' : disabled ? COLORS.disabled : COLORS.text}}>{label}</Text>
      </TouchableOpacity>
      {blocker && blocker !== 'linkSaved' ? (
        <Text style={{fontSize: 12, color: COLORS.subtle, flexShrink: 1}}>{tt('ml_stock', blocker)}</Text>
      ) : null}
      {blocker === 'linkSaved' ? (
        <Text style={{fontSize: 12, color: '#166534', flexShrink: 1}}>{tt('ml_stock', 'linkSaved')}</Text>
      ) : null}
    </View>
  );
}

function NewWarehouseModal({slot, visible, saving, onCancel, onCreate}) {
  const [name, setName] = useState('');
  useEffect(() => {
    if (visible && slot) setName(tt('ml_stock', slot.defaultNameKey));
  }, [visible, slot]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={{flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', alignItems: 'center', justifyContent: 'center', padding: 16}}>
        <View style={{backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, width: '100%', maxWidth: 420, gap: 12}}>
          <Text style={{fontSize: 18, fontWeight: '700', color: COLORS.text}}>{tt('ml_stock', 'newWarehouse')}</Text>
          <Text style={{fontSize: 13, fontWeight: '600', color: COLORS.text}}>{tt('ml_stock', 'warehouseName')}</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            autoFocus
            accessibilityLabel={tt('ml_stock', 'warehouseName')}
            style={{minHeight: 44, borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, paddingHorizontal: 12, color: COLORS.text}}
          />
          {slot ? (
            <Text style={{fontSize: 12, color: COLORS.subtle}}>
              {tt('ml_stock', 'warehouseType')}: {inventoryTypeLabel(slot.type)}
            </Text>
          ) : null}
          <View style={{flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 4}}>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={onCancel}
              style={{minHeight: 44, paddingHorizontal: 16, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, justifyContent: 'center'}}>
              <Text style={{color: COLORS.text}}>{global.t?.t('confirmModal', 'button', 'cancel')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              disabled={saving || !name.trim()}
              onPress={() => onCreate(name.trim())}
              style={{
                minHeight: 44,
                paddingHorizontal: 16,
                borderRadius: 10,
                justifyContent: 'center',
                backgroundColor: saving || !name.trim() ? COLORS.disabled : COLORS.text,
              }}>
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={{color: '#FFFFFF', fontWeight: '700'}}>{tt('ml_stock', 'createAndSelect')}</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function PreviewTable({result, inventories, mapping}) {
  const byId = id => inventories.find(inventory => String(inventory.id) === String(id));
  const products = result?.products || {};
  const units = result?.units || {};
  const changed = result?.changed_by_type || null;
  const rows = SLOTS.map(slot => ({
    key: slot.key,
    label: inventoryLabel(byId(mapping?.[slot.key])) || inventoryTypeLabel(slot.type),
    products: products[slot.key] ?? 0,
    units: units[slot.key] ?? 0,
    changed: changed ? changed[slot.key] ?? 0 : null,
  }));
  const cell = {flex: 1, paddingVertical: 8, paddingHorizontal: 6, fontSize: 14, color: COLORS.text, textAlign: 'right'};
  const head = {...cell, fontSize: 12, color: COLORS.muted, fontWeight: '600'};
  const first = {flex: 2.4, textAlign: 'left'};

  return (
    <View style={{marginLeft: 38, borderWidth: 1, borderColor: COLORS.line, borderRadius: 12, overflow: 'hidden'}}>
      <View style={{flexDirection: 'row', backgroundColor: '#F8FAFC'}}>
        <Text style={[head, first]}>{tt('ml_stock', 'columnWarehouse')}</Text>
        <Text style={head}>{tt('ml_stock', 'columnProducts')}</Text>
        <Text style={head}>{tt('ml_stock', 'columnUnits')}</Text>
        <Text style={head}>{tt('ml_stock', 'columnChange')}</Text>
      </View>
      {rows.map(row => (
        <View key={row.key} style={{flexDirection: 'row', borderTopWidth: 1, borderTopColor: COLORS.line}}>
          <Text style={[cell, first]}>{row.label}</Text>
          <Text style={cell}>{row.products}</Text>
          <Text style={cell}>{row.units}</Text>
          <Text style={cell}>{row.changed ?? '—'}</Text>
        </View>
      ))}
      <View style={{flexDirection: 'row', borderTopWidth: 1, borderTopColor: COLORS.line}}>
        <Text style={[cell, first, {fontWeight: '700'}]}>{tt('ml_stock', 'total')}</Text>
        <Text style={[cell, {fontWeight: '700'}]}>{rows.reduce((sum, row) => sum + row.products, 0)}</Text>
        <Text style={[cell, {fontWeight: '700'}]}>{rows.reduce((sum, row) => sum + row.units, 0)}</Text>
        <Text style={[cell, {fontWeight: '700'}]}>{result?.changed ?? 0}</Text>
      </View>
      {result?.both_locations ? (
        <Text style={{padding: 8, fontSize: 12, color: COLORS.subtle, borderTopWidth: 1, borderTopColor: COLORS.line}}>
          {tt('ml_stock', 'bothLocations')}: {result.both_locations}
        </Text>
      ) : null}
    </View>
  );
}

export default function MercadoLivreInitialStockCard({providerId, shadowStyle, showError, showSuccess}) {
  const [setup, setSetup] = useState(null);
  const [selection, setSelection] = useState({own: '', fulfillment: ''});
  const [saving, setSaving] = useState(false);
  const [creatingFor, setCreatingFor] = useState(null);
  const [creating, setCreating] = useState(false);
  const [queueing, setQueueing] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const {jobs, loading, refresh} = useIntegrationJobs('mercadolivre', providerId, {types: TYPES});

  const applySetup = useCallback(response => {
    setSetup(response);
    setSelection({
      own: response?.mapping?.own ? String(response.mapping.own) : '',
      fulfillment: response?.mapping?.fulfillment ? String(response.mapping.fulfillment) : '',
    });
  }, []);

  const loadSetup = useCallback(async () => {
    if (!providerId) return null;
    try {
      const response = await api.fetch('/marketplace/integrations/mercadolivre/stock/setup', {
        params: {provider_id: providerId},
      });
      return response;
    } catch (error) {
      showError?.(error?.message || tt('ml_stock', 'loadError'));
      return null;
    }
  }, [providerId, showError]);

  useEffect(() => {
    loadSetup().then(response => response && applySetup(response));
  }, [loadSetup, applySetup]);

  const lastLoadJob = jobs.find(job => job.type === 'ml_stock_load');
  useEffect(() => {
    if (lastLoadJob?.state === 'done') loadSetup().then(response => response && applySetup(response));
  }, [lastLoadJob?.id, lastLoadJob?.state, loadSetup, applySetup]);

  const inventories = Array.isArray(setup?.inventories) ? setup.inventories : [];
  const mapping = setup?.mapping || null;
  const lastLoad = setup?.last_load || null;
  const running = jobs.some(isJobRunning);
  const lastPreview = jobs.find(job => job.type === 'ml_stock_preview');
  const previewReady =
    lastPreview?.state === 'done' && (!lastLoadJob || Number(lastPreview.id) > Number(lastLoadJob.id));
  const dirty =
    String(selection.own || '') !== String(mapping?.own || '') ||
    String(selection.fulfillment || '') !== String(mapping?.fulfillment || '');
  const blockers = stepBlockers({selection, mapping, dirty, running, previewReady});

  const saveMapping = useCallback(async () => {
    setSaving(true);
    try {
      const response = await api.fetch('/marketplace/integrations/mercadolivre/stock/setup', {
        method: 'POST',
        body: {
          provider_id: providerId,
          own_inventory_id: selection.own,
          fulfillment_inventory_id: selection.fulfillment,
        },
      });
      if (response?.success === false) {
        throw {error: response.error};
      }
      applySetup(response);
      showSuccess?.(tt('ml_stock', 'linkSavedToast'));
    } catch (error) {
      const code = error?.error || error?.message;
      showError?.(code === 'same_inventory' ? tt('ml_stock', 'sameWarehouse') : tt('ml_stock', 'saveError'));
    } finally {
      setSaving(false);
    }
  }, [applySetup, providerId, selection, showError, showSuccess]);

  const createWarehouse = useCallback(
    async name => {
      const slot = creatingFor;
      if (!slot) return;
      setCreating(true);
      try {
        const created = await api.fetch('/inventories', {
          method: 'POST',
          body: {inventory: name, type: slot.type, people: `/people/${providerId}`},
        });
        const response = await loadSetup();
        if (response) {
          setSetup(response);
        }
        if (created?.id) {
          setSelection(current => ({...current, [slot.key]: String(created.id)}));
        }
        setCreatingFor(null);
        showSuccess?.(tt('ml_stock', 'warehouseCreated'));
      } catch (error) {
        showError?.(error?.message || tt('ml_stock', 'createError'));
      } finally {
        setCreating(false);
      }
    },
    [creatingFor, loadSetup, providerId, showError, showSuccess],
  );

  const queuePreview = useCallback(async () => {
    setQueueing(true);
    try {
      await api.fetch('/marketplace/integrations/mercadolivre/stock/initial/preview', {
        method: 'POST',
        body: {provider_id: providerId},
      });
      await refresh();
      showSuccess?.(tt('ml_stock', 'previewQueued'));
    } catch (error) {
      showError?.(error?.message || tt('ml_stock', 'previewError'));
    } finally {
      setQueueing(false);
    }
  }, [providerId, refresh, showError, showSuccess]);

  const queueLoad = useCallback(async () => {
    setConfirmVisible(false);
    setQueueing(true);
    try {
      await api.fetch('/marketplace/integrations/mercadolivre/stock/initial/apply', {
        method: 'POST',
        body: {provider_id: providerId, confirm: true},
      });
      await refresh();
      showSuccess?.(tt('ml_stock', 'syncQueued'));
    } catch (error) {
      showError?.(error?.message || tt('ml_stock', 'syncError'));
    } finally {
      setQueueing(false);
    }
  }, [providerId, refresh, showError, showSuccess]);

  const confirmMessage = useMemo(() => {
    const result = lastPreview?.result || {};
    return [
      `${result.changed ?? 0} ${tt('ml_stock', 'confirmChanges')}`,
      describeStockResult(lastPreview),
      tt('ml_stock', 'confirmSnapshot'),
      tt('ml_stock', 'confirmMark'),
    ]
      .filter(Boolean)
      .join('\n\n');
  }, [lastPreview]);

  const renderSlot = slot => (
    <View
      key={slot.key}
      style={{marginLeft: 38, borderWidth: 1, borderColor: COLORS.line, borderRadius: 12, padding: 12, gap: 8}}>
      <View style={{gap: 2}}>
        <Text nativeID={`ml-stock-${slot.key}`} style={{fontSize: 14, fontWeight: '700', color: COLORS.text}}>
          {tt('ml_stock', slot.titleKey)}
        </Text>
        <Text style={{fontSize: 12, color: COLORS.subtle}}>{tt('ml_stock', slot.hintKey)}</Text>
      </View>
      <View style={{flexDirection: 'row', gap: 8, alignItems: 'center'}}>
        <View style={{flex: 1, minHeight: 44, borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, justifyContent: 'center', overflow: 'hidden'}}>
          <Picker
            accessibilityLabel={tt('ml_stock', slot.titleKey)}
            selectedValue={selection[slot.key] || ''}
            onValueChange={value => setSelection(current => ({...current, [slot.key]: value ? String(value) : ''}))}
            style={{minHeight: 42, borderWidth: 0, paddingHorizontal: 8, backgroundColor: 'transparent', color: COLORS.text}}>
            <Picker.Item label={tt('ml_stock', 'selectWarehouse')} value="" />
            {inventories.map(inventory => (
              <Picker.Item key={inventory.id} label={inventoryLabel(inventory)} value={String(inventory.id)} />
            ))}
          </Picker>
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`${tt('ml_stock', 'newWarehouse')}: ${tt('ml_stock', slot.titleKey)}`}
          onPress={() => setCreatingFor(slot)}
          style={{width: 44, height: 44, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center'}}>
          <Icon name="plus" size={20} color={COLORS.text} />
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <>
      <View style={[styles.formCard, shadowStyle, {gap: 20}]}>
        <View style={{gap: 6}}>
          <Text style={styles.cardTitle}>{tt('ml_stock', 'title')}</Text>
          <Text style={styles.cardSubtitle}>{tt('ml_stock', 'subtitle')}</Text>
        </View>

        <View style={{gap: 12}}>
          <StepHeader number={1} title={tt('ml_stock', 'step1Title')} text={tt('ml_stock', 'step1Text')} />
          {SLOTS.map(renderSlot)}
          <StepButton label={tt('ml_stock', 'saveLink')} icon="save" onPress={saveMapping} blocker={blockers.save} busy={saving} />
        </View>

        <View style={{gap: 12}}>
          <StepHeader number={2} title={tt('ml_stock', 'step2Title')} text={tt('ml_stock', 'step2Text')} />
          <StepButton
            label={tt('ml_stock', 'seePreview')}
            icon="eye"
            onPress={queuePreview}
            blocker={blockers.preview}
            busy={queueing && !confirmVisible && lastPreview?.state !== 'processing' ? false : false}
            primary={false}
          />
          {lastPreview && isJobRunning(lastPreview) ? (
            <Text style={{marginLeft: 38, fontSize: 12, color: COLORS.subtle}}>{tt('ml_stock', 'previewRunning')}</Text>
          ) : null}
          {previewReady && !dirty ? <PreviewTable result={lastPreview.result} inventories={inventories} mapping={mapping} /> : null}
        </View>

        <View style={{gap: 12}}>
          <StepHeader number={3} title={tt('ml_stock', 'step3Title')} text={tt('ml_stock', 'step3Text')} />
          <StepButton
            label={tt('ml_stock', 'syncStock')}
            icon="download-cloud"
            onPress={() => setConfirmVisible(true)}
            blocker={blockers.sync}
          />
          <Text style={{marginLeft: 38, fontSize: 12, color: COLORS.subtle}}>
            {lastLoad?.loaded_at
              ? `${tt('ml_stock', 'lastSync')}: ${formatDate(lastLoad.loaded_at)}${lastLoad.by_name ? ` · ${lastLoad.by_name}` : ''}`
              : tt('ml_stock', 'noSyncYet')}
          </Text>
          <Text style={{marginLeft: 38, fontSize: 12, color: COLORS.subtle}}>
            {setup?.stock_master === 'erp' ? tt('ml_stock', 'masterErp') : tt('ml_stock', 'masterMarketplace')}
          </Text>
        </View>
      </View>

      <IntegrationJobsPanel
        title={tt('ml_stock', 'jobsTitle')}
        jobs={jobs}
        loading={loading}
        onRefresh={refresh}
        describeType={type => tt('ml_stock', type === 'ml_stock_load' ? 'jobLoad' : 'jobPreview')}
        describeResult={describeStockResult}
        shadowStyle={shadowStyle}
      />

      <NewWarehouseModal
        slot={creatingFor}
        visible={Boolean(creatingFor)}
        saving={creating}
        onCancel={() => setCreatingFor(null)}
        onCreate={createWarehouse}
      />

      <ConfirmModal
        visible={confirmVisible}
        title={tt('ml_stock', 'confirmTitle')}
        message={confirmMessage}
        onConfirm={queueLoad}
        onCancel={() => setConfirmVisible(false)}
      />
    </>
  );
}
