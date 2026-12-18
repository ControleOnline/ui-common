# Notificações da pessoa física — contrato backend (ui-common#243)

Estado em 2026-12-18: a tela (`NotificationsPage`), os botões do perfil
(`ProfileNotificationActions`) e as preferências locais estão no ui-common.
**Não existe endpoint HTTP** de teste nem de preferências nos repos de API
conferidos (`api-platform-integration` só tem o comando
`notification:push:test` e o `TicketPushService`; `api-platform-users` não
guarda preferência de notificação). Até o backend abaixo existir:

- preferências salvam em `user.localPreferences.notificationPreferences`
  (mesmo padrão de `managerOrderNotifications`) e a tela avisa isso;
- teste push exibe notificação **local** neste aparelho e avisa que o envio
  pelo servidor ainda não está disponível;
- teste e-mail/WhatsApp **não finge envio**: mostra que falta o endpoint.

## Endpoints a implementar (repo sugerido: api-platform-integration)

Autenticação: usuário logado (API-TOKEN), sempre sobre a **própria pessoa**
(`users.people_id`); nunca aceitar `peopleId` do corpo. Header `DEVICE`
identifica o aparelho atual, como nas demais chamadas.

### `GET /notifications/preferences`

Resposta: `{ "preferences": { ... } }` no formato abaixo. Sem registro
salvo, responder os padrões (tudo ligado).

### `PUT /notifications/preferences`

Corpo: `{ "preferences": { ... } }`. Validar: tipos/canais conhecidos;
`email` precisa ser um e-mail cadastrado da pessoa (`people` → `email`);
`whatsapp` precisa ser um telefone cadastrado da pessoa (`people` →
`phone`, só dígitos). Persistência sugerida: tabela própria por pessoa
(`notification_preference`, JSON) ou `extra_data` da pessoa — decisão do
backend; o front não depende disso.

### `POST /notifications/test`

Corpo (montado por `buildNotificationTestPayload`):

```json
{
  "type": "order | ticket | ticketEscalation",
  "channel": "push | email | whatsapp",
  "title": "[TESTE] Chamados",
  "body": "Teste de notificação de chamados: ...",
  "email": "escolhido@exemplo.com",
  "phone": "5511999999999",
  "device": "id local do aparelho",
  "deviceEntityId": "131"
}
```

- `push`: enviar **só para este aparelho** (`deviceEntityId` = linha
  `device`; token em `metadata.pushTokens.<app>.<android|web>.deviceToken`,
  conferindo `peopleId` do token = pessoa logada). Reusar
  `TicketPushService::deliver`. Sem token neste aparelho: erro claro
  (ex.: 422 `device_without_push_token`), nunca enviar para outro aparelho.
- `email`: enviar para `email` (validado como cadastrado) pelo serviço de
  e-mail existente (`EmailOutboundService`).
- `whatsapp`: enviar para `phone` (validado como cadastrado) pelo serviço
  de WhatsApp existente da empresa/pessoa.
- Resposta de sucesso só depois do provedor aceitar; erro do provedor vira
  erro HTTP com mensagem, para a tela mostrar.

## Formato das preferências

```json
{
  "order":            { "enabled": true, "channels": { "push": true, "email": true, "whatsapp": true }, "email": "", "whatsapp": "" },
  "ticket":           { "enabled": true, "channels": { "push": true, "email": true, "whatsapp": true }, "email": "", "whatsapp": "" },
  "ticketEscalation": { "enabled": true, "channels": { "push": true, "email": true, "whatsapp": true }, "email": "", "whatsapp": "" }
}
```

Padrão: tudo ligado. `email`/`whatsapp` vazios = primeiro contato
cadastrado. Quem dispara notificação real (pedido, chamado, escalação)
deve consultar estas preferências antes de enviar em cada canal.

## Integração no perfil (ui-people)

O `ProfilePage` vive em `ui-people/src/react/pages/Profile.js`. Para os
botões aparecerem no perfil (web e Gestor Android), renderizar o componente
deste módulo junto aos botões existentes do perfil:

```js
import ProfileNotificationActions from '@controleonline/ui-common/src/react/components/ProfileNotificationActions';

// dentro do contentContainer, antes do botão de sair:
<ProfileNotificationActions
  navigation={navigation}
  buttonStyle={styles.profileActionButton}
  buttonTextStyle={styles.profileActionButtonText}
  iconColor={palette.buttonText}
/>
```

A rota `NotificationsPage` já entra pelas rotas comuns do ui-common
(`src/react/router/routes.js`, consumidas pelo app-community).
