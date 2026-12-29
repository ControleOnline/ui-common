import {normalizeText} from '@controleonline/ui-common/src/react/utils/socketRuntimePipeline';

/*
 * @agents Socket half of websocketSharedRuntime (split out for ui-common#383): the leader tab
 * opens the websocket, identifies the device, reconnects with backoff and reports every state
 * change through reportState. Covered by websocketSharedRuntime.test.mjs.
 */
export const createSocketConnection = ({
  socketUrl,
  getDeviceId,
  WebSocketImpl,
  setTimeoutImpl,
  clearTimeoutImpl,
  reconnectBaseMs,
  reconnectMaxMs,
  connectTimeoutMs,
  isLeader,
  isDestroyed,
  isManualClose,
  onPayload,
  // (fields, {partial}) => void; the runtime merges, stores and broadcasts the state.
  reportState,
}) => {
  let socket = null;
  let socketGeneration = 0;
  let reconnectTimer = null;
  let reconnectAttempt = 0;
  let identifyTimer = null;

  const isStopped = () => isDestroyed() || isManualClose();
  const canRun = () => !isStopped() && isLeader();

  const isCurrentSocket = (candidateSocket, generation) =>
    socket === candidateSocket && socketGeneration === generation;

  const cancelIdentify = () => {
    if (identifyTimer) {
      clearTimeoutImpl(identifyTimer);
    }
    identifyTimer = null;
  };

  const cancelReconnect = ({resetAttempts = false} = {}) => {
    if (reconnectTimer) {
      clearTimeoutImpl(reconnectTimer);
    }
    reconnectTimer = null;

    if (resetAttempts) {
      reconnectAttempt = 0;
    }
  };

  const stop = () => {
    const activeSocket = socket;
    socket = null;
    socketGeneration += 1;

    if (!activeSocket) {
      return;
    }

    activeSocket.onopen = null;
    activeSocket.onmessage = null;
    activeSocket.onerror = null;
    activeSocket.onclose = null;
    activeSocket.close?.();
  };

  const scheduleReconnect = () => {
    if (!canRun() || reconnectTimer) {
      return;
    }

    reconnectAttempt = Math.min(reconnectAttempt + 1, 8);
    reportState(
      {status: 'reconnecting', attempts: reconnectAttempt},
      {partial: true},
    );

    const delayMs = Math.min(
      reconnectMaxMs,
      reconnectBaseMs * (2 ** Math.min(reconnectAttempt, 4)),
    );

    reconnectTimer = setTimeoutImpl(() => {
      reconnectTimer = null;
      if (canRun()) {
        open();
      }
    }, delayMs);
  };

  const handleDisconnect = ({code = null, reason = '', errorMessage = ''} = {}) => {
    if (!canRun()) {
      return;
    }

    stop();
    reportState({
      status: errorMessage ? 'error' : 'disconnected',
      attempts: reconnectAttempt,
      error: errorMessage || reason || null,
      code,
      reason,
    });

    if (errorMessage) {
      scheduleReconnect();
    } else {
      reconnectAttempt = 0;
    }
  };

  const sendIdentify = (nextSocket, generation) => {
    cancelIdentify();
    identifyTimer = setTimeoutImpl(() => {
      identifyTimer = null;

      if (
        isStopped() ||
        !isCurrentSocket(nextSocket, generation) ||
        nextSocket.readyState !== WebSocketImpl.OPEN
      ) {
        return;
      }

      nextSocket.send(
        JSON.stringify({command: 'identify', device: normalizeText(getDeviceId())}),
      );
    }, 150);
  };

  const open = () => {
    if (!canRun() || !socketUrl || !normalizeText(getDeviceId()) || !WebSocketImpl) {
      return;
    }

    if (
      socket?.readyState === WebSocketImpl.OPEN ||
      socket?.readyState === WebSocketImpl.CONNECTING
    ) {
      return;
    }

    const generation = socketGeneration + 1;
    socketGeneration = generation;
    const nextSocket = new WebSocketImpl(socketUrl);
    socket = nextSocket;
    const isLive = () => !isStopped() && isCurrentSocket(nextSocket, generation);

    // A socket can stay CONNECTING forever (seen in Chrome after the server closed the previous one):
    // the leader then never reconnects and the screens only update with F5. Give up and retry.
    setTimeoutImpl(() => {
      if (isLive() && nextSocket.readyState === WebSocketImpl.CONNECTING) {
        stop();
        scheduleReconnect();
      }
    }, connectTimeoutMs);

    nextSocket.onopen = () => {
      if (!isCurrentSocket(nextSocket, generation)) {
        return;
      }

      reconnectAttempt = 0;
      reportState({status: 'open', attempts: 0});
      sendIdentify(nextSocket, generation);
    };

    nextSocket.onmessage = event => {
      if (!isLive()) {
        return;
      }

      const rawPayload = event?.data;
      if (rawPayload == null || rawPayload === '') {
        return;
      }

      const nextState = onPayload(rawPayload);

      if (nextState?.status === 'error') {
        handleDisconnect({
          errorMessage: nextState?.error || nextState?.reason || 'WebSocket error',
        });
      }
    };

    nextSocket.onerror = () => {
      if (isLive()) {
        handleDisconnect({errorMessage: 'WebSocket error'});
      }
    };

    nextSocket.onclose = event => {
      if (isDestroyed() || !isCurrentSocket(nextSocket, generation)) {
        return;
      }

      const wasManualClose = isManualClose();
      stop();

      if (wasManualClose) {
        reportState({
          status: 'closed',
          attempts: reconnectAttempt,
          code: event?.code ?? null,
          reason: event?.reason || '',
        });
        return;
      }

      handleDisconnect({code: event?.code ?? null, reason: event?.reason || ''});
      scheduleReconnect();
    };
  };

  return {
    attempts: () => reconnectAttempt,
    cancelIdentify,
    cancelReconnect,
    handleDisconnect,
    open,
    stop,
  };
};
