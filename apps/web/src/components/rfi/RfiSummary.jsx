/**
 * The facts of an RFI that a decision is about.
 * @param {{ rfi: object }} props
 */
export default function RfiSummary({ rfi }) {
  const items = [
    ['RFI', rfi.displayNo],
    ['Layer', `${rfi.layer.code} – ${rfi.layer.name}`],
    ['Chainage', `${rfi.chFromLabel} – ${rfi.chToLabel} (${rfi.lengthM} m)`],
    ['Raised by', rfi.raisedBy.name],
    ['Inspection notes', rfi.inspectionNotes],
  ].filter(([, value]) => value);

  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-md bg-slate-50 p-3 text-sm">
      {items.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-slate-500">{label}</dt>
          <dd className="whitespace-pre-line break-words font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
