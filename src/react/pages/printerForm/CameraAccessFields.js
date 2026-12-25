import React from 'react';
import {Platform, Text, TextInput, View} from 'react-native';
import {Picker} from '@react-native-picker/picker';
import {
  DEFAULT_NETWORK_CAMERA_PROTOCOL,
  NETWORK_CAMERA_PROTOCOL_OPTIONS,
} from '@controleonline/ui-common/src/react/utils/networkCameraDevices';
import styles from '../PrinterDeviceFormPage.styles';

// IP camera access fields of the network device form, split from PrinterDeviceFormPage when the
// printer part moved to the ui-common#285 layout (500-line limit).

const pickerMode = Platform.OS === 'android' ? 'dropdown' : undefined;

export const CameraProtocolField = ({protocol, setProtocol}) => (
  <View style={[styles.fieldBlock, styles.inlineField]}>
    <Text style={styles.fieldLabel}>Protocolo</Text>
    <View style={styles.pickerWrap}>
      <Picker
        selectedValue={protocol || DEFAULT_NETWORK_CAMERA_PROTOCOL}
        mode={pickerMode}
        onValueChange={value => setProtocol(String(value || DEFAULT_NETWORK_CAMERA_PROTOCOL))}>
        {NETWORK_CAMERA_PROTOCOL_OPTIONS.map(option => (
          <Picker.Item key={option.value} label={option.label} value={option.value} />
        ))}
      </Picker>
    </View>
  </View>
);

const CameraAccessFields = ({
  streamPath,
  setStreamPath,
  username,
  setUsername,
  password,
  setPassword,
}) => (
  <>
    <View style={styles.fieldBlock}>
      <Text style={styles.fieldLabel}>Caminho do stream</Text>
      <TextInput
        style={styles.input}
        value={streamPath}
        onChangeText={setStreamPath}
        placeholder="Ex.: /Streaming/Channels/101"
        placeholderTextColor="#94A3B8"
        autoCapitalize="none"
        autoCorrect={false}
      />
    </View>

    <View style={styles.inlineFields}>
      <View style={[styles.fieldBlock, styles.inlineField]}>
        <Text style={styles.fieldLabel}>Usuário</Text>
        <TextInput
          style={styles.input}
          value={username}
          onChangeText={setUsername}
          placeholder="Ex.: admin"
          placeholderTextColor="#94A3B8"
          autoCapitalize="none"
          autoCorrect={false}
        />
      </View>

      <View style={[styles.fieldBlock, styles.inlineField]}>
        <Text style={styles.fieldLabel}>Senha</Text>
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          placeholder="Senha da câmera"
          placeholderTextColor="#94A3B8"
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
        />
      </View>
    </View>
  </>
);

export default CameraAccessFields;
