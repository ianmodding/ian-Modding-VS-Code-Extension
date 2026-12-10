const vscode = require('vscode');
const { ROOTS, LANGS, MAIN_LANGS } = require('./fsSchema');

// Autocompletar dos XMLs de Farming Simulator (modDesc, placeable).
// Lê o texto antes do cursor, descobre em qual tag ele está e sugere
// as tags filhas, os atributos ou os valores certos para aquele lugar.

const TOKEN = /<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[[\s\S]*?(?:\]\]>|$)|<\?[\s\S]*?(?:\?>|$)|<(\/?)([A-Za-z_][\w.:-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;

/** Descobre o contexto do cursor: pilha de tags abertas e se está dentro de uma tag. */
function getContext(text) {
  const stack = [];
  let lastEnd = 0;
  let m;
  TOKEN.lastIndex = 0;
  while ((m = TOKEN.exec(text))) {
    const raw = m[0];
    // Comentário ou CDATA sem fim: cursor está dentro, não sugere nada.
    if ((raw.startsWith('<!--') && !raw.endsWith('-->')) || (raw.startsWith('<![CDATA[') && !raw.endsWith(']]>'))) {
      return { kind: 'none' };
    }
    if (m[2]) {
      const [, closing, name, , selfClose] = m;
      if (closing) {
        const idx = stack.lastIndexOf(name);
        if (idx !== -1) stack.length = idx;
      } else if (!selfClose) {
        stack.push(name);
      }
    }
    lastEnd = TOKEN.lastIndex;
  }

  const rest = text.slice(lastEnd);
  const lt = rest.lastIndexOf('<');
  if (lt !== -1) {
    const tagText = rest.slice(lt);
    const open = /^<([A-Za-z_][\w.:-]*)\s([\s\S]*)$/.exec(tagText);
    if (open) {
      // Dentro de <tag ... : atributos ou valor de atributo
      const valueMatch = /([\w:.-]+)\s*=\s*"([^"]*)$/.exec(open[2]);
      const present = [...open[2].matchAll(/([\w:.-]+)\s*=/g)].map((x) => x[1]);
      if (valueMatch) return { kind: 'value', stack, tag: open[1], attr: valueMatch[1], typed: valueMatch[2], attrsText: open[2] };
      if ((open[2].match(/"/g) || []).length % 2 === 1) return { kind: 'none' };
      return { kind: 'attr', stack, tag: open[1], present };
    }
    if (/^<\/?[\w.:-]*$/.test(tagText)) {
      return { kind: tagText.startsWith('</') ? 'close' : 'element', stack, typedFrom: lastEnd + lt };
    }
  }
  return { kind: 'element', stack, typedFrom: null, textTyped: /[^<>\s]*$/.exec(rest)[0] };
}

/** Acha a definição do elemento seguindo a pilha a partir da raiz. */
function resolve(path) {
  if (path.length === 0) return null;
  let def = ROOTS[path[0]];
  for (let i = 1; def && i < path.length; i++) {
    const name = path[i];
    if (def.langs && LANGS.some(([code]) => code === name)) return { isLang: true };
    def = def.children && def.children[name];
  }
  return def || null;
}

function attrSnippet(name, spec, index) {
  if (spec && spec.values && spec.values.length > 1) {
    return `${name}="\${${index}|${spec.values.map(escapeChoice).join(',')}|}"`;
  }
  const def = spec && spec.values && spec.values.length === 1 ? spec.values[0] : '';
  return `${name}="\${${index}${def ? ':' + escapeSnippet(def) : ''}}"`;
}

function elementSnippet(name, def) {
  let i = 1;
  const attrs = (def.required || []).map((a) => ' ' + attrSnippet(a, def.attrs && def.attrs[a], i++)).join('');
  if (def.empty) return `<${name}${attrs} />$0`;
  if (def.langs) return `<${name}${attrs}>\n\t$0\n</${name}>`;
  if (def.children) return `<${name}${attrs}>\n\t$0\n</${name}>`;
  const body = shiftTabstops(def.body || '', i - 1);
  return `<${name}${attrs}>${body || '$' + i}</${name}>$0`;
}

function langSnippet(code, mode, index = 1) {
  const inner = mode === 'cdata' ? `<![CDATA[\${${index}}]]>` : `\${${index}}`;
  return `<${code}>${inner}</${code}>`;
}

function shiftTabstops(body, offset) {
  if (!offset) return body;
  return body.replace(/\$\{?(\d+)/g, (m, n) => m.replace(n, String(Number(n) + offset)));
}

function escapeChoice(v) {
  return v.replace(/[$}\\,|]/g, (c) => '\\' + c);
}
function escapeSnippet(v) {
  return v.replace(/[$}\\]/g, (c) => '\\' + c);
}

/** Nomes de nó já definidos em <i3dMapping id="..."> e os usados em atributos. */
function collectNodes(fullText) {
  const mapped = new Set([...fullText.matchAll(/<i3dMapping\b[^>]*\bid\s*=\s*"([^"]+)"/g)].map((m) => m[1]));
  const used = new Set(
    [...fullText.matchAll(/\b(?:startNode|endNode|widthNode|heightNode|linkNode|triggerNode|node)\s*=\s*"([A-Za-z_][\w]*)"/g)].map((m) => m[1])
  );
  return { mapped, used };
}

/** Pasta do mod: sobe a partir do arquivo até achar um modDesc.xml. */
async function findModRoot(docUri) {
  if (docUri.scheme !== 'file') return null;
  let dir = vscode.Uri.joinPath(docUri, '..');
  for (let i = 0; i < 8; i++) {
    try {
      await vscode.workspace.fs.stat(vscode.Uri.joinPath(dir, 'modDesc.xml'));
      return dir;
    } catch {
      const parent = vscode.Uri.joinPath(dir, '..');
      if (parent.path === dir.path) return null;
      dir = parent;
    }
  }
  return null;
}

// Lista de arquivos do mod (guardada por 30 s para não ler o disco a cada tecla).
const fileCache = new Map();
async function listModFiles(root) {
  const key = root.toString();
  const cached = fileCache.get(key);
  if (cached && Date.now() - cached.time < 30000) return cached.files;

  const files = [];
  const queue = [{ uri: root, rel: '', depth: 0 }];
  let dirs = 0;
  while (queue.length && dirs < 400 && files.length < 3000) {
    const { uri, rel, depth } = queue.shift();
    dirs++;
    let entries;
    try {
      entries = await vscode.workspace.fs.readDirectory(uri);
    } catch {
      continue;
    }
    for (const [name, type] of entries) {
      const childRel = rel ? `${rel}/${name}` : name;
      if (type === vscode.FileType.Directory) {
        if (depth < 7 && !name.startsWith('.')) queue.push({ uri: vscode.Uri.joinPath(uri, name), rel: childRel, depth: depth + 1 });
      } else {
        files.push(childRel);
      }
    }
  }
  fileCache.set(key, { time: Date.now(), files });
  return files;
}

async function readModDesc(root) {
  try {
    return Buffer.from(await vscode.workspace.fs.readFile(vscode.Uri.joinPath(root, 'modDesc.xml'))).toString('utf8');
  } catch {
    return '';
  }
}

function randomHex(n) {
  let out = '';
  for (let i = 0; i < n; i++) out += Math.floor(Math.random() * 16).toString(16);
  return out;
}

class FsCompletionProvider {
  provideCompletionItems(document, position, _token, completionContext) {
    const text = document.getText(new vscode.Range(new vscode.Position(0, 0), position));
    const ctx = getContext(text);
    if (ctx.kind === 'none') return [];

    // Espaço e aspas só abrem a lista dentro de uma tag; "/" só para fechar tag.
    const trigger = completionContext && completionContext.triggerCharacter;
    if ((trigger === ' ' || trigger === '"') && ctx.kind !== 'attr' && ctx.kind !== 'value') return [];
    if (trigger === '/' && ctx.kind !== 'close') return [];
    if (trigger === ' ' && ctx.kind === 'value') return [];

    // Só age em arquivos de FS (ou vazios).
    const root = ctx.stack && ctx.stack[0];
    if (root && !ROOTS[root]) return [];

    if (ctx.kind === 'close') return this.closeItems(ctx, document, position);
    if (ctx.kind === 'element') return this.elementItems(ctx, document, position);
    if (ctx.kind === 'attr') return this.attrItems(ctx, document, position);
    if (ctx.kind === 'value') return this.valueItems(ctx, document, position);
    return [];
  }

  elementItems(ctx, document, position) {
    const range = ctx.typedFrom !== null ? new vscode.Range(document.positionAt(ctx.typedFrom), position) : undefined;
    const prefix = ctx.typedFrom !== null ? '<' : '';
    const items = [];

    if (ctx.stack.length === 0) {
      for (const [name, def] of Object.entries(ROOTS)) items.push(this.elementItem(name, def, range, prefix, 0));
      return items;
    }

    const parent = resolve(ctx.stack);
    if (!parent || parent.isLang) return [];

    // Texto de uma tag que é caminho de arquivo (ex.: <iconFilename>)
    if (parent.textFile && ctx.typedFrom === null) return this.textFileItems(parent.textFile, ctx.textTyped, document, position);

    if (parent.langs) {
      const all = new vscode.CompletionItem(`${prefix}${MAIN_LANGS.join('/')}`, vscode.CompletionItemKind.Snippet);
      all.detail = 'Ian Modding · os 4 idiomas';
      all.insertText = new vscode.SnippetString(
        MAIN_LANGS.map((c, i) => langSnippet(c, parent.langs, i === 0 ? 1 : `${i + 1}:$1`)).join('\n')
      );
      all.filterText = `${prefix}en de fr br todos idiomas`;
      all.sortText = '0';
      all.range = range;
      items.push(all);

      LANGS.forEach(([code, label], i) => {
        const item = new vscode.CompletionItem(`${prefix}${code}`, vscode.CompletionItemKind.Property);
        item.detail = label;
        item.insertText = new vscode.SnippetString(langSnippet(code, parent.langs));
        item.sortText = (MAIN_LANGS.includes(code) ? '1' : '2') + String(i).padStart(2, '0');
        item.range = range;
        items.push(item);
      });
      return items;
    }

    Object.entries(parent.children || {}).forEach(([name, def], i) => {
      items.push(this.elementItem(name, def, range, prefix, i));
    });
    return items;
  }

  elementItem(name, def, range, prefix, order) {
    const item = new vscode.CompletionItem(`${prefix}${name}`, vscode.CompletionItemKind.Field);
    item.detail = 'Ian Modding · FS';
    if (def.doc) item.documentation = def.doc;
    item.insertText = new vscode.SnippetString(elementSnippet(name, def));
    item.sortText = String(order).padStart(3, '0');
    item.range = range;
    return item;
  }

  async textFileItems(ext, typed, document, position) {
    const root = await findModRoot(document.uri);
    if (!root) return [];
    const range = new vscode.Range(position.translate(0, -typed.length), position);
    return (await listModFiles(root))
      .filter((f) => f.toLowerCase().endsWith(ext))
      .map((f) => {
        const item = new vscode.CompletionItem(f, vscode.CompletionItemKind.File);
        item.detail = 'arquivo do mod';
        item.range = range;
        return item;
      });
  }

  closeItems(ctx, document, position) {
    const open = ctx.stack[ctx.stack.length - 1];
    if (!open) return [];
    const item = new vscode.CompletionItem(`</${open}>`, vscode.CompletionItemKind.Field);
    item.insertText = `</${open}>`;
    item.range = new vscode.Range(document.positionAt(ctx.typedFrom), position);
    return [item];
  }

  attrItems(ctx, document, position) {
    const def = resolve([...ctx.stack, ctx.tag]);
    if (!def || !def.attrs) return [];
    const wordRange = document.getWordRangeAtPosition(position, /[\w:.-]+/);
    return Object.entries(def.attrs)
      .filter(([name]) => !ctx.present.includes(name))
      .map(([name, spec], i) => {
        const item = new vscode.CompletionItem(name, vscode.CompletionItemKind.Property);
        item.detail = 'Ian Modding · atributo';
        if (spec.doc) item.documentation = spec.doc;
        item.insertText = new vscode.SnippetString(attrSnippet(name, spec, 1));
        item.sortText = ((def.required || []).includes(name) ? '0' : '1') + String(i).padStart(2, '0');
        if (wordRange) item.range = wordRange;
        if (spec.values || spec.node) item.command = { command: 'editor.action.triggerSuggest', title: '' };
        return item;
      });
  }

  async valueItems(ctx, document, position) {
    const def = resolve([...ctx.stack, ctx.tag]);
    const spec = def && def.attrs && def.attrs[ctx.attr];
    const start = position.translate(0, -ctx.typed.length);
    const range = new vscode.Range(start, position);
    const items = [];
    const seen = new Set();
    const add = (value, kind, detail) => {
      if (seen.has(value)) return;
      seen.add(value);
      const item = new vscode.CompletionItem(value, kind);
      item.detail = detail;
      item.range = range;
      item.sortText = `1${String(items.length).padStart(4, '0')}`;
      items.push(item);
    };

    if (spec && spec.values) spec.values.forEach((v) => add(v, vscode.CompletionItemKind.Value, 'Ian Modding · valor'));

    const { mapped, used } = collectNodes(document.getText());
    if (spec && spec.node) {
      // Ex.: triggerNode sugere primeiro os ids com "trigger"; startNode, os com "start".
      const hint = ctx.attr.replace(/Node$/, '').toLowerCase();
      mapped.forEach((id) => {
        add(id, vscode.CompletionItemKind.Reference, 'i3dMapping deste arquivo');
        items[items.length - 1].sortText = (hint && id.toLowerCase().includes(hint) ? '0' : '1') + id;
      });
    }
    if (spec && spec.uniqueId) {
      const item = new vscode.CompletionItem(`placeable${randomHex(32)}`, vscode.CompletionItemKind.Value);
      item.detail = 'Ian Modding · id novo';
      item.range = range;
      item.sortText = '0';
      items.push(item);
    }

    if (spec && spec.nextId) {
      const re = new RegExp(`<${spec.nextId}\\b[^>]*\\bid\\s*=\\s*"(\\d+)"`, 'g');
      const ids = [...document.getText().matchAll(re)].map((m) => Number(m[1]));
      const next = ids.length ? Math.max(...ids) + 1 : 1;
      const item = new vscode.CompletionItem(String(next), vscode.CompletionItemKind.Value);
      item.detail = 'próximo número livre';
      item.range = range;
      item.sortText = '0';
      items.push(item);
    }

    if (spec && (spec.file || spec.mapFile || spec.dependency)) {
      const root = await findModRoot(document.uri);
      if (root) {
        if (spec.dependency) {
          const deps = [...(await readModDesc(root)).matchAll(/<dependency>\s*([^<\s]+)\s*<\/dependency>/g)].map((m) => m[1]);
          deps.forEach((d) => add(d, vscode.CompletionItemKind.Module, 'dependência do modDesc'));
        }
        if (spec.file || spec.mapFile) {
          const files = (await listModFiles(root)).filter(
            (f) => f.toLowerCase().endsWith(spec.file || '.xml') && f.toLowerCase() !== 'moddesc.xml'
          );
          files.forEach((f) => add(spec.mapFile ? '$mapdir$/' + f : f, vscode.CompletionItemKind.File, 'arquivo do mod'));
        }
      }
      if (spec.mapFile) {
        const modName = /\bmodName\s*=\s*"([^"]+)"/.exec(ctx.attrsText || '');
        if (modName) {
          const item = new vscode.CompletionItem('$moddir$' + modName[1] + '/', vscode.CompletionItemKind.Folder);
          item.detail = 'pasta do mod do modName';
          item.range = range;
          item.sortText = '0';
          item.command = { command: 'editor.action.triggerSuggest', title: '' };
          items.push(item);
        }
      }
    }

    if (ctx.tag === 'i3dMapping' && ctx.attr === 'id') {
      used.forEach((id) => {
        if (!mapped.has(id)) add(id, vscode.CompletionItemKind.Reference, 'usado no arquivo, ainda sem i3dMapping');
      });
    }
    return items;
  }
}

/** Fecha a tag sozinho ao digitar ">" (ex.: <title> vira <title>|</title>). */
function registerAutoClose(context) {
  context.subscriptions.push(
    vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.document.languageId !== 'xml' || e.contentChanges.length !== 1) return;
      if (!vscode.workspace.getConfiguration('ianModding.fs').get('autoCloseTags', true)) return;
      const change = e.contentChanges[0];
      if (change.text !== '>') return;
      const editor = vscode.window.activeTextEditor;
      if (!editor || editor.document !== e.document) return;

      const pos = change.range.start.translate(0, 1);
      const before = e.document.getText(new vscode.Range(new vscode.Position(Math.max(0, pos.line - 20), 0), pos));
      const m = /<([A-Za-z_][\w.:-]*)(?:\s(?:[^<>"']|"[^"]*"|'[^']*')*)?>$/.exec(before);
      if (!m || before.endsWith('/>')) return;

      const stack = getContext(e.document.getText(new vscode.Range(new vscode.Position(0, 0), pos))).stack;
      if (!stack || !stack.length || !ROOTS[stack[0]]) return;

      const after = e.document.lineAt(pos.line).text.slice(pos.character);
      if (after.trimStart().startsWith(`</${m[1]}>`)) return;

      editor.insertSnippet(new vscode.SnippetString(`$0</${m[1]}>`), pos, { undoStopBefore: false, undoStopAfter: false });
    })
  );
}

/** Enter entre <tag> e </tag> abre uma linha no meio, com recuo (como no HTML). */
function registerEnterIndent(context) {
  context.subscriptions.push(
    vscode.languages.setLanguageConfiguration('xml', {
      onEnterRules: [
        {
          beforeText: /<([A-Za-z_][\w.:-]*)(?:\s(?:[^<>"']|"[^"]*"|'[^']*')*)?>\s*$/,
          afterText: /^\s*<\/([A-Za-z_][\w.:-]*)\s*>/,
          action: { indentAction: vscode.IndentAction.IndentOutdent }
        }
      ]
    })
  );
}

function registerFsCompletion(context) {
  context.subscriptions.push(
    vscode.languages.registerCompletionItemProvider({ language: 'xml' }, new FsCompletionProvider(), '<', ' ', '"', '/')
  );
  registerAutoClose(context);
  registerEnterIndent(context);
}

module.exports = { registerFsCompletion, getContext, resolve, findModRoot, listModFiles };
