import React, {useRef, useState} from 'react';
import {Text, View} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import {withOpacity} from '@controleonline/ui-layout/src/styles/branding';
import {
  DISPLAY_LABEL_PRINT_CONFIG_KEY,
  DISPLAY_PICKING_SCAN_PICKS_ALL_CONFIG_KEY,
  isTruthyValue,
  parseConfigsObject,
} from '../../../config/deviceConfigBootstrap';
import styles from '../../DeviceDetailPage.styles';
import {describeLabelPrinter} from './labelPrinterStatus';

/**
 * "Mostrar opções de impressão de etiquetas" (ui-common#228, ui-ppc#39): off by default, the shipping
 * conference display shows only the check. Turned on, the Mercado Livre label printing shows up there.
 * ui-common#294: when it is on, say which printer the labels go to, or what is missing.
 * ui-ppc#115: on DISPLAY devices, "Um bip separa a quantidade toda" for the picking screen.
 */
export default function DeviceLabelPrintSection({configs, actionsRef, currentCompany,
  deviceString, deviceType, refreshCurrentConfig, showSystemError, renderSwitchRow, renderHelpButton,
  brandColors, printerOptions, isDisplayDevice}) {
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  async function save(key, value, errorMessage) {
    if (pending.current || !currentCompany?.id || !deviceString) return;
    pending.current = true;
    setSaving(true);
    try {
      await actionsRef.current.deviceConfigActions.addDeviceConfigs({device: deviceString,
        people: `/people/${currentCompany.id}`, type: deviceType,
        configs: JSON.stringify({[key]: value ? '1' : '0'})});
      await refreshCurrentConfig();
    } catch (error) {
      showSystemError(error, errorMessage);
    } finally {pending.current = false; setSaving(false);}
  }
  const parsedConfigs = parseConfigsObject(configs);
  const enabled = isTruthyValue(parsedConfigs?.[DISPLAY_LABEL_PRINT_CONFIG_KEY]);
  const scanPicksAll = isTruthyValue(parsedConfigs?.[DISPLAY_PICKING_SCAN_PICKS_ALL_CONFIG_KEY]);
  const disabled = saving || !deviceString || !currentCompany?.id;
  const labelPrinter = enabled
    ? describeLabelPrinter({configs: parsedConfigs, printerOptions, deviceString})
    : null;
  const missingPrinter = labelPrinter?.kind === 'none';
  const noticeColor = missingPrinter ? brandColors.warning : brandColors.success;
  const missingText = isDisplayDevice
    ? 'Nenhuma impressora para as etiquetas. Escolha a impressora deste aparelho em Impressão de Preparo ou cadastre uma impressora com este aparelho como responsável.'
    : 'Nenhuma impressora para as etiquetas. Cadastre uma impressora com este aparelho como responsável.';

  return <View style={styles.section}>
    <View style={styles.configCard}>
      {renderSwitchRow({label: 'Mostrar opções de impressão de etiquetas', value: enabled,
        valueLabel: enabled ? 'Ativo' : 'Inativo', disabled,
        onValueChange: value => save(DISPLAY_LABEL_PRINT_CONFIG_KEY, value,
          'Não foi possível salvar a opção de impressão de etiquetas.')})}
      <Text style={[styles.deviceString, {color: brandColors.textSecondary}]}>
        No display de conferência, mostra a impressão das etiquetas do Mercado Livre. Desligado, o display fica só com a conferência (TV com leitor).
      </Text>
      {!!labelPrinter && (
        <View
          testID="device-label-printer-notice"
          style={[styles.printerNotice, {
            borderColor: noticeColor,
            backgroundColor: withOpacity(noticeColor, 0.1),
          }]}>
          <Icon name={missingPrinter ? 'alert-triangle' : 'printer'} size={16} color={noticeColor} />
          <Text style={[styles.printerNoticeText, {color: brandColors.text}]}>
            {missingPrinter ? missingText : `As etiquetas vão para: ${labelPrinter.label}`}
          </Text>
        </View>
      )}
    </View>
    {isDisplayDevice && (
      <View style={styles.configCard}>
        <View style={styles.sectionTitleRow}>
          <Text style={styles.configTitle}>Separação</Text>
          {renderHelpButton?.(
            'Um bip separa a quantidade toda',
            'Na Separação, bipar um produto marca como separado tudo o que falta dele, sem perguntar a quantidade.',
          )}
        </View>
        {renderSwitchRow({label: 'Um bip separa a quantidade toda', value: scanPicksAll,
          valueLabel: scanPicksAll ? 'Sim' : 'Não', disabled,
          onValueChange: value => save(DISPLAY_PICKING_SCAN_PICKS_ALL_CONFIG_KEY, value,
            'Não foi possível salvar a opção da Separação.')})}
      </View>
    )}
  </View>;
}
