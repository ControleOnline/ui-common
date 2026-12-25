import React from 'react';
import {ActivityIndicator, Text, View} from 'react-native';
import {deviceConfigText} from '@controleonline/ui-common/src/react/utils/deviceConfigTexts';
import {PRINTER_TRANSPORT_BLUETOOTH} from '@controleonline/ui-common/src/react/utils/printerDevices';
import {InfoNote, LinkButton, OptionCard} from './PrinterFormParts';
import formStyles from '../PrinterDeviceFormPage.styles';

// Paired Bluetooth / plugged USB printers of this device as radio cards; typing the address is the
// secondary link (ui-common#285 prototype).
const AttachedPrinterList = ({
  transport,
  printers,
  searching,
  searched,
  selectedAddress,
  manualAddress,
  onPick,
  onSearch,
  onTypeAddress,
  brandColors,
}) => {
  const bluetooth = transport === PRINTER_TRANSPORT_BLUETOOTH;
  return (
    <View style={formStyles.fieldBlock}>
      <Text style={formStyles.fieldLabel}>
        {deviceConfigText('label', bluetooth ? 'pairedPrinters' : 'pluggedPrinters')}
      </Text>
      {searching ? (
        <ActivityIndicator size="small" color={brandColors.primary} />
      ) : (
        printers.map(found => (
          <OptionCard
            key={found.address}
            title={found.name || deviceConfigText('label', 'printer')}
            subtitle={found.address}
            selected={!manualAddress && selectedAddress === found.address}
            onPress={() => onPick(found)}
            brandColors={brandColors}
          />
        ))
      )}
      {searched && !searching && !printers.length ? (
        <InfoNote
          text={deviceConfigText('message', bluetooth ? 'noPairedPrinters' : 'noUsbPrinters')}
          brandColors={brandColors}
        />
      ) : null}
      <LinkButton
        label={deviceConfigText('label', 'searchPrinters')}
        onPress={onSearch}
        brandColors={brandColors}
      />
      {!manualAddress ? (
        <LinkButton
          label={deviceConfigText('label', 'typeAddress')}
          onPress={onTypeAddress}
          brandColors={brandColors}
        />
      ) : null}
    </View>
  );
};

export default AttachedPrinterList;
