import React, {useRef, useState} from 'react';
import {Text, View} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import {withOpacity} from '@controleonline/ui-layout/src/styles/branding';
import {
  DISPLAY_CAMERA_SCAN_BACK,
  DISPLAY_CAMERA_SCAN_CONFIG_KEY,
  DISPLAY_CAMERA_SCAN_FRONT,
  DISPLAY_CAMERA_SCAN_OFF,
  DISPLAY_LABEL_PRINT_CONFIG_KEY,
  DISPLAY_PICKING_SCAN_PICKS_ALL_CONFIG_KEY,
  DISPLAY_PICKING_ALLOW_RECHECK_CONFIG_KEY,
  isTruthyValue,
  parseConfigsObject,
  resolveDisplayCameraScanSetting,
} from '../../../config/deviceConfigBootstrap';
import styles from '../../DeviceDetailPage.styles';
import {describeLabelPrinter, splitMessageLink} from './labelPrinterStatus';
import {resolveCssColor} from '../../../utils/readableColor';
import {deviceConfigText as dt} from '../../../utils/deviceConfigTexts';

/**
 * "Mostrar opções de impressão de etiquetas" (ui-common#228, ui-ppc#39): off by default, the shipping
 * conference display shows only the check. Turned on, the Mercado Livre label printing shows up there.
 * ui-common#294: when it is on, say which printer the labels go to, or what is missing. A fixed printer
 * that no longer exists warns too. On DISPLAY devices "Impressão de Preparo" in the warning is a link
 * that scrolls to that section and highlights it (onGoToPreparationPrinting, DeviceDetailScreen).
 * ui-ppc#115: on DISPLAY devices, "Um bip separa a quantidade toda" for the picking screen.
 * On DISPLAY devices, "Permitir reconferir" (picking screen): on unless stored off.
 * ui-common#342: on DISPLAY devices, "Câmera de leitura": on by default (front), off, or the back camera.
 */
