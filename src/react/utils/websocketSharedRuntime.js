import {normalizeText} from '@controleonline/ui-common/src/react/utils/socketRuntimePipeline';
import {createMessageDeduper} from '@controleonline/ui-common/src/react/utils/realtimeFirebase';
import {
  compareRuntimePriority,
  createLeaderRecordStore,
  createLeaderTracker,
  isHigherPriorityRuntime,
} from '@controleonline/ui-common/src/react/utils/websocketLeaderStore';
import {createSocketConnection} from '@controleonline/ui-common/src/react/utils/websocketSocketConnection';

/*
 * @agents One realtime runtime per browser: the tabs elect a leader over BroadcastChannel + a
 * localStorage lease, only the leader keeps the socket (websocketSocketConnection.js) and the
 * Firebase inbox (realtimeFirebase.js) open, and it relays every payload to the other tabs.
 * Firebase-only mode: with an empty socketUrl the runtime still elects a leader and runs the
 * Firebase inbox; no socket is opened and nothing reconnects. The Firebase state goes to the
 * summary through pipeline.setFirebaseConnected (summary.connected = socket || Firebase).
 * Leader bookkeeping lives in websocketLeaderStore.js. Covered by websocketSharedRuntime.test.mjs.
 */

export {compareRuntimePriority, isHigherPriorityRuntime};

const DEFAULT_CHANNEL_NAME = 'controleonline:websocket-runtime';

