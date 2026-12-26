import React, {useEffect, useMemo, useState} from 'react';
import {useNavigationState} from '@react-navigation/native';
import {useStore} from '@store';
import {api} from '@controleonline/ui-common/src/api';
import {app_type} from '@appType';
import {useTheme} from './DefaultProvider';
import BottomNavigationBar from '@controleonline/ui-common/src/react/components/BottomNavigationBar';
import {
  getBottomNavigationPreset,
  resolveActiveBottomNavigationRoute,
} from '@controleonline/ui-common/src/react/components/BottomNavigationBar.config';
import {
  normalizeAppType,
  normalizeRuntimeMenuResponse,
  resolveRuntimeMenuLabel,
} from '@controleonline/ui-common/src/react/utils/runtimeMenu';
const {
  mapRuntimeMenusToNavItems,
  resolvePresetLabel,
  resolveToolbarRuntimeMenus,
} = require('@controleonline/ui-common/src/react/utils/bottomNavigationToolbar');

const RuntimeBottomNavigationBar = ({
  appearance = 'soft',
  placement = 'overlay',
  activeRouteName: activeRouteNameProp,
  colors: colorsOverride,
  disabled: disabledOverride,
  itemFilter,
  itemMapper,
  menuType = 'toolbar',
  navigation,
  presetKey,
  routeAliases: routeAliasesProp,
  testID = 'bottom-navigation',
  useModernWebChromeProps = false,
}) => {
  const {runtimeMenus: providerMenus} = useTheme?.() || {};
  const managedMenus = providerMenus?.managed === true;
  const state = useNavigationState(current => current);
  const activeRouteName =
    activeRouteNameProp || state?.routes?.[state.index]?.name || 'HomePage';

  const themeStore = useStore('theme');
  const peopleStore = useStore('people');
  // Subscribed only to re-render when translations load: the labels are read again below.
  useStore('translate');
  const themeGetters = themeStore?.getters || {};
  const peopleGetters = peopleStore?.getters || {};
  const currentCompany = peopleGetters.currentCompany || {};
  const themeColors = themeGetters.colors || {};
  const [menuState, setMenuState] = useState({scope: '', menus: []});
  const preset = presetKey ? getBottomNavigationPreset(presetKey) : null;
  const routeAliases = routeAliasesProp || preset?.routeAliases || {};
  const appType = normalizeAppType(app_type);
  const menuScope = JSON.stringify([appType, currentCompany?.id, menuType, presetKey]);
  const runtimeMenus = managedMenus
    ? (providerMenus.ready ? resolveToolbarRuntimeMenus({
        apiMenus: providerMenus.modules, preset, presetKey, menuType, translate: global.t?.t,
      }) : [])
    : menuState.scope === menuScope ? menuState.menus : [];

  // Always consult menus-people for role-aware toolbar; preset is fallback only.
  useEffect(() => {
    if (managedMenus) return undefined;
    const setRuntimeMenus = menus => setMenuState({scope: menuScope, menus});
    if (!currentCompany?.id || !menuType) {
      setRuntimeMenus(
        resolveToolbarRuntimeMenus({
          apiMenus: [],
          preset,
          presetKey,
          menuType,
          translate: global.t?.t,
        }),
      );
      return undefined;
    }

    let cancelled = false;
    setRuntimeMenus([]);

    api
      .fetch('menus-people', {
        params: {
          myCompany: currentCompany.id,
          appType,
          menuType,
        },
      })
      .then(result => {
        if (cancelled) return;
        const apiMenus = normalizeRuntimeMenuResponse(result, {
          appType,
          allowFallback: false,
        });
        setRuntimeMenus(
          resolveToolbarRuntimeMenus({
            apiMenus,
            preset,
            presetKey,
            menuType,
            translate: global.t?.t,
          }),
        );
      })
      .catch(() => {
        if (cancelled) return;
        setRuntimeMenus(
          resolveToolbarRuntimeMenus({
            apiMenus: [],
            preset,
            presetKey,
            menuType,
            translate: global.t?.t,
          }),
        );
      });

    return () => {
      cancelled = true;
    };
  }, [appType, currentCompany?.id, menuType, preset, presetKey, menuScope, managedMenus]);

  const colors = useMemo(() => {
    if (colorsOverride) {
      return colorsOverride;
    }

    return {
      ...themeColors,
      ...(currentCompany?.theme?.colors || {}),
    };
  }, [colorsOverride, currentCompany?.theme?.colors, themeColors]);

  // Labels are resolved on every render (a handful of items) so a translation that arrives after the
  // menus were built replaces the fallback text; the memo below only changes when a label changes.
  const translate = global.t?.t;
  const labeledItems = mapRuntimeMenusToNavItems(runtimeMenus, menuType).map(item => ({
    ...item,
    label:
      (item.labelDescriptor
        ? resolvePresetLabel(translate, item.labelDescriptor)
        : resolveRuntimeMenuLabel({menuKey: item.menuKey, label: item.label}, translate)) ||
      (typeof item.label === 'string' ? item.label : '') ||
      item.menuKey ||
      item.route,
  }));
  const labelSignature = labeledItems.map(item => `${item.route}:${item.label}`).join('|');

  const navItems = useMemo(() => {
    const mapper = typeof itemMapper === 'function' ? itemMapper : item => item;
    const filter = typeof itemFilter === 'function' ? itemFilter : () => true;

    return labeledItems
      .map(item => mapper(item))
      .filter(Boolean)
      .filter(filter)
      .filter(item => Boolean(item?.route));
    // labeledItems is rebuilt each render; labelSignature + runtimeMenus capture its content.
  }, [itemFilter, itemMapper, menuType, runtimeMenus, labelSignature]);

  const effectiveActiveRoute = resolveActiveBottomNavigationRoute(
    routeAliases,
    activeRouteName,
    navItems,
  );

  const isDisabled =
    typeof disabledOverride === 'boolean'
      ? disabledOverride
      : !currentCompany || Object.keys(currentCompany).length === 0;

  if (!navItems.length) return null;

  return (
    <BottomNavigationBar
      appearance={appearance}
      placement={placement}
      activeRouteName={effectiveActiveRoute}
      colors={colors}
      disabled={isDisabled}
      items={navItems}
      navigation={navigation}
      testID={testID}
      useModernWebChromeProps={useModernWebChromeProps}
    />
  );
};

export default RuntimeBottomNavigationBar;
