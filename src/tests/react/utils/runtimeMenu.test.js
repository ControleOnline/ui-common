/* global describe, expect, it */

import {
  filterRuntimeMenuModulesByType,
  flattenRuntimeMenuItemsByType,
  getRuntimeMenuRoutes,
  normalizeRuntimeMenuIcon,
  normalizeRuntimeMenuResponse,
  userHasRole,
} from '../../../react/utils/runtimeMenu';

describe('runtimeMenu', () => {
  it('normalizes legacy menu response modules into sorted arrays', () => {
    const result = normalizeRuntimeMenuResponse({
      response: {
        data: {
          modules: {
            2: {
              id: 2,
              label: 'Config',
              menus: [
                {id: 20, label: 'B', route: 'BRoute', sortOrder: 20, menuType: 'toolbar'},
                {id: 10, label: 'A', route: 'ARoute', sortOrder: 10},
              ],
            },
          },
        },
      },
    });

    expect(result).toHaveLength(1);
    expect(result[0].menus.map(item => item.route)).toEqual(['ARoute', 'BRoute']);
    expect(result[0].menus[0].routeParams).toEqual({});
    expect(result[0].menus.map(item => item.menuType)).toEqual(['home', 'toolbar']);
  });

  it('orders runtime modules by category sort order and label', () => {
    const result = normalizeRuntimeMenuResponse({
      modules: {
        operations: {
          label: 'Operacoes',
          sortOrder: 20,
          menus: [
            {label: 'Pedidos', route: 'OrdersRoute', sortOrder: 5},
          ],
        },
        finance: {
          label: 'Financeiro',
          sortOrder: 10,
          menus: [
            {label: 'Financeiro', route: 'FinanceRoute', sortOrder: 60},
          ],
        },
        alpha: {
          label: 'Abertura',
          menus: [
            {label: 'Z menu sem ordenar grupo', route: 'AlphaRoute', sortOrder: 99},
          ],
        },
        config: {
          label: 'Configuracoes',
          menus: [
            {label: 'Config', route: 'ConfigRoute', sortOrder: 1},
          ],
        },
      },
    });

    expect(result.map(module => module.label)).toEqual([
      'Abertura',
      'Configuracoes',
      'Financeiro',
      'Operacoes',
    ]);
  });

  it('builds route sets and checks super admin role', () => {
    const menus = normalizeRuntimeMenuResponse({
      modules: {
        1: {
          menus: [
            {route: 'HomePage'},
            {route: 'MenuAccessConfigPage'},
          ],
        },
      },
    });

    expect(getRuntimeMenuRoutes(menus).has('MenuAccessConfigPage')).toBe(true);
    expect(userHasRole({roles: ['ROLE_SUPER']}, 'ROLE_SUPER')).toBe(true);
    expect(userHasRole({roles: ['ROLE_MANAGER']}, 'ROLE_SUPER')).toBe(false);
  });

  it('normalizes snake_case menu_key into menuKey for runtime usage', () => {
    const menus = normalizeRuntimeMenuResponse({
      modules: {
        1: {
          menus: [
            {menu_key: 'menu_access', route: 'MenuAccessConfigPage'},
          ],
        },
      },
    });

    expect(menus[0].menus[0].menuKey).toBe('menu_access');
  });

  it('converts legacy material icon names into feather-compatible names', () => {
    expect(normalizeRuntimeMenuIcon('shopping_cart')).toBe('shopping-cart');
    expect(normalizeRuntimeMenuIcon('account_balance')).toBe('dollar-sign');

    const menus = normalizeRuntimeMenuResponse({
      modules: {
        1: {
          icon: 'account_balance',
          menus: [
            {
              icon: 'shopping_cart',
              route: 'OrderHistoryPage',
            },
          ],
        },
      },
    });

    expect(menus[0].icon).toBe('dollar-sign');
    expect(menus[0].menus[0].icon).toBe('shopping-cart');
  });

  it('filters runtime menu modules by menu type', () => {
    const menus = normalizeRuntimeMenuResponse({
      modules: {
        1: {
          label: 'Mix',
          menus: [
            {route: 'HomePage', menuType: 'home', sortOrder: 10},
            {route: 'ToolbarPage', menu_type: 'toolbar', sortOrder: 20},
          ],
        },
      },
    });

    const toolbarMenus = filterRuntimeMenuModulesByType(menus, 'toolbar');

    expect(toolbarMenus).toHaveLength(1);
    expect(toolbarMenus[0].menus).toHaveLength(1);
    expect(toolbarMenus[0].menus[0]).toMatchObject({
      route: 'ToolbarPage',
      menuType: 'toolbar',
    });
    expect(
      flattenRuntimeMenuItemsByType(menus, 'toolbar').map(item => item.route),
    ).toEqual(['ToolbarPage']);
  });

  it('does not invent a fallback menu for the manager app', () => {
    expect(
      normalizeRuntimeMenuResponse({}, {appType: 'MANAGER'}),
    ).toEqual([]);
  });

  it('does not invent a fallback menu for non-manager apps', () => {
    expect(
      normalizeRuntimeMenuResponse({}, {appType: 'SHOP'}),
    ).toEqual([]);
  });
});
