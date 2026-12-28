import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {
  resolveSpoolId,
  extractCollectionMembers,
  mergeOpenSpoolCollections,
  resolveRequestedTargetDeviceId,
  resolveRequestedTargetDeviceTypeValue,
  claimSpoolForPrint,
  releaseSpoolClaim,
} from '../../../react/utils/printSpoolUtils.js';

describe('printSpoolUtils (#628 modularization)', () => {
  it('resolveSpoolId handles number, string, object and @id', () => {
    assert.equal(resolveSpoolId(12), 12);
    assert.equal(resolveSpoolId('spool/34'), 34);
    assert.equal(resolveSpoolId({id: 7}), 7);
    assert.equal(resolveSpoolId({'@id': '/spools/9'}), 9);
    assert.equal(resolveSpoolId(null), null);
  });

  it('extractCollectionMembers supports array, member, hydra:member', () => {
    assert.deepEqual(extractCollectionMembers([1]), [1]);
    assert.deepEqual(extractCollectionMembers({member: [2]}), [2]);
    assert.deepEqual(extractCollectionMembers({'hydra:member': [3]}), [3]);
    assert.deepEqual(extractCollectionMembers({}), []);
  });

  it('mergeOpenSpoolCollections dedupes and sorts by id', () => {
    const merged = mergeOpenSpoolCollections([
      [{id: 3}, {id: 1}],
      [{id: 1}, {id: 2}],
    ]);
    assert.deepEqual(
      merged.map(s => s.id),
      [1, 2, 3],
    );
  });

  it('resolveRequestedTargetDeviceId prefers explicit fields', () => {
    assert.equal(
      resolveRequestedTargetDeviceId({targetDeviceId: 5}, 9),
      '5',
    );
    assert.equal(resolveRequestedTargetDeviceId({}, 9), '9');
  });

  it('resolveRequestedTargetDeviceTypeValue normalizes type', () => {
    assert.equal(
      resolveRequestedTargetDeviceTypeValue({targetDeviceType: 'pdv'}),
      'PDV',
    );
  });

  const fakeServer = () => {
    const owner = {};
    return {
      calls: [],
      async fetch(url, options) {
        this.calls.push(url);
        const id = url.split('/')[2];
        if (url.endsWith('/claim')) {
          if (owner[id] && owner[id] !== options.body.device) {
            const e = new Error('conflict');
            e.status = 409;
            throw e;
          }
          owner[id] = options.body.device;
          return {success: true};
        }
        delete owner[id];
        return {success: true};
      },
    };
  };

  it('two devices claiming the same spool: only one prints (#371)', async () => {
    const api = fakeServer();
    const tablet = await claimSpoolForPrint(api, 5, '440');
    const phone = await claimSpoolForPrint(api, 5, '450');
    assert.equal(tablet, 'claimed');
    assert.equal(phone, 'taken');
    await releaseSpoolClaim(api, 5, '440');
    assert.equal(await claimSpoolForPrint(api, 5, '450'), 'claimed');
  });

  it('old server without the route keeps the legacy behavior (404)', async () => {
    const api = {
      fetch: async () => {
        const e = new Error('not found');
        e.status = 404;
        throw e;
      },
    };
    assert.equal(await claimSpoolForPrint(api, 5, '440'), 'legacy');
  });

  it('other claim failures are rethrown so the spool stays queued', async () => {
    const api = {
      fetch: async () => {
        const e = new Error('boom');
        e.status = 500;
        throw e;
      },
    };
    await assert.rejects(() => claimSpoolForPrint(api, 5, '440'));
    await releaseSpoolClaim(api, 5, '440'); // never throws
  });
});
