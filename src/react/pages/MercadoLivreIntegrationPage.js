import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Linking,
  Platform,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Picker} from '@react-native-picker/picker';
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
import {ConfirmModal} from '@controleonline/ui-common/src/react/components/ConfirmModal';
import MercadoLivreInitialStockCard, {mutedColor} from './MarketplaceIntegrationPage/components/MercadoLivreInitialStockCard';
import MercadoLivreLabelSettingsCard from './MarketplaceIntegrationPage/components/MercadoLivreLabelSettingsCard';
import MercadoLivreFeesCard from './MarketplaceIntegrationPage/components/MercadoLivreFeesCard';
import {
  normalizeTextValue, isConnected, formatApiError, resolveFrontOAuthRedirectUri,
  replaceFrontOAuthStatus, formatOAuthStatusError,
} from './mercadoLivreIntegrationHelpers';

const PROVIDER = {
  key: 'mercadolivre',
  label: 'Mercado Livre',
  accent: '#8A6A00',
  button: '#111827',
  icon: 'shopping-bag',
};

const tt = (type, key) => global.t?.t('configs', type, key);


const menuShadow = Platform.select({
  web: {boxShadow: '0 8px 24px rgba(61,42,30,0.12)'},
  default: {elevation: 6},
});

const parseDate = value => {
  if (!value) return null;
  const date = new Date(String(value).replace(' ', 'T'));
  return Number.isNaN(date.getTime()) ? null : date;
};

export const latestDate = (...values) =>
  values.map(parseDate).filter(Boolean).sort((a, b) => b - a)[0] || null;

/** "há 2 minutos" in the language of the screen (Intl), from a Date. */
export const relativeTime = (date, now = new Date()) => {
  // Server and browser clocks differ a little: a date slightly ahead reads as "agora".
  const seconds = Math.min(0, Math.round((date.getTime() - now.getTime()) / 1000));
  const units = [
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ];
  const format = new Intl.RelativeTimeFormat('pt-BR', {numeric: 'auto'});
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit);
  }
  return format.format(seconds, 'second');
};

