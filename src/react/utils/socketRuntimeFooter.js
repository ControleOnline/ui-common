/*
 * Pure helpers of the realtime pipeline (socketRuntimePipeline.js): text/clock formatting, payload
 * parsing and the runtime debug footer line. Kept apart so the pipeline stays under 500 lines.
 */

export const normalizeText = value => String(value ?? '').trim();

export const formatClock = value => {
  const normalized = normalizeText(value);
  if (!normalized) {
    return '--';
  }

  try {
    const date = new Date(normalized);
    if (Number.isNaN(date.getTime())) {
      return '--';
    }

    const pad = entry => String(entry).padStart(2, '0');
    return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(
      date.getSeconds(),
    )}`;
  } catch {
    return '--';
  }
};

export const truncateText = (value, max = 44) => {
  const normalized = normalizeText(value);
  if (!normalized || normalized.length <= max) {
    return normalized || '--';
  }

  return `${normalized.slice(0, max - 3)}...`;
};

export const isFilledObject = value =>
  !!value &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  Object.keys(value).length > 0;

export const parsePayload = rawPayload => {
  if (typeof rawPayload !== 'string') {
    return rawPayload;
  }

  const normalized = rawPayload.trim();
  if (!normalized) {
    return null;
  }

  try {
    return JSON.parse(normalized);
  } catch {
    return null;
  }
};

/** Footer entry (`runtimeDebugActions.setFooterEntry`) for one pipeline connection state. */
export const buildSocketFooterEntry = (state, {companyId = '', deviceId = ''} = {}) => {
  const socketConnected = Boolean(state?.socketConnected ?? state?.connected);
  const socketIdentified = Boolean(state?.identified);
  const firebaseOn = Boolean(state?.firebaseConnected);
  const normalizedStatus = normalizeText(state?.status).toLowerCase();
  const socketLabel = socketConnected
    ? socketIdentified
      ? 'socket:on'
      : 'socket:open'
    : `socket:${normalizedStatus || 'off'}`;
  const stateLabel = `${socketLabel} firebase:${firebaseOn ? 'on' : 'off'}`;

  const indicatorTone =
    firebaseOn || (socketConnected && socketIdentified)
      ? 'success'
      : (socketConnected ||
          ['connecting', 'identifying', 'open', 'reconnecting'].includes(
            normalizedStatus,
          ))
        ? 'warning'
        : 'error';

  const lastSocketStores = Array.isArray(state?.lastStores)
    ? state.lastStores.filter(Boolean).join(', ')
    : '';
  const lastSocketCompanies = Array.isArray(state?.lastCompanies)
    ? state.lastCompanies.filter(Boolean).join(', ')
    : '';

  return {
    key: 'socket',
    order: 10,
    indicatorTone,
    updatedAt: state?.updatedAt || new Date().toISOString(),
    lines: [
      `Realtime ${stateLabel} | empresa: ${normalizeText(companyId) || '--'} | device: ${truncateText(
        state?.device || deviceId || '--',
        34,
      )}`,
      `ultimo socket: ${formatClock(state?.lastEventAt)} | eventos: ${Number(
        state?.lastEventCount || 0,
      )} | stores: ${truncateText(
        lastSocketStores || '--',
        28,
      )} | empresas: ${truncateText(lastSocketCompanies || '--', 18)}`,
    ],
  };
};
