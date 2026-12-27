// ui-common#334: opening a device's detail must never replace the device running the app.
import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  clearDetailDeviceSelection,
  deviceStringOf,
  entityIdOf,
  fetchDeviceRecord,
  getDetailDeviceSelection,
  isRuntimeDeviceRecord,
  setDetailDeviceSelection,
} from '../../../react/pages/Devices/detail/detailDeviceSelection.js';

const read = path => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

describe('detail device hand-over', () => {
  it('returns the tapped device only for its own id', () => {
    clearDetailDeviceSelection();
    setDetailDeviceSelection({
      device: {id: 77, device: 'AA:BB:CC:DD', type: 'PRINT'},
      deviceConfig: {id: 5, device: {id: 77, device: 'AA:BB:CC:DD'}, configs: {}},
    });
    assert.equal(getDetailDeviceSelection(77)?.device?.device, 'AA:BB:CC:DD');
    assert.equal(getDetailDeviceSelection('/devices/77')?.deviceConfig?.id, 5);
    assert.equal(getDetailDeviceSelection(78), null);
    assert.equal(getDetailDeviceSelection(''), null);
  });

  it('falls back to the device of the config when the device object has no id', () => {
    setDetailDeviceSelection({device: {}, deviceConfig: {device: {'@id': '/devices/9', device: 'tab-9'}}});
    assert.equal(getDetailDeviceSelection(9)?.deviceConfig?.device?.device, 'tab-9');
  });

  it('reads ids and hardware ids of devices and configs', () => {
    assert.equal(entityIdOf('/devices/12'), '12');
    assert.equal(entityIdOf({'@id': '/devices/3'}), '3');
    assert.equal(deviceStringOf({device: 'abc'}), 'abc');
    assert.equal(deviceStringOf({device: {device: 'xyz'}}), 'xyz');
  });
});

describe('runtime device check', () => {
  // The local runtime device keeps the hardware id in `id` (native) — never the API entity id.
  const runtime = {id: 'tablet-hw-1', type: 'MANAGER'};

  it('the tablet itself is the runtime device', () => {
    assert.equal(isRuntimeDeviceRecord({device: 'tablet-hw-1'}, runtime), true);
    assert.equal(isRuntimeDeviceRecord({device: {device: 'tablet-hw-1'}, configs: {}}, runtime), true);
  });

  it('a Bluetooth printer or another display is not', () => {
    assert.equal(isRuntimeDeviceRecord({device: 'AA:BB:CC:DD'}, runtime), false);
    assert.equal(isRuntimeDeviceRecord({device: {device: 'display-2'}}, runtime), false);
    assert.equal(isRuntimeDeviceRecord({}, runtime), false);
    assert.equal(isRuntimeDeviceRecord({device: 'x'}, {}), false);
  });
});

describe('device fetch without the store', () => {
  it('asks the API directly and never for an empty id', async () => {
    const calls = [];
    const api = {fetch: async (path, options) => { calls.push([path, options]); return {id: 4}; }};
    assert.deepEqual(await fetchDeviceRecord(api, '/devices/4'), {id: 4});
    assert.equal(await fetchDeviceRecord(api, ''), null);
    assert.deepEqual(calls, [['devices/4', {}]]);
  });
});

describe('no screen writes another device into the runtime items (source contract)', () => {
  it('the device list hands the tapped device over instead of setItem', () => {
    const source = read('react/pages/Devices/deviceTypes/shared.js');
    assert.doesNotMatch(source, /deviceStore\.actions\.setItem/);
    assert.doesNotMatch(source, /deviceConfigStore\.actions\.setItem/);
    assert.match(source, /setDetailDeviceSelection\(/);
  });

  it('the detail hooks go through setDetailDeviceConfig/setDetailDevice', () => {
    for (const file of ['useDeviceDetailLoaders.js', 'useDeviceDetailActions.js', 'useDeviceDetailSaves.js']) {
      const source = read(`react/pages/Devices/detail/${file}`);
      assert.doesNotMatch(source, /deviceConfigActions\.setItem\(/, file);
      assert.doesNotMatch(source, /deviceActions\.setItem/, file);
    }
  });

  it('no detail screen reads a device with the store get (it replaces the runtime item)', () => {
    assert.doesNotMatch(read('react/pages/Devices/detail/useDeviceDetailStateB.js'), /deviceActions\s*\.get\(/);
    assert.doesNotMatch(read('react/pages/PrinterDeviceDetailPage.js'), /deviceStore\.actions\.get\(/);
  });

  it('saving another device config does not replace the runtime config item', () => {
    const source = read('store/device_config/customActions.js');
    assert.match(source, /if \(!isSavedForRuntimeDevice\(\{data, updatedParams, storedDevice\}\)\)/);
  });

  it('both detail screens sit behind the error barrier', () => {
    assert.match(read('react/pages/DeviceDetailPage.js'), /withScreenErrorBoundary\(DeviceDetailScreen/);
    assert.match(read('react/pages/PrinterDeviceDetailPage.js'), /export default withScreenErrorBoundary\(PrinterDeviceDetailPage/);
  });
});
