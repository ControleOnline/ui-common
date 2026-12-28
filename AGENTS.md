## Ponto de entrada

- A documentação funcional e de regras deste modulo vive na wiki do proprio repositório e na wiki principal do app.
- Regras transversais de qualidade, modularizacao e limites de componente vivem em `https://github.com/ControleOnline/agents-brain-community/blob/master/agents/skills/controleonline/shared-quality-code-quality/SKILL.md`.
- Quando houver detalhe especifico de implementacao, prefira comentar no codigo em ingles perto da regra.
- Este arquivo deve ficar curto e servir apenas como ponte para as fontes oficiais.

## Documentação (navegação humana)

| Categoria | Destino |
| --- | --- |
| Home do módulo | https://github.com/ControleOnline/ui-common/wiki |
| Wiki principal do app | https://github.com/ControleOnline/app-community/wiki |

### Automações de documentação

| Página | O que documenta |
| --- | --- |
| [Technical Documenter workflow](https://github.com/ControleOnline/ui-common/wiki/Technical-Documenter-Workflow) | Abertura/preparo automático da trilha documental após push em `master` |

Cópia versionada no Git: `docs/technical/Technical-Documenter-Workflow.md`


### Device Detail (Manager)

| Página | O que documenta |
| --- | --- |
| [Device Detail — sync do alias na UI](https://github.com/ControleOnline/ui-common/wiki/Device-Detail-Alias-UI-Sync) | Alias salvo coerente no header/stores sem refresh (#382) |
| [Device Detail — exclusão de device](https://github.com/ControleOnline/ui-common/wiki/Device-Detail-Exclusao) | Botão lixeira, confirmação web/nativo, DELETE e retorno à listagem (#383) |

### Impressão térmica

| Página | O que documenta |
| --- | --- |
| [Impressão térmica — job raw em base64 duplo](https://github.com/ControleOnline/ui-common/wiki/Impressao-Termica-Raw-Base64) | Spool raw codificado 2x (API + endpoint de arquivo) decodificado até ESC/POS no app; `rawPayload.js`, contratos e troubleshooting (#349) |

Cópia versionada no Git: `docs/technical/Impressao-Termica-Raw-Base64.md`

### Visão deste módulo

`ui-common` é o módulo compartilhado de runtime, API e utilitários de UI usado pelas visões `MANAGER`, `ADMIN`, `CRM`, `POS`, `PPC`, `SHOP`, `DELIVERY` e `SERVICE`. A automação documentada aqui é de governança do repositório e não altera comportamento funcional dessas visões.
