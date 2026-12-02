/**
 * Variant B: marks an RFI whose layer below was revoked; nothing when it is not at risk.
 * @param {{ rfi: { atRisk?: boolean, atRiskReason?: string | null } }} props
 */
export default function AtRiskBadge({ rfi }) {
  if (!rfi.atRisk) return null;
  return (
    <span
      title={rfi.atRiskReason ?? undefined}
      className="inline-flex items-center whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-red-800 ring-1 ring-inset ring-red-300"
    >
      At risk
    </span>
  );
}
