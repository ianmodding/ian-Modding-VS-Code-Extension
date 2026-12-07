const vscode = require('vscode');
const { BRAND_COLORS, LINKS } = require('./brand');
const { IanModdingTreeProvider } = require('./panel');
const { createStatusBarItem } = require('./statusBar');
const { newFsMod } = require('./fsNewMod');
const { registerFsCompletion } = require('./fsCompletion');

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

  // Barra de status
  context.subscriptions.push(createStatusBarItem());

  // Comandos
  context.subscriptions.push(
    vscode.commands.registerCommand('ianModding.copyBrandColor', copyBrandColor),
    vscode.commands.registerCommand('ianModding.copyColor', copyColor),
    vscode.commands.registerCommand('ianModding.openLink', openLink),
    vscode.commands.registerCommand('ianModding.openMenu', openMenu),
    vscode.commands.registerCommand('ianModding.selectTheme', selectTheme),
    vscode.commands.registerCommand('ianModding.newFsMod', newFsMod)
  );
}

async function copyBrandColor() {
  const picked = await vscode.window.showQuickPick(
    BRAND_COLORS.map((c) => ({ label: c.label, description: c.hex, detail: c.detail, hex: c.hex })),
    { placeHolder: 'Escolha uma cor da marca para copiar' }
  );
  if (picked) await copyColor(picked.hex, picked.label);
}

async function copyColor(hex, label) {
  await vscode.env.clipboard.writeText(hex);
  vscode.window.showInformationMessage(`${label ?? 'Cor'} (${hex}) copiado!`);
}

function openLink(url) {
  return vscode.env.openExternal(vscode.Uri.parse(url));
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
    { label: '$(symbol-color) Copiar cor da marca', run: copyBrandColor },
    { label: '$(new-folder) Novo mod FS', run: () => newFsMod() },
    { label: '$(color-mode) Trocar tema Ian Modding', run: selectTheme },
    { label: '', kind: vscode.QuickPickItemKind.Separator },
    ...LINKS.map((l) => ({ label: `$(${l.icon}) ${l.label}`, description: l.url, run: () => openLink(l.url) }))
  ];
  const picked = await vscode.window.showQuickPick(items, { placeHolder: 'Ian Modding' });
  if (picked && picked.run) await picked.run();
}

function deactivate() {}

module.exports = { activate, deactivate };
