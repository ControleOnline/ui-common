import React, {useCallback, useState} from 'react';
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useFocusEffect} from '@react-navigation/native';

import {api} from '@controleonline/ui-common/src/api';
import useToastMessage from '@controleonline/ui-crm/src/react/hooks/useToastMessage';
import {useStore} from '@store';

import styles from './IntegrationConfigPage.styles';
import {
  formatMoney,
  formToPayload,
  settingsToForm,
  toNumber,
} from './priceIntelligenceHelpers';

const BASE = '/integrations/price-intelligence';
const tt = (key, fallback) => global.t?.t('configs', 'price_intelligence', key) || fallback;
const errorText = error => String(error?.message || error);

const Field = ({label, value, onChange, numeric, multiline}) => (
  <View style={styles.fieldGroup}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <TextInput
      style={styles.input}
      value={value}
      onChangeText={onChange}
      keyboardType={numeric ? 'decimal-pad' : 'default'}
      multiline={multiline}
      accessibilityLabel={label}
    />
  </View>
);

const Toggle = ({label, value, onChange}) => (
  <View style={styles.statusHeader}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <Switch value={value} onValueChange={onChange} accessibilityLabel={label} />
  </View>
);

const Button = ({label, onPress, disabled}) => (
  <TouchableOpacity onPress={onPress} disabled={disabled} accessibilityRole="button" style={styles.input}>
    <Text style={styles.fieldLabel}>{label}</Text>
  </TouchableOpacity>
);

function Opportunity({item, channels, onPrice}) {
  const [channel, setChannel] = useState(null);
  const [price, setPrice] = useState('');

  return (
    <View style={styles.formCard}>
      <Text style={styles.sectionTitle}>{item.name}</Text>
      <Text style={styles.sectionSubtitle}>
        {tt('cost', 'Custo')}: {formatMoney(item.supplier_price)} → {formatMoney(item.cost?.landed_cost)}
        {item.cost_dropped ? ` · ${tt('costDropped', 'preço de custo caiu')}` : ''}
        {item.collected_at ? ` · ${new Date(item.collected_at).toLocaleString('pt-BR')}` : ''}
      </Text>
      {(item.cost?.warnings || []).length > 0 && (
        <Text style={styles.sectionSubtitle}>
          {item.cost.warnings.map(warning => tt(warning, warning)).join(' · ')}
        </Text>
      )}
      {item.channels.map(entry => (
        <Text
          key={entry.channel}
          style={styles.sectionSubtitle}
          onPress={entry.competitor?.url ? () => Linking.openURL(entry.competitor.url) : undefined}>
          {entry.channel === item.best_channel ? '★ ' : ''}
          {entry.label}: {formatMoney(entry.sale_price)} · {tt('profit', 'lucro')} {formatMoney(entry.profit)} (
          {entry.margin_percent}%) · {tt('minPrice', 'preço mínimo')} {formatMoney(entry.min_price)}
        </Text>
      ))}
      {item.worth_buying !== null && (
        <Text style={styles.fieldLabel}>
          {item.worth_buying ? tt('worthBuying', 'Compensa comprar') : tt('notWorthBuying', 'Não compensa')}
        </Text>
      )}
      <View style={styles.statusHeader}>
        {Object.entries(channels).map(([key, config]) => (
          <Button key={key} label={`+ ${config.label}`} onPress={() => setChannel(key)} />
        ))}
      </View>
      {channel && (
        <>
          <Field
            label={`${tt('competitorPrice', 'Preço da concorrência')} · ${channels[channel]?.label}`}
            value={price}
            onChange={setPrice}
            numeric
          />
          <Button
            label={tt('savePrice', 'Salvar preço')}
            disabled={!(toNumber(price) > 0)}
            onPress={async () => {
              await onPrice(item.ref, channel, toNumber(price));
              setChannel(null);
              setPrice('');
            }}
          />
        </>
      )}
    </View>
  );
}

