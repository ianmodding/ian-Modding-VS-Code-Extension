const vscode = require('vscode');
const { IanModdingTreeProvider } = require('./panel');
const { createStatusBarItem } = require('./statusBar');
const { newFsMod } = require('./fsNewMod');
const { registerFsCompletion } = require('./fsCompletion');
const { registerFsHover } = require('./fsHover');
const { registerFsValidate } = require('./fsValidate');
const { registerFsQuickFix } = require('./fsQuickFix');
const { packMod, openModsFolder } = require('./fsPack');
const { registerFsLog } = require('./fsLog');

/**
 * Chamado quando a extensão é ativada.
 * Cada funcionalidade (comando, barra de status, painel...) é registrada aqui.
 * @param {vscode.ExtensionContext} context
 */
function activate(context) {
  // Painel lateral
  context.subscriptions.push(
    vscode.window.registerTreeDataProvider('ianModding.panel', new IanModdingTreeProvider())
  );

  // Autocompletar dos XMLs de Farming Simulator
  registerFsCompletion(context);

  // Explicação ao passar o mouse e Ctrl+clique
  registerFsHover(context);

  // Erros nos XMLs enquanto você digita
  registerFsValidate(context);

  // Ações rápidas (Ctrl+.) para esses erros
  registerFsQuickFix(context);

  // Log do jogo na aba Problemas (ianModding.openGameLog é registrado aqui)
  registerFsLog(context);

  // Barra de status
  context.subscriptions.push(createStatusBarItem());

  // Comandos
  context.subscriptions.push(
    vscode.commands.registerCommand('ianModding.openMenu', openMenu),
    vscode.commands.registerCommand('ianModding.selectTheme', selectTheme),
    vscode.commands.registerCommand('ianModding.newFsMod', newFsMod),
    vscode.commands.registerCommand('ianModding.packMod', packMod),
    vscode.commands.registerCommand('ianModding.openModsFolder', openModsFolder)
  );
}

async function selectTheme() {
  const picked = await vscode.window.showQuickPick(
    [
      { label: 'Ian Modding Dark', theme: 'Ian Modding Dark' },
      { label: 'Ian Modding Light', theme: 'Ian Modding Light' }
    ],
    { placeHolder: 'Escolha o tema' }
  );
  if (!picked) return;
  await vscode.workspace
    .getConfiguration('workbench')
    .update('colorTheme', picked.theme, vscode.ConfigurationTarget.Global);
}

async function openMenu() {
  const items = [
    { label: '$(new-folder) Novo mod FS', run: () => newFsMod() },
    { label: '$(package) Empacotar mod (.zip)', run: () => packMod() },
    { label: '$(output) Abrir log do jogo', run: () => vscode.commands.executeCommand('ianModding.openGameLog') },
    { label: '$(folder-opened) Abrir pasta mods', run: openModsFolder },
    { label: '$(color-mode) Trocar tema Ian Modding', run: selectTheme }
  ];
  const picked = await vscode.window.showQuickPick(items, { placeHolder: 'Ian Modding' });
  if (picked && picked.run) await picked.run();
}

function deactivate() {}

module.exports = { activate, deactivate };
