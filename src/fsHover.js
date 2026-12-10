const vscode = require('vscode');
const fs = require('fs');
const path = require('path');
const { ROOTS, LANGS, MAIN_LANGS } = require('./fsSchema');
const { getContext, resolve, findModRoot } = require('./fsCompletion');

// Explicação ao passar o mouse e Ctrl+clique nos XMLs de Farming Simulator.
//   tag / atributo      -> o que é, onde está, o que aceita (vem do fsSchema)
//   $l10n_nome          -> as traduções (modDesc ou arquivos de tradução); Ctrl+clique vai até elas
//   nome de nó          -> caminho no i3d (<i3dMapping>); Ctrl+clique vai até o mapeamento
//   caminho de arquivo  -> se existe na pasta do mod; Ctrl+clique abre

const FILE_EXT = /\.(xml|i3d|dds|png|lua|ogg|wav|gdm|grle|shapes|obj|txt)$/i;
const LANG_NAMES = new Map(LANGS);
const NODE_ATTR = /(^node$|Node$)/;

// ---------- O que está debaixo do cursor ----------

/**
 * @returns {{kind:'tag', path:string[], name:string, range} |
 *           {kind:'attr', tag:string, stack:string[], name:string, range} |
 *           {kind:'value', tag:string, stack:string[], attr:string, value:string, range} |
 *           {kind:'text', stack:string[], value:string, range} | null}
 */
function analyze(doc, pos) {
  const offset = doc.offsetAt(pos);
  const text = doc.getText();
  const before = text.slice(0, offset);
  const ctx = getContext(before);

  if (ctx.kind === 'value') {
    const after = /^[^"\n]*/.exec(text.slice(offset))[0];
    if (text[offset + after.length] !== '"') return null;
    const start = offset - ctx.typed.length;
    return {
      kind: 'value',
      tag: ctx.tag,
      stack: ctx.stack,
      attr: ctx.attr,
      value: ctx.typed + after,
      range: new vscode.Range(doc.positionAt(start), doc.positionAt(offset + after.length))
    };
  }

  const word = doc.getWordRangeAtPosition(pos, /[A-Za-z_][\w.:-]*/);

  if (ctx.kind === 'attr' && word) {
    const name = doc.getText(word);
    if (!/^\s*=/.test(text.slice(doc.offsetAt(word.end)))) return null;
    return { kind: 'attr', tag: ctx.tag, stack: ctx.stack, name, range: word };
  }

  if ((ctx.kind === 'element' || ctx.kind === 'close') && ctx.typedFrom != null && word) {
    const name = doc.getText(word);
    const closing = text[doc.offsetAt(word.start) - 1] === '/';
    const stack = closing ? ctx.stack.slice(0, ctx.stack.lastIndexOf(name)) : ctx.stack;
    return { kind: 'tag', path: [...stack, name], name, range: word };
  }

  if (ctx.kind === 'element' && ctx.typedFrom == null) {
    // Texto entre tags: pega o "pedaço" sem espaços debaixo do cursor.
    const line = doc.lineAt(pos.line).text;
    for (const m of line.matchAll(/[^\s<>"']+/g)) {
      if (pos.character >= m.index && pos.character <= m.index + m[0].length) {
        return {
          kind: 'text',
          stack: ctx.stack,
          value: m[0],
          range: new vscode.Range(pos.line, m.index, pos.line, m.index + m[0].length)
        };
      }
    }
  }
  return null;
}

// ---------- Dados do mod ----------

function readText(file) {
  // Arquivo aberto no editor: usa o texto de lá (pode ter mudança ainda não salva).
  const open = vscode.workspace.textDocuments.find((d) => d.uri.scheme === 'file' && path.resolve(d.uri.fsPath).toLowerCase() === path.resolve(file).toLowerCase());
  if (open) return open.getText().replace(/^\uFEFF/, '');
  try {
    return fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
  } catch {
    return null;
  }
}

function lineOf(text, index) {
  let n = 0;
  for (let i = 0; i < index; i++) if (text.charCodeAt(i) === 10) n++;
  return n;
}

function decode(s) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();
}

/** Traduções do mod: nome -> [{ lang, text, file, line }]. Lê o <l10n> do modDesc e os arquivos de filenamePrefix. */
function readTranslations(root) {
  const out = new Map();
  const add = (name, lang, value, file, line) => {
    if (!out.has(name)) out.set(name, []);
    out.get(name).push({ lang, text: decode(value), file, line });
  };

  const descFile = path.join(root, 'modDesc.xml');
  const desc = readText(descFile);
  if (!desc) return out;

  for (const t of desc.matchAll(/<text\s+[^>]*\bname\s*=\s*"([^"]+)"[^>]*>([\s\S]*?)<\/text>/g)) {
    const line = lineOf(desc, t.index);
    for (const l of t[2].matchAll(/<([a-z]{2})>([\s\S]*?)<\/\1>/g)) add(t[1], l[1], l[2], descFile, line);
  }

  const prefix = /<l10n\b[^>]*\bfilenamePrefix\s*=\s*"([^"]+)"/.exec(desc);
  if (prefix) {
    for (const [lang] of LANGS) {
      const file = path.join(root, `${prefix[1]}_${lang}.xml`);
      const xml = readText(file);
      if (!xml) continue;
      // FS25: <e k="nome" v="texto"/>   FS22: <text name="nome" text="texto"/>
      for (const e of xml.matchAll(/<e\s+[^>]*?\bk\s*=\s*"([^"]+)"[^>]*?\bv\s*=\s*"([^"]*)"/g)) add(e[1], lang, e[2], file, lineOf(xml, e.index));
      for (const e of xml.matchAll(/<text\s+[^>]*?\bname\s*=\s*"([^"]+)"[^>]*?\btext\s*=\s*"([^"]*)"/g)) add(e[1], lang, e[2], file, lineOf(xml, e.index));
    }
  }
  return out;
}

