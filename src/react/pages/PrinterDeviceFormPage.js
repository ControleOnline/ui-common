import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useFocusEffect, useNavigation, useRoute} from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Feather';
import {useStore} from '@store';
import StateStore from '@controleonline/ui-common/src/react/components/StateStore';
import {resolveThemePalette} from '@controleonline/ui-layout/src/styles/branding';
import {colors} from '@controleonline/ui-layout/src/styles/colors';
import {getNetworkDeviceProfile} from '@controleonline/ui-common/src/react/utils/networkDeviceProfiles';
import {getOnButtonColor} from '@controleonline/ui-common/src/react/utils/readableColor';
import {deviceConfigText} from '@controleonline/ui-common/src/react/utils/deviceConfigTexts';
import {
  DEFAULT_NETWORK_CAMERA_MANUFACTURER,
  DEFAULT_NETWORK_CAMERA_MODEL,
  DEFAULT_NETWORK_CAMERA_PORT,
  DEFAULT_NETWORK_CAMERA_PROTOCOL,
} from '@controleonline/ui-common/src/react/utils/networkCameraDevices';
import {
  isThermalPrinterRuntimeSupported,
  listBluetoothPrinters,
  listUsbPrinters,
} from '@controleonline/ui-common/src/react/services/ThermalPrinterService';
import {
  DEFAULT_NETWORK_PRINTER_COLUMNS,
  isDeviceAttachedTransport,
  normalizePrinterTransport,
  PRINTER_TRANSPORT_BLUETOOTH,
  DEFAULT_NETWORK_PRINTER_MANUFACTURER,
  DEFAULT_NETWORK_PRINTER_MODEL,
  DEFAULT_NETWORK_PRINTER_PORT,
  DEFAULT_NETWORK_PRINTER_TRANSPORT,
  IP_CAMERA_DEVICE_TYPE,
  getPrinterManagerDeviceOptions,
  resolveManagerSelection,
  resolveRuntimeDevice,
  PRINT_DEVICE_TYPE,
} from '@controleonline/ui-common/src/react/utils/printerDevices';
import DeviceHardwareFields from './printerForm/DeviceHardwareFields';
import CameraAccessFields, {CameraProtocolField} from './printerForm/CameraAccessFields';
import AttachedPrinterList from './printerForm/AttachedPrinterList';
import useSavedPrinterTest from './printerForm/useSavedPrinterTest';
import {
  apiErrorMessage,
  buildPrinterFormPayload,
  buildResponsibleDeviceConfig,
} from './printerForm/printerFormPayload';
import {
  ErrorBanner,
  ManagerDeviceOptions,
  PrinterSavedCard,
  TransportChips,
  useHeaderHelp,
} from './printerForm/PrinterFormParts';
import styles from './PrinterDeviceFormPage.styles';

