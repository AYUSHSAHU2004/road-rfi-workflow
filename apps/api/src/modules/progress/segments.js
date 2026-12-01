import { contains, isApprovedLike, RFI_STATUS, splitAt, STRIP_STATUS } from '@rfi/shared';

/** Strip statuses from the one that wins to the one that gives way. */
const PRIORITY = [STRIP_STATUS.APPROVED, STRIP_STATUS.UNDER_INSPECTION, STRIP_STATUS.REJECTED];

/** Returns how one RFI shows in the strip. Drafts are never in it. */
function toStripStatus(status) {
  if (isApprovedLike(status)) return STRIP_STATUS.APPROVED;
  return status === RFI_STATUS.REJECTED ? STRIP_STATUS.REJECTED : STRIP_STATUS.UNDER_INSPECTION;
}

/** Chooses one status for a piece of road from all RFIs on it. */
function chooseStatus(rfis) {
  const found = rfis.map((rfi) => toStripStatus(rfi.status));
  return PRIORITY.find((status) => found.includes(status)) ?? STRIP_STATUS.NOT_STARTED;
}

/** Joins neighbours with the same status and collects their RFIs. */
function mergeNeighbours(segments) {
  const merged = [];
  for (const segment of segments) {
    const last = merged.at(-1);
    if (last?.status === segment.status) {
      last.to = segment.to;
      last.rfiIds = [...new Set([...last.rfiIds, ...segment.rfiIds])];
    } else {
      merged.push(segment);
    }
  }
  return merged;
}

/**
 * Cuts one layer of a package into segments with one status each, without gaps or overlaps.
 * `rfiIds` lists every RFI on the segment, also those that did not decide its status.
 * @param {{ from: number, to: number }} bounds the package
 * @param {Array<{ id: number, from: number, to: number, status: string }>} rfis no drafts
 * @returns {Array<{ from: number, to: number, status: string, rfiIds: number[] }>}
 * @example buildSegments({ from: 0, to: 900 }, [{ id: 7, from: 0, to: 300, status: 'APPROVED' }])
 * // [{ from: 0, to: 300, status: 'APPROVED', rfiIds: [7] },
 * //  { from: 300, to: 900, status: 'NOT_STARTED', rfiIds: [] }]
 */
export function buildSegments(bounds, rfis) {
  const pieces = splitAt(
    bounds,
    rfis.flatMap((rfi) => [rfi.from, rfi.to]),
  );
  const segments = pieces.map((piece) => {
    const onPiece = rfis.filter((rfi) => contains(rfi, piece));
    return { ...piece, status: chooseStatus(onPiece), rfiIds: onPiece.map((rfi) => rfi.id) };
  });
  return mergeNeighbours(segments);
}
