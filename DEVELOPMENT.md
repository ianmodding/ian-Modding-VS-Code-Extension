# Desenvolvimento

## Estrutura

```
src/extension.js     ponto de entrada: registra tudo
src/panel.js         painel lateral
src/statusBar.js     botão da barra de status
src/fsNewMod.js      comando Novo mod FS
src/fsSchema.js      estrutura dos XMLs de FS (adicione tags aqui)
src/fsCompletion.js  autocompletar dos XMLs de FS
src/fsHover.js       passar o mouse e Ctrl+clique (traduções, nós, arquivos)
src/fsValidate.js    erros nos XMLs enquanto digita (aba Problemas)
src/fsQuickFix.js    ações rápidas (Ctrl+.) para os erros da validação
src/fsGame.js        acha a pasta do jogo (log.txt, game.xml, mods)
src/fsPack.js        comando Empacotar mod (.zip)
src/zip.js           gerador de zip sem dependências
src/fsLog.js         acompanha o log.txt e manda os erros para a aba Problemas
src/fsLogParse.js    lê o log.txt (puro, dá para testar com node)
themes/              temas de cor
icons/               tema de ícones (gerado por scripts/build-icons.js)
snippets/            snippets
resources/           logo: im-symbol-activitybar.svg (barra lateral), logo-color.svg, logo-lime.svg, icon.png (ícone da extensão)
```

## Comandos

- **Testar:** abra a pasta no VS Code e aperte **F5**.
- **Regerar ícones:** `npm run icons`
- **Gerar o .vsix:** `npm run package`

## Publicar uma versão nova

1. Aumente `version` no `package.json`.
2. Rode `npm run package`.
3. Em marketplace.visualstudio.com/manage, clique em `⋮` ao lado da extensão → **Update** e envie o `.vsix`.

## Paleta

| Cor          | HEX       |
|--------------|-----------|
| Verde        | `#B8F900` |
| Verde escuro | `#6F9A00` |
| Verde médio  | `#7FA800` |
| Cinza        | `#8E958B` |
| Preto        | `#10140E` |