// Printer / IP camera registration. Printer layout follows the Design/UX prototype of ui-common#285:
// transport chips, paired printers as radio cards, responsible device as radio cards (locked on
// "Este aparelho" for Bluetooth/USB), inline error and a saved state with the test print.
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
  const onButtonColor = getOnButtonColor(brandColors);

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
  const [saveError, setSaveError] = useState('');
  const [invalidField, setInvalidField] = useState('');
  const [saved, setSaved] = useState(null);
  const [transport, setTransport] = useState(DEFAULT_NETWORK_PRINTER_TRANSPORT);
  const [foundPrinters, setFoundPrinters] = useState([]);
  const [searched, setSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [manualAddress, setManualAddress] = useState(false);
  const attachedTransport = !isIpCamera && isDeviceAttachedTransport(transport);
  const canSearchAttached = attachedTransport && isThermalPrinterRuntimeSupported;
  const showAddressInput = !attachedTransport || manualAddress || !canSearchAttached;

  useHeaderHelp(navigation, deviceProfile);

  // Lists the paired Bluetooth / plugged USB printers of THIS device (the tablet being set up).
  const searchAttachedPrinters = useCallback(async () => {
    setSearching(true);
    try {
      const found =
        transport === PRINTER_TRANSPORT_BLUETOOTH
          ? await listBluetoothPrinters()
          : await listUsbPrinters();
      setFoundPrinters(Array.isArray(found) ? found : []);
    } catch (error) {
      setFoundPrinters([]);
      setSaveError(error?.message || 'Falha na busca.');
    } finally {
      setSearched(true);
      setSearching(false);
    }
  }, [transport]);

  useEffect(() => {
    if (canSearchAttached) {
      searchAttachedPrinters();
    }
  }, [canSearchAttached, searchAttachedPrinters]);

  const managerDeviceOptions = useMemo(
    () =>
      getPrinterManagerDeviceOptions({
        deviceConfigs: companyDeviceConfigs,
        companyId: currentCompany?.id,
        currentDevice,
      }),
    [companyDeviceConfigs, currentCompany?.id, currentDevice],
  );

  // Bluetooth/USB locks the responsible device on "Este aparelho"; a vanished choice is cleared.
  useEffect(() => {
    setManagerDeviceId(selectedId =>
      resolveManagerSelection({
        options: managerDeviceOptions,
        attachedTransport,
        selectedId,
      }),
    );
  }, [attachedTransport, managerDeviceOptions]);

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

  const changeTransport = useCallback(value => {
    setTransport(normalizePrinterTransport(value));
    setFoundPrinters([]);
    setSearched(false);
    setManualAddress(false);
    setHost('');
    setSaveError('');
    setInvalidField('');
  }, []);

  const handleSave = useCallback(async () => {
    const companyId = currentCompany?.id;
    const payload = buildPrinterFormPayload({
      companyId,
      profile: deviceProfile,
      isIpCamera,
      values: {
        alias, host, port, columns, manufacturer, model, version, transport,
        managerDeviceId, protocol, streamPath, username, password,
      },
    });
    setSaveError(payload.error || '');
    setInvalidField(payload.field || '');
    if (payload.error) {
      return;
    }

    setSaving(true);
    try {
      // "Este aparelho" without a device_config yet (Gestor tablet, ui-common#285): register it in
      // the company first, so the spool and the printer lists can find the responsible device. When
      // this fails the printer is not saved.
      const responsibleConfig = buildResponsibleDeviceConfig({
        option: managerDeviceOptions.find(option => option.deviceId === managerDeviceId),
        companyId,
      });
      if (responsibleConfig) {
        try {
          await deviceConfigStore.actions.addDeviceConfigs(responsibleConfig);
        } catch (error) {
          setSaveError(
            `${deviceConfigText('message', 'deviceConfigSaveFailed')} ${apiErrorMessage(error, '')}`.trim(),
          );
          return;
        }
      }

      const savedDevice = await deviceStore.actions.save({
        alias: payload.alias,
        device: payload.host,
        metadata: payload.metadata,
      });
      const savedDeviceConfig = await deviceConfigStore.actions.addDeviceConfigs({
        device: savedDevice?.device || payload.host,
        people: `/people/${companyId}`,
        type: normalizedDeviceType,
        configs: JSON.stringify(payload.configs),
      });

      const detailParams = {
        dcId: savedDeviceConfig?.id,
        deviceId: savedDevice?.id,
        deviceString: savedDevice?.device || payload.host,
        deviceType: normalizedDeviceType,
        alias: savedDevice?.alias || payload.alias,
        configs: payload.configs,
        metadata: savedDevice?.metadata || payload.metadata,
      };
      if (isIpCamera) {
        navigation.replace(deviceProfile.detailRouteName, detailParams);
        return;
      }
      setSaved(detailParams);
    } catch (error) {
      setSaveError(apiErrorMessage(error, deviceProfile.registerErrorMessage));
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

  const savedTest = useSavedPrinterTest(saved);

  if (saved) {
    return (
      <SafeAreaView style={[styles.container, {backgroundColor: brandColors.background}]}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <PrinterSavedCard
            alias={saved.alias}
            canPrintTest={savedTest.canPrintTest}
            testing={savedTest.testing}
            testMessage={savedTest.testMessage}
            onPrintTest={savedTest.printTest}
            onViewPrinters={() => navigation.goBack()}
            onOpenPrinter={() => navigation.replace(deviceProfile.detailRouteName, saved)}
            brandColors={brandColors}
          />
        </ScrollView>
      </SafeAreaView>
    );
  }

  const saveDisabled = saving || isLoadingDeviceConfigs || !managerDeviceOptions.length;

  return (
    <SafeAreaView
      style={[styles.container, {backgroundColor: brandColors.background}]}>
      <StateStore stores={['device', 'device_config', 'people']} />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}>
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Identificação</Text>

          {!isIpCamera && (
            <View style={styles.fieldBlock}>
              <Text style={styles.fieldLabel}>
                {deviceConfigText('label', 'howPrinterConnects')}
              </Text>
              <TransportChips
                value={normalizePrinterTransport(transport)}
                onChange={changeTransport}
                brandColors={brandColors}
              />
            </View>
          )}

          {canSearchAttached ? (
            <AttachedPrinterList
              transport={transport}
              printers={foundPrinters}
              searching={searching}
              searched={searched}
              selectedAddress={host}
              manualAddress={manualAddress}
              onPick={found => {
                setManualAddress(false);
                setHost(found.address);
                if (!alias) {
                  setAlias(found.name || found.address);
                }
              }}
              onSearch={searchAttachedPrinters}
              onTypeAddress={() => setManualAddress(true)}
              brandColors={brandColors}
            />
          ) : null}

          {showAddressInput ? (
            <View style={styles.fieldBlock}>
              <Text style={styles.fieldLabel}>
                {attachedTransport
                  ? 'Endereço Bluetooth (MAC) ou USB (vendorId:productId)'
                  : 'IP ou hostname'}
              </Text>
              <TextInput
                style={[
                  styles.input,
                  invalidField === 'host' && {borderColor: brandColors.negative, borderWidth: 2},
                ]}
                value={host}
                onChangeText={value => {
                  setHost(value);
                  setInvalidField('');
                }}
                placeholder={attachedTransport ? 'AA:BB:CC:DD:EE:FF' : '192.168.0.120'}
                placeholderTextColor="#94A3B8"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
          ) : null}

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
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>
            {deviceConfigText('label', 'responsibleDevice')}
          </Text>
          <Text style={styles.sectionDescription}>
            {deviceConfigText('message', 'responsibleDeviceHelp')}
          </Text>
          <ManagerDeviceOptions
            options={managerDeviceOptions}
            loading={isLoadingDeviceConfigs}
            selectedId={managerDeviceId}
            onSelect={setManagerDeviceId}
            attachedTransport={attachedTransport}
            brandColors={brandColors}
          />
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>
            {isIpCamera ? 'Acesso da câmera' : 'Configuração inicial'}
          </Text>

          <View style={styles.inlineFields}>
            {/* Porta TCP only applies to network printers (ui-common#285). */}
            {isIpCamera || !attachedTransport ? (
              <View style={[styles.fieldBlock, styles.inlineField]}>
                <Text style={styles.fieldLabel}>{isIpCamera ? 'Porta' : 'Porta TCP'}</Text>
                <TextInput
                  style={styles.input}
                  value={port}
                  onChangeText={setPort}
                  placeholder={isIpCamera ? DEFAULT_NETWORK_CAMERA_PORT : DEFAULT_NETWORK_PRINTER_PORT}
                  placeholderTextColor="#94A3B8"
                  keyboardType="numeric"
                />
              </View>
            ) : null}

            {isIpCamera ? (
              <CameraProtocolField protocol={protocol} setProtocol={setProtocol} />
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
            <CameraAccessFields
              streamPath={streamPath}
              setStreamPath={setStreamPath}
              username={username}
              setUsername={setUsername}
              password={password}
              setPassword={setPassword}
            />
          )}

          <DeviceHardwareFields
            fields={[
              {label: 'Fabricante', value: manufacturer, onChange: setManufacturer, placeholder: isIpCamera ? DEFAULT_NETWORK_CAMERA_MANUFACTURER : DEFAULT_NETWORK_PRINTER_MANUFACTURER},
              {label: 'Modelo', value: model, onChange: setModel, placeholder: isIpCamera ? DEFAULT_NETWORK_CAMERA_MODEL : DEFAULT_NETWORK_PRINTER_MODEL},
              {label: 'Versão/Firmware', value: version, onChange: setVersion, placeholder: 'Ex.: 1.0.0'},
            ]}
          />
        </View>

        <ErrorBanner message={saveError} />

        <TouchableOpacity
          style={[
            styles.primaryButton,
            {backgroundColor: brandColors.primary},
            saveDisabled && styles.primaryButtonDisabled,
          ]}
          activeOpacity={0.85}
          disabled={saveDisabled}
          accessibilityState={{disabled: saveDisabled}}
          onPress={handleSave}>
          {saving ? (
            <ActivityIndicator size="small" color={onButtonColor} />
          ) : (
            <>
              <Icon name="save" size={15} color={onButtonColor} />
              <Text style={[styles.primaryButtonText, {color: onButtonColor}]}>
                {isIpCamera ? deviceProfile.createButtonLabel : 'Salvar impressora'}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

export default PrinterDeviceFormPage;
