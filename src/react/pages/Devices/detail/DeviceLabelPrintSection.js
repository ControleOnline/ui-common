import React, {useRef, useState} from 'react';
import {Text, View} from 'react-native';
import {DISPLAY_LABEL_PRINT_CONFIG_KEY, isTruthyValue, parseConfigsObject} from '../../../config/deviceConfigBootstrap';
import styles from '../../DeviceDetailPage.styles';

/**
 * "Mostrar opções de impressão de etiquetas" (ui-common#228, ui-ppc#39): off by default, the shipping
 * conference display shows only the check. Turned on, the Mercado Livre label printing shows up there.
 */
export default function DeviceLabelPrintSection({configs, actionsRef, currentCompany,
  deviceString, deviceType, refreshCurrentConfig, showSystemError, renderSwitchRow, brandColors}) {
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  async function save(value) {
    if (pending.current || !currentCompany?.id || !deviceString) return;
    pending.current = true;
    setSaving(true);
    try {
      await actionsRef.current.deviceConfigActions.addDeviceConfigs({device: deviceString,
        people: `/people/${currentCompany.id}`, type: deviceType,
        configs: JSON.stringify({[DISPLAY_LABEL_PRINT_CONFIG_KEY]: value ? '1' : '0'})});
      await refreshCurrentConfig();
    } catch (error) {
      showSystemError(error, 'Não foi possível salvar a opção de impressão de etiquetas.');
    } finally {pending.current = false; setSaving(false);}
  }
  const enabled = isTruthyValue(parseConfigsObject(configs)?.[DISPLAY_LABEL_PRINT_CONFIG_KEY]);
  return <View style={styles.section}>
    <View style={styles.configCard}>
      {renderSwitchRow({label: 'Mostrar opções de impressão de etiquetas', value: enabled,
        valueLabel: enabled ? 'Ativo' : 'Inativo',
        disabled: saving || !deviceString || !currentCompany?.id, onValueChange: save})}
      <Text style={[styles.deviceString, {color: brandColors.textSecondary}]}>
        No display de conferência, mostra a impressão das etiquetas do Mercado Livre. Desligado, o display fica só com a conferência (TV com leitor).
      </Text>
    </View>
  </View>;
}
