import React from 'react';
import {ActivityIndicator, Text, TouchableOpacity, View} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';

import styles from '../../../pages/IntegrationConfigPage.styles';
import {JOB_STATE_LABELS} from '../useIntegrationJobs';

const STATE_COLORS = {
  queued: '#64748B',
  processing: '#2563EB',
  done: '#16A34A',
  error: '#DC2626',
};

const formatDate = value => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString('pt-BR');
};

// History of the queued jobs of one integration (api-platform-integration#176). describeType and
// describeResult turn the job type and its result into text for this integration.
export default function IntegrationJobsPanel({
  jobs = [],
  loading = false,
  onRefresh,
  describeType = type => type,
  describeResult = () => '',
  title = 'Execucoes',
  shadowStyle,
}) {
  return (
    <View style={[styles.formCard, shadowStyle]}>
      <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
        <Text style={styles.cardTitle}>{title}</Text>
        {onRefresh ? (
          <TouchableOpacity accessibilityRole="button" onPress={onRefresh} disabled={loading}>
            {loading ? <ActivityIndicator size="small" /> : <Icon name="refresh-cw" size={16} color="#475569" />}
          </TouchableOpacity>
        ) : null}
      </View>
      {jobs.length === 0 ? (
        <Text style={styles.cardSubtitle}>Nenhuma execucao ainda.</Text>
      ) : (
        <View style={styles.fieldList}>
          {jobs.map(job => {
            const color = STATE_COLORS[job.state] || '#64748B';
            const summary = job.state === 'error' ? job.error || 'Falhou.' : describeResult(job);
            return (
              <View key={job.id} style={styles.fieldGroup}>
                <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
                  <Text style={styles.fieldLabel}>
                    #{job.id} {describeType(job.type)}
                  </Text>
                  <Text style={{color, fontWeight: '700'}}>
                    {JOB_STATE_LABELS[job.state] || job.state}
                  </Text>
                </View>
                <Text style={styles.fieldKey}>
                  {formatDate(job.queued_at)}
                  {job.created_by ? ` · ${job.created_by}` : ''}
                </Text>
                {summary ? <Text style={styles.fieldKey}>{summary}</Text> : null}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}
