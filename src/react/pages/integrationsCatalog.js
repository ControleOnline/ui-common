import {getOrderChannelLogo} from '@assets/ppc/channels';
import {SUPPLIER_INTEGRATION_LIST} from './supplierIntegrations';
import {
  LEGACY_DFE_SYNC_KEY,
  resolveDfeAcknowledge,
  resolveDfeDownload,
} from './fiscalDfeSettings';

const buildLogo = app => {
  try {
    return getOrderChannelLogo({app});
  } catch {
    return null;
  }
};

export const INTEGRATION_LIST = [
  {
    key: '99food',
    label: '99Food',
    route: 'MarketplaceIntegrationPage',
    routeParams: {
      providerKey: '99food',
    },
    accent: '#F97316',
    logo: buildLogo('99Food'),
  },
  {
    key: 'ifood',
    label: 'iFood',
    route: 'MarketplaceIntegrationPage',
    routeParams: {
      providerKey: 'ifood',
    },
    accent: '#EA580C',
    logo: buildLogo('iFood'),
  },
  {
    key: 'mercadolivre',
    label: 'Mercado Livre',
    route: 'MarketplaceIntegrationPage',
    routeParams: {
      providerKey: 'mercadolivre',
    },
    accent: '#FFE600',
    icon: 'shopping-bag',
  },
  {
    key: 'shopee',
    label: 'Shopee',
    route: 'MarketplaceIntegrationPage',
    routeParams: {
      providerKey: 'shopee',
    },
    accent: '#EE4D2D',
    icon: 'shopping-bag',
  },
  {
    key: 'amazon',
    label: 'Amazon',
    route: 'MarketplaceIntegrationPage',
    routeParams: {
      providerKey: 'amazon',
    },
    accent: '#FF9900',
    icon: 'package',
  },
  {
    key: 'linkedin',
    label: 'LinkedIn',
    route: 'MarketplaceIntegrationPage',
    routeParams: {
      providerKey: 'linkedin',
    },
    accent: '#0A66C2',
    icon: 'link',
  },
  {
    key: 'uber',
    label: 'Uber',
    route: 'UberIntegrationPage',
    accent: '#111827',
    icon: 'truck',
  },
  {
    key: 'price-intelligence',
    label: 'Inteligência de preços',
    route: 'PriceIntelligencePage',
    accent: '#16A34A',
    icon: 'trending-up',
  },
  {
    key: 'asaas',
    label: 'Asaas',
    route: 'AsaasIntegrationPage',
    accent: '#2563EB',
    icon: 'credit-card',
  },
  {
    key: 'clicksign',
    label: 'ClickSign',
    route: 'ClickSignIntegrationPage',
    accent: '#0F172A',
    icon: 'file-text',
  },
  {
    key: 'receita-federal',
    label: 'Receita Federal',
    route: 'IntegrationConfigPage',
    routeParams: {
      providerKey: 'receita-federal',
    },
    accent: '#166534',
    icon: 'file-text',
  },
  {
    key: 'sem-parar',
    label: 'Sem Parar',
    route: 'IntegrationConfigPage',
    routeParams: {
      providerKey: 'sem-parar',
    },
    accent: '#0EA5E9',
    icon: 'truck',
  },
  {
    key: 'ai-grok',
    label: 'Grok (xAI)',
    route: 'AiProviderConfigPage',
    routeParams: {providerKey: 'grok'},
    accent: '#111827',
    icon: 'cpu',
  },
  {
    key: 'ai-openai',
    label: 'Codex / OpenAI',
    route: 'AiProviderConfigPage',
    routeParams: {providerKey: 'openai'},
    accent: '#10A37F',
    icon: 'cpu',
  },
  {
    key: 'ai-gemini',
    label: 'Gemini',
    route: 'AiProviderConfigPage',
    routeParams: {providerKey: 'gemini'},
    accent: '#4285F4',
    icon: 'cpu',
  },
  {
    key: 'ai-claude',
    label: 'Claude',
    route: 'AiProviderConfigPage',
    routeParams: {providerKey: 'claude'},
    accent: '#D97706',
    icon: 'cpu',
  },
  {
    key: 'ai-knowledge-base',
    label: 'Base de conhecimento (IA)',
    route: 'KnowledgeBaseConfigPage',
    routeParams: {},
    accent: '#7C3AED',
    icon: 'book-open',
  },
  // AI answers in audio: voice, speed, cadence and personality (api-whisper#19).
  {
    key: 'ai-voice',
    label: 'Voz da IA',
    route: 'AiVoiceConfigPage',
    routeParams: {},
    accent: '#7C3AED',
    icon: 'mic',
  },
  // Ticket manager where the AI opens tasks (app-community#1819). The backend (api-platform-mcp
  // McpTicketManager) reads ai-ticket-manager and the private JSON configs TICKET_*.
  {
    key: 'ai-ticket-manager',
    label: 'Gerenciador de chamados (IA)',
    route: 'IntegrationConfigPage',
    routeParams: {providerKey: 'ai-ticket-manager'},
    accent: '#7C3AED',
    icon: 'inbox',
  },
  {
    key: 'ticket-github',
    label: 'GitHub',
    route: 'IntegrationConfigPage',
    routeParams: {providerKey: 'ticket-github'},
    accent: '#24292F',
    icon: 'github',
  },
  {
    key: 'ticket-jira',
    label: 'Jira',
    route: 'IntegrationConfigPage',
    routeParams: {providerKey: 'ticket-jira'},
    accent: '#0052CC',
    icon: 'clipboard',
  },
  {
    key: 'ticket-trello',
    label: 'Trello',
    route: 'IntegrationConfigPage',
    routeParams: {providerKey: 'ticket-trello'},
    accent: '#0079BF',
    icon: 'trello',
  },
  {
    key: 'ticket-notion',
    label: 'Notion',
    route: 'IntegrationConfigPage',
    routeParams: {providerKey: 'ticket-notion'},
    accent: '#111111',
    icon: 'file-text',
  },
  {
    key: 'google-oauth',
    label: 'Google Login',
    route: 'IntegrationConfigPage',
    routeParams: {providerKey: 'google-oauth'},
    accent: '#EA4335',
    icon: 'log-in',
  },
  {
    key: 'cielo',
    label: 'Cielo',
    route: 'IntegrationConfigPage',
    routeParams: {providerKey: 'cielo'},
    accent: '#00A4E0',
    icon: 'credit-card',
  },
  {
    key: 'new-relic',
    label: 'New Relic',
    route: 'IntegrationConfigPage',
    routeParams: {providerKey: 'new-relic'},
    accent: '#1CE783',
    icon: 'activity',
  },
  {
    key: 'spotify',
    label: 'Spotify',
    route: 'IntegrationConfigPage',
    routeParams: {providerKey: 'spotify'},
    accent: '#1DB954',
    icon: 'music',
  },
  // Price sources of a supplier (ui-providers#14): only listed with category=supplier.
  ...SUPPLIER_INTEGRATION_LIST,
];

