// ui-common#383: leader election + Firebase dual-receive dedupe of websocketSharedRuntime.
// Runs in CI through `test:websocket-runtime` (node --test with the extensionless loader).
import {afterEach, beforeEach, describe, it, mock} from 'node:test';
import assert from 'node:assert/strict';
import {
  compareRuntimePriority,
  createWebsocketSharedRuntime,
  isHigherPriorityRuntime,
} from '../../../react/utils/websocketSharedRuntime.js';
import {createSocketRuntimePipeline} from '../../../react/utils/socketRuntimePipeline.js';

const spy = (impl = () => undefined) => {
  const fn = (...args) => {
    fn.calls.push(args);
    return impl(...args);
  };
  fn.calls = [];
  return fn;
};

const channelRegistry = new Map();

class FakeBroadcastChannel {
  constructor(name) {
    this.name = name;
    this.closed = false;
    this.onmessage = null;

    if (!channelRegistry.has(name)) {
      channelRegistry.set(name, new Set());
    }

    channelRegistry.get(name).add(this);
  }

  postMessage(message) {
    const listeners = channelRegistry.get(this.name) || new Set();
    listeners.forEach(listener => {
      if (listener !== this && !listener.closed && listener.onmessage) {
        listener.onmessage({data: message});
      }
    });
  }

  close() {
    this.closed = true;
    channelRegistry.get(this.name)?.delete(this);
  }
}

class FakeWebSocket {
  static instances = [];
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;

  constructor(url) {
    this.url = url;
    this.readyState = FakeWebSocket.CONNECTING;
    this.send = spy();
    FakeWebSocket.instances.push(this);
  }

  close(code = 1000, reason = 'close') {
    this.readyState = FakeWebSocket.CLOSED;
    this.onclose?.({code, reason});
  }
}

const buildPipeline = () => {
  const state = {
    connected: false,
    identified: false,
    status: 'idle',
    attempts: 0,
    device: 'device-1',
    error: null,
    code: null,
    reason: '',
    lastEventAt: null,
    lastEventCount: 0,
    lastStores: [],
    lastCompanies: [],
  };

  return {
    state,
    getConnectionState: () => state,
    processPayload: spy(() => state),
    refreshFooter: spy(),
    reset: spy(() => state),
    updateConnectionState: spy(nextState => Object.assign(state, nextState)),
  };
};

const baseOptions = {
  socketUrl: 'wss://example.test/socket',
  getDeviceId: () => 'device-1',
  BroadcastChannelImpl: FakeBroadcastChannel,
  WebSocketImpl: FakeWebSocket,
  claimDelayMs: 20,
  heartbeatMs: 50,
  leaderStaleMs: 100,
  reconnectBaseMs: 20,
  reconnectMaxMs: 40,
  channelName: 'websocket-runtime-test',
};

const setup = () => {
  mock.timers.enable({apis: ['setTimeout', 'setInterval', 'Date'], now: 1000});
  channelRegistry.clear();
  FakeWebSocket.instances = [];
};

const teardown = () => {
  mock.timers.reset();
};

