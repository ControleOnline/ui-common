import {useCallback, useEffect, useMemo, useRef} from 'react';
import {useStore} from '@store';
import {
  canDisplayChangePrinter,
  parseConfigsObject,
} from '@controleonline/ui-common/src/react/config/deviceConfigBootstrap';
import {isWebRuntimeDevice} from '@controleonline/ui-common/src/react/utils/deviceRuntime';
import {
  DISPLAY_DEVICE_TYPE,
  describePrinterOption,
  getDeviceTypeLabel,
  normalizeDeviceType,
} from '@controleonline/ui-common/src/react/utils/printerDevices';
import {normalizeDeviceId} from '@controleonline/ui-common/src/react/utils/paymentDevices';
import {
  PRINT_CONTEXT_DEVICE,
  PRINT_CONTEXT_DISPLAY,
  PRINT_JOB_TYPE_SPOOL,
  buildPrintRequestKey,
  buildPrintSelectionKey,
  normalizePrintJob,
} from '@controleonline/ui-common/src/react/print/jobs';
import {
  resolveCompanyConfiguredPrinterValue,
  resolveConfiguredPrinterValue,
  resolvePrintDeviceConfig,
  resolvePrintSelectionValue,
  resolvePrinterOptions,
  resolvePrinterSelectionValue,
  resolveSelectedPrinter,
} from '@controleonline/ui-common/src/react/print/selection';
import {resolvePrintRoutingError} from '@controleonline/ui-common/src/react/utils/printRouting';

const resolveCurrentItemId = storeGetters =>
  storeGetters?.item?.['@id']
    ? String(storeGetters.item['@id']).split('/').pop()
    : null;

const resolveRuntimeDeviceType = ({
  runtimeDeviceConfig = null,
  currentDevice = null,
}) => {
  if (isWebRuntimeDevice(currentDevice)) {
    return 'WEB';
  }

  return normalizeDeviceType(
    runtimeDeviceConfig?.type ||
      runtimeDeviceConfig?.device?.type ||
      currentDevice?.type,
  );
};