export const INTEGRATION_CONFIGS = {
  linkedin: {
    key: 'linkedin',
    label: 'LinkedIn',
    accent: '#0A66C2',
    icon: 'link',
    description:
      'Conecte a conta LinkedIn da empresa para publicacoes e integracoes sociais.',
    oauthConnect: true,
    authorizationEndpoint: '/integrations/linkedin/authorization-page',
    connectLabel: 'Conectar LinkedIn',
    requiredKeys: [],
    fields: [],
  },
  uber: {
    key: 'uber',
    label: 'Uber',
    accent: '#111827',
    icon: 'truck',
    description:
      'Conecte sua conta Uber para descobrir e provisionar a store automaticamente.',
    oauthConnect: true,
    authorizationEndpoint:
      '/marketplace/integrations/uber/store/authorization-page',
    connectLabel: 'Conectar Uber',
    requiredKeys: ['OAUTH_UBER_STORE_ID'],
    fields: [],
  },
  asaas: {
    key: 'asaas',
    label: 'Asaas',
    accent: '#2563EB',
    icon: 'credit-card',
    description: 'Chaves da conta para cobranca/PIX e token exclusivo do Webhook Asaas.',
    saveLabel: 'Salvar Asaas',
    requiredKeys: ['asaas-key', 'asaas-receiver-pix-key', 'asaas-webhook-token'],
    fields: [
      {
        key: 'asaas-key',
        label: 'Asaas key',
        placeholder: 'Informe a chave de acesso do Asaas',
        secureTextEntry: true,
      },
      {
        key: 'asaas-receiver-pix-key',
        label: 'Receiver PIX key',
        placeholder: 'Informe a chave PIX de recebimento',
        secureTextEntry: true,
      },
      {
        key: 'asaas-webhook-token',
        label: 'Webhook token',
        placeholder: 'Token de autenticacao do Webhook no painel Asaas',
        secureTextEntry: true,
      },

    ],
  },
  clicksign: {
    key: 'clicksign',
    label: 'ClickSign',
    accent: '#0F172A',
    icon: 'file-text',
    description:
      'Chave usada pelo fluxo de assinatura e webhook da empresa atual.',
    saveLabel: 'Salvar ClickSign',
    requiredKeys: ['clicksign-key'],
    fields: [
      {
        key: 'clicksign-key',
        label: 'ClickSign key',
        placeholder: 'Informe a chave da ClickSign',
        secureTextEntry: true,
      },
    ],
  },

  'receita-federal': {
    key: 'receita-federal',
    label: 'Receita Federal',
    accent: '#166534',
    icon: 'file-text',
    description:
      'Configurações fiscais por tipo de documento (NF-e, cupom, NFS-e, CT-e, pré-notas).',
    saveLabel: 'Salvar configurações fiscais',
    requiredKeys: [
      'receita-federal-tax-regime',
      'receita-federal-certificate-file',
      'receita-federal-certificate-password',
    ],
    tabs: [
      {
        key: 'general',
        label: 'Gerais',
        description: 'Dados compartilhados pela empresa para emissão fiscal.',
        fields: [
          {
            key: 'receita-federal-tax-regime',
            label: 'Regime tributário',
            type: 'select',
            options: [
              { value: '1', label: 'Simples Nacional' },
              { value: '2', label: 'Simples Nacional - excesso sublimite' },
              { value: '3', label: 'Regime Normal' },
            ],
          },
          {
            key: 'receita-federal-environment',
            label: 'Ambiente SEFAZ',
            type: 'select',
            options: [
              { value: '2', label: 'Homologação' },
              { value: '1', label: 'Produção' },
            ],
          },
          {
            key: 'receita-federal-certificate-file',
            label: 'Certificado digital (.pfx / .p12)',
            type: 'file',
            accept: '.pfx,.p12,application/x-pkcs12',
            fileContext: 'company_certificate',
            companyScopedFilePicker: true,
            certificateCheck: true,
          },
          {
            key: 'receita-federal-certificate-password',
            label: 'Senha do certificado',
            placeholder: 'Informe a senha do certificado',
            secureTextEntry: true,
          },
          {
            key: 'receita-federal-state-registration',
            label: 'Inscrição estadual',
            placeholder: 'IE do emitente',
          },
        ],
      },
      {
        key: 'nfe',
        label: 'NF-e (produtos)',
        description:
          'Nota Fiscal Eletrônica modelo 55 — saída de mercadorias. Use a série e o número seguinte ao da última nota emitida em outro sistema (ex.: Faturador do Mercado Livre).',
        fields: [
          {
            key: 'receita-federal-nfe-serie',
            label: 'Série da NF-e',
            placeholder: 'Ex.: 1',
          },
          {
            key: 'receita-federal-nfe-next-number',
            label: 'Próximo número da NF-e',
            placeholder: 'Ex.: 1501',
          },
          {
            key: 'fiscal-dfe-auto-download',
            label: 'Baixar NF-e de compra automaticamente',
            type: 'select',
            options: [
              { value: '1', label: 'Ligado' },
              { value: '0', label: 'Desligado' },
            ],
            resolveValue: resolveDfeDownload,
            readKeys: [LEGACY_DFE_SYNC_KEY],
          },
          {
            key: 'fiscal-dfe-auto-acknowledge',
            label: 'Ciência da operação automática',
            type: 'select',
            options: [
              { value: '1', label: 'Sim' },
              { value: '0', label: 'Não' },
            ],
            resolveValue: resolveDfeAcknowledge,
          },
        ],
      },
      {
        key: 'nfce',
        label: 'NFC-e / Cupom',
        description:
          'Cupom fiscal eletrônico modelo 65 — consumidor final. Use a série e o número seguinte ao da última nota emitida em outro sistema (ex.: Faturador do Mercado Livre).',
        fields: [
          {
            key: 'receita-federal-nfce-serie',
            label: 'Série da NFC-e',
            placeholder: 'Ex.: 1',
          },
          {
            key: 'receita-federal-nfce-next-number',
            label: 'Próximo número da NFC-e',
            placeholder: 'Ex.: 1501',
          },
        ],
      },
      {
        key: 'nfse',
        label: 'NFS-e (serviços)',
        description: 'Nota de serviços eletrônica — prestação de serviços.',
        fields: [
          // NFS-e provider-specific fields are not supported by the current backend.
        ],
      },
      {
        key: 'cte',
        label: 'CT-e',
        description: 'Conhecimento de Transporte Eletrônico.',
        fields: [
          {
            key: 'receita-federal-cte-serie',
            label: 'Série do CT-e',
            placeholder: 'Ex.: 1',
          },
          {
            key: 'receita-federal-cte-rntrc',
            label: 'RNTRC',
            placeholder: 'Registro da transportadora na ANTT',
          },
          {
            key: 'receita-federal-mdfe-enabled',
            label: 'Habilitar MDF-e',
            type: 'switch',
          },
          {
            key: 'receita-federal-mdfe-serie',
            label: 'Série do MDF-e',
            placeholder: 'Ex.: 1',
          },
        ],
      },
    ],
    fields: [],
  },

  'sem-parar': {
    key: 'sem-parar',
    label: 'Sem Parar',
    accent: '#0EA5E9',
    icon: 'truck',
    description:
      'Credenciais da empresa para emissao de vale-pedagio via Sem Parar.',
    saveLabel: 'Salvar Sem Parar',
    // Backend (api-platform-integration SemPararConfig) reads a single private JSON key.
    bundleKey: 'SEM_PARAR',
    visibility: 'private',
    requiredKeys: ['ENABLED', 'CLIENT_ID', 'CLIENT_SECRET', 'USERNAME', 'PASSWORD'],
    fields: [
      {
        key: 'ENABLED',
        label: 'Ativo',
        type: 'select',
        options: [
          {value: '1', label: 'Sim'},
          {value: '0', label: 'Nao'},
        ],
      },
      {
        key: 'ENVIRONMENT',
        label: 'Ambiente',
        type: 'select',
        options: [
          {value: 'sandbox', label: 'Sandbox'},
          {value: 'production', label: 'Producao'},
        ],
      },
      {
        key: 'CLIENT_ID',
        label: 'Client ID',
        placeholder: 'Client ID Sem Parar',
      },
      {
        key: 'CLIENT_SECRET',
        label: 'Client secret',
        placeholder: 'Client secret Sem Parar',
        secureTextEntry: true,
      },
      {
        key: 'USERNAME',
        label: 'Usuario',
        placeholder: 'Usuario da API',
      },
      {
        key: 'PASSWORD',
        label: 'Senha',
        placeholder: 'Senha da API',
        secureTextEntry: true,
      },
      {
        key: 'CONVENIADO',
        label: 'Conveniado',
        placeholder: 'Codigo do conveniado (se aplicavel)',
      },
    ],
  },

  // Ticket managers of the AI (app-community#1819).
  'ai-ticket-manager': {
    key: 'ai-ticket-manager',
    label: 'Gerenciador de chamados (IA)',
    accent: '#7C3AED',
    icon: 'inbox',
    description:
      'Onde a IA abre as tarefas pedidas pelo super admin e as da revisao semanal dos atendimentos. Conecte o servico escolhido na integracao dele (GitHub, Jira, Trello ou Notion). Sem escolha, fica o GitHub da plataforma.',
    saveLabel: 'Salvar gerenciador',
    visibility: 'private',
    requiredKeys: ['ai-ticket-manager'],
    fields: [
      {
        key: 'ai-ticket-manager',
        label: 'Gerenciador',
        type: 'select',
        options: [
          {value: 'github', label: 'GitHub'},
          {value: 'jira', label: 'Jira'},
          {value: 'trello', label: 'Trello'},
          {value: 'notion', label: 'Notion'},
        ],
      },
    ],
  },
  'ticket-github': {
    key: 'ticket-github',
    label: 'GitHub',
    accent: '#24292F',
    icon: 'github',
    description:
      'Repositorio onde a IA abre as issues. Token fine-grained com permissao de Issues (leitura e escrita) no repositorio.',
    saveLabel: 'Salvar GitHub',
    bundleKey: 'TICKET_GITHUB',
    visibility: 'private',
    requiredKeys: ['TOKEN', 'OWNER', 'REPO'],
    fields: [
      {key: 'OWNER', label: 'Organizacao ou usuario', placeholder: 'minha-empresa'},
      {key: 'REPO', label: 'Repositorio padrao', placeholder: 'sistema'},
      {key: 'TOKEN', label: 'Token', placeholder: 'github_pat_...', secureTextEntry: true},
    ],
  },
  'ticket-jira': {
    key: 'ticket-jira',
    label: 'Jira',
    accent: '#0052CC',
    icon: 'clipboard',
    description:
      'Projeto do Jira Cloud onde a IA abre as tarefas. O token de API e criado em id.atlassian.com (Seguranca > Tokens de API).',
    saveLabel: 'Salvar Jira',
    bundleKey: 'TICKET_JIRA',
    visibility: 'private',
    requiredKeys: ['BASE_URL', 'EMAIL', 'API_TOKEN', 'PROJECT_KEY'],
    fields: [
      {key: 'BASE_URL', label: 'Endereco do Jira', placeholder: 'https://minha-empresa.atlassian.net'},
      {key: 'EMAIL', label: 'E-mail da conta', placeholder: 'ti@empresa.com.br'},
      {key: 'API_TOKEN', label: 'Token de API', placeholder: 'Token de API do Jira', secureTextEntry: true},
      {key: 'PROJECT_KEY', label: 'Chave do projeto', placeholder: 'SUP'},
      {key: 'ISSUE_TYPE', label: 'Tipo de item', placeholder: 'Task (padrao)'},
    ],
  },
  'ticket-trello': {
    key: 'ticket-trello',
    label: 'Trello',
    accent: '#0079BF',
    icon: 'trello',
    description:
      'Lista do Trello onde a IA cria os cartoes. A chave e o token vem de trello.com/power-ups/admin.',
    saveLabel: 'Salvar Trello',
    bundleKey: 'TICKET_TRELLO',
    visibility: 'private',
    requiredKeys: ['API_KEY', 'TOKEN', 'LIST_ID'],
    fields: [
      {key: 'API_KEY', label: 'Chave de API', placeholder: 'Chave de API do Trello'},
      {key: 'TOKEN', label: 'Token', placeholder: 'Token do Trello', secureTextEntry: true},
      {key: 'LIST_ID', label: 'ID da lista', placeholder: 'ID da lista onde entram os cartoes'},
    ],
  },
  'ticket-notion': {
    key: 'ticket-notion',
    label: 'Notion',
    accent: '#111111',
    icon: 'file-text',
    description:
      'Banco de dados do Notion onde a IA cria as paginas. Crie uma integracao interna em notion.so/my-integrations e compartilhe o banco com ela.',
    saveLabel: 'Salvar Notion',
    bundleKey: 'TICKET_NOTION',
    visibility: 'private',
    requiredKeys: ['TOKEN', 'DATABASE_ID'],
    fields: [
      {key: 'TOKEN', label: 'Token da integracao', placeholder: 'secret_...', secureTextEntry: true},
      {key: 'DATABASE_ID', label: 'ID do banco de dados', placeholder: 'ID do banco (32 caracteres)'},
      {key: 'TITLE_PROPERTY', label: 'Propriedade do titulo', placeholder: 'Name (padrao)'},
    ],
  },

  'google-oauth': {
    key: 'google-oauth',
    label: 'Google Login',
    accent: '#EA4335',
    icon: 'log-in',
    description:
      'Client ID OAuth Google da empresa principal. Controla o botao Entrar com Google no login web.',
    visibility: 'public',
    requiredKeys: [],
    fields: [
      {
        key: 'OAUTH_GOOGLE_CLIENT_ID',
        label: 'OAUTH_GOOGLE_CLIENT_ID',
        placeholder: 'xxxxx.apps.googleusercontent.com',
      },
    ],
  },
  cielo: {
    key: 'cielo',
    label: 'Cielo',
    accent: '#00A4E0',
    icon: 'credit-card',
    description:
      'Credenciais Cielo vinculadas a empresa principal (pagamento).',
    bundleKey: 'CIELO',
    visibility: 'private',
    requiredKeys: ['ACCESS_TOKEN', 'CLIENT_ID'],
    fields: [
      {
        key: 'ACCESS_TOKEN',
        label: 'ACCESS_TOKEN',
        placeholder: 'Token da integracao Cielo',
        secureTextEntry: true,
      },
      {
        key: 'CLIENT_ID',
        label: 'CLIENT_ID',
        placeholder: 'Client ID da Cielo',
      },
      {
        key: 'EMAIL',
        label: 'EMAIL',
        placeholder: 'financeiro@empresa.com.br',
      },
      {
        key: 'MERCHANT_CODE',
        label: 'MERCHANT_CODE',
        placeholder: 'Codigo do estabelecimento',
      },
    ],
  },
  'new-relic': {
    key: 'new-relic',
    label: 'New Relic',
    accent: '#1CE783',
    icon: 'activity',
    description: 'Observabilidade centralizada na empresa principal.',
    bundleKey: 'NEW_RELIC',
    visibility: 'private',
    requiredKeys: [],
    fields: [
      {
        key: 'LICENSE_KEY',
        label: 'LICENSE_KEY',
        placeholder: 'License key',
        secureTextEntry: true,
      },
      {
        key: 'APPLICATION_ID',
        label: 'APPLICATION_ID',
        placeholder: 'Application ID',
      },
      {
        key: 'ACCOUNT_ID',
        label: 'ACCOUNT_ID',
        placeholder: 'Account ID',
      },
      {
        key: 'TRUST_KEY',
        label: 'TRUST_KEY',
        placeholder: 'Trust key',
        secureTextEntry: true,
      },
      {
        key: 'BEACON',
        label: 'BEACON',
        placeholder: 'bam.nr-data.net',
      },
      {
        key: 'ERROR_BEACON',
        label: 'ERROR_BEACON',
        placeholder: 'bam.nr-data.net',
      },
    ],
  },
  spotify: {
    key: 'spotify',
    label: 'Spotify',
    accent: '#1DB954',
    icon: 'music',
    description: 'Credenciais Spotify da empresa principal.',
    bundleKey: 'SPOTIFY',
    visibility: 'private',
    requiredKeys: [],
    fields: [
      {
        key: 'CLIENT_ID',
        label: 'CLIENT_ID',
        placeholder: 'Spotify Client ID',
      },
      {
        key: 'CLIENT_SECRET',
        label: 'CLIENT_SECRET',
        placeholder: 'Spotify Client Secret',
        secureTextEntry: true,
      },
    ],
  },

};

export const getIntegrationListItem = key =>
  INTEGRATION_LIST.find(item => item.key === key) || null;

export const getIntegrationConfig = key => INTEGRATION_CONFIGS[key] || null;

export const parseIntegrationCollection = response => {
  if (Array.isArray(response)) {
    return response;
  }

  if (Array.isArray(response?.member)) {
    return response.member;
  }

  if (Array.isArray(response?.items)) {
    return response.items;
  }

  if (Array.isArray(response?.['hydra:member'])) {
    return response['hydra:member'];
  }

  return [];
};

export const getIntegrationByKey = (response, key) => {
  const normalizedKey = String(key || '')
    .trim()
    .toLowerCase();

  if (!normalizedKey) {
    return null;
  }

  return (
    parseIntegrationCollection(response).find(
      item =>
        String(item?.key || '')
          .trim()
          .toLowerCase() === normalizedKey,
    ) || null
  );
};
