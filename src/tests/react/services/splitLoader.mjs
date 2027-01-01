const mocks = {
  './Cielo/Checkout': 'export const runCieloCheckoutPayment = () => {throw Error("unexpected Cielo call")}',
  './InfinitePay/Checkout': 'export const runInfinitePayCheckoutPayment = () => {throw Error("unexpected InfinitePay call")}',
  '@controleonline/react-native-getnet-payment': 'export default globalThis.testGetnet',
};

export function resolve(name, context, nextResolve) {
  if (Object.hasOwn(mocks, name)) {
    return {url: 'data:text/javascript,' + encodeURIComponent(mocks[name]), shortCircuit: true};
  }
  return nextResolve(name, context);
}
