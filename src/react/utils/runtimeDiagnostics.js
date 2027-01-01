// Small health log of an app that stays open all day (ui-ppc#196): memory and uptime every 10 minutes,
// and on the next start what was known before the previous process ended (last sample, fatal JS error,
// Android exit reasons). Sent to the existing POST /logs/frontend-debug.
const SESSION_KEY = '@runtimeDiagnostics:session';
const FATAL_KEY = '@runtimeDiagnostics:fatal';
const SAMPLE_MS = 60 * 1000;
const REPORT_EVERY_SAMPLES = 10;
const FIRST_REPORT_MS = 30 * 1000;
const FATAL_WRITE_TIMEOUT_MS = 500;

const toMb = bytes => (Number(bytes) > 0 ? Math.round(Number(bytes) / 1048576) : null);

const parseJson = value => {
  try {
    return value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
};

const countStoreMessages = stores =>
  Object.entries(stores || {}).reduce((counts, [name, store]) => {
    const messages = store?.getters?.messages;
    if (Array.isArray(messages) && messages.length > 0) counts[name] = messages.length;
    return counts;
  }, {});

/** Keeps the fatal error on disk before the default handler closes the app. */
const installFatalRecorder = ({errorUtils, storage, now = () => Date.now()}) => {
  const previous = errorUtils?.getGlobalHandler?.();
  if (!previous) return () => {};

  const handler = (error, isFatal) => {
    if (!isFatal) return previous(error, isFatal);
    let forwarded = false;
    const forward = () => {
      if (forwarded) return;
      forwarded = true;
      previous(error, isFatal);
    };
    setTimeout(forward, FATAL_WRITE_TIMEOUT_MS);
    Promise.resolve()
      .then(() =>
        storage.setItem(
          FATAL_KEY,
          JSON.stringify({
            at: new Date(now()).toISOString(),
            message: String(error?.message || error).slice(0, 500),
            stack: String(error?.stack || '').slice(0, 2000),
          }),
        ),
      )
      .then(forward, forward);
    return undefined;
  };

  errorUtils.setGlobalHandler(handler);
  return () => errorUtils.setGlobalHandler(previous);
};

const createRuntimeDiagnostics = ({
  storage,
  send,
  readMemory,
  readExitReasons = async () => [],
  getContext = () => ({}),
  now = () => Date.now(),
}) => {
  const startedAt = now();
  let samples = 0;
  // Read before the first sample overwrites the session of the previous process.
  const previousStart = Promise.all([storage.getItem(SESSION_KEY), storage.getItem(FATAL_KEY)]).catch(() => []);

  const snapshot = async () => ({
    at: new Date(now()).toISOString(),
    uptimeMin: Math.round((now() - startedAt) / 60000),
    ...(await readMemory()),
    ...getContext(),
  });

  return {
    async reportStart() {
      const [session, fatal] = await previousStart;
      await send('App started', {
        ...(await snapshot()),
        previousSession: parseJson(session),
        previousFatal: parseJson(fatal),
        exitReasons: await Promise.resolve(readExitReasons()).catch(() => []),
      });
      if (fatal) await storage.removeItem(FATAL_KEY);
    },
    async sample() {
      await previousStart;
      const current = await snapshot();
      samples += 1;
      await storage.setItem(SESSION_KEY, JSON.stringify(current));
      if (samples % REPORT_EVERY_SAMPLES === 0) await send('App health', current);
    },
  };
};

module.exports = {
  FATAL_KEY,
  SESSION_KEY,
  SAMPLE_MS,
  REPORT_EVERY_SAMPLES,
  FIRST_REPORT_MS,
  toMb,
  countStoreMessages,
  installFatalRecorder,
  createRuntimeDiagnostics,
};
