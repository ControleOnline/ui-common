import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {ActivityIndicator, Text, TextInput, TouchableOpacity, View} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';

import {api} from '@controleonline/ui-common/src/api';

import useIntegrationJobs, {isJobRunning} from '../../../components/integrations/useIntegrationJobs';
import {DEFAULT_PALETTE, mutedColor} from './MercadoLivreInitialStockCard';
import {CommissionTable, FeeSummary, FixedFeeTable, FullTable, Hint, ObservedTable, ShippingTable, SubTitle} from './MercadoLivreFeesTables';
import {
  FEES_JOB_TYPE,
  buildSettingsPayload,
  editableFromSettings,
  formatMoney,
  packagingTotal,
  toNumber,
} from '../../mercadoLivreFeesHelpers';

// "Taxas e custos" of the Mercado Livre integration (api-platform-integration#251), built from the approved
// prototype: the fees downloaded daily by the queued job ml_fees_sync ("Atualizar agora" queues it again), the
// own Flex delivery cost and the default packaging, both edited here and saved together.
const tt = (type, key) => global.t?.t('configs', type, key);

const JOB_BADGES = {
  queued: {key: 'jobQueued', bg: '#FFF4E0', fg: '#8A5300'},
  processing: {key: 'jobProcessing', bg: '#E7EEF9', fg: '#1E4E8C'},
  done: {key: 'jobDone', bg: '#E8F3EA', fg: '#1F6B34'},
  error: {key: 'jobError', bg: '#FBE9E6', fg: '#A3321E'},
};

const formatDateTime = value => {
  if (!value) return '';
  const date = new Date(String(value).replace(' ', 'T'));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'});
};

function Field({label, value, onChangeText, palette, width, keyboardType = 'decimal-pad', placeholder}) {
  return (
    <View style={{gap: 4, flexGrow: width ? 0 : 1, flexBasis: width || 140, minWidth: 0}}>
      <Text style={{fontSize: 12, fontWeight: '600', color: palette.text}}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        accessibilityLabel={label}
        keyboardType={keyboardType}
        placeholder={placeholder}
        style={{minHeight: 44, borderWidth: 1, borderColor: palette.border, borderRadius: 8, paddingHorizontal: 10, fontSize: 14, color: palette.text, backgroundColor: '#FFFFFF'}}
      />
    </View>
  );
}

function RemoveButton({label, onPress}) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{width: 44, height: 44, borderWidth: 1, borderColor: '#D9CCC2', borderRadius: 8, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-end'}}>
      <Icon name="x" size={18} color="#A3321E" />
    </TouchableOpacity>
  );
}

function AddButton({label, onPress, palette}) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      onPress={onPress}
      style={{alignSelf: 'flex-start', minHeight: 40, paddingHorizontal: 14, borderWidth: 1, borderColor: palette.border, borderRadius: 8, justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: 6}}>
      <Icon name="plus" size={16} color={palette.text} />
      <Text style={{fontSize: 14, color: palette.text}}>{label}</Text>
    </TouchableOpacity>
  );
}

