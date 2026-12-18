/*
 * Profile entries of ui-common#243, rendered by the ProfilePage
 * (ui-people/src/react/pages/Profile.js):
 * - "Testar notificações": this very device receives a test push;
 * - "Notificações": opens NotificationsPage (types/channels of the person).
 * Styles can be injected so the buttons match the profile's own buttons.
 */
import React, {useCallback, useState} from 'react';
import {ActivityIndicator, StyleSheet, Text, TouchableOpacity} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import {useStore} from '@store';
import {useMessage} from '@controleonline/ui-common/src/react/components/MessageService';
import {resolveNotificationPreferences} from '@controleonline/ui-common/src/react/utils/notificationPreferences';
import {sendNotificationTest} from '@controleonline/ui-common/src/react/utils/notificationTest';
import {colors} from '@controleonline/ui-layout/src/styles/colors';

export default function ProfileNotificationActions({
  navigation,
  buttonStyle,
  buttonTextStyle,
  iconColor,
}) {
  const authStore = useStore('auth');
  const deviceStore = useStore('device');
  const {showError, showSuccess} = useMessage() || {};
  const {user} = authStore.getters;
  const {item: device} = deviceStore.getters;
  const [isTesting, setIsTesting] = useState(false);

  const handleTest = useCallback(async () => {
    if (isTesting) return;
    setIsTesting(true);
    try {
      const message = await sendNotificationTest({
        type: 'ticket',
        channel: 'push',
        preferences: resolveNotificationPreferences(user),
        device,
      });
      showSuccess?.(message);
    } catch (error) {
      showError?.(
        error?.message || 'Não foi possível testar as notificações.',
      );
    } finally {
      setIsTesting(false);
    }
  }, [device, isTesting, showError, showSuccess, user]);

  const resolvedIconColor = iconColor || colors.white;

  return (
    <>
      <TouchableOpacity
        style={[styles.button, buttonStyle, isTesting && styles.buttonDisabled]}
        onPress={handleTest}
        activeOpacity={0.85}
        disabled={isTesting}
        accessibilityLabel="Testar notificações">
        {isTesting ? (
          <ActivityIndicator size="small" color={resolvedIconColor} />
        ) : (
          <>
            <Icon
              name="notifications-active"
              size={20}
              color={resolvedIconColor}
              style={styles.icon}
            />
            <Text style={[styles.buttonText, buttonTextStyle]}>
              Testar notificações
            </Text>
          </>
        )}
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.button, buttonStyle]}
        onPress={() => navigation?.navigate?.('NotificationsPage')}
        activeOpacity={0.85}
        accessibilityLabel="Notificações">
        <Icon
          name="tune"
          size={20}
          color={resolvedIconColor}
          style={styles.icon}
        />
        <Text style={[styles.buttonText, buttonTextStyle]}>Notificações</Text>
      </TouchableOpacity>
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    backgroundColor: colors.primary,
    borderRadius: 16,
    paddingVertical: 15,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    marginTop: 12,
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  icon: {
    marginRight: 8,
  },
  buttonText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: '800',
  },
});
