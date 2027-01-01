import {normalizeText} from '@controleonline/ui-common/src/react/utils/socketRuntimeFooter';

/*
 * Connection-state snapshot of the shared realtime runtime (websocketSharedRuntime.js): what the
 * leader writes to the pipeline and relays to the other tabs. The socket reports full states; the
 * Firebase inbox only flips `firebaseConnected` (pipeline.setFirebaseConnected keeps the socket
 * fields). `onChange` is the runtime's broadcastState.
 */
export const createRuntimeStateSnapshot = ({pipeline, getDeviceId = () => '', onChange = () => {}}) => {
  let snapshot = pipeline?.getConnectionState?.() || null;

  const update = state => {
    snapshot = pipeline?.updateConnectionState?.(state) || state;
    return snapshot;
  };

  // Full connection state; the last-event counters carry over unless the caller overrides them.
  const full = ({status, attempts, error = null, code = null, reason = ''}) => ({
    connected: false,
    identified: false,
    status,
    attempts,
    updatedAt: new Date().toISOString(),
    device: normalizeText(getDeviceId()) || null,
    error,
    code,
    reason,
    lastEventAt: snapshot?.lastEventAt || null,
    lastEventCount: snapshot?.lastEventCount || 0,
    lastStores: snapshot?.lastStores || [],
    lastCompanies: snapshot?.lastCompanies || [],
  });

  const report = (fields, {partial = false} = {}) => {
    update(
      partial
        ? {connected: false, identified: false, ...fields, updatedAt: new Date().toISOString()}
        : full(fields),
    );
    onChange();
  };

  const setFirebaseConnected = connected => {
    if (typeof pipeline?.setFirebaseConnected === 'function') {
      snapshot = pipeline.setFirebaseConnected(connected);
    } else {
      snapshot = {...(snapshot || {}), firebaseConnected: Boolean(connected)};
    }
    onChange();
  };

  // Idle state without the last-event counters (leader stepping down); not relayed.
  const resetIdle = reason =>
    update({
      ...full({status: 'idle', attempts: 0, reason}),
      lastEventAt: null,
      lastEventCount: 0,
      lastStores: [],
      lastCompanies: [],
    });

  return {
    get: () => snapshot,
    set: next => {
      snapshot = next;
      return snapshot;
    },
    report,
    resetIdle,
    setFirebaseConnected,
  };
};
