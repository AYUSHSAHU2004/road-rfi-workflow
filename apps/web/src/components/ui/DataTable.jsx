import clsx from 'clsx';
import Icon from './Icon.jsx';
import SkeletonRows from './SkeletonRows.jsx';

const ARIA_SORT = { asc: 'ascending', desc: 'descending' };

const alignClass = (column) => (column.align === 'right' ? 'text-right' : 'text-left');

/** Button in a sortable header: the same column again turns the order round. */
function SortButton({ column, sort, onSort }) {
  const isSorted = sort?.column === column.key;
  const nextOrder = isSorted && sort.order === 'asc' ? 'desc' : 'asc';
  return (
    <button
      type="button"
      onClick={() => onSort({ column: column.key, order: nextOrder })}
      className="inline-flex items-center gap-1 rounded font-semibold uppercase hover:text-slate-900"
    >
      {column.header}
      <Icon
        name={isSorted && sort.order === 'desc' ? 'down' : 'up'}
        className={clsx('h-3.5 w-3.5', !isSorted && 'opacity-0')}
      />
    </button>
  );
}

function HeaderCell({ column, sort, onSort }) {
  const isSorted = column.sortable && sort?.column === column.key;
  return (
    <th
      scope="col"
      aria-sort={isSorted ? ARIA_SORT[sort.order] : undefined}
      className={clsx(
        'whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-600',
        alignClass(column),
      )}
    >
      {column.sortable ? <SortButton column={column} sort={sort} onSort={onSort} /> : column.header}
    </th>
  );
}

/** Row; with onClick it can also be opened with the keyboard. */
function Row({ row, columns, onClick, className }) {
  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && event.target === event.currentTarget) onClick(row);
  };
  const interaction = onClick && {
    tabIndex: 0,
    onClick: () => onClick(row),
    onKeyDown: handleKeyDown,
  };
  return (
    <tr className={clsx(onClick && 'cursor-pointer hover:bg-slate-50', className)} {...interaction}>
      {columns.map((column) => (
        <td key={column.key} className={clsx('px-4 py-3 text-sm', alignClass(column))}>
          {column.render ? column.render(row) : row[column.key]}
        </td>
      ))}
    </tr>
  );
}

/**
 * Table with sortable headers, loading rows and an empty state.
 * @param {{
 *   caption: string,
 *   columns: Array<{
 *     key: string,
 *     header: string,
 *     render?: (row: object) => import('react').ReactNode,
 *     sortable?: boolean,
 *     align?: 'left' | 'right',
 *   }>,
 *   rows: object[],
 *   rowKey?: (row: object) => string | number,
 *   rowClassName?: (row: object) => string | undefined,
 *   sort?: { column: string, order: 'asc' | 'desc' },
 *   onSort?: (sort: { column: string, order: 'asc' | 'desc' }) => void,
 *   onRowClick?: (row: object) => void,
 *   loading?: boolean,
 *   empty?: import('react').ReactNode,
 * }} props caption is read by screen readers only
 */
export default function DataTable({
  caption,
  columns,
  rows,
  rowKey = (row) => row.id,
  rowClassName,
  sort,
  onSort,
  onRowClick,
  loading = false,
  empty = null,
}) {
  if (!loading && rows.length === 0) return empty;

  return (
    <div
      className="overflow-x-auto rounded-lg border border-slate-200 bg-white"
      aria-busy={loading}
    >
      <table className="min-w-full divide-y divide-slate-200">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-slate-50">
          <tr>
            {columns.map((column) => (
              <HeaderCell key={column.key} column={column} sort={sort} onSort={onSort} />
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {loading ? (
            <SkeletonRows columns={columns.length} />
          ) : (
            rows.map((row) => (
              <Row
                key={rowKey(row)}
                row={row}
                columns={columns}
                onClick={onRowClick}
                className={rowClassName?.(row)}
              />
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
