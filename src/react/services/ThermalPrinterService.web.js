export const isThermalPrinterRuntimeSupported = false;

const unsupported = async () => {
  throw new Error(
    'Impressora Bluetooth/USB disponível apenas no app Android. No navegador, envie para a impressora do tablet.',
  );
};

export const ensureBluetoothPermission = async () => false;
export const listBluetoothPrinters = unsupported;
export const listUsbPrinters = unsupported;
export const requestUsbPrinterPermission = unsupported;
export const applyThermalPrinterPacing = async () => false;
export const printOnThermalPrinter = unsupported;
export const checkThermalPrinterConnection = unsupported;
export const disconnectThermalPrinter = async () => false;
