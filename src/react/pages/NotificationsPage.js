/*
 * Personal notification settings (pessoa fisica), ui-common#243.
 * Opened from the profile ("Notificações"): per type (pedido, chamado,
 * escalação de chamado) the person enables/disables each channel (push,
 * e-mail choosing among the registered e-mails, WhatsApp choosing among
 * the registered numbers), everything on by default, with a test button
 * per type/channel. Layout follows ManagerOrderNotificationsPage.
 * "Este aparelho" (DevicePushSection, ui-common#267) guides this device until
 * push works: Ativar notificações, Abrir ajustes, install steps on iPhone.
 * Design/UX review (app-community#2060): the hint under each type switch follows
 * its state, and a channel with no e-mail/phone in the profile shows off and
 * disabled, without a test button, with an "Adicionar no perfil" link instead.
 */
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialIcons';
import {useStore} from '@store';
import {app_type} from '@appType';
import {useMessage} from '@controleonline/ui-common/src/react/components/MessageService';
import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_TYPES,
  applyNotificationPreferences,
  extractNotificationContacts,
  isNotificationChannelAvailable,
  normalizeNotificationPreferences,
  resolveNotificationPreferences,
} from '@controleonline/ui-common/src/react/utils/notificationPreferences';
import {
  loadServerNotificationPreferences,
  saveServerNotificationPreferences,
  sendNotificationTest,
} from '@controleonline/ui-common/src/react/utils/notificationTest';
import {isManagerAppType} from '@controleonline/ui-common/src/react/utils/managerOrderNotifications';
import {colors} from '@controleonline/ui-layout/src/styles/colors';
import styles, {notificationColors} from './NotificationsPage.styles';
import PwaAppSettingsSection from '@controleonline/ui-common/src/react/components/PwaAppSettingsSection';
import DevicePushSection from '@controleonline/ui-common/src/react/components/DevicePushSection';
import CompanyOrderPushSection from '@controleonline/ui-common/src/react/components/CompanyOrderPushSection';

