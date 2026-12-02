import { saveFile } from './files.js';

const NEEDS_QUOTES = /[",\r\n]/;

/** One cell of a CSV file; quoted when it holds a comma, quote or line break. */
function toCell(value) {
  const text = value === null || value === undefined ? '' : String(value);
  return NEEDS_QUOTES.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/**
 * Builds CSV text with a header line.
 * @param {Array<{ header: string, value: (row: object) => unknown }>} columns
 * @param {object[]} rows
 */
export function toCsv(columns, rows) {
  const lines = [
    columns.map(({ header }) => toCell(header)),
    ...rows.map((row) => columns.map(({ value }) => toCell(value(row)))),
  ];
  return `${lines.map((cells) => cells.join(',')).join('\r\n')}\r\n`;
}

/** Hands CSV text to the browser as a file. */
export function downloadCsv(name, text) {
  saveFile(new Blob([text], { type: 'text/csv;charset=utf-8' }), name);
}
