const vscode = require('vscode');
const fs = require('fs');
const path = require('path');
const { findModRoot, listModFiles } = require('./fsCompletion');
const { readTranslations } = require('./fsHover');

// Ações rápidas (💡 / Ctrl+.) para os problemas que a validação encontra (fsValidate.js).

const SOURCE = 'Ian Modding';
const INSERT = 'ianModding.insertSnippet';
const PICK_FILE = 'ianModding.pickModFile';

const guessOf = (d) => /Você quis dizer "([^"]+)"/.exec(d.message)?.[1] ?? null;
const quoted = (d) => /"([^"]+)"/.exec(d.message)?.[1] ?? null;

function escapeXml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function escapeSnippet(s) {
  return s.replace(/[$}\\]/g, '\\$&');
}

/** Unidade de recuo do arquivo (tab ou N espaços). */
function indentUnit(text) {
  if (/^\t+</m.test(text)) return '\t';
  const sizes = [...text.matchAll(/^( +)</gm)].map((m) => m[1].length).filter((n) => n > 0);
  const min = sizes.length ? Math.min(...sizes) : 4;
  return ' '.repeat(Math.min(Math.max(min, 2), 8));
}

const indentAt = (doc, line) => /^\s*/.exec(doc.lineAt(line).text)[0];

/** Posição do "</tag>" que fecha a tag aberta em openOffset. */
function closingOf(text, name, openOffset) {
  const re = new RegExp(`<(/?)${name}\\b(?:[^>"']|"[^"]*"|'[^']*')*?(/?)>`, 'g');
  re.lastIndex = openOffset;
  let depth = 0;
  let m;
  while ((m = re.exec(text))) {
    if (m[2]) {
      if (depth === 0) return null; // <tag/> sem filhos
      continue;
    }
    depth += m[1] ? -1 : 1;
    if (depth === 0) return m.index;
  }
  return null;
}

/** Linha nova antes do "</tag>": devolve { position, indent } para inserir como filho. */
function beforeClose(doc, closeOffset) {
  const pos = doc.positionAt(closeOffset);
  const lineText = doc.lineAt(pos.line).text;
  const unit = indentUnit(doc.getText());
  const closeIndent = indentAt(doc, pos.line);
  if (lineText.slice(0, pos.character).trim() === '') {
    // "</tag>" sozinho na linha: entra uma linha acima, com um recuo a mais.
    return { position: new vscode.Position(pos.line, 0), indent: closeIndent + unit, prefix: '', suffix: '\n' };
  }
  return { position: pos, indent: closeIndent + unit, prefix: '\n', suffix: '\n' + closeIndent };
}

function snippetAction(title, diag, uri, position, snippet, preferred = false) {
  const a = new vscode.CodeAction(title, vscode.CodeActionKind.QuickFix);
  a.diagnostics = [diag];
  a.isPreferred = preferred;
  a.command = { title, command: INSERT, arguments: [uri, position, snippet] };
  return a;
}

function replaceAction(title, diag, doc, range, text, preferred = true) {
  const a = new vscode.CodeAction(title, vscode.CodeActionKind.QuickFix);
  a.diagnostics = [diag];
  a.isPreferred = preferred;
  a.edit = new vscode.WorkspaceEdit();
  a.edit.replace(doc.uri, range, text);
  return a;
}

// ---------- Nó sem i3dMapping ----------

