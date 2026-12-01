import { findFileErrors, formatFileSize, saveFile } from '../../src/lib/files.js';
import { makeFile } from '../helpers/rfis.js';

const MB = 1024 * 1024;

describe('findFileErrors', () => {
  test.each([
    ['photo.jpg', 'image/jpeg'],
    ['photo.JPEG', 'image/jpeg'],
    ['plan.png', 'image/png'],
    ['report.pdf', 'application/pdf'],
  ])('allows %s as %s', (name, type) => {
    expect(findFileErrors([makeFile(name, type, 10 * MB)])).toEqual([]);
  });

  test.each([
    ['notes.txt', 'text/plain'],
    ['photo.png', 'image/jpeg'],
    ['photo.gif', 'image/gif'],
    ['report.pdf', ''],
  ])('refuses %s as %s', (name, type) => {
    expect(findFileErrors([makeFile(name, type)])).toEqual([
      `${name}: only JPEG, PNG or PDF files are allowed`,
    ]);
  });

  test('refuses files that are too big or empty', () => {
    const files = [
      makeFile('big.pdf', 'application/pdf', 10 * MB + 1),
      makeFile('empty.pdf', 'application/pdf', 0),
    ];
    expect(findFileErrors(files)).toEqual([
      'big.pdf: a file may have at most 10 MB',
      'empty.pdf: the file is empty',
    ]);
  });

  test('refuses more than 5 files', () => {
    const files = Array.from({ length: 6 }, (_, i) => makeFile(`${i}.png`, 'image/png'));
    expect(findFileErrors(files.slice(1))).toEqual([]);
    expect(findFileErrors(files)).toEqual(['Choose at most 5 files at once']);
  });
});

test.each([
  [1, '1 KB'],
  [340 * 1024, '340 KB'],
  [2.4 * MB, '2.4 MB'],
])('%d bytes are shown as %s', (bytes, text) => {
  expect(formatFileSize(bytes)).toBe(text);
});

test('saveFile hands the content to the browser under its name', () => {
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function save() {
    expect(this.download).toBe('report.pdf');
    expect(this.href).toBe('blob:1');
  });
  const revokeObjectURL = vi.fn();
  Object.assign(URL, { createObjectURL: () => 'blob:1', revokeObjectURL });

  saveFile(new Blob(['x']), 'report.pdf');
  expect(click).toHaveBeenCalledTimes(1);
  expect(revokeObjectURL).toHaveBeenCalledWith('blob:1');
  expect(document.querySelector('a')).toBeNull();
  click.mockRestore();
});
