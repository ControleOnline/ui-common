/*
 * pt-BR copy of the install/notification/update journey (app-community#2107), as defined in the
 * accepted Design/UX prototype ("tabela de textos pt-BR com as chaves pwa"). Kept in one place so
 * the banner and the settings section always say the same thing.
 * Every text goes through the app translator (global.t, store "notifications", type "message"),
 * with the pt-BR text as the key, ui-common#267. Without a translation the pt-BR text is kept as is
 * (the translator's own fallback rewrites hyphens), and the missing key is queued for the catalog.
 */
const TRANSLATION_STORE = 'notifications';
const TRANSLATION_TYPE = 'message';
const PWA_TEXTS = {
  install_title: 'Instale o app neste aparelho',
  install_message: 'Abra mais rápido, direto da tela inicial, mesmo com internet fraca.',
  install_app: 'Instalar app',
  ios_how_to: 'Como instalar',
  ios_step_share: 'Toque em Compartilhar na barra do Safari.',
  ios_step_add: 'Escolha "Adicionar à Tela de Início".',
  ios_step_confirm: 'Toque em "Adicionar".',
  ios_open_in_safari: 'Para instalar no iPhone, abra esta página no Safari.',
  ios_push_needs_install: 'No iPhone, adicione o app à Tela de Início para receber notificações.',
  ios_step_open: 'Abra o app pelo ícone na Tela de Início e toque em "Ativar notificações".',
  push_title: 'Receber avisos neste aparelho?',
  push_message: 'Avisamos de novos pedidos e mensagens mesmo com o app fechado.',
  push_enable: 'Ativar avisos',
  push_enabling: 'Ativando…',
  push_error: 'Não foi possível ativar os avisos.',
  try_again: 'Tentar de novo',
  not_now: 'Agora não',
  not_now_confirmation: 'Tudo bem. Você pode ativar quando quiser em Notificações → App e avisos.',
  update_title: 'Nova versão disponível',
  update_action: 'Atualizar',
  updating: 'Atualizando…',
  offline: 'Sem conexão. Você está vendo a última versão salva.',
  back_online: 'Conexão de volta.',
  settings_title: 'App e avisos',
  settings_description: 'Instale o app e escolha se este aparelho recebe avisos.',
  settings_app: 'App neste aparelho',
  settings_push: 'Avisos neste aparelho',
  state_installed: 'Instalado',
  state_not_installed: 'Não instalado',
  state_push_active: 'Ativo',
  state_push_off: 'Não ativado',
  state_push_blocked: 'Bloqueado no navegador',
  state_push_unsupported: 'Sem suporte neste navegador',
  state_push_needs_install: 'Precisa instalar o app (iPhone)',
  how_to_allow: 'Como liberar',
  how_to_allow_help: 'Abra as configurações do site no navegador (cadeado ao lado do endereço) e permita as notificações.',
  close: 'Fechar',
};

/** Translation of a pt-BR text by the app translator, or the text itself. */
const translateText = text => {
  const translator = typeof global !== 'undefined' ? global.t : undefined;
  if (!text || typeof translator?.t !== 'function') return text || '';
  try {
    const translated = translator.getMessageFromBuckets?.(TRANSLATION_STORE, TRANSLATION_TYPE, text);
    if (translated) return translated;
    translator.t(TRANSLATION_STORE, TRANSLATION_TYPE, text);
  } catch {
    // Translator not ready yet: pt-BR.
  }
  return text;
};

const pwaText = key => translateText(PWA_TEXTS[key] || '');

module.exports = {PWA_TEXTS, TRANSLATION_STORE, TRANSLATION_TYPE, pwaText, translateText};
