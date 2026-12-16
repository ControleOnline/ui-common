import React, {useCallback, useEffect, useState} from 'react';
import {ActivityIndicator, Modal, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {Picker} from '@react-native-picker/picker';
import Icon from 'react-native-vector-icons/Feather';

import {api} from '@controleonline/ui-common/src/api';
import {ConfirmModal} from '@controleonline/ui-common/src/react/components/ConfirmModal';

import IntegrationJobsPanel from '../../../components/integrations/IntegrationJobsPanel';
import useIntegrationJobs, {isJobRunning} from '../../../components/integrations/useIntegrationJobs';

// "Estoque inicial" of the Mercado Livre integration (api-platform-integration#175/#197, ui-common#200),
// built from the approved prototype: 1) choose the ERP warehouse of each ML stock, 2) queue a preview
// (read by location: the same product can have stock in Full and in the own warehouse), 3) queue the
// load after confirming. Every load is the new mark: only sales after it take stock out.
const TYPES = ['ml_stock_preview', 'ml_stock_load'];
const tt = (type, key) => global.t?.t('configs', type, key);

export const SLOTS = [
  {key: 'own', type: 'sales', labelKey: 'ownWarehouse', hintKey: 'ownWarehouseHint', defaultNameKey: 'ownWarehouseDefaultName', kindKey: 'ownWarehouseKind'},
  {key: 'fulfillment', type: 'fulfillment', labelKey: 'fullWarehouse', hintKey: 'fullWarehouseHint', defaultNameKey: 'fullWarehouseDefaultName', kindKey: 'fullWarehouseKind'},
];

export const DEFAULT_PALETTE = {
  primary: '#7A3B1E',
  text: '#3D2A1E',
  textSecondary: '#7D6A5D',
  border: '#E8DED6',
};

/** Lighter version of a #RRGGBB color for disabled controls (solid, so white text stays readable). */
export const mutedColor = (color, amount = 0.55) => {
  const match = /^#?([0-9a-f]{6})$/i.exec(String(color || '').trim());
  if (!match) return '#BFAFA3';
  const value = parseInt(match[1], 16);
  const mix = channel => Math.round(channel + (255 - channel) * amount);
  const [r, g, b] = [(value >> 16) & 255, (value >> 8) & 255, value & 255].map(mix);
  return `#${[r, g, b].map(channel => channel.toString(16).padStart(2, '0')).join('')}`;
};

const formatDate = value => {
  if (!value) return '';
  const date = new Date(String(value).replace(' ', 'T'));
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'});
};

/** Why each step is blocked (null = available). Keys are translation keys of the ml_stock type. */
export const stepState = ({selection, mapping, dirty, running, previewReady}) => {
  const complete = Boolean(selection.own && selection.fulfillment);
  const same = complete && String(selection.own) === String(selection.fulfillment);
  const saved = Boolean(mapping) && !dirty;
  return {
    save: !complete ? 'chooseBothWarehouses' : same ? 'sameWarehouse' : null,
    saved,
    preview: !saved ? 'saveWarehousesFirst' : running ? 'waitRunning' : null,
    sync: !saved ? 'saveWarehousesFirst' : running ? 'waitRunning' : !previewReady ? 'previewFirst' : null,
  };
};

export const describeStockResult = job => {
  const result = job?.result;
  if (!result || job.state !== 'done') return '';
  return `${result.changed ?? 0} ${tt('ml_stock', 'willChangeShort')}`;
};

function StepTitle({number, title, enabled, palette}) {
  return (
    <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
      <View
        style={{
          width: 28,
          height: 28,
          borderRadius: 14,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: enabled ? palette.primary : mutedColor(palette.primary),
        }}>
        <Text style={{color: '#FFFFFF', fontSize: 14, fontWeight: '700'}}>{number}</Text>
      </View>
      <Text style={{fontSize: 16, fontWeight: '600', color: palette.text}}>{title}</Text>
    </View>
  );
}

function ActionButton({label, onPress, disabled = false, busy = false, outline = false, palette}) {
  const color = disabled ? mutedColor(palette.primary) : palette.primary;
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{disabled: disabled || busy}}
      disabled={disabled || busy}
      activeOpacity={0.9}
      onPress={onPress}
      style={{
        minHeight: 44,
        paddingHorizontal: 20,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: outline ? 1 : 0,
        borderColor: color,
        backgroundColor: outline ? '#FFFFFF' : color,
      }}>
      {busy ? (
        <ActivityIndicator color={outline ? palette.primary : '#FFFFFF'} />
      ) : (
        <Text style={{fontSize: 14, fontWeight: '600', color: outline ? color : '#FFFFFF'}}>{label}</Text>
      )}
    </TouchableOpacity>
  );
}

