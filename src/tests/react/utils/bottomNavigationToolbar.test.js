const assert = require('node:assert/strict')
const {test} = require('node:test')

const {
  SAFE_TOOLBAR_FALLBACK_ROUTES,
  buildSafeToolbarFallbackMenus,
  mapRuntimeMenusToNavItems,
  resolvePresetLabel,
  resolveToolbarRuntimeMenus,
} = require('../../../react/utils/bottomNavigationToolbar')

const managerPreset = {
  items: [
    {
      route: 'HomePage',
      icon: 'home',
      label: {store: 'configs', type: 'toolbar', key: 'home', fallback: 'Início'},
    },
    {
      route: 'CrmIndex',
      icon: 'dollar-sign',
      label: {
        store: 'configs',
        type: 'toolbar',
        key: 'opportunities',
        fallback: 'Oportunidades',
      },
    },
    {
      route: 'ClientsIndex',
      icon: 'users',
      label: {
        store: 'configs',
        type: 'toolbar',
        key: 'customers',
        fallback: 'Clientes',
      },
    },
    {
      route: 'ProfilePage',
      icon: 'user',
      label: {
        store: 'configs',
        type: 'toolbar',
        key: 'profile',
        fallback: 'Perfil',
      },
    },
  ],
  routeAliases: {
    ClientDetails: 'ClientsIndex',
    ProfilePage: 'ProfilePage',
    SettingsPage: 'ProfilePage',
  },
}

test('exposes only HomePage and ProfilePage as safe fallback routes', () => {
  assert.deepEqual(SAFE_TOOLBAR_FALLBACK_ROUTES, ['HomePage', 'ProfilePage'])
})

test('builds safe fallback from managerToolbar without business routes', () => {
  const menus = buildSafeToolbarFallbackMenus(
    managerPreset,
    'toolbar',
    null,
    'managerToolbar',
  )

  assert.equal(menus.length, 1)
  const routes = menus[0].menus.map(item => item.route)
  assert.deepEqual(routes, ['HomePage', 'ProfilePage'])
  assert.equal(routes.includes('ClientsIndex'), false)
  assert.equal(routes.includes('CrmIndex'), false)
  assert.deepEqual(
    menus[0].menus.map(item => item.label),
    ['Início', 'Perfil'],
  )
})

// ui-ppc#116: global.t.t answers the reformatted key ("Home") for a row that is not loaded yet.
test('uses the pt-BR fallback while the toolbar translation is missing', () => {
  const formattedKey = (_store, _type, key) => key.charAt(0).toUpperCase() + key.slice(1)
  const menus = buildSafeToolbarFallbackMenus(managerPreset, 'toolbar', formattedKey, 'managerToolbar')
  assert.deepEqual(menus[0].menus.map(item => item.label), ['Início', 'Perfil'])
  assert.equal(resolvePresetLabel(() => 'Casa', managerPreset.items[0].label), 'Casa')
})

test('keeps the label descriptor so the bar can translate again later', () => {
  const menus = buildSafeToolbarFallbackMenus(managerPreset, 'toolbar', null, 'managerToolbar')
  const items = mapRuntimeMenusToNavItems(menus, 'toolbar')
  assert.deepEqual(items[0].labelDescriptor, managerPreset.items[0].label)
  assert.equal(resolvePresetLabel(() => 'Início!', items[0].labelDescriptor), 'Início!')
})

test('returns empty safe fallback when preset has no safe routes', () => {
  const menus = buildSafeToolbarFallbackMenus(
    {items: [{route: 'ClientsIndex', icon: 'users', label: 'Clientes'}]},
    'toolbar',
  )
  assert.deepEqual(menus, [])
})

test('prefers API toolbar menus over preset when authorized items exist', () => {
  const apiMenus = [
    {
      id: 'toolbar-mod',
      label: 'Toolbar',
      menus: [
        {
          id: 1,
          route: 'HomePage',
          icon: 'home',
          label: 'Início',
          menuType: 'toolbar',
          sortOrder: 10,
        },
        {
          id: 2,
          route: 'ClientsIndex',
          icon: 'users',
          label: 'Clientes',
          menuType: 'toolbar',
          sortOrder: 20,
        },
      ],
    },
  ]

  const resolved = resolveToolbarRuntimeMenus({
    apiMenus,
    preset: managerPreset,
    presetKey: 'managerToolbar',
    menuType: 'toolbar',
  })

  const routes = resolved.flatMap(m => m.menus.map(i => i.route))
  assert.deepEqual(routes, ['HomePage', 'ClientsIndex'])
  assert.equal(routes.includes('ProfilePage'), false)
})

test('falls back to safe routes when API menus are empty', () => {
  const resolved = resolveToolbarRuntimeMenus({
    apiMenus: [],
    preset: managerPreset,
    presetKey: 'managerToolbar',
    menuType: 'toolbar',
  })

  const routes = resolved.flatMap(m => m.menus.map(i => i.route))
  assert.deepEqual(routes, ['HomePage', 'ProfilePage'])
  assert.equal(routes.includes('ClientsIndex'), false)
  assert.equal(routes.includes('CrmIndex'), false)
})

