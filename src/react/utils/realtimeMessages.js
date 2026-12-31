// Realtime messages wait in `store.messages` until a screen consumes them. A store no open screen reads
// (or messages of another company) was never emptied and grew all day on the PCP display (ui-ppc#196),
// so only the newest ones are kept. Screens reload from the API on these events: old ones carry nothing.
const MAX_STORE_MESSAGES = 200;

const appendStoreMessages = (current, incoming, max = MAX_STORE_MESSAGES) =>
  [...(Array.isArray(current) ? current : []), ...incoming].slice(-max);

module.exports = {MAX_STORE_MESSAGES, appendStoreMessages};
