const vscode = require('vscode');
const fs = require('fs');
const path = require('path');
const { logFile, workspaceMods, resetGamePaths } = require('./fsGame');
const { parseLog } = require('./fsLogParse');

// Acompanha o log.txt do Farming Simulator enquanto o jogo roda:
// erros e avisos dos seus mods vão para a aba Problemas (apontando para o arquivo e a linha certos),
// a barra de status mostra a contagem e um aviso aparece quando surge erro novo.

const POLL_MS = 1500;

// "C:/Users/.../My Games/FarmingSimulator2025/mods/FS25_X/xml/a.xml" -> "FS25_X/xml/a.xml"
const shortPaths = (text) => text.replace(/\\/g, '/').replace(/(?:[A-Za-z]:\/|\/)[^'"()\n]*?\/mods\//g, '');

class FsLogWatcher {
  constructor() {
    this.diagnostics = vscode.languages.createDiagnosticCollection('fs-log');
    this.status = vscode.window.createStatusBarItem('ianModding.fsLog', vscode.StatusBarAlignment.Left, 50);
    this.status.name = 'Log do Farming Simulator';
    this.status.command = 'workbench.actions.view.problems';
    this.watching = null;
    this.timer = null;
    this.lastErrors = null; // null = ainda não leu (não avisa na primeira leitura)
    this.lastNotify = 0;
    this.modsCache = null;
  }

  config() {
    return vscode.workspace.getConfiguration('ianModding');
  }

  /** Começa a acompanhar. force = vindo de um comando (ignora a regra "só com mod aberto"). */
  async start(force = false) {
    const file = logFile();
    if (!file) return false;
    if (!force) {
      if (!this.config().get('fs.log.watch', true)) return false;
      if ((await this.mods()).size === 0) return false;
    }
    if (this.watching === file) return true;
    this.stop();
    this.watching = file;
    fs.watchFile(file, { interval: POLL_MS }, (curr, prev) => {
      if (curr.mtimeMs !== prev.mtimeMs || curr.size !== prev.size) this.schedule();
    });
    await this.refresh();
    return true;
  }

  stop() {
    if (this.watching) fs.unwatchFile(this.watching);
    this.watching = null;
    clearTimeout(this.timer);
    this.diagnostics.clear();
    this.status.hide();
    this.lastErrors = null;
  }

  schedule() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.refresh().catch(() => {}), 400);
  }

  /** Mods abertos no VS Code: nome em minúsculas -> pasta. Guardado por 30 s. */
  async mods() {
    if (this.modsCache && Date.now() - this.modsCache.time < 30000) return this.modsCache.map;
    const map = new Map((await workspaceMods()).map((dir) => [path.basename(dir).toLowerCase(), dir]));
    this.modsCache = { time: Date.now(), map };
    return map;
  }

  invalidateMods() {
    this.modsCache = null;
  }

  async refresh() {
    const file = this.watching;
    if (!file) return;
    let text = '';
    try {
      text = await fs.promises.readFile(file, 'utf8');
    } catch {
      // Sem log ainda (jogo nunca aberto) ou trocado neste instante.
    }

    const mods = await this.mods();
    const showAll = this.config().get('fs.log.showAll', false) || mods.size === 0;
    const logUri = vscode.Uri.file(file);
    const byUri = new Map();
    const seen = new Map();

    for (const entry of parseLog(text)) {
      const target = this.locate(entry, mods);
      if (!target && !showAll) continue;
      const uri = target?.uri ?? logUri;
      const line = target ? target.line : entry.line;
      const key = `${uri.toString()}|${line}|${entry.message}`;
      if (seen.has(key)) {
        seen.get(key).count++;
        continue;
      }
      const item = { entry, uri, line, count: 1 };
      seen.set(key, item);
      if (!byUri.has(uri.toString())) byUri.set(uri.toString(), { uri, items: [] });
      byUri.get(uri.toString()).items.push(item);
    }

    this.diagnostics.clear();
    let errors = 0;
    let warnings = 0;
    for (const { uri, items } of byUri.values()) {
      this.diagnostics.set(
        uri,
        items.map(({ entry, line, count }) => {
          const isError = entry.severity === 'error';
          isError ? (errors += count) : (warnings += count);
          const stack = entry.stack.slice(0, 3).map((s) => `  ${shortPaths(s)}`);
          const d = new vscode.Diagnostic(
            new vscode.Range(line, 0, line, 1000),
            [shortPaths(entry.message) + (count > 1 ? `  (x${count})` : ''), ...stack].join('\n'),
            isError ? vscode.DiagnosticSeverity.Error : vscode.DiagnosticSeverity.Warning
          );
          d.source = 'log.txt';
          if (uri.toString() !== logUri.toString()) {
            d.relatedInformation = [
              new vscode.DiagnosticRelatedInformation(
                new vscode.Location(logUri, new vscode.Position(entry.line, 0)),
                `log.txt, linha ${entry.line + 1}`
              )
            ];
          }
          return d;
        })
      );
    }

    this.updateStatus(errors, warnings);
    this.maybeNotify(errors);
  }

  /** Arquivo e linha do seu mod a que o erro se refere, ou null. */
  locate(entry, mods) {
    let fallback = null;
    for (const ref of entry.refs) {
      const root = mods.get(ref.mod.toLowerCase());
      if (!root) continue;
      const full = path.join(root, ...ref.rel.split('/'));
      if (fs.existsSync(full)) {
        return { uri: vscode.Uri.file(full), line: ref.line ? Math.max(0, ref.line - 1) : 0 };
      }
      fallback ??= root;
    }
    if (!fallback) {
      // Sem caminho: o nome do mod aparece no texto? Ex.: "Warning (FS25_Meu_Mod): ..."
      const text = [entry.message, ...entry.stack].join('\n');
      for (const [name, root] of mods) {
        if (new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text)) {
          fallback = root;
          break;
        }
      }
    }
    // Sabemos o mod mas não o arquivo: fica no log, onde está o texto completo.
    return fallback ? { uri: vscode.Uri.file(this.watching), line: entry.line } : null;
  }

  updateStatus(errors, warnings) {
    if (errors + warnings === 0) {
      this.status.hide();
      return;
    }
    this.status.text = `$(error) ${errors}  $(warning) ${warnings}  FS25`;
    this.status.tooltip = `Log do Farming Simulator: ${errors} erro(s) e ${warnings} aviso(s) dos seus mods. Clique para ver.`;
    this.status.backgroundColor = errors ? new vscode.ThemeColor('statusBarItem.errorBackground') : undefined;
    this.status.show();
  }

  async maybeNotify(errors) {
    const before = this.lastErrors;
    this.lastErrors = errors;
    if (before === null || errors <= before) return;
    if (!this.config().get('fs.log.notify', true)) return;
    if (Date.now() - this.lastNotify < 10000) return;
    this.lastNotify = Date.now();
    const n = errors - before;
    const pick = await vscode.window.showWarningMessage(
      `Farming Simulator: ${n} erro${n > 1 ? 's' : ''} novo${n > 1 ? 's' : ''} no log.`,
      'Ver problemas',
      'Abrir log'
    );
    if (pick === 'Ver problemas') vscode.commands.executeCommand('workbench.actions.view.problems');
    if (pick === 'Abrir log') openGameLog(this);
  }

  dispose() {
    this.stop();
    this.diagnostics.dispose();
    this.status.dispose();
  }
}

