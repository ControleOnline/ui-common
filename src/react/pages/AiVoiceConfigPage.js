/**
 * @agents Voice of the company AI (answers in audio, api-whisper#19): when to answer in audio, voice with preview,
 * speed + pause + cadence, and personality of the speech. Uses /mcp/chat/voice (api-platform-mcp McpChatVoice).
 */
import React, {useCallback, useMemo, useState} from 'react';
import {ActivityIndicator, ScrollView, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useFocusEffect} from '@react-navigation/native';

import {api} from '@controleonline/ui-common/src/api';
import AudioPlayer from '@controleonline/ui-crm/src/react/components/conversation/AudioPlayer';
import useToastMessage from '@controleonline/ui-crm/src/react/hooks/useToastMessage';
import {useStore} from '@store';
import {colors} from '@controleonline/../../src/styles/colors';
import {resolveThemePalette} from '@controleonline/../../src/styles/branding';

const MODES = [
  {value: 'never', label: 'Nunca'},
  {value: 'audio', label: 'Quando o cliente mandar áudio'},
  {value: 'always', label: 'Sempre'},
];
const PAUSES = [
  {value: 0, label: 'Sem pausa'},
  {value: 0.3, label: 'Curta'},
  {value: 0.6, label: 'Média'},
  {value: 1, label: 'Longa'},
];
const EMPTY = {mode: 'never', voice: '', speed: 1, pause: 0.3, cadence: '', personality: ''};
const round = v => Math.round(v * 10) / 10;

