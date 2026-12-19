/*
 * Profile entry of ui-common#243, rendered by the ProfilePage
 * (ui-people/src/react/pages/Profile.js): a single "Notificações" button
 * that opens NotificationsPage. The test of this very device and the order
 * sound settings live inside that screen ("Este aparelho"), so the profile
 * no longer shows three notification buttons (ui-people#57).
 * Styles can be injected so the button matches the profile's own buttons.
 */
import React from 'react';
import {StyleSheet, Text, TouchableOpacity} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import {colors} from '@controleonline/ui-layout/src/styles/colors';

// Plain PT-BR like NotificationsPage: global.t returns the formatted key
// ("Notifications") when the bucket lacks it, never this fallback.
const NOTIFICATIONS_LABEL = 'Notificações';

export default function ProfileNotificationActions({
  navigation,
  buttonStyle,
  buttonTextStyle,
  iconColor,
}) {
  const label = NOTIFICATIONS_LABEL;

  return (
    <TouchableOpacity
      style={[styles.button, buttonStyle]}
      onPress={() => navigation?.navigate?.('NotificationsPage')}
      activeOpacity={0.85}
      accessibilityLabel={label}>
      <Icon
        name="notifications-active"
        size={20}
        color={iconColor || colors.white}
        style={styles.icon}
      />
      <Text style={[styles.buttonText, buttonTextStyle]}>{label}</Text>
    </TouchableOpacity>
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
  icon: {
    marginRight: 8,
  },
  buttonText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: '800',
  },
});
