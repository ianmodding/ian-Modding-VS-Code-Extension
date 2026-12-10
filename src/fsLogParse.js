// Lê o log.txt do Farming Simulator e separa os erros e avisos (sem depender do VS Code, para dar para testar).
//
// Formatos vistos no FS25:
//   2026-12-09 19:52:01.713 Error: Failed to open xml file 'C:/.../mods/FS25_X/modDesc.xml'.
//   2026-12-09 19:44:16.312   Warning (performance): Foliage lod 1 mesh ...
//   Script error: Divide by zero error.        (linha sem data, logo depois de uma linha só com a data)
//   LUA call stack:
//     =C:/.../mods/FS25_X/scripts/Foo.lua:45 update
//   C:/.../mods/FS25_X/scripts/Foo.lua(123) : attempt to index nil value

const TIMESTAMP = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)? ?/;
const START = /^(Error|Warning|Script error|LUA error)\b/i;
const STACK = /^(LUA call stack:|=|\S.*\.lua(?::\d+|\s?\(\d+\)))/;
// Avisos que todo mod em desenvolvimento (pasta, não zip) gera: não ajudam.
const IGNORE = [/Only zip mods are supported in multiplayer/i];

// .../mods/<Mod>[.zip]/<arquivo>[:linha | (linha)]
const MOD_PATH = /\/mods\/([^/\s'"()]+?)(?:\.zip)?\/([^\s'"():]+)(?::(\d+)|\s?\((\d+)\))?/g;

/**
 * @param {string} text conteúdo do log.txt
 * @returns {{severity:'error'|'warning', message:string, stack:string[], line:number, refs:{mod:string, rel:string, line:number|null}[]}[]}
 *   line é a linha (0-based) do log onde o erro começa.
 */
function parseLog(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const entries = [];
  let cur = null;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const hasTime = TIMESTAMP.test(raw);
    const body = raw.replace(TIMESTAMP, '');
    const trimmed = body.trim();

    if (START.test(trimmed)) {
      cur = {
        severity: /^warning/i.test(trimmed) ? 'warning' : 'error',
        message: trimmed,
        stack: [],
        line: i
      };
      entries.push(cur);
      continue;
    }
    if (cur && !hasTime && trimmed && STACK.test(trimmed)) {
      if (!/^LUA call stack:/i.test(trimmed)) cur.stack.push(trimmed.replace(/^=/, ''));
      continue;
    }
    cur = null;
  }

  return entries
    .filter((e) => !IGNORE.some((re) => re.test(e.message)))
    .map((e) => ({ ...e, refs: findRefs([e.message, ...e.stack].join('\n')) }));
}

function findRefs(text) {
  const refs = [];
  for (const m of text.replace(/\\/g, '/').matchAll(MOD_PATH)) {
    const line = m[3] ?? m[4];
    refs.push({ mod: m[1], rel: m[2].replace(/[.,;]+$/, ''), line: line ? Number(line) : null });
  }
  return refs;
}

module.exports = { parseLog };