function mappingFixes(doc, diag) {
  const actions = [];
  const id = quoted(diag);
  const guess = guessOf(diag);
  if (guess) actions.push(replaceAction(`Trocar para "${guess}"`, diag, doc, diag.range, guess));

  const text = doc.getText();
  const unit = indentUnit(text);
  const block = /<i3dMappings\b[^>]*>/.exec(text);
  const mapping = (indent) => `${indent}<i3dMapping id="${escapeSnippet(id)}" node="\${1:0>0}"/>`;

  if (block) {
    const close = closingOf(text, 'i3dMappings', block.index);
    if (close != null) {
      const at = beforeClose(doc, close);
      actions.push(snippetAction(`Criar <i3dMapping id="${id}">`, diag, doc.uri, at.position, at.prefix + mapping(at.indent) + at.suffix, !guess));
    }
  } else {
    // Sem <i3dMappings>: cria o bloco antes do fechamento da raiz.
    const root = /<([A-Za-z_][\w.:-]*)\b/.exec(text.replace(/<\?[\s\S]*?\?>|<!--[\s\S]*?-->/g, (s) => ' '.repeat(s.length)));
    const close = root ? text.lastIndexOf(`</${root[1]}>`) : -1;
    if (close !== -1) {
      const at = beforeClose(doc, close);
      const snippet = `${at.prefix}${at.indent}<i3dMappings>\n${mapping(at.indent + unit)}\n${at.indent}</i3dMappings>${at.suffix}`;
      actions.push(snippetAction(`Criar <i3dMappings> com "${id}"`, diag, doc.uri, at.position, snippet, !guess));
    }
  }
  return actions;
}

