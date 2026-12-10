const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { promisify } = require('util');

// Gerador de .zip simples (sem dependências), suficiente para mods de Farming Simulator.
// Não suporta ZIP64: um mod com mais de 4 GB ou mais de 65535 arquivos dá erro.

const deflateRaw = promisify(zlib.deflateRaw);

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function dosDateTime(date) {
  const year = Math.max(1980, date.getFullYear());
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
  };
}

/** Converte um padrão simples (*, ?) em teste. Sem "/" compara só o nome; com "/" compara o caminho relativo. */
function makeMatcher(patterns) {
  const rules = patterns
    .map((p) => p.trim().replace(/\\/g, '/').replace(/\/+$/, ''))
    .filter(Boolean)
    .map((p) => {
      const re = new RegExp(
        '^' + p.replace(/[.+^${}()|[\]]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]') + '$',
        'i'
      );
      return { re, byPath: p.includes('/') };
    });
  return (rel) => {
    const name = rel.slice(rel.lastIndexOf('/') + 1);
    return rules.some((r) => r.re.test(r.byPath ? rel : name));
  };
}

/** Lista os arquivos da pasta (caminhos relativos com "/"), pulando o que casar com exclude. */
async function listFiles(root, exclude) {
  const skip = makeMatcher(exclude);
  const out = [];
  const walk = async (dir, rel) => {
    const entries = await fs.promises.readdir(dir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (skip(r)) continue;
      if (e.isDirectory()) await walk(path.join(dir, e.name), r);
      else if (e.isFile()) out.push(r);
    }
  };
  await walk(root, '');
  return out;
}

/**
 * Cria o zip em `target` com os arquivos `files` (relativos a root).
 * Grava primeiro em um .tmp e só troca no final, assim o jogo nunca vê um zip pela metade.
 */
async function writeZip(root, files, target, onFile) {
  if (files.length > 0xffff) throw new Error('Arquivos demais para um zip simples (máx. 65535).');
  const tmp = target + '.tmp';
  const fh = await fs.promises.open(tmp, 'w');
  const central = [];
  let offset = 0;
  try {
    for (const rel of files) {
      const full = path.join(root, rel);
      const [data, stat] = await Promise.all([fs.promises.readFile(full), fs.promises.stat(full)]);
      const crc = crc32(data);
      let body = await deflateRaw(data, { level: 9 });
      let method = 8;
      if (body.length >= data.length) {
        body = data;
        method = 0;
      }
      if (offset + body.length > 0xffffffff) throw new Error('O mod passou de 4 GB, grande demais para um zip simples.');
      const name = Buffer.from(rel, 'utf8');
      const dt = dosDateTime(stat.mtime);

      const local = Buffer.alloc(30);
      local.writeUInt32LE(0x04034b50, 0);
      local.writeUInt16LE(20, 4); // versão necessária
      local.writeUInt16LE(0x0800, 6); // nomes em UTF-8
      local.writeUInt16LE(method, 8);
      local.writeUInt16LE(dt.time, 10);
      local.writeUInt16LE(dt.date, 12);
      local.writeUInt32LE(crc, 14);
      local.writeUInt32LE(body.length, 18);
      local.writeUInt32LE(data.length, 22);
      local.writeUInt16LE(name.length, 26);
      local.writeUInt16LE(0, 28);
      await fh.write(local);
      await fh.write(name);
      await fh.write(body);

      central.push({ name, crc, method, dt, csize: body.length, size: data.length, offset });
      offset += 30 + name.length + body.length;
      if (onFile) onFile(rel);
    }

    const cdStart = offset;
    for (const c of central) {
      const h = Buffer.alloc(46);
      h.writeUInt32LE(0x02014b50, 0);
      h.writeUInt16LE(20, 4); // feito por
      h.writeUInt16LE(20, 6); // versão necessária
      h.writeUInt16LE(0x0800, 8);
      h.writeUInt16LE(c.method, 10);
      h.writeUInt16LE(c.dt.time, 12);
      h.writeUInt16LE(c.dt.date, 14);
      h.writeUInt32LE(c.crc, 16);
      h.writeUInt32LE(c.csize, 20);
      h.writeUInt32LE(c.size, 24);
      h.writeUInt16LE(c.name.length, 28);
      h.writeUInt32LE(c.offset, 42);
      await fh.write(h);
      await fh.write(c.name);
      offset += 46 + c.name.length;
    }

    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(central.length, 8);
    end.writeUInt16LE(central.length, 10);
    end.writeUInt32LE(offset - cdStart, 12);
    end.writeUInt32LE(cdStart, 16);
    await fh.write(end);
    await fh.close();
  } catch (err) {
    await fh.close().catch(() => {});
    await fs.promises.rm(tmp, { force: true });
    throw err;
  }

  try {
    await fs.promises.rename(tmp, target);
  } catch (err) {
    await fs.promises.rm(tmp, { force: true });
    throw err;
  }
  return { files: central.length, bytes: offset + 22 };
}

module.exports = { listFiles, writeZip, makeMatcher, crc32 };
