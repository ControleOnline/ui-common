import React, {useCallback, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useFocusEffect, useNavigation, useRoute} from '@react-navigation/native';
import {Picker} from '@react-native-picker/picker';
import Icon from 'react-native-vector-icons/Feather';
import {useStore} from '@store';
import StateStore from '@controleonline/ui-common/src/react/components/StateStore';
import {resolveThemePalette, withOpacity} from '@controleonline/ui-layout/src/styles/branding';
import {colors} from '@controleonline/ui-layout/src/styles/colors';
import {getNetworkDeviceProfile} from '@controleonline/ui-common/src/react/utils/networkDeviceProfiles';
import {
  buildNetworkCameraConfigs,
  buildNetworkCameraMetadata,
  DEFAULT_NETWORK_CAMERA_MANUFACTURER,
  DEFAULT_NETWORK_CAMERA_MODEL,
  DEFAULT_NETWORK_CAMERA_PORT,
  DEFAULT_NETWORK_CAMERA_PROTOCOL,
  NETWORK_CAMERA_PROTOCOL_OPTIONS,
} from '@controleonline/ui-common/src/react/utils/networkCameraDevices';
import {
  isThermalPrinterRuntimeSupported,
  listBluetoothPrinters,
  listUsbPrinters,
} from '@controleonline/ui-common/src/react/services/ThermalPrinterService';
import {
  buildNetworkPrinterMetadata,
  DEFAULT_NETWORK_PRINTER_COLUMNS,
  isDeviceAttachedTransport,
  normalizePrinterTransport,
  PRINTER_TRANSPORT_BLUETOOTH,
  PRINTER_TRANSPORT_OPTIONS,
  DEFAULT_NETWORK_PRINTER_MANUFACTURER,
  DEFAULT_NETWORK_PRINTER_MODEL,
  DEFAULT_NETWORK_PRINTER_PORT,
  DEFAULT_NETWORK_PRINTER_TRANSPORT,
  IP_CAMERA_DEVICE_TYPE,
  getPrinterManagerDeviceOptions,
  resolveRuntimeDevice,
  NETWORK_PRINTER_COLUMNS_CONFIG_KEY,
  NETWORK_PRINTER_MANAGER_DEVICE_CONFIG_KEY,
  NETWORK_PRINTER_PORT_CONFIG_KEY,
  NETWORK_PRINTER_TRANSPORT_CONFIG_KEY,
  normalizePrinterColumns,
  normalizePrinterHost,
  normalizePrinterPort,
  PRINT_DEVICE_TYPE,
} from '@controleonline/ui-common/src/react/utils/printerDevices';
import styles from './PrinterDeviceFormPage.styles';

