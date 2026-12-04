/**
 * @agents Knowledge base of the company's AI (app-community#1805): documentation sources (MediaWiki, WordPress)
 * the AI searches to answer customers and internal chats, sending the article link. Uses /mcp/chat/config
 * (knowledge / knowledge_sources); passwords and keys stay server-side (masked on GET).
 */
import React, {useCallback, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {Picker} from '@react-native-picker/picker';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useFocusEffect} from '@react-navigation/native';

import {api} from '@controleonline/ui-common/src/api';
import useToastMessage from '@controleonline/ui-crm/src/react/hooks/useToastMessage';
import {useStore} from '@store';
import {colors} from '@controleonline/../../src/styles/colors';
import {resolveThemePalette} from '@controleonline/../../src/styles/branding';

const DEFAULT_TYPES = {mediawiki: 'MediaWiki', wordpress: 'WordPress'};

const TYPE_HELP = {
  mediawiki: {
    url: 'Endereço da wiki, ex.: https://ajuda.suaempresa.com',
    user: 'Usuário do bot (Special:BotPasswords), ex.: Admin@mcp. Opcional: sem ele só as páginas públicas são lidas.',
    secret: 'Senha do bot gerada em Special:BotPasswords',
  },
  wordpress: {
    url: 'Endereço do site, ex.: https://www.suaempresa.com',
    user: 'Usuário do WordPress. Opcional: sem ele só os posts e páginas públicos são lidos.',
    secret: 'Senha de aplicativo (Usuários → Perfil → Senhas de aplicativo)',
  },
};

const newSource = () => ({
  id: '',
  type: 'mediawiki',
  label: '',
  url: '',
  user: '',
  secret: '',
  enabled: true,
  has_secret: false,
  secret_masked: null,
});