describe('websocketSharedRuntime', () => {
  beforeEach(setup);
  afterEach(teardown);

  it('takes over from the lease this page left before a reload and keeps the realtime messages', () => {
    const key = `${baseOptions.channelName}:leader`;
    const saved = new Map();
    globalThis.localStorage = {
      getItem: name => saved.get(name) ?? null,
      setItem: (name, value) => saved.set(name, String(value)),
      removeItem: name => saved.delete(name),
    };
    try {
      saved.set(key, JSON.stringify({instanceId: 'before-reload', startedAt: 1, state: 'leader', updatedAt: 1000, leaseMs: 80}));
      const listener = {start: spy(), stop: spy(), isActive: () => true};
      let deliver = null;
      const pipeline = buildPipeline();
      const runtime = createWebsocketSharedRuntime({
        ...baseOptions,
        socketUrl: '',
        pipeline,
        createRealtimeListener: onPayload => {
          deliver = onPayload;
          return listener;
        },
      });

      runtime.start();
      assert.equal(runtime.isLeader(), false, 'a live lease is respected');
      for (let step = 0; step < 100; step += 1) mock.timers.tick(20);
      assert.equal(runtime.isLeader(), true);
      assert.equal(deliver('[]'), true, 'refused messages would stay in the inbox forever');
      for (let step = 0; step < 300; step += 1) mock.timers.tick(20);
      assert.equal(listener.start.calls.length, 1, 'signs in once, not on every lease');
      runtime.stop();
    } finally {
      delete globalThis.localStorage;
    }
  });

  it('prefers the oldest runtime and routes payloads through the shared channel', () => {
    const leaderPipeline = buildPipeline();
    const followerPipeline = buildPipeline();
    const leaderRuntime = createWebsocketSharedRuntime({...baseOptions, pipeline: leaderPipeline});
    mock.timers.tick(1);
    const followerRuntime = createWebsocketSharedRuntime({...baseOptions, pipeline: followerPipeline});

    leaderRuntime.start();
    followerRuntime.start();
    mock.timers.tick(25);

    assert.equal(leaderRuntime.isLeader(), true);
    assert.equal(followerRuntime.isLeader(), false);
    assert.equal(FakeWebSocket.instances.length, 1);

    const socket = FakeWebSocket.instances[0];
    socket.readyState = FakeWebSocket.OPEN;
    socket.onopen?.({});
    mock.timers.tick(200);
    assert.deepEqual(JSON.parse(socket.send.calls[0][0]), {command: 'identify', device: 'device-1'});

    const payload = JSON.stringify([{store: 'orders', company: {id: 'company-1'}, order: '/orders/100'}]);
    socket.onmessage?.({data: payload});

    assert.ok(leaderPipeline.processPayload.calls.some(([raw]) => raw === payload));
    assert.ok(followerPipeline.processPayload.calls.some(([raw]) => raw === payload));

    leaderRuntime.stop();
    followerRuntime.stop();
  });

  it('allows a follower to take over when the leader stops broadcasting', () => {
    const leaderRuntime = createWebsocketSharedRuntime({...baseOptions, pipeline: buildPipeline()});
    mock.timers.tick(1);
    const followerRuntime = createWebsocketSharedRuntime({...baseOptions, pipeline: buildPipeline()});

    leaderRuntime.start();
    followerRuntime.start();
    mock.timers.tick(25);

    assert.equal(leaderRuntime.isLeader(), true);
    assert.equal(followerRuntime.isLeader(), false);

    leaderRuntime.stop();
    mock.timers.tick(25);

    assert.equal(followerRuntime.isLeader(), true);
    assert.equal(FakeWebSocket.instances.length, 2);
    followerRuntime.stop();
  });

  it('reconnects with backoff after a socket error and gives up on a stuck CONNECTING socket', () => {
    const pipeline = buildPipeline();
    const runtime = createWebsocketSharedRuntime({
      ...baseOptions,
      heartbeatMs: 2000,
      leaderStaleMs: 6000,
      connectTimeoutMs: 500,
      pipeline,
    });

    runtime.start();
    mock.timers.tick(20);
    assert.equal(FakeWebSocket.instances.length, 1);

    FakeWebSocket.instances[0].onerror();
    assert.equal(pipeline.state.status, 'reconnecting');
    assert.equal(pipeline.state.error, 'WebSocket error');
    mock.timers.tick(40);
    assert.equal(FakeWebSocket.instances.length, 2);

    mock.timers.tick(500);
    assert.equal(pipeline.state.status, 'reconnecting');
    mock.timers.tick(40);
    assert.equal(FakeWebSocket.instances.length, 3);

    runtime.stop();
  });

  it('compares runtime priority by start time before instance id', () => {
    assert.ok(compareRuntimePriority({instanceId: 'a', startedAt: 1}, {instanceId: 'b', startedAt: 2}) < 0);
    assert.ok(compareRuntimePriority({instanceId: 'a', startedAt: 1}, {instanceId: 'b', startedAt: 1}) < 0);
    assert.equal(isHigherPriorityRuntime({instanceId: 'a', startedAt: 1}, {instanceId: 'b', startedAt: 2}), true);
  });
});

