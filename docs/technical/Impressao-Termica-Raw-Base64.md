<!-- Espelho versionado da wiki: https://github.com/ControleOnline/ui-common/wiki/Impressao-Termica-Raw-Base64 -->

# Impressão térmica — job raw em base64 duplo

> **Resumo em uma frase:** um job ESC/POS de etiqueta chega ao app codificado em base64 duas vezes (a API grava o job já codificado e o endpoint de arquivo codifica de novo); o `ui-common` detecta esse caso e faz a segunda decodificação — qualquer outro conteúdo mantém o comportamento de uma única decodificação.

Documentação técnica do fluxo de **impressão térmica de jobs raw** (etiquetas) no módulo compartilhado `ui-common`. Vale para impressora de rede (TCP) e para impressora Bluetooth/USB acoplada ao tablet/device.

**Issue de origem:** [ControleOnline/ui-common#349](https://github.com/ControleOnline/ui-common/issues/349) · **Paperclip:** CON-1729
**Produção:** `ui-common` 1.2.206 (master `fb60933`, RC `rc/1.2.206-rc.1`); `app-community` 1.10.328 fixa `ui-common` 1.2.207, que contém a mesma correção.

## Antes de começar (pré-requisitos)

- App atualizado para uma build que fixe `ui-common` ≥ 1.2.206 (ex.: `app-community` 1.10.328+). Versões anteriores imprimiam o **texto base64** na fita.
- Impressora térmica configurada como device gerenciado (`PRINT`/`PRINTER`) ou de rede, conforme o setup do tenant.

## O problema (sintoma)

No tablet do Empório Jagunços (app 1.10.321), etiquetas Mercado Livre via Bluetooth: a conexão funcionava, mas a fita saía com o texto base64 do job em vez da etiqueta.

Causa medida em produção (spool 26): o conteúdo do arquivo do spool decodificado **uma vez** é texto base64; decodificado **duas vezes** começa em `1b 40 1d 76 30` (`ESC @`, `GS v 0` — raster ESC/POS). A API grava o job raw como base64 (`PrintService::addRawToSpool`) e a API de arquivos devolve o conteúdo em base64 de novo; o app decodificava uma vez só e mandava o texto para a impressora.

## Fluxo

Resumo: o helper tenta a segunda decodificação somente quando a primeira produz texto base64 válido cujo resultado começa com byte de comando ESC/POS.

```mermaid
flowchart TD
  A["Spool raw chega ao app (texto base64)"] --> B["toPrintBuffer / decodeNetworkPrinterPayload"]
  B --> C["1ª decodificação base64"]
  C --> D{"Resulta em texto base64 válido?<br/>regex ancorada, tamanho múltiplo de 4"}
  D -- "não" --> E["Usa a 1ª decodificação"]
  D -- "sim" --> F{"2ª decodificação começa com<br/>ESC 0x1b / FS 0x1c / GS 0x1d / DLE 0x10?"}
  F -- "não" --> E
  F -- "sim" --> G["Usa a 2ª decodificação (job ESC/POS real)"]
  E --> H["Impressora de rede (TCP) ou Bluetooth/USB"]
  G --> H
```

### Passos

1. O conteúdo do spool é lido e entregue a `decodeNetworkPrinterPayload` → `toPrintBuffer` (`NetworkPrinterService.native.js`).
2. Se o payload é base64 provável, `decodeBase64PrintPayload` (`src/react/print/rawPayload.js`) faz a primeira decodificação.
3. Só então — se o resultado for base64 válido **e** a segunda decodificação começar com `0x1b`, `0x1c`, `0x1d` ou `0x10` — usa a segunda decodificação.
4. Em qualquer outro caso, vale a primeira decodificação, exatamente como antes.
5. O buffer final vai para a impressora de rede (`printOnNetworkPrinter`, TCP) ou, via `printOnManagedPrinter`, para a impressora térmica Bluetooth/USB acoplada (`printOnThermalPrinter`).

> **Atenção:** um job codificado uma única vez começa com `0x1b` (ESC), que **não** é caractere base64 — por isso ele nunca é decodificado duas vezes por engano. A segunda decodificação só acontece no caso medido em produção.

## Contratos e regras

| Regra | Detalhe |
| --- | --- |
| Detecção de base64 | `isBase64Text`: regex ancorada `^[A-Za-z0-9+/]+={0,2}$`, não vazio, tamanho múltiplo de 4 (espaços removidos antes) |
| Início ESC/POS | Primeiros bytes aceitos: `0x1b` ESC, `0x1c` FS, `0x1d` GS, `0x10` DLE |
| Fallback | Qualquer conteúdo fora do critério acima mantém a decodificação única atual |
| Sem dependência nova | Usa `Buffer` (pacote `buffer`), já usado pelo serviço |
| Tamanho/DoS | A saída da 2ª decodificação é ≤ 75% da entrada e a regex é linear, sem backtracking catastrófico |

## Localização no código (`ui-common`)

| Peça | Caminho |
| --- | --- |
| Helper de dupla decodificação | `src/react/print/rawPayload.js` → `decodeBase64PrintPayload`, `isBase64Text` |
| Ponto de integração (rede) | `src/react/services/NetworkPrinterService.native.js` → `toPrintBuffer` (import + chamada, 2 linhas) |
| Rota para Bluetooth/USB | `src/react/utils/printManagedPrinter.js` → `printOnManagedPrinter` chama `decodeNetworkPrinterPayload` antes de `printOnThermalPrinter` |
| Teste | `src/tests/react/print/rawPayload.test.mjs` (`node:test`), dentro de `test:thermal-printer` no `package.json` |

## Visões de app (`APP_TYPE`) — papel do módulo

`ui-common` é o módulo compartilhado usado pelas visões `MANAGER`, `ADMIN`, `CRM`, `POS`, `PPC`, `SHOP`, `DELIVERY` e `SERVICE` (ver `MODOS_OPERACAO.md` do `app-community`). Neste fluxo:

| Visão | Papel |
| --- | --- |
| **PPC** | Consumidora típica: etiquetas de produção/expedição (caso do relato, tablet Jagunços). Só exibe/fila o trabalho; a decodificação do job é do `ui-common`. |
| **POS** | Pode imprimir etiquetas/comandas pelo mesmo caminho gerenciado; não deve reimplementar decodificação. |
| **MANAGER / ADMIN** | Configuram devices e impressoras; não decodificam jobs. |
| **SHOP / CRM / DELIVERY / SERVICE** | Sem papel neste fluxo específico; se imprimirem via device gerenciado, reusam o mesmo helper do `ui-common`. |

**Limite:** a correção é do lado do **app** (`ui-common`). A API continua gravando/devolvendo base64 como antes — não houve mudança de contrato na API nesta entrega.

## Operação e troubleshooting

| Sintoma | Verificação |
| --- | --- |
| Fita sai com texto base64 | Build com `ui-common` < 1.2.206. Atualize o app (≥ `app-community` 1.10.328 / `ui-common` 1.2.206). |
| Etiqueta não sai / sai truncada | Conferir se o job é ESC/POS (início `1b 40` = `ESC @`); jobs codificados uma vez seguem o caminho de 1 decodificação. |
| Texto puro não imprime como esperado | Payloads que não são base64 provável seguem para `encodeTextPayload`/code page — comportamento mantido, fora do escopo desta correção. |

## Testes (CI)

`npm run test:thermal-printer` roda `src/tests/react/print/rawPayload.test.mjs` (4 casos: decodifica duas vezes no caso real; mantém 1 decodificação para job codificado uma vez; mantém 1 quando o texto interno parece base64 mas não é ESC/POS; reconhece texto base64). Os casos aparecem como `ok` no log do job `tests` do PR Checks.

## O que este fluxo **não** faz

- Não altera a API (gravação/devolução em base64 permanece).
- Não adiciona tela, menu ou configuração nova — dispensa de Design/UX registrada como `agent:design-ux:design-nao-aplicavel`.
- Não muda code page, preview de impressora de rede nem o roteamento TCP/Bluetooth/USB.

## Módulos relacionados

- [app-community — wiki do app](https://github.com/ControleOnline/app-community/wiki) (ponte em `ui-common`)
- [api-community — wiki da API](https://github.com/ControleOnline/api-community/wiki) (contexto do spool/`PrintService::addRawToSpool`)
- Refs da issue: [ui-ppc#134](https://github.com/ControleOnline/ui-ppc/issues/134), [ui-ppc#144](https://github.com/ControleOnline/ui-ppc/issues/144), [app-community#2313](https://github.com/ControleOnline/app-community/issues/2313)

## Histórico de publicação

| Versão | Origem |
| --- | --- |
| `ui-common` 1.2.206 | PR #350 (`rawPayload.js`) + #353 (CRLF restaurado) + #354 (teste em `node:test`); RC `rc/1.2.206-rc.1` em master `fb60933` |
| `app-community` 1.10.328 | Fixa `ui-common` 1.2.207 (contém a correção); Deploy master run 52388529736 com APKs Android |

---

Voltar para a [Home](Home).
