// Node test helper: resolves the extensionless relative imports used by the RN sources
// (`./deviceConfigValues` → `./deviceConfigValues.js`) so pure utils can run under `node --test`.
// `react-native` is replaced by a minimal stub (only `Platform`/`Dimensions` are read by the utils under test).
// Encoded: an unencoded `?` (optional chaining) starts the URL query on Node 20 and cuts the source.
const REACT_NATIVE_STUB = `data:text/javascript,${encodeURIComponent(
  'export const Platform = {OS: "web", select: o => o?.web ?? o?.default}; export const Dimensions = {get: () => ({width: 1280, height: 800}), addEventListener: () => ({remove() {}})}; export const PixelRatio = {get: () => 1};',
)}`;

export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'react-native') {
    return {url: REACT_NATIVE_STUB, shortCircuit: true};
  }
  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    if (error?.code === 'ERR_MODULE_NOT_FOUND' && !/\.[cm]?js$/.test(specifier)) {
      return nextResolve(`${specifier}.js`, context);
    }
    throw error;
  }
}
