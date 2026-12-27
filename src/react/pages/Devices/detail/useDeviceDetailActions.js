import { appendScreenMetrics } from '@controleonline/ui-common/src/react/utils/screenMetrics';
import { useCallback, useEffect } from 'react';

import { DEVICE_ANDROID_KIOSK_ENABLED_CONFIG_KEY, POS_AUTO_PRINT_ENABLED_CONFIG_KEY, POS_CASH_MANAGEMENT_MODE_CONFIG_KEY, POS_CHECK_ORDER_MANAGEMENT_MODE_CONFIG_KEY, POS_CHECK_ORDER_MANAGEMENT_MODE_MANAGE, POS_CHECK_ORDER_TYPE_CONFIG_KEY, POS_CHECK_ORDER_TYPE_NONE, POS_CHECK_ORDER_TYPE_STAMP, POS_OPERATION_MODE_COUNTER, POS_OPERATION_MODE_CONFIG_KEY, POS_PRODUCT_SHOWCASE_CONFIG_KEY, resolvePosCheckOrderType, resolvePosCheckOrderTypeForShop } from '@controleonline/ui-common/src/react/config/deviceConfigBootstrap';
import { normalizeEntityId, PAYMENT_TYPE_IDS_CONFIG_KEY, PDV_PRINTER_ENABLED_CONFIG_KEY, ORDER_PAYMENT_DEVICE_CONFIG_KEY, POS_GATEWAY_CONFIG_KEY } from '@controleonline/ui-common/src/react/utils/paymentDevices';

import { PDV_TAB_MOVEMENT } from './deviceDetailConstants';
import { confirm } from './deviceDetailHelpers';

import { buildDeviceAliasStoreUpdates } from '@controleonline/ui-common/src/react/utils/deviceAliasSync';
import {deviceConfigText as dt} from '../../../utils/deviceConfigTexts';

