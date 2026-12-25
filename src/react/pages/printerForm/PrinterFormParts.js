import React, {useLayoutEffect} from 'react';
import {ActivityIndicator, Alert, Text, TouchableOpacity, View} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import {withOpacity} from '@controleonline/ui-layout/src/styles/branding';
import {getOnButtonColor, resolveCssColor} from '@controleonline/ui-common/src/react/utils/readableColor';
import {deviceConfigText} from '@controleonline/ui-common/src/react/utils/deviceConfigTexts';
import {
  isManagerOptionLocked,
  NETWORK_PRINTER_TRANSPORT_TCP,
  PRINTER_TRANSPORT_BLUETOOTH,
  PRINTER_TRANSPORT_USB,
} from '@controleonline/ui-common/src/react/utils/printerDevices';
import styles from './printerFormParts.styles';

// Building blocks of the printer registration form, following the Design/UX prototype of
// ui-common#285: chips for the transport, radio cards for every choice, a link for the rare action.

// On web the theme gives `var(--co-theme-*)`: resolve it from :root before applying the opacity, and
// fall back to a neutral tint when it cannot be read (withOpacity would return the solid color).
const tint = (color, opacity, fallback = '#E2E8F0') => {
  const value = withOpacity(resolveCssColor(color), opacity);
  return String(value).startsWith('rgba(') ? value : fallback;
};

const TRANSPORT_CHIPS = [
  {value: PRINTER_TRANSPORT_BLUETOOTH, label: 'Bluetooth no tablet', icon: 'bluetooth'},
  {value: PRINTER_TRANSPORT_USB, label: 'USB no tablet', icon: 'link'},
  {value: NETWORK_PRINTER_TRANSPORT_TCP, label: 'Rede (IP)', icon: 'wifi'},
];

export const TransportChips = ({value, onChange, brandColors}) => (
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
              backgroundColor: tint(brandColors.primary, 0.1, '#F1F5F9'),
            },
          ]}
          onPress={() => onChange(chip.value)}>
          <Icon
            name={chip.icon}
            size={16}
            color={selected ? brandColors.primary : '#0F172A'}
          />
          <Text style={[styles.chipText, selected && {color: brandColors.primary}]}>
            {chip.label}
          </Text>
        </TouchableOpacity>
      );
    })}
  </View>
);

export const OptionCard = ({title, subtitle, badge, selected, disabled, onPress, brandColors}) => (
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
        backgroundColor: tint(brandColors.primary, 0.08, '#F1F5F9'),
      },
      disabled && styles.optionCardDisabled,
    ]}>
    <View style={[styles.radio, selected && {borderColor: brandColors.primary}]}>
      {selected ? (
        <View style={[styles.radioDot, {backgroundColor: brandColors.primary}]} />
      ) : null}
    </View>
    <View style={styles.optionCopy}>
      <Text style={styles.optionTitle}>{title}</Text>
      {subtitle ? <Text style={styles.optionSubtitle}>{subtitle}</Text> : null}
      {badge ? (
        <View style={[styles.badge, {backgroundColor: tint(brandColors.primary, 0.14)}]}>
          <Text style={[styles.badgeText, {color: brandColors.primary}]}>{badge}</Text>
        </View>
      ) : null}
    </View>
  </TouchableOpacity>
);

export const LinkButton = ({label, onPress, brandColors}) => (
  <TouchableOpacity style={styles.linkButton} onPress={onPress} accessibilityRole="button">
    <Text style={[styles.linkText, {color: brandColors.primary}]}>{label}</Text>
  </TouchableOpacity>
);

export const InfoNote = ({text, icon = 'info', brandColors}) => (
  <View style={styles.note}>
    <Icon name={icon} size={14} color={brandColors.primary} style={{marginTop: 3}} />
    <Text style={styles.noteText}>{text}</Text>
  </View>
);

export const ErrorBanner = ({message}) =>
  message ? (
    <View style={styles.errorBanner} accessibilityRole="alert">
      <Icon name="alert-triangle" size={16} color="#991B1B" style={{marginTop: 2}} />
      <Text style={styles.errorText}>{message}</Text>
    </View>
  ) : null;

/** "Aparelho responsável" as radio cards: type in pt-BR, badge on "Este aparelho", BT/USB lock. */
export const ManagerDeviceOptions = ({
  options,
  loading,
  selectedId,
  onSelect,
  attachedTransport,
  brandColors,
}) => {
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
  const onButtonColor = getOnButtonColor(brandColors);
  return (
    <View style={styles.savedCard} accessibilityLiveRegion="polite">
      <View style={[styles.savedIcon, {backgroundColor: tint(brandColors.primary, 0.14)}]}>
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

export const HeaderHelpButton = ({onPress}) => (
  <TouchableOpacity
    style={styles.headerHelp}
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={deviceConfigText('label', 'help')}>
    <Icon name="help-circle" size={18} color="#0F172A" />
  </TouchableOpacity>
);

/** The long explanation lives behind the "?" of the header (Design/UX, ui-common#285). */
export const useHeaderHelp = (navigation, profile) => {
  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <HeaderHelpButton onPress={() => Alert.alert(profile.heroTitle, profile.heroText)} />
      ),
    });
  }, [navigation, profile]);
};
