# Ian Modding

Temas, ícones e ferramentas para quem faz mods de **Farming Simulator** no VS Code.

## Autocompletar nos XMLs de Farming Simulator

![Tag fechando sozinha e os 4 idiomas de uma vez](docs/images/auto-close.gif)

Funciona no `modDesc.xml` (de mod e de mapa), no XML de placeable e nos arquivos de mapa `farmlands.xml` e `placeables.xml`. A extensão sabe em que parte do arquivo você está e sugere só o que cabe ali:

- Dentro de `<title>`, `<name>` ou `<description>`: os idiomas (`en`, `de`, `fr`, `br`…). A opção **en/de/fr/br** coloca os quatro de uma vez.
- Dentro de `<animatedObjects>`: `<animatedObject>`, e depois `animation`, `controls`, `sounds`…
- Dentro de uma tag: os atributos que faltam e os valores possíveis (`true`/`false`, `asphalt`, `medImp`…).
- Ao digitar `>`, a tag fecha sozinha. O Enter entre `<tag>` e `</tag>` abre uma linha no meio, já com recuo.

Algumas sugestões leem os arquivos do seu mod:

| Onde | O que aparece |
|---|---|
| `startNode`, `linkNode`, `triggerNode`… | os ids dos `<i3dMapping>` do arquivo |
| `<i3dMapping id="` | os nós que você usou e ainda não mapeou |
| `modName="` | os mods das `<dependencies>` do modDesc |
| `filename="` (placeables do mapa) | `$moddir$<mod>/` e os caminhos `$mapdir$/...` |
| `uniqueId="` | um id novo |
| `<farmland id="` | o próximo número livre |
| `xmlFilename`, `configFilename`, `<iconFilename>`, `<image>` | os arquivos que existem na pasta do mod |

Se a lista não abrir sozinha, aperte `Ctrl+Espaço`.

## Erros enquanto você digita

Os XMLs do mod são conferidos a cada tecla, e os problemas ficam grifados e aparecem na aba **Problemas**:

- nó que não está nos `<i3dMapping>`, com sugestão quando é erro de digitação ("Você quis dizer `portaTrigger`?")
- `<i3dMapping>` com id repetido
- arquivo que não existe na pasta do mod (`.png` e `.dds` valem um pelo outro, como no jogo)
- `$l10n_` sem tradução nos idiomas exigidos, ou com nome parecido com outro
- `<title>`, `<description>` e `<name>` sem algum idioma
- tags que faltam no modDesc (`version`, `description`, `iconFilename`…)

Os idiomas exigidos são `en` e `br`; mude em `ianModding.fs.requiredLanguages`.

### Ações rápidas

Clique na 💡 (ou `Ctrl+.`) em cima do erro e a extensão corrige:

| Problema | Ação |
|---|---|
| nó com nome errado | trocar para o nome certo |
| nó sem mapping | criar o `<i3dMapping>` (e o bloco `<i3dMappings>`, se não existir) |
| `<i3dMapping>` repetido | apagar o repetido |
| arquivo não encontrado | trocar pelo arquivo parecido, ou escolher um da pasta do mod |
| `$l10n_` com nome errado | trocar para o nome certo |
| `$l10n_` sem tradução | criar a tradução no modDesc ou nos arquivos de tradução |
| idioma faltando | adicionar `<br>`, `<en>`… já com o texto do outro idioma para traduzir |
| tag faltando no modDesc | adicionar no lugar certo |

## Passar o mouse e Ctrl+clique

| Em cima de | Passar o mouse | Ctrl+clique |
|---|---|---|
| uma tag ou atributo | o que é, onde está e o que aceita | |
| `$l10n_nome` | as traduções (e os idiomas que faltam) | vai até a tradução |
| um nó (`startNode="porta"`) | o caminho no i3d, ou aviso se não estiver mapeado | vai até o `<i3dMapping>` |
| um arquivo (`i3d/galpao.i3d`) | se existe na pasta do mod | abre o arquivo |

As traduções são lidas do `<l10n>` do modDesc e dos arquivos de `filenamePrefix` (`translations/translation_br.xml`…).

## Criar um mod novo

`Ctrl+Shift+P` → **Ian Modding: Novo mod FS** (ou clique com o botão direito numa pasta). A extensão pergunta o nome, o autor, o preço e a categoria, e cria a pasta pronta:

```
FS25_NomeDoMod/
  modDesc.xml
  XML/NomeDoMod.xml
  I3D/  Store/  textures/
```

## Testar no jogo

**Empacotar mod (.zip):** `Ctrl+Shift+P` → **Ian Modding: Empacotar mod**, ou clique com o botão direito na pasta do mod. O zip sai com o `modDesc.xml` na raiz e vai direto para a pasta `mods` do jogo, sem arquivos de trabalho (`.blend`, `.psd`, `.git`, backups…). Se o mod já estiver dentro da pasta `mods`, a extensão pergunta onde salvar.

**Erros do jogo no VS Code:** com um mod aberto, a extensão acompanha o `log.txt` do Farming Simulator 25 enquanto você joga. Os erros e avisos dos seus mods aparecem na aba **Problemas**, na linha do arquivo certo: o XML citado no aviso ou a linha do script Lua. Um contador aparece na barra de status e um aviso surge quando aparece um erro novo. **Ian Modding: Abrir log do jogo** abre o log colorido, já no final.

A pasta do jogo é encontrada sozinha, inclusive com os Documentos no OneDrive. Se não encontrar, indique em `ianModding.fs.gameFolder`.

## Snippets

Num arquivo `.xml`, digite o atalho e aperte **Tab**. O **Tab** também pula de um campo para o outro.

| Atalho | O que cria |
|---|---|
| `fsmoddesc` | modDesc completo |
| `fsplaceable` | placeable completo |
| `fsname` / `fsdesc` | nome e descrição em 4 idiomas |
| `fsanimated` / `fsanimatedrot` | portão de correr / porta que gira |
| `fslights` / `fslight` | bloco de luzes / uma luz |
| `fsindoor`, `fstipocclusion`, `fsdynpart`, `fsstoreitem`, `fsmap`, `fsarea` | as partes menores |

Em qualquer linguagem: `imheader` (cabeçalho "Feito por Ian Modding"), `imtodo`, `imfix` e `imsection`.

## Temas e ícones

- **Ian Modding Dark** e **Ian Modding Light**: `Ctrl+K` e depois `Ctrl+T`.
- **Ian Modding Icons** (ícones de arquivos e pastas): `Ctrl+Shift+P` → **File Icon Theme**.

## Painel lateral

Clique no ícone **iM** na barra da esquerda para as ferramentas de Farming Simulator (novo mod, empacotar, log, pasta mods) e os atalhos de tema e ícones. O mesmo menu abre pelo botão **Ian Modding** na barra de status.

## Configurações

Em **Configurações → Ian Modding**:

- Autor, `descVersion` e prefixo da pasta (`FS25_`) usados nos mods novos.
- Fechar a tag sozinho ao digitar `>` (ligado por padrão).
- Validação ligada ou desligada e idiomas exigidos.
- Pasta do jogo, o que fica fora do zip e como acompanhar o log (só os seus mods ou tudo, avisos de erro novo).
- Mostrar ou esconder o botão na barra de status.

## Links

- YouTube: https://www.youtube.com/@ianmodding
- Instagram: https://www.instagram.com/ian_modding
- GitHub: https://github.com/ianmodding
- Site: https://ianmodding.com/
