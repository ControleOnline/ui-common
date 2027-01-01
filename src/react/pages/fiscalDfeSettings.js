/**
 * Effective value of the purchase NF-e switches while the company has not saved them
 * (same rule as api-platform-accounting DfeAutomationRules, api-platform-accounting#66).
 */
const flag = value => {
  const text = String(value ?? '').trim().toLowerCase();
  if (text === '1' || text === 'true') return true;
  if (text === '0' || text === 'false') return false;
  return null;
};

const filled = value => String(value ?? '').trim() !== '';

export const LEGACY_DFE_SYNC_KEY = 'fiscal-dfe-auto-sync';

const legacyMode = values => String(values?.[LEGACY_DFE_SYNC_KEY] ?? '').trim().toLowerCase();

export const resolveDfeDownload = values => {
  const explicit = flag(values?.['fiscal-dfe-auto-download']);
  if (explicit !== null) return explicit ? '1' : '0';
  const legacy = legacyMode(values);
  if (legacy === 'sync' || legacy === 'manifest') return '1';
  if (legacy === 'off' || legacy === '0') return '0';
  return filled(values?.['receita-federal-certificate-file']) &&
    filled(values?.['receita-federal-certificate-password'])
    ? '1'
    : '0';
};

export const resolveDfeAcknowledge = values => {
  const explicit = flag(values?.['fiscal-dfe-auto-acknowledge']);
  if (explicit !== null) return explicit ? '1' : '0';
  // Ciência is a SEFAZ event: off until the company asks for it.
  return legacyMode(values) === 'manifest' ? '1' : '0';
};
