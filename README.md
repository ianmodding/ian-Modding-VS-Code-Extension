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
| **Novo mod FS** | `Ctrl+Shift+P` → "Ian Modding: Novo mod FS", ou botão direito numa pasta |
| **Autocompletar de FS (XML)** | Em modDesc (mod e mapa), placeable, farmlands.xml e placeables.xml do mapa: sugere tags filhas, idiomas, atributos, valores e ids do i3dMapping; fecha a tag ao digitar `>` |
| **Snippets de FS (XML)** | `fsmoddesc`, `fsplaceable`, `fsname`, `fsdesc`, `fsanimated`, `fslights`… + Tab |
| **Barra de status** | Botão "Ian Modding" no canto inferior direito |

## Snippets de Farming Simulator

| Prefixo | O que gera |
|---|---|
| `fsmoddesc` | modDesc.xml completo (en/de/fr/br) |
| `fsplaceable` | Esqueleto de placeable |
| `fsstoreitem` | Linha de storeItem |
| `fsname` / `fsdesc` | Nome e descrição em 4 idiomas |
| `fsindoor` | indoorAreas |
| `fstipocclusion` | tipOcclusionUpdateAreas + ai/updateAreas |
| `fsanimated` / `fsanimatedrot` | Portão de correr / porta girando |
| `fslights` / `fslight` | Bloco de luzes / uma luz |
| `fsdynpart` | dynamicallyLoadedPart |
| `fsmap` / `fsarea` | i3dMapping / 3 mappings de uma área |

### Sugestões que leem o seu mod

| Onde | Sugere |
|---|---|
| `modName="` (placeables.xml) | os mods das `<dependencies>` do modDesc |
| `filename="` (placeables.xml) | `$moddir$<modName>/` e `$mapdir$/...` dos XMLs do mapa |
| `uniqueId="` | um id novo aleatório |
| `<farmland id="` | o próximo número livre |
| `xmlFilename`, `configFilename`, `<iconFilename>`, `<image>`, `<filename>` | arquivos que existem na pasta do mod |
| `startNode`, `linkNode`, `triggerNode`… | os ids do `<i3dMapping>` do arquivo |

Configurações (`ianModding.fs.*`): autor padrão, `descVersion` e prefixo da pasta (`FS25_`).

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
src/fsNewMod.js      comando Novo mod FS
src/fsSchema.js      estrutura dos XMLs de FS (adicione tags aqui)
src/fsCompletion.js  autocompletar dos XMLs de FS
themes/              temas de cor
icons/               tema de ícones (gerado por scripts/build-icons.js)
snippets/            snippets
resources/           logo oficial: im-symbol-activitybar.svg (barra lateral), logo-color.svg, logo-lime.svg, icon.png (ícone da extensão)
```

## Desenvolvimento

- **Testar:** abra a pasta no VS Code e aperte **F5**.
- **Regerar ícones:** `npm run icons`
- **Gerar o .vsix:** `npm run package`

## Links

- YouTube: https://www.youtube.com/@ianmodding
- Instagram: https://www.instagram.com/ian_modding
- GitHub: https://github.com/ianmodding
- Site: https://ianmodding.vercel.app/
