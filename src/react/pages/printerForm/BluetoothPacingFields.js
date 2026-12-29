import React from 'react';
import {Text, TextInput, View} from 'react-native';
import {deviceConfigText} from '@controleonline/ui-common/src/react/utils/deviceConfigTexts';
import {
  DEFAULT_PRINTER_BLUETOOTH_CHUNK_BYTES,
  DEFAULT_PRINTER_BLUETOOTH_DELAY_MS,
} from '@controleonline/ui-common/src/react/utils/printerDevices';

/** Send pacing of a Bluetooth printer (app-community#2382); uses the styles of the hosting screen. */
const BluetoothPacingFields = ({styles, chunkBytes, delayMs, onChangeChunkBytes, onChangeDelayMs}) => (
  <View>
    <View style={styles.inlineFields}>
      {[
        ['bluetoothChunkBytes', chunkBytes, onChangeChunkBytes, DEFAULT_PRINTER_BLUETOOTH_CHUNK_BYTES],
        ['bluetoothChunkDelay', delayMs, onChangeDelayMs, DEFAULT_PRINTER_BLUETOOTH_DELAY_MS],
      ].map(([key, value, onChange, placeholder]) => (
        <View key={key} style={[styles.fieldBlock, styles.inlineField]}>
          <Text style={styles.fieldLabel}>{deviceConfigText('label', key)}</Text>
          <TextInput
            style={styles.input}
            value={value}
            onChangeText={onChange}
            placeholder={placeholder}
            keyboardType="numeric"
          />
        </View>
      ))}
    </View>
    <Text style={styles.sectionDescription}>
      {deviceConfigText('message', 'bluetoothPacingHelp')}
    </Text>
  </View>
);

export default BluetoothPacingFields;
