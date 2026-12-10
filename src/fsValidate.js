const vscode = require('vscode');
const path = require('path');
const { ROOTS } = require('./fsSchema');
const { resolve, findModRoot } = require('./fsCompletion');
const { readTranslations, resolveFile, isFsDoc, l10nName, FILE_EXT, NODE_ATTR } = require('./fsHover');

// Validação dos XMLs de Farming Simulator enquanto você digita.
// Os problemas aparecem grifados no arquivo e na aba Problemas (fonte "Ian Modding").
//   - nó sem <i3dMapping> (com "você quis dizer?")
//   - <i3dMapping> com id repetido
//   - arquivo que não existe na pasta do mod
//   - $l10n_ sem tradução nos idiomas exigidos, ou com nome parecido com outro (erro de digitação)
//   - tags de idioma faltando (<title>, <description>, <name>...)
//   - tags obrigatórias do modDesc

const SOURCE = 'Ian Modding';
const TAG = /<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[[\s\S]*?(?:\]\]>|$)|<\?[\s\S]*?(?:\?>|$)|<(\/?)([A-Za-z_][\w.:-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;
const ATTR = /([\w:.-]+)\s*=\s*"([^"]*)"/g;

// Tags que o modDesc precisa ter. error = o jogo não carrega direito sem ela.
const MODDESC_REQUIRED = [
  ['author', vscode.DiagnosticSeverity.Warning],
  ['version', vscode.DiagnosticSeverity.Error],
  ['title', vscode.DiagnosticSeverity.Error],
  ['description', vscode.DiagnosticSeverity.Error],
  ['iconFilename', vscode.DiagnosticSeverity.Error],
  ['multiplayer', vscode.DiagnosticSeverity.Warning]
];