export default function KnowledgeBaseConfigPage() {
  const peopleStore = useStore('people');
  const themeStore = useStore('theme');
  const {currentCompany} = peopleStore.getters || {};
  const {colors: themeColors} = themeStore.getters || {};
  const brand = resolveThemePalette(themeColors || colors || {});
  const {showError, showSuccess} = useToastMessage();
  const companyId = currentCompany?.id || null;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [types, setTypes] = useState(DEFAULT_TYPES);
  const [sources, setSources] = useState([]);

  const styles = useMemo(
    () => ({
      container: {flex: 1, backgroundColor: brand.background || '#F8FAFC'},
      scroll: {padding: 16, paddingBottom: 40},
      card: {
        backgroundColor: brand.surface || '#FFF',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: brand.border || '#E2E8F0',
        padding: 16,
        marginBottom: 12,
      },
      title: {fontSize: 18, fontWeight: '700', color: brand.text || '#0F172A', marginBottom: 4},
      subtitle: {fontSize: 15, fontWeight: '700', color: brand.text || '#0F172A'},
      helper: {fontSize: 13, color: brand.textSecondary || '#64748B', marginTop: 4},
      label: {fontSize: 13, fontWeight: '600', color: brand.textSecondary || '#64748B', marginBottom: 6, marginTop: 12},
      input: {
        borderWidth: 1,
        borderColor: brand.border || '#E2E8F0',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        color: brand.text || '#0F172A',
        backgroundColor: brand.inputBackground || '#FFF',
      },
      picker: {
        borderWidth: 1,
        borderColor: brand.border || '#E2E8F0',
        borderRadius: 8,
        backgroundColor: brand.inputBackground || '#FFF',
      },
      row: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
      link: {color: brand.primary || '#2563EB', fontWeight: '600', paddingVertical: 8},
      remove: {color: brand.danger || '#DC2626', fontWeight: '600', paddingVertical: 8},
      button: {
        marginTop: 8,
        backgroundColor: brand.primary || '#2563EB',
        borderRadius: 10,
        paddingVertical: 14,
        alignItems: 'center',
      },
      buttonText: {color: '#FFF', fontWeight: '700', fontSize: 15},
      center: {flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24},
    }),
    [brand],
  );

  const load = useCallback(async () => {
    if (!companyId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await api.fetch('/mcp/chat/config', {params: {company_id: Number(companyId)}});
      const knowledge = res?.knowledge || {};
      setTypes(knowledge.types && Object.keys(knowledge.types).length ? knowledge.types : DEFAULT_TYPES);
      setSources((knowledge.sources || []).map(s => ({...newSource(), ...s, secret: ''})));
    } catch (e) {
      showError(e?.message || 'Falha ao carregar a base de conhecimento');
    } finally {
      setLoading(false);
    }
  }, [companyId, showError]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const update = (index, field, value) =>
    setSources(prev => prev.map((s, i) => (i === index ? {...s, [field]: value} : s)));

  const save = useCallback(async () => {
    if (!companyId) {
      return;
    }
    const invalid = sources.find(s => !/^https:\/\/\S+/i.test(String(s.url || '').trim()));
    if (invalid) {
      showError('Informe o endereço de cada fonte começando com https://');
      return;
    }
    setSaving(true);
    try {
      await api.put('/mcp/chat/config', {
        company_id: Number(companyId),
        knowledge_sources: sources.map(s => ({
          id: s.id,
          type: s.type,
          label: String(s.label || '').trim(),
          url: String(s.url || '').trim(),
          user: String(s.user || '').trim(),
          secret: String(s.secret || '').trim(),
          enabled: !!s.enabled,
        })),
      });
      showSuccess('Base de conhecimento salva.');
      await load();
    } catch (e) {
      showError(e?.message || 'Falha ao salvar');
    } finally {
      setSaving(false);
    }
  }, [companyId, load, showError, showSuccess, sources]);

  if (!companyId) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.center}>
          <Text style={styles.title}>Selecione uma empresa</Text>
          <Text style={styles.helper}>A base de conhecimento é por empresa ativa.</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={brand.primary || '#2563EB'} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.card}>
          <Text style={styles.title}>Base de conhecimento</Text>
          <Text style={styles.helper}>
            Fontes de documentação da empresa (wiki, site). A IA dos chamados e do chat interno procura nelas, responde com
            base no artigo e envia o link. Senhas e chaves não voltam em claro depois de salvas.
          </Text>
        </View>

        {sources.map((source, index) => {
          const help = TYPE_HELP[source.type] || TYPE_HELP.mediawiki;
          return (
            <View key={source.id || `new-${index}`} style={styles.card}>
              <View style={styles.row}>
                <Text style={styles.subtitle}>{source.label || types[source.type] || 'Fonte'}</Text>
                <Switch value={!!source.enabled} onValueChange={v => update(index, 'enabled', v)} disabled={saving} />
              </View>

              <Text style={styles.label}>Tipo</Text>
              <View style={styles.picker}>
                <Picker
                  selectedValue={source.type}
                  onValueChange={v => update(index, 'type', v)}
                  enabled={!saving}>
                  {Object.entries(types).map(([value, label]) => (
                    <Picker.Item key={value} label={label} value={value} />
                  ))}
                </Picker>
              </View>

              <Text style={styles.label}>Nome</Text>
              <TextInput
                style={styles.input}
                value={source.label}
                onChangeText={v => update(index, 'label', v)}
                placeholder="ex.: Central de Ajuda, Site"
                editable={!saving}
              />

              <Text style={styles.label}>Endereço</Text>
              <TextInput
                style={styles.input}
                value={source.url}
                onChangeText={v => update(index, 'url', v)}
                placeholder="https://..."
                autoCapitalize="none"
                keyboardType="url"
                editable={!saving}
              />
              <Text style={styles.helper}>{help.url}</Text>

              <Text style={styles.label}>Usuário (opcional)</Text>
              <TextInput
                style={styles.input}
                value={source.user}
                onChangeText={v => update(index, 'user', v)}
                autoCapitalize="none"
                editable={!saving}
              />
              <Text style={styles.helper}>{help.user}</Text>

              <Text style={styles.label}>Senha / chave de API (opcional)</Text>
              <TextInput
                style={styles.input}
                value={source.secret}
                onChangeText={v => update(index, 'secret', v)}
                placeholder={source.has_secret ? source.secret_masked || '•••• (cadastrada)' : ''}
                secureTextEntry
                autoCapitalize="none"
                editable={!saving}
              />
              <Text style={styles.helper}>{help.secret}</Text>

              <TouchableOpacity
                onPress={() => setSources(prev => prev.filter((_, i) => i !== index))}
                disabled={saving}>
                <Text style={styles.remove}>Remover fonte</Text>
              </TouchableOpacity>
            </View>
          );
        })}

        <TouchableOpacity onPress={() => setSources(prev => [...prev, newSource()])} disabled={saving}>
          <Text style={styles.link}>+ Adicionar fonte</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.button, saving && {opacity: 0.6}]} onPress={save} disabled={saving}>
          <Text style={styles.buttonText}>{saving ? 'Salvando...' : 'Salvar'}</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}