describe('websocketSharedRuntime with the Firebase inbox', () => {
  beforeEach(setup);
  afterEach(teardown);

  const start = active => {
    const pipeline = buildPipeline();
    const realtime = {start: spy(), stop: spy(), isActive: () => active};
    let deliver = null;
    const runtime = createWebsocketSharedRuntime({
      ...baseOptions,
      heartbeatMs: 2000,
      leaderStaleMs: 6000,
      channelName: 'websocket-runtime-realtime-test',
      pipeline,
      createRealtimeListener: onPayload => {
        deliver = onPayload;
        return realtime;
      },
    });
    runtime.start();
    mock.timers.tick(20);
    return {pipeline, realtime, runtime, deliver, socket: FakeWebSocket.instances[0]};
  };

  const message = JSON.stringify({store: 'orders', order: 1});

  it('handles each message once, whichever source arrives first', () => {
    const {pipeline, realtime, runtime, deliver, socket} = start(true);
    assert.equal(realtime.start.calls.length, 1);

    assert.equal(deliver(message), true);
    socket.onmessage({data: message});
    assert.deepEqual(pipeline.processPayload.calls, [[message]]);

    runtime.stop();
    assert.ok(realtime.stop.calls.length > 0);
    assert.equal(deliver(message), false);
  });

  it('keeps every websocket message while Firebase is off', () => {
    const {pipeline, runtime, socket} = start(false);
    socket.onmessage({data: message});
    socket.onmessage({data: message});
    assert.equal(pipeline.processPayload.calls.length, 2);
    runtime.stop();
  });
});

