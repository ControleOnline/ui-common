/**
 * Toolbar bottom-nav helpers: role-aware menus + safe fallback.
 * Preset is never a permission bypass — only Home/Profile on empty/failed API.
 * CommonJS so unit tests can run with node --test like runtimeLanguage.
 */

/** Routes allowed in the controlled fallback (never business routes). */
const SAFE_TOOLBAR_FALLBACK_ROUTES = Object.freeze([
  'HomePage',
  'ProfilePage',
]);

const SAFE_ROUTE_SET = new Set(SAFE_TOOLBAR_FALLBACK_ROUTES);

const normalizeMenuType = (value, fallback = 'home') => {
  const normalized = String(value == null ? '' : value)
    .trim()
    .toLowerCase();
  return normalized || fallback;
};

const filterMenusByType = (menus, menuType) => {
  const normalizedMenuType =
    menuType === null || menuType === undefined || String(menuType).trim() === ''
      ? null
      : normalizeMenuType(menuType, '');

  const modules = Array.isArray(menus)
    ? menus.map(module => ({
        ...module,
        menus: Array.isArray(module?.menus)
          ? module.menus.map(menu => ({...menu}))
          : [],
      }))
    : [];

  if (!normalizedMenuType) {
    return modules;
  }

  return modules
    .map(module => ({
      ...module,
      menus: module.menus.filter(
        menu => normalizeMenuType(menu?.menuType, '') === normalizedMenuType,
      ),
    }))
    .filter(module => module.menus.length > 0);
};

const squashLabel = value =>
  String(value == null ? '' : value).replace(/[\s_-]+/g, '').toLowerCase();

/**
 * Preset label: the translation, or the pt-BR fallback while the row is not loaded. `global.t.t`
 * answers the reformatted key ("home" -> "Home") for a missing row, which is not a real translation
 * (ui-ppc#116: the device detail bottom bar showed "Home"/"Profile").
 */
const resolvePresetLabel = (translate, descriptor) => {
  if (!descriptor || typeof descriptor === 'string') {
    return descriptor || '';
  }

  const translated = translate?.(
    descriptor.store,
    descriptor.type,
    descriptor.key,
  );
  const missing =
    !translated ||
    typeof translated !== 'string' ||
    squashLabel(translated) === squashLabel(descriptor.key);

  return (missing ? '' : translated) || descriptor.fallback || descriptor.key || '';
};

/**
 * Build a minimal safe toolbar module list from a navigation preset.
 * Only HomePage + ProfilePage are kept so fallback cannot expose unauthorized
 * business routes (Clientes, Oportunidades, etc.).
 */
const buildSafeToolbarFallbackMenus = (
  preset,
  menuType = 'toolbar',
  translate,
  presetKey = 'safe-toolbar-fallback',
) => {
  const items = Array.isArray(preset?.items) ? preset.items : [];
  const safeItems = items.filter(item => SAFE_ROUTE_SET.has(item?.route));

  if (safeItems.length === 0) {
    return [];
  }

  const menus = safeItems.map((item, index) => ({
    ...item,
    menuType,
    sortOrder: Number(item?.sortOrder || (index + 1) * 10),
    label: resolvePresetLabel(translate, item?.label),
    // Kept so the bar can translate again once the translations load (labels above are a snapshot).
    labelDescriptor:
      item?.label && typeof item.label === 'object' ? item.label : undefined,
  }));

  return [
    {
      id: presetKey || 'safe-toolbar-fallback',
      label: preset?.label || '',
      icon: preset?.icon || '',
      menus,
    },
  ];
};

/**
 * Prefer API toolbar menus when present; otherwise safe preset fallback.
 * Does not use the full business preset as a permission bypass.
 */
const resolveToolbarRuntimeMenus = ({
  apiMenus,
  preset,
  presetKey,
  menuType = 'toolbar',
  translate,
} = {}) => {
  const filtered = filterMenusByType(apiMenus || [], menuType);
  const hasAuthorizedItems = filtered.some(
    module => Array.isArray(module?.menus) && module.menus.length > 0,
  );

  if (hasAuthorizedItems) {
    return filtered;
  }

  if (preset) {
    return buildSafeToolbarFallbackMenus(
      preset,
      menuType,
      translate,
      presetKey || 'safe-toolbar-fallback',
    );
  }

  return [];
};

/**
 * Flatten toolbar menus into bottom-nav item shape (route/icon/label/...).
 */
const mapRuntimeMenusToNavItems = (runtimeMenus, menuType) =>
  filterMenusByType(runtimeMenus || [], menuType)
    .flatMap(module => (Array.isArray(module?.menus) ? module.menus : []))
    .map(item => ({
      route: item.route,
      icon: item.icon || 'circle',
      label: item.label,
      labelDescriptor: item.labelDescriptor,
      menuKey: item.menuKey,
      routeParams: item.routeParams,
      menuType: item.menuType || menuType,
      sortOrder: Number(item?.sortOrder || 0),
    }))
    .filter(item => Boolean(item.route))
    .sort((left, right) => {
      const orderDiff = left.sortOrder - right.sortOrder;
      if (orderDiff !== 0) return orderDiff;
      return String(left.label || left.menuKey || '').localeCompare(
        String(right.label || right.menuKey || ''),
      );
    });

module.exports = {
  SAFE_TOOLBAR_FALLBACK_ROUTES,
  buildSafeToolbarFallbackMenus,
  mapRuntimeMenusToNavItems,
  resolvePresetLabel,
  resolveToolbarRuntimeMenus,
};
