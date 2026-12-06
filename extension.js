const vscode = require('vscode');

// Paleta oficial do Ian Modding
const BRAND_COLORS = [
  { label: 'Verde', hex: '#B8F900', detail: 'A cor da marca. Frente do logo em fundo escuro' },
  { label: 'Verde escuro', hex: '#6F9A00', detail: 'Profundidade do logo verde' },
  { label: 'Verde médio', hex: '#7FA800', detail: 'Profundidade do logo em fundo verde' },
  { label: 'Cinza', hex: '#8E958B', detail: 'Profundidade do logo em fundo claro' },
  { label: 'Preto', hex: '#10140E', detail: 'Fundo da marca. Frente do logo em fundo claro ou verde' }
];

/**
 * Chamado quando a extensão é ativada.
 * Cada nova funcionalidade (comando, barra de status, painel...) é registrada aqui.
 * @param {vscode.ExtensionContext} context
 */
function activate(context) {
  context.subscriptions.push(
    vscode.commands.registerCommand('ianModding.copyBrandColor', async () => {
      const picked = await vscode.window.showQuickPick(
        BRAND_COLORS.map((c) => ({ label: c.label, description: c.hex, detail: c.detail, hex: c.hex })),
        { placeHolder: 'Escolha uma cor da marca para copiar' }
      );
      if (!picked) return;
      await vscode.env.clipboard.writeText(picked.hex);
      vscode.window.showInformationMessage(`${picked.label} (${picked.hex}) copiado!`);
    })
  );
}

function deactivate() {}

module.exports = { activate, deactivate };
