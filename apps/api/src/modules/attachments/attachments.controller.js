import { notFound } from '../../common/errors.js';
import * as attachmentsService from './attachments.service.js';
import { UPLOAD_DIR } from './storage.js';

const NON_ASCII_OR_QUOTE = /[^\x20-\x7e]|["\\]/g;
const NOT_IN_RFC_5987 = /['()*]/g;

/** Builds an inline Content-Disposition that keeps any file name. */
function inlineDisposition(name) {
  const fallback = name.replace(NON_ASCII_OR_QUOTE, '_');
  const encoded = encodeURIComponent(name.toWellFormed()).replace(
    NOT_IN_RFC_5987,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `inline; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

/** Middleware: refuses an upload before its files are read. */
export async function checkCanUpload(req, res, next) {
  await attachmentsService.assertCanUpload(req.user, req.params.id);
  next();
}

/** POST /rfis/:id/attachments */
export async function upload(req, res) {
  const { user, params, files = [], id: requestId } = req;
  const items = await attachmentsService.addAttachments(user, params.id, files, requestId);
  res.status(201).json({ items });
}

/** GET /rfis/:id/attachments */
export async function list(req, res) {
  res.json(await attachmentsService.listAttachments(req.user, req.params.id));
}

/** GET /attachments/:attachmentId/download */
export async function download(req, res, next) {
  const file = await attachmentsService.getFile(req.user, req.params.attachmentId);
  const headers = {
    'Content-Type': file.mime,
    'Content-Disposition': inlineDisposition(file.originalName),
    'Cache-Control': 'private, no-cache',
  };
  res.sendFile(file.storedName, { root: UPLOAD_DIR, headers, cacheControl: false }, (err) => {
    if (err?.code === 'ENOENT') next(notFound('FILE_MISSING', 'The file is no longer stored'));
    else if (err && !res.headersSent) next(err);
  });
}

/** DELETE /attachments/:attachmentId */
export async function remove(req, res) {
  await attachmentsService.deleteAttachment(req.user, req.params.attachmentId, req.id);
  res.status(204).end();
}