function duplicateMappingFix(doc, diag) {
  const text = doc.getText();
  const at = doc.offsetAt(diag.range.start);
  const start = text.lastIndexOf('<i3dMapping', at);
  if (start === -1) return [];
  const tag = /<i3dMapping\b(?:[^>"']|"[^"]*"|'[^']*')*>/y;
  tag.lastIndex = start;
  const m = tag.exec(text);
  if (!m) return [];
  const end = start + m[0].length;
  const startPos = doc.positionAt(start);
  const endPos = doc.positionAt(end);
  // Apaga a linha inteira quando a tag está sozinha nela.
  const line = doc.lineAt(startPos.line);
  const alone = startPos.line === endPos.line && line.text.trim() === text.slice(start, end).trim();
  const range = alone ? line.rangeIncludingLineBreak : new vscode.Range(startPos, endPos);
  return [replaceAction('Apagar este <i3dMapping> repetido', diag, doc, range, '', true)];
}

// ---------- Arquivo que não existe ----------

function distance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}

async function fileFixes(doc, diag) {
  const root = await findModRoot(doc.uri);
  if (!root) return [];
  const value = doc.getText(diag.range);
  if (/^\$/.test(value)) return [];
  const ext = path.extname(value).toLowerCase();
  const exts = ext === '.png' || ext === '.dds' ? ['.png', '.dds'] : [ext];
  const files = (await listModFiles(root)).filter((f) => exts.includes(path.extname(f).toLowerCase()));

  const actions = [];
  const scored = files
    .map((f) => ({ f, d: Math.min(distance(value.toLowerCase(), f.toLowerCase()), distance(path.basename(value).toLowerCase(), path.basename(f).toLowerCase()) + 1) }))
    .sort((a, b) => a.d - b.d);
  const best = scored[0];
  if (best && best.d <= Math.max(3, Math.floor(value.length / 5))) {
    actions.push(replaceAction(`Trocar para ${best.f}`, diag, doc, diag.range, best.f));
  }
  if (files.length) {
    const a = new vscode.CodeAction(`Escolher arquivo ${exts.join('/')} do mod…`, vscode.CodeActionKind.QuickFix);
    a.diagnostics = [diag];
    a.command = { title: a.title, command: PICK_FILE, arguments: [doc.uri, diag.range, files, value] };
    actions.push(a);
  }
  return actions;
}

// ---------- Traduções ----------

function requiredLangs() {
  return vscode.workspace.getConfiguration('ianModding').get('fs.requiredLanguages', ['en', 'br']);
}

/**
 * Edição que cria/complete a tradução `key` nos idiomas `langs`.
 * modDesc com filenamePrefix -> arquivos translation_<lang>.xml; senão -> <text name> dentro do <l10n> do modDesc.
 * Devolve { title, run } ou null.
 */
function translationFix(root, key, langs, fallbackRaw) {
  const fallbackText = escapeXml(fallbackRaw);
  const descFile = path.join(root, 'modDesc.xml');
  const descUri = vscode.Uri.file(descFile);
  const open = vscode.workspace.textDocuments.find((d) => d.uri.fsPath.toLowerCase() === descFile.toLowerCase());
  const desc = open ? open.getText() : fs.existsSync(descFile) ? fs.readFileSync(descFile, 'utf8') : null;
  if (desc == null) return null;
  const prefix = /<l10n\b[^>]*\bfilenamePrefix\s*=\s*"([^"]+)"/.exec(desc);
  const keyRe = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  if (prefix) {
    return async () => {
      const edit = new vscode.WorkspaceEdit();
      let firstUri = null;
      for (const lang of langs) {
        const uri = vscode.Uri.file(path.join(root, `${prefix[1]}_${lang}.xml`));
        firstUri ??= uri;
        const line = `<e k="${key}" v="${fallbackText}"/>`;
        let doc = null;
        try {
          doc = await vscode.workspace.openTextDocument(uri);
        } catch {}
        if (!doc) {
          edit.createFile(uri, { ignoreIfExists: true });
          edit.insert(uri, new vscode.Position(0, 0), `<?xml version="1.0" encoding="utf-8" standalone="no"?>\n<l10n>\n    <elements>\n        ${line}\n    </elements>\n</l10n>\n`);
          continue;
        }
        const t = doc.getText();
        const exists = new RegExp(`<e\\s+[^>]*\\bk\\s*=\\s*"${keyRe}"`).test(t);
        if (exists) continue;
        const close = t.lastIndexOf('</elements>') !== -1 ? t.lastIndexOf('</elements>') : t.lastIndexOf('</texts>');
        if (close === -1) continue;
        const at = beforeClose(doc, close);
        const entry = /<texts>/.test(t) ? `<text name="${key}" text="${fallbackText}"/>` : line;
        edit.insert(uri, at.position, at.prefix + at.indent + entry + at.suffix);
      }
      await vscode.workspace.applyEdit(edit);
      if (firstUri) {
        const d = await vscode.workspace.openTextDocument(firstUri);
        const m = new RegExp(`\\bk\\s*=\\s*"${keyRe}"[^>]*?\\bv\\s*=\\s*"`).exec(d.getText());
        const at = m ? d.positionAt(m.index + m[0].length) : undefined;
        await vscode.window.showTextDocument(d, { selection: at ? new vscode.Range(at, at) : undefined });
      }
    };
  }

  return async () => {
    const doc = await vscode.workspace.openTextDocument(descUri);
    const text = doc.getText();
    const unit = indentUnit(text);
    const existing = new RegExp(`<text\\s+[^>]*\\bname\\s*=\\s*"${keyRe}"[^>]*>`).exec(text);
    const langLines = (indent, list = langs) => list.map((l, i) => `${indent}<${l}>\${${i + 1}:${escapeSnippet(fallbackText)}}</${l}>`).join('\n');

    let position;
    let snippet;
    if (existing) {
      const close = closingOf(text, 'text', existing.index);
      if (close == null) return;
      const inner = text.slice(existing.index, close);
      const absent = langs.filter((l) => !new RegExp(`<${l}>`).test(inner));
      if (!absent.length) {
        // As tags já existem (vazias): só leva o cursor até a primeira.
        const empty = new RegExp(`<(?:${langs.join('|')})>(?=\\s*</)`).exec(inner);
        const at = doc.positionAt(existing.index + (empty ? empty.index + empty[0].length : 0));
        await vscode.window.showTextDocument(doc, { selection: new vscode.Range(at, at) });
        return;
      }
      const at = beforeClose(doc, close);
      position = at.position;
      snippet = at.prefix + langLines(at.indent, absent) + at.suffix;
    } else {
      const textBlock = (indent) => `${indent}<text name="${key}">\n${langLines(indent + unit)}\n${indent}</text>`;
      const l10n = /<l10n\b[^>]*>/.exec(text);
      if (l10n && !/\/>$/.test(l10n[0])) {
        const close = closingOf(text, 'l10n', l10n.index);
        if (close == null) return;
        const at = beforeClose(doc, close);
        position = at.position;
        snippet = at.prefix + textBlock(at.indent) + at.suffix;
      } else {
        const close = text.lastIndexOf('</modDesc>');
        if (close === -1) return;
        const at = beforeClose(doc, close);
        position = at.position;
        snippet = `${at.prefix}${at.indent}<l10n>\n${textBlock(at.indent + unit)}\n${at.indent}</l10n>${at.suffix}`;
      }
    }
    await insertSnippet(descUri, position, snippet);
  };
}