export default function AiVoiceConfigPage() {
  const peopleStore = useStore('people');
  const themeStore = useStore('theme');
  const {currentCompany} = peopleStore.getters || {};
  const brand = resolveThemePalette(themeStore.getters?.colors || colors || {});
  const {showError, showSuccess} = useToastMessage();
  const companyId = currentCompany?.id ? Number(currentCompany.id) : null;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [config, setConfig] = useState(EMPTY);
  const [voices, setVoices] = useState([]);
  const [available, setAvailable] = useState(true);
  const [notice, setNotice] = useState(null);
  const [previewUri, setPreviewUri] = useState(null);

  const s = useMemo(() => styles(brand), [brand]);
  const update = (field, value) => setConfig(prev => ({...prev, [field]: value}));

  const load = useCallback(async () => {
    if (!companyId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await api.fetch('/mcp/chat/voice', {params: {company_id: companyId}});
      const list = Array.isArray(res?.voices) ? res.voices : [];
      setVoices(list);
      setAvailable(res?.available !== false);
      setNotice(res?.error || null);
      setConfig({...EMPTY, ...(res?.config || {}), voice: res?.config?.voice || res?.default_voice || list[0]?.id || ''});
    } catch (e) {
      showError(e?.message || 'Falha ao carregar a voz da IA');
    } finally {
      setLoading(false);
    }
  }, [companyId, showError]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const save = async () => {
    setSaving(true);
    try {
      await api.put('/mcp/chat/voice', {company_id: companyId, config});
      showSuccess('Voz da IA salva.');
    } catch (e) {
      showError(e?.message || 'Falha ao salvar');
    } finally {
      setSaving(false);
    }
  };

  const preview = async () => {
    setPreviewing(true);
    setPreviewUri(null);
    try {
      const res = await api.post('/mcp/chat/voice/preview', {company_id: companyId, config});
      if (!res?.audio) throw new Error(res?.error || 'Prévia indisponível');
      setPreviewUri(`data:${res.mime || 'audio/ogg'};base64,${res.audio}`);
    } catch (e) {
      showError(e?.message || 'Falha ao gerar a prévia');
    } finally {
      setPreviewing(false);
    }
  };

  const chip = (selected, label, onPress, key) => (
    <TouchableOpacity key={key ?? label} style={[s.chip, selected && s.chipOn]} onPress={onPress} disabled={saving}>
      <Text style={[s.chipText, selected && s.chipTextOn]}>{label}</Text>
    </TouchableOpacity>
  );

  if (!companyId || loading) {
    return (
      <SafeAreaView style={s.container} edges={['bottom']}>
        <View style={s.center}>
          {loading ? <ActivityIndicator size="large" color={brand.primary || '#2563EB'} /> : <Text style={s.title}>Selecione uma empresa</Text>}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={s.scroll}>
        <View style={s.card}>
          <Text style={s.title}>Voz da IA</Text>
          <Text style={s.helper}>Como a IA responde os clientes por áudio (WhatsApp). A resposta continua escrita na conversa.</Text>
          {!available ? <Text style={s.warning}>Síntese de voz não configurada no servidor: as respostas seguem em texto.</Text> : null}
          {notice ? <Text style={s.warning}>{notice}</Text> : null}

          <Text style={s.label}>Responder por áudio</Text>
          <View style={s.row}>{MODES.map(m => chip(config.mode === m.value, m.label, () => update('mode', m.value), m.value))}</View>

          <Text style={s.label}>Voz</Text>
          <View style={s.row}>
            {voices.length === 0 ? <Text style={s.helper}>Nenhuma voz disponível.</Text> : null}
            {voices.map(v => chip(config.voice === v.id, v.label || v.id, () => update('voice', v.id), v.id))}
          </View>

          <Text style={s.label}>Velocidade: {Number(config.speed).toFixed(1)}x</Text>
          <View style={s.row}>
            {chip(false, '− mais lenta', () => update('speed', Math.max(0.5, round(Number(config.speed) - 0.1))), 'slower')}
            {chip(Number(config.speed) === 1, 'Normal', () => update('speed', 1), 'normal')}
            {chip(false, '+ mais rápida', () => update('speed', Math.min(2, round(Number(config.speed) + 0.1))), 'faster')}
          </View>

          <Text style={s.label}>Pausa entre frases</Text>
          <View style={s.row}>{PAUSES.map(p => chip(Number(config.pause) === p.value, p.label, () => update('pause', p.value), String(p.value)))}</View>

          <Text style={s.label}>Cadência</Text>
          <TextInput
            style={[s.input, s.multiline]}
            value={config.cadence}
            onChangeText={v => update('cadence', v)}
            placeholder="ex.: ritmo calmo, frases curtas, pausas antes de informações importantes"
            multiline
            editable={!saving}
          />

          <Text style={s.label}>Personalidade da fala</Text>
          <TextInput
            style={[s.input, s.multiline]}
            value={config.personality}
            onChangeText={v => update('personality', v)}
            placeholder="ex.: simpática, acolhedora e objetiva; trata o cliente pelo nome"
            multiline
            editable={!saving}
          />

          <TouchableOpacity style={[s.secondary, (previewing || !voices.length) && s.disabled]} onPress={preview} disabled={previewing || !voices.length}>
            <Text style={s.secondaryText}>{previewing ? 'Gerando prévia...' : 'Ouvir prévia'}</Text>
          </TouchableOpacity>
          {previewUri ? <View style={s.player}><AudioPlayer key={previewUri} source={{uri: previewUri}} color={brand.text || '#0F172A'} /></View> : null}

          <TouchableOpacity style={[s.button, saving && s.disabled]} onPress={save} disabled={saving}>
            <Text style={s.buttonText}>{saving ? 'Salvando...' : 'Salvar'}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = brand => ({
  container: {flex: 1, backgroundColor: brand.background || '#F8FAFC'},
  scroll: {padding: 16, paddingBottom: 40},
  center: {flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24},
  card: {backgroundColor: brand.surface || '#FFF', borderRadius: 12, borderWidth: 1, borderColor: brand.border || '#E2E8F0', padding: 16},
  title: {fontSize: 18, fontWeight: '700', color: brand.text || '#0F172A', marginBottom: 4},
  helper: {fontSize: 13, color: brand.textSecondary || '#64748B', marginBottom: 8},
  warning: {fontSize: 13, color: '#B45309', marginBottom: 8},
  label: {fontSize: 13, fontWeight: '600', color: brand.textSecondary || '#64748B', marginBottom: 6, marginTop: 14},
  row: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  chip: {borderWidth: 1, borderColor: brand.border || '#E2E8F0', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6},
  chipOn: {backgroundColor: brand.primary || '#2563EB', borderColor: brand.primary || '#2563EB'},
  chipText: {color: brand.text || '#0F172A', fontSize: 13},
  chipTextOn: {color: '#FFF', fontWeight: '600'},
  input: {borderWidth: 1, borderColor: brand.border || '#E2E8F0', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, color: brand.text || '#0F172A', backgroundColor: brand.inputBackground || '#FFF'},
  multiline: {minHeight: 80, textAlignVertical: 'top'},
  player: {marginTop: 10},
  secondary: {marginTop: 20, borderWidth: 1, borderColor: brand.primary || '#2563EB', borderRadius: 10, paddingVertical: 12, alignItems: 'center'},
  secondaryText: {color: brand.primary || '#2563EB', fontWeight: '700'},
  button: {marginTop: 12, backgroundColor: brand.primary || '#2563EB', borderRadius: 10, paddingVertical: 14, alignItems: 'center'},
  buttonText: {color: '#FFF', fontWeight: '700', fontSize: 15},
  disabled: {opacity: 0.6},
});
