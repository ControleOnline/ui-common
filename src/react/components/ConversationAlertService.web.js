/*
 * Alerta de novas mensagens dos chamados no navegador (app-community#1766).
 * - Fonte: evento `conversation_message` (status `received`) do websocket, o mesmo que atualiza as telas.
 * - No MANAGER, no CRM e no portal ADMIN (ui-common#233), para a empresa atual, quando a aba não está em foco.
 * - Notificação do navegador; a permissão só é pedida pelo toque em "Ativar avisos" (banner ou Notificações →
 *   App e avisos, app-community#2107). O resultado chega pelo evento 'co-push-permission' (utils/pwaRuntime).
 * - Com o navegador fechado, o aviso vem do push (Firebase): com a permissão concedida, este serviço
 *   registra o token do navegador no device (utils/webPush) e a API envia para ele.
 * - "Ativar notificações" (Notificações → Este aparelho, ui-common#267) grava o token por aqui e espera a
 *   resposta, para mostrar "registrado" sem recarregar a página.
 */
import {useEffect, useRef, useState} from 'react';
import {useStore, useStores} from '@store';
import {app_type} from '@appType';
import {
  conversationAlertContent,
  conversationAlertKey,
  idOf,
  isConversationAlert,
} from '@controleonline/ui-common/src/react/utils/conversationAlert';
import {
  deviceEntityIdOf,
  mergeWebPushToken,
  peopleIdOf,
  requestWebPushToken,
  webPushNeedsSave,
  webPushTokenOf,
} from '@controleonline/ui-common/src/react/utils/webPush';
import {api} from '@controleonline/ui-common/src/api';
import {registerDevicePushToken} from '@controleonline/ui-common/src/react/utils/pushTokenRegistration';
import {PUSH_ALERT_APPS, PUSH_PERMISSION_EVENT} from '@controleonline/ui-common/src/react/utils/pwaRuntime';
import {setPushRegistrar} from '@controleonline/ui-common/src/react/utils/pushPermissionFlow';

const ALERT_APPS = PUSH_ALERT_APPS;
const MAX_SEEN = 300;

const normalizeText = value => String(value ?? '').trim();

const readLocalDevice = () => {
  try {
    return JSON.parse(localStorage.getItem('device') || '{}');
  } catch {
    return {};
  }
};

const webNotification = () =>
  typeof globalThis !== 'undefined' ? globalThis.Notification : undefined;

const isTabFocused = () => {
  if (typeof document === 'undefined') return false;
  if (document.visibilityState === 'hidden') return false;
  return typeof document.hasFocus === 'function' ? document.hasFocus() : true;
};

const ConversationAlertService = () => {
  const websocketMessages = useStores(state => state?.websocket?.getters?.messages);
  const currentCompany = useStores(state => state?.people?.getters?.currentCompany);
  const seenRef = useRef(new Set());
  const enabled = ALERT_APPS.includes(normalizeText(app_type).toUpperCase());
  const companyId = idOf(currentCompany?.id);
  const {user} = useStore('auth').getters;
  const deviceStore = useStore('device');
  const {item: device} = deviceStore.getters;
  const [permission, setPermission] = useState(() => webNotification()?.permission || 'default');
  const peopleId = peopleIdOf(user);
  const savingRef = useRef(null);

  // Never asks by itself: follows the permission granted from the explicit "Ativar avisos" tap.
  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || !window.addEventListener) return undefined;
    const sync = () => setPermission(webNotification()?.permission || 'default');
    window.addEventListener(PUSH_PERMISSION_EVENT, sync);
    return () => window.removeEventListener(PUSH_PERMISSION_EVENT, sync);
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !Array.isArray(websocketMessages)) return;
    const Notification = webNotification();
    const seen = seenRef.current;
    websocketMessages.forEach(message => {
      if (!isConversationAlert(message, companyId)) return;
      const key = conversationAlertKey(message);
      if (seen.has(key)) return;
      seen.add(key);
      if (seen.size > MAX_SEEN) seen.delete(seen.values().next().value);
      if (!Notification || Notification.permission !== 'granted' || isTabFocused()) return;
      try {
        const {title, body, tag} = conversationAlertContent(message);
        const notification = new Notification(title, {body, tag, renotify: true});
        notification.onclick = () => {
          try {
            globalThis.focus?.();
            notification.close();
          } catch {
            // ignora
          }
        };
      } catch {
        // Sem permissão ou bloqueado pelo navegador.
      }
    });
  }, [companyId, enabled, websocketMessages]);

  // Push com o navegador fechado: registra o token deste navegador para a pessoa logada (app-community#1766).
  // PUT /notifications/push-token só precisa do id local do aparelho e da sessão, sem o id do device na API
  // nem vínculo de admin (ui-common#243). Roda de novo quando o registro do aparelho termina (entityId) ou
  // quando o token gravado some, porque o registro do aparelho pode regravar o metadata (ui-common#239).
  const appKey = normalizeText(app_type).toLowerCase();
  const localDeviceId = normalizeText(device?.id) || normalizeText(readLocalDevice()?.id);
  const entityId = deviceEntityIdOf(device) || deviceEntityIdOf(readLocalDevice());
  const savedToken = webPushTokenOf(device?.metadata, appKey);
  // One write at a time: the permission event and the "Ativar notificações" tap may both ask for it.
  const saveWebPushToken = () => {
    if (savingRef.current) return savingRef.current;
    savingRef.current = (async () => {
      const current = device?.id ? device : readLocalDevice();
      if (webNotification()?.permission !== 'granted' || !current?.id) return false;
      const token = await requestWebPushToken();
      if (!token) return false;
      await registerDevicePushToken(api, {app: appKey, platform: 'web', token, device: current});
      if (webPushNeedsSave(current?.metadata, appKey, token, peopleId)) {
        const next = {...current, metadata: mergeWebPushToken(current?.metadata, appKey, token, peopleId)};
        localStorage.setItem('device', JSON.stringify(next));
        deviceStore?.actions?.setItem?.(next);
      }
      return true;
    })().finally(() => {
      savingRef.current = null;
    });
    return savingRef.current;
  };

  useEffect(() => {
    if (!enabled || permission !== 'granted' || !peopleId || !localDeviceId) return undefined;
    saveWebPushToken().catch(() => {
      // Sem suporte, bloqueado, offline ou API recusou: segue só com o alerta da aba aberta.
    });
    return undefined;
  }, [enabled, permission, peopleId, localDeviceId, entityId, savedToken]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!enabled || !peopleId) return undefined;
    return setPushRegistrar(async () => {
      setPermission(webNotification()?.permission || 'default');
      return saveWebPushToken();
    });
  }, [enabled, peopleId, appKey, device]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
};

export default ConversationAlertService;
