const NUMBER_DIGITS = 4;

/**
 * Builds an RFI number, for example "PKG-1/GSB/0042".
 * @param {string} packageCode
 * @param {string} layerCode
 * @param {number} no
 */
export function formatRfiNo(packageCode, layerCode, no) {
  return `${packageCode}/${layerCode}/${String(no).padStart(NUMBER_DIGITS, '0')}`;
}

/**
 * Returns the revision after the highest one. Lock the revisions first (repo.lockRevisions).
 * @param {Array<{ revision: number }>} chain all revisions of one RFI number
 */
export function nextRevisionNo(chain) {
  return Math.max(...chain.map((rfi) => rfi.revision)) + 1;
}

/**
 * Takes the next number of a package and layer. The row of the sequence stays locked until the
 * transaction ends: concurrent submits wait, and a rolled back one leaves no gap.
 * @param {import('knex').Knex.Transaction} trx
 * @param {{ packageId: number, packageCode: string, layerId: number, layerCode: string }} target
 * @returns {Promise<string>}
 */
export async function nextRfiNo(trx, { packageId, packageCode, layerId, layerCode }) {
  const { rows } = await trx.raw(
    `INSERT INTO rfi_number_seq (package_id, layer_id, next_no) VALUES (?, ?, 2)
     ON CONFLICT (package_id, layer_id) DO UPDATE SET next_no = rfi_number_seq.next_no + 1
     RETURNING next_no - 1 AS no`,
    [packageId, layerId],
  );
  return formatRfiNo(packageCode, layerCode, rows[0].no);
}
