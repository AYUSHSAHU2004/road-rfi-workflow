/** Limits of the API for attachments; it checks them again. */
export const MAX_FILES = 5;
export const MAX_FILE_MB = 10;

const BYTES_PER_KB = 1024;
const BYTES_PER_MB = BYTES_PER_KB * BYTES_PER_KB;

const EXTENSIONS = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'application/pdf': ['.pdf'],
};

/** Value for the accept attribute of a file input. */
export const ACCEPTED_FILES = Object.entries(EXTENSIONS)
  .flatMap(([mime, extensions]) => [mime, ...extensions])
  .join();

/** True for a file that can be shown as a picture. */
export const isImage = (file) => file.type.startsWith('image/');

function hasAllowedType({ name, type }) {
  return (EXTENSIONS[type] ?? []).some((extension) => name.toLowerCase().endsWith(extension));
}

/**
 * Says what is wrong with files before they are uploaded.
 * @param {File[]} files
 * @returns {string[]} empty when they can be uploaded
 */
export function findFileErrors(files) {
  const errors = files.flatMap((file) => {
    if (!hasAllowedType(file)) return [`${file.name}: only JPEG, PNG or PDF files are allowed`];
    if (file.size > MAX_FILE_MB * BYTES_PER_MB) {
      return [`${file.name}: a file may have at most ${MAX_FILE_MB} MB`];
    }
    return file.size === 0 ? [`${file.name}: the file is empty`] : [];
  });
  return files.length > MAX_FILES
    ? [...errors, `Choose at most ${MAX_FILES} files at once`]
    : errors;
}

/** Formats a file size, for example "340 KB" or "2.4 MB". */
export function formatFileSize(bytes) {
  if (bytes >= BYTES_PER_MB) return `${(bytes / BYTES_PER_MB).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / BYTES_PER_KB))} KB`;
}

/** Hands a file to the browser, which saves it under the given name. */
export function saveFile(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Reads a file as text. */
export function readText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}
