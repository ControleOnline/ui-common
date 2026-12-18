const test = require('node:test');
const assert = require('node:assert/strict');
const {conversationAlertContent, conversationAlertKey, isConversationAlert} = require('../../../react/utils/conversationAlert');

const message = {event: 'conversation_message', status: 'received', companyId: 7, task_id: 54, interaction_id: 258, channel: 'whatsapp', sentAt: 'x'};

test('alerts customer messages of the current company only', () => {
  assert.equal(isConversationAlert(message, '7'), true);
  assert.equal(isConversationAlert(message, ''), true);
  assert.equal(isConversationAlert({...message, companyId: 8}, '7'), false);
  assert.equal(isConversationAlert({...message, status: 'updated'}, '7'), false);
  assert.equal(isConversationAlert({...message, event: 'mcp_chat_reply'}, '7'), false);
});

test('builds the alert text and a stable key', () => {
  assert.deepEqual(conversationAlertContent(message), {title: 'Nova mensagem', body: 'Chamado #54 · WhatsApp', tag: 'conversation-54'});
  assert.equal(conversationAlertContent({task_id: '/tasks/9'}).body, 'Chamado #9');
  assert.equal(conversationAlertKey(message), '54:258:x');
});
