import React from 'react';
import {Text, TextInput, View} from 'react-native';
import {deviceConfigText} from '@controleonline/ui-common/src/react/utils/deviceConfigTexts';
import {
  DEFAULT_NETWORK_CAMERA_MANUFACTURER,
  DEFAULT_NETWORK_CAMERA_MODEL,
  DEFAULT_NETWORK_CAMERA_PORT,
} from '@controleonline/ui-common/src/react/utils/networkCameraDevices';
import {
  DEFAULT_NETWORK_PRINTER_COLUMNS,
  DEFAULT_NETWORK_PRINTER_MANUFACTURER,
  DEFAULT_NETWORK_PRINTER_MODEL,
  DEFAULT_NETWORK_PRINTER_PORT,
} from '@controleonline/ui-common/src/react/utils/printerDevices';
import DeviceHardwareFields from './DeviceHardwareFields';
import CameraAccessFields, {CameraProtocolField} from './CameraAccessFields';
import styles from '../PrinterDeviceFormPage.styles';

// "Configuração inicial" / "Acesso da câmera" section of the network device form, split from
// PrinterDeviceFormPage to keep it under the 500-line limit (ui-common#285). Labels come from the
// "configs" translation store and the placeholder color from the theme palette.
const NetworkSetupSection = ({isIpCamera, attachedTransport, values, setters, placeholderColor}) => (
  <View style={styles.sectionCard}>
    <Text style={styles.sectionTitle}>
      {deviceConfigText('title', isIpCamera ? 'cameraAccess' : 'initialSetup')}
    </Text>

    <View style={styles.inlineFields}>
      {/* Porta TCP only applies to network printers (ui-common#285). */}
      {isIpCamera || !attachedTransport ? (
        <View style={[styles.fieldBlock, styles.inlineField]}>
          <Text style={styles.fieldLabel}>
            {deviceConfigText('label', isIpCamera ? 'port' : 'tcpPort')}
          </Text>
          <TextInput
            style={styles.input}
            value={values.port}
            onChangeText={setters.setPort}
            placeholder={isIpCamera ? DEFAULT_NETWORK_CAMERA_PORT : DEFAULT_NETWORK_PRINTER_PORT}
            placeholderTextColor={placeholderColor}
            keyboardType="numeric"
          />
        </View>
      ) : null}

      {isIpCamera ? (
        <CameraProtocolField protocol={values.protocol} setProtocol={setters.setProtocol} />
      ) : (
        <View style={[styles.fieldBlock, styles.inlineField]}>
          <Text style={styles.fieldLabel}>{deviceConfigText('label', 'columns')}</Text>
          <TextInput
            style={styles.input}
            value={values.columns}
            onChangeText={setters.setColumns}
            placeholder={DEFAULT_NETWORK_PRINTER_COLUMNS}
            placeholderTextColor={placeholderColor}
            keyboardType="numeric"
          />
        </View>
      )}
    </View>

    {isIpCamera && (
      <CameraAccessFields
        streamPath={values.streamPath}
        setStreamPath={setters.setStreamPath}
        username={values.username}
        setUsername={setters.setUsername}
        password={values.password}
        setPassword={setters.setPassword}
        placeholderColor={placeholderColor}
      />
    )}

    <DeviceHardwareFields
      placeholderColor={placeholderColor}
      fields={[
        {
          label: deviceConfigText('label', 'manufacturer'),
          value: values.manufacturer,
          onChange: setters.setManufacturer,
          placeholder: isIpCamera
            ? DEFAULT_NETWORK_CAMERA_MANUFACTURER
            : DEFAULT_NETWORK_PRINTER_MANUFACTURER,
        },
        {
          label: deviceConfigText('label', 'model'),
          value: values.model,
          onChange: setters.setModel,
          placeholder: isIpCamera ? DEFAULT_NETWORK_CAMERA_MODEL : DEFAULT_NETWORK_PRINTER_MODEL,
        },
        {
          label: deviceConfigText('label', 'firmwareVersion'),
          value: values.version,
          onChange: setters.setVersion,
          placeholder: deviceConfigText('placeholder', 'firmwareExample'),
        },
      ]}
    />
  </View>
);

export default NetworkSetupSection;
