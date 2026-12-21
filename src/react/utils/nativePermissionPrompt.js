/*
 * @agents Guards the native notification prompt (ui-common#272). Pure logic, no React Native
 * import, so node --test covers it (src/tests/react/utils/nativePermissionPrompt.test.js).
 *
 * On Android 13+ the system shows the prompt at most twice: after one "Don't allow" it can still
 * ask (canAskAgain true), and a second "Don't allow" blocks it for good. The push bridges ask on
 * startup from an effect that runs again while login data arrives, so without this guard the prompt
 * came back right after the first "Don't allow" and the second tap blocked the app.
 * - shareRequest: a call while a prompt is open gets that prompt's answer instead of a new prompt.
 * - startupPrompt: the automatic prompt (no tap) happens at most once per app launch. Later calls
 *   wait for that prompt's answer and then only read the permission, so an effect run that started
 *   while the prompt was open still registers the token once it is allowed. The "Ativar
 *   notificações" button (ui-common#267) still asks when the system allows it.
 */

const createNativePermissionPrompt = () => {
  let pendingRequest = null;
  let startupRequest = null;

  /** Runs request() unless one is already open, and returns the open one's answer. */
  const shareRequest = request => {
    if (!pendingRequest) {
      pendingRequest = Promise.resolve()
        .then(() => request())
        .finally(() => {
          pendingRequest = null;
        });
    }
    return pendingRequest;
  };

  /** First call: ask(). Later calls: read(), after the first call's prompt is answered. */
  const startupPrompt = (ask, read) => {
    if (!startupRequest) {
      startupRequest = Promise.resolve().then(() => ask());
      return startupRequest;
    }
    return startupRequest.then(
      () => read(),
      () => read(),
    );
  };

  return {shareRequest, startupPrompt};
};

/** One guard per app launch (the JS runtime lives as long as the app process). */
const nativePermissionPrompt = createNativePermissionPrompt();

module.exports = {
  createNativePermissionPrompt,
  nativePermissionPrompt,
};