export default function DeviceLabelPrintSection({configs, actionsRef, currentCompany,
  deviceString, deviceType, refreshCurrentConfig, showSystemError, renderSwitchRow, renderHelpButton,
  brandColors, printerOptions, isDisplayDevice, onGoToPreparationPrinting, renderOptionButtons,
  themeColors}) {
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  async function save(key, value, errorMessage) {
    if (pending.current || !currentCompany?.id || !deviceString) return;
    pending.current = true;
    setSaving(true);
    try {
      const stored = typeof value === 'string' ? value : (value ? '1' : '0');
      await actionsRef.current.deviceConfigActions.addDeviceConfigs({device: deviceString,
        people: `/people/${currentCompany.id}`, type: deviceType,
        configs: JSON.stringify({[key]: stored})});
      await refreshCurrentConfig();
    } catch (error) {
      showSystemError(error, errorMessage);
    } finally {pending.current = false; setSaving(false);}
  }
  const parsedConfigs = parseConfigsObject(configs);
  const enabled = isTruthyValue(parsedConfigs?.[DISPLAY_LABEL_PRINT_CONFIG_KEY]);
  const scanPicksAll = isTruthyValue(parsedConfigs?.[DISPLAY_PICKING_SCAN_PICKS_ALL_CONFIG_KEY]);
  const allowRecheck = !['0', 'false', 'no', 'off'].includes(
    String(parsedConfigs?.[DISPLAY_PICKING_ALLOW_RECHECK_CONFIG_KEY] ?? '').trim().toLowerCase());
  const cameraScan = resolveDisplayCameraScanSetting(parsedConfigs);
  const cameraOn = cameraScan !== DISPLAY_CAMERA_SCAN_OFF;
  const disabled = saving || !deviceString || !currentCompany?.id;
  const labelPrinter = enabled
    ? describeLabelPrinter({configs: parsedConfigs, printerOptions, deviceString})
    : null;
  const missingPrinter = labelPrinter?.kind === 'none' || labelPrinter?.kind === 'missing';
  const noticeColor = resolveCssColor(missingPrinter ? brandColors.warning : brandColors.success);
  const missingText = labelPrinter?.kind === 'missing'
    ? dt('message', isDisplayDevice ? 'labelPrinterMissingDisplay' : 'labelPrinterMissing')
      .replace('{printer}', labelPrinter.label)
    : dt('message', isDisplayDevice ? 'noLabelPrinterDisplay' : 'noLabelPrinter');
  const noticeText = missingPrinter ? missingText : `${dt('message', 'labelsGoTo')}: ${labelPrinter?.label}`;
  const linkParts = missingPrinter && isDisplayDevice && onGoToPreparationPrinting
    ? splitMessageLink(noticeText, dt('title', 'preparationPrinting'))
    : null;

  return <View style={styles.section}>
    <View style={styles.configCard}>
      {renderSwitchRow({label: dt('label', 'showLabelPrintOptions'), value: enabled,
        valueLabel: dt('option', enabled ? 'active' : 'inactive'), disabled,
        onValueChange: value => save(DISPLAY_LABEL_PRINT_CONFIG_KEY, value,
          dt('message', 'saveLabelPrintError'))})}
      <Text style={[styles.deviceString, {color: brandColors.textSecondary}]}>
        {dt('message', 'labelPrintHint')}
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
            {linkParts ? <>
              {linkParts.before}
              <Text
                testID="device-label-printer-notice-link"
                accessibilityRole="link"
                onPress={onGoToPreparationPrinting}
                style={[styles.printerNoticeLink, {color: brandColors.primary}]}>
                {linkParts.link}
              </Text>
              {linkParts.after}
            </> : noticeText}
          </Text>
        </View>
      )}
    </View>
    {isDisplayDevice && (
      <View style={styles.configCard}>
        <View style={styles.sectionTitleRow}>
          <Text style={styles.configTitle}>{dt('title', 'picking')}</Text>
          {renderHelpButton?.(dt('label', 'scanPicksAll'), dt('message', 'scanPicksAllHelp'))}
        </View>
        {renderSwitchRow({label: dt('label', 'scanPicksAll'), value: scanPicksAll,
          valueLabel: dt('option', scanPicksAll ? 'yes' : 'no'), disabled,
          onValueChange: value => save(DISPLAY_PICKING_SCAN_PICKS_ALL_CONFIG_KEY, value,
            dt('message', 'savePickingError'))})}
        {renderSwitchRow({label: dt('label', 'allowRecheck'), value: allowRecheck,
          valueLabel: dt('option', allowRecheck ? 'yes' : 'no'), disabled,
          onValueChange: value => save(DISPLAY_PICKING_ALLOW_RECHECK_CONFIG_KEY, value,
            dt('message', 'savePickingError'))})}
        {/* Help text sits under the switch it explains, like the rest of this screen. */}
        <Text style={[styles.deviceString, {color: brandColors.textSecondary}]}>
          {dt('message', 'allowRecheckHelp')}
        </Text>
      </View>
    )}
    {isDisplayDevice && (
      <View style={styles.configCard} testID="device-camera-scan-card">
        <View style={styles.sectionTitleRow}>
          <Text style={styles.configTitle}>{dt('title', 'cameraScan')}</Text>
          {renderHelpButton?.(dt('label', 'cameraScanEnabled'), dt('message', 'cameraScanHelp'))}
        </View>
        {renderSwitchRow({label: dt('label', 'cameraScanEnabled'), value: cameraOn,
          valueLabel: dt('option', cameraOn ? 'active' : 'inactive'), disabled,
          onValueChange: value => save(DISPLAY_CAMERA_SCAN_CONFIG_KEY,
            value ? DISPLAY_CAMERA_SCAN_FRONT : DISPLAY_CAMERA_SCAN_OFF,
            dt('message', 'saveCameraScanError'))})}
        {cameraOn && typeof renderOptionButtons === 'function' && <>
          <Text style={[styles.deviceString, {color: brandColors.textSecondary}]}>
            {dt('label', 'whichCamera')}
          </Text>
          {renderOptionButtons({
            options: [
              {label: dt('option', 'frontCamera'), value: DISPLAY_CAMERA_SCAN_FRONT},
              {label: dt('option', 'backCamera'), value: DISPLAY_CAMERA_SCAN_BACK},
            ],
            value: cameraScan,
            disabled,
            optionColors: themeColors ? {
              buttonBackground: themeColors.buttonBackground,
              buttonBorder: themeColors.buttonBorder,
              buttonText: themeColors.buttonText,
              buttonBackgroundSecondary: themeColors.buttonBackgroundSecondary,
              buttonBorderSecondary: themeColors.buttonBorderSecondary,
              buttonTextSecondary: themeColors.buttonTextSecondary,
            } : null,
            onChange: value => {
              if (String(value) === cameraScan) return;
              save(DISPLAY_CAMERA_SCAN_CONFIG_KEY, String(value), dt('message', 'saveCameraScanError'));
            },
          })}
        </>}
      </View>
    )}
  </View>;
}
