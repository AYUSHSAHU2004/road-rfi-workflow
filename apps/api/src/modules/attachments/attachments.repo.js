/** Query for attachments with the name of the uploader. */
function attachmentsWithUploader(trx) {
  return trx('rfi_attachments')
    .join('users', 'users.id', 'rfi_attachments.uploaded_by')
    .select('rfi_attachments.*', 'users.name as uploaded_by_name');
}

/** Inserts attachment rows and returns them. */
export function insertAll(trx, rows) {
  return trx('rfi_attachments').insert(rows).returning('*');
}

/** Finds an attachment by id. */
export function findById(trx, id) {
  return attachmentsWithUploader(trx).where('rfi_attachments.id', id).first();
}

/** Lists the attachments of an RFI, oldest first. */
export function listByRfi(trx, rfiId) {
  return attachmentsWithUploader(trx).where({ rfi_id: rfiId }).orderBy('rfi_attachments.id');
}

/** Deletes attachments by id and returns the rows they had. */
export function deleteByIds(trx, ids) {
  return trx('rfi_attachments').whereIn('id', ids).del().returning('*');
}
