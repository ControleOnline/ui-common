import React from 'react';
import {ActivityIndicator, ScrollView, Text, TouchableOpacity, View} from 'react-native';

import IntegrationJobsPanel from '../../../components/integrations/IntegrationJobsPanel';
import useIntegrationJobs from '../../../components/integrations/useIntegrationJobs';
import MercadoLivreAutomationCard from './MercadoLivreAutomationCard';
import MercadoLivreConfigSwitch from './MercadoLivreConfigSwitch';
import MercadoLivreFeesCard from './MercadoLivreFeesCard';
import MercadoLivreInitialStockCard from './MercadoLivreInitialStockCard';
import MercadoLivreLabelSettingsCard from './MercadoLivreLabelSettingsCard';
import MercadoLivreLabelCacheCard from './MercadoLivreLabelCacheCard';

// Tabs of the Mercado Livre screen (ui-common#230, approved prototype). One block per tab key below: a new
// option of the integration goes into the block of its subject (account, stock, fees, shipping, automation,
// history), never back into one long page.
const tt = (type, key) => global.t?.t('configs', type, key);

export const ML_TAB_KEYS = ['account', 'stock', 'fees', 'shipping', 'automation', 'history'];
export const resolveTab = value => (ML_TAB_KEYS.includes(String(value)) ? String(value) : 'account');

const JOB_TYPE_KEYS = {
  ml_stock_preview: 'jobStockPreview',
  ml_stock_load: 'jobStockLoad',
  ml_orders_backfill: 'jobOrdersBackfill',
  ml_finance_sync: 'jobFinanceSync',
  ml_fees_sync: 'jobFeesSync',
  ml_label_cache: 'jobLabelCache',
};

const cardStyle = palette => ({backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: palette.border, borderRadius: 12, padding: 24, gap: 16});
const divider = palette => ({borderTopWidth: 1, borderTopColor: palette.border, paddingTop: 16});

