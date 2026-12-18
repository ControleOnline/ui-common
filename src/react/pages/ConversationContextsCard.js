import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { useStore } from '@store';
import { fetchPeopleConfigs } from './fetchPeopleConfigs';

// Attendance contexts served by the company's numbers/mailboxes (app-community#1764).
// With more than one enabled, the customer's first message gets a simple menu (no AI)
// and the request opens in the context the customer picks.
export const CONVERSATION_CONTEXTS_KEY = 'conversation-contexts';
export const CONVERSATION_CONTEXTS = [
  ['support', 'Suporte'],
  ['relationship', 'Comercial'],
];
const DEFAULT_CONTEXTS = ['support'];

export const parseConversationContexts = value => {
  let list = value;
  if (typeof value === 'string') {
    try {
      list = JSON.parse(value);
    } catch (e) {
      list = value.split(',');
    }
  }
  const valid = CONVERSATION_CONTEXTS.map(([key]) => key);
  const keys = (Array.isArray(list) ? list : [])
    .map(item => String(item || '').trim())
    .filter((item, index, all) => valid.includes(item) && all.indexOf(item) === index);
  return keys.length ? keys : DEFAULT_CONTEXTS;
};

export default function ConversationContextsCard({ peopleIri, styles, brandColors, showError, showSuccess }) {
  const configsStore = useStore('configs');
  const [enabled, setEnabled] = useState(DEFAULT_CONTEXTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchPeopleConfigs({ peopleIri, configKeys: [CONVERSATION_CONTEXTS_KEY] })
      .then(items => {
        if (active) setEnabled(parseConversationContexts(items?.[0]?.configValue));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [peopleIri]);

  const toggle = useCallback(async key => {
    const next = enabled.includes(key) ? enabled.filter(item => item !== key) : [...enabled, key];
    if (!next.length) {
      showError?.('Deixe pelo menos um contexto habilitado.');
      return;
    }
    const ordered = CONVERSATION_CONTEXTS.map(([item]) => item).filter(item => next.includes(item));
    setSaving(true);
    try {
      await configsStore.actions.addConfigs({
        configKey: CONVERSATION_CONTEXTS_KEY,
        configValue: JSON.stringify(ordered),
        people: peopleIri,
        visibility: 'private',
      });
      setEnabled(ordered);
      showSuccess?.('Contextos de atendimento atualizados.');
    } catch (error) {
      showError?.(error?.message || 'Nao foi possivel salvar os contextos.');
    } finally {
      setSaving(false);
    }
  }, [configsStore, enabled, peopleIri, showError, showSuccess]);

  return (
    <View style={{ marginTop: 16 }}>
      <Text style={styles.inputLabel}>Contextos de atendimento</Text>
      {loading ? (
        <ActivityIndicator color={brandColors.primary} />
      ) : (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
          {CONVERSATION_CONTEXTS.map(([key, label]) => {
            const active = enabled.includes(key);
            return (
              <TouchableOpacity
                key={key}
                disabled={saving}
                onPress={() => toggle(key)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  borderWidth: 1,
                  borderColor: active ? brandColors.primary : '#CBD5E1',
                  backgroundColor: active ? brandColors.primary : 'transparent',
                  borderRadius: 14,
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  opacity: saving ? 0.6 : 1,
                }}>
                <Icon name={active ? 'check-square' : 'square'} size={14} color={active ? '#FFFFFF' : '#334155'} />
                <Text style={{ color: active ? '#FFFFFF' : '#334155', fontSize: 12 }}>{label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
      <Text style={styles.helperText}>
        {enabled.length > 1
          ? 'Todos os numeros atendem estes contextos. Na primeira mensagem o cliente recebe um menu e o chamado abre no contexto escolhido.'
          : 'Todos os numeros atendem este contexto: o chamado abre direto nele.'}
        {' '}Com IA configurada, ela atende primeiro e encaminha.
      </Text>
    </View>
  );
}
