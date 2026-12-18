import React, { useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { api } from '@controleonline/ui-common/src/api';
import styles from './IntegrationConfigPage.styles';

const yesNo = value => (value ? 'sim' : 'não');
const formatDate = value => {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString('pt-BR');
};

// Builds the read-only summary lines; the API never returns the password or the key.
export const certificateCheckLines = result => {
  if (!result) return [];
  if (result.error) return [result.error];
  const lines = [
    `Senha abriu o arquivo: ${yesNo(result.passwordOk)}`,
    `Titular: ${result.holder || '-'}`,
    `CNPJ do certificado: ${result.cnpj || '-'} (bate com a empresa: ${yesNo(result.cnpjMatchesCompany)})`,
    `Validade: ${formatDate(result.validFrom)} até ${formatDate(result.validTo)}${result.expired ? ' (vencido)' : ''}`,
  ];
  const sefaz = result.sefaz;
  if (sefaz) {
    lines.push(sefaz.error
      ? `SEFAZ ${sefaz.uf}: erro (${sefaz.error})`
      : `SEFAZ ${sefaz.uf} (${result.environment === 'producao' ? 'produção' : 'homologação'}): ${sefaz.cStat} - ${sefaz.xMotivo}`);
  }
  return [...lines, ...(result.errors || [])];
};

export default function CertificateCheckButton({ providerId }) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const runCheck = async () => {
    setLoading(true);
    try {
      setResult(await api.fetch('/invoice_taxes/certificate-check', {
        method: 'GET',
        params: { company: `/people/${providerId}` },
      }));
    } catch (error) {
      setResult({ error: error?.message || 'Falha ao testar o certificado.' });
    } finally {
      setLoading(false);
    }
  };

  const ok = result && !result.error && result.passwordOk && result.cnpjMatchesCompany && !result.expired;
  return (
    <View style={styles.fileFieldWrap}>
      <TouchableOpacity
        style={[styles.filePickerButton, !providerId && styles.inputDisabled]}
        disabled={!providerId || loading}
        activeOpacity={0.85}
        onPress={runCheck}>
        {loading ? <ActivityIndicator color="#166534" /> : <Icon name="shield" size={16} color="#166534" />}
        <Text style={styles.filePickerButtonText}>Testar certificado</Text>
      </TouchableOpacity>
      <Text style={styles.fieldHint}>Usa o certificado e a senha já salvos.</Text>
      {result ? (
        <View>
          <Text style={[styles.fieldLabel, { color: ok ? '#166534' : '#B91C1C' }]}>
            {ok ? 'Certificado OK' : 'Certificado com problema'}
          </Text>
          {certificateCheckLines(result).map(line => (
            <Text key={line} style={styles.fieldHint}>{line}</Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}
