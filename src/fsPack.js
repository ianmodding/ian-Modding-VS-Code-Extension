const vscode = require('vscode');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { modsFolder, workspaceMods } = require('./fsGame');
const { listFiles, writeZip } = require('./zip');

// Comando "Empacotar mod (.zip)": zipa a pasta do mod (com modDesc.xml na raiz do zip)
// e salva direto na pasta mods do jogo.

const VALID_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Descobre qual mod empacotar: pasta clicada no Explorer > arquivo aberto > mods do workspace. */
async function pickModRoot(uri) {
  const start = uri?.fsPath ?? vscode.window.activeTextEditor?.document.uri.fsPath;
  if (start) {
    let dir = fs.existsSync(start) && fs.statSync(start).isDirectory() ? start : path.dirname(start);
    for (let i = 0; i < 10; i++) {
      if (fs.existsSync(path.join(dir, 'modDesc.xml'))) return dir;
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }

  const mods = await workspaceMods();
  if (mods.length === 1) return mods[0];
  if (mods.length === 0) {
    vscode.window.showWarningMessage('Nenhum mod encontrado: abra a pasta de um mod (com modDesc.xml) no VS Code.');
    return null;
  }
  const picked = await vscode.window.showQuickPick(
    mods.map((m) => ({ label: path.basename(m), description: m, dir: m })),
    { placeHolder: 'Qual mod empacotar?' }
  );
  return picked?.dir ?? null;
}

function samePath(a, b) {
  const norm = (p) => path.resolve(p).toLowerCase();
  return norm(a) === norm(b);
}

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

/** Onde salvar o zip. Se o mod já mora dentro da pasta mods, pergunta (senão o jogo veria o mod duas vezes). */
async function pickTarget(root, name) {
  const mods = modsFolder();
  const insideMods = mods && samePath(path.dirname(root), mods);

  if (mods && fs.existsSync(mods) && !insideMods) return path.join(mods, `${name}.zip`);

  const desktop = path.join(os.homedir(), 'Desktop');
  const uri = await vscode.window.showSaveDialog({
    title: insideMods
      ? 'Este mod já está na pasta mods do jogo. Onde salvar o .zip?'
      : 'Pasta mods do jogo não encontrada. Onde salvar o .zip?',
    defaultUri: vscode.Uri.file(path.join(fs.existsSync(desktop) ? desktop : os.homedir(), `${name}.zip`)),
    filters: { 'Mod zip': ['zip'] }
  });
  return uri?.fsPath ?? null;
}

async function packMod(uri) {
  const root = await pickModRoot(uri);
  if (!root) return;
  const name = path.basename(root);

  if (!VALID_NAME.test(name)) {
    const go = await vscode.window.showWarningMessage(
      `"${name}" não é um nome de mod válido: o Farming Simulator só aceita letras sem acento, números e _ (e não pode começar com número).`,
      { modal: true },
      'Empacotar mesmo assim'
    );
    if (!go) return;
  }

  const target = await pickTarget(root, name);
  if (!target) return;

  const exclude = vscode.workspace.getConfiguration('ianModding').get('fs.zipExclude', []);

  try {
    const result = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: `Empacotando ${name}`, cancellable: false },
      async (progress) => {
        // O próprio zip pode estar dentro da pasta do mod: nunca incluir.
        const files = (await listFiles(root, exclude)).filter((rel) => !samePath(path.join(root, rel), target));
        if (!files.includes('modDesc.xml')) throw new Error('modDesc.xml ficou de fora (veja ianModding.fs.zipExclude).');
        let done = 0;
        return writeZip(root, files, target, () => {
          done++;
          progress.report({ message: `${done}/${files.length}`, increment: 100 / files.length });
        });
      }
    );

    // Uma pasta com o mesmo nome dentro de mods faria o jogo carregar duas cópias.
    const twin = path.join(path.dirname(target), name);
    const twinWarn =
      path.extname(target).toLowerCase() === '.zip' && fs.existsSync(twin) && !samePath(twin, root)
        ? ` Atenção: também existe a pasta ${name} ao lado, o jogo vai ver o mod duas vezes.`
        : '';

    const pick = await vscode.window.showInformationMessage(
      `${name}.zip pronto: ${result.files} arquivos, ${formatSize(result.bytes)}.${twinWarn}`,
      'Abrir pasta'
    );
    if (pick === 'Abrir pasta') vscode.commands.executeCommand('revealFileInOS', vscode.Uri.file(target));
  } catch (err) {
    const locked = ['EBUSY', 'EPERM', 'EACCES'].includes(err.code);
    vscode.window.showErrorMessage(
      locked
        ? `Não deu para salvar ${path.basename(target)}: o arquivo está em uso. Feche o jogo (ou o Giants Editor) e tente de novo.`
        : `Erro ao empacotar ${name}: ${err.message}`
    );
  }
}

async function openModsFolder() {
  const mods = modsFolder();
  if (!mods || !fs.existsSync(mods)) {
    vscode.window.showWarningMessage(
      'Pasta mods do Farming Simulator 25 não encontrada. Indique a pasta do jogo em ianModding.fs.gameFolder.'
    );
    return;
  }
  await vscode.env.openExternal(vscode.Uri.file(mods));
}

module.exports = { packMod, openModsFolder };
