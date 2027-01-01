import {useEffect, useRef} from 'react';
import {NativeModules} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DeviceInfo from 'react-native-device-info';
import {getAllStores} from '@store';
import {api} from '@controleonline/ui-common/src/api';
import {
  FIRST_REPORT_MS,
  SAMPLE_MS,
  countStoreMessages,
  createRuntimeDiagnostics,
  installFatalRecorder,
  toMb,
} from '@controleonline/ui-common/src/react/utils/runtimeDiagnostics';

const readMemory = async () => {
  const heap = global.HermesInternal?.getInstrumentedStats?.() || {};
  const used = await Promise.resolve(DeviceInfo.getUsedMemory?.()).catch(() => null);
  return {jsHeapMb: toMb(heap.js_heapSize), jsAllocatedMb: toMb(heap.js_allocatedBytes), appMemoryMb: toMb(used)};
};

const send = (message, context) =>
  api.fetch('/logs/frontend-debug', {
    method: 'POST',
    body: {channel: 'runtime-diagnostics', level: 'info', message, context},
  });

const RuntimeDiagnosticsService = ({device, appVersion}) => {
  const contextRef = useRef({});
  contextRef.current = {device: device?.id || null, appVersion: appVersion || null};

  useEffect(() => {
    const restore = installFatalRecorder({errorUtils: global.ErrorUtils, storage: AsyncStorage});
    const diagnostics = createRuntimeDiagnostics({
      storage: AsyncStorage,
      send,
      readMemory,
      // Older APKs do not have the method.
      readExitReasons: async () => (await NativeModules?.KioskMode?.getLastExitReasons?.()) || [],
      getContext: () => ({...contextRef.current, storeMessages: countStoreMessages(getAllStores())}),
    });
    const first = setTimeout(() => void diagnostics.reportStart().catch(() => {}), FIRST_REPORT_MS);
    const interval = setInterval(() => void diagnostics.sample().catch(() => {}), SAMPLE_MS);

    return () => {
      clearTimeout(first);
      clearInterval(interval);
      restore();
    };
  }, []);

  return null;
};

export default RuntimeDiagnosticsService;
