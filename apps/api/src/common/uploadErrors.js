import multer from 'multer';
import { AppError, badRequest } from './errors.js';

/**
 * Runs a multer middleware and turns its errors into AppErrors.
 * @param {import('express').RequestHandler} upload multer middleware
 * @param {{ maxMb: number, hint: string }} texts hint tells how to send files correctly
 * @returns {import('express').RequestHandler}
 */
export function withUploadErrors(upload, { maxMb, hint }) {
  const toUploadError = (err) => {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return new AppError(413, 'FILE_TOO_LARGE', `A file may have at most ${maxMb} MB`);
    }
    if (err instanceof multer.MulterError) return badRequest('INVALID_UPLOAD', hint);
    // Errors with a code come from the file system; the parser's errors have none.
    const isUnreadable = !(err instanceof AppError) && err.code === undefined;
    return isUnreadable ? badRequest('INVALID_UPLOAD', 'The upload could not be read') : err;
  };

  return (req, res, next) => upload(req, res, (err) => next(err && toUploadError(err)));
}