// WebSocket shutdown: Firebase must run (and report online) with no socket configured.
describe('websocketSharedRuntime in Firebase-only mode', () => {
  beforeEach(setup);
  afterEach(teardown);

  const startFirebaseOnly = ({channel = true} = {}) => {
    const summaries = [];
    const pipeline = createSocketRuntimePipeline({
      getDeviceId: () => 'device-1',
      getCurrentCompanyId: () => 'company-1',
      websocketActions: {setSummary: summary => summaries.push(summary)},
    });
    const realtime = {start: spy(), stop: spy(), isActive: () => true};
    const hooks = {};
    const runtime = createWebsocketSharedRuntime({
      ...baseOptions,
      socketUrl: '',
      BroadcastChannelImpl: channel ? FakeBroadcastChannel : null,
      heartbeatMs: 2000,
      leaderStaleMs: 6000,
      channelName: 'websocket-runtime-firebase-only',
      pipeline,
      createRealtimeListener: (onPayload, {onStateChange} = {}) => {
        hooks.deliver = onPayload;
        hooks.onStateChange = onStateChange;
        return realtime;
      },
    });
    runtime.start();
    mock.timers.tick(20);
    return {pipeline, realtime, runtime, hooks, summaries};
  };

  for (const channel of [true, false]) {
    it(`starts Firebase without a socket (${channel ? 'shared tabs' : 'single tab'})`, () => {
      const {pipeline, realtime, runtime, hooks} = startFirebaseOnly({channel});

      assert.equal(runtime.isLeader(), true);
      assert.equal(realtime.start.calls.length, 1);
      assert.equal(FakeWebSocket.instances.length, 0);
      assert.equal(pipeline.getConnectionState().connected, false);
      assert.notEqual(pipeline.getConnectionState().status, 'connecting');

      hooks.onStateChange(true);
      const online = pipeline.getConnectionState();
      assert.equal(online.connected, true);
      assert.equal(online.firebaseConnected, true);
      assert.equal(online.socketConnected, false);
      assert.equal(online.transport, 'firebase');

      // Nothing tries to reach a socket afterwards.
      mock.timers.tick(60000);
      assert.equal(FakeWebSocket.instances.length, 0);

      hooks.onStateChange(false);
      assert.equal(pipeline.getConnectionState().connected, false);
      assert.equal(pipeline.getConnectionState().transport, 'none');
      runtime.stop();
    });
  }

  it('dispatches Firebase events to the stores and keeps the Firebase state', async () => {
    const delivered = [];
    const summaries = [];
    const pipeline = createSocketRuntimePipeline({
      getDeviceId: () => 'device-1',
      getStoreByName: name =>
        name === 'orders'
          ? {getters: {messages: []}, actions: {setMessages: messages => delivered.push(...messages)}}
          : null,
      websocketActions: {setSummary: summary => summaries.push(summary)},
    });
    const hooks = {};
    const runtime = createWebsocketSharedRuntime({
      ...baseOptions,
      socketUrl: '',
      BroadcastChannelImpl: null,
      pipeline,
      createRealtimeListener: (onPayload, {onStateChange} = {}) => {
        hooks.deliver = onPayload;
        hooks.onStateChange = onStateChange;
        return {start: spy(), stop: spy(), isActive: () => true};
      },
    });
    runtime.start();
    hooks.onStateChange(true);

    assert.equal(hooks.deliver(JSON.stringify({store: 'orders', order: 7})), true);
    await Promise.resolve();
    assert.deepEqual(delivered.map(message => message.order), [7]);
    const last = summaries.at(-1);
    assert.equal(last.connected, true);
    assert.equal(last.socketConnected, false);
    assert.equal(last.lastEventCount, 1);

    runtime.stop();
    assert.equal(pipeline.getConnectionState().connected, false);
    assert.equal(pipeline.getConnectionState().firebaseConnected, false);
  });

  it('shares the Firebase state with follower tabs', () => {
    const leaderPipeline = createSocketRuntimePipeline({getDeviceId: () => 'device-1'});
    const followerPipeline = createSocketRuntimePipeline({getDeviceId: () => 'device-1'});
    const hooks = {};
    const options = {
      ...baseOptions,
      socketUrl: '',
      channelName: 'websocket-runtime-firebase-follower',
      heartbeatMs: 2000,
      leaderStaleMs: 6000,
    };
    const leader = createWebsocketSharedRuntime({
      ...options,
      pipeline: leaderPipeline,
      createRealtimeListener: (onPayload, {onStateChange} = {}) => {
        hooks.onStateChange = onStateChange;
        return {start: spy(), stop: spy(), isActive: () => true};
      },
    });
    leader.start();
    mock.timers.tick(25);
    hooks.onStateChange(true);

    // A tab opened later learns the state when it claims.
    const follower = createWebsocketSharedRuntime({
      ...options,
      pipeline: followerPipeline,
      createRealtimeListener: () => ({start: spy(), stop: spy(), isActive: () => false}),
    });
    follower.start();
    mock.timers.tick(25);

    assert.equal(follower.isLeader(), false);
    assert.equal(followerPipeline.getConnectionState().connected, true);
    assert.equal(followerPipeline.getConnectionState().transport, 'firebase');

    leader.stop();
    follower.stop();
  });

  it('with a socket configured, Firebase keeps the summary online when the socket drops', () => {
    const pipeline = createSocketRuntimePipeline({getDeviceId: () => 'device-1'});
    const hooks = {};
    const runtime = createWebsocketSharedRuntime({
      ...baseOptions,
      BroadcastChannelImpl: null,
      pipeline,
      createRealtimeListener: (onPayload, {onStateChange} = {}) => {
        hooks.onStateChange = onStateChange;
        return {start: spy(), stop: spy(), isActive: () => true};
      },
    });
    runtime.start();
    hooks.onStateChange(true);
    FakeWebSocket.instances[0].onerror();

    const state = pipeline.getConnectionState();
    assert.equal(state.status, 'reconnecting');
    assert.equal(state.socketConnected, false);
    assert.equal(state.connected, true);
    assert.equal(state.transport, 'firebase');
    runtime.stop();
  });
});
