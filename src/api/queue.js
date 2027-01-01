import {AppState} from 'react-native';
import {api} from '@controleonline/ui-common/src/api';
import {Queue} from '@controleonline/ui-common/src/react/utils/retryQueue';

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

// Waits for the app to come back to the foreground (and, on web, online).
const waitUntilActive = () => {
  const background = AppState.currentState === 'background';
  if (!background && !isOffline()) return null;

  return new Promise(resolve => {
    if (background) {
      const subscription = AppState.addEventListener('change', state => {
        if (state !== 'active') return;
        subscription?.remove?.();
        resolve();
      });
      return;
    }
    window.addEventListener('online', resolve, {once: true});
  });
};

const onDrop = (error, attempts) => {
  api
    .fetch('/logs/frontend-debug', {
      method: 'POST',
      body: {
        channel: 'runtime-diagnostics',
        level: 'error',
        message: 'Queued job dropped',
        context: {attempts, error: String(error?.message || error).slice(0, 500)},
      },
    })
    .catch(() => {});
};

export const queue = new Queue({waitUntilActive, onDrop});
