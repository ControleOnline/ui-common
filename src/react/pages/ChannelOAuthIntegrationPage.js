import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  AppState,
  Linking,
  Platform,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useFocusEffect} from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Feather';

import {api} from '@controleonline/ui-common/src/api';
import useToastMessage from '@controleonline/ui-crm/src/react/hooks/useToastMessage';
import {useStore} from '@store';
import {colors} from '@controleonline/ui-layout/src/styles/colors';
import {
  resolveThemePalette,
  withOpacity,
} from '@controleonline/ui-layout/src/styles/branding';

import styles from './IntegrationConfigPage.styles';
import {
  CHANNEL_OAUTH_PROVIDERS,
  formatOAuthError,
  formatTokenExpiry,
  readOAuthResult,
  resolveAccountId,
  resolveChannelState,
  stripOAuthParams,
} from './channelOAuthHelpers';

// Shopee and Amazon use one app of the platform for every company: the lojista only authorizes their own store.
export default function ChannelOAuthIntegrationPage({providerKey}) {
  const provider = CHANNEL_OAUTH_PROVIDERS[providerKey] || CHANNEL_OAUTH_PROVIDERS.shopee;
  const peopleStore = useStore('people');
  const themeStore = useStore('theme');
  const {currentCompany} = peopleStore.getters;
  const {colors: themeColors} = themeStore.getters;
  const {showError, showSuccess} = useToastMessage();
  const providerId = currentCompany?.id;
  const endpoint = `/integrations/${provider.key}`;

  const brandColors = useMemo(
    () => resolveThemePalette({...themeColors, ...(currentCompany?.theme?.colors || {})}, colors),
    [themeColors, currentCompany?.id],
  );

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [authorizing, setAuthorizing] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [savingStock, setSavingStock] = useState(false);
  const [status, setStatus] = useState(null);

  const loadStatus = useCallback(
    async ({showLoading = true} = {}) => {
      if (!providerId) {
        setStatus(null);
        setLoading(false);
        return;
      }
      if (showLoading) {
        setLoading(true);
      }
      try {
        setStatus(await api.fetch(`${endpoint}/status`, {method: 'POST', body: {provider_id: providerId}}));
      } catch (error) {
        setStatus(null);
        showError(error?.message || `Não foi possível carregar a ${provider.label}.`);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [endpoint, provider.label, providerId, showError],
  );

  useFocusEffect(
    useCallback(() => {
      loadStatus();
    }, [loadStatus]),
  );

  // Native: the seller authorizes in the browser, so reload the status when the app comes back.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', next => {
      if (next === 'active') {
        loadStatus({showLoading: false});
      }
    });

    return () => subscription?.remove?.();
  }, [loadStatus]);

  // Web: the backend sends the seller back here with `<channel>_oauth=success|error`.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
      return;
    }
    const result = readOAuthResult(provider, window.location.search);
    if (!result) {
      return;
    }
    window.history.replaceState({}, document.title, stripOAuthParams(window.location.href));
    if (result.success) {
      showSuccess(`${provider.label} conectada com sucesso.`);
      loadStatus({showLoading: false});
    } else {
      showError(formatOAuthError(provider.label, result.error));
    }
  }, [loadStatus, provider, showError, showSuccess]);

  const connect = useCallback(async () => {
    if (!providerId) {
      return;
    }
    setAuthorizing(true);
    try {
      const isWeb = Platform.OS === 'web' && typeof window !== 'undefined';
      const response = await api.fetch(`${endpoint}/authorization-page`, {
        method: 'POST',
        body: {
          provider_id: providerId,
          return_url: isWeb ? stripOAuthParams(window.location.href) : undefined,
        },
      });
      const authorizationUrl = response?.authorization_url || '';
      if (!authorizationUrl) {
        throw new Error(formatOAuthError(provider.label, response?.error));
      }
      if (isWeb) {
        window.location.assign(authorizationUrl);
      } else {
        await Linking.openURL(authorizationUrl);
      }
    } catch (error) {
      showError(error?.message || formatOAuthError(provider.label, ''));
    } finally {
      setAuthorizing(false);
    }
  }, [endpoint, provider.label, providerId, showError]);

  const disconnect = useCallback(async () => {
    setDisconnecting(true);
    try {
      await api.fetch(`${endpoint}/disconnect`, {method: 'POST', body: {provider_id: providerId}});
      showSuccess(`${provider.label} desconectada.`);
      await loadStatus({showLoading: false});
    } catch (error) {
      showError(error?.message || `Não foi possível desconectar a ${provider.label}.`);
    } finally {
      setDisconnecting(false);
    }
  }, [endpoint, loadStatus, provider.label, providerId, showError, showSuccess]);

  const selectStockInventory = useCallback(
    async inventoryId => {
      if (savingStock || inventoryId === status?.stock_inventory_id) {
        return;
      }
      setSavingStock(true);
      try {
        const response = await api.fetch(`${endpoint}/stock-inventory`, {
          method: 'POST',
          body: {provider_id: providerId, inventory_id: inventoryId},
        });
        setStatus(current => ({...current, ...response}));
        showSuccess('Depósito do canal atualizado.');
      } catch (error) {
        showError(error?.message || 'Não foi possível salvar o depósito.');
      } finally {
        setSavingStock(false);
      }
    },
    [endpoint, providerId, savingStock, showError, showSuccess, status?.stock_inventory_id],
  );

  if (!providerId) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.centerState}>
          <Icon name="building" size={32} color={provider.accent} />
          <Text style={styles.centerStateTitle}>Selecione uma empresa</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, {backgroundColor: brandColors.background}]} edges={['bottom']}>
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={brandColors.primary} />
          <Text style={styles.centerStateTitle}>{`Carregando ${provider.label}`}</Text>
        </View>
      </SafeAreaView>
    );
  }

  const state = resolveChannelState(status);
  const connected = state === 'connected';
  const homologation = state === 'homologation';
  const tone = connected ? '#16A34A' : homologation ? '#64748B' : '#e67e22';
  const badgeText = connected ? 'Conectado' : homologation ? 'Em homologação' : 'Pendente';
  const accountId = resolveAccountId(provider.key, status);
  const expiry = formatTokenExpiry(status?.token_expires_at);
  const inventories = Array.isArray(status?.stock_inventories) ? status.stock_inventories : [];

  return (
    <SafeAreaView style={[styles.container, {backgroundColor: brandColors.background}]} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadStatus({showLoading: false});
            }}
            tintColor={brandColors.primary}
          />
        }>
        <View style={styles.statusCard} testID={`${provider.key}-status-card`}>
          <View style={styles.statusHeader}>
            <View style={styles.statusCopy}>
              <Text style={styles.cardTitle}>{provider.label}</Text>
              <Text style={styles.cardSubtitle}>
                {connected
                  ? `${provider.accountLabel}: ${accountId || 'conectado'}`
                  : `Conecte a sua conta ${provider.label} para sincronizar pedidos e estoque.`}
              </Text>
              {connected && expiry ? <Text style={styles.fieldHint}>{`Acesso renovado até ${expiry}`}</Text> : null}
            </View>
            <View style={[styles.statusBadge, {backgroundColor: withOpacity(tone, 0.12)}]}>
              <Text style={[styles.statusBadgeText, {color: tone}]}>{badgeText}</Text>
            </View>
          </View>
        </View>

        <View style={styles.formCard}>
          <Text style={styles.cardTitle}>{`Conta ${provider.label}`}</Text>
          <Text style={styles.cardSubtitle}>
            {homologation
              ? 'Integração em homologação'
              : `Você será levado à ${provider.label} para autorizar a sua loja e volta para esta tela.`}
          </Text>

          {!connected ? (
            <TouchableOpacity
              style={[styles.saveButton, {backgroundColor: provider.accent}, (homologation || authorizing) && styles.saveButtonDisabled]}
              disabled={homologation || authorizing}
              activeOpacity={0.9}
              onPress={connect}
              testID={`${provider.key}-connect-button`}>
              {authorizing ? <ActivityIndicator color="#FFFFFF" /> : <Icon name="external-link" size={16} color="#FFFFFF" />}
              <Text style={styles.saveButtonText}>{homologation ? 'Integração em homologação' : 'Conectar'}</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[
                styles.saveButton,
                {backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#DC2626'},
                disconnecting && styles.saveButtonDisabled,
              ]}
              disabled={disconnecting}
              activeOpacity={0.9}
              onPress={disconnect}
              testID={`${provider.key}-disconnect-button`}>
              {disconnecting ? <ActivityIndicator color="#DC2626" /> : <Icon name="log-out" size={16} color="#DC2626" />}
              <Text style={[styles.saveButtonText, {color: '#DC2626'}]}>Desconectar</Text>
            </TouchableOpacity>
          )}
        </View>

        {connected && inventories.length > 0 ? (
          <View style={styles.formCard} testID={`${provider.key}-stock-card`}>
            <Text style={styles.cardTitle}>Depósito do estoque</Text>
            <Text style={styles.cardSubtitle}>
              {`De qual depósito sai o estoque enviado para a ${provider.label}. O Full do Mercado Livre nunca é usado.`}
            </Text>
            <View style={styles.selectList}>
              {inventories.map(inventory => {
                const selected = inventory.id === status?.stock_inventory_id;

                return (
                  <TouchableOpacity
                    key={inventory.id}
                    style={[styles.selectOption, selected && styles.selectOptionActive]}
                    disabled={savingStock}
                    activeOpacity={0.9}
                    onPress={() => selectStockInventory(inventory.id)}
                    testID={`${provider.key}-stock-option-${inventory.id}`}>
                    <Text style={[styles.selectOptionText, selected && styles.selectOptionTextActive]}>{inventory.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
