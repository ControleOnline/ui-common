import React from 'react';
import {Text, View} from 'react-native';
import {Picker} from '@react-native-picker/picker';
import DevicePickerField from './DevicePickerField';
import DeviceFixedPrinterField from './DeviceFixedPrinterField';
import {describePrintButtonBehavior, groupFixedPrinterOptions} from './fixedPrinterField';
import Icon from 'react-native-vector-icons/Feather';
import styles from '../../DeviceDetailPage.styles';
import {
  DEVICE_ORDER_VISIBILITY_COMPANY,
  DEVICE_ORDER_VISIBILITY_DEVICE,
} from '@controleonline/ui-common/src/react/config/deviceConfigBootstrap';
import {normalizeEntityId} from '@controleonline/ui-common/src/react/utils/paymentDevices';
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
    isLoadingPrinters,
    deviceString,
    pickerMode,
    isDisplayDevice,
    onPreparationPrintingLayout,
    preparationPrintingHighlighted,
  } = ctx;

  // ui-common#289: the fixed printer (config `printer`) and "Pode trocar de impressora?" together
  // decide what the DISPLAY print button does; the line under the switch says it.
  const fixedPrinter = groupFixedPrinterOptions({
    printerOptions,
    deviceString,
    selectedValue: displayPrinterId,
  });
  const printButton = describePrintButtonBehavior({
    allowPrinterChange: displayAllowPrinterChange,
    printerLabel: fixedPrinter.selectedLabel,
  });
  const printButtonColor = resolveCssColor(
    printButton.warning ? brandColors?.warning : brandColors?.textSecondary,
  );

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
            valueLabel: dt('option', deliveryEnabled ? 'active' : 'inactive'),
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
                {dt('title', 'displayAndPrinter')}
              </Text>
              {renderHelpButton(
                dt('title', 'displayAndPrinter'),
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

            <DeviceFixedPrinterField
              themeColors={themeColors}
              brandColors={brandColors}
              renderHelpButton={renderHelpButton}
              pickerMode={pickerMode}
              printerOptions={printerOptions}
              isLoadingPrinters={isLoadingPrinters}
              deviceString={deviceString}
              displayPrinterId={displayPrinterId}
              setDisplayPrinterId={setDisplayPrinterId}
              saveDisplayPrintingConfig={saveDisplayPrintingConfig}
              savingDisplayPrinting={savingDisplayPrinting}
            />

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

            <View
              testID="device-print-button-behavior"
              style={[styles.printerNotice, styles.printButtonBehavior, printButton.warning && [styles.printButtonBehaviorWarning, {
                borderColor: printButtonColor,
                backgroundColor: withOpacity(printButtonColor, 0.1),
              }]]}>
              <Icon
                name={printButton.warning ? 'alert-triangle' : 'printer'}
                size={14}
                color={printButtonColor}
              />
              <Text style={[styles.printerNoticeText, {color: printButton.warning ? brandColors?.text : printButtonColor}]}>
                {printButton.text}
              </Text>
            </View>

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
