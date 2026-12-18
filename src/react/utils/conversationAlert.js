// Pure helpers of the browser alert for new request messages (app-community#1766).
const CHANNELS = {whatsapp: 'WhatsApp', email: 'E-mail'};

const normalizeText = value => String(value ?? '').trim();
const idOf = value => normalizeText(value && typeof value === 'object' ? value.id : value).replace(/\D/g, '');

// Only customer messages ("received") of the current company raise an alert.
const isConversationAlert = (message, companyId) => {
  if (normalizeText(message?.event) !== 'conversation_message') return false;
  if (normalizeText(message?.status).toLowerCase() !== 'received') return false;
  const messageCompany = idOf(message?.companyId ?? message?.company);
  return !companyId || !messageCompany || messageCompany === String(companyId);
};

const conversationAlertKey = message =>
  `${idOf(message?.task_id)}:${normalizeText(message?.interaction_id)}:${normalizeText(message?.sentAt)}`;

const conversationAlertContent = message => {
  const taskId = idOf(message?.task_id);
  const channel = CHANNELS[normalizeText(message?.channel).toLowerCase()];
  return {
    title: 'Nova mensagem',
    body: [taskId ? `Chamado #${taskId}` : 'Chamado', channel].filter(Boolean).join(' · '),
    tag: `conversation-${taskId || 'new'}`,
  };
};

module.exports = {conversationAlertContent, conversationAlertKey, idOf, isConversationAlert};