export default function PriceIntelligencePage() {
  const {currentCompany} = useStore('people').getters;
  const {showError, showSuccess} = useToastMessage();
  const providerId = currentCompany?.id;

  const [settings, setSettings] = useState(null);
  const [form, setForm] = useState(null);
  const [list, setList] = useState({items: [], total: 0, page: 1});
  const [search, setSearch] = useState('');
  const [onlyWorth, setOnlyWorth] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadList = useCallback(
    async (page = 1, worth = false, term = '') => {
      const response = await api.fetch(`${BASE}/opportunities`, {
        params: {
          provider_id: providerId,
          page,
          limit: 20,
          ...(worth ? {worth_buying: 1} : {}),
          ...(term ? {search: term} : {}),
        },
      });
      setList({items: response?.items || [], total: response?.total || 0, page});
    },
    [providerId],
  );

  const run = useCallback(
    async action => {
      setBusy(true);
      try {
        await action();
      } catch (error) {
        showError(errorText(error));
      } finally {
        setBusy(false);
      }
    },
    [showError],
  );

  useFocusEffect(
    useCallback(() => {
      if (!providerId) {
        return;
      }
      setForm(null);
      setList({items: [], total: 0, page: 1});
      run(async () => {
        const response = await api.fetch(`${BASE}/settings`, {params: {provider_id: providerId}});
        setSettings(response);
        setForm(settingsToForm(response));
        await loadList();
      });
    }, [providerId, run, loadList]),
  );

  if (!form) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centerState}>
          <ActivityIndicator />
        </View>
      </SafeAreaView>
    );
  }

  const set = key => value => setForm(current => ({...current, [key]: value}));
  const setChannel = (channel, key) => value =>
    setForm(current => ({
      ...current,
      channels: {...current.channels, [channel]: {...current.channels[channel], [key]: value}},
    }));

  const save = () =>
    run(async () => {
      const response = await api.fetch(`${BASE}/settings`, {
        method: 'PUT',
        body: formToPayload(form, settings, providerId),
      });
      setSettings(response);
      setForm(settingsToForm(response));
      await loadList(1, onlyWorth, search);
      showSuccess(tt('saved', 'Configurações salvas.'));
    });

  const collect = () =>
    run(async () => {
      const result = await api.fetch(`${BASE}/collect`, {method: 'POST', body: {provider_id: providerId}});
      await loadList(1, onlyWorth, search);
      if (result?.stopped && result.stopped !== 'time') {
        showError(`${tt('collectStopped', 'A leitura parou')}: ${result.stopped}`);
      } else {
        showSuccess(`${tt('collected', 'Preços lidos')}: ${result?.priced ?? 0}`);
      }
    });

  const savePrice = (ref, channel, price) =>
    run(async () => {
      await api.fetch(`${BASE}/prices`, {method: 'POST', body: {provider_id: providerId, ref, channel, price}});
      await loadList(list.page, onlyWorth, search);
    });

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.formCard}>
          <Text style={styles.cardTitle}>{tt('settings', 'Configurações')}</Text>
          <Toggle label={tt('enabled', 'Ler a concorrência automaticamente')} value={form.enabled} onChange={set('enabled')} />
          <Field label={tt('minMargin', 'Margem mínima (%)')} value={form.minMargin} onChange={set('minMargin')} numeric />
          <Field label={tt('interval', 'Reler concorrência a cada (dias)')} value={form.interval} onChange={set('interval')} numeric />
          <Field label={tt('importTax', 'Imposto de importação (%)')} value={form.importTax} onChange={set('importTax')} numeric />
          <Field label={tt('freight', 'Frete de compra por unidade (R$)')} value={form.freight} onChange={set('freight')} numeric />
          <Toggle label="Compras Paraguai" value={form.paraguayEnabled} onChange={set('paraguayEnabled')} />
          <Field label={tt('categories', 'Categorias (separadas por vírgula, ex.: perfume, caixa-de-som)')} value={form.categories} onChange={set('categories')} />
          <Field label={tt('paraguayInterval', 'Atualizar custos a cada (dias)')} value={form.paraguayInterval} onChange={set('paraguayInterval')} numeric />
          {Object.entries(form.channels).map(([key, channel]) => (
            <View key={key} style={styles.fieldList}>
              <Toggle label={channel.label} value={channel.enabled} onChange={setChannel(key, 'enabled')} />
              <Field label={tt('fee', 'Comissão (%)')} value={channel.fee} onChange={setChannel(key, 'fee')} numeric />
              <Field label={tt('shipping', 'Frete de venda (R$)')} value={channel.shipping} onChange={setChannel(key, 'shipping')} numeric />
              <Field label={tt('competitors', 'Concorrentes (um por linha: nome:id do vendedor)')} value={channel.competitors} onChange={setChannel(key, 'competitors')} multiline />
              <Toggle label={tt('onlyRegistered', 'Comparar só com os cadastrados')} value={channel.onlyRegistered} onChange={setChannel(key, 'onlyRegistered')} />
            </View>
          ))}
          <Button label={tt('save', 'Salvar')} onPress={save} disabled={busy} />
        </View>

        <View style={styles.formCard}>
          <Text style={styles.cardTitle}>
            {tt('opportunities', 'Oportunidades')} ({list.total})
          </Text>
          <Field label={tt('search', 'Buscar produto')} value={search} onChange={setSearch} />
          <Toggle
            label={tt('onlyWorth', 'Só o que compensa')}
            value={onlyWorth}
            onChange={value => {
              setOnlyWorth(value);
              run(() => loadList(1, value, search));
            }}
          />
          <Button label={tt('filter', 'Buscar')} onPress={() => run(() => loadList(1, onlyWorth, search))} disabled={busy} />
          <Button label={tt('collect', 'Ler preços no Mercado Livre agora')} onPress={collect} disabled={busy} />
          {busy && <ActivityIndicator />}
        </View>

        {list.items.map(item => (
          <Opportunity key={item.ref} item={item} channels={form.channels} onPrice={savePrice} />
        ))}
        {list.items.length === 0 && !busy && (
          <Text style={styles.centerStateText}>{tt('empty', 'Nenhum produto cotado ainda.')}</Text>
        )}
        {list.page > 1 && (
          <Button label={tt('previous', 'Anterior')} onPress={() => run(() => loadList(list.page - 1, onlyWorth, search))} />
        )}
        {list.page * 20 < list.total && (
          <Button label={tt('next', 'Próxima')} onPress={() => run(() => loadList(list.page + 1, onlyWorth, search))} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
