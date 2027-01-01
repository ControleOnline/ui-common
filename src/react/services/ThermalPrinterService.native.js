import {NativeModules, PermissionsAndroid, Platform} from 'react-native';
import {Buffer} from 'buffer';
import {
  ESC_POS_STATUS_PAPER,
  parsePaperStatus,
  wrapPrintJob,
} from '@controleonline/ui-common/src/react/print/escpos';

/**
 * Printers plugged into this device by Bluetooth (SPP) or USB (printer class), through the
 * `ThermalPrinter` native module that the `withThermalPrinter` config plugin adds to the app
 * (app-community#2164). The module keeps one connection per printer and reopens it when it drops.
 */
const getNativeModule = () => NativeModules?.ThermalPrinter || null;

export const isThermalPrinterRuntimeSupported =
  Platform.OS === 'android' && !!getNativeModule();

const requireModule = () => {
  const nativeModule = getNativeModule();
  if (Platform.OS !== 'android' || !nativeModule) {
    throw new Error(
      'Impressora Bluetooth/USB disponível apenas no app Android com o módulo de impressão.',
    );
  }
  return nativeModule;
};

const normalizeTarget = ({transport, address}) => {
  const normalizedTransport = String(transport || '').trim().toLowerCase();
  const normalizedAddress = String(address || '').trim();
  if (!['bluetooth', 'usb'].includes(normalizedTransport) || !normalizedAddress) {
    throw new Error('Endereco Bluetooth/USB da impressora nao informado.');
  }
  return {transport: normalizedTransport, address: normalizedAddress};
};

// Android 12+ asks for BLUETOOTH_CONNECT at run time; older versions grant it at install.
export const ensureBluetoothPermission = async () => {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 31) {
    return true;
  }
  const result = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
  );
  return result === PermissionsAndroid.RESULTS.GRANTED;
};

/** Paired Bluetooth devices: `[{name, address}]` (pairing is done in the Android settings). */
export const listBluetoothPrinters = async () => {
  const nativeModule = requireModule();
  if (!(await ensureBluetoothPermission())) {
    throw new Error('Permissao de Bluetooth negada.');
  }
  return nativeModule.listBluetoothDevices();
};

/** USB devices with a printer interface: `[{address: 'vendor:product', name, hasPermission}]`. */
export const listUsbPrinters = async () => requireModule().listUsbDevices();

export const requestUsbPrinterPermission = async address =>
  requireModule().requestUsbPermission(String(address || '').trim());

const prepareTarget = async target => {
  const normalized = normalizeTarget(target);
  if (normalized.transport === 'bluetooth') {
    if (!(await ensureBluetoothPermission())) {
      throw new Error('Permissao de Bluetooth negada.');
    }
  } else {
    const granted = await requestUsbPrinterPermission(normalized.address);
    if (!granted) {
      throw new Error('Permissao de USB negada para a impressora.');
    }
  }
  return normalized;
};

/**
 * Stores the Bluetooth pacing of one printer in the app, where the screen and the background service
 * read it. Older builds have no `setPacing` and keep their fixed pace.
 */
export const applyThermalPrinterPacing = async ({transport, address, chunkBytes, delayMs} = {}) => {
  const nativeModule = getNativeModule();
  if (!nativeModule?.setPacing || transport !== 'bluetooth' || !address) {
    return false;
  }
  return nativeModule.setPacing(transport, address, chunkBytes ?? 0, delayMs ?? -1);
};

/** Sends an ESC/POS job (Buffer/Uint8Array) wrapped with reset, code page and cut. */
export const printOnThermalPrinter = async ({
  transport,
  address,
  payload,
  codePage = 'cp850',
  feed = 3,
  cut = true,
  chunkBytes,
  delayMs,
}) => {
  const nativeModule = requireModule();
  const target = await prepareTarget({transport, address});
  const data = wrapPrintJob(payload, {codePage, feed, cut});
  if (!data.length) {
    throw new Error('Spool vazio para impressao.');
  }

  await applyThermalPrinterPacing({...target, chunkBytes, delayMs});

  return nativeModule.write(
    target.transport,
    target.address,
    Buffer.from(data).toString('base64'),
  );
};

/**
 * Connection test plus paper status (DLE EOT 4). Resolves
 * `{connected: true, paperOut, paperNearEnd}`; the paper fields are null when the printer does not
 * answer the status request (some Bluetooth bridges do not).
 */
export const checkThermalPrinterConnection = async ({transport, address}) => {
  const nativeModule = requireModule();
  const target = await prepareTarget({transport, address});
  const answer = await nativeModule.query(
    target.transport,
    target.address,
    Buffer.from(ESC_POS_STATUS_PAPER).toString('base64'),
    1500,
  );
  const paper = parsePaperStatus(answer?.byte);

  return {
    connected: true,
    paperOut: paper ? paper.paperOut : null,
    paperNearEnd: paper ? paper.paperNearEnd : null,
  };
};

export const disconnectThermalPrinter = async ({transport, address} = {}) => {
  const nativeModule = getNativeModule();
  if (!nativeModule) {
    return false;
  }
  return nativeModule.disconnect(
    String(transport || '').trim().toLowerCase(),
    String(address || '').trim(),
  );
};
