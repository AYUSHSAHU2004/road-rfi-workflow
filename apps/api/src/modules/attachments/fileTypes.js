import { open } from 'node:fs/promises';
import { extname } from 'node:path';
import { badRequest } from '../../common/errors.js';

/** Allowed file types with their extensions and the bytes every such file starts with. */
const FILE_TYPES = {
  'image/jpeg': { extensions: ['.jpg', '.jpeg'], signature: Buffer.from([0xff, 0xd8, 0xff]) },
  'image/png': { extensions: ['.png'], signature: Buffer.from([0x89, 0x50, 0x4e, 0x47]) },
  'application/pdf': { extensions: ['.pdf'], signature: Buffer.from('%PDF-') },
};

const fileTypeError = (name) =>
  badRequest('FILE_TYPE', `"${name}" is not allowed. Use JPEG, PNG or PDF files.`);

/** Returns the lowercase extension of a file name. */
export const extensionOf = (name) => extname(name).toLowerCase();

/** Throws 400 FILE_TYPE unless the declared type is allowed and the extension fits it. */
export function assertDeclaredType({ originalname, mimetype }) {
  const isAllowed =
    Object.hasOwn(FILE_TYPES, mimetype) &&
    FILE_TYPES[mimetype].extensions.includes(extensionOf(originalname));
  if (!isAllowed) throw fileTypeError(originalname);
}

/** Throws 400 FILE_TYPE unless the stored file starts like its declared type. */
export async function assertContent({ path, originalname, mimetype }) {
  const { signature } = FILE_TYPES[mimetype];
  const file = await open(path);
  try {
    const { buffer } = await file.read(Buffer.alloc(signature.length), 0, signature.length, 0);
    if (!buffer.equals(signature)) throw fileTypeError(originalname);
  } finally {
    await file.close();
  }
}
