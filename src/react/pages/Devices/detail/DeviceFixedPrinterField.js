import React, {useState} from 'react';
import {Text, View} from 'react-native';
import {Picker} from '@react-native-picker/picker';
import Icon from 'react-native-vector-icons/Feather';
import {withOpacity} from '@controleonline/ui-layout/src/styles/branding';
import {normalizeDeviceId} from '@controleonline/ui-common/src/react/utils/paymentDevices';
import styles from '../../DeviceDetailPage.styles';
import DevicePickerField from './DevicePickerField';
import {printerOptionLabel} from './labelPrinterStatus';
import {fillText, groupFixedPrinterOptions} from './fixedPrinterField';
import {deviceConfigText as dt} from '../../../utils/deviceConfigTexts';
import {resolveCssColor} from '../../../utils/readableColor';

const GROUP_PREFIX = '__group-';

/** Inline notice near the field (same look as the label printer notice, #294). */
function FieldNotice({testID, icon, color, textColor, text, actionLabel, onAction}) {
  const resolved = resolveCssColor(color);
  return (
    <View
      testID={testID}
      style={[styles.printerNotice, {borderColor: resolved, backgroundColor: withOpacity(resolved, 0.1)}]}>
      <Icon name={icon} size={16} color={resolved} />
      <Text style={[styles.printerNoticeText, {color: textColor}]}>
        {text}
        {!!actionLabel && (
          <>
            {' '}
            <Text
              testID={`${testID}-action`}
              accessibilityRole="button"
              onPress={onAction}
              style={[styles.printerNoticeLink, {color: textColor}]}>
              {actionLabel}
            </Text>
          </>
        )}
      </Text>
    </View>
  );
}

/**
 * "Impressora fixa deste aparelho" (ui-common#289, Design/UX spec). Saves the device config `printer`
 * (printer device string) read by usePrintButtonController; "Nenhuma" saves it empty.
 * A failed save reverts the list to the saved value, so it never shows a value that was not saved.
 */
export default function DeviceFixedPrinterField({
  themeColors,
  brandColors,
  renderHelpButton,
  pickerMode,
  printerOptions,
  isLoadingPrinters,
  deviceString,
  displayPrinterId,
  setDisplayPrinterId,
  saveDisplayPrintingConfig,
  savingDisplayPrinting,
}) {
  const [status, setStatus] = useState({kind: 'idle'});
  const selectedValue = normalizeDeviceId(displayPrinterId);
  const options = groupFixedPrinterOptions({printerOptions, deviceString, selectedValue});
  const loading = !!isLoadingPrinters && !options.hasPrinters;
  const noPrinters = !loading && !options.hasPrinters && !options.missing;
  const saving = !!savingDisplayPrinting;
  const textColor = brandColors?.text;

  const save = async nextValue => {
    const previousValue = selectedValue;
    setDisplayPrinterId(nextValue);
    setStatus({kind: 'saving'});
    const result = await saveDisplayPrintingConfig({displayPrinterId: nextValue}, {inlineError: true});
    if (result?.ok) {
      setStatus({kind: 'saved'});
      return;
    }
    setDisplayPrinterId(previousValue);
    if (result?.reason === 'autoPrintNeedsPrinter') {
      setStatus({kind: 'error', text: dt('message', 'autoPrintNeedsPrinter')});
    } else if (result?.reason === 'error') {
      setStatus({kind: 'error', text: dt('message', 'fixedPrinterSaveError'), retryValue: nextValue});
    } else {
      setStatus({kind: 'idle'});
    }
  };

  const onValueChange = value => {
    const raw = String(value ?? '');
    // Group headers are disabled items; iOS ignores `enabled`, so a header pick is a no-op.
    if (raw.startsWith(GROUP_PREFIX)) return;
    const nextValue = normalizeDeviceId(raw);
    if (nextValue === selectedValue) return;
    save(nextValue);
  };

  const renderPrinterItems = (list, prefix) =>
    list.map(option => {
      const printerId = normalizeDeviceId(option?.device);
      return (
        <Picker.Item
          key={`${prefix}-${printerId}`}
          label={printerOptionLabel(option)}
          value={printerId}
        />
      );
    });

  const renderGroup = (key, label, list) =>
    list.length > 0 && [
      <Picker.Item key={`${GROUP_PREFIX}${key}`} label={`— ${label} —`} value={`${GROUP_PREFIX}${key}`} enabled={false} />,
      ...renderPrinterItems(list, key),
    ];

  return (
    <View testID="device-fixed-printer-field">
      <View style={[styles.sectionTitleRow, styles.fixedPrinterTitleRow]}>
        <Text style={[styles.pickerLabel, {color: brandColors?.textSecondary}]}>
          {dt('label', 'fixedPrinter')}
        </Text>
        {renderHelpButton(dt('label', 'fixedPrinter'), dt('message', 'fixedPrinterHelp'))}
      </View>
      <View style={saving ? styles.fieldSaving : null}>
        <DevicePickerField
          testID="device-display-printer-picker"
          themeColors={themeColors}
          mutedColor={brandColors?.textSecondary}
          selectedValue={loading ? '' : selectedValue}
          mode={pickerMode}
          enabled={!saving && !loading && !noPrinters}
          busyLabel={saving ? dt('label', 'saving') : undefined}
          onValueChange={onValueChange}>
          {loading ? (
            <Picker.Item label={dt('label', 'loadingPrinters')} value="" />
          ) : (
            [
              <Picker.Item key="fixed-printer-none" label={dt('label', 'noFixedPrinter')} value="" />,
              options.missing && (
                <Picker.Item
                  key="fixed-printer-missing"
                  label={`${options.selectedLabel} (${dt('label', 'printerUnavailable')})`}
                  value={selectedValue}
                />
              ),
              renderGroup('attached', dt('label', 'printersOfDevice'), options.attached),
              renderGroup('others', dt('label', 'otherCompanyPrinters'), options.others),
            ]
          )}
        </DevicePickerField>
      </View>

      {noPrinters && (
        <FieldNotice
          testID="device-fixed-printer-empty"
          icon="info"
          color={brandColors?.info || brandColors?.primary}
          textColor={textColor}
          text={dt('message', 'noCompanyPrinters')}
        />
      )}
      {options.missing && status.kind !== 'error' && (
        <FieldNotice
          testID="device-fixed-printer-missing"
          icon="alert-triangle"
          color={brandColors?.warning}
          textColor={textColor}
          text={fillText(dt('message', 'fixedPrinterUnavailable'), {printer: options.selectedLabel})}
        />
      )}
      {status.kind === 'saved' && !saving && (
        <FieldNotice
          testID="device-fixed-printer-saved"
          icon="check-circle"
          color={brandColors?.success}
          textColor={textColor}
          text={dt('message', 'fixedPrinterSaved')}
        />
      )}
      {status.kind === 'error' && (
        <FieldNotice
          testID="device-fixed-printer-error"
          icon="alert-circle"
          color={brandColors?.error || brandColors?.warning}
          textColor={textColor}
          text={status.text}
          actionLabel={status.retryValue !== undefined && !saving ? dt('label', 'retry') : ''}
          onAction={() => save(status.retryValue)}
        />
      )}
    </View>
  );
}