export default function MercadoLivreFeesCard({providerId, palette: paletteProp, showError, showSuccess}) {
  const palette = {...DEFAULT_PALETTE, ...(paletteProp || {})};
  const [settings, setSettings] = useState(null);
  const [editable, setEditable] = useState(null);
  const [regionsOpen, setRegionsOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [queueing, setQueueing] = useState(false);
  const {jobs, refresh} = useIntegrationJobs('mercadolivre', providerId, {types: [FEES_JOB_TYPE]});
  const defaultItems = useMemo(() => [tt('ml_fees', 'defaultItemBag'), tt('ml_fees', 'defaultItemLabel')], []);

  const load = useCallback(async () => {
    if (!providerId) return;
    try {
      const response = await api.fetch('/marketplace/integrations/mercadolivre/fees', {params: {provider_id: providerId}});
      setSettings(response);
      setEditable(editableFromSettings(response, defaultItems));
      setRegionsOpen((response?.flex?.regions || []).length > 0);
    } catch (error) {
      showError?.(error?.message || tt('ml_fees', 'loadError'));
    }
  }, [providerId, showError, defaultItems]);

  useEffect(() => {
    load();
  }, [load]);

  const lastJob = jobs[0];
  const running = Boolean(lastJob && isJobRunning(lastJob));
  useEffect(() => {
    if (lastJob?.state === 'done') load();
  }, [lastJob?.id, lastJob?.state, load]);

  const refreshNow = useCallback(async () => {
    setQueueing(true);
    try {
      await api.fetch('/marketplace/integrations/mercadolivre/fees/refresh', {method: 'POST', body: {provider_id: providerId}});
      await refresh();
    } catch (error) {
      showError?.(error?.message || tt('ml_fees', 'refreshError'));
    } finally {
      setQueueing(false);
    }
  }, [providerId, refresh, showError]);

  const save = useCallback(async () => {
    setSaving(true);
    try {
      const response = await api.fetch('/marketplace/integrations/mercadolivre/fees/settings', {
        method: 'POST',
        body: {provider_id: providerId, ...buildSettingsPayload(editable)},
      });
      if (response?.success === false) throw response;
      setSettings(response);
      setEditable(editableFromSettings(response, defaultItems));
      showSuccess?.(tt('ml_fees', 'saved'));
    } catch (error) {
      showError?.(error?.message || tt('ml_fees', 'saveError'));
    } finally {
      setSaving(false);
    }
  }, [providerId, editable, showError, showSuccess, defaultItems]);

  const setField = (field, value) => setEditable(current => ({...current, [field]: value}));
  const setRow = (field, index, key, value) =>
    setEditable(current => ({...current, [field]: current[field].map((row, i) => (i === index ? {...row, [key]: value} : row))}));
  const removeRow = (field, index) => setEditable(current => ({...current, [field]: current[field].filter((_, i) => i !== index)}));
  const addRow = (field, row) => setEditable(current => ({...current, [field]: current[field].concat([row])}));

  const card = {backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: palette.border, borderRadius: 12, padding: 24, gap: 20};
  const divider = {borderTopWidth: 1, borderTopColor: mutedColor(palette.border, 0.4), paddingTop: 20, gap: 12};
  const row = {flexDirection: 'row', flexWrap: 'wrap', gap: 20};

  if (!settings || !editable) {
    return (
      <View style={[card, {alignItems: 'center'}]}>
        <ActivityIndicator color={palette.primary} />
      </View>
    );
  }

  const fees = settings.fees;
  const badge = lastJob ? JOB_BADGES[lastJob.state] : null;
  const updatedAt = fees?.updated_at ? formatDateTime(fees.updated_at) : null;

  return (
    <View style={card}>
      <View style={{flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12}}>
        <View style={{gap: 6, flexShrink: 1, minWidth: 0, maxWidth: 640}}>
          <Text accessibilityRole="header" style={{fontSize: 18, fontWeight: '700', color: palette.text}}>{tt('ml_fees', 'title')}</Text>
          <Text style={{fontSize: 14, lineHeight: 21, color: palette.textSecondary}}>{tt('ml_fees', 'subtitle')}</Text>
          <Hint palette={palette}>
            {updatedAt ? `${tt('ml_fees', 'lastUpdate')}: ${updatedAt} · ${tt('ml_fees', 'dailyUpdate')}` : tt('ml_fees', 'neverUpdated')}
          </Hint>
          {lastJob?.state === 'error' ? <Text style={{fontSize: 13, color: '#A3321E'}}>{lastJob?.result?.error || tt('ml_fees', 'jobError')}</Text> : null}
        </View>
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap'}}>
          {badge ? (
            <Text style={{fontSize: 13, fontWeight: '600', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: badge.bg, color: badge.fg, overflow: 'hidden'}}>
              {tt('ml_fees', badge.key)}
            </Text>
          ) : null}
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{disabled: running || queueing}}
            disabled={running || queueing}
            onPress={refreshNow}
            style={{minHeight: 44, paddingHorizontal: 18, borderRadius: 8, borderWidth: 1, borderColor: palette.border, flexDirection: 'row', alignItems: 'center', gap: 8, opacity: running || queueing ? 0.5 : 1}}>
            {queueing ? <ActivityIndicator color={palette.primary} /> : <Icon name="refresh-cw" size={16} color={palette.text} />}
            <Text style={{fontSize: 14, fontWeight: '600', color: palette.text}}>{tt('ml_fees', 'refreshNow')}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {fees ? (
        <>
          <FeeSummary fees={fees} palette={palette} />
          <View style={divider}>
            <CommissionTable fees={fees} palette={palette} />
          </View>
          <View style={[divider, row]}>
            <FixedFeeTable fees={fees} palette={palette} />
            <ShippingTable fees={fees} palette={palette} />
          </View>
          <View style={[divider, row]}>
            <FullTable fees={fees} palette={palette} />
            <ObservedTable fees={fees} palette={palette} />
          </View>
        </>
      ) : (
        <Hint palette={palette}>{tt('ml_fees', 'noFeesYet')}</Hint>
      )}

      <View style={divider}>
        <SubTitle palette={palette}>{tt('ml_fees', 'flexTitle')}</SubTitle>
        <Text style={{fontSize: 14, color: palette.textSecondary, maxWidth: 640}}>{tt('ml_fees', 'flexHint')}</Text>
        <Field
          label={tt('ml_fees', 'flexPerDelivery')}
          value={editable.flexPerDelivery}
          onChangeText={value => setField('flexPerDelivery', value)}
          placeholder="0,00"
          width={260}
          palette={palette}
        />
        <TouchableOpacity accessibilityRole="button" onPress={() => setRegionsOpen(!regionsOpen)} style={{minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start'}}>
          <Text style={{fontSize: 14, fontWeight: '600', color: palette.primary}}>{tt('ml_fees', regionsOpen ? 'hideRegions' : 'showRegions')}</Text>
        </TouchableOpacity>
        {regionsOpen ? (
          <View style={{gap: 8}}>
            <Hint palette={palette}>{tt('ml_fees', 'regionsHint')}</Hint>
            {editable.regions.map((region, index) => (
              <View key={`region-${index}`} style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>
                <Field label={tt('ml_fees', 'regionName')} value={region.name} onChangeText={v => setRow('regions', index, 'name', v)} keyboardType="default" palette={palette} />
                <Field label={tt('ml_fees', 'zipFrom')} value={region.zip_from} onChangeText={v => setRow('regions', index, 'zip_from', v)} keyboardType="number-pad" placeholder="00000-000" palette={palette} />
                <Field label={tt('ml_fees', 'zipTo')} value={region.zip_to} onChangeText={v => setRow('regions', index, 'zip_to', v)} keyboardType="number-pad" placeholder="00000-000" palette={palette} />
                <Field label={tt('ml_fees', 'regionCost')} value={region.cost} onChangeText={v => setRow('regions', index, 'cost', v)} placeholder="0,00" palette={palette} />
                <RemoveButton label={tt('ml_fees', 'removeRegion')} onPress={() => removeRow('regions', index)} />
              </View>
            ))}
            <AddButton label={tt('ml_fees', 'addRegion')} onPress={() => addRow('regions', {name: '', zip_from: '', zip_to: '', cost: ''})} palette={palette} />
          </View>
        ) : null}
      </View>

      <View style={divider}>
        <SubTitle palette={palette}>{tt('ml_fees', 'packagingTitle')}</SubTitle>
        <Text style={{fontSize: 14, color: palette.textSecondary, maxWidth: 640}}>{tt('ml_fees', 'packagingHint')}</Text>
        {editable.packaging.map((item, index) => (
          <View key={`pack-${index}`} style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end'}}>
            <Field label={tt('ml_fees', 'packagingItem')} value={item.name} onChangeText={v => setRow('packaging', index, 'name', v)} keyboardType="default" palette={palette} />
            <Field label={tt('ml_fees', 'unitCost')} value={item.unit_cost} onChangeText={v => setRow('packaging', index, 'unit_cost', v)} placeholder="0,00" width={150} palette={palette} />
            <Field label={tt('ml_fees', 'quantity')} value={item.quantity} onChangeText={v => setRow('packaging', index, 'quantity', v)} keyboardType="number-pad" width={110} palette={palette} />
            <Text style={{minWidth: 90, textAlign: 'right', paddingVertical: 12, fontSize: 14, color: palette.text}}>
              {formatMoney((toNumber(item.unit_cost) || 0) * (toNumber(item.quantity) || 0))}
            </Text>
            <RemoveButton label={tt('ml_fees', 'removeItem')} onPress={() => removeRow('packaging', index)} />
          </View>
        ))}
        <View style={{flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8}}>
          <AddButton label={tt('ml_fees', 'addItem')} onPress={() => addRow('packaging', {name: '', unit_cost: '', quantity: '1'})} palette={palette} />
          <Text style={{fontSize: 15, fontWeight: '700', color: palette.text}}>
            {`${tt('ml_fees', 'packagingTotal')}: ${formatMoney(packagingTotal(editable.packaging))}`}
          </Text>
        </View>
      </View>

      <View style={[divider, {flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap'}]}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{disabled: saving}}
          disabled={saving}
          onPress={save}
          style={{minHeight: 44, paddingHorizontal: 22, borderRadius: 8, backgroundColor: palette.primary, alignItems: 'center', justifyContent: 'center'}}>
          {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{fontSize: 14, fontWeight: '600', color: '#FFFFFF'}}>{tt('ml_fees', 'saveCosts')}</Text>}
        </TouchableOpacity>
      </View>
    </View>
  );
}