export const createWebsocketSharedRuntime = ({
  socketUrl = '',
  getDeviceId = () => '',
  pipeline,
  BroadcastChannelImpl = typeof BroadcastChannel === 'function'
    ? BroadcastChannel
    : null,
  WebSocketImpl = typeof WebSocket !== 'undefined' ? WebSocket : null,
  now = () => Date.now(),
  setTimeoutImpl = setTimeout,
  clearTimeoutImpl = clearTimeout,
  claimDelayMs = 180,
  heartbeatMs = 2000,
  leaderStaleMs = 6000,
  reconnectBaseMs = 1500,
  reconnectMaxMs = 12000,
  connectTimeoutMs = 10000,
  channelName = DEFAULT_CHANNEL_NAME,
  // (onPayload, {onStateChange}) => listener; Firebase inbox (realtimeFirebase.js), only the
  // leader tab listens. Works with or without socketUrl.
  createRealtimeListener = null,
} = {}) => {
  const startedAt = now();
  const instanceId = `${startedAt}-${Math.random().toString(36).slice(2, 10)}`;
  const selfCandidate = {instanceId, startedAt};

  let channel = null;
  let claimTimer = null;
  let heartbeatTimer = null;
  let monitorTimer = null;
  let manualClose = false;
  let destroyed = false;
  let socketStateSnapshot = pipeline?.getConnectionState?.() || null;

  const leaderStore = createLeaderRecordStore({
    storageKey: `${channelName}:leader`,
    instanceId,
    startedAt,
    leaseMs: leaderStaleMs + heartbeatMs,
    now,
    getDeviceId,
  });
  const leader = createLeaderTracker({now});

  const clearTimer = timerId => {
    if (timerId) {
      clearTimeoutImpl(timerId);
    }

    return null;
  };

  const clearIntervalTimer = timerId => {
    if (timerId) {
      clearInterval(timerId);
    }

    return null;
  };

  const isLeader = () => {
    if (manualClose || destroyed) {
      return false;
    }

    if (!channel) {
      return true;
    }

    return leader.get()?.instanceId === instanceId;
  };

  const broadcast = message => {
    if (channel) {
      channel.postMessage(message);
    }
  };

  const broadcastState = () => {
    if (!channel || !socketStateSnapshot) {
      return;
    }

    broadcast({
      type: 'socket-state',
      state: socketStateSnapshot,
      instanceId,
      startedAt,
    });
  };

  const sendLeaderHeartbeat = () => {
    if (!channel) {
      return;
    }

    leaderStore.write(leaderStore.build('leader', 'heartbeat'));
    broadcast({
      type: 'leader-heartbeat',
      instanceId,
      startedAt,
      at: now(),
    });
  };

  const updateSocketState = state => {
    socketStateSnapshot = pipeline?.updateConnectionState?.(state) || state;
    return socketStateSnapshot;
  };

  // Full connection state; the last-event counters carry over unless the caller overrides them.
  const fullSocketState = ({status, attempts, error = null, code = null, reason = ''}) => ({
    connected: false,
    identified: false,
    status,
    attempts,
    updatedAt: new Date().toISOString(),
    device: normalizeText(getDeviceId()) || null,
    error,
    code,
    reason,
    lastEventAt: socketStateSnapshot?.lastEventAt || null,
    lastEventCount: socketStateSnapshot?.lastEventCount || 0,
    lastStores: socketStateSnapshot?.lastStores || [],
    lastCompanies: socketStateSnapshot?.lastCompanies || [],
  });

  const reportState = (fields, {partial = false} = {}) => {
    updateSocketState(
      partial
        ? {connected: false, identified: false, ...fields, updatedAt: new Date().toISOString()}
        : fullSocketState(fields),
    );
    broadcastState();
  };

  const deduper = createMessageDeduper({now});
  let realtime = null;

  // Websocket and Firebase deliver the same messages here. Repeats are dropped only while Firebase
  // is listening, so a websocket-only runtime behaves as before.
  const handlePayload = rawPayload => {
    if (deduper.seen(rawPayload) && realtime?.isActive()) {
      return null;
    }

    const nextState = pipeline?.processPayload?.(rawPayload);

    if (channel) {
      broadcast({
        type: 'socket-payload',
        payload: rawPayload,
        instanceId,
        startedAt,
      });
    }

    return nextState;
  };

  const connection = createSocketConnection({
    socketUrl,
    getDeviceId,
    WebSocketImpl,
    setTimeoutImpl,
    clearTimeoutImpl,
    reconnectBaseMs,
    reconnectMaxMs,
    connectTimeoutMs,
    isLeader,
    isDestroyed: () => destroyed,
    isManualClose: () => manualClose,
    onPayload: handlePayload,
    reportState,
  });

  const handleRealtimeState = connected => {
    if (destroyed || manualClose) {
      return;
    }

    if (typeof pipeline?.setFirebaseConnected === 'function') {
      socketStateSnapshot = pipeline.setFirebaseConnected(connected);
    } else {
      socketStateSnapshot = {...(socketStateSnapshot || {}), firebaseConnected: Boolean(connected)};
    }
    broadcastState();
  };

  realtime =
    createRealtimeListener?.(
      rawPayload => {
        if (destroyed || manualClose || !isLeader()) {
          return false;
        }

        handlePayload(rawPayload);
        return true;
      },
      {onStateChange: handleRealtimeState},
    ) || null;

  const relinquishLeadership = ({reason = 'step-down', broadcastRelease = true} = {}) => {
    if (!isLeader()) {
      return;
    }

    heartbeatTimer = clearTimer(heartbeatTimer);
    claimTimer = clearTimer(claimTimer);
    connection.cancelIdentify();
    monitorTimer = clearIntervalTimer(monitorTimer);
    connection.cancelReconnect({resetAttempts: true});
    realtime?.stop();
    connection.stop();

    // Not broadcast: the release message below tells the other tabs to take over.
    updateSocketState({
      ...fullSocketState({status: 'idle', attempts: 0, reason}),
      lastEventAt: null,
      lastEventCount: 0,
      lastStores: [],
      lastCompanies: [],
    });

    if (broadcastRelease) {
      broadcast({
        type: 'leader-release',
        instanceId,
        startedAt,
        reason,
      });
    }

    leaderStore.clear(instanceId);
    leader.forget();
  };

  const becomeLeader = ({reason = 'claim'} = {}) => {
    // Not isLeader(): without BroadcastChannel it is always true and nothing would ever start.
    if (destroyed || manualClose || leader.get()?.instanceId === instanceId) {
      return;
    }

    claimTimer = clearTimer(claimTimer);
    connection.cancelReconnect();

    // remember() keeps the oldest tab: a dead one (this page before a reload) would stay the leader
    // forever, and every realtime message would be refused.
    leader.forget();
    leader.remember({...selfCandidate, lastSeenAt: now()});

    reportState(
      socketUrl
        ? {status: 'connecting', attempts: connection.attempts(), reason}
        : {status: 'idle', attempts: 0, reason: 'socket disabled'},
    );
    leaderStore.write(leaderStore.build('leader', reason));

    sendLeaderHeartbeat();

    heartbeatTimer = clearTimer(heartbeatTimer);
    heartbeatTimer = setInterval(() => {
      if (destroyed || manualClose || !isLeader()) {
        return;
      }

      sendLeaderHeartbeat();
    }, heartbeatMs);

    connection.open();
    realtime?.start();
  };

  const shouldLeadNow = () => {
    const current = leader.get();

    if (!channel || !current || current.instanceId === instanceId) {
      return true;
    }

    return now() - Number(current.lastSeenAt || 0) > leaderStaleMs;
  };

  const requestLeadership = reason => {
    if (destroyed || manualClose) {
      return;
    }

    const deviceId = normalizeText(getDeviceId());
    if (!deviceId || (!socketUrl && !realtime)) {
      return;
    }

    const activeRecord = leaderStore.readActiveForeign();
    if (activeRecord) {
      const activeCandidate = {
        instanceId: activeRecord.instanceId,
        startedAt: Number(activeRecord.startedAt || 0),
      };

      if (!isHigherPriorityRuntime(selfCandidate, activeCandidate)) {
        leader.rememberRecord(activeRecord);
        return;
      }
    }

    if (!channel) {
      becomeLeader({reason});
      return;
    }

    const claimRecord = leaderStore.build('claiming', reason);

    leaderStore.write(claimRecord);
    broadcast({
      type: 'leader-claim',
      ...claimRecord,
      deviceId,
      reason,
      at: claimRecord.updatedAt,
    });

    clearTimer(claimTimer);
    claimTimer = setTimeoutImpl(() => {
      claimTimer = null;

      if (destroyed || manualClose || isLeader()) {
        return;
      }

      if (!shouldLeadNow()) {
        return;
      }

      becomeLeader({reason: 'claim-window'});
    }, claimDelayMs);
  };

  const handleLeaderAnnouncement = message => {
    const candidate = {
      instanceId: message.instanceId,
      startedAt: Number(message.startedAt || 0),
    };
    const bestKnownCandidate = leader.get() || selfCandidate;

    if (
      message.instanceId === bestKnownCandidate.instanceId ||
      isHigherPriorityRuntime(candidate, bestKnownCandidate)
    ) {
      leader.remember(message);
    }

    if (!isHigherPriorityRuntime(candidate, selfCandidate)) {
      // A tab that just opened learns the current socket/Firebase state from the leader.
      if (message.type === 'leader-claim' && isLeader()) {
        sendLeaderHeartbeat();
        broadcastState();
      }
      return;
    }

    if (isLeader()) {
      relinquishLeadership({reason: 'better leader detected'});
      return;
    }

    if (claimTimer) {
      claimTimer = clearTimer(claimTimer);
    }
  };

  const handleChannelMessage = event => {
    const message = event?.data;
    if (!message || typeof message !== 'object') {
      return;
    }

    if (message.instanceId === instanceId) {
      return;
    }

    if (
      message.type === 'leader-claim' ||
      message.type === 'leader-heartbeat'
    ) {
      handleLeaderAnnouncement(message);
      return;
    }

    if (message.type === 'leader-release') {
      if (leader.get()?.instanceId && leader.get().instanceId === message.instanceId) {
        leader.forget();
      }

      if (!isLeader()) {
        requestLeadership('leader-released');
      }

      return;
    }

    if (message.type === 'socket-state') {
      // The leader sends its pipeline state, which has no `type` of its own.
      socketStateSnapshot = pipeline?.processPayload?.(
        message.state ? {...message.state, type: 'socket-state'} : message,
      );
      return;
    }

    if (message.type === 'socket-payload') {
      socketStateSnapshot = pipeline?.processPayload?.(message.payload);
    }
  };

  const startMonitor = () => {
    clearIntervalTimer(monitorTimer);
    monitorTimer = setInterval(() => {
      if (destroyed || manualClose || isLeader()) {
        return;
      }

      // A live lease of another tab wins over the in-memory view.
      const activeRecord = leaderStore.readActiveForeign();
      if (activeRecord) {
        leader.rememberRecord(activeRecord);
        return;
      }

      const current = leader.get();
      if (!current) {
        requestLeadership('no-leader');
        return;
      }

      if (now() - Number(current.lastSeenAt || 0) > leaderStaleMs) {
        requestLeadership('leader-stale');
      }
    }, 1000);
  };

  const start = () => {
    destroyed = false;
    manualClose = false;

    if (BroadcastChannelImpl) {
      channel = new BroadcastChannelImpl(channelName);
      channel.onmessage = handleChannelMessage;
    }

    startMonitor();

    if (!channel) {
      becomeLeader({reason: 'single-tab'});
      return;
    }

    requestLeadership('start');
  };

  const stop = () => {
    manualClose = true;
    destroyed = true;

    claimTimer = clearTimer(claimTimer);
    heartbeatTimer = clearTimer(heartbeatTimer);
    connection.cancelIdentify();
    connection.cancelReconnect();
    monitorTimer = clearIntervalTimer(monitorTimer);

    if (channel) {
      broadcast({
        type: 'leader-release',
        instanceId,
        startedAt,
        reason: 'stop',
      });

      channel.onmessage = null;
      channel.close?.();
      channel = null;
    }

    realtime?.stop();
    connection.stop();
    leaderStore.clear(instanceId);
    pipeline?.reset?.();
    leader.forget();
  };

  const refreshFooter = () => {
    pipeline?.refreshFooter?.();
  };

  return {
    becomeLeader,
    broadcastState,
    handleChannelMessage,
    handleSocketDisconnect: connection.handleDisconnect,
    isLeader,
    openSocket: connection.open,
    refreshFooter,
    relinquishLeadership,
    requestLeadership,
    start,
    stop,
  };
};
