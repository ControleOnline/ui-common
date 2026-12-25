import {useCallback, useMemo, useState} from 'react';
import {decodeNetworkPrinterPayload} from '@controleonline/ui-common/src/react/services/NetworkPrinterService';
import {
  isThermalPrinterRuntimeSupported,
  printOnThermalPrinter,
} from '@controleonline/ui-common/src/react/services/ThermalPrinterService';
import {resolveThermalPrinterTarget} from '@controleonline/ui-common/src/react/utils/printerDevices';
import {deviceConfigText} from '@controleonline/ui-common/src/react/utils/deviceConfigTexts';

const TEST_TEXT =
  'TESTE DE IMPRESSAO\nAcentuacao: acao, coracao, pao, cafe, ate\nCorte automatico no final.\n';

// "Imprimir teste" of the saved state (ui-common#285): only for a Bluetooth/USB printer plugged into
// this device, printed directly like the print server screen does.
const useSavedPrinterTest = saved => {
  const [testing, setTesting] = useState(false);
  const [testMessage, setTestMessage] = useState('');
  const target = useMemo(
    () =>
      saved
        ? resolveThermalPrinterTarget({device: saved.deviceString, configs: saved.configs})
        : null,
    [saved],
  );

  const printTest = useCallback(async () => {
    setTesting(true);
    setTestMessage('');
    try {
      await printOnThermalPrinter({
        ...target,
        payload: decodeNetworkPrinterPayload(TEST_TEXT, {codePage: 'cp850'}),
      });
      setTestMessage(deviceConfigText('message', 'testSent'));
    } catch (error) {
      setTestMessage(error?.message || deviceConfigText('message', 'testFailed'));
    } finally {
      setTesting(false);
    }
  }, [target]);

  return {
    canPrintTest: Boolean(target) && isThermalPrinterRuntimeSupported,
    testing,
    testMessage,
    printTest,
  };
};

export default useSavedPrinterTest;
