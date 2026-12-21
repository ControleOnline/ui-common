/*
 * Personal notification settings (pessoa fisica), ui-common#243.
 * Opened from the profile ("Notificações"): per type (pedido, chamado,
 * escalação de chamado) the person enables/disables each channel (push,
 * e-mail choosing among the registered e-mails, WhatsApp choosing among
 * the registered numbers), everything on by default, with a test button
 * per type/channel. Layout follows ManagerOrderNotificationsPage.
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
  normalizeNotificationPreferences,
  resolveNotificationPreferences,
} from '@controleonline/ui-common/src/react/utils/notificationPreferences';
import {
  loadDevicePushStatus,
  loadServerNotificationPreferences,
  saveServerNotificationPreferences,
  sendNotificationTest,
} from '@controleonline/ui-common/src/react/utils/notificationTest';
import {isManagerAppType} from '@controleonline/ui-common/src/react/utils/managerOrderNotifications';
import {colors} from '@controleonline/ui-layout/src/styles/colors';
import styles from './NotificationsPage.styles';
import PwaAppSettingsSection from '@controleonline/ui-common/src/react/components/PwaAppSettingsSection';

// "Este aparelho": replaces the profile buttons "Testar notificações" and
// "Configurar notificações de pedidos" (ui-people#57).
const DEVICE_PUSH_STATE_TEXT = {
  registered: 'Este aparelho está registrado para receber push no seu nome.',
  missing:
    'Este aparelho ainda não tem push registrado no seu nome. Permita as ' +
    'notificações do sistema e abra o app de novo.',
  unknown: 'Não foi possível conferir o registro de push deste aparelho.',
  loading: 'Conferindo o registro de push deste aparelho…',
};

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
  const [pushStatus, setPushStatus] = useState({state: 'loading', entries: []});
  const editedRef = useRef(false);
  const canConfigureOrderAlerts = isManagerAppType(app_type);

  const refreshPushStatus = useCallback(async () => {
    setPushStatus({state: 'loading', entries: []});
    setPushStatus(await loadDevicePushStatus(device));
  }, [device]);

  useEffect(() => {
    refreshPushStatus();
  }, [refreshPushStatus]);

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
      }
    },
    [device, preferences, showError, showSuccess, testingKey],
  );

  const renderChoices = (typeKey, field, options, emptyText) => (
    <View style={styles.channelBlock}>
      <Text style={styles.choiceLabel}>
        {field === 'email' ? 'Receber no e-mail' : 'Receber no número'}
      </Text>
      {options.length === 0 ? (
        <Text style={styles.emptyHint}>{emptyText}</Text>
      ) : (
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
      )}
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

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionIconWrap}>
              <Icon name="smartphone" size={20} color={colors.primary} />
            </View>
            <View style={styles.sectionHeaderCopy}>
              <Text style={styles.sectionTitle}>Este aparelho</Text>
              <Text style={styles.sectionDescription}>
                {DEVICE_PUSH_STATE_TEXT[pushStatus.state]}
              </Text>
            </View>
          </View>

          <View style={styles.card}>
            <View style={styles.testRow}>
              <TouchableOpacity
                style={[
                  styles.testButton,
                  Boolean(testingKey) && styles.testButtonDisabled,
                ]}
                onPress={() =>
                  handleTest('ticket', 'push').finally(refreshPushStatus)
                }
                activeOpacity={0.85}
                disabled={Boolean(testingKey)}
                accessibilityLabel="Testar notificação neste aparelho">
                {testingKey === 'ticket:push' ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Icon
                    name="notifications-active"
                    size={16}
                    color={colors.primary}
                  />
                )}
                <Text style={styles.testButtonText}>
                  Testar neste aparelho
                </Text>
              </TouchableOpacity>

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
            </View>
          </View>
        </View>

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
                      Desligado, nenhum canal deste tipo avisa você.
                    </Text>
                  </View>
                  <Switch
                    value={typePreferences.enabled}
                    onValueChange={enabled =>
                      updateType(type.key, {enabled})
                    }
                  />
                </View>

                {NOTIFICATION_CHANNELS.map(channel => (
                  <View key={channel.key} style={styles.channelBlock}>
                    <View style={styles.toggleRow}>
                      <View style={styles.toggleCopy}>
                        <Text style={styles.toggleLabel}>{channel.label}</Text>
                      </View>
                      <Switch
                        value={
                          typePreferences.enabled &&
                          typePreferences.channels[channel.key]
                        }
                        disabled={!typePreferences.enabled}
                        onValueChange={enabled =>
                          updateType(type.key, {
                            channels: {[channel.key]: enabled},
                          })
                        }
                      />
                    </View>
                    {channel.key === 'email' &&
                      typePreferences.channels.email &&
                      renderChoices(
                        type.key,
                        'email',
                        contacts.emails,
                        'Nenhum e-mail cadastrado no seu perfil.',
                      )}
                    {channel.key === 'whatsapp' &&
                      typePreferences.channels.whatsapp &&
                      renderChoices(
                        type.key,
                        'whatsapp',
                        contacts.phones,
                        'Nenhum número cadastrado no seu perfil.',
                      )}
                  </View>
                ))}

                <View style={styles.testRow}>
                  {NOTIFICATION_CHANNELS.map(channel => {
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
            <ActivityIndicator size="small" color={colors.white} />
          ) : (
            <>
              <Icon
                name="save"
                size={18}
                color={colors.white}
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