async function openGameLog(watcher) {
  const file = logFile();
  if (!file || !fs.existsSync(file)) {
    vscode.window.showWarningMessage(
      'log.txt do Farming Simulator 25 não encontrado. Abra o jogo uma vez ou indique a pasta em ianModding.fs.gameFolder.'
    );
    return;
  }
  let doc = await vscode.workspace.openTextDocument(vscode.Uri.file(file));
  if (doc.languageId !== 'log') doc = await vscode.languages.setTextDocumentLanguage(doc, 'log');
  const editor = await vscode.window.showTextDocument(doc, { preview: false });
  const end = new vscode.Position(doc.lineCount - 1, 0);
  editor.selection = new vscode.Selection(end, end);
  editor.revealRange(new vscode.Range(end, end), vscode.TextEditorRevealType.InCenter);
  if (watcher) await watcher.start(true);
}

function registerFsLog(context) {
  const watcher = new FsLogWatcher();
  context.subscriptions.push(
    watcher,
    vscode.commands.registerCommand('ianModding.openGameLog', () => openGameLog(watcher)),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('ianModding.fs.gameFolder')) {
        resetGamePaths();
        watcher.stop();
        watcher.start();
      } else if (e.affectsConfiguration('ianModding.fs.log')) {
        if (!watcher.config().get('fs.log.watch', true)) watcher.stop();
        else if (watcher.watching) watcher.refresh();
        else watcher.start();
      }
    }),
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
      watcher.invalidateMods();
      watcher.watching ? watcher.refresh() : watcher.start();
    })
  );

  // Um mod criado agora (ex.: "Novo mod FS") passa a contar.
  const modDescWatcher = vscode.workspace.createFileSystemWatcher('**/modDesc.xml', false, true, false);
  const onModsChanged = () => {
    watcher.invalidateMods();
    watcher.watching ? watcher.schedule() : watcher.start();
  };
  context.subscriptions.push(modDescWatcher, modDescWatcher.onDidCreate(onModsChanged), modDescWatcher.onDidDelete(onModsChanged));

  watcher.start().catch(() => {});
  return watcher;
}

module.exports = { registerFsLog };
