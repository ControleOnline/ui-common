import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {NativeModules, Platform} from 'react-native';
import {api} from '@controleonline/ui-common/src/api';
import {
  getManagedPrinterDevices,
  isDeviceAttachedPrinter,
} from '@controleonline/ui-common/src/react/utils/printerDevices';
import {isWebRuntimeDevice} from '@controleonline/ui-common/src/react/utils/deviceRuntime';
import {
  isLocalCieloPrintCapableDeviceConfig,
  normalizeDeviceId,
} from '@controleonline/ui-common/src/react/utils/paymentDevices';
import {
  forgetTrackedSpool,
  hasTrackedSpool,
  pruneTrackedSpools,
  rememberTrackedSpool,
} from '@controleonline/ui-common/src/react/utils/spoolAckTracker';
import {PRINT_JOB_TYPE_SPOOL} from '@controleonline/ui-common/src/react/print/jobs';
import {printOnLocalCielo} from '@controleonline/ui-common/src/react/print/providers/local';
import {executeRemotePrintRequest} from '@controleonline/ui-common/src/react/print/providers/remote';
import {
  backgroundPrintsAttachedPrinters,
  foregroundManagedPrinters,
  resolveSpoolDeviceIdsForRuntime,
} from '@controleonline/ui-common/src/react/utils/printRouting';
import {
  SPOOL_ACK_RETRY_DELAY_MS,
  normalizeDeviceType,
  resolveSpoolId as resolveSpoolIdPure,
  fetchOpenSpoolsForDevices,
  claimSpoolForPrint,
  releaseSpoolClaim,
  SPOOL_CLAIM_TAKEN,
  resolveRequestedTargetDeviceId,
  resolveRequestedTargetDeviceTypeValue,
} from '@controleonline/ui-common/src/react/utils/printSpoolUtils';
import {printOnManagedNetworkPrinter} from '@controleonline/ui-common/src/react/utils/printManagedPrinter';
import {usePrintSpoolEffects} from '@controleonline/ui-common/src/react/hooks/usePrintSpoolEffects';
import {useStore} from '@store';

