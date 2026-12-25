import React from 'react';
import {Text, View} from 'react-native';
import {Picker} from '@react-native-picker/picker';
import DevicePickerField from './DevicePickerField';
import {printerOptionLabel, uniquePrinterOptions} from './labelPrinterStatus';
import Icon from 'react-native-vector-icons/Feather';
import styles from '../../DeviceDetailPage.styles';
import {
  DEVICE_ORDER_VISIBILITY_COMPANY,
  DEVICE_ORDER_VISIBILITY_DEVICE,
} from '@controleonline/ui-common/src/react/config/deviceConfigBootstrap';
import {
  normalizeEntityId,
  normalizeDeviceId,
} from '@controleonline/ui-common/src/react/utils/paymentDevices';
import {getDisplayLabel} from './deviceDetailHelpers';
import {tt} from './deviceDetailConstants';
import {deviceConfigText as dt} from '../../../utils/deviceConfigTexts';
import {resolveCssColor} from '../../../utils/readableColor';
import {withOpacity} from '@controleonline/ui-layout/src/styles/branding';

/**
 * Pedidos do device + impressão de preparo (DISPLAY).
 * Extraído de DeviceDetailScreen (app-community#382 / hotfix #645).
 */
export default function DeviceDetailOrdersPrintSection(ctx) {
  const {
    themeColors,
    brandColors,
    shouldShowOrderVisibility,
    renderHelpButton,
    renderOptionButtons,
    renderSwitchRow,
    orderVisibility,
    setOrderVisibility,
    saveDeviceOrderVisibility,
    deliveryEnabled,
    setDeliveryEnabled,
    saveDeviceDeliverySettings,
    savingDeliverySettings,
    displayAutoPrintProduct,
    setDisplayAutoPrintProduct,
    displayAllowPrinterChange,
    setDisplayAllowPrinterChange,
    saveDisplayPrintingConfig,
    savingDisplayPrinting,
    linkedDisplayId,
    setLinkedDisplayId,
    displayPrinterId,
    setDisplayPrinterId,
    displayOptions,
    printerOptions,
    pickerMode,
    isDisplayDevice,
    onPreparationPrintingLayout,
    preparationPrintingHighlighted,
  } = ctx;

  // ui-common#289: the fixed printer of this device, saved in config `printer` (printer device
  // string), the value usePrintButtonController reads (resolveConfiguredPrinterValue). With
  // "Pode trocar de impressora?" = Não, the print button uses it without asking.
  const printers = uniquePrinterOptions(printerOptions);
  const selectedPrinterId = normalizeDeviceId(displayPrinterId);
  const selectedPrinterMissing =
    !!selectedPrinterId &&
    !printers.some(option => normalizeDeviceId(option?.device) === selectedPrinterId);

  return (
    <>
      {shouldShowOrderVisibility && (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>
          <Icon name="list" size={13} /> {'  '}Pedidos do Device
        </Text>

        <View style={styles.configCard}>
          <View style={styles.sectionTitleRow}>
            <Text style={styles.configTitle}>Escopo da listagem no PDV</Text>
            {renderHelpButton(
              'Escopo da listagem',
              'Define se este device mostra apenas os pedidos criados nele ou todos os pedidos da empresa.',
            )}
          </View>

          {renderOptionButtons({
            options: [
              {
                label: 'Somente deste device',
                value: DEVICE_ORDER_VISIBILITY_DEVICE,
              },
              {
                label: 'Todos da empresa',
                value: DEVICE_ORDER_VISIBILITY_COMPANY,
              },
            ],
            value: orderVisibility,
            optionColors: {
              buttonBackground: themeColors.buttonBackground,
              buttonBorder: themeColors.buttonBorder,
              buttonText: themeColors.buttonText,
              buttonBackgroundSecondary: themeColors.buttonBackgroundSecondary,
              buttonBorderSecondary: themeColors.buttonBorderSecondary,
              buttonTextSecondary: themeColors.buttonTextSecondary,
            },
            onChange: value => {
              const nextValue = value || DEVICE_ORDER_VISIBILITY_DEVICE;
              setOrderVisibility(nextValue);
              saveDeviceOrderVisibility({deviceOrderVisibility: nextValue});
            },
          })}
        </View>

        <View style={styles.configCard}>
          <View style={styles.sectionTitleRow}>
            <Text style={styles.configTitle}>
              {tt('title', 'deliveryOnDevice') || 'Delivery neste equipamento'}
            </Text>
            {renderHelpButton(
              tt('title', 'deliveryOnDevice') || 'Delivery neste equipamento',
              tt('description', 'deliveryOnDeviceDescription') ||
                'Ative quando este equipamento precisa operar pedidos com cliente, endereço e observações de entrega.',
            )}
          </View>

          {renderSwitchRow({
            disabled: savingDeliverySettings,
            label: tt('label', 'deliveryEnabled') || 'Trabalhar com delivery',
            value: deliveryEnabled,
            valueLabel: deliveryEnabled ? 'Ativo' : 'Inativo',
            onValueChange: nextValue => {
              setDeliveryEnabled(nextValue);
              saveDeviceDeliverySettings({deviceDeliveryEnabled: nextValue});
            },
          })}
        </View>
      </View>

      )}

      {isDisplayDevice && (
        <View
          testID="device-preparation-printing-section"
          onLayout={onPreparationPrintingLayout}
          style={[
            styles.section,
            preparationPrintingHighlighted && [styles.sectionHighlight, {
              // ui-common#294: reached from the label printer warning link.
              backgroundColor: withOpacity(resolveCssColor(brandColors?.primary), 0.12),
            }],
          ]}>
          <Text style={styles.sectionTitle}>
            <Icon name="printer" size={13} /> {'  '}{dt('title', 'preparationPrinting')}
          </Text>

          <View style={styles.configCard}>
            <View style={styles.sectionTitleRow}>
              <Text style={styles.configTitle}>
                {dt('title', 'linkedDisplayAndPrinter')}
              </Text>
              {renderHelpButton(
                dt('title', 'linkedDisplayAndPrinter'),
                dt('message', 'linkedDisplayAndPrinterHelp'),
              )}
            </View>

            <DevicePickerField
              label={dt('label', 'linkedDisplay')}
              themeColors={themeColors}
              mutedColor={brandColors?.textSecondary}
              selectedValue={linkedDisplayId || ''}
              mode={pickerMode}
              onValueChange={value => {
                const nextValue = String(value || '').trim();
                setLinkedDisplayId(nextValue);
                saveDisplayPrintingConfig({linkedDisplayId: nextValue});
              }}>
              <Picker.Item label={dt('label', 'noLinkedDisplay')} value="" />
              {(displayOptions || []).map(option => {
                const optionId = normalizeEntityId(option);
                return (
                  <Picker.Item
                    key={`display-option-${optionId}`}
                    label={getDisplayLabel(option)}
                    value={optionId}
                  />
                );
              })}
            </DevicePickerField>

            <DevicePickerField
              label={dt('label', 'printerOfDevice')}
              testID="device-display-printer-picker"
              themeColors={themeColors}
              mutedColor={brandColors?.textSecondary}
              selectedValue={selectedPrinterId}
              mode={pickerMode}
              enabled={!savingDisplayPrinting}
              onValueChange={value => {
                const nextValue = normalizeDeviceId(value);
                setDisplayPrinterId(nextValue);
                saveDisplayPrintingConfig({displayPrinterId: nextValue});
              }}>
              <Picker.Item label={dt('label', 'noPrinterChosen')} value="" />
              {selectedPrinterMissing && (
                <Picker.Item
                  label={`${dt('label', 'printer')} ${selectedPrinterId} (${dt('label', 'printerNotFound')})`}
                  value={selectedPrinterId}
                />
              )}
              {printers.map(option => {
                const printerId = normalizeDeviceId(option?.device);
                return (
                  <Picker.Item
                    key={`printer-option-${printerId}`}
                    label={printerOptionLabel(option)}
                    value={printerId}
                  />
                );
              })}
            </DevicePickerField>

            {renderSwitchRow({
              disabled: savingDisplayPrinting,
              label: dt('label', 'allowPrinterChange'),
              value: displayAllowPrinterChange,
              valueLabel: dt('option', displayAllowPrinterChange ? 'yes' : 'no'),
              onValueChange: nextValue => {
                setDisplayAllowPrinterChange(nextValue);
                saveDisplayPrintingConfig({
                  displayAllowPrinterChange: nextValue,
                });
              },
            })}

            {renderSwitchRow({
              disabled: savingDisplayPrinting,
              label: dt('label', 'autoPrintProducts'),
              value: displayAutoPrintProduct,
              valueLabel: dt('option', displayAutoPrintProduct ? 'active' : 'inactive'),
              onValueChange: nextValue => {
                setDisplayAutoPrintProduct(nextValue);
                saveDisplayPrintingConfig({
                  displayAutoPrintProductEnabled: nextValue,
                });
              },
            })}
          </View>
        </View>
      )}
    </>
  );
}