export default function useDeviceDetailActions(deps) {
  const {
    runtimeDevice, runtimeDeviceConfig,
    navigation, deviceId, deviceConfigStore, messageApi, websocketActions, runtimeCompanyConfigs, showSystemError, loyaltyCouponsEnabled, currentCompany, currentDevice, currentDeviceConfig, deviceString, deviceType,
    normalizedInitialConfigs, initialAlias, isDisplayDevice, isPdvDevice, actionsRef, stampAutoDisableSignatureRef, brandColors, products, setProducts, productShowcases, setProductShowcases, companyDeviceConfigs,
    setCompanyDeviceConfigs, inflowData, setInflowData, configs, setConfigs, loadingConfigData, setLoadingConfigData, loadingCompanyDeviceConfigs, setLoadingCompanyDeviceConfigs, loadingMovementData, setLoadingMovementData, actionLoading,
    setActionLoading, activePdvTab, setActivePdvTab, savingPaymentTarget, setSavingPaymentTarget, savingPdvSettings, setSavingPdvSettings, savingPaymentTypes, setSavingPaymentTypes, savingPosOperationMode, setSavingPosOperationMode, savingProductShowcase,
    setSavingProductShowcase, savingLauncherMode, setSavingLauncherMode, savingAlertSound, setSavingAlertSound, savingOrderVisibility, setSavingOrderVisibility, savingDeviceDeliverySettings, setSavingDeviceDeliverySettings, savingRuntimeDebugInfo, setSavingRuntimeDebugInfo, sendingCatalogRefresh,
    setSendingCatalogRefresh, loadingProductShowcases, setLoadingProductShowcases, search, setSearch, devicePaymentTarget, setDevicePaymentTarget, pdvGateway, setPdvGateway, pdvPrinterEnabled, setPdvPrinterEnabled, posOperationMode,
    setPosOperationMode, productShowcaseId, setProductShowcaseId, androidKioskEnabled, setAndroidKioskEnabled, androidLauncherEnabled, setAndroidLauncherEnabled, counterAutoPrintEnabled, setCounterAutoPrintEnabled, counterPrintMode, setCounterPrintMode, counterCashManagementMode,
    setCounterCashManagementMode, checkOrderType, setCheckOrderType, checkOrderManagementMode, setCheckOrderManagementMode, deviceOrderVisibility, setDeviceOrderVisibility, deviceDeliveryEnabled, setDeviceDeliveryEnabled, deviceAlertSoundEnabled, setDeviceAlertSoundEnabled, deviceAlertSoundUrl,
    setDeviceAlertSoundUrl, deviceRuntimeDebugInfoEnabled, setDeviceRuntimeDebugInfoEnabled, linkedDisplayId, setLinkedDisplayId, displayPrinterId, setDisplayPrinterId, displayAllowPrinterChange, setDisplayAllowPrinterChange, displayAutoPrintProductEnabled, setDisplayAutoPrintProductEnabled, savingDisplayPrintingConfig,
    setSavingDisplayPrintingConfig, hasLoadedCurrentConfig, setHasLoadedCurrentConfig, hasLoadedCompanyConfigs, setHasLoadedCompanyConfigs, hasLoadedMovementData, setHasLoadedMovementData, hasLoadedCurrentConfigRef, hasLoadedCompanyConfigsRef, hasLoadedMovementDataRef, hasInitializedPdvTabRef, alias,
    setAlias, editingAlias, setEditingAlias, aliasInput, setAliasInput, savingAlias, setSavingAlias, removingDevice, setRemovingDevice, aliasInputRef, skipAliasSyncFromStoreRef, isOpen,
    hasLocalPaymentGateway, paymentDeviceOptions, displayOptions, printerOptions, selectedPosOperationModeOption, pickerMode, packageVersion, appVersion, runtimeDeviceId, runtimeDeviceType, isEditingRuntimeDevice, resolveDeviceContext,
    loadMovementData, refreshCurrentConfig, loadCompanyConfigs, loadProductShowcases, ensureActiveTabData, ensureActiveTabDataRef,
  } = deps;
  const handleToggle = useCallback(() => {
    if (!isPdvDevice) {
      return;
    }

    const msg = isOpen ? 'Deseja fechar o caixa?' : 'Deseja abrir o caixa?';
    confirm(msg, async () => {
      setActionLoading(true);
      try {
        const action = isOpen
          ? actionsRef.current.invoiceActions.closeCashRegister
          : actionsRef.current.invoiceActions.openCashRegister;
        await action({ device: deviceString, provider: currentCompany.id });
        await refreshCurrentConfig();
        if (activePdvTab === PDV_TAB_MOVEMENT || hasLoadedMovementData) {
          await loadMovementData();
        }
      } catch (error) {
        showSystemError(
          error,
          dt('message', 'updateCashRegisterError'),
        );
      } finally {
        setActionLoading(false);
      }
    });
  }, [
    activePdvTab,
    currentCompany?.id,
    deviceString,
    hasLoadedMovementData,
    isOpen,
    isPdvDevice,
    loadMovementData,
    refreshCurrentConfig,
    showSystemError,
  ]);

  const startEditAlias = useCallback(() => {
    setAliasInput(alias);
    setEditingAlias(true);
    setTimeout(() => aliasInputRef.current?.focus(), 80);
  }, [alias]);

  const cancelEditAlias = useCallback(() => {
    setEditingAlias(false);
    setAliasInput(alias);
  }, [alias]);

  const saveAlias = useCallback(async () => {
    const trimmed = aliasInput.trim();
    if (!trimmed || trimmed === alias || !deviceId) {
      cancelEditAlias();
      return;
    }
    setSavingAlias(true);
    try {
      const savedDevice = await actionsRef.current.deviceActions.save({
        id: deviceId,
        alias: trimmed,
      });
      const nextAlias = String(savedDevice?.alias || trimmed).trim();

      // ui-common#334: the alias goes to the device shown here; the runtime items only when it is
      // this device (setDetailDevice/setDetailDeviceConfig decide).
      const { mergedDevice, nextDeviceConfig } = buildDeviceAliasStoreUpdates({
        deviceId,
        nextAlias,
        runtimeDevice: currentDevice,
        runtimeDeviceConfig: currentDeviceConfig,
        savedDevice,
        normalizeEntityId,
      });
      actionsRef.current.setDetailDevice?.(mergedDevice);
      if (nextDeviceConfig) {
        actionsRef.current.setDetailDeviceConfig?.(nextDeviceConfig);
      }

      skipAliasSyncFromStoreRef.current = true;
      setAlias(nextAlias);
      setAliasInput(nextAlias);
      setEditingAlias(false);
    } catch (error) {
      showSystemError(error, dt('message', 'saveDeviceNameError'));
      cancelEditAlias();
    } finally {
      setSavingAlias(false);
    }
  }, [aliasInput, alias, deviceId, cancelEditAlias, currentDevice, currentDeviceConfig, showSystemError]);

  const confirmRemoveDevice = useCallback(() => {
    if (!deviceId || removingDevice) {
      return;
    }
    const label = String(alias || deviceString || deviceId).trim();
    const message = `Tem certeza que deseja excluir o device "${label}"? Esta ação não pode ser desfeita.`;
    // Use web-safe confirm() (window.confirm on web; Alert.alert on native).
    // Alert.alert alone is a no-op on Manager web — root cause of "click does nothing".
    confirm(message, async () => {
      setRemovingDevice(true);
      try {
        await actionsRef.current.deviceActions.remove(deviceId);
        if (navigation?.canGoBack?.()) {
          navigation.goBack();
        } else {
          navigation.navigate('DevicesIndex');
        }
      } catch (error) {
        showSystemError(error, dt('message', 'deleteDeviceError'));
      } finally {
        setRemovingDevice(false);
      }
    });
  }, [deviceId, removingDevice, alias, deviceString, navigation, showSystemError]);

  const saveDevicePaymentTarget = useCallback(async (override = {}) => {
    const nextDevicePaymentTarget =
      override.devicePaymentTarget ?? devicePaymentTarget;

    if (!currentCompany?.id || !deviceString) {
      return;
    }

    setSavingPaymentTarget(true);
    try {
      await actionsRef.current.deviceConfigActions.addDeviceConfigs({
        device: deviceString,
        configs: JSON.stringify({
          [ORDER_PAYMENT_DEVICE_CONFIG_KEY]: nextDevicePaymentTarget || '',
        }),
        people: '/people/' + currentCompany.id,
        type: deviceType,
      });
      await refreshCurrentConfig();
    } catch (error) {
      showSystemError(
        error,
        dt('message', 'savePaymentDeviceError'),
      );
    } finally {
      setSavingPaymentTarget(false);
    }
  }, [currentCompany?.id, devicePaymentTarget, deviceString, deviceType, refreshCurrentConfig, showSystemError]);

  const savePdvSettings = useCallback(async (override = {}) => {
    const nextPdvGateway = override.pdvGateway ?? pdvGateway;
    const nextPdvPrinterEnabled =
      override.pdvPrinterEnabled ?? pdvPrinterEnabled;

    if (
      !isPdvDevice ||
      !currentCompany?.id ||
      !deviceString ||
      savingPdvSettings
    ) {
      return;
    }

    setSavingPdvSettings(true);
    try {
      await actionsRef.current.deviceConfigActions.addDeviceConfigs({
        device: deviceString,
        configs: JSON.stringify({
          [POS_GATEWAY_CONFIG_KEY]: nextPdvGateway || '',
          [PDV_PRINTER_ENABLED_CONFIG_KEY]: nextPdvPrinterEnabled ? '1' : '0',
        }),
        people: '/people/' + currentCompany.id,
        type: deviceType,
      });
      await refreshCurrentConfig();
    } catch (error) {
      showSystemError(
        error,
        dt('message', 'savePdvPaymentConfigError'),
      );
    } finally {
      setSavingPdvSettings(false);
    }
  }, [
    currentCompany?.id,
    deviceString,
    deviceType,
    isPdvDevice,
    pdvGateway,
    pdvPrinterEnabled,
    refreshCurrentConfig,
    savingPdvSettings,
    showSystemError,
  ]);

  const saveProductShowcaseConfig = useCallback(async (override = {}) => {
    const nextProductShowcaseId =
      override.productShowcaseId ?? productShowcaseId;

    if (!currentCompany?.id || !deviceString || savingProductShowcase) {
      return;
    }

    setSavingProductShowcase(true);
    try {
      await actionsRef.current.deviceConfigActions.addDeviceConfigs({
        device: deviceString,
        configs: JSON.stringify({
          [POS_PRODUCT_SHOWCASE_CONFIG_KEY]: nextProductShowcaseId || '',
        }),
        people: '/people/' + currentCompany.id,
        type: deviceType,
      });
      await refreshCurrentConfig();
    } catch (error) {
      showSystemError(
        error,
        dt('message', 'saveShowcaseError'),
      );
    } finally {
      setSavingProductShowcase(false);
    }
  }, [
    currentCompany?.id,
    deviceString,
    deviceType,
    productShowcaseId,
    refreshCurrentConfig,
    savingProductShowcase,
    showSystemError,
  ]);

  const savePaymentTypeConfigs = useCallback(
    async nextSelectedPaymentTypeIds => {
      if (
        !currentCompany?.id ||
        !deviceString ||
        savingPaymentTypes
      ) {
        return;
      }

      setSavingPaymentTypes(true);
      try {
        const nextConfigs = appendScreenMetrics({
          ...(configs || {}),
          [PAYMENT_TYPE_IDS_CONFIG_KEY]: nextSelectedPaymentTypeIds,
          'config-version': appVersion,
        });

        await actionsRef.current.deviceConfigActions.addDeviceConfigs({
          device: deviceString,
          configs: JSON.stringify(nextConfigs),
          people: '/people/' + currentCompany.id,
          type: deviceType,
        });

        actionsRef.current.setDetailDeviceConfig({
          ...(currentDeviceConfig || {}),
          configs: nextConfigs,
          device:
            currentDeviceConfig?.device ||
            currentDevice ||
            {device: deviceString, type: deviceType},
          people:
            currentDeviceConfig?.people ||
            `/people/${currentCompany.id}`,
          type:
            currentDeviceConfig?.type ||
            deviceType,
        });
        setConfigs(nextConfigs);
      } catch (error) {
        showSystemError(
          error,
          dt('message', 'savePaymentTypesError'),
        );
      } finally {
        setSavingPaymentTypes(false);
      }
    },
    [
      currentCompany?.id,
      appVersion,
      configs,
      currentDevice,
      currentDeviceConfig,
      deviceString,
      deviceType,
      savingPaymentTypes,
      showSystemError,
    ],
  );

  const savePosOperationMode = useCallback(async (override = {}) => {
    const nextPosOperationMode =
      override.posOperationMode ?? posOperationMode;
    const nextAndroidKioskEnabled =
      override.androidKioskEnabled ?? androidKioskEnabled;
    const nextCheckOrderType =
      override.checkOrderType ?? checkOrderType;
    const nextCheckOrderManagementMode =
      override.checkOrderManagementMode ?? checkOrderManagementMode;
    const nextCounterAutoPrintEnabled =
      override.counterAutoPrintEnabled ?? counterAutoPrintEnabled;
    const nextCounterPrintMode =
      override.counterPrintMode ?? counterPrintMode;
    const nextCounterCashManagementMode =
      override.counterCashManagementMode ?? counterCashManagementMode;

    if (
      !isPdvDevice ||
      !currentCompany?.id ||
      !deviceString ||
      savingPosOperationMode
    ) {
      return;
    }

    setSavingPosOperationMode(true);
    try {
      const nextOperationConfigs = {
        [POS_OPERATION_MODE_CONFIG_KEY]: nextPosOperationMode,
        [DEVICE_ANDROID_KIOSK_ENABLED_CONFIG_KEY]: nextAndroidKioskEnabled
          ? '1'
          : '0',
        [POS_CHECK_ORDER_TYPE_CONFIG_KEY]: nextCheckOrderType,
        [POS_CHECK_ORDER_MANAGEMENT_MODE_CONFIG_KEY]:
          nextCheckOrderType === POS_CHECK_ORDER_TYPE_NONE
            ? POS_CHECK_ORDER_MANAGEMENT_MODE_MANAGE
            : nextCheckOrderManagementMode,
      };

      if (nextPosOperationMode === POS_OPERATION_MODE_COUNTER) {
        nextOperationConfigs[POS_AUTO_PRINT_ENABLED_CONFIG_KEY] =
          nextCounterAutoPrintEnabled ? '1' : '0';
        nextOperationConfigs['print-mode'] = nextCounterPrintMode;
        nextOperationConfigs[POS_CASH_MANAGEMENT_MODE_CONFIG_KEY] =
          nextCounterCashManagementMode;
      }

      await actionsRef.current.deviceConfigActions.addDeviceConfigs({
        device: deviceString,
        configs: JSON.stringify(nextOperationConfigs),
        people: '/people/' + currentCompany.id,
        type: deviceType,
      });
      await refreshCurrentConfig();
    } catch (error) {
      showSystemError(
        error,
        dt('message', 'savePosOperationError'),
      );
    } finally {
      setSavingPosOperationMode(false);
    }
  }, [
    currentCompany?.id,
    checkOrderManagementMode,
    checkOrderType,
    counterAutoPrintEnabled,
    counterCashManagementMode,
    counterPrintMode,
    deviceString,
    deviceType,
    androidKioskEnabled,
    isPdvDevice,
    posOperationMode,
    refreshCurrentConfig,
    savingPosOperationMode,
    showSystemError,
  ]);

  useEffect(() => {
    if (!isPdvDevice || !currentCompany?.id || !deviceString) {
      return;
    }

    const rawCheckOrderType = resolvePosCheckOrderType(configs);
    const nextCheckOrderType = resolvePosCheckOrderTypeForShop(
      configs,
      runtimeCompanyConfigs,
    );

    if (
      rawCheckOrderType !== POS_CHECK_ORDER_TYPE_STAMP ||
      nextCheckOrderType !== POS_CHECK_ORDER_TYPE_NONE ||
      savingPosOperationMode
    ) {
      stampAutoDisableSignatureRef.current = '';
      return;
    }

    const signature = [
      currentCompany?.id,
      deviceString,
      rawCheckOrderType,
      loyaltyCouponsEnabled ? '1' : '0',
      String(configs?.['config-version'] || ''),
    ].join(':');

    if (stampAutoDisableSignatureRef.current === signature) {
      return;
    }

    stampAutoDisableSignatureRef.current = signature;

    setCheckOrderType(POS_CHECK_ORDER_TYPE_NONE);
    setCheckOrderManagementMode(POS_CHECK_ORDER_MANAGEMENT_MODE_MANAGE);
    savePosOperationMode({
      checkOrderType: POS_CHECK_ORDER_TYPE_NONE,
      checkOrderManagementMode: POS_CHECK_ORDER_MANAGEMENT_MODE_MANAGE,
    });
  }, [
    configs,
    currentCompany?.id,
    deviceString,
    isPdvDevice,
    loyaltyCouponsEnabled,
    savePosOperationMode,
    savingPosOperationMode,
    runtimeCompanyConfigs,
  ]);

  return {
    handleToggle,
    startEditAlias,
    cancelEditAlias,
    saveAlias,
    confirmRemoveDevice,
    saveDevicePaymentTarget,
    savePdvSettings,
    saveProductShowcaseConfig,
    savePaymentTypeConfigs,
    savePosOperationMode,
  };
}
