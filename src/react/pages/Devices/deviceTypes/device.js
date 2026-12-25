import {createDeviceTypeTab} from './shared';
import {deviceConfigText as dt} from '../../../utils/deviceConfigTexts';

const emptyState = {
  icon: 'cpu',
  title: 'Nenhum device encontrado',
  get description() {
    return dt('message', 'noDevicesInFilter');
  },
};

const deviceDeviceType = {
  key: 'DEVICE',
  label: 'Devices',
  itemLabel: 'Device',
  icon: 'cpu',
  matches: type => String(type || '').trim().toUpperCase() === 'DEVICE',
  shouldDisplay: () => true,
  getAccent: ({hex}) => hex.warning,
  getEmptyState: () => emptyState,
  TabComponent: createDeviceTypeTab({
    label: 'Devices',
    queryTypes: ['DEVICE'],
    emptyState,
  }),
};

export default deviceDeviceType;
