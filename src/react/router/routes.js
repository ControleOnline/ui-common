import ImportsPage from '@controleonline/ui-common/src/react/pages/Imports';
import EntityLogPage from '@controleonline/ui-common/src/react/pages/EntityLogPage';
import GenericLogPage from '@controleonline/ui-common/src/react/pages/GenericLogPage';
import CashRegisterSummary from '@controleonline/ui-common/src/react/pages/CashRegisterSummary';
import PrintServerPage from '@controleonline/ui-common/src/react/pages/PrintServerPage';
import NotificationsPage from '@controleonline/ui-common/src/react/pages/NotificationsPage';

const commonRoutes = [
  {
    name: 'EntityLogPage',
    component: EntityLogPage,
    options: {
      headerShown: true,
      headerBackVisible: true,
      title: 'Historico',
    },
  },
  {
    name: 'GenericLogPage',
    component: GenericLogPage,
    options: {
      headerShown: true,
      headerBackVisible: true,
      showBottomToolBar: true,
      showCompanyFilter: true,
      companyFilterMode: 'icon',
      title: 'Logs',
    },
  },
  {
    name: 'CashRegisterSummary',
    component: CashRegisterSummary,
    options: {
      showCompanyFilter: true,
      companyFilterMode: 'icon',
      headerShown: true,
      headerBackVisible: true,
      showBottomToolBar: true,
      title: 'Caixa',
    },
  },
  {
    name: 'ImportsPage',
    component: ImportsPage,
    options: {
      showCompanyFilter: true,
      headerShown: true,
      showBottomToolBar: true,
      title: 'Importações',
    },

  },


  {
    // Tablet that prints for the other devices through Bluetooth/USB (app-community#2164).
    name: 'PrintServer',
    component: PrintServerPage,
    options: {
      headerShown: true,
      headerBackVisible: true,
      showBottomToolBar: true,
      title: 'Servidor de impressão',
    },
  },
  {
    // Personal notifications (ui-common#243), opened from the profile.
    name: 'NotificationsPage',
    component: NotificationsPage,
    options: {
      headerShown: true,
      headerBackVisible: true,
      showBottomToolBar: true,
      title: 'Notificações',
    },
  },
];

export default commonRoutes;