function NewWarehouseModal({slot, visible, saving, onCancel, onCreate, palette}) {
  const [name, setName] = useState('');
  useEffect(() => {
    if (visible && slot) setName(tt('ml_stock', slot.defaultNameKey));
  }, [visible, slot]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={{flex: 1, backgroundColor: 'rgba(61,42,30,0.35)', alignItems: 'center', justifyContent: 'center', padding: 24}}>
        <View
          accessibilityRole="dialog"
          accessibilityLabel={tt('ml_stock', 'newWarehouse')}
          style={{backgroundColor: '#FFFFFF', borderRadius: 12, padding: 24, width: '100%', maxWidth: 420, gap: 16}}>
          <Text style={{fontSize: 18, fontWeight: '700', color: palette.text}}>{tt('ml_stock', 'newWarehouse')}</Text>
          <View style={{gap: 6}}>
            <Text nativeID="ml-new-warehouse-name" style={{fontSize: 14, fontWeight: '600', color: palette.text}}>
              {tt('ml_stock', 'warehouseName')}
            </Text>
            <TextInput
              value={name}
              onChangeText={setName}
              autoFocus
              accessibilityLabelledBy="ml-new-warehouse-name"
              accessibilityLabel={tt('ml_stock', 'warehouseName')}
              style={{minHeight: 44, borderWidth: 1, borderColor: palette.border, borderRadius: 8, paddingHorizontal: 12, fontSize: 14, color: palette.text}}
            />
          </View>
          {slot ? <Text style={{fontSize: 13, color: palette.textSecondary}}>{tt('ml_stock', slot.kindKey)}</Text> : null}
          <View style={{flexDirection: 'row', justifyContent: 'flex-end', gap: 8}}>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={onCancel}
              style={{minHeight: 44, paddingHorizontal: 16, borderRadius: 8, borderWidth: 1, borderColor: palette.border, justifyContent: 'center'}}>
              <Text style={{fontSize: 14, color: palette.text}}>{global.t?.t('confirmModal', 'button', 'cancel')}</Text>
            </TouchableOpacity>
            <ActionButton
              label={tt('ml_stock', 'createAndSelect')}
              onPress={() => onCreate(name.trim())}
              disabled={!name.trim()}
              busy={saving}
              palette={palette}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

function PreviewTable({result, inventories, mapping, palette}) {
  const nameOf = id => inventories.find(inventory => String(inventory.id) === String(id))?.name;
  const products = result?.products || {};
  const units = result?.units || {};
  const changed = result?.changed_by_type || {};
  const cell = {flex: 1, paddingVertical: 10, paddingHorizontal: 14, fontSize: 14, color: palette.text, textAlign: 'right'};
  const first = {flex: 2, textAlign: 'left'};
  const head = {fontWeight: '600'};
  const unlinked = Number(result?.unlinked_listings || 0);

  return (
    <View style={{gap: 12}}>
      <View style={{borderWidth: 1, borderColor: palette.border, borderRadius: 10, overflow: 'hidden'}}>
        <View style={{flexDirection: 'row', backgroundColor: mutedColor(palette.border, 0.6)}}>
          <Text style={[cell, first, head]}>{tt('ml_stock', 'columnWarehouse')}</Text>
          <Text style={[cell, head]}>{tt('ml_stock', 'columnProducts')}</Text>
          <Text style={[cell, head]}>{tt('ml_stock', 'columnUnits')}</Text>
          <Text style={[cell, head]}>{tt('ml_stock', 'columnWillChange')}</Text>
        </View>
        {SLOTS.map(slot => (
          <View key={slot.key} style={{flexDirection: 'row', borderTopWidth: 1, borderTopColor: palette.border}}>
            <Text style={[cell, first]}>{nameOf(mapping?.[slot.key]) || tt('ml_stock', slot.labelKey)}</Text>
            <Text style={cell}>{products[slot.key] ?? 0}</Text>
            <Text style={cell}>{units[slot.key] ?? 0}</Text>
            <Text style={cell}>{changed[slot.key] ?? 0}</Text>
          </View>
        ))}
      </View>
      <Text style={{fontSize: 13, color: palette.textSecondary}}>
        {`${result?.both_locations ?? 0} ${tt('ml_stock', 'bothLocations')} `}
        {unlinked > 0 ? `${unlinked} ${tt('ml_stock', 'unlinkedListings')}` : tt('ml_stock', 'noUnlinkedListings')}
      </Text>
    </View>
  );
}

export default function MercadoLivreInitialStockCard({providerId, palette: paletteProp, showError, showSuccess}) {
  const palette = {...DEFAULT_PALETTE, ...(paletteProp || {})};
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

  const fetchSetup = useCallback(async () => {
    if (!providerId) return null;
    try {
      return await api.fetch('/marketplace/integrations/mercadolivre/stock/setup', {params: {provider_id: providerId}});
    } catch (error) {
      showError?.(error?.message || tt('ml_stock', 'loadError'));
      return null;
    }
  }, [providerId, showError]);

  useEffect(() => {
    fetchSetup().then(response => response && applySetup(response));
  }, [fetchSetup, applySetup]);

  const lastLoadJob = jobs.find(job => job.type === 'ml_stock_load');
  useEffect(() => {
    if (lastLoadJob?.state === 'done') fetchSetup().then(response => response && applySetup(response));
  }, [lastLoadJob?.id, lastLoadJob?.state, fetchSetup, applySetup]);

  const inventories = Array.isArray(setup?.inventories) ? setup.inventories : [];
  const mapping = setup?.mapping || null;
  const running = jobs.some(isJobRunning);
  const lastPreview = jobs.find(job => job.type === 'ml_stock_preview');
  const previewRunning = Boolean(lastPreview && isJobRunning(lastPreview));
  const previewReady =
    lastPreview?.state === 'done' && (!lastLoadJob || Number(lastPreview.id) > Number(lastLoadJob.id));
  const dirty =
    String(selection.own || '') !== String(mapping?.own || '') ||
    String(selection.fulfillment || '') !== String(mapping?.fulfillment || '');
  const steps = stepState({selection, mapping, dirty, running, previewReady});

  const saveMapping = useCallback(async () => {
    setSaving(true);
    try {
      const response = await api.fetch('/marketplace/integrations/mercadolivre/stock/setup', {
        method: 'POST',
        body: {provider_id: providerId, own_inventory_id: selection.own, fulfillment_inventory_id: selection.fulfillment},
      });
      if (response?.success === false) throw {error: response.error};
      applySetup(response);
    } catch (error) {
      showError?.(tt('ml_stock', (error?.error || error?.message) === 'same_inventory' ? 'sameWarehouse' : 'saveError'));
    } finally {
      setSaving(false);
    }
  }, [applySetup, providerId, selection, showError]);

  const createWarehouse = useCallback(
    async name => {
      const slot = creatingFor;
      if (!slot || !name) return;
      setCreating(true);
      try {
        const created = await api.fetch('/inventories', {
          method: 'POST',
          body: {inventory: name, type: slot.type, people: `/people/${providerId}`},
        });
        const response = await fetchSetup();
        if (response) setSetup(response);
        if (created?.id) setSelection(current => ({...current, [slot.key]: String(created.id)}));
        setCreatingFor(null);
      } catch (error) {
        showError?.(error?.message || tt('ml_stock', 'createError'));
      } finally {
        setCreating(false);
      }
    },
    [creatingFor, fetchSetup, providerId, showError],
  );

  const enqueue = useCallback(
    async (path, body, errorKey) => {
      setQueueing(true);
      try {
        await api.fetch(path, {method: 'POST', body: {provider_id: providerId, ...body}});
        await refresh();
      } catch (error) {
        showError?.(error?.message || tt('ml_stock', errorKey));
      } finally {
        setQueueing(false);
      }
    },
    [providerId, refresh, showError],
  );

  const syncHint = steps.sync ? tt('ml_stock', steps.sync) : tt('ml_stock', 'confirmBeforeWriting');
  const previewHint = steps.preview ? tt('ml_stock', steps.preview) : tt('ml_stock', 'previewTakesMoments');

  const renderSlot = slot => (
    <View key={slot.key} style={{flexGrow: 1, flexShrink: 1, flexBasis: 260, minWidth: 0, gap: 6}}>
      <Text nativeID={`ml-stock-${slot.key}`} style={{fontSize: 14, fontWeight: '600', color: palette.text}}>
        {tt('ml_stock', slot.labelKey)}
      </Text>
      <Text style={{fontSize: 13, color: palette.textSecondary}}>{tt('ml_stock', slot.hintKey)}</Text>
      <View style={{flexDirection: 'row', gap: 8}}>
        <View style={{flex: 1, minWidth: 0, height: 44, borderWidth: 1, borderColor: palette.border, borderRadius: 8, justifyContent: 'center', overflow: 'hidden', backgroundColor: '#FFFFFF'}}>
          <Picker
            accessibilityLabel={tt('ml_stock', slot.labelKey)}
            selectedValue={selection[slot.key] || ''}
            onValueChange={value => setSelection(current => ({...current, [slot.key]: value ? String(value) : ''}))}
            style={{height: 42, borderWidth: 0, paddingHorizontal: 12, backgroundColor: 'transparent', color: palette.text, fontSize: 14}}>
            <Picker.Item label={tt('ml_stock', 'selectWarehouse')} value="" />
            {inventories.map(inventory => (
              <Picker.Item key={inventory.id} label={inventory.name} value={String(inventory.id)} />
            ))}
          </Picker>
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`${tt('ml_stock', 'createWarehouseFor')} ${tt('ml_stock', slot.labelKey)}`}
          onPress={() => setCreatingFor(slot)}
          style={{width: 44, height: 44, borderRadius: 8, borderWidth: 1, borderColor: palette.border, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF'}}>
          <Icon name="plus" size={18} color={palette.primary} />
        </TouchableOpacity>
      </View>
    </View>
  );

  const section = {borderTopWidth: 1, borderTopColor: palette.border, paddingTop: 20, gap: 12};
  const indent = {paddingLeft: 40};
  const hint = {fontSize: 13, color: palette.textSecondary, flexShrink: 1};

  return (
    <>
      <View style={{backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: palette.border, borderRadius: 12, padding: 24, gap: 20}}>
        <View style={{gap: 6}}>
          <Text accessibilityRole="header" style={{fontSize: 18, fontWeight: '700', color: palette.text}}>{tt('ml_stock', 'title')}</Text>
          <Text style={{fontSize: 14, lineHeight: 21, color: palette.textSecondary, maxWidth: 680}}>{tt('ml_stock', 'subtitle')}</Text>
        </View>

        <View style={section}>
          <StepTitle number={1} title={tt('ml_stock', 'step1Title')} enabled palette={palette} />
          <View style={[indent, {flexDirection: 'row', flexWrap: 'wrap', gap: 16}]}>{SLOTS.map(renderSlot)}</View>
          <View style={[indent, {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12}]}>
            <ActionButton label={tt('ml_stock', 'save')} onPress={saveMapping} disabled={Boolean(steps.save) || !dirty} busy={saving} palette={palette} />
            {steps.saved ? <Text style={{fontSize: 13, fontWeight: '600', color: '#1F6B34'}}>{tt('ml_stock', 'warehousesSaved')}</Text> : null}
            {!steps.saved && steps.save ? <Text style={hint}>{tt('ml_stock', steps.save)}</Text> : null}
          </View>
        </View>

        <View style={section}>
          <StepTitle number={2} title={tt('ml_stock', 'step2Title')} enabled={steps.saved} palette={palette} />
          <View style={[indent, {gap: 12}]}>
            {previewRunning ? (
              <Text style={{fontSize: 14, fontWeight: '600', color: '#8A5300'}}>{tt('ml_stock', 'previewQueued')}</Text>
            ) : (
              <View style={{flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12}}>
                <ActionButton
                  label={tt('ml_stock', 'generatePreview')}
                  onPress={() => enqueue('/marketplace/integrations/mercadolivre/stock/initial/preview', {}, 'previewError')}
                  disabled={Boolean(steps.preview)}
                  busy={queueing}
                  outline
                  palette={palette}
                />
                <Text style={hint}>{previewHint}</Text>
              </View>
            )}
            {previewReady && steps.saved ? (
              <PreviewTable result={lastPreview.result} inventories={inventories} mapping={mapping} palette={palette} />
            ) : null}
          </View>
        </View>

        <View style={section}>
          <StepTitle number={3} title={tt('ml_stock', 'step3Title')} enabled={!steps.sync} palette={palette} />
          <View style={[indent, {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12}]}>
            <ActionButton
              label={tt('ml_stock', 'syncStock')}
              onPress={() => setConfirmVisible(true)}
              disabled={Boolean(steps.sync)}
              palette={palette}
            />
            <Text style={hint}>{syncHint}</Text>
          </View>
          {setup?.last_load?.loaded_at ? (
            <Text style={[indent, hint]}>
              {`${tt('ml_stock', 'lastSync')} ${formatDate(setup.last_load.loaded_at)}${setup.last_load.by_name ? ` · ${setup.last_load.by_name}` : ''}`}
            </Text>
          ) : null}
        </View>
      </View>

      <IntegrationJobsPanel
        title={tt('ml_stock', 'historyTitle')}
        jobs={jobs}
        loading={loading}
        onRefresh={refresh}
        describeType={type => tt('ml_stock', type === 'ml_stock_load' ? 'jobLoad' : 'jobPreview')}
        palette={palette}
      />

      <NewWarehouseModal
        slot={creatingFor}
        visible={Boolean(creatingFor)}
        saving={creating}
        onCancel={() => setCreatingFor(null)}
        onCreate={createWarehouse}
        palette={palette}
      />

      <ConfirmModal
        visible={confirmVisible}
        title={tt('ml_stock', 'confirmTitle')}
        message={tt('ml_stock', 'confirmText')}
        onConfirm={() => {
          setConfirmVisible(false);
          enqueue('/marketplace/integrations/mercadolivre/stock/initial/apply', {confirm: true}, 'syncError');
        }}
        onCancel={() => setConfirmVisible(false)}
      />
    </>
  );
}
