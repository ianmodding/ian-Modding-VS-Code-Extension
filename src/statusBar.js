const vscode = require('vscode');

// Botão "Ian Modding" na barra de status. Ao clicar, abre o menu da extensão.
function createStatusBarItem() {
  const item = vscode.window.createStatusBarItem('ianModding.status', vscode.StatusBarAlignment.Right, 100);
  item.name = 'Ian Modding';
  item.text = '$(zap) Ian Modding';
  item.tooltip = 'Abrir menu do Ian Modding';
  item.command = 'ianModding.openMenu';

  const update = () => {
    const enabled = vscode.workspace.getConfiguration('ianModding').get('statusBar.enabled', true);
    enabled ? item.show() : item.hide();
  };
  update();

  const listener = vscode.workspace.onDidChangeConfiguration((e) => {
    if (e.affectsConfiguration('ianModding.statusBar.enabled')) update();
  });

  return { dispose: () => { listener.dispose(); item.dispose(); } };
}

module.exports = { createStatusBarItem };