export const usePrintButtonController = ({
  job = null,
  printType = '',
  store = '',
  printerSelection = {},
  onSuccess = null,
  onError = null,
} = {}) => {
  const currentStore = useStore(store || 'print');
  const peopleStore = useStore('people');
  const configsStore = useStore('configs');
  const deviceStore = useStore('device');
  const deviceConfigStore = useStore('device_config');
  const printStore = useStore('print');
  const printerStore = useStore('printer');

  const storeGetters = currentStore?.getters || {};
  const storeActions = currentStore?.actions || {};
  const {currentCompany} = peopleStore.getters;
  const {items: companyConfigs} = configsStore.getters;
  const {item: currentDevice} = deviceStore.getters;
  const {item: runtimeDeviceConfig, items: companyDeviceConfigs = []} =
    deviceConfigStore.getters;
  const {items: printers = [], isLoading: isLoadingPrinters} =
    printerStore.getters;
  const {
    selections = {},
    selectorModalKey = '',
    activeRequestKey = '',
    lastCompletedRequest = null,
  } = printStore.getters;
  const printActions = printStore.actions;

  const completionRef = useRef('');
  const currentItemId = useMemo(
    () => resolveCurrentItemId(storeGetters),
    [storeGetters],
  );
  const normalizedJob = useMemo(
    () =>
      normalizePrintJob({
        job,
        fallbackType: printType,
        fallbackId: currentItemId,
      }),
    [currentItemId, job, printType],
  );

  const currentDeviceId = useMemo(
    () => normalizeDeviceId(currentDevice?.id || currentDevice?.device),
    [currentDevice?.device, currentDevice?.id],
  );
  const runtimeDeviceType = useMemo(
    () =>
      resolveRuntimeDeviceType({
        runtimeDeviceConfig,
        currentDevice,
      }),
    [currentDevice, runtimeDeviceConfig],
  );
  const effectiveCompanyConfigs = useMemo(() => {
    const storedCompanyConfigs = parseConfigsObject(companyConfigs);
    if (Object.keys(storedCompanyConfigs).length > 0) {
      return storedCompanyConfigs;
    }

    return parseConfigsObject(currentCompany?.configs);
  }, [companyConfigs, currentCompany?.configs]);

  const contextType = useMemo(() => {
    if (normalizedJob?.type === PRINT_JOB_TYPE_SPOOL) {
      return 'spool';
    }

    if (printerSelection?.context === PRINT_CONTEXT_DISPLAY) {
      return PRINT_CONTEXT_DISPLAY;
    }

    return PRINT_CONTEXT_DEVICE;
  }, [normalizedJob?.type, printerSelection?.context]);

  const displayId = useMemo(
    () =>
      String(
        printerSelection?.displayId ||
          printerSelection?.display?.id ||
          printerSelection?.display?.['@id'] ||
          '',
      )
        .replace(/\D+/g, '')
        .trim(),
    [printerSelection?.display, printerSelection?.displayId],
  );

  const effectiveDeviceConfig = useMemo(
    () =>
      resolvePrintDeviceConfig({
        contextType,
        companyDeviceConfigs,
        currentCompanyId: currentCompany?.id,
        currentDeviceId,
        displayId,
        runtimeDeviceConfig,
      }),
    [
      companyDeviceConfigs,
      contextType,
      currentCompany?.id,
      currentDeviceId,
      displayId,
      runtimeDeviceConfig,
    ],
  );

  const contextDeviceId = useMemo(
    () =>
      normalizeDeviceId(
        effectiveDeviceConfig?.device?.device ||
          effectiveDeviceConfig?.device?.id ||
          currentDeviceId,
      ),
    [
      currentDeviceId,
      effectiveDeviceConfig?.device?.device,
      effectiveDeviceConfig?.device?.id,
    ],
  );

  const configuredPrinterValue = useMemo(
    () => resolveConfiguredPrinterValue(effectiveDeviceConfig),
    [effectiveDeviceConfig],
  );
  const effectiveDeviceType = useMemo(
    () =>
      normalizeDeviceType(
        effectiveDeviceConfig?.type ||
          effectiveDeviceConfig?.device?.type ||
          runtimeDeviceType,
      ),
    [effectiveDeviceConfig?.device?.type, effectiveDeviceConfig?.type, runtimeDeviceType],
  );
  const allowDisplayPrinterChange = useMemo(
    () =>
      contextType !== PRINT_CONTEXT_DISPLAY ||
      effectiveDeviceType !== DISPLAY_DEVICE_TYPE ||
      canDisplayChangePrinter(effectiveDeviceConfig?.configs),
    [contextType, effectiveDeviceConfig?.configs, effectiveDeviceType],
  );

  const selectionKey = useMemo(
    () =>
      buildPrintSelectionKey({
        companyId: currentCompany?.id,
        contextType,
        deviceId: contextDeviceId,
        displayId,
      }),
    [contextDeviceId, contextType, currentCompany?.id, displayId],
  );

  const transientPrinterValue = selections?.[selectionKey] || '';
  const printerOptions = useMemo(
    () =>
      resolvePrinterOptions({
        printers,
        companyDeviceConfigs,
        currentCompanyId: currentCompany?.id,
      }),
    [companyDeviceConfigs, currentCompany?.id, printers],
  );
  const companyConfiguredPrinterValue = useMemo(
    () =>
      resolveCompanyConfiguredPrinterValue({
        companyConfigs: effectiveCompanyConfigs,
        currentDeviceConfig: effectiveDeviceConfig,
        printerOptions,
        currentDeviceId,
        runtimeDeviceType,
      }),
    [
      currentDeviceId,
      effectiveDeviceConfig,
      effectiveCompanyConfigs,
      printerOptions,
      runtimeDeviceType,
    ],
  );
  const selectedPrinterValue = useMemo(
    () =>
      resolvePrintSelectionValue({
        transientPrinterValue: allowDisplayPrinterChange
          ? transientPrinterValue
          : '',
        configuredPrinterValue,
        companyConfiguredPrinterValue,
        currentDeviceConfig: effectiveDeviceConfig,
        printerOptions,
        currentDeviceId,
        runtimeDeviceType,
      }),
    [
      companyConfiguredPrinterValue,
      configuredPrinterValue,
      currentDeviceId,
      effectiveDeviceConfig,
      printerOptions,
      runtimeDeviceType,
      transientPrinterValue,
      allowDisplayPrinterChange,
    ],
  );

  const selectedPrinter = useMemo(
    () =>
      resolveSelectedPrinter({
        currentDeviceConfig: effectiveDeviceConfig,
        printerOptions,
        selectedPrinterValue,
        currentDevice,
        runtimeDeviceType,
      }),
    [
      currentDevice,
      effectiveDeviceConfig,
      printerOptions,
      runtimeDeviceType,
      selectedPrinterValue,
    ],
  );

  const requestKey = useMemo(
    () =>
      buildPrintRequestKey({
        type: normalizedJob?.type,
        id: normalizedJob?.id,
        orderId: normalizedJob?.orderId,
        orderProductId: normalizedJob?.orderProductId,
        orderProductQueueId: normalizedJob?.orderProductQueueId,
        spoolId: normalizedJob?.spoolId,
        selectionKey,
      }),
    [
      normalizedJob?.id,
      normalizedJob?.orderId,
      normalizedJob?.orderProductId,
      normalizedJob?.orderProductQueueId,
      normalizedJob?.spoolId,
      normalizedJob?.type,
      selectionKey,
    ],
  );

  const isRequestLoading = activeRequestKey === requestKey && requestKey !== '';
  const canSelectPrinter =
    printerSelection?.enabled === true &&
    allowDisplayPrinterChange &&
    normalizedJob?.type !== PRINT_JOB_TYPE_SPOOL &&
    printerOptions.length >= 2;
  const isModalVisible =
    selectionKey !== '' &&
    selectorModalKey === selectionKey &&
    canSelectPrinter;

  // "Local" = printer plugged into this device, "Remota" = plugged into another tablet that
  // receives the job through the WebSocket spool, "Rede" = IP printer (app-community#2164).
  const describePrinter = useCallback(
    printer =>
      describePrinterOption({
        printer,
        deviceConfigs: companyDeviceConfigs,
        currentDeviceId,
      }),
    [companyDeviceConfigs, currentDeviceId],
  );

  const selectedPrinterLabel = useMemo(() => {
    if (!selectedPrinter) {
      return '';
    }

    return `${selectedPrinter.alias || selectedPrinter.device} • ${getDeviceTypeLabel(
      selectedPrinter?.type,
    )} • ${describePrinter(selectedPrinter).label}`;
  }, [describePrinter, selectedPrinter]);

  useEffect(() => {
    if (!lastCompletedRequest?.requestKey || lastCompletedRequest.requestKey !== requestKey) {
      return;
    }

    const completionKey = [
      lastCompletedRequest.requestKey,
      lastCompletedRequest.status || '',
      lastCompletedRequest.completedAt || '',
    ].join(':');
    if (completionRef.current === completionKey) {
      return;
    }

    completionRef.current = completionKey;

    if (lastCompletedRequest?.status === 'success') {
      onSuccess?.(lastCompletedRequest);
    } else {
      onError?.(lastCompletedRequest);
    }

    if (transientPrinterValue && selectionKey) {
      printActions.clearSelection(selectionKey);
    }
  }, [
    lastCompletedRequest,
    onError,
    onSuccess,
    printActions,
    requestKey,
    selectionKey,
    transientPrinterValue,
  ]);

  const setError = useCallback(
    message => {
      if (typeof storeActions?.setError === 'function') {
        storeActions.setError(message);
        return;
      }

      printActions.setError(message);
    },
    [printActions, storeActions],
  );

  const handleSelectPrinter = useCallback(
    printer => {
      const nextValue = resolvePrinterSelectionValue(printer);
      if (!nextValue || !selectionKey) {
        return;
      }

      printActions.setSelection({
        key: selectionKey,
        value: nextValue,
      });
      printActions.setSelectorModalKey('');
    },
    [printActions, selectionKey],
  );

  const handlePrint = useCallback(() => {
    if (!normalizedJob || isRequestLoading) {
      return;
    }

    if (normalizedJob.type !== PRINT_JOB_TYPE_SPOOL && !selectedPrinter?.device) {
      if (canSelectPrinter) {
        printActions.setSelectorModalKey(selectionKey);
        return;
      }

      setError(
        resolvePrintRoutingError({
          targetDeviceId: selectedPrinter?.device,
          selectedPrinter,
        }) ||
          global.t?.t('orders', 'title', 'selectPrinter') ||
          'Selecione a impressora.',
      );
      return;
    }

    printActions.requestPrint({
      ...normalizedJob,
      requestKey,
      selectionKey,
      configuredPrinterValue,
      contextType,
      displayId,
      currentDeviceId,
      currentDeviceType: runtimeDeviceType,
      targetPrinterValue: selectedPrinterValue,
      targetPrinterDevice: selectedPrinter?.device || '',
      targetPrinterType: selectedPrinter?.type || runtimeDeviceType,
      targetPrinterLabel: selectedPrinter?.alias || selectedPrinter?.device || '',
      companyId: currentCompany?.id || null,
    });
  }, [
    canSelectPrinter,
    configuredPrinterValue,
    contextType,
    currentCompany?.id,
    currentDeviceId,
    displayId,
    isRequestLoading,
    normalizedJob,
    printActions,
    requestKey,
    runtimeDeviceType,
    selectedPrinter?.alias,
    selectedPrinter?.device,
    selectedPrinter?.type,
    selectedPrinterValue,
    selectionKey,
    setError,
  ]);

  const closePrinterModal = useCallback(() => {
    if (isLoadingPrinters) {
      return;
    }

    printActions.setSelectorModalKey('');
  }, [isLoadingPrinters, printActions]);

  const openPrinterModal = useCallback(() => {
    if (!canSelectPrinter || !selectionKey) {
      return;
    }

    printActions.setSelectorModalKey(selectionKey);
  }, [canSelectPrinter, printActions, selectionKey]);

  return {
    canSelectPrinter,
    closePrinterModal,
    currentDeviceId,
    currentDeviceType: runtimeDeviceType,
    describePrinter,
    displayId,
    handlePrint,
    handleSelectPrinter,
    isModalVisible,
    isRequestLoading,
    isWebRuntime: runtimeDeviceType === 'WEB',
    normalizedJob,
    openPrinterModal,
    printerOptions,
    requestKey,
    selectedPrinter,
    selectedPrinterLabel,
    selectedPrinterValue,
    setError,
  };
};
