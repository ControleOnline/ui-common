// api-platform-integration#637: gateway model of the printers (off by default).
import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {filterPrinterOptionsForGateway} from '../../../react/utils/printerDevices.js';
import {claimSpoolForPrint} from '../../../react/utils/printSpoolUtils.js';

describe('gateway printer options (#637)', () => {
  const options = [
    {device: 'AA:BB', configs: {'print-gateway-device': 'tablet-440'}},
    {device: 'CC:DD', configs: {}},
    {device: 'tablet-440', configs: {}},
  ];

  it('is untouched when the model is off', () => {
    assert.equal(filterPrinterOptionsForGateway(options, {enabled: false}), options);
  });

  it('a phone sees only printers that have a gateway', () => {
    const list = filterPrinterOptionsForGateway(options, {enabled: true, currentDeviceId: 'celular-450'});
    assert.deepEqual(list.map(o => o.device), ['AA:BB']);
  });

  it('a device keeps itself as a printer', () => {
    const list = filterPrinterOptionsForGateway(options, {enabled: true, currentDeviceId: 'tablet-440'});
    assert.deepEqual(list.map(o => o.device), ['AA:BB', 'tablet-440']);
  });

  it('403 on the claim means another device is the gateway: skip', async () => {
    const api = {fetch: async () => { const e = new Error('no'); e.status = 403; throw e; }};
    assert.equal(await claimSpoolForPrint(api, 5, '450'), 'taken');
  });
});
