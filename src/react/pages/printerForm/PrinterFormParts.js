import React, {useLayoutEffect} from 'react';
import {ActivityIndicator, Alert, Text, TouchableOpacity, View} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import {getOnButtonColor} from '@controleonline/ui-common/src/react/utils/readableColor';
import {deviceConfigText} from '@controleonline/ui-common/src/react/utils/deviceConfigTexts';
import {
  isManagerOptionLocked,
  NETWORK_PRINTER_TRANSPORT_TCP,
  PRINTER_TRANSPORT_BLUETOOTH,
  PRINTER_TRANSPORT_USB,
} from '@controleonline/ui-common/src/react/utils/printerDevices';
import {createPrinterFormPartsStyles, getPrinterFormTokens, tint} from './printerFormParts.styles';

// Building blocks of the printer registration form, following the Design/UX prototype of
// ui-common#285: chips for the transport, radio cards for every choice, a link for the rare action.

// One style sheet per theme palette: the page memoizes `brandColors`, so every piece shares it.
const stylesByPalette = new WeakMap();
const getStyles = (palette = {}) => {
  if (!stylesByPalette.has(palette)) {
    stylesByPalette.set(palette, createPrinterFormPartsStyles(palette));
  }
  return stylesByPalette.get(palette);
};

// Labels come from the "configs" translation store (deviceConfigText), never fixed in the code.
const TRANSPORT_CHIPS = [
  {value: PRINTER_TRANSPORT_BLUETOOTH, labelKey: 'transportBluetooth', icon: 'bluetooth'},
  {value: PRINTER_TRANSPORT_USB, labelKey: 'transportUsb', icon: 'link'},
  {value: NETWORK_PRINTER_TRANSPORT_TCP, labelKey: 'transportNetwork', icon: 'wifi'},
];

