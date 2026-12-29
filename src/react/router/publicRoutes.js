import {app_type} from '@appType';

export const PUBLIC_ROUTES = new Set([
  'SignInPage',
  'CreateAccount',
  'ConfirmAccountPage',
  'ResetPasswordPage',
  'OauthDiscordCallbackPage',
  'McpOAuthConsentPage',
  'PaylistPage',
  'ShopIndex',
  'ShopFranchiseLocatorPage',
  'ShopSearchPage',
  'ShopCategoryPage',
  'ShopProductPage',
  'ShopCartPage',
  'ShopCheckoutPage',
  'ShopOrdersPage',
  'ShopOrderDetailsPage',
  'ShopProfilePage',
  'ShopCardsPage',
  'ShopLoyaltyPage',
  'ShopDownloadPage',
  // Service status page (ui-monitor, app-community#2056): opens without login; the API filters by role.
  'MonitorStatusPage',
]);

export const isPublicRoute = routeName =>
  PUBLIC_ROUTES.has(routeName) ||
  (routeName === 'HomePage' && String(app_type || '').toUpperCase() === 'SHOP');
