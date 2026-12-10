const vscode = require('vscode');
const { BRAND_COLORS, LINKS } = require('./brand');

// Painel lateral do Ian Modding: links, paleta e atalhos.
class IanModdingTreeProvider {
  getTreeItem(element) {
    return element;
  }

  getChildren(element) {
    if (!element) {
      return [
        section('Farming Simulator', 'tools', 'fs'),
        section('Links', 'link', 'links'),
        section('Paleta da marca', 'symbol-color', 'colors'),
        section('Atalhos', 'zap', 'actions')
      ];
    }

    switch (element.id) {
      case 'fs':
        return [
          leaf('Novo mod FS', 'new-folder', { command: 'ianModding.newFsMod', title: 'Novo mod FS' }),
          leaf('Empacotar mod (.zip)', 'package', { command: 'ianModding.packMod', title: 'Empacotar mod' }, undefined, 'Zipa o mod e salva na pasta mods do jogo'),
          leaf('Abrir log do jogo', 'output', { command: 'ianModding.openGameLog', title: 'Abrir log do jogo' }, undefined, 'log.txt do Farming Simulator 25'),
          leaf('Abrir pasta mods', 'folder-opened', { command: 'ianModding.openModsFolder', title: 'Abrir pasta mods' })
        ];
      case 'links':
        return LINKS.map((l) =>
          leaf(l.label, l.icon, { command: 'ianModding.openLink', title: 'Abrir', arguments: [l.url] }, l.url)
        );
      case 'colors':
        return BRAND_COLORS.map((c) =>
          leaf(c.label, 'circle-filled', { command: 'ianModding.copyColor', title: 'Copiar', arguments: [c.hex, c.label] }, c.hex, c.detail)
        );
      case 'actions':
        return [
          leaf('Trocar tema', 'color-mode', { command: 'ianModding.selectTheme', title: 'Trocar tema' }),
          leaf('Usar ícones Ian Modding', 'file-media', {
            command: 'workbench.action.selectIconTheme',
            title: 'Selecionar tema de ícones'
          })
        ];
      default:
        return [];
    }
  }
}

function section(label, icon, id) {
  const item = new vscode.TreeItem(label, vscode.TreeItemCollapsibleState.Expanded);
  item.id = id;
  item.iconPath = new vscode.ThemeIcon(icon);
  return item;
}

function leaf(label, icon, command, description, tooltip) {
  const item = new vscode.TreeItem(label, vscode.TreeItemCollapsibleState.None);
  item.iconPath = new vscode.ThemeIcon(icon);
  item.command = command;
  item.description = description;
  item.tooltip = tooltip ?? description;
  return item;
}

module.exports = { IanModdingTreeProvider };
