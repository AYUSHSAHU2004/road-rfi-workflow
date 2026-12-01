import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import multer from 'multer';
import { AppError, badRequest } from '../../common/errors.js';
import { assertDeclaredType, extensionOf } from './fileTypes.js';
import { UPLOAD_DIR } from './storage.js';

const FIELD = 'files';
const MAX_FILES = 5;
const MAX_FILE_MB = 10;
const BYTES_PER_MB = 1024 * 1024;

const storage = multer.diskStorage({
  destination: (req, file, callback) => {
    mkdir(UPLOAD_DIR, { recursive: true }).then(() => callback(null, UPLOAD_DIR), callback);
  },
  filename: (req, file, callback) => {
    callback(null, `${randomUUID()}${extensionOf(file.originalname)}`);
  },
});

/** Refuses a file by its declared type before it is stored. */
function fileFilter(req, file, callback) {
  // Browsers send file names in UTF-8, which multer reads as Latin-1.
  file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
  try {
    assertDeclaredType(file);
    callback(null, true);
  } catch (err) {
    callback(err);
  }
}

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_FILE_MB * BYTES_PER_MB },
}).array(FIELD, MAX_FILES);

/** Turns an error of multer or its parser into an AppError. */
function toUploadError(err) {
  if (err.code === 'LIMIT_FILE_SIZE') {
    return new AppError(413, 'FILE_TOO_LARGE', `A file may have at most ${MAX_FILE_MB} MB`);
  }
  if (err instanceof multer.MulterError) {
    return badRequest('INVALID_UPLOAD', `Send up to ${MAX_FILES} files in the field "${FIELD}"`);
  }
  // Errors with a code come from the file system; the parser's errors have none.
  const isUnreadable = !(err instanceof AppError) && err.code === undefined;
  return isUnreadable ? badRequest('INVALID_UPLOAD', 'The upload could not be read') : err;
}

/** Middleware: stores the uploaded files and lists them in req.files. */
export function receiveFiles(req, res, next) {
  upload(req, res, (err) => next(err && toUploadError(err)));
}
