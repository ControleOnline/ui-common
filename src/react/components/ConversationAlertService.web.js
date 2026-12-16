/*
 * Alerta de novas mensagens dos chamados no navegador (app-community#1766).
 * - Fonte: evento `conversation_message` (status `received`) do websocket, o mesmo que atualiza as telas.
 * - No MANAGER, no CRM e no portal ADMIN (ui-common#233), para a empresa atual, quando a aba não está em foco.
 * - Notificação do navegador; a permissão é pedida no primeiro clique do usuário (o navegador exige um gesto).
 * - Com o navegador fechado, o aviso vem do push (Firebase): com a permissão concedida, este serviço
 *   registra o token do navegador no device (utils/webPush) e a API envia para ele.
 */
import {useEffect, useRef, useState} from 'react';
import {useStore, useStores} from '@store';
import {app_type} from '@appType';
import {env} from '@env';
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
  webPushTarget,
  webPushTokenOf,
} from '@controleonline/ui-common/src/react/utils/webPush';

const ALERT_APPS = ['MANAGER', 'CRM', 'ADMIN'];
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

  useEffect(() => {
    const Notification = webNotification();
    if (!enabled || !Notification || Notification.permission !== 'default' || typeof document === 'undefined') {
      return undefined;
    }
    const ask = () => {
      document.removeEventListener('click', ask, true);
      try {
        Promise.resolve(Notification.requestPermission()).then(result => setPermission(result)).catch(() => {});
      } catch {
        // Navegadores antigos: segue sem alerta.
      }
    };
    document.addEventListener('click', ask, true);
    return () => document.removeEventListener('click', ask, true);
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

  // Push com o navegador fechado: registra o token deste navegador no device (app-community#1766).
  // Só grava quando o aparelho já tem id na API e roda de novo quando o id aparece ou quando o token
  // gravado some (o registro do aparelho pode regravar o metadata), ui-common#239.
  const appKey = normalizeText(app_type).toLowerCase();
  const entityId = deviceEntityIdOf(device) || deviceEntityIdOf(readLocalDevice());
  const savedToken = webPushTokenOf(device?.metadata, appKey);
  useEffect(() => {
    if (!enabled || permission !== 'granted' || !peopleId || !entityId) return undefined;
    let cancelled = false;
    requestWebPushToken({vapidKey: env?.FIREBASE_WEB_VAPID_KEY})
      .then(token => {
        const target = webPushTarget(device, readLocalDevice());
        if (cancelled || !token || !target || !webPushNeedsSave(target.device?.metadata, appKey, token, peopleId)) return;
        const current = target.device;
        const metadata = mergeWebPushToken(current?.metadata, appKey, token, peopleId);
        const next = {...current, metadata};
        localStorage.setItem('device', JSON.stringify(next));
        deviceStore?.actions?.setItem?.(next);
        deviceStore?.actions
          ?.save?.({id: target.entityId, device: current.device || current.id, alias: current.alias, metadata})
          ?.catch?.(() => {});
      })
      .catch(() => {
        // Sem suporte, bloqueado ou offline: segue só com o alerta da aba aberta.
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, permission, peopleId, entityId, savedToken]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
};

export default ConversationAlertService;
