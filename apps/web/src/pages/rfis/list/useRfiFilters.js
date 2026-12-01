import { RFI_STATUS } from '@rfi/shared';
import { useCallback, useMemo, useState } from 'react';
import { useLocation, useNavigationType, useSearchParams } from 'react-router-dom';
import { formatChainage, isValidChainage, parseChainage } from '../../../lib/chainage.js';

const DEFAULT_SORT = { column: 'action_needed', order: 'desc' };
const SORT_PATTERN = /^(\w+):(asc|desc)$/;
const STATUSES = Object.values(RFI_STATUS);

/** Reads a chainage of the address; anything unreadable is left out. */
const readChainage = (text) => (text && isValidChainage(text) ? parseChainage(text) : null);

const readPage = (text) => (/^[1-9]\d{0,6}$/.test(text ?? '') ? Number(text) : 1);

function readSort(text) {
  const match = text?.match(SORT_PATTERN);
  return match ? { column: match[1], order: match[2] } : DEFAULT_SORT;
}

/** Filters of the RFI list as they stand in the address. */
function readFilters(params) {
  const statuses = (params.get('status') ?? '').split(',');
  return {
    layer: params.get('layer') ?? '',
    statuses: STATUSES.filter((status) => statuses.includes(status)),
    from: readChainage(params.get('from')),
    to: readChainage(params.get('to')),
    q: params.get('q') ?? '',
    page: readPage(params.get('page')),
    sort: readSort(params.get('sort')),
  };
}

const writeChainage = (metres) => (metres === null ? '' : formatChainage(metres));

/** How each filter is written into the address; an empty text leaves it out. */
const WRITERS = {
  layer: (layer) => ['layer', layer],
  statuses: (statuses) => ['status', statuses.join()],
  from: (metres) => ['from', writeChainage(metres)],
  to: (metres) => ['to', writeChainage(metres)],
  q: (text) => ['q', text],
  page: (page) => ['page', page === 1 ? '' : String(page)],
  sort: ({ column, order }) => ['sort', `${column}:${order}`],
};

/**
 * Key that changes whenever the page is opened anew, for example by its link or with Back, but not
 * when a filter replaces the address.
 */
function useArrivalKey() {
  const { key } = useLocation();
  const isReplaced = useNavigationType() === 'REPLACE';
  const [arrivalKey, setArrivalKey] = useState(key);
  if (!isReplaced && key !== arrivalKey) setArrivalKey(key);
  return arrivalKey;
}

/**
 * Filters, order and page of the RFI list, kept in the address so they survive a reload.
 * @returns {{
 *   filters: object,
 *   change: (changes: object) => void,
 *   clear: () => void,
 *   arrivalKey: string,
 * }} change starts again with page 1, unless it changes the page itself. Inputs that hold their own
 *   text need arrivalKey as their key
 */
export function useRfiFilters() {
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => readFilters(params), [params]);

  const change = useCallback(
    (changes, replace = true) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          Object.entries({ page: 1, ...changes }).forEach(([name, value]) => {
            const [param, text] = WRITERS[name](value);
            if (text) next.set(param, text);
            else next.delete(param);
          });
          return next;
        },
        { replace },
      );
    },
    [setParams],
  );
  const clear = useCallback(
    () => change({ layer: '', statuses: [], from: null, to: null, q: '' }, false),
    [change],
  );
  return { filters, change, clear, arrivalKey: useArrivalKey() };
}

/** Turns filters into the query of GET /rfis. */
export function toListQuery(filters, packageId) {
  const { layer, statuses, from, to, q, page, sort } = filters;
  return {
    packageId,
    layerCode: layer,
    status: statuses.join(),
    from: writeChainage(from),
    to: writeChainage(to),
    q,
    page,
    sort: `${sort.column}:${sort.order}`,
  };
}

/** True if any filter narrows the list. */
export function hasFilters({ layer, statuses, from, to, q }) {
  return layer !== '' || statuses.length > 0 || from !== null || to !== null || q !== '';
}
