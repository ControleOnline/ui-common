import React from 'react';
import {ActivityIndicator, Text, TouchableOpacity, View} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';

const tt = (type, key) => global.t?.t('configs', type, key);

// Status pills: same meaning on every integration screen (text + color, never color alone).
export const JOB_STATE_STYLES = {
  queued: {background: '#FFF4E0', color: '#8A5300'},
  processing: {background: '#E7EEF9', color: '#1E4E8C'},
  done: {background: '#E8F3EA', color: '#1F6B34'},
  error: {background: '#FBE9E6', color: '#A3321E'},
};

export const jobStateLabel = state => tt('integration_jobs', state || 'queued');

const formatDate = value => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'});
};

const DEFAULT_PALETTE = {text: '#3D2A1E', textSecondary: '#7D6A5D', border: '#E8DED6'};

// History of the queued jobs of one integration (api-platform-integration#176, ui-common#200): title,
// date and who queued it, and the status pill. describeResult adds a short line (errors always show).
export default function IntegrationJobsPanel({
  jobs = [],
  loading = false,
  onRefresh,
  describeType = type => type,
  describeResult = () => '',
  title,
  palette: paletteProp,
  shadowStyle,
}) {
  const palette = {...DEFAULT_PALETTE, ...(paletteProp || {})};
  return (
    <View style={[{backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: palette.border, borderRadius: 12, padding: 24, gap: 12}, shadowStyle]}>
      <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
        <Text accessibilityRole="header" style={{fontSize: 18, fontWeight: '700', color: palette.text}}>
          {title || tt('integration_jobs', 'history')}
        </Text>
        {onRefresh ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={tt('integration_jobs', 'refresh')}
            onPress={onRefresh}
            disabled={loading}
            style={{width: 44, height: 44, alignItems: 'center', justifyContent: 'center'}}>
            {loading ? <ActivityIndicator size="small" /> : <Icon name="refresh-cw" size={16} color={palette.textSecondary} />}
          </TouchableOpacity>
        ) : null}
      </View>
      {jobs.length === 0 ? (
        <Text style={{fontSize: 14, color: palette.textSecondary}}>{tt('integration_jobs', 'empty')}</Text>
      ) : (
        jobs.map(job => {
          const pill = JOB_STATE_STYLES[job.state] || JOB_STATE_STYLES.queued;
          const summary = job.state === 'error' ? job.error || tt('integration_jobs', 'failed') : describeResult(job);
          return (
            <View
              key={job.id}
              style={{flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 12, borderTopWidth: 1, borderTopColor: palette.border}}>
              <View style={{flexShrink: 1, minWidth: 0, gap: 2}}>
                <Text style={{fontSize: 14, fontWeight: '600', color: palette.text}}>{describeType(job.type)}</Text>
                <Text style={{fontSize: 13, color: palette.textSecondary}}>
                  {formatDate(job.queued_at)}
                  {job.created_by ? ` · ${job.created_by}` : ''}
                </Text>
                {summary ? <Text style={{fontSize: 13, color: palette.textSecondary}}>{summary}</Text> : null}
              </View>
              <View style={{borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: pill.background}}>
                <Text style={{fontSize: 13, fontWeight: '600', color: pill.color}}>{jobStateLabel(job.state)}</Text>
              </View>
            </View>
          );
        })
      )}
    </View>
  );
}