/** <i3dMapping id="x" node="0>1|2"/> do documento: id -> { node, line }. */
function readMappings(doc) {
  const text = doc.getText();
  const out = new Map();
  for (const m of text.matchAll(/<i3dMapping\b(?:[^>"']|"[^"]*"|'[^']*')*>/g)) {
    const id = /\bid\s*=\s*"([^"]+)"/.exec(m[0]);
    const node = /\bnode\s*=\s*"([^"]*)"/.exec(m[0]);
    if (id) out.set(id[1], { node: node ? node[1] : '', line: doc.positionAt(m.index).line });
  }
  return out;
}

/** Caminho do arquivo no disco, seguindo as regras do FS. { file, base } ou { base: 'jogo' }. */
function resolveFile(value, docUri, root) {
  const v = value.trim().replace(/\\/g, '/');
  if (/^(\$data|data\/|\$dataS|dataS\/)/i.test(v)) return { base: 'jogo' };
  let candidates;
  if (/^\$mapdir\$\//i.test(v)) candidates = [path.join(root, v.slice(9))];
  else if (/^\$moddir\$/i.test(v)) {
    const rest = v.slice(8);
    const slash = rest.indexOf('/');
    if (slash === -1) return null;
    candidates = [path.join(path.dirname(root), rest.slice(0, slash), rest.slice(slash + 1))];
  } else {
    candidates = [path.join(root, v), path.join(path.dirname(docUri.fsPath), v)];
  }
  // O jogo troca .png por .dds sozinho (e vice-versa): os dois valem.
  if (/\.(png|dds)$/i.test(v)) candidates = candidates.flatMap((c) => [c, c.replace(/\.(png|dds)$/i, (e) => (e.toLowerCase() === '.png' ? '.dds' : '.png'))]);
  const file = candidates.find((c) => fs.existsSync(c) && fs.statSync(c).isFile());
  return { file: file ?? null, tried: candidates[0] };
}

function l10nName(value) {
  const m = /^\$l10n_([\w.-]+)$/.exec(value.trim());
  return m ? m[1] : null;
}

// ---------- Textos do hover ----------

function list(names, max = 14) {
  const shown = names.slice(0, max).map((n) => `\`${n}\``).join(' ');
  return names.length > max ? `${shown} … (+${names.length - max})` : shown;
}

function attrKind(spec) {
  if (spec.node) return 'Nome de um nó dos `<i3dMapping>` deste arquivo.';
  if (spec.file) return `Arquivo \`${spec.file}\` da pasta do mod.`;
  if (spec.mapFile) return '`$mapdir$/...` (do mapa), `$moddir$Mod/...` (de outro mod) ou `data/...` (do jogo).';
  if (spec.dependency) return 'Um dos mods das `<dependencies>` do modDesc.';
  if (spec.uniqueId) return 'Id único (o autocompletar gera um novo).';
  if (spec.nextId) return `Número do \`<${spec.nextId}>\` (o autocompletar sugere o próximo livre).`;
  return null;
}

function tagHover(info) {
  const md = new vscode.MarkdownString();
  const def = resolve(info.path);
  if (!def) return null;
  if (def.isLang) {
    md.appendMarkdown(`**\`<${info.name}>\`** · ${LANG_NAMES.get(info.name) ?? 'idioma'}\n\n`);
    md.appendMarkdown(`Texto neste idioma de \`<${info.path[info.path.length - 2]}>\`.`);
    return md;
  }
  md.appendMarkdown(`**\`<${info.name}>\`**${def.doc ? ` · ${def.doc}` : ''}\n\n`);
  md.appendMarkdown(`${info.path.map((p) => `\`${p}\``).join(' › ')}\n\n`);
  if (def.langs) md.appendMarkdown(`Filhos: um por idioma (${list(MAIN_LANGS)} …)${def.langs === 'cdata' ? ', com o texto em `<![CDATA[ ]]>`' : ''}.\n\n`);
  else if (def.children) md.appendMarkdown(`Filhos: ${list(Object.keys(def.children))}\n\n`);
  if (def.attrs) {
    const attrs = Object.keys(def.attrs).filter((a) => !a.startsWith('xmlns') && !a.startsWith('xsi'));
    if (attrs.length) {
      md.appendMarkdown(`Atributos: ${list(attrs)}`);
      if (def.required?.length) md.appendMarkdown(` · obrigatórios: ${list(def.required)}`);
      md.appendMarkdown('\n\n');
    }
  }
  if (def.textFile) md.appendMarkdown(`Conteúdo: arquivo \`${def.textFile}\` da pasta do mod.\n\n`);
  if (def.empty) md.appendMarkdown('Tag sem conteúdo: `<' + info.name + ' ... />`');
  return md;
}

