import JSZip from 'jszip';
import { Readable } from 'node:stream';
import { SaxesParser } from 'saxes';
import { buf } from 'crc-32';
import { AppError } from '../../utils/errors';
import { ERROR_CODES } from '@app/shared';

// Stream each part with a cumulative expansion limit before parsing its XML.
export async function officeText(body: Buffer, extension: string): Promise<string> {
  const word = extension === '.docx';
  const main = word ? 'word/document.xml' : 'xl/workbook.xml';
  const parts = new Map<string, Buffer>();
  let remaining = 64 * 1024 * 1024;
  try {
    const zip = await JSZip.loadAsync(body);
    const entries = Object.values(zip.files);
    if (entries.length > 4096) throw Error();
    for (const entry of entries) {
      if (entry.dir) continue;
      const chunks: Buffer[] = [];
      let crc = 0;
      const stream = new Readable().wrap(entry.nodeStream());
      for await (const chunk of stream) {
        remaining -= chunk.length;
        if (remaining < 0) throw Error();
        crc = buf(chunk, crc);
        if (entry.name.endsWith('.xml') || entry.name.endsWith('.rels')) chunks.push(chunk);
      }
      // JSZip exposes the central directory CRC on the loaded compressed object.
      const expected = (entry as unknown as { _data: { crc32: number } })._data.crc32;
      if (crc >>> 0 !== expected >>> 0) throw Error();
      if (chunks.length) parts.set(entry.name, Buffer.concat(chunks));
    }
    let text = '';
    const append = (s: string) => {
      if (text.length < 30000) text += s.slice(0, 30000 - text.length);
    };
    const parse = (path: string, root: string) => {
      const xml = parts.get(path);
      if (!xml) throw Error();
      const parser = new SaxesParser({ xmlns: true });
      let first = true;
      parser.on('doctype', () => {
        throw Error();
      });
      parser.on('opentagstart', (tag) => {
        if (first && tag.name.split(':').pop() !== root) throw Error();
        first = false;
      });
      return {
        parser,
        read: () => parser.write(new TextDecoder('utf-8', { fatal: true }).decode(xml)).close(),
      };
    };
    let valid = false;
    const types = parse('[Content_Types].xml', 'Types');
    types.parser.on('opentag', (t) => {
      if (
        t.local === 'Override' &&
        t.attributes.PartName?.value === '/' + main &&
        t.attributes.ContentType?.value ===
          'application/vnd.openxmlformats-officedocument.' +
            (word ? 'wordprocessingml.document' : 'spreadsheetml.sheet') +
            '.main+xml'
      )
        valid = true;
    });
    types.read();
    if (!valid) throw Error();
    const relationships = (path: string) => {
      const links = new Map<string, string>();
      const rel = parse(path, 'Relationships');
      rel.parser.on('opentag', (t) => {
        const a = t.attributes;
        if (t.local === 'Relationship' && a.Id && a.Target && a.TargetMode?.value !== 'External')
          links.set(a.Id.value, a.Target.value.replace(/^\/+/, ''));
      });
      rel.read();
      return links;
    };
    if (![...relationships('_rels/.rels').values()].includes(main)) throw Error();
    const doc = parse(main, word ? 'document' : 'workbook');
    if (word) {
      let inText = false,
        hasBody = false;
      doc.parser.on('opentag', (t) => {
        if (t.local === 'body') hasBody = true;
        if (t.local === 't') inText = true;
        if (t.local === 'br') append('\n');
      });
      doc.parser.on('text', (s) => {
        if (inText) append(s);
      });
      doc.parser.on('closetag', (t) => {
        if (t.local === 't') inText = false;
        if (t.local === 'p') append('\n');
      });
      doc.read();
      if (!hasBody) throw Error();
    } else {
      const strings: string[] = [];
      if (parts.has('xl/sharedStrings.xml')) {
        const shared = parse('xl/sharedStrings.xml', 'sst');
        let value = '';
        shared.parser.on('text', (s) => {
          value += s;
        });
        shared.parser.on('closetag', (t) => {
          if (t.local === 'si') {
            strings.push(value.trim());
            value = '';
          }
        });
        shared.read();
      }
      const links = relationships('xl/_rels/workbook.xml.rels');
      const sheets = new Map<string, string>();
      doc.parser.on('opentag', (t) => {
        if (t.local !== 'sheet') return;
        const id = Object.values(t.attributes).find((a) => a.local === 'id')?.value;
        const target = id && links.get(id);
        if (!target) throw Error();
        sheets.set(
          target.startsWith('xl/') ? target : 'xl/' + target,
          t.attributes.name?.value ?? 'Sheet',
        );
      });
      doc.read();
      if (!sheets.size) throw Error();
      for (const [path, name] of sheets) {
        const sheet = parse(path, 'worksheet');
        append('\n' + name + '\n');
        let type = '',
          value = '',
          inside = false;
        sheet.parser.on('opentag', (t) => {
          if (t.local === 'c') type = t.attributes.t?.value ?? '';
          if (t.local === 'v' || t.local === 't') {
            inside = true;
            value = '';
          }
        });
        sheet.parser.on('text', (s) => {
          if (inside) value += s;
        });
        sheet.parser.on('closetag', (t) => {
          if (t.local === 'v' || t.local === 't') {
            inside = false;
            append(type === 's' ? (strings[Number(value)] ?? '') : value);
          }
          if (t.local === 'c') append('\t');
          if (t.local === 'row') append('\n');
        });
        sheet.read();
      }
    }
    return text.trim() + (text.length >= 30000 ? '\n… Preview truncated' : '');
  } catch {
    throw new AppError(
      ERROR_CODES.UNSUPPORTED_FILE_TYPE,
      415,
      'This Office file is damaged, unsupported, or too large to unpack. Please save a fresh copy.',
    );
  }
}
