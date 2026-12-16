import { mapPasswordErrorMessage } from './passwordPolicy'

const normalizeText = value =>
  typeof value === 'string' || typeof value === 'number'
    ? String(value).trim()
    : ''

// Generic titles that API Platform / Symfony send next to the real message.
const GENERIC_TITLES = /^(an error occurred|internal server error|bad request|unprocessable (entity|content)|request failed|error)$/i

// Fields that carry the real message, in priority order.
// `error` covers the `{response: {error: '...'}}` shape of the users module
// (change-password, create user, create account).
const MESSAGE_KEYS = [
  'detail',
  'hydra:description',
  'description',
  'message',
  'errmsg',
  'error',
]
const TITLE_KEYS = ['hydra:title', 'title']

const firstText = (source, keys, {skipGeneric = false} = {}) => {
  for (const key of keys) {
    const text = normalizeText(source?.[key])
    if (text && !(skipGeneric && GENERIC_TITLES.test(text))) {
      return text
    }
  }
  return ''
}

const resolveMessageList = items =>
  (Array.isArray(items) ? items : [])
    .map(item =>
      typeof item === 'string'
        ? item.trim()
        : firstText(item, MESSAGE_KEYS) || firstText(item, TITLE_KEYS),
    )
    .filter(Boolean)
    .join('\n')
    .trim()

const resolveRaw = (error, depth = 0) => {
  if (error === undefined || error === null || depth > 4) {
    return ''
  }

  if (typeof error === 'string') {
    return error.trim()
  }

  if (Array.isArray(error)) {
    return resolveMessageList(error)
  }

  if (typeof error !== 'object') {
    return ''
  }

  if (Array.isArray(error.violations) && error.violations.length) {
    const violations = resolveMessageList(error.violations)
    if (violations) {
      return violations
    }
  }

  if (Array.isArray(error.message)) {
    const list = resolveMessageList(error.message)
    if (list) {
      return list
    }
  }

  // Nested payloads: axios (`response.data`), our fetch errors (`body`) and
  // the users module envelope (`response.error`).
  for (const nested of [error.response?.data, error.body, error.response, error.error]) {
    if (nested && typeof nested === 'object') {
      const text = resolveRaw(nested, depth + 1)
      if (text) {
        return text
      }
    }
  }

  return (
    firstText(error, MESSAGE_KEYS, {skipGeneric: true}) ||
    firstText(error, TITLE_KEYS, {skipGeneric: true}) ||
    firstText(error, MESSAGE_KEYS) ||
    firstText(error, TITLE_KEYS)
  )
}

const resolveSystemErrorMessage = error => mapPasswordErrorMessage(resolveRaw(error))

export { resolveSystemErrorMessage }
export default resolveSystemErrorMessage
