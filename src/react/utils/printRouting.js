export const COMPANY_DEVICE_CONFIGS_CACHE_TTL_MS = 30 * 1000;

export const PRINT_ROUTE_MISSING_DESTINATION =
  'Não foi possível rotear a impressão: nenhum device de impressão configurado.';

const normalizeDeviceId = value => String(value || '').trim();
const normalizeDeviceType = value => String(value || '').trim().toUpperCase();

export const PDV_RUNTIME_TYPE = 'PDV';
export const DISPLAY_RUNTIME_TYPE = 'DISPLAY';

export const resolvePrinterDeviceId = printer =>
  normalizeDeviceId(printer?.device || printer?.deviceId);

/**
 * Device ids whose open spools this runtime should poll/print.
 * Managed network printers expose `device` (not only `deviceId`).
 */
export const resolveSpoolDeviceIdsForRuntime = ({
  runtimeDeviceId = '',
  runtimeDeviceType = '',
  isWebRuntime = false,
  managedPrinters = [],
  includeLocalDevice = true,
} = {}) => {
  const normalizedRuntimeId = normalizeDeviceId(runtimeDeviceId);
  if (!normalizedRuntimeId || isWebRuntime) {
    return [];
  }

  const managedIds = (Array.isArray(managedPrinters) ? managedPrinters : [])
    .map(resolvePrinterDeviceId)
    .filter(Boolean);

  const type = normalizeDeviceType(runtimeDeviceType);

  if (type === PDV_RUNTIME_TYPE) {
    return Array.from(
      new Set(
        [
          ...(includeLocalDevice ? [normalizedRuntimeId] : []),
          ...managedIds,
        ].filter(Boolean),
      ),
    );
  }

  // A printer device itself never consumes spools.
  if (['PRINT', 'PRINTER'].includes(type)) {
    return [];
  }

  // Any other native runtime (a tablet registered as DEVICE, for example) is a print server when a
  // printer plugged into it names it as the responsible device (app-community#2164).
  return Array.from(new Set(managedIds));
};

export const resolvePrintRoutingError = ({
  targetDeviceId = '',
  selectedPrinter = null,
} = {}) => {
  const resolvedTarget = normalizeDeviceId(
    targetDeviceId || selectedPrinter?.device || selectedPrinter?.deviceId,
  );
  return resolvedTarget ? '' : PRINT_ROUTE_MISSING_DESTINATION;
};

// ---- Bluetooth/USB printers in the Android background service (app-community#2328) ----
// The service prints with the app closed. An APK whose BackgroundRuntime module exposes
// `attachedPrinters` can print on printers plugged into the tablet; older builds cannot, and the
// screen keeps printing on them.
export const backgroundPrintsAttachedPrinters = ({platform = '', module = null} = {}) =>
  platform === 'android' && Boolean(module?.attachedPrinters);

/** Printers the screen (foreground PrintService) still prints on: without the ones the service owns. */
export const foregroundManagedPrinters = (
  printers = [],
  {attachedSupported = false, isAttached = () => false} = {},
) => {
  const list = Array.isArray(printers) ? printers : [];
  return attachedSupported ? list.filter(printer => !isAttached(printer)) : list;
};

/** Entry of `managedPrinters` in the background service registration, or null when it cannot print there. */
export const toBackgroundRuntimePrinter = ({
  deviceId = '',
  host = '',
  port = '',
  thermalTarget = null,
  attachedSupported = false,
} = {}) => {
  const id = normalizeDeviceId(deviceId);
  if (!id) return null;
  if (thermalTarget) {
    return attachedSupported && thermalTarget.address
      ? {deviceId: id, host: '', port: '', transport: thermalTarget.transport, address: thermalTarget.address}
      : null;
  }
  const normalizedHost = String(host || '').trim();
  return normalizedHost ? {deviceId: id, host: normalizedHost, port} : null;
};

// Firebase wake-up for printing (ui-common#361, app-community#2339): the device that prints through the
// background service registers its FCM token in the "print" slot, so a new spool wakes it with the app closed.
export const PRINT_WAKE_APP_KEY = 'print';

export const shouldRegisterPrintWake = ({platform, module, printEnabled} = {}) =>
  platform === 'android' && Boolean(module?.printWake) && Boolean(printEnabled);
