// ui-common#383: leader election + Firebase dual-receive dedupe of websocketSharedRuntime.
// Runs in CI through `test:websocket-runtime` (node --test with the extensionless loader).
import {afterEach, beforeEach, describe, it, mock} from 'node:test';
import assert from 'node:assert/strict';
import {
  compareRuntimePriority,
  createWebsocketSharedRuntime,
  isHigherPriorityRuntime,
} from '../../../react/utils/websocketSharedRuntime.js';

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
