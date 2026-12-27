/**
 * Device detail (Manager) — thin shell.
 * Implementation: ./Devices/detail/DeviceDetailScreen.js (+ helpers).
 * Refs: app-community#382. ui-common#334: an error inside the screen never closes the app.
 */
import DeviceDetailScreen from './Devices/detail/DeviceDetailScreen';
import {withScreenErrorBoundary} from '../components/ScreenErrorBoundary';

export default withScreenErrorBoundary(DeviceDetailScreen, 'DeviceDetail');
