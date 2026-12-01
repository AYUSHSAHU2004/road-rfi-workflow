import { formatChainage } from '@rfi/shared';
import { seedOnce } from '../seedHelpers.js';

/** One CREATE entry per seeded RFI, by the person who raised it. */
export const seed = seedOnce('audit_log', async (trx) => {
  const rfis = await trx('rfis').orderBy('created_at');

  const rows = rfis.map((rfi) => ({
    entity: 'rfi',
    entity_id: String(rfi.id),
    action: 'CREATE',
    new_value: {
      rfiNo: rfi.rfi_no,
      revision: rfi.revision,
      chFrom: formatChainage(rfi.ch_from),
      chTo: formatChainage(rfi.ch_to),
    },
    actor_id: rfi.raised_by,
    at: rfi.created_at,
  }));
  await trx('audit_log').insert(rows);
});
