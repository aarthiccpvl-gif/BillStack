import { describe, expect, it } from 'vitest';
import { Workbook } from 'exceljs';
import JSZip from 'jszip';
import { officeText } from './office';

describe('Office attachment validation and preview', () => {
  it.each(['.docx', '.xlsx'])('rejects damaged and unrelated archives as %s', async (ext) => {
    const zip = new JSZip().file('other.xml', '<other/>');
    const unrelated = await zip.generateAsync({ type: 'nodebuffer' });
    for (const data of [unrelated, unrelated.subarray(0, 20)]) {
      await expect(officeText(data, ext)).rejects.toThrow(/damaged/);
    }
  });

  it('reads shared strings and rejects a workbook renamed to Word', async () => {
    const book = new Workbook();
    book.addWorksheet('Prices').addRow(['விலை', 123]);
    const bytes = Buffer.from(await book.xlsx.writeBuffer());
    await expect(officeText(bytes, '.xlsx')).resolves.toContain('விலை\t123');
    await expect(officeText(bytes, '.docx')).rejects.toThrow(/damaged/);
  });

  it('validates the main Word document even when the package looks intact', async () => {
    const zip = new JSZip();
    zip.file(
      '[Content_Types].xml',
      '<Types><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    );
    zip.file(
      '_rels/.rels',
      '<Relationships><Relationship Id="r1" Target="word/document.xml"/></Relationships>',
    );
    const read = async (xml: string) => {
      zip.file('word/document.xml', xml);
      return officeText(await zip.generateAsync({ type: 'nodebuffer' }), '.docx');
    };
    await expect(read('<document><body><p><t>Price</t></p></body></document>')).resolves.toBe(
      'Price',
    );
    await expect(read('<other><body/></other>')).rejects.toThrow(/damaged/);
    await expect(read('<document><body>')).rejects.toThrow(/damaged/);
  });
});
