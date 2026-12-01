/**
 * Grey table rows while data is loading.
 * @param {{ rows?: number, columns: number }} props
 */
export default function SkeletonRows({ rows = 5, columns }) {
  return Array.from({ length: rows }, (_, row) => (
    <tr key={row} aria-hidden="true">
      {Array.from({ length: columns }, (_cell, column) => (
        <td key={column} className="px-4 py-3">
          <div className="h-4 animate-pulse rounded bg-slate-200" />
        </td>
      ))}
    </tr>
  ));
}