function translationFixes(doc, diag, root) {
  const raw = doc.getText(diag.range);
  const key = raw.replace(/^\$l10n_/, '');
  const actions = [];

  if (diag.code === 'traducao-nome') {
    const guess = guessOf(diag);
    if (guess) actions.push(replaceAction(`Trocar para $l10n_${guess}`, diag, doc, diag.range, `$l10n_${guess}`));
  }

  let langs = requiredLangs();
  let fallback = '';
  if (diag.code === 'traducao-faltando') {
    const entries = readTranslations(root).get(key) ?? [];
    langs = langs.filter((l) => !entries.some((e) => e.lang === l && e.text));
    fallback = (entries.find((e) => e.lang === 'en') ?? entries[0])?.text ?? '';
  }
  const run = translationFix(root, key, langs, fallback);
  if (run) {
    const title = diag.code === 'traducao-faltando' ? `Adicionar tradução em ${langs.join(', ')}` : `Criar tradução "${key}" (${langs.join(', ')})`;
    const a = new vscode.CodeAction(title, vscode.CodeActionKind.QuickFix);
    a.diagnostics = [diag];
    a.isPreferred = diag.code !== 'traducao-nome';
    a.command = { title, command: 'ianModding.runFix', arguments: [run] };
    actions.push(a);
  }
  return actions;
}

// ---------- Idioma faltando em <title>, <description>, <name> ----------