export function MercadoLivreTabBar({active, onChange, palette}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" style={{borderBottomWidth: 1, borderBottomColor: palette.border, flexGrow: 0}}>
      {ML_TAB_KEYS.map(key => {
        const selected = key === active;
        return (
          <TouchableOpacity
            key={key}
            accessibilityRole="tab"
            accessibilityState={{selected}}
            onPress={() => onChange(key)}
            style={{minHeight: 44, paddingHorizontal: 16, justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: selected ? palette.primary : 'transparent'}}>
            <Text style={{fontSize: 14, fontWeight: selected ? '700' : '500', color: selected ? palette.primary : palette.textSecondary}}>
              {tt('ml_tabs', key)}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

function ActionRow({title, hint, label, onPress, disabled, danger, busy, palette}) {
  return (
    <View style={{flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12}}>
      <View style={{gap: 2, flexShrink: 1, minWidth: 0, maxWidth: 640}}>
        <Text style={{fontSize: 14, fontWeight: '600', color: danger ? '#A3321E' : palette.text}}>{title}</Text>
        <Text style={{fontSize: 13, color: palette.textSecondary}}>{hint}</Text>
      </View>
      <TouchableOpacity
        accessibilityRole="button"
        disabled={disabled}
        onPress={onPress}
        style={{minHeight: 44, paddingHorizontal: 18, borderRadius: 8, borderWidth: 1, borderColor: danger ? '#E7B9AF' : palette.border, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', opacity: disabled ? 0.5 : 1}}>
        {busy ? <ActivityIndicator color={palette.primary} /> : <Text style={{fontSize: 14, fontWeight: '600', color: danger ? '#A3321E' : palette.text}}>{label}</Text>}
      </TouchableOpacity>
    </View>
  );
}

function AccountTab({account, palette}) {
  const facts = [
    {key: 'account', label: tt('ml_tabs', 'accountLabel'), value: [account.nickname, account.userId ? `ID ${account.userId}` : null].filter(Boolean).join(' · ') || '—'},
    {key: 'webhook', label: tt('ml_tabs', 'lastWebhook'), value: account.lastWebhook || '—'},
    {key: 'orders', label: tt('ml_tabs', 'ordersSynced'), value: account.lastOrders || '—'},
  ];
  return (
    <View style={cardStyle(palette)}>
      <Text accessibilityRole="header" style={{fontSize: 18, fontWeight: '700', color: palette.text}}>{tt('ml_tabs', 'accountTitle')}</Text>
      <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 12}}>
        {facts.map(fact => (
          <View key={fact.key} style={{flexGrow: 1, flexBasis: 220, borderWidth: 1, borderColor: palette.border, borderRadius: 10, padding: 14, gap: 4, backgroundColor: '#FCFAF8'}}>
            <Text style={{fontSize: 13, color: palette.textSecondary}}>{fact.label}</Text>
            <Text style={{fontSize: 15, fontWeight: '600', color: palette.text}}>{fact.value}</Text>
          </View>
        ))}
      </View>
      <View style={[divider(palette), {gap: 16}]}>
        <ActionRow
          title={tt('marketplace_button', 'reconnectAccount')}
          hint={tt('marketplace_message', 'reconnectAccountHint')}
          label={tt('marketplace_button', 'reconnectAccount')}
          onPress={account.onReconnect}
          disabled={!account.canReconnect}
          busy={account.authorizing}
          palette={palette}
        />
        <ActionRow
          title={tt('ml_tabs', 'webhookTitle')}
          hint={tt('marketplace_message', 'copyWebhookHint')}
          label={tt('marketplace_button', 'copyWebhook')}
          onPress={account.onCopyWebhook}
          palette={palette}
        />
      </View>
      <View style={divider(palette)}>
        <ActionRow
          danger
          title={tt('marketplace_button', 'disconnect')}
          hint={tt('ml_tabs', 'disconnectHint')}
          label={tt('marketplace_button', 'disconnect')}
          onPress={account.onDisconnect}
          palette={palette}
        />
      </View>
    </View>
  );
}

function ShippingTab({providerId, palette, showError, showSuccess}) {
  return (
    <View style={{gap: 16}}>
      <MercadoLivreLabelSettingsCard providerId={providerId} palette={palette} showError={showError} showSuccess={showSuccess} />
      <MercadoLivreLabelCacheCard providerId={providerId} palette={palette} showError={showError} showSuccess={showSuccess} />
      <View style={cardStyle(palette)}>
        <Text accessibilityRole="header" style={{fontSize: 18, fontWeight: '700', color: palette.text}}>{tt('ml_tabs', 'invoiceTitle')}</Text>
        <MercadoLivreConfigSwitch
          providerId={providerId}
          configKey="mercadolivre-nfe-auto-emit"
          label={tt('ml_tabs', 'nfeAutoEmit')}
          hint={tt('ml_tabs', 'nfeAutoEmitHint')}
          warning={tt('ml_tabs', 'nfeAutoEmitWarning')}
          palette={palette}
          showError={showError}
          showSuccess={showSuccess}
          savedText={tt('ml_tabs', 'saved')}
          errorText={tt('ml_tabs', 'saveError')}
        />
      </View>
    </View>
  );
}

function HistoryTab({providerId, palette}) {
  const {jobs, loading, refresh} = useIntegrationJobs('mercadolivre', providerId, {types: Object.keys(JOB_TYPE_KEYS)});
  return (
    <IntegrationJobsPanel
      title={tt('ml_tabs', 'historyTitle')}
      jobs={jobs}
      loading={loading}
      onRefresh={refresh}
      describeType={type => tt('ml_tabs', JOB_TYPE_KEYS[type] || 'jobOther')}
      palette={palette}
    />
  );
}

/** Content of the open tab; importSection is the "Importar produtos" card, kept in the page with its state. */
export function MercadoLivreTabContent({tab, providerId, palette, showError, showSuccess, account, importSection}) {
  const common = {providerId, palette, showError, showSuccess};
  switch (tab) {
    case 'stock':
      return (
        <View style={{gap: 16}}>
          <MercadoLivreInitialStockCard {...common} />
          {importSection}
        </View>
      );
    case 'fees':
      return <MercadoLivreFeesCard {...common} />;
    case 'shipping':
      return <ShippingTab {...common} />;
    case 'automation':
      return <MercadoLivreAutomationCard {...common} />;
    case 'history':
      return <HistoryTab providerId={providerId} palette={palette} />;
    default:
      return <AccountTab account={account} palette={palette} />;
  }
}
