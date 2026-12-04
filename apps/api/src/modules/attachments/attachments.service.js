import { clock } from '../../common/clock.js';
import { badRequest, forbidden, notFound, unprocessable } from '../../common/errors.js';
import { config } from '../../config.js';
import { db } from '../../db/knex.js';
import { record } from '../audit/audit.service.js';
import { auditContext, findVisible } from '../rfi/rfi.access.js';
import { assertCanAttach, canAttach } from './attachmentRule.js';
import * as repo from './attachments.repo.js';
import { assertContent } from './fileTypes.js';
import { removeFiles } from './storage.js';

function toDto(row) {
  return {
    id: row.id,
    originalName: row.original_name,
    mime: row.mime,
    sizeBytes: row.size_bytes,
    uploadedBy: { id: row.uploaded_by, name: row.uploaded_by_name },
    uploadedAt: row.uploaded_at,
  };
}

/** What the audit log keeps about an attachment. */
const toAuditValue = (row) => ({
  id: row.id,
  originalName: row.original_name,
  mime: row.mime,
  sizeBytes: row.size_bytes,
});

/** Audit entries in the trail of the RFI, so its history shows its files too. */
const auditEntry = (user, row, requestId) => ({
  ...auditContext(user, row.rfi_id, requestId),
  field: 'attachment',
});

/** Finds an attachment whose RFI the user may see, or throws 404. */
async function findVisibleAttachment(trx, user, id, options) {
  const attachment = await repo.findById(trx, id);
  if (!attachment) throw notFound('NOT_FOUND', 'Not found');
  const rfi = await findVisible(trx, user, attachment.rfi_id, options);
  return { attachment, rfi };
}

/** Deletes attachment rows and audits each. Returns the names of the files to remove. */
async function deleteRows(trx, user, ids, requestId) {
  const rows = await repo.deleteByIds(trx, ids);
  const entries = rows.map((row) => ({
    ...auditEntry(user, row, requestId),
    action: 'DELETE',
    oldValue: toAuditValue(row),
  }));
  if (entries.length > 0) await record(trx, entries);
  return rows.map((row) => row.stored_name);
}

/** Throws unless the user may upload to the RFI now; used before any file is read. */
export async function assertCanUpload(user, rfiId) {
  assertCanAttach(user, await findVisible(db, user, rfiId));
}

/** Throws 422 when the RFI would get more than MAX_FILES_PER_RFI files. */
async function assertRoomFor(trx, rfiId, count) {
  const { count: stored } = await trx('rfi_attachments').where({ rfi_id: rfiId }).count().first();
  const room = config.MAX_FILES_PER_RFI - Number(stored);
  if (count > room) {
    throw unprocessable(
      'TOO_MANY_FILES',
      `An RFI can have at most ${config.MAX_FILES_PER_RFI} files; ${Math.max(room, 0)} more can be added`,
      { maxFiles: config.MAX_FILES_PER_RFI, stored: Number(stored) },
    );
  }
}

/** Saves the rows of uploaded files. The lock keeps the RFI's status until the commit. */
function saveUploads(user, rfiId, files, requestId) {
  return db.transaction(async (trx) => {
    assertCanAttach(user, await findVisible(trx, user, rfiId, { forUpdate: true }));
    await assertRoomFor(trx, rfiId, files.length);
    const rows = await repo.insertAll(
      trx,
      files.map((file) => ({
        rfi_id: rfiId,
        original_name: file.originalname,
        stored_name: file.filename,
        mime: file.mimetype,
        size_bytes: file.size,
        uploaded_by: user.id,
        uploaded_at: clock.now(),
      })),
    );
    const entries = rows.map((row) => ({
      ...auditEntry(user, row, requestId),
      action: 'CREATE',
      newValue: toAuditValue(row),
    }));
    await record(trx, entries);
    return rows.map((row) => toDto({ ...row, uploaded_by_name: user.name }));
  });
}

/**
 * Adds uploaded files to an RFI. If anything fails, the files are removed again.
 * @param {object} user req.user
 * @param {number} rfiId
 * @param {Express.Multer.File[]} files
 * @param {string} requestId
 */
export async function addAttachments(user, rfiId, files, requestId) {
  try {
    if (files.length === 0) throw badRequest('NO_FILES', 'Choose at least one file');
    await Promise.all(files.map(assertContent));
    return await saveUploads(user, rfiId, files, requestId);
  } catch (err) {
    await removeFiles(files.map((file) => file.filename));
    throw err;
  }
}

/** Lists the attachments of an RFI and tells whether the user may add more now. */
export async function listAttachments(user, rfiId) {
  const rfi = await findVisible(db, user, rfiId);
  const rows = await repo.listByRfi(db, rfiId);
  return { items: rows.map(toDto), canUpload: canAttach(user, rfi) };
}

/** Returns what is needed to send a file the user may see. */
export async function getFile(user, id) {
  const { attachment } = await findVisibleAttachment(db, user, id);
  const { stored_name: storedName, original_name: originalName, mime } = attachment;
  return { storedName, originalName, mime };
}

/** Deletes an attachment. Only its uploader may, and only while they may still add files. */
export async function deleteAttachment(user, id, requestId) {
  const storedNames = await db.transaction(async (trx) => {
    const { attachment, rfi } = await findVisibleAttachment(trx, user, id, { forUpdate: true });
    if (attachment.uploaded_by !== user.id) {
      throw forbidden('NOT_UPLOADER', `Only ${attachment.uploaded_by_name} can delete this file`);
    }
    assertCanAttach(user, rfi);
    return deleteRows(trx, user, [id], requestId);
  });
  await removeFiles(storedNames);
}

/**
 * Deletes all attachment rows of an RFI that is being deleted.
 * @returns {Promise<string[]>} files to remove with removeFiles() after the commit
 */
export async function deleteAllOfRfi(trx, user, rfiId, requestId) {
  const rows = await repo.listByRfi(trx, rfiId);
  const ids = rows.map((row) => row.id);
  return deleteRows(trx, user, ids, requestId);
}
