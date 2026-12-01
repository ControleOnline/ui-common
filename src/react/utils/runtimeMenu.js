export const normalizeAppType = value => {
  const normalized = String(value || '').trim().toUpperCase();
  return normalized || 'MANAGER';
};

const RUNTIME_MENU_ICON_ALIASES = {
  shopping_cart: 'shopping-cart',
  account_balance: 'dollar-sign',
  account_balance_wallet: 'credit-card',
};

export const normalizeRuntimeMenuType = (value, fallback = 'home') => {
  const normalized = String(value || '').trim().toLowerCase();
  return normalized || fallback;
};

const normalizeRuntimeMenuItem = (menu = {}) => ({
  ...menu,
  icon: normalizeRuntimeMenuIcon(menu?.icon),
  menuKey: String(menu?.menuKey || menu?.menu_key || '').trim(),
  menuType: normalizeRuntimeMenuType(menu?.menuType || menu?.menu_type),
  routeParams:
    menu?.routeParams && typeof menu.routeParams === 'object'
      ? menu.routeParams
      : {},
  sortOrder: Number(menu?.sortOrder ?? menu?.sort_order ?? 0),
});

const cloneRuntimeMenuModules = modules =>
  (Array.isArray(modules) ? modules : []).map(module => ({
    ...module,
    menus: Array.isArray(module?.menus)
      ? module.menus.map(menu => normalizeRuntimeMenuItem(menu))
      : [],
  }));

export const normalizeRuntimeMenuIcon = value => {
  const normalized = String(value || '').trim();
  if (!normalized) return '';

  return RUNTIME_MENU_ICON_ALIASES[normalized.toLowerCase()] || normalized;
};

const resolveRuntimeModuleSortOrder = module => {
  const explicitSortOrder = Number(module?.sortOrder ?? module?.sort_order);
  if (Number.isFinite(explicitSortOrder)) {
    return explicitSortOrder;
  }

  return 0;
};

export const normalizeRuntimeMenuResponse = result => {
  const modules =
    result?.response?.data?.modules ||
    result?.data?.modules ||
    result?.modules ||
    {};

  const normalizedModules = Object.values(modules)
    .map(module => ({
      ...module,
      icon: normalizeRuntimeMenuIcon(module?.icon),
      sortOrder: resolveRuntimeModuleSortOrder(module),
      menus: (Array.isArray(module?.menus) ? module.menus : [])
        .map(menu => normalizeRuntimeMenuItem(menu))
        .sort((left, right) => {
          const orderDiff = Number(left?.sortOrder || 0) - Number(right?.sortOrder || 0);
          if (orderDiff !== 0) return orderDiff;
          return String(left?.label || '').localeCompare(String(right?.label || ''));
        }),
    }))
    .sort((left, right) => {
      const orderDiff = Number(left?.sortOrder || 0) - Number(right?.sortOrder || 0);
      if (orderDiff !== 0) return orderDiff;
      return String(left?.label || '').localeCompare(String(right?.label || ''));
    })
    .filter(module => module.menus.length > 0);

  if (normalizedModules.length > 0) {
    return normalizedModules;
  }

  return [];
};

export const filterRuntimeMenuModulesByType = (menus, menuType) => {
  const normalizedMenuType =
    menuType === null || menuType === undefined || String(menuType).trim() === ''
      ? null
      : normalizeRuntimeMenuType(menuType, '');

  const modules = cloneRuntimeMenuModules(menus);
  if (!normalizedMenuType) {
    return modules;
  }

  return modules
    .map(module => ({
      ...module,
      menus: Array.isArray(module?.menus)
        ? module.menus.filter(
            menu => normalizeRuntimeMenuType(menu?.menuType, '') === normalizedMenuType,
          )
        : [],
    }))
    .filter(module => module.menus.length > 0);
};

export const flattenRuntimeMenuItemsByType = (menus, menuType) =>
  filterRuntimeMenuModulesByType(menus, menuType).flatMap(module =>
    Array.isArray(module?.menus) ? module.menus : [],
  );

export const resolveRuntimeMenuLabel = (menu, translate) =>
  translate?.('menu', 'menu', menu?.menuKey) || menu?.label || menu?.menuKey || '';

export const getRuntimeMenuRoutes = menus =>
  new Set(
    (Array.isArray(menus) ? menus : [])
      .flatMap(module => (Array.isArray(module?.menus) ? module.menus : []))
      .map(menu => menu?.route)
      .filter(Boolean),
  );

export const userHasRole = (user, role) =>
  Array.isArray(user?.roles) && user.roles.includes(role);
