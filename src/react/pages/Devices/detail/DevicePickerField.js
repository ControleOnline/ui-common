import React, {useState} from 'react';
import {Platform, Text, View} from 'react-native';
import {Picker} from '@react-native-picker/picker';
import Icon from 'react-native-vector-icons/Feather';
import styles from '../../DeviceDetailPage.styles';
import {getDevicePickerFieldColors} from './devicePickerFieldStyles';

const IS_WEB = Platform.OS === 'web';

/**
 * Select of the device detail (ui-common#292). On web the Picker renders a native <select>; its own
 * border, focus outline and arrow are removed (styles.pickerWeb), so the rounded wrapper is the only
 * border and becomes the focus ring (inputFocusBorder + halo). The arrow is a Feather chevron.
 * Android/iOS keep the native Picker look; only the wrapper border follows focus there.
 */
export default function DevicePickerField({
  label,
  themeColors = {},
  mutedColor,
  busyLabel,
  children,
  testID,
  enabled = true,
  onFocus,
  onBlur,
  ...pickerProps
}) {
  const [focused, setFocused] = useState(false);
  const colors = getDevicePickerFieldColors({
    themeColors,
    mutedColor,
    focused,
    isWeb: IS_WEB,
    disabled: !enabled,
  });

  return (
    <View>
      {!!label && <Text style={[styles.pickerLabel, {color: colors.label}]}>{label}</Text>}
      <View style={[styles.pickerWrap, colors.wrap]}>
        <Picker
          testID={testID}
          enabled={enabled}
          style={[styles.picker, IS_WEB ? styles.pickerWeb : null, colors.picker]}
          dropdownIconColor={colors.arrow}
          onFocus={event => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={event => {
            setFocused(false);
            onBlur?.(event);
          }}
          {...pickerProps}>
          {children}
        </Picker>
        {IS_WEB && (
          <View pointerEvents="none" style={styles.pickerChevron}>
            <Icon name="chevron-down" size={18} color={colors.arrow} />
          </View>
        )}
      </View>
      {!enabled && !!busyLabel && (
        <Text style={[styles.pickerBusyText, {color: colors.label}]}>{busyLabel}</Text>
      )}
    </View>
  );
}
