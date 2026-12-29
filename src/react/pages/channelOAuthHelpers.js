// Pure helpers of the Shopee/Amazon "Conectar" screen (no react-native imports, unit-tested with node --test).

export const CHANNEL_OAUTH_PROVIDERS = {
  shopee: {
    key: 'shopee',
    label: 'Shopee',
    accent: '#EE4D2D',
    icon: 'shopping-bag',
    queryResult: 'shopee_oauth',
    queryError: 'shopee_error',
    accountLabel: 'Loja',
  },
  amazon: {
    key: 'amazon',
    label: 'Amazon',
    accent: '#FF9900',
    icon: 'package',
    queryResult: 'amazon_oauth',
    queryError: 'amazon_error',
    accountLabel: 'Vendedor',
  },
};

export const CHANNEL_OAUTH_QUERY_KEYS = [
  'shopee_oauth',
  'shopee_error',
  'amazon_oauth',
  'amazon_error',
];

export const isTruthyFlag = value =>
  value === true ||
  value === 1 ||
  value === '1' ||
  String(value).trim().toLowerCase() === 'true';

/** 'homologation' = platform app credentials not set yet (button disabled, no error). */
export const resolveChannelState = status => {
  if (isTruthyFlag(status?.connected)) {
    return 'connected';
  }
  if (status?.configured === false) {
    return 'homologation';
  }

  return 'pending';
};

export const resolveAccountId = (providerKey, status) =>
  String((providerKey === 'amazon' ? status?.seller_id : status?.shop_id) ?? '').trim();

export const formatTokenExpiry = value => {
  if (!value) {
    return '';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return date.toLocaleString('pt-BR');
};

const OAUTH_ERRORS = {
  invalid_state: 'O link de autorização expirou. Tente conectar novamente.',
  invalid_app_domain: 'Não foi possível identificar o ambiente da empresa.',
  missing_code: 'A autorização não foi concluída.',
  main_account_not_supported: 'Autorize uma loja específica, não a conta principal.',
  shop_already_linked: 'Esta loja já está conectada a outra empresa.',
  seller_already_linked: 'Este vendedor já está conectado a outra empresa.',
  token_exchange_failed: 'O marketplace recusou a autorização. Tente novamente.',
  missing_client_config: 'Integração em homologação.',
  missing_partner_config: 'Integração em homologação.',
  missing_application_id: 'Integração em homologação.',
};

export const formatOAuthError = (label, code) =>
  OAUTH_ERRORS[code] || `Não foi possível conectar a ${label}.`;

/** Reads the result the backend appends to the return URL (`shopee_oauth=success|error`). */
export const readOAuthResult = (provider, search) => {
  const params = new URLSearchParams(search || '');
  const result = params.get(provider.queryResult);
  if (!result) {
    return null;
  }

  return {success: result === 'success', error: params.get(provider.queryError) || ''};
};

export const stripOAuthParams = href => {
  const url = new URL(href);
  CHANNEL_OAUTH_QUERY_KEYS.forEach(key => url.searchParams.delete(key));
  url.hash = '';

  return url.toString();
};
