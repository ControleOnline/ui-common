const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// ui-common#272: on Android 13+ the startup prompt came back right after the first "Don't allow"
// (the bridge effect runs again during login) and the second tap blocked notifications for good.
const {createNativePermissionPrompt} = require('../../../react/utils/nativePermissionPrompt');

/** A system prompt that stays open until answer() is called. */
const openPrompt = () => {
  let answer;
  const shown = {count: 0};
  const request = () => {
    shown.count += 1;
    return new Promise(resolve => {
      answer = resolve;
    });
  };
  return {request, shown, answer: value => answer(value)};
};

const DENIED_CAN_ASK = {granted: false, status: 'denied', canAskAgain: true};
const GRANTED = {granted: true, status: 'granted', canAskAgain: true};

test('a request while the prompt is open gets the same answer instead of a second prompt', async () => {
  const guard = createNativePermissionPrompt();
  const prompt = openPrompt();

  const first = guard.shareRequest(prompt.request);
  const second = guard.shareRequest(prompt.request);
  await Promise.resolve();
  prompt.answer(DENIED_CAN_ASK);

  assert.deepEqual(await first, DENIED_CAN_ASK);
  assert.deepEqual(await second, DENIED_CAN_ASK);
  assert.equal(prompt.shown.count, 1);
});

test('after the answer, a new request (the button tap) can show the prompt again', async () => {
  const guard = createNativePermissionPrompt();
  let shown = 0;
  const request = async () => {
    shown += 1;
    return shown === 1 ? DENIED_CAN_ASK : GRANTED;
  };

  assert.deepEqual(await guard.shareRequest(request), DENIED_CAN_ASK);
  assert.deepEqual(await guard.shareRequest(request), GRANTED);
  assert.equal(shown, 2);
});

test('a failed request does not keep later requests waiting', async () => {
  const guard = createNativePermissionPrompt();

  await assert.rejects(guard.shareRequest(async () => {
    throw new Error('activity gone');
  }));
  assert.deepEqual(await guard.shareRequest(async () => GRANTED), GRANTED);
});

test('startup asks once per launch: "Don\'t allow" is not followed by a second prompt', async () => {
  const guard = createNativePermissionPrompt();
  let asked = 0;
  let read = 0;
  const ask = async () => {
    asked += 1;
    return 'default';
  };
  const readStatus = async () => {
    read += 1;
    return 'default';
  };

  assert.equal(await guard.startupPrompt(ask, readStatus), 'default');
  // Effect runs again (user, device and preferences arrive during login).
  assert.equal(await guard.startupPrompt(ask, readStatus), 'default');
  assert.equal(await guard.startupPrompt(ask, readStatus), 'default');

  assert.equal(asked, 1);
  assert.equal(read, 2);
});

test('a startup call made while the prompt is open waits for it, then reads the result', async () => {
  const guard = createNativePermissionPrompt();
  const prompt = openPrompt();
  let permission = 'default';
  const ask = () =>
    prompt.request().then(answer => {
      permission = answer;
      return answer;
    });

  const first = guard.startupPrompt(ask, async () => permission);
  const second = guard.startupPrompt(ask, async () => permission);
  await Promise.resolve();
  await Promise.resolve();
  prompt.answer('granted');

  assert.equal(await first, 'granted');
  // The run that started while the prompt was open still sees "granted" and registers the token.
  assert.equal(await second, 'granted');
  assert.equal(prompt.shown.count, 1);
});

test('a failed startup prompt still lets later calls read the permission', async () => {
  const guard = createNativePermissionPrompt();

  await assert.rejects(guard.startupPrompt(async () => {
    throw new Error('no activity');
  }, async () => 'default'));
  assert.equal(await guard.startupPrompt(async () => 'granted', async () => 'denied'), 'denied');
});

test('push bridges use the once-per-launch startup prompt and the native requests are shared', () => {
  const root = path.resolve(__dirname, '../../../react');
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const manager = read('components/ManagerPushBridge.native.js');
  const delivery = read('components/DeliveryPushBridge.native.js');
  const permissions = read('utils/managerOrderNotifications.js');

  for (const bridge of [manager, delivery]) {
    assert.match(bridge, /ensureManagerOrderNotificationPermissionOnStartup\(\)/);
    assert.doesNotMatch(bridge, /ensureManagerOrderNotificationPermission\(\)/);
  }
  assert.doesNotMatch(permissions, /await Notifications\.requestPermissionsAsync\(\)/);
  assert.equal(
    permissions.match(/nativePermissionPrompt\.shareRequest\(\(\) => Notifications\.requestPermissionsAsync\(\)\)/g)
      ?.length,
    2,
  );
  assert.match(permissions, /prompt\.startupPrompt\(/);
});
