import React, {useState} from 'react';
import {Text, View} from 'react-native';
import {Picker} from '@react-native-picker/picker';
import styles from '../../DeviceDetailPage.styles';

/**
 * Select of the device detail (ui-common#292): the wrapper keeps the only rounded border and turns
 * it into the focus ring (primary/buttonFocusBorder token), since the web <select> draws no border
 * or outline of its own anymore (styles.picker).
 */
export default function DevicePickerField({
  label,
  themeColors = {},
  children,
  testID,
  ...pickerProps
}) {
  const [focused, setFocused] = useState(false);
  const focusColor = themeColors.buttonFocusBorder || themeColors.primary;
  return (
    <View>
      {!!label && <Text style={styles.pickerLabel}>{label}</Text>}
      <View
        style={[
          styles.pickerWrap,
          focused && focusColor ? {borderColor: focusColor, borderWidth: 2} : null,
        ]}>
        <Picker
          testID={testID}
          style={styles.picker}
          dropdownIconColor="#64748B"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          {...pickerProps}>
          {children}
        </Picker>
      </View>
    </View>
  );
}