export default function MercadoLivreIntegrationPage() {
  const peopleStore = useStore('people');
  const themeStore = useStore('theme');
  const {currentCompany} = peopleStore.getters;
  const {colors: themeColors} = themeStore.getters;
  const {showError, showSuccess} = useToastMessage();

  const providerId = currentCompany?.id;
  const brandColors = useMemo(
    () =>
      resolveThemePalette(
        {
          ...themeColors,
          ...(currentCompany?.theme?.colors || {}),
        },
        colors,
      ),
    [themeColors, currentCompany?.id],
  );

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [authorizing, setAuthorizing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [detail, setDetail] = useState(null);
  const [selectedShowcaseId, setSelectedShowcaseId] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const {width: windowWidth} = useWindowDimensions();
  const [disconnectVisible, setDisconnectVisible] = useState(false);

  const loadPageData = useCallback(
    async ({showLoading = true} = {}) => {
      if (!providerId) {
        setDetail(null);
        setLoading(false);
        return;
      }

      if (showLoading) {
        setLoading(true);
      }

      try {
        const detailResponse = await api.fetch('/marketplace/integrations/mercadolivre/detail', {
          params: {
            provider_id: providerId,
          },
        });

        setDetail(detailResponse);

        const showcases = Array.isArray(detailResponse?.showcases)
          ? detailResponse.showcases
          : [];
        setSelectedShowcaseId(current => {
          if (current && showcases.some(showcase => String(showcase.id) === String(current))) {
            return current;
          }

          const preferred =
            showcases.find(showcase =>
              normalizeTextValue(showcase.domain).startsWith('loja.'),
            ) || showcases.find(showcase => showcase.integration_key === 'shop') || showcases[0];

          return preferred?.id || null;
        });
      } catch (error) {
        showError(formatApiError(error));
        setDetail(null);
      } finally {
        if (showLoading) {
          setLoading(false);
        }
      }
    },
    [providerId, showError],
  );

  useFocusEffect(
    useCallback(() => {
      loadPageData();
    }, [loadPageData]),
  );

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
      return;
    }

    const params = new URLSearchParams(window.location.search || '');
    const alreadyConnected = params.get('mercadolivre_connected') === '1';
    const oauthStatusError = params.get('mercadolivre_error');
    const oauthStatusMessage = params.get('mercadolivre_message');

    if (alreadyConnected) {
      showSuccess(
        tt('marketplace_success', 'mercadoLivreConnected') ||
          'Mercado Livre conectado com sucesso.',
      );
      replaceFrontOAuthStatus({});
      loadPageData({showLoading: false});
      return;
    }

    if (oauthStatusError) {
      showError(formatOAuthStatusError(oauthStatusError, oauthStatusMessage));
      replaceFrontOAuthStatus({});
      loadPageData({showLoading: false});
    }
  }, [loadPageData, showError, showSuccess]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadPageData({showLoading: false});
    } finally {
      setRefreshing(false);
    }
  }, [loadPageData]);

  const connectMercadoLivre = useCallback(async () => {
    if (!providerId) {
      showError(
        tt('marketplace_error', 'activeCompanyMissing') ||
          'Nao foi possivel identificar a empresa ativa.',
      );
      return;
    }

    if (detail?.oauth?.client_configured === false) {
      showError(
        tt('marketplace_error', 'mercadoLivreClientMissing') ||
          'Configure o Client ID e Secret do app Mercado Livre antes de conectar.',
      );
      return;
    }

    setAuthorizing(true);
    try {
      const response = await api.fetch('/marketplace/integrations/mercadolivre/authorization-page', {
        method: 'POST',
        body: {
          provider_id: providerId,
          return_url: resolveFrontOAuthRedirectUri(),
        },
      });

      const authorizationUrl =
        response?.authorization_url || response?.url || response?.auth_url || '';
      if (!authorizationUrl) {
        showError(
          response?.message ||
            tt('marketplace_error', 'mercadoLivreAuthorizationUrlMissing') ||
            'URL de autorizacao do Mercado Livre indisponivel.',
        );
        return;
      }

      await Linking.openURL(authorizationUrl);
    } catch (error) {
      showError(
        error?.message ||
          tt('marketplace_error', 'mercadoLivreLoginStart') ||
          'Nao foi possivel iniciar o login do Mercado Livre.',
      );
    } finally {
      setAuthorizing(false);
    }
  }, [detail?.oauth?.client_configured, providerId, showError]);

  const copyWebhook = useCallback(async () => {
    setMenuOpen(false);
    const url = detail?.webhook?.url || '';
    try {
      if (typeof navigator !== 'undefined' && navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        showSuccess(tt('marketplace_success', 'webhookCopied'));
        return;
      }
    } catch (error) {
      // falls back to showing the address
    }
    showSuccess(url);
  }, [detail?.webhook?.url, showSuccess]);

  const disconnectMercadoLivre = useCallback(async () => {
    setDisconnectVisible(false);
    try {
      await api.fetch('/marketplace/integrations/mercadolivre/disconnect', {
        method: 'POST',
        body: {provider_id: providerId},
      });
      showSuccess(tt('marketplace_success', 'mercadoLivreDisconnected'));
      await loadPageData({showLoading: false});
    } catch (error) {
      showError(error?.message || tt('marketplace_error', 'mercadoLivreDisconnect'));
    }
  }, [loadPageData, providerId, showError, showSuccess]);

  const importProducts = useCallback(async () => {
    if (!providerId || !selectedShowcaseId) {
      showError(
        tt('marketplace_error', 'showcaseRequiredForImport') ||
          'Selecione a vitrine que recebera os produtos importados.',
      );
      return;
    }

    setImporting(true);
    try {
      const response = await api.fetch('/marketplace/integrations/mercadolivre/products/import', {
        method: 'POST',
        body: {
          provider_id: providerId,
          showcase_id: selectedShowcaseId,
          limit: 50,
        },
      });

      showSuccess(
        response?.integration_id
          ? `${
              tt('marketplace_success', 'productImportQueuedWithId') ||
              'Importacao enviada para a fila #'
            }${response.integration_id}.`
          : tt('marketplace_success', 'productImportQueued') ||
              'Importacao enviada para a fila.',
      );
      await loadPageData({showLoading: false});
    } catch (error) {
      showError(
        error?.message ||
          error?.error ||
          tt('marketplace_error', 'productImport') ||
          'Nao foi possivel importar os produtos.',
      );
    } finally {
      setImporting(false);
    }
  }, [loadPageData, providerId, selectedShowcaseId, showError, showSuccess]);

  if (!providerId) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.centerState}>
          <Icon name="building" size={32} color="#94A3B8" />
          <Text style={styles.centerStateTitle}>
            {tt('marketplace_title', 'selectCompany') || 'Selecione uma empresa'}
          </Text>
          <Text style={styles.centerStateText}>
            {tt('marketplace_message', 'activeCompanyRequired') ||
              'A integracao depende da empresa ativa.'}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, {backgroundColor: brandColors.background}]} edges={['bottom']}>
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={PROVIDER.accent} />
          <Text style={styles.centerStateTitle}>
            {tt('marketplace_title', 'loadingMercadoLivre') || 'Carregando Mercado Livre'}
          </Text>
          <Text style={styles.centerStateText}>
            {tt('marketplace_message', 'loadingMercadoLivre') ||
              'Buscando credenciais, webhook e vitrines disponiveis.'}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const integration = detail?.integration || {};
  const connected = isConnected(integration.connected);
  const authError = Boolean(integration.last_error_code);
  const oauthClientConfigured = detail?.oauth?.client_configured !== false;
  const showcases = Array.isArray(detail?.showcases) ? detail.showcases : [];
  const palette = {
    primary: brandColors.primary,
    text: brandColors.text,
    textSecondary: brandColors.textSecondary,
    border: brandColors.border,
  };
  const lastOrdersSync = latestDate(
    integration.last_orders_reconcile_at,
    integration.last_orders_import_at,
    integration.last_webhook_received_at,
  );
  const card = {backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: palette.border, borderRadius: 12};
  const menuItem = {padding: 10, borderRadius: 8, gap: 2};

  return (
    <SafeAreaView style={[styles.container, {backgroundColor: brandColors.background}]} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={[styles.scroll, {maxWidth: 1008, width: '100%', alignSelf: 'center'}]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={palette.primary} />
        }>
        <View style={[card, {padding: 20, paddingHorizontal: 24, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16, zIndex: 5}]}>
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 16, flexShrink: 1, minWidth: 0}}>
            <View style={{width: 48, height: 48, borderRadius: 12, backgroundColor: '#FFE600', alignItems: 'center', justifyContent: 'center'}}>
              <Icon name={PROVIDER.icon} size={24} color="#2D3277" />
            </View>
            <View style={{gap: 4, flexShrink: 1, minWidth: 0}}>
              <Text accessibilityRole="header" style={{fontSize: 22, fontWeight: '700', color: palette.text}}>{PROVIDER.label}</Text>
              <View style={{flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8}}>
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: connected && !authError ? '#E8F3EA' : '#FFF4E0'}}>
                  <View style={{width: 8, height: 8, borderRadius: 4, backgroundColor: connected && !authError ? '#2E8B4A' : '#B26A00'}} />
                  <Text style={{fontSize: 13, fontWeight: '600', color: connected && !authError ? '#1F6B34' : '#8A5300'}}>
                    {connected
                      ? authError
                        ? tt('marketplace_status', 'authorizationError')
                        : tt('marketplace_status', 'connected')
                      : tt('marketplace_status', 'notConnected')}
                  </Text>
                </View>
                {connected ? (
                  <Text style={{fontSize: 14, color: palette.textSecondary}}>
                    {[
                      integration.nickname ? `${tt('marketplace_label', 'account')} ${integration.nickname}` : null,
                      integration.user_id ? `ID ${integration.user_id}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                ) : null}
                {connected && lastOrdersSync ? (
                  <Text style={{fontSize: 14, color: palette.textSecondary}}>
                    {`· ${tt('marketplace_label', 'ordersSynced')} ${relativeTime(lastOrdersSync)}`}
                  </Text>
                ) : null}
              </View>
            </View>
          </View>

          {connected ? (
            <View style={{position: 'relative'}}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={tt('marketplace_button', 'moreAccountOptions')}
                accessibilityState={{expanded: menuOpen}}
                onPress={() => setMenuOpen(open => !open)}
                style={{minHeight: 44, paddingHorizontal: 14, borderWidth: 1, borderColor: palette.border, borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFFFF'}}>
                <Text style={{fontSize: 14, color: palette.text}}>{tt('marketplace_button', 'moreOptions')}</Text>
                <Icon name="chevron-down" size={16} color={palette.text} />
              </TouchableOpacity>
              {menuOpen ? (
                <View style={{position: 'absolute', ...(windowWidth < 600 ? {left: 0} : {right: 0}), top: 50, width: Math.min(300, windowWidth - 48), backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: palette.border, borderRadius: 10, padding: 8, zIndex: 10, ...menuShadow}}>
                  <TouchableOpacity
                    accessibilityRole="menuitem"
                    disabled={!oauthClientConfigured || authorizing}
                    onPress={() => {
                      setMenuOpen(false);
                      connectMercadoLivre();
                    }}
                    style={menuItem}>
                    <Text style={{fontSize: 14, fontWeight: '600', color: palette.text}}>{tt('marketplace_button', 'reconnectAccount')}</Text>
                    <Text style={{fontSize: 13, color: palette.textSecondary}}>{tt('marketplace_message', 'reconnectAccountHint')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity accessibilityRole="menuitem" onPress={copyWebhook} style={menuItem}>
                    <Text style={{fontSize: 14, fontWeight: '600', color: palette.text}}>{tt('marketplace_button', 'copyWebhook')}</Text>
                    <Text style={{fontSize: 13, color: palette.textSecondary}}>{tt('marketplace_message', 'copyWebhookHint')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityRole="menuitem"
                    onPress={() => {
                      setMenuOpen(false);
                      setDisconnectVisible(true);
                    }}
                    style={menuItem}>
                    <Text style={{fontSize: 14, fontWeight: '600', color: '#A3321E'}}>{tt('marketplace_button', 'disconnect')}</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
          ) : null}

          {!connected || authError ? (
            <View style={{width: '100%', gap: 8}}>
              <Text style={{fontSize: 14, color: palette.textSecondary}}>
                {!oauthClientConfigured
                  ? tt('marketplace_message', 'mercadoLivreClientConfigRequired')
                  : authError
                    ? tt('marketplace_message', 'authorizationErrorHint')
                    : tt('marketplace_message', 'connectSellerAccount')}
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                disabled={!oauthClientConfigured || authorizing}
                onPress={connectMercadoLivre}
                style={{alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: 20, borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: !oauthClientConfigured ? mutedColor(palette.primary) : palette.primary}}>
                {authorizing ? <ActivityIndicator color="#FFFFFF" /> : <Icon name="external-link" size={16} color="#FFFFFF" />}
                <Text style={{fontSize: 14, fontWeight: '600', color: '#FFFFFF'}}>
                  {authError ? tt('marketplace_button', 'reconnectAccount') : tt('marketplace_button', 'connectMercadoLivre')}
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>

        {connected ? (
          <MercadoLivreInitialStockCard
            providerId={providerId}
            palette={palette}
            showError={showError}
            showSuccess={showSuccess}
          />
        ) : null}

        {connected ? (
          <MercadoLivreFeesCard
            providerId={providerId}
            palette={palette}
            showError={showError}
            showSuccess={showSuccess}
          />
        ) : null}

        {connected ? (
          <MercadoLivreLabelSettingsCard
            providerId={providerId}
            palette={palette}
            showError={showError}
            showSuccess={showSuccess}
          />
        ) : null}

        <View style={[card, {padding: 24, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16}]}>
          <View style={{gap: 4, flexShrink: 1, minWidth: 0}}>
            <Text accessibilityRole="header" style={{fontSize: 18, fontWeight: '700', color: palette.text}}>
              {tt('marketplace_title', 'importProducts')}
            </Text>
            <Text style={{fontSize: 14, color: palette.textSecondary}}>
              {showcases.length === 0
                ? tt('marketplace_message', 'createShowcaseBeforeImport')
                : tt('marketplace_message', 'importProductsHint')}
            </Text>
          </View>
          {showcases.length > 0 ? (
            <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>
              <View style={{minWidth: 200, height: 44, borderWidth: 1, borderColor: palette.border, borderRadius: 8, justifyContent: 'center', overflow: 'hidden', backgroundColor: '#FFFFFF'}}>
                <Picker
                  accessibilityLabel={tt('marketplace_label', 'showcase')}
                  selectedValue={selectedShowcaseId ? String(selectedShowcaseId) : ''}
                  onValueChange={value => setSelectedShowcaseId(value || null)}
                  style={{height: 42, borderWidth: 0, paddingHorizontal: 12, backgroundColor: 'transparent', color: palette.text, fontSize: 14}}>
                  {showcases.map(showcase => (
                    <Picker.Item key={showcase.id} label={showcase.name} value={String(showcase.id)} />
                  ))}
                </Picker>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                disabled={!selectedShowcaseId || importing}
                onPress={importProducts}
                style={{minHeight: 44, paddingHorizontal: 20, borderRadius: 8, borderWidth: 1, borderColor: palette.primary, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF'}}>
                {importing ? (
                  <ActivityIndicator color={palette.primary} />
                ) : (
                  <Text style={{fontSize: 14, fontWeight: '600', color: palette.primary}}>{tt('marketplace_button', 'import')}</Text>
                )}
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <ConfirmModal
        visible={disconnectVisible}
        title={tt('marketplace_title', 'disconnectMercadoLivre')}
        message={tt('marketplace_message', 'disconnectMercadoLivreText')}
        onConfirm={disconnectMercadoLivre}
        onCancel={() => setDisconnectVisible(false)}
      />
    </SafeAreaView>
  );
}
