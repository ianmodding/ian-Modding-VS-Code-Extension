// Gera os ícones de arquivo do tema "Ian Modding Icons".
// Para adicionar um tipo: coloque uma entrada em FILE_ICONS e rode `npm run icons`.

const fs = require('fs');
const path = require('path');

const OUT_DIR = path.join(__dirname, '..', 'icons');
const SVG_DIR = path.join(OUT_DIR, 'svg');

const BLACK = '#10140E';
const GREEN = '#B8F900';
const GREEN_MID = '#7FA800';
const GREEN_DARK = '#6F9A00';
const GRAY = '#8E958B';

// id -> { label (até 3 letras), color, ext: [...], names: [...] }
const FILE_ICONS = {
  js: { label: 'JS', color: '#E6C84F', ext: ['js', 'mjs', 'cjs'] },
  jsx: { label: 'JSX', color: '#7FD8C0', ext: ['jsx'] },
  ts: { label: 'TS', color: '#7FB8D8', ext: ['ts', 'mts', 'cts'] },
  tsx: { label: 'TSX', color: '#7FB8D8', ext: ['tsx'] },
  json: { label: '{}', color: '#E6C84F', ext: ['json', 'jsonc', 'json5'] },
  md: { label: 'MD', color: GRAY, ext: ['md', 'mdx'] },
  html: { label: '<>', color: '#FF8A5A', ext: ['html', 'htm'] },
  css: { label: 'CSS', color: '#7FB8D8', ext: ['css'] },
  scss: { label: 'SC', color: '#E58AC0', ext: ['scss', 'sass'] },
  py: { label: 'PY', color: '#7FB8D8', ext: ['py', 'pyw'] },
  lua: { label: 'LUA', color: '#8FA8FF', ext: ['lua', 'luau'] },
  java: { label: 'JV', color: '#FF8A5A', ext: ['java', 'class'] },
  kt: { label: 'KT', color: '#C792EA', ext: ['kt', 'kts'] },
  cs: { label: 'C#', color: '#A8E07F', ext: ['cs', 'csx'] },
  cpp: { label: 'C++', color: '#7FB8D8', ext: ['cpp', 'cc', 'cxx', 'hpp', 'hh'] },
  c: { label: 'C', color: '#7FB8D8', ext: ['c', 'h'] },
  shell: { label: '>_', color: GREEN, ext: ['sh', 'bash', 'zsh', 'ps1', 'bat', 'cmd'] },
  yaml: { label: 'YML', color: '#FF6B5A', ext: ['yml', 'yaml'] },
  xml: { label: 'XML', color: '#FF8A5A', ext: ['xml'] },
  config: { label: 'CFG', color: GRAY, ext: ['ini', 'cfg', 'conf', 'toml', 'properties', 'env'] },
  txt: { label: 'TXT', color: '#D9DED5', ext: ['txt', 'log'] },
  image: { label: 'IMG', color: '#C792EA', ext: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'bmp', 'svg', 'dds', 'tga'] },
  archive: { label: 'ZIP', color: GREEN_MID, ext: ['zip', 'rar', '7z', 'tar', 'gz', 'jar', 'vsix'] },
  git: { label: 'GIT', color: '#FF6B5A', names: ['.gitignore', '.gitattributes', '.gitmodules'] },
  npm: { label: 'NPM', color: '#FF6B5A', names: ['package.json', 'package-lock.json'] },
  readme: { label: 'i', color: GREEN, names: ['readme.md', 'readme.txt', 'readme'] },
  license: { label: '©', color: GREEN, names: ['license', 'license.md', 'license.txt'] }
};

function fileSvg(label, color) {
  const size = label.length >= 3 ? 9 : 11;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
  <path d="M6 3h14l7 7v18a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" fill="${color}"/>
  <path d="M20 3v6a1 1 0 0 0 1 1h6z" fill="${BLACK}" fill-opacity=".3"/>
  <text x="16" y="25" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-weight="800" font-size="${size}" fill="${BLACK}">${escapeXml(label)}</text>
</svg>
`;
}

function defaultFileSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
  <path d="M6 3h14l7 7v18a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" fill="${GRAY}"/>
  <path d="M20 3v6a1 1 0 0 0 1 1h6z" fill="${BLACK}" fill-opacity=".3"/>
  <path d="M10 17h12M10 21h12M10 25h8" stroke="${BLACK}" stroke-width="2" stroke-linecap="round"/>
</svg>
`;
}

function folderSvg(color, open) {
  const front = open
    ? `<path d="M6 13h24l-4 15H2z" fill="${color}"/>`
    : `<path d="M2 11h28v16a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z" fill="${color}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
  <path d="M2 6a1 1 0 0 1 1-1h9l3 3h14a1 1 0 0 1 1 1v4H2z" fill="${GREEN_DARK}"/>
  ${front}
</svg>
`;
}

function escapeXml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function build() {
  fs.rmSync(SVG_DIR, { recursive: true, force: true });
  fs.mkdirSync(SVG_DIR, { recursive: true });

  const theme = {
    iconDefinitions: {},
    file: '_file',
    folder: '_folder',
    folderExpanded: '_folder_open',
    rootFolder: '_folder',
    rootFolderExpanded: '_folder_open',
    fileExtensions: {},
    fileNames: {},
    hidesExplorerArrows: false
  };

  const write = (id, svg) => {
    fs.writeFileSync(path.join(SVG_DIR, `${id}.svg`), svg);
    theme.iconDefinitions[`_${id}`] = { iconPath: `./svg/${id}.svg` };
  };

  write('file', defaultFileSvg());
  write('folder', folderSvg(GREEN_MID, false));
  write('folder_open', folderSvg(GREEN, true));

  for (const [id, def] of Object.entries(FILE_ICONS)) {
    write(id, fileSvg(def.label, def.color));
    for (const e of def.ext ?? []) theme.fileExtensions[e] = `_${id}`;
    for (const n of def.names ?? []) theme.fileNames[n] = `_${id}`;
  }

  fs.writeFileSync(path.join(OUT_DIR, 'ian-modding-icon-theme.json'), JSON.stringify(theme, null, 2) + '\n');
  console.log(`Gerados ${Object.keys(theme.iconDefinitions).length} ícones em ${path.relative(process.cwd(), SVG_DIR)}`);
}

build();