const PrinterDeviceFormPage = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const normalizedDeviceType =
    String(route.params?.deviceType || '').trim().toUpperCase() ||
    PRINT_DEVICE_TYPE;
  const isIpCamera = normalizedDeviceType === IP_CAMERA_DEVICE_TYPE;
  const deviceProfile = useMemo(
    () => getNetworkDeviceProfile(normalizedDeviceType),
    [normalizedDeviceType],
  );

  const peopleStore = useStore('people');
  const deviceStore = useStore('device');
  const deviceConfigStore = useStore('device_config');
  const themeStore = useStore('theme');

  const {currentCompany} = peopleStore.getters;
  const {items: companyDeviceConfigs = [], isLoading: isLoadingDeviceConfigs} =
    deviceConfigStore.getters;
  const {colors: themeColors} = themeStore.getters;
  // The device running the app (e.g. the Gestor tablet), offered as "Este aparelho" (ui-common#285).
  const {item: runtimeDevice} = deviceStore.getters;
  const {item: runtimeDeviceConfig} = deviceConfigStore.getters;
  const currentDevice = useMemo(
    () => resolveRuntimeDevice({runtimeDeviceConfig, runtimeDevice}),
    [runtimeDevice, runtimeDeviceConfig],
  );

  const brandColors = useMemo(
    () =>
      resolveThemePalette(
        {...themeColors, ...(currentCompany?.theme?.colors || {})},
        colors,
      ),
    [themeColors, currentCompany?.id],
  );

  const [alias, setAlias] = useState('');
  const [host, setHost] = useState('');
  const [port, setPort] = useState(
    isIpCamera ? DEFAULT_NETWORK_CAMERA_PORT : DEFAULT_NETWORK_PRINTER_PORT,
  );
  const [columns, setColumns] = useState(DEFAULT_NETWORK_PRINTER_COLUMNS);
  const [manufacturer, setManufacturer] = useState(
    isIpCamera
      ? DEFAULT_NETWORK_CAMERA_MANUFACTURER
      : DEFAULT_NETWORK_PRINTER_MANUFACTURER,
  );
  const [model, setModel] = useState(
    isIpCamera ? DEFAULT_NETWORK_CAMERA_MODEL : DEFAULT_NETWORK_PRINTER_MODEL,
  );
  const [version, setVersion] = useState('');
  const [protocol, setProtocol] = useState(DEFAULT_NETWORK_CAMERA_PROTOCOL);
  const [streamPath, setStreamPath] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [managerDeviceId, setManagerDeviceId] = useState('');
  const [saving, setSaving] = useState(false);
  const [transport, setTransport] = useState(DEFAULT_NETWORK_PRINTER_TRANSPORT);
  const [foundPrinters, setFoundPrinters] = useState([]);
  const [searching, setSearching] = useState(false);
  const attachedTransport = !isIpCamera && isDeviceAttachedTransport(transport);

  // Lists the paired Bluetooth / plugged USB printers of THIS device (the tablet being set up).
  const searchAttachedPrinters = useCallback(async () => {
    setSearching(true);
    try {
      const found =
        transport === PRINTER_TRANSPORT_BLUETOOTH
          ? await listBluetoothPrinters()
          : await listUsbPrinters();
      setFoundPrinters(Array.isArray(found) ? found : []);
      if (!found?.length) {
        Alert.alert(
          'Nenhuma impressora',
          transport === PRINTER_TRANSPORT_BLUETOOTH
            ? 'Pareie a impressora nas configuracoes de Bluetooth do Android e tente de novo.'
            : 'Conecte a impressora na porta USB (OTG) do tablet e tente de novo.',
        );
      }
    } catch (error) {
      Alert.alert('Impressora do tablet', error?.message || 'Falha na busca.');
    } finally {
      setSearching(false);
    }
  }, [transport]);

  const pickerMode = Platform.OS === 'android' ? 'dropdown' : undefined;

  const managerDeviceOptions = useMemo(
    () =>
      getPrinterManagerDeviceOptions({
        deviceConfigs: companyDeviceConfigs,
        companyId: currentCompany?.id,
        currentDevice,
      }),
    [companyDeviceConfigs, currentCompany?.id, currentDevice],
  );

  useFocusEffect(
    useCallback(() => {
      if (!currentCompany?.id) {
        return;
      }

      deviceConfigStore.actions
        .getItems({people: `/people/${currentCompany.id}`})
        .catch(() => {});
    }, [currentCompany?.id, deviceConfigStore.actions]),
  );

  const handleSave = useCallback(async () => {
    if (!currentCompany?.id) {
      Alert.alert(
        'Empresa não selecionada',
        deviceProfile.companyMissingMessage,
      );
      return;
    }

    const normalizedHost = normalizePrinterHost(host);
    if (!normalizedHost) {
      Alert.alert(
        deviceProfile.hostAlertTitle,
        deviceProfile.hostMissingMessage,
      );
      return;
    }

    if (!managerDeviceId) {
      Alert.alert(
        'Aparelho responsável',
        deviceProfile.managerMissingMessage,
      );
      return;
    }

    const normalizedAlias =
      String(alias || '').trim() ||
      [manufacturer, model].map(item => String(item || '').trim()).filter(Boolean).join(' ') ||
      normalizedHost;
    const metadata = isIpCamera
      ? buildNetworkCameraMetadata({
          host: normalizedHost,
          manufacturer,
          model,
          version,
        })
      : buildNetworkPrinterMetadata({
          host: normalizedHost,
          manufacturer,
          model,
          version,
          transport: normalizePrinterTransport(transport),
        });

    setSaving(true);

    try {
      // "Este aparelho" without a device_config yet (Gestor tablet, ui-common#285): register it in
      // the company first, so the spool and the printer lists can find the responsible device.
      const managerOption = managerDeviceOptions.find(
        option => option.deviceId === managerDeviceId,
      );
      if (managerOption?.needsDeviceConfig) {
        await deviceConfigStore.actions.addDeviceConfigs({
          device: managerOption.deviceId,
          people: `/people/${currentCompany.id}`,
          type: managerOption.deviceType,
          configs: JSON.stringify({}),
        });
      }

      const savedDevice = await deviceStore.actions.save({
        alias: normalizedAlias,
        device: normalizedHost,
        metadata,
      });

      const configs = isIpCamera
        ? buildNetworkCameraConfigs({
            managerDeviceId,
            port,
            protocol,
            streamPath,
            username,
            password,
          })
        : {
            [NETWORK_PRINTER_MANAGER_DEVICE_CONFIG_KEY]: managerDeviceId,
            [NETWORK_PRINTER_PORT_CONFIG_KEY]: normalizePrinterPort(port),
            [NETWORK_PRINTER_COLUMNS_CONFIG_KEY]:
              normalizePrinterColumns(columns),
            [NETWORK_PRINTER_TRANSPORT_CONFIG_KEY]:
              normalizePrinterTransport(transport),
          };

      const savedDeviceConfig = await deviceConfigStore.actions.addDeviceConfigs({
        device: savedDevice?.device || normalizedHost,
        people: `/people/${currentCompany.id}`,
        type: normalizedDeviceType,
        configs: JSON.stringify(configs),
      });

      navigation.replace(deviceProfile.detailRouteName, {
        dcId: savedDeviceConfig?.id,
        deviceId: savedDevice?.id,
        deviceString: savedDevice?.device || normalizedHost,
        deviceType: normalizedDeviceType,
        alias: savedDevice?.alias || normalizedAlias,
        configs,
        metadata: savedDevice?.metadata || metadata,
      });
    } catch (error) {
      const message =
        error?.response?.data?.['hydra:description'] ||
        error?.response?.data?.message ||
        error?.message ||
        deviceProfile.registerErrorMessage;

      Alert.alert(deviceProfile.registerErrorTitle, message);
    } finally {
      setSaving(false);
    }
  }, [
    alias,
    columns,
    currentCompany?.id,
    deviceConfigStore.actions,
    deviceStore.actions,
    host,
    managerDeviceId,
    managerDeviceOptions,
    manufacturer,
    model,
    navigation,
    normalizedDeviceType,
    isIpCamera,
    password,
    port,
    protocol,
    version,
    transport,
    streamPath,
    username,
    deviceProfile,
  ]);

  return (
    <SafeAreaView
      style={[styles.container, {backgroundColor: brandColors.background}]}>
      <StateStore stores={['device', 'device_config', 'people']} />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}>
        <View style={styles.heroCard}>
          <View
            style={[
              styles.heroIcon,
              {backgroundColor: withOpacity(brandColors.primary, 0.12)},
            ]}>
            <Icon name={deviceProfile.icon} size={20} color={brandColors.primary} />
          </View>
          <View style={styles.heroCopy}>
            <Text style={styles.heroTitle}>{deviceProfile.heroTitle}</Text>
            <Text style={styles.heroText}>
              {deviceProfile.heroText}
            </Text>
          </View>
        </View>

        <View style={styles.noticeCard}>
          <Icon name="info" size={14} color="#B45309" />
          <Text style={styles.noticeText}>
            A descoberta automatica na rede ainda nao esta disponivel nesta
            tela. O cadastro inicial e manual.
          </Text>
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Identificação</Text>

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Nome exibido</Text>
            <TextInput
              style={styles.input}
              value={alias}
              onChangeText={setAlias}
              placeholder={deviceProfile.aliasPlaceholder}
              placeholderTextColor="#94A3B8"
            />
          </View>

          {!isIpCamera && (
            <View style={styles.fieldBlock}>
              <Text style={styles.fieldLabel}>Como a impressora está ligada</Text>
              <View style={styles.pickerWrap}>
                <Picker
                  selectedValue={normalizePrinterTransport(transport)}
                  mode={pickerMode}
                  onValueChange={value => {
                    setTransport(normalizePrinterTransport(value));
                    setFoundPrinters([]);
                  }}>
                  {PRINTER_TRANSPORT_OPTIONS.map(option => (
                    <Picker.Item
                      key={option.value}
                      label={option.label}
                      value={option.value}
                    />
                  ))}
                </Picker>
              </View>
            </View>
          )}

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>
              {attachedTransport
                ? 'Endereço Bluetooth (MAC) ou USB (vendorId:productId)'
                : 'IP ou hostname'}
            </Text>
            <TextInput
              style={styles.input}
              value={host}
              onChangeText={setHost}
              placeholder={
                attachedTransport ? 'AA:BB:CC:DD:EE:FF' : '192.168.0.120'
              }
              placeholderTextColor="#94A3B8"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          {attachedTransport && isThermalPrinterRuntimeSupported ? (
            <View style={styles.fieldBlock}>
              <TouchableOpacity
                style={[styles.primaryButton, {backgroundColor: brandColors.primary}]}
                activeOpacity={0.85}
                disabled={searching}
                onPress={searchAttachedPrinters}>
                {searching ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.primaryButtonText}>
                    Buscar impressoras neste aparelho
                  </Text>
                )}
              </TouchableOpacity>
              {foundPrinters.map(found => (
                <TouchableOpacity
                  key={found.address}
                  onPress={() => {
                    setHost(found.address);
                    if (!alias) {
                      setAlias(found.name || found.address);
                    }
                  }}>
                  <Text style={styles.fieldLabel}>
                    {`${found.name || 'Impressora'} (${found.address})`}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Aparelho responsável</Text>
          <Text style={styles.sectionDescription}>
            {deviceProfile.managerSectionDescription}
          </Text>

          {isLoadingDeviceConfigs ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator size="small" color={brandColors.primary} />
              <Text style={styles.loadingText}>Carregando aparelhos da empresa...</Text>
            </View>
          ) : (
            <View style={styles.pickerWrap}>
              <Picker
                selectedValue={managerDeviceId || ''}
                mode={pickerMode}
                onValueChange={value => setManagerDeviceId(String(value || '').trim())}>
                <Picker.Item
                  label="Selecione o aparelho responsável"
                  value=""
                />
                {managerDeviceOptions.map(option => (
                  <Picker.Item
                    key={option.deviceId}
                    label={option.label}
                    value={option.deviceId}
                  />
                ))}
              </Picker>
            </View>
          )}
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>
            {isIpCamera ? 'Acesso da câmera' : 'Configuração inicial'}
          </Text>

          <View style={styles.inlineFields}>
            <View style={[styles.fieldBlock, styles.inlineField]}>
              <Text style={styles.fieldLabel}>
                {isIpCamera ? 'Porta' : 'Porta TCP'}
              </Text>
              <TextInput
                style={styles.input}
                value={port}
                onChangeText={setPort}
                placeholder={
                  isIpCamera
                    ? DEFAULT_NETWORK_CAMERA_PORT
                    : DEFAULT_NETWORK_PRINTER_PORT
                }
                placeholderTextColor="#94A3B8"
                keyboardType="numeric"
              />
            </View>

            {isIpCamera ? (
              <View style={[styles.fieldBlock, styles.inlineField]}>
                <Text style={styles.fieldLabel}>Protocolo</Text>
                <View style={styles.pickerWrap}>
                  <Picker
                    selectedValue={protocol || DEFAULT_NETWORK_CAMERA_PROTOCOL}
                    mode={pickerMode}
                    onValueChange={value =>
                      setProtocol(String(value || DEFAULT_NETWORK_CAMERA_PROTOCOL))
                    }>
                    {NETWORK_CAMERA_PROTOCOL_OPTIONS.map(option => (
                      <Picker.Item
                        key={option.value}
                        label={option.label}
                        value={option.value}
                      />
                    ))}
                  </Picker>
                </View>
              </View>
            ) : (
              <View style={[styles.fieldBlock, styles.inlineField]}>
                <Text style={styles.fieldLabel}>Colunas</Text>
                <TextInput
                  style={styles.input}
                  value={columns}
                  onChangeText={setColumns}
                  placeholder={DEFAULT_NETWORK_PRINTER_COLUMNS}
                  placeholderTextColor="#94A3B8"
                  keyboardType="numeric"
                />
              </View>
            )}
          </View>

          {isIpCamera && (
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
                    placeholder="Senha da camera"
                    placeholderTextColor="#94A3B8"
                    autoCapitalize="none"
                    autoCorrect={false}
                    secureTextEntry
                  />
                </View>
              </View>
            </>
          )}

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Fabricante</Text>
            <TextInput
              style={styles.input}
              value={manufacturer}
              onChangeText={setManufacturer}
              placeholder={
                isIpCamera
                  ? DEFAULT_NETWORK_CAMERA_MANUFACTURER
                  : DEFAULT_NETWORK_PRINTER_MANUFACTURER
              }
              placeholderTextColor="#94A3B8"
            />
          </View>

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Modelo</Text>
            <TextInput
              style={styles.input}
              value={model}
              onChangeText={setModel}
              placeholder={
                isIpCamera
                  ? DEFAULT_NETWORK_CAMERA_MODEL
                  : DEFAULT_NETWORK_PRINTER_MODEL
              }
              placeholderTextColor="#94A3B8"
            />
          </View>

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Versão/Firmware</Text>
            <TextInput
              style={styles.input}
              value={version}
              onChangeText={setVersion}
              placeholder="Ex.: 1.0.0"
              placeholderTextColor="#94A3B8"
            />
          </View>

          {!isIpCamera && (
            <View style={styles.transportRow}>
              <Icon name={attachedTransport ? 'bluetooth' : 'wifi'} size={14} color="#0F172A" />
              <Text style={styles.transportText}>
                {attachedTransport
                  ? 'O tablet responsável recebe o trabalho pelo WebSocket e imprime na impressora ligada a ele.'
                  : `Transporte previsto: TCP RAW (${DEFAULT_NETWORK_PRINTER_PORT})`}
              </Text>
            </View>
          )}
        </View>

        <TouchableOpacity
          style={[
            styles.primaryButton,
            {backgroundColor: brandColors.primary},
            saving && styles.primaryButtonDisabled,
          ]}
          activeOpacity={0.85}
          disabled={saving}
          onPress={handleSave}>
          {saving ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <>
              <Icon name="save" size={15} color="#fff" />
              <Text style={styles.primaryButtonText}>
                {deviceProfile.createButtonLabel}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

export default PrinterDeviceFormPage;