const PrintService = () => {
  const peopleStore = useStore('people');
  const peopleGetters = peopleStore.getters;
  const printStore = useStore('print');
  const printGetters = printStore.getters;
  const printActions = printStore.actions;
  const deviceStore = useStore('device');
  const deviceGetters = deviceStore.getters;
  const deviceConfigStore = useStore('device_config');
  const deviceConfigGetters = deviceConfigStore.getters;
  const websocketStore = useStore('websocket');
  const websocketGetters = websocketStore.getters;
  const {item: storagedDevice} = deviceGetters;
  const {reload, print, items: spool, message, messages} = printGetters;
  const {currentCompany} = peopleGetters;
  const {item: runtimeDeviceConfig, items: companyDeviceConfigs = []} = deviceConfigGetters;
  const {summary: websocketSummary} = websocketGetters;
  const isPrintingRef = useRef(false);
  const spoolRef = useRef([]);
  // Once the device prints locally, only the backend ack may remain pending.
  const pendingAckSpoolsRef = useRef(new Map());
  const connectedPollTimeoutRef = useRef(null);
  const ackRetryTimeoutRef = useRef(null);
  const [lastPrintCommandAt, setLastPrintCommandAt] = useState(null);
  const markPrintCommand = useCallback(() => {
    setLastPrintCommandAt(Date.now());
  }, []);
  useEffect(() => {
    spoolRef.current = Array.isArray(spool) ? spool : [];
  }, [spool]);
  const resolveSpoolId = resolveSpoolIdPure;
  const resolveTargetDevice = useCallback(
    printJob =>
      normalizeDeviceId(
        printJob?.device?.device || printJob?.device || storagedDevice?.id,
      ),
    [storagedDevice?.id],
  );
  const clearAckRetry = useCallback(() => {
    if (ackRetryTimeoutRef.current) {
      clearTimeout(ackRetryTimeoutRef.current);
      ackRetryTimeoutRef.current = null;
    }
  }, []);
  const scheduleAckRetry = useCallback(() => {
    clearAckRetry();
    ackRetryTimeoutRef.current = setTimeout(() => {
      printActions.setReload(true);
    }, SPOOL_ACK_RETRY_DELAY_MS);
  }, [clearAckRetry, printActions]);
  const hasPendingSpoolAck = useCallback(
    spoolId => hasTrackedSpool(pendingAckSpoolsRef.current, spoolId),
    [],
  );
  const rememberPendingSpoolAck = useCallback(
    spoolId => {
      rememberTrackedSpool(pendingAckSpoolsRef.current, spoolId, {
        printedAt: Date.now(),
      });
    },
    [],
  );
  const forgetPendingSpoolAck = useCallback(
    spoolId => {
      forgetTrackedSpool(pendingAckSpoolsRef.current, spoolId);
      if (pendingAckSpoolsRef.current.size === 0) {
        clearAckRetry();
      }
    },
    [clearAckRetry],
  );
  const syncPendingSpoolAcks = useCallback(
    openSpools => {
      const openSpoolIds = (Array.isArray(openSpools) ? openSpools : []).map(
        spoolItem => resolveSpoolId(spoolItem),
      );
      pruneTrackedSpools(pendingAckSpoolsRef.current, openSpoolIds);
      if (pendingAckSpoolsRef.current.size === 0) {
        clearAckRetry();
      }
    },
    [clearAckRetry, resolveSpoolId],
  );
  const finalizeSpoolAck = useCallback(
    async spoolId => {
      if (!spoolId) {
        return false;
      }

      await printActions.makePrintDone(spoolId);
      forgetPendingSpoolAck(spoolId);
      return true;
    },
    [forgetPendingSpoolAck, printActions],
  );
  const runtimeDeviceType = useMemo(
    () =>
      normalizeDeviceType(
        runtimeDeviceConfig?.type ||
          runtimeDeviceConfig?.device?.type ||
          storagedDevice?.type,
      ),
    [runtimeDeviceConfig?.device?.type, runtimeDeviceConfig?.type, storagedDevice?.type],
  );
  const canUseLocalCieloPrint = useMemo(
    () => isLocalCieloPrintCapableDeviceConfig(runtimeDeviceConfig),
    [runtimeDeviceConfig],
  );
  // Bluetooth/USB printers belong to the Android background service when the APK supports it
  // (app-community#2328): it prints with the app closed, and the screen skipping them avoids
  // printing each label twice.
  const managedPrinters = useMemo(
    () =>
      foregroundManagedPrinters(
        getManagedPrinterDevices({
          deviceConfigs: companyDeviceConfigs,
          companyId: currentCompany?.id,
          managerDeviceId: storagedDevice?.id,
        }),
        {
          attachedSupported: backgroundPrintsAttachedPrinters({
            platform: Platform.OS,
            module: NativeModules?.BackgroundRuntime,
          }),
          isAttached: isDeviceAttachedPrinter,
        },
      ),
    [companyDeviceConfigs, currentCompany?.id, storagedDevice?.id],
  );
  const isWebDevice = useMemo(
    () => isWebRuntimeDevice(storagedDevice),
    [storagedDevice],
  );
  const spoolDeviceIds = useMemo(
    () =>
      resolveSpoolDeviceIdsForRuntime({
        runtimeDeviceId: storagedDevice?.id,
        runtimeDeviceType,
        isWebRuntime: isWebDevice,
        managedPrinters,
        includeLocalDevice: canUseLocalCieloPrint,
      }),
    [
      canUseLocalCieloPrint,
      isWebDevice,
      managedPrinters,
      runtimeDeviceType,
      storagedDevice?.id,
    ],
  );
  const shouldHandleSpool = useMemo(
    () => spoolDeviceIds.length > 0,
    [spoolDeviceIds],
  );
  const resolveManagedPrinter = useCallback(
    printJob => {
      const targetDeviceId = resolveTargetDevice(printJob);
      return (
        managedPrinters.find(
          printer => normalizeDeviceId(printer?.device) === targetDeviceId,
        ) || null
      );
    },
    [managedPrinters, resolveTargetDevice],
  );
  const loadOpenSpools = useCallback(async () => {
    if (!shouldHandleSpool) {
      pendingAckSpoolsRef.current.clear();
      clearAckRetry();
      printActions.setItems([]);
      printActions.setReload(false);
      return [];
    }
    const deviceIds = Array.from(new Set(spoolDeviceIds.filter(Boolean)));

    if (deviceIds.length === 0) {
      pendingAckSpoolsRef.current.clear();
      clearAckRetry();
      printActions.setItems([]);
      printActions.setReload(false);
      return [];
    }

    try {
      const mergedSpools = await fetchOpenSpoolsForDevices(api, deviceIds);
      syncPendingSpoolAcks(mergedSpools);
      printActions.setItems(mergedSpools);
      return mergedSpools;
    } finally {
      printActions.setReload(false);
    }
  }, [
    clearAckRetry,
    printActions,
    shouldHandleSpool,
    spoolDeviceIds,
    syncPendingSpoolAcks,
  ]);
  const removeSpoolFromQueue = useCallback(
    spoolId => {
      if (!spoolId) {
        const nextQueue = [...(spoolRef.current || [])];
        nextQueue.shift();
        spoolRef.current = nextQueue;
        printActions.setItems(nextQueue);
        return;
      }
      const nextQueue = (spoolRef.current || []).filter(
        item => resolveSpoolId(item) !== spoolId,
      );
      spoolRef.current = nextQueue;
      printActions.setItems(nextQueue);
    },
    [printActions, resolveSpoolId],
  );
  const getSpoolData = useCallback(
    async printJob => {
      const spoolId = resolveSpoolId(printJob);
      if (!spoolId) {
        return printJob || null;
      }

      try {
        return await printActions.get(spoolId);
      } catch (e) {
        return printJob || null;
      }
    },
    [printActions, resolveSpoolId],
  );
  const printManagedSpool = useCallback(
    async (printJob, spoolData) => {
      const managedPrinter = resolveManagedPrinter(spoolData || printJob);
      return printOnManagedNetworkPrinter({
        managedPrinter,
        content: spoolData?.file?.content,
      });
    },
    [resolveManagedPrinter],
  );
  const processResolvedSpool = useCallback(
    async ({printJob, spoolData, removeFromQueue = false}) => {
      const spoolId = resolveSpoolId(spoolData || printJob);
      if (spoolId && hasPendingSpoolAck(spoolId)) {
        try {
          await finalizeSpoolAck(spoolId);
          if (removeFromQueue) {
            removeSpoolFromQueue(spoolId);
          }
          return {spoolId, printed: true, ackPending: false};
        } catch (ackError) {
          scheduleAckRetry();
          return {
            spoolId,
            printed: true,
            ackPending: true,
            error: ackError?.message || '',
          };
        }
      }

      if (!spoolData?.file?.content) {
        if (removeFromQueue) {
          removeSpoolFromQueue(spoolId);
        }
        return {spoolId, printed: false};
      }
      // Server-side reservation: only one device prints a spool (api-platform-common#200).
      if (spoolId) {
        const claim = await claimSpoolForPrint(api, spoolId, storagedDevice?.id);
        if (claim === SPOOL_CLAIM_TAKEN) {
          if (removeFromQueue) removeSpoolFromQueue(spoolId);
          return {spoolId, printed: false, claimedByOther: true};
        }
      }
      try {
        const managedPrinterPrinted = await printManagedSpool(printJob, spoolData);

        if (!managedPrinterPrinted) {
          if (!canUseLocalCieloPrint) {
            throw new Error(
              global.t?.t('orders', 'message', 'localPrintUnavailable') ||
                'Este equipamento nao pode imprimir localmente. Configure uma impressora de rede.',
            );
          }

          await printOnLocalCielo(spoolData.file.content);
        }
      } catch (printError) {
        if (spoolId) await releaseSpoolClaim(api, spoolId, storagedDevice?.id);
        throw printError;
      }

      if (spoolId) {
        rememberPendingSpoolAck(spoolId);
        try {
          await finalizeSpoolAck(spoolId);
        } catch (ackError) {
          scheduleAckRetry();
          return {
            spoolId,
            printed: true,
            ackPending: true,
            error: ackError?.message || '',
          };
        }
      }

      if (removeFromQueue) {
        removeSpoolFromQueue(spoolId);
      }
      return {spoolId, printed: true};
    },
    [
      finalizeSpoolAck,
      hasPendingSpoolAck,
      canUseLocalCieloPrint,
      printManagedSpool,
      removeSpoolFromQueue,
      rememberPendingSpoolAck,
      resolveSpoolId,
      scheduleAckRetry,
      storagedDevice?.id,
    ],
  );
  const resolveRequestedTargetDevice = useCallback(
    printJob => resolveRequestedTargetDeviceId(printJob, storagedDevice?.id),
    [storagedDevice?.id],
  );
  const resolveRequestedTargetDeviceType = useCallback(
    printJob => resolveRequestedTargetDeviceTypeValue(printJob),
    [],
  );
  const goPrint = useCallback(
    async printJob => {
      if (isPrintingRef.current) {
        return;
      }
      const spoolId = resolveSpoolId(printJob);
      if (!spoolId) {
        removeSpoolFromQueue(null);
        return;
      }

      isPrintingRef.current = true;

      try {
        const data = await getSpoolData(printJob);
        await processResolvedSpool({
          printJob,
          spoolData: data,
          removeFromQueue: true,
        });
      } catch (e) {
        printActions.setError(
          e?.message || global.t?.t('orders', 'message', 'printProcessingError'),
        );
        removeSpoolFromQueue(spoolId);
      } finally {
        isPrintingRef.current = false;
      }
    },
    [
      getSpoolData,
      printActions,
      processResolvedSpool,
      removeSpoolFromQueue,
      resolveSpoolId,
    ],
  );
  const executePrintRequest = useCallback(
    async printJob => {
      const requestKey = String(printJob?.requestKey || '').trim();
      const normalizedPrintType = String(
        printJob?.type || printJob?.printType || '',
      )
        .trim()
        .toLowerCase();

      if (requestKey) {
        printActions.setActiveRequestKey(requestKey);
      }

      printActions.setLastCompletedRequest(null);

      try {
        if (normalizedPrintType === PRINT_JOB_TYPE_SPOOL) {
          const spoolData = await getSpoolData({
            spoolId: printJob?.spoolId,
            id: printJob?.spoolId,
          });
          const result = await processResolvedSpool({
            printJob,
            spoolData,
            removeFromQueue: false,
          });

          printActions.setLastCompletedRequest({
            requestKey,
            status: 'success',
            completedAt: Date.now(),
            ackPending: result?.ackPending === true,
            spoolId: result?.spoolId || null,
            targetDeviceId: normalizeDeviceId(spoolData?.device?.device),
          });
          return;
        }
        const targetDeviceId = resolveRequestedTargetDevice(printJob);
        const targetDeviceType = resolveRequestedTargetDeviceType(printJob);

        if (!targetDeviceId) {
          throw new Error(
            global.t?.t('orders', 'title', 'selectPrinter') ||
              'Selecione a impressora.',
          );
        }

        await executeRemotePrintRequest({
          printActions,
          printJob: {
            ...printJob,
            type: normalizedPrintType,
          },
          targetDeviceId,
          targetDeviceType,
          currentCompanyId: printJob?.companyId || currentCompany?.id,
        });

        if (
          shouldHandleSpool &&
          spoolDeviceIds.includes(normalizeDeviceId(targetDeviceId))
        ) {
          markPrintCommand();
          printActions.setReload(true);
        }

        printActions.setLastCompletedRequest({
          requestKey,
          status: 'success',
          completedAt: Date.now(),
          targetDeviceId,
        });
      } catch (e) {
        const errorMessage =
          e?.message || global.t?.t('orders', 'message', 'printProcessingError');
        printActions.setError(errorMessage);
        printActions.setLastCompletedRequest({
          requestKey,
          status: 'error',
          completedAt: Date.now(),
          error: errorMessage,
        });
      } finally {
        if (requestKey) {
          printActions.setActiveRequestKey('');
        }
      }
    },
    [
      currentCompany?.id,
      getSpoolData,
      markPrintCommand,
      printActions,
      processResolvedSpool,
      resolveRequestedTargetDevice,
      resolveRequestedTargetDeviceType,
      shouldHandleSpool,
      spoolDeviceIds,
    ],
  );
  usePrintSpoolEffects({
    currentCompanyId: currentCompany?.id,
    printActions,
    shouldHandleSpool,
    loadOpenSpools,
    reload,
    websocketConnected: websocketSummary?.connected,
    lastPrintCommandAt,
    connectedPollTimeoutRef,
    print,
    executePrintRequest,
    spoolRef,
    isPrintingRef,
    goPrint,
    spool,
    clearAckRetry,
    message,
    messages,
    markPrintCommand,
  });
  return null;
};

export default PrintService;
// TODO(store-first): quando este arquivo for mexido, mover a leitura para stores, remover api.fetch e evitar repassar dados em objetos quando o store ja resolver isso.