function distance(a, b) {
  a = a.toLowerCase();
  b = b.toLowerCase();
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

/** O nome mais parecido (erro de digitação), ou null. */
function closest(name, names) {
  let best = null;
  let bestD = Infinity;
  const max = name.length <= 4 ? 1 : 2;
  for (const n of names) {
    if (n === name) continue;
    const d = distance(name, n);
    if (d < bestD) {
      best = n;
      bestD = d;
    }
  }
  return bestD <= max ? best : null;
}

/** Percorre o XML: tags (com atributos e posições) e textos, ignorando comentários e CDATA. */
function scan(text) {
  const items = [];
  const elements = [];
  const stack = [];
  let m;
  TAG.lastIndex = 0;
  while ((m = TAG.exec(text))) {
    if (!m[2]) continue; // comentário, CDATA ou <?xml?>
    const [raw, closing, name, attrsText, selfClose] = m;
    const start = m.index;

    if (closing) {
      const idx = stack.map((f) => f.name).lastIndexOf(name);
      if (idx !== -1) {
        for (const f of stack.splice(idx)) elements.push(f);
      }
      continue;
    }

    const parent = stack[stack.length - 1];
    const frame = {
      name,
      path: [...stack.map((f) => f.name), name],
      nameStart: start + 1,
      children: new Set(),
      hasText: false
    };
    if (parent) {
      parent.children.add(name);
    }

    const attrsStart = start + 1 + name.length;
    ATTR.lastIndex = 0;
    let a;
    while ((a = ATTR.exec(attrsText))) {
      items.push({
        kind: 'attr',
        path: frame.path,
        tag: name,
        name: a[1],
        value: a[2],
        start: attrsStart + a.index + a[0].indexOf('"') + 1
      });
    }

    if (selfClose) {
      elements.push(frame);
      continue;
    }
    stack.push(frame);

    // Texto logo depois da tag (até o próximo "<").
    const end = start + raw.length;
    const next = text.indexOf('<', end);
    const seg = text.slice(end, next === -1 ? text.length : next);
    const lead = seg.length - seg.trimStart().length;
    const value = seg.trim();
    if (value) {
      frame.hasText = true;
      items.push({ kind: 'text', path: frame.path, tag: name, value, start: end + lead });
    }
    if (text.startsWith('<![CDATA[', next)) frame.hasText = true;
  }
  elements.push(...stack);
  return { items, elements };
}

function validate(doc, root) {
  const text = doc.getText();
  const { items, elements } = scan(text);
  const out = [];
  const cfg = vscode.workspace.getConfiguration('ianModding');
  const required = cfg.get('fs.requiredLanguages', ['en', 'br']);

  const range = (start, len) => new vscode.Range(doc.positionAt(start), doc.positionAt(start + len));
  const add = (start, len, msg, severity, code) => {
    const d = new vscode.Diagnostic(range(start, len), msg, severity);
    d.source = SOURCE;
    if (code) d.code = code;
    out.push(d);
    return d;
  };

  // --- i3dMappings: ids e repetidos ---
  const mappings = new Map();
  for (const it of items) {
    if (it.kind !== 'attr' || it.tag !== 'i3dMapping' || it.name !== 'id') continue;
    if (mappings.has(it.value)) add(it.start, it.value.length, `id "${it.value}" repetido nos <i3dMapping>.`, vscode.DiagnosticSeverity.Error, 'mapping-duplicado');
    else mappings.set(it.value, it);
  }

  const translations = root ? readTranslations(root) : new Map();

  for (const it of items) {
    const value = it.value.trim();
    if (!value) continue;
    const def = it.kind === 'attr' ? resolve(it.path) : null;
    const spec = def?.attrs?.[it.name];

    // --- Nós ---
    if (
      it.kind === 'attr' &&
      it.tag !== 'i3dMapping' &&
      (spec?.node || NODE_ATTR.test(it.name)) &&
      /^[A-Za-z_]\w*$/.test(value) &&
      !mappings.has(value)
    ) {
      const guess = closest(value, mappings.keys());
      add(
        it.start,
        it.value.length,
        `Nó "${value}" não está nos <i3dMapping>.${guess ? ` Você quis dizer "${guess}"?` : ''}`,
        vscode.DiagnosticSeverity.Error,
        'no-sem-mapping'
      );
      continue;
    }

    // --- Traduções ---
    const key = l10nName(value);
    if (key && root) {
      const entries = translations.get(key);
      if (entries) {
        const missing = required.filter((l) => !entries.some((e) => e.lang === l && e.text));
        if (missing.length) {
          add(it.start, value.length, `"${key}" sem tradução em: ${missing.join(', ')}.`, vscode.DiagnosticSeverity.Warning, 'traducao-faltando');
        }
      } else {
        const guess = closest(key, translations.keys());
        if (guess) {
          add(it.start, value.length, `"${key}" não existe nas traduções do mod. Você quis dizer "${guess}"?`, vscode.DiagnosticSeverity.Warning, 'traducao-nome');
        } else {
          // Pode ser texto do jogo base: só uma dica discreta.
          add(it.start, value.length, `"${key}" não está nas traduções do mod (tudo bem se for texto do jogo).`, vscode.DiagnosticSeverity.Hint, 'traducao-jogo');
        }
      }
      continue;
    }

    // --- Arquivos ---
    if (root && FILE_EXT.test(value) && !value.includes('://') && !/\s/.test(value)) {
      const r = resolveFile(value, doc.uri, root);
      if (r && r.base !== 'jogo' && !r.file) {
        const otherMod = /^\$moddir\$/i.test(value);
        add(
          it.start,
          value.length,
          otherMod
            ? `Arquivo de outro mod não encontrado: ${value} (o mod precisa estar ao lado deste).`
            : `Arquivo não encontrado: ${value}`,
          otherMod ? vscode.DiagnosticSeverity.Warning : vscode.DiagnosticSeverity.Error,
          'arquivo-faltando'
        );
      }
    }
  }

  // --- Elementos: idiomas e obrigatórios ---
  for (const el of elements) {
    const def = ROOTS[el.path[0]] ? resolve(el.path) : null;
    if (!def) continue;

    if (def.langs && !el.hasText) {
      const missing = required.filter((l) => !el.children.has(l));
      if (missing.length) {
        const empty = el.children.size === 0;
        add(
          el.nameStart,
          el.name.length,
          empty ? `<${el.name}> vazio: coloque o texto em ${required.join(', ')}.` : `<${el.name}> sem o idioma: ${missing.join(', ')}.`,
          vscode.DiagnosticSeverity.Warning,
          'idioma-faltando'
        );
      }
    }

    if (el.path.length === 1 && el.name === 'modDesc') {
      for (const [tag, severity] of MODDESC_REQUIRED) {
        if (!el.children.has(tag)) add(el.nameStart, el.name.length, `Falta <${tag}> no modDesc.`, severity, 'moddesc-falta');
      }
    }
  }

  return out;
}

function registerFsValidate(context) {
  const collection = vscode.languages.createDiagnosticCollection('fs-xml');
  const timers = new Map();

  const enabled = () => vscode.workspace.getConfiguration('ianModding').get('fs.validate', true);

  const run = async (doc) => {
    if (doc.languageId !== 'xml' || doc.uri.scheme !== 'file') return;
    const root = enabled() ? (await findModRoot(doc.uri))?.fsPath ?? null : null;
    // Valida XMLs de dentro de um mod (inclusive de veículo) ou os que o schema conhece.
    if (!enabled() || (!root && !isFsDoc(doc))) {
      collection.delete(doc.uri);
      return;
    }
    try {
      collection.set(doc.uri, validate(doc, root));
    } catch (err) {
      console.error('[Ian Modding] validação', err);
    }
  };

  const schedule = (doc, ms = 350) => {
    const key = doc.uri.toString();
    clearTimeout(timers.get(key));
    timers.set(key, setTimeout(() => {
      timers.delete(key);
      run(doc);
    }, ms));
  };

  const runAll = () => vscode.workspace.textDocuments.forEach((d) => schedule(d, 200));

  context.subscriptions.push(
    collection,
    vscode.workspace.onDidOpenTextDocument((d) => schedule(d, 50)),
    vscode.workspace.onDidChangeTextDocument((e) => {
      schedule(e.document);
      // Mudou uma tradução: os outros XMLs abertos podem mudar também.
      const name = path.basename(e.document.uri.fsPath).toLowerCase();
      if (name === 'moddesc.xml' || /translation/.test(name)) runAll();
    }),
    vscode.workspace.onDidCloseTextDocument((d) => {
      clearTimeout(timers.get(d.uri.toString()));
      collection.delete(d.uri);
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('ianModding.fs.validate') || e.affectsConfiguration('ianModding.fs.requiredLanguages')) runAll();
    }),
    { dispose: () => timers.forEach((t) => clearTimeout(t)) }
  );

  // Arquivo criado, apagado ou renomeado: refaz (o "arquivo não encontrado" pode ter sumido).
  const watcher = vscode.workspace.createFileSystemWatcher('**/*', false, true, false);
  let fsTimer;
  const onFiles = () => {
    clearTimeout(fsTimer);
    fsTimer = setTimeout(runAll, 800);
  };
  context.subscriptions.push(watcher, watcher.onDidCreate(onFiles), watcher.onDidDelete(onFiles), { dispose: () => clearTimeout(fsTimer) });

  runAll();
}

module.exports = { registerFsValidate };
