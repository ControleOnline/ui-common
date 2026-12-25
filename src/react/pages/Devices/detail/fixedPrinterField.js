// "Impressora fixa deste aparelho" (ui-common#289, Design/UX spec). Pure: no React.
// The fixed printer is the device config `printer` (printer device string) that
// usePrintButtonController reads (resolveConfiguredPrinterValue). Together with
// "Pode trocar de impressora?" (`display-allow-printer-change`) it decides what the DISPLAY
// print button does; the button logic itself is unchanged.

import {deviceConfigText} from '../../../utils/deviceConfigTexts';
import {
  isPrinterAttachedToDevice,
  printerOptionLabel,
  uniquePrinterOptions,
} from './labelPrinterStatus';

const trim = value => String(value ?? '').trim();

/** Placeholder `{name}` replaced in a (translated) text. */
export const fillText = (text, values = {}) =>
  Object.keys(values).reduce(
    (result, name) => result.split(`{${name}}`).join(String(values[name] ?? '')),
    String(text ?? ''),
  );

/**
 * Options of the fixed printer list.
 * - `attached`: printers whose responsible device is this one ("Ligadas a este aparelho");
 * - `others`: the other company printers ("Outras impressoras da empresa");
 * - `missing`: the saved printer is not among them. It stays selected as "(indisponível)" and the
 *   screen never switches to "Nenhuma" by itself.
 */
export const groupFixedPrinterOptions = ({printerOptions = [], deviceString = '', selectedValue = ''} = {}) => {
  const printers = uniquePrinterOptions(printerOptions);
  const attached = printers.filter(option => isPrinterAttachedToDevice(option, deviceString));
  const others = printers.filter(option => !isPrinterAttachedToDevice(option, deviceString));
  const selected = trim(selectedValue);
  const selectedPrinter = selected
    ? printers.find(option => trim(option?.device) === selected) || null
    : null;

  return {
    attached,
    others,
    hasPrinters: printers.length > 0,
    selectedPrinter,
    missing: !!selected && !selectedPrinter,
    selectedLabel: selectedPrinter
      ? printerOptionLabel(selectedPrinter)
      : selected
        ? `${deviceConfigText('label', 'printer')} ${selected}`
        : '',
  };
};

/**
 * Line under "Pode trocar de impressora?" saying what the print button will do.
 * @returns {{kind: 'fixed'|'choice'|'choiceNoFixed'|'noFixed', text: string, warning: boolean}}
 */
export const describePrintButtonBehavior = ({allowPrinterChange = false, printerLabel = ''} = {}) => {
  const printer = trim(printerLabel);
  if (allowPrinterChange) {
    return printer
      ? {kind: 'choice', warning: false, text: fillText(deviceConfigText('message', 'printButtonChoice'), {printer})}
      : {kind: 'choiceNoFixed', warning: false, text: deviceConfigText('message', 'printButtonChoiceNoFixed')};
  }
  return printer
    ? {kind: 'fixed', warning: false, text: fillText(deviceConfigText('message', 'printButtonFixed'), {printer})}
    : {kind: 'noFixed', warning: true, text: deviceConfigText('message', 'printButtonNoFixed')};
};
