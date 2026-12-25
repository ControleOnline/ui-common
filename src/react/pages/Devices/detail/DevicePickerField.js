import React, {useState} from 'react';
import {Text, View} from 'react-native';
import {Picker} from '@react-native-picker/picker';
import styles from '../../DeviceDetailPage.styles';

/**
 * Select of the device detail (ui-common#292): the wrapper keeps the only rounded border and turns
 * it into the focus ring (primary/buttonFocusBorder token), since the web <select> draws no border
 * or outline of its own anymore (styles.picker). Label and arrow use the muted text colour of the
 * theme (ui-ppc#116): `mutedColor` (brandColors.textSecondary) or the raw theme tokens.
 */
export default function DevicePickerField({
  label,
  themeColors = {},
  mutedColor,
  children,
  testID,
  ...pickerProps
}) {
  const [focused, setFocused] = useState(false);
  const focusColor = themeColors.buttonFocusBorder || themeColors.primary;
  const labelColor = mutedColor || themeColors.textSecondary || themeColors.textMuted;
  return (
    <View>
      {!!label && <Text style={[styles.pickerLabel, labelColor ? {color: labelColor} : null]}>{label}</Text>}
      <View
        style={[
          styles.pickerWrap,
          focused && focusColor ? {borderColor: focusColor, borderWidth: 2} : null,
        ]}>
        <Picker
          testID={testID}
          style={styles.picker}
          dropdownIconColor={labelColor}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          {...pickerProps}>
          {children}
        </Picker>
      </View>
    </View>
  );
}