function attrHover(info) {
  const def = resolve([...info.stack, info.tag]);
  const spec = def?.attrs?.[info.name];
  if (!spec) return null;
  const md = new vscode.MarkdownString();
  md.appendMarkdown(`**\`${info.name}\`** em \`<${info.tag}>\`${def.required?.includes(info.name) ? ' · obrigatório' : ''}\n\n`);
  if (spec.doc) md.appendMarkdown(`${spec.doc}\n\n`);
  const kind = attrKind(spec);
  if (kind) md.appendMarkdown(`${kind}\n\n`);
  if (spec.values?.length) md.appendMarkdown(`Valores: ${list(spec.values)}`);
  return md;
}

function translationsMd(name, entries) {
  const md = new vscode.MarkdownString();
  md.appendMarkdown(`**\`$l10n_${name}\`**\n\n`);
  const order = (l) => {
    const i = MAIN_LANGS.indexOf(l);
    return i === -1 ? 99 : i;
  };
  const sorted = [...entries].sort((a, b) => order(a.lang) - order(b.lang));
  md.appendMarkdown('| | |\n|---|---|\n');
  for (const e of sorted.slice(0, 8)) {
    const t = e.text.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');
    md.appendMarkdown(`| \`${e.lang}\` | ${t.length > 120 ? t.slice(0, 117) + '…' : t || '*(vazio)*'} |\n`);
  }
  if (sorted.length > 8) md.appendMarkdown(`\n+${sorted.length - 8} idiomas`);
  const missing = MAIN_LANGS.filter((l) => !entries.some((e) => e.lang === l));
  if (missing.length) md.appendMarkdown(`\n\nFalta: ${list(missing)}`);
  return md;
}