function languageFixes(doc, diag) {
  const text = doc.getText();
  const nameStart = doc.offsetAt(diag.range.start);
  const name = doc.getText(diag.range);
  const close = closingOf(text, name, nameStart - 1);
  if (close == null) return [];
  const inner = text.slice(text.indexOf('>', nameStart) + 1, close);

  const missing = requiredLangs().filter((l) => !new RegExp(`<${l}>`).test(inner));
  if (!missing.length) return [];
  // Copia o texto em inglês (ou o primeiro) para facilitar traduzir.
  const src = /<en>([\s\S]*?)<\/en>/.exec(inner) ?? /<([a-z]{2})>([\s\S]*?)<\/\1>/.exec(inner);
  let base = src ? (src.length === 3 ? src[2] : src[1]) : '';
  const cdata = /^\s*<!\[CDATA\[/.test(base) || name === 'description';
  base = base.replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '').trim();
  const multi = base.includes('\n');
  if (multi) base = '';
  const wrap = (l, i) =>
    cdata ? `<${l}><![CDATA[\${${i + 1}:${escapeSnippet(base)}}]]></${l}>` : `<${l}>\${${i + 1}:${escapeSnippet(base)}}</${l}>`;

  const at = beforeClose(doc, close);
  const snippet = at.prefix + missing.map((l, i) => at.indent + wrap(l, i)).join('\n') + at.suffix;
  return [snippetAction(`Adicionar ${missing.map((l) => `<${l}>`).join(' ')}`, diag, doc.uri, at.position, snippet, true)];
}

// ---------- Tag faltando no modDesc ----------

function modDescFixes(doc, diag) {
  const tag = /<(\w+)>/.exec(diag.message)?.[1];
  if (!tag) return [];
  const text = doc.getText();
  const open = /<modDesc\b(?:[^>"']|"[^"]*"|'[^']*')*>/.exec(text);
  if (!open) return [];
  const unit = indentUnit(text);
  const indent = indentAt(doc, doc.positionAt(open.index).line) + unit;
  const author = vscode.workspace.getConfiguration('ianModding').get('fs.author', 'ian');
  const langs = requiredLangs();
  const langBlock = (cdata) =>
    langs.map((l, i) => `${indent}${unit}<${l}>${cdata ? '<![CDATA[' : ''}\${${i + 1}}${cdata ? ']]>' : ''}</${l}>`).join('\n');
  const bodies = {
    author: `${indent}<author>\${1:${escapeSnippet(author)}}</author>`,
    version: `${indent}<version>\${1:1.0.0.0}</version>`,
    title: `${indent}<title>\n${langBlock(false)}\n${indent}</title>`,
    description: `${indent}<description>\n${langBlock(true)}\n${indent}</description>`,
    iconFilename: `${indent}<iconFilename>\${1:icon.dds}</iconFilename>`,
    multiplayer: `${indent}<multiplayer supported="\${1|true,false|}"/>`
  };
  if (!bodies[tag]) return [];
  // Entra depois da tag que vem antes dela na ordem normal do modDesc; se não houver, logo depois do <modDesc ...>.
  const order = ['author', 'version', 'title', 'description', 'iconFilename', 'multiplayer'];
  let after = open.index + open[0].length;
  for (const prev of order.slice(0, order.indexOf(tag)).reverse()) {
    const m = new RegExp(`<${prev}\\b(?:[^>"']|"[^"]*"|'[^']*')*?(/?)>`).exec(text);
    if (!m) continue;
    if (m[1]) after = m.index + m[0].length;
    else {
      const close = closingOf(text, prev, m.index);
      if (close == null) continue;
      after = close + `</${prev}>`.length;
    }
    break;
  }
  const position = doc.positionAt(after);
  return [snippetAction(`Adicionar <${tag}>`, diag, doc.uri, position, '\n' + bodies[tag], true)];
}

// ---------- Provider e comandos ----------

class FsQuickFixProvider {
  async provideCodeActions(doc, _range, context) {
    const actions = [];
    const root = (await findModRoot(doc.uri))?.fsPath ?? null;
    for (const diag of context.diagnostics) {
      if (diag.source !== SOURCE) continue;
      switch (diag.code) {
        case 'no-sem-mapping':
          actions.push(...mappingFixes(doc, diag));
          break;
        case 'mapping-duplicado':
          actions.push(...duplicateMappingFix(doc, diag));
          break;
        case 'arquivo-faltando':
          actions.push(...(await fileFixes(doc, diag)));
          break;
        case 'traducao-nome':
        case 'traducao-faltando':
        case 'traducao-jogo':
          if (root) actions.push(...translationFixes(doc, diag, root));
          break;
        case 'idioma-faltando':
          actions.push(...languageFixes(doc, diag));
          break;
        case 'moddesc-falta':
          actions.push(...modDescFixes(doc, diag));
          break;
      }
    }
    return actions;
  }
}

async function insertSnippet(uri, position, snippet) {
  const doc = await vscode.workspace.openTextDocument(uri);
  const editor = await vscode.window.showTextDocument(doc);
  await editor.insertSnippet(new vscode.SnippetString(snippet), position, { undoStopBefore: true, undoStopAfter: true, keepWhitespace: true });
}

function registerFsQuickFix(context) {
  context.subscriptions.push(
    vscode.languages.registerCodeActionsProvider({ language: 'xml', scheme: 'file' }, new FsQuickFixProvider(), {
      providedCodeActionKinds: [vscode.CodeActionKind.QuickFix]
    }),
    vscode.commands.registerCommand(INSERT, insertSnippet),
    vscode.commands.registerCommand('ianModding.runFix', (run) => run()),
    vscode.commands.registerCommand(PICK_FILE, async (uri, range, files, current) => {
      const picked = await vscode.window.showQuickPick(
        files
          .map((f) => ({ label: f, d: distance(current.toLowerCase(), f.toLowerCase()) }))
          .sort((a, b) => a.d - b.d),
        { placeHolder: `Trocar ${current} por…` }
      );
      if (!picked) return;
      const edit = new vscode.WorkspaceEdit();
      edit.replace(uri, range, picked.label);
      await vscode.workspace.applyEdit(edit);
    })
  );
}

module.exports = { registerFsQuickFix };