test('falls back to safe routes when API only has non-toolbar menus', () => {
  const apiMenus = [
    {
      id: 'home-mod',
      menus: [
        {
          route: 'ProductsPage',
          label: 'Produtos',
          menuType: 'home',
          sortOrder: 1,
        },
      ],
    },
  ]

  const resolved = resolveToolbarRuntimeMenus({
    apiMenus,
    preset: managerPreset,
    menuType: 'toolbar',
  })

  const routes = resolved.flatMap(m => m.menus.map(i => i.route))
  assert.deepEqual(routes, ['HomePage', 'ProfilePage'])
})

test('returns empty when API empty and no preset (no bypass)', () => {
  const resolved = resolveToolbarRuntimeMenus({
    apiMenus: [],
    preset: null,
    menuType: 'toolbar',
  })
  assert.deepEqual(resolved, [])
})

test('maps runtime menus to nav items sorted by sortOrder', () => {
  const runtimeMenus = [
    {
      id: 'm1',
      menus: [
        {
          route: 'ClientsIndex',
          icon: 'users',
          label: 'Clientes',
          menuKey: 'clients',
          menuType: 'toolbar',
          sortOrder: 30,
        },
        {
          route: 'HomePage',
          icon: 'home',
          label: 'Início',
          menuKey: 'home',
          menuType: 'toolbar',
          sortOrder: 10,
        },
      ],
    },
  ]

  const items = mapRuntimeMenusToNavItems(runtimeMenus, 'toolbar')
  assert.deepEqual(
    items.map(i => i.route),
    ['HomePage', 'ClientsIndex'],
  )
  assert.equal(items[0].menuKey, 'home')
})

test('ignores items without route when mapping', () => {
  const items = mapRuntimeMenusToNavItems(
    [
      {
        menus: [
          {route: '', label: 'Empty', menuType: 'toolbar'},
          {route: 'HomePage', label: 'Início', menuType: 'toolbar', sortOrder: 1},
        ],
      },
    ],
    'toolbar',
  )
  assert.deepEqual(
    items.map(i => i.route),
    ['HomePage'],
  )
})

// BottomNavigationBar.config.js is an ESM module with no imports; load it in a
// vm sandbox so this CommonJS suite runs on Node 20 without a transpiler.
const loadBottomNavigationConfig = () => {
  const fs = require('node:fs')
  const path = require('node:path')
  const vm = require('node:vm')
  const filename = path.resolve(
    __dirname,
    '../../../react/components/BottomNavigationBar.config.js',
  )
  const source = fs
    .readFileSync(filename, 'utf8')
    .replace(/^export const /gm, 'const ')
  const sandbox = {exportsOut: null}
  vm.runInNewContext(
    `${source}\nexportsOut = {BOTTOM_NAVIGATION_PRESETS, resolveActiveBottomNavigationRoute};`,
    sandbox,
    {filename},
  )
  return sandbox.exportsOut
}

const {
  BOTTOM_NAVIGATION_PRESETS,
  resolveActiveBottomNavigationRoute,
} = loadBottomNavigationConfig()

const managerToolbar = BOTTOM_NAVIGATION_PRESETS.managerToolbar
const activeManagerRoute = routeName =>
  resolveActiveBottomNavigationRoute(
    managerToolbar.routeAliases,
    routeName,
    managerToolbar.items,
  )
const managerItemRoutes = managerToolbar.items.map(item => item.route)

for (const routeName of [
  'InventoriesPage',
  'InventoryDetail',
  'InventoryMovements',
  'PurchaseSuggestionsPage',
  'ProductsPage',
  'OrderHistoryPage',
]) {
  test(`managerToolbar highlights no item on ${routeName} (ui-common#305)`, () => {
    const active = activeManagerRoute(routeName)
    assert.notEqual(active, 'CrmIndex')
    assert.equal(managerItemRoutes.includes(active), false)
  })
}

for (const routeName of [
  'CrmIndex',
  'ContractsIndex',
  'ProposalsIndex',
  'ComissionsPage',
  'CrmConversation',
  'ContractDetails',
]) {
  test(`managerToolbar highlights Oportunidades on CRM route ${routeName}`, () => {
    assert.equal(activeManagerRoute(routeName), 'CrmIndex')
  })
}

test('managerToolbar aliases only CRM routes to CrmIndex', () => {
  const crmAliases = Object.entries(managerToolbar.routeAliases)
    .filter(([, target]) => target === 'CrmIndex')
    .map(([route]) => route)
    .sort()
  assert.deepEqual(crmAliases, [
    'ComissionsPage',
    'ContractDetails',
    'ContractsIndex',
    'CrmConversation',
    'CrmIndex',
    'ProposalsIndex',
  ])
})

test('managerToolbar keeps client and profile highlights', () => {
  assert.equal(activeManagerRoute('ClientDetails'), 'ClientsIndex')
  assert.equal(activeManagerRoute('SettingsPage'), 'ProfilePage')
  assert.equal(activeManagerRoute('HomePage'), 'HomePage')
})