export const TransportChips = ({value, onChange, brandColors}) => {
  const styles = getStyles(brandColors);
  const tokens = getPrinterFormTokens(brandColors);
  return (
    <View style={styles.chipRow} accessibilityRole="radiogroup">
      {TRANSPORT_CHIPS.map(chip => {
        const selected = chip.value === value;
        return (
          <TouchableOpacity
            key={chip.value}
            accessibilityRole="radio"
            accessibilityState={{selected, checked: selected}}
            aria-checked={selected}
            style={[
              styles.chip,
              selected && {
                borderColor: brandColors.primary,
                backgroundColor: tint(brandColors.primary, 0.1, tokens.background),
              },
            ]}
            onPress={() => onChange(chip.value)}>
            <Icon
              name={chip.icon}
              size={16}
              color={selected ? tokens.primary : tokens.text}
            />
            <Text style={[styles.chipText, selected && {color: tokens.primary}]}>
              {deviceConfigText('label', chip.labelKey)}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

export const OptionCard = ({title, subtitle, badge, selected, disabled, onPress, brandColors}) => {
  const styles = getStyles(brandColors);
  return (
    <TouchableOpacity
      accessibilityRole="radio"
      // RN web drops accessibilityState for role=radio: aria-* keep the choice readable (ui-common#285).
      accessibilityState={{selected, checked: Boolean(selected), disabled: Boolean(disabled)}}
      aria-checked={Boolean(selected)}
      aria-disabled={Boolean(disabled)}
      disabled={disabled}
      activeOpacity={0.85}
      onPress={onPress}
      style={[
        styles.optionCard,
        selected && {
          borderColor: brandColors.primary,
          backgroundColor: tint(brandColors.primary, 0.08, getPrinterFormTokens(brandColors).background),
        },
        disabled && styles.optionCardDisabled,
      ]}>
      <View style={[styles.radio, selected && {borderColor: brandColors.primary}]}>
        {selected ? <View style={styles.radioDot} /> : null}
      </View>
      <View style={styles.optionCopy}>
        <Text style={styles.optionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.optionSubtitle}>{subtitle}</Text> : null}
        {badge ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badge}</Text>
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  );
};

export const LinkButton = ({label, onPress, brandColors}) => {
  const styles = getStyles(brandColors);
  return (
    <TouchableOpacity style={styles.linkButton} onPress={onPress} accessibilityRole="button">
      <Text style={styles.linkText}>{label}</Text>
    </TouchableOpacity>
  );
};

export const InfoNote = ({text, icon = 'info', brandColors}) => {
  const styles = getStyles(brandColors);
  return (
    <View style={styles.note}>
      <Icon name={icon} size={14} color={brandColors.primary} style={{marginTop: 3}} />
      <Text style={styles.noteText}>{text}</Text>
    </View>
  );
};

export const ErrorBanner = ({message, brandColors}) => {
  if (!message) {
    return null;
  }
  const styles = getStyles(brandColors);
  return (
    <View style={styles.errorBanner} accessibilityRole="alert">
      <Icon
        name="alert-triangle"
        size={16}
        color={getPrinterFormTokens(brandColors).error}
        style={{marginTop: 2}}
      />
      <Text style={styles.errorText}>{message}</Text>
    </View>
  );
};

/** "Aparelho responsável" as radio cards: type in pt-BR, badge on "Este aparelho", BT/USB lock. */
export const ManagerDeviceOptions = ({
  options,
  loading,
  selectedId,
  onSelect,
  attachedTransport,
  brandColors,
}) => {
  const styles = getStyles(brandColors);
  if (loading) {
    return (
      <View style={styles.optionList} accessibilityLabel={deviceConfigText('message', 'loadingDevices')}>
        {[0, 1, 2].map(key => (
          <View key={key} style={styles.skeletonCard} />
        ))}
      </View>
    );
  }

  if (!options.length) {
    return (
      <InfoNote
        icon="alert-circle"
        text={deviceConfigText('message', 'noResponsibleDevice')}
        brandColors={brandColors}
      />
    );
  }

  return (
    <View style={styles.optionList} accessibilityRole="radiogroup">
      {options.map(option => (
        <OptionCard
          key={option.deviceId}
          title={option.title || option.alias}
          subtitle={option.subtitle}
          badge={
            option.isCurrentDevice
              ? deviceConfigText(
                  'label',
                  option.needsDeviceConfig ? 'willRegisterOnSave' : 'registeredInCompany',
                )
              : null
          }
          selected={option.deviceId === selectedId}
          disabled={isManagerOptionLocked(option, attachedTransport)}
          onPress={() => onSelect(option.deviceId)}
          brandColors={brandColors}
        />
      ))}
      {attachedTransport ? (
        <InfoNote text={deviceConfigText('message', 'attachedLocksDevice')} brandColors={brandColors} />
      ) : null}
    </View>
  );
};

/** Saved state: test print (Bluetooth/USB on this device) and the way back to the printers list. */
export const PrinterSavedCard = ({
  alias,
  canPrintTest,
  testing,
  testMessage,
  onPrintTest,
  onViewPrinters,
  onOpenPrinter,
  brandColors,
}) => {
  const styles = getStyles(brandColors);
  const onButtonColor = getOnButtonColor(brandColors, undefined, brandColors.primary);
  return (
    <View style={styles.savedCard} accessibilityLiveRegion="polite">
      <View style={styles.savedIcon}>
        <Icon name="check" size={28} color={brandColors.primary} />
      </View>
      <Text style={styles.savedTitle}>{deviceConfigText('label', 'printerSaved')}</Text>
      <Text style={styles.savedText}>
        {alias ? `${alias}. ` : ''}
        {deviceConfigText('message', 'printerSavedHelp')}
      </Text>
      {testMessage ? <Text style={styles.savedText}>{testMessage}</Text> : null}
      <View style={styles.savedActions}>
        {canPrintTest ? (
          <TouchableOpacity
            style={[styles.secondaryButton, {backgroundColor: brandColors.primary, borderColor: brandColors.primary}]}
            disabled={testing}
            onPress={onPrintTest}>
            {testing ? (
              <ActivityIndicator size="small" color={onButtonColor} />
            ) : (
              <Text style={[styles.secondaryButtonText, {color: onButtonColor}]}>
                {deviceConfigText('label', 'printTest')}
              </Text>
            )}
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity style={styles.secondaryButton} onPress={onViewPrinters}>
          <Text style={styles.secondaryButtonText}>{deviceConfigText('label', 'viewPrinters')}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryButton} onPress={onOpenPrinter}>
          <Text style={styles.secondaryButtonText}>{deviceConfigText('label', 'openPrinter')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

export const HeaderHelpButton = ({onPress, brandColors}) => (
  <TouchableOpacity
    style={getStyles(brandColors).headerHelp}
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={deviceConfigText('label', 'help')}>
    <Icon name="help-circle" size={18} color={getPrinterFormTokens(brandColors).text} />
  </TouchableOpacity>
);

/** The long explanation lives behind the "?" of the header (Design/UX, ui-common#285). */
export const useHeaderHelp = (navigation, profile, brandColors) => {
  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <HeaderHelpButton
          brandColors={brandColors}
          onPress={() => Alert.alert(profile.heroTitle, profile.heroText)}
        />
      ),
    });
  }, [navigation, profile, brandColors]);
};
