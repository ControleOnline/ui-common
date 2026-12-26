import React from 'react';
import {Text, TextInput, View} from 'react-native';
import styles from '../PrinterDeviceFormPage.styles';

// Manufacturer / model / firmware of the network device form (split for the 500-line limit).
const DeviceHardwareFields = ({fields, placeholderColor}) =>
  fields.map(({label, value, onChange, placeholder}) => (
    <View key={label} style={styles.fieldBlock}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={placeholderColor}
      />
    </View>
  ));

export default DeviceHardwareFields;
