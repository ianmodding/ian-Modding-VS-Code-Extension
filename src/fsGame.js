const vscode = require('vscode');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

// Onde o Farming Simulator 25 guarda log.txt, game.xml e a pasta mods.
// Ordem: configuração ianModding.fs.gameFolder > Documentos do Windows (registro, pega o OneDrive) > caminhos comuns.

const GAME_DIR = 'FarmingSimulator2025';
let cached;

function windowsDocuments() {
  try {
    const out = execFileSync(
      'reg',
      ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders', '/v', 'Personal'],
      { encoding: 'utf8', windowsHide: true, timeout: 3000 }
    );
    const m = /Personal\s+REG_\w+\s+(.+)/.exec(out);
    if (!m) return null;
    return m[1].trim().replace(/%([^%]+)%/g, (_, name) => process.env[name] ?? `%${name}%`);
  } catch {
    return null;
  }
}

function candidates() {
  const home = os.homedir();
  if (process.platform === 'darwin') return [path.join(home, 'Library', 'Application Support', GAME_DIR)];
  const docs = [];
  if (process.platform === 'win32') {
    const reg = windowsDocuments();
    if (reg) docs.push(reg);
  }
  for (const d of ['OneDrive/Documentos', 'OneDrive/Documents', 'Documents', 'Documentos']) docs.push(path.join(home, d));
  return [...new Set(docs.map((d) => path.join(d, 'My Games', GAME_DIR)))];
}

/** Pasta do jogo (a que tem log.txt / game.xml), ou null. */
function gameFolder() {
  const setting = vscode.workspace.getConfiguration('ianModding').get('fs.gameFolder', '').trim();
  if (setting) return setting;
  if (cached !== undefined) return cached;
  const list = candidates();
  cached =
    list.find((d) => fs.existsSync(path.join(d, 'game.xml')) || fs.existsSync(path.join(d, 'log.txt'))) ??
    list.find((d) => fs.existsSync(d)) ??
    null;
  return cached;
}

/** Pasta mods, respeitando o modsDirectoryOverride do game.xml. */
function modsFolder() {
  const game = gameFolder();
  if (!game) return null;
  try {
    const xml = fs.readFileSync(path.join(game, 'game.xml'), 'utf8');
    const m = /<modsDirectoryOverride\b[^>]*>/.exec(xml);
    if (m && /active\s*=\s*"true"/.test(m[0])) {
      const dir = /directory\s*=\s*"([^"]+)"/.exec(m[0]);
      if (dir) return dir[1];
    }
  } catch {}
  return path.join(game, 'mods');
}

function logFile() {
  const game = gameFolder();
  return game ? path.join(game, 'log.txt') : null;
}

function resetGamePaths() {
  cached = undefined;
}

/** Pastas de mod abertas no VS Code (as que têm modDesc.xml). */
async function workspaceMods() {
  const files = await vscode.workspace.findFiles('**/modDesc.xml', '**/{node_modules,.git}/**', 200);
  return files.map((f) => path.dirname(f.fsPath)).sort();
}

module.exports = { gameFolder, modsFolder, logFile, resetGamePaths, workspaceMods };