export default function NotificationsPage({navigation}) {
  const authStore = useStore('auth');
  const deviceStore = useStore('device');
  const {showError, showSuccess} = useMessage() || {};
  const authActions = authStore.actions;
  const {user} = authStore.getters;
  const {item: device} = deviceStore.getters;

  const contacts = useMemo(() => extractNotificationContacts(user), [user]);
  const [preferences, setPreferences] = useState(() =>
    resolveNotificationPreferences(user, contacts),
  );
  const [isSaving, setIsSaving] = useState(false);
  const [testingKey, setTestingKey] = useState('');
  // Bumped after a push test so "Este aparelho" re-reads permission and registration.
  const [pushRefreshKey, setPushRefreshKey] = useState(0);
  const editedRef = useRef(false);
  const canConfigureOrderAlerts = isManagerAppType(app_type);

  // Server copy wins when the backend endpoint exists; local defaults
  // (everything on) apply until then. Never overwrite an edit in progress.
  useEffect(() => {
    let cancelled = false;
    loadServerNotificationPreferences().then(serverPreferences => {
      if (!cancelled && serverPreferences && !editedRef.current) {
        setPreferences(
          normalizeNotificationPreferences(serverPreferences, contacts),
        );
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once on mount
  }, []);

  const updateType = useCallback((typeKey, patch) => {
    editedRef.current = true;
    setPreferences(current =>
      normalizeNotificationPreferences(
        {
          ...current,
          [typeKey]: {
            ...current[typeKey],
            ...patch,
            channels: {
              ...current[typeKey]?.channels,
              ...(patch.channels || {}),
            },
          },
        },
        contacts,
      ),
    );
  }, [contacts]);

  const handleSave = useCallback(async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const normalized = normalizeNotificationPreferences(
        preferences,
        contacts,
      );
      authActions.logIn(
        applyNotificationPreferences(user, normalized, contacts),
      );
      const savedOnServer =
        await saveServerNotificationPreferences(normalized);
      showSuccess?.(
        savedOnServer
          ? 'Notificações atualizadas.'
          : 'Notificações salvas neste aparelho. O servidor ainda não ' +
              'guarda estas preferências.',
      );
    } catch (error) {
      showError?.(
        error?.message || 'Não foi possível salvar as notificações.',
      );
    } finally {
      setIsSaving(false);
    }
  }, [authActions, contacts, isSaving, preferences, showError, showSuccess, user]);

  const handleTest = useCallback(
    async (typeKey, channelKey) => {
      const key = `${typeKey}:${channelKey}`;
      if (testingKey) return;
      setTestingKey(key);
      try {
        const message = await sendNotificationTest({
          type: typeKey,
          channel: channelKey,
          preferences,
          device,
        });
        showSuccess?.(message);
      } catch (error) {
        showError?.(
          error?.message || 'Não foi possível enviar o teste.',
        );
      } finally {
        setTestingKey('');
        if (channelKey === 'push') setPushRefreshKey(key => key + 1);
      }
    },
    [device, preferences, showError, showSuccess, testingKey],
  );

  // Unavailable channels never reach here, so options always has a contact.
  const renderChoices = (typeKey, field, options) => (
    <View style={styles.channelBlock}>
      <Text style={styles.choiceLabel}>
        {field === 'email' ? 'Receber no e-mail' : 'Receber no número'}
      </Text>
      <View style={styles.choiceRow}>
        {options.map(option => {
          const active = preferences[typeKey]?.[field] === option;
          return (
            <TouchableOpacity
              key={option}
              style={[
                styles.choiceChip,
                active && styles.choiceChipActive,
              ]}
              onPress={() => updateType(typeKey, {[field]: option})}
              activeOpacity={0.85}>
              <Text
                style={[
                  styles.choiceChipText,
                  active && styles.choiceChipTextActive,
                ]}>
                {option}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );

  // Empty state, not an error: neutral text plus the way out to the profile.
  const renderMissingContact = channelKey => (
    <View style={styles.emptyRow}>
      <Text style={styles.emptyHint}>
        {channelKey === 'email'
          ? 'Nenhum e-mail no perfil.'
          : 'Nenhum telefone no perfil.'}
      </Text>
      <TouchableOpacity
        onPress={() => navigation?.navigate?.('ProfilePage')}
        activeOpacity={0.85}
        accessibilityRole="link"
        accessibilityLabel={`Adicionar ${
          channelKey === 'email' ? 'e-mail' : 'telefone'
        } no perfil`}>
        <Text style={styles.emptyLink}>Adicionar no perfil</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}>
        <View style={styles.heroCard}>
          <Text style={styles.heroEyebrow}>MEU PERFIL</Text>
          <Text style={styles.heroTitle}>Notificações</Text>
          <Text style={styles.heroDescription}>
            Escolha o que você recebe e por onde. Tudo vem ligado; desligue
            só o que não quiser. Use os botões de teste para conferir cada
            tipo e canal.
          </Text>
        </View>

        <PwaAppSettingsSection styles={styles} colors={colors} />

        {/* "Este aparelho": replaces the profile buttons "Testar notificações" and
            "Configurar notificações de pedidos" (ui-people#57). */}
        <DevicePushSection
          device={device}
          styles={styles}
          colors={colors}
          refreshKey={pushRefreshKey}
          testing={testingKey === 'ticket:push'}
          testDisabled={Boolean(testingKey)}
          onTest={() => handleTest('ticket', 'push')}>
          {canConfigureOrderAlerts && (
            <TouchableOpacity
              style={styles.testButton}
              onPress={() =>
                navigation?.navigate?.('ManagerOrderNotificationsPage')
              }
              activeOpacity={0.85}
              accessibilityLabel="Som e alertas de pedidos neste aparelho">
              <Icon name="volume-up" size={16} color={colors.primary} />
              <Text style={styles.testButtonText}>
                Som e alertas de pedidos
              </Text>
            </TouchableOpacity>
          )}
        </DevicePushSection>

        {canConfigureOrderAlerts && <CompanyOrderPushSection styles={styles} />}

        {NOTIFICATION_TYPES.map(type => {
          const typePreferences = preferences[type.key];
          return (
            <View key={type.key} style={styles.section}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionIconWrap}>
                  <Icon name={type.icon} size={20} color={colors.primary} />
                </View>
                <View style={styles.sectionHeaderCopy}>
                  <Text style={styles.sectionTitle}>{type.label}</Text>
                  <Text style={styles.sectionDescription}>
                    {type.description}
                  </Text>
                </View>
              </View>

              <View style={styles.card}>
                <View style={styles.toggleRow}>
                  <View style={styles.toggleCopy}>
                    <Text style={styles.toggleLabel}>
                      Receber notificações de {type.label.toLowerCase()}
                    </Text>
                    <Text style={styles.toggleHint}>
                      {typePreferences.enabled
                        ? type.description
                        : 'Desligado. Você não recebe estes avisos.'}
                    </Text>
                  </View>
                  <Switch
                    value={typePreferences.enabled}
                    onValueChange={enabled =>
                      updateType(type.key, {enabled})
                    }
                  />
                </View>

                {NOTIFICATION_CHANNELS.map(channel => {
                  const available = isNotificationChannelAvailable(
                    channel.key,
                    contacts,
                  );
                  const on =
                    available &&
                    typePreferences.enabled &&
                    typePreferences.channels[channel.key];
                  return (
                    <View key={channel.key} style={styles.channelBlock}>
                      <View style={styles.toggleRow}>
                        <View style={styles.toggleCopy}>
                          <Text style={styles.toggleLabel}>{channel.label}</Text>
                        </View>
                        <Switch
                          value={Boolean(on)}
                          disabled={!available || !typePreferences.enabled}
                          onValueChange={enabled =>
                            updateType(type.key, {
                              channels: {[channel.key]: enabled},
                            })
                          }
                        />
                      </View>
                      {!available && renderMissingContact(channel.key)}
                      {on &&
                        channel.key === 'email' &&
                        renderChoices(type.key, 'email', contacts.emails)}
                      {on &&
                        channel.key === 'whatsapp' &&
                        renderChoices(type.key, 'whatsapp', contacts.phones)}
                    </View>
                  );
                })}

                <View style={styles.testRow}>
                  {NOTIFICATION_CHANNELS.filter(channel =>
                    isNotificationChannelAvailable(channel.key, contacts),
                  ).map(channel => {
                    const key = `${type.key}:${channel.key}`;
                    const testing = testingKey === key;
                    return (
                      <TouchableOpacity
                        key={channel.key}
                        style={[
                          styles.testButton,
                          Boolean(testingKey) && styles.testButtonDisabled,
                        ]}
                        onPress={() => handleTest(type.key, channel.key)}
                        activeOpacity={0.85}
                        disabled={Boolean(testingKey)}
                        accessibilityLabel={`Testar ${type.label} por ${channel.label}`}>
                        {testing ? (
                          <ActivityIndicator
                            size="small"
                            color={colors.primary}
                          />
                        ) : (
                          <Icon
                            name={channel.icon}
                            size={16}
                            color={colors.primary}
                          />
                        )}
                        <Text style={styles.testButtonText}>
                          Testar {channel.key === 'push' ? 'push' : channel.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </View>
          );
        })}

        <TouchableOpacity
          style={[styles.saveButton, isSaving && styles.saveButtonDisabled]}
          onPress={handleSave}
          activeOpacity={0.85}
          disabled={isSaving}>
          {isSaving ? (
            <ActivityIndicator size="small" color={notificationColors.saveText} />
          ) : (
            <>
              <Icon
                name="save"
                size={18}
                color={notificationColors.saveText}
                style={styles.saveIcon}
              />
              <Text style={styles.saveButtonText}>Salvar configuração</Text>
            </>
          )}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}
