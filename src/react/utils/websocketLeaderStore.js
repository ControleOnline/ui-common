import {normalizeText} from '@controleonline/ui-common/src/react/utils/socketRuntimePipeline';

/*
 * @agents Leader bookkeeping for websocketSharedRuntime (split out for ui-common#383):
 * priority between tabs, the localStorage lease record and the in-memory descriptor of the
 * tab currently believed to be the leader. Covered by websocketSharedRuntime.test.mjs.
 */

// The oldest runtime wins; instanceId breaks ties so every tab reaches the same answer.
export const compareRuntimePriority = (left, right) => {
  const leftStarted = Number(left?.startedAt || 0);
  const rightStarted = Number(right?.startedAt || 0);

  if (leftStarted !== rightStarted) {
    return leftStarted - rightStarted;
  }

  return String(left?.instanceId || '').localeCompare(
    String(right?.instanceId || ''),
  );
};

export const isHigherPriorityRuntime = (candidate, current) =>
  compareRuntimePriority(candidate, current) < 0;

export const createLeaderRecordStore = ({
  storageKey,
  instanceId,
  startedAt,
  leaseMs,
  now,
  getDeviceId,
  storage = typeof localStorage !== 'undefined' ? localStorage : null,
}) => {
  const read = () => {
    if (!storage) {
      return null;
    }

    try {
      const raw = storage.getItem(storageKey);
      if (!raw) {
        return null;
      }

      const parsed = JSON.parse(raw);
      if (!parsed?.instanceId) {
        return null;
      }

      return parsed;
    } catch {
      return null;
    }
  };

  const write = record => {
    if (!storage || !record?.instanceId) {
      return;
    }

    try {
      storage.setItem(storageKey, JSON.stringify(record));
    } catch {
      // localStorage may be unavailable in privacy modes.
    }
  };

  const clear = instanceIdToClear => {
    if (!storage) {
      return;
    }

    try {
      const currentRecord = read();
      if (!currentRecord || currentRecord.instanceId === instanceIdToClear) {
        storage.removeItem(storageKey);
      }
    } catch {
      // noop
    }
  };

  const build = (state = 'claiming', reason = '') => ({
    instanceId,
    startedAt,
    state,
    reason,
    updatedAt: now(),
    leaseMs,
    deviceId: normalizeText(getDeviceId()),
  });

  const isActive = record => {
    if (!record?.instanceId) {
      return false;
    }

    const recordLeaseMs = Number(record.leaseMs || 0) || leaseMs;
    const updatedAt = Number(record.updatedAt || 0);
    return updatedAt > 0 && now() - updatedAt <= recordLeaseMs;
  };

  // A live record of another tab: the caller should follow it instead of claiming.
  const readActiveForeign = () => {
    const record = read();
    return record && isActive(record) && record.instanceId !== instanceId
      ? record
      : null;
  };

  return {build, clear, isActive, read, readActiveForeign, write};
};

export const createLeaderTracker = ({now}) => {
  let descriptor = null;

  const remember = candidate => {
    if (!candidate?.instanceId) {
      return;
    }

    const nextDescriptor = {
      instanceId: candidate.instanceId,
      startedAt: Number(candidate.startedAt || 0),
      lastSeenAt: Number(candidate.lastSeenAt || now()),
    };

    if (
      !descriptor ||
      nextDescriptor.instanceId === descriptor.instanceId ||
      isHigherPriorityRuntime(nextDescriptor, descriptor)
    ) {
      descriptor = nextDescriptor;
    } else {
      descriptor = {
        ...descriptor,
        lastSeenAt: Math.max(descriptor.lastSeenAt || 0, now()),
      };
    }
  };

  const rememberRecord = record =>
    remember({
      instanceId: record.instanceId,
      startedAt: Number(record.startedAt || 0),
      lastSeenAt: Number(record.updatedAt || now()),
    });

  return {
    forget: () => {
      descriptor = null;
    },
    get: () => descriptor,
    remember,
    rememberRecord,
  };
};
