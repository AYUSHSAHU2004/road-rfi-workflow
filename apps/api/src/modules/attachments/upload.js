import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import multer from 'multer';
import { withUploadErrors } from '../../common/uploadErrors.js';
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

/** Middleware: stores the uploaded files and lists them in req.files. */
export const receiveFiles = withUploadErrors(upload, {
  maxMb: MAX_FILE_MB,
  hint: `Send up to ${MAX_FILES} files in the field "${FIELD}"`,
});