async function valueHover(doc, info) {
  const value = info.value.trim();
  if (!value) return null;
  const root = (await findModRoot(doc.uri))?.fsPath ?? null;

  // Texto traduzido
  const key = l10nName(value) ?? (info.kind === 'value' ? value : null);
  if (root && key) {
    const entries = readTranslations(root).get(key);
    if (entries) return translationsMd(key, entries);
    if (l10nName(value)) {
      return new vscode.MarkdownString(`**\`${value}\`**\n\nNão está nas traduções deste mod: é um texto do jogo base ou falta criar.`);
    }
  }

  // Nó do i3d
  if (info.kind === 'value' && (NODE_ATTR.test(info.attr) || resolve([...info.stack, info.tag])?.attrs?.[info.attr]?.node)) {
    const map = readMappings(doc).get(value);
    if (map) return new vscode.MarkdownString(`Nó **\`${value}\`** → \`${map.node}\` no i3d`);
    if (/^[A-Za-z_]\w*$/.test(value) && info.tag !== 'i3dMapping') {
      return new vscode.MarkdownString(`⚠ **\`${value}\`** não está nos \`<i3dMapping>\` deste arquivo.`);
    }
  }

  // Arquivo
  if (root && FILE_EXT.test(value)) {
    const r = resolveFile(value, doc.uri, root);
    if (!r) return null;
    if (r.base === 'jogo') return new vscode.MarkdownString(`Arquivo do jogo base: \`${value}\``);
    if (r.file) {
      const kb = Math.max(1, Math.round(fs.statSync(r.file).size / 1024));
      return new vscode.MarkdownString(`✓ \`${path.relative(path.dirname(root), r.file).replace(/\\/g, '/')}\` · ${kb} KB\n\nCtrl+clique para abrir`);
    }
    return new vscode.MarkdownString(`⚠ Arquivo não encontrado: \`${path.relative(path.dirname(root), r.tried).replace(/\\/g, '/')}\``);
  }
  return null;
}

// ---------- Providers ----------

function isFsDoc(doc) {
  const m = /<([A-Za-z_][\w.:-]*)/.exec(doc.getText().replace(/<\?[\s\S]*?\?>|<!--[\s\S]*?-->/g, ''));
  return !!(m && ROOTS[m[1]]) || path.basename(doc.uri.fsPath).toLowerCase() === 'moddesc.xml';
}

class FsHoverProvider {
  async provideHover(doc, pos) {
    const info = analyze(doc, pos);
    if (!info) return null;
    let md = null;
    if (info.kind === 'tag') md = isFsDoc(doc) ? tagHover(info) : null;
    else if (info.kind === 'attr') md = isFsDoc(doc) ? attrHover(info) : null;
    else md = await valueHover(doc, info);
    return md ? new vscode.Hover(md, info.range) : null;
  }
}

class FsDefinitionProvider {
  async provideDefinition(doc, pos) {
    const info = analyze(doc, pos);
    if (!info || (info.kind !== 'value' && info.kind !== 'text')) return null;
    const value = info.value.trim();
    const link = (file, line, origin = info.range) => [
      { originSelectionRange: origin, targetUri: vscode.Uri.file(file), targetRange: new vscode.Range(line, 0, line, 0) }
    ];
    const root = (await findModRoot(doc.uri))?.fsPath ?? null;

    const key = l10nName(value) ?? (info.kind === 'value' ? value : null);
    if (root && key) {
      const entries = readTranslations(root).get(key);
      if (entries) {
        const best = entries.find((e) => e.lang === 'br') ?? entries.find((e) => e.lang === 'en') ?? entries[0];
        return link(best.file, best.line);
      }
    }

    if (info.kind === 'value' && info.tag !== 'i3dMapping') {
      const map = readMappings(doc).get(value);
      if (map) return link(doc.uri.fsPath, map.line);
    }

    if (root && FILE_EXT.test(value)) {
      const r = resolveFile(value, doc.uri, root);
      if (r?.file) return link(r.file, 0);
    }
    return null;
  }
}

function registerFsHover(context) {
  const selector = { language: 'xml', scheme: 'file' };
  context.subscriptions.push(
    vscode.languages.registerHoverProvider(selector, new FsHoverProvider()),
    vscode.languages.registerDefinitionProvider(selector, new FsDefinitionProvider())
  );
}

module.exports = { registerFsHover, readTranslations, resolveFile, isFsDoc, l10nName, FILE_EXT, NODE_ATTR };
