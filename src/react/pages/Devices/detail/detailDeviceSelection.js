/**
 * Device opened from Configurações > Dispositivos (ui-common#334).
 *
 * The `item` of the `device` and `device_config` stores is the device RUNNING the app: PrintService,
 * BackgroundRuntimeBridge (Android background service), KioskModeBridge and LauncherModeBridge read it.
 * Opening the detail of another device used to write that device into those items, so a tablet that
 * is a print server became the printer it opened and its native services were reconfigured with
 * another device's data — the app closed. The list now hands the tapped device over here and the
 * detail keeps it in its own state; the stores change only when the detail is of this device itself.
 * Pure module (no React, no stores), unit tested.
 */

let selection = null;

const digits = value => String(value ?? '').replace(/\D+/g, '');

/** Numeric id of an entity (`12`, `'12'`, `'/devices/12'`, `{id}` or `{'@id'}`); '' when none. */
export const entityIdOf = value =>
  digits(value && typeof value === 'object' ? value.id || value['@id'] : value);

/** Device string (the hardware id kept in `device.device`) of a device or a device config. */
export const deviceStringOf = value => {
  if (!value || typeof value !== 'object') return String(value ?? '').trim();
  const nested = value.device && typeof value.device === 'object' ? value.device : null;
  return String((nested ? nested.device : value.device) ?? '').trim();
};

export const setDetailDeviceSelection = ({device = null, deviceConfig = null} = {}) => {
  selection = {
    device: device && typeof device === 'object' ? device : {},
    deviceConfig: deviceConfig && typeof deviceConfig === 'object' ? deviceConfig : {},
  };
  return selection;
};

/** The device handed over by the list, only when it is the one of `deviceId` (route param). */
export const getDetailDeviceSelection = deviceId => {
  const wanted = entityIdOf(deviceId);
  if (!selection || !wanted) return null;
  const deviceIdOfSelection =
    entityIdOf(selection.device) || entityIdOf(selection.deviceConfig?.device);
  return deviceIdOfSelection === wanted ? selection : null;
};

export const clearDetailDeviceSelection = () => {
  selection = null;
};

/**
 * True when `candidate` (a device or a device config) is the device running the app. The runtime
 * device keeps its hardware id in `id` (local device) or `device`; the API device keeps it in `device`.
 */
export const isRuntimeDeviceRecord = (candidate, runtimeDevice) => {
  const runtimeString = String(runtimeDevice?.device || runtimeDevice?.id || '').trim();
  const candidateString = deviceStringOf(candidate);
  return Boolean(runtimeString) && Boolean(candidateString) && candidateString === runtimeString;
};

/**
 * Reads one device straight from the API. The store action `device.get` clears and replaces the
 * runtime `item`, so the detail screens must not use it for another device (ui-common#334).
 */
export const fetchDeviceRecord = (apiClient, deviceId) => {
  const id = entityIdOf(deviceId);
  if (!id || !apiClient?.fetch) return Promise.resolve(null);
  return apiClient.fetch('devices/' + id, {});
};
