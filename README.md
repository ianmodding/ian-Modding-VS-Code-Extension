# Ian Modding — VS Code Extension

Temas, ícones, snippets e ferramentas oficiais do Ian Modding.

## O que vem nela

| Recurso | Como usar |
|---|---|
| **Tema Ian Modding Dark** | `Ctrl+K Ctrl+T` → Ian Modding Dark |
| **Tema Ian Modding Light** | `Ctrl+K Ctrl+T` → Ian Modding Light |
| **Ícones Ian Modding** | `Ctrl+Shift+P` → "File Icon Theme" → Ian Modding Icons |
| **Snippets** | `imheader`, `imtodo`, `imfix`, `imsection`, `imcolors` + Tab |
| **Painel lateral** | Ícone "IM" na barra da esquerda: links, paleta e atalhos |
| **Barra de status** | Botão "Ian Modding" no canto inferior direito |

## Paleta

| Cor          | HEX       |
|--------------|-----------|
| Verde        | `#B8F900` |
| Verde escuro | `#6F9A00` |
| Verde médio  | `#7FA800` |
| Cinza        | `#8E958B` |
| Preto        | `#10140E` |

## Estrutura

```
src/extension.js     ponto de entrada: registra tudo
src/brand.js         paleta e links (edite seus links aqui)
src/panel.js         painel lateral
src/statusBar.js     botão da barra de status
themes/              temas de cor
icons/               tema de ícones (gerado por scripts/build-icons.js)
snippets/            snippets
resources/           logo oficial: activitybar.svg (barra lateral), logo-color.svg, logo-lime.svg, icon.png (ícone da extensão)
```

## Desenvolvimento

- **Testar:** abra a pasta no VS Code e aperte **F5**.
- **Regerar ícones:** `npm run icons`
- **Gerar o .vsix:** `npm run package`
