import Alert from '../../../components/ui/Alert.jsx';
import Card from '../../../components/ui/Card.jsx';
import { formatDateTimeIST } from '../../../lib/format.js';

function Item({ label, children }) {
  return (
    <div>
      <dt className="text-sm font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-line break-words text-sm">{children}</dd>
    </div>
  );
}

/** Texts and times of an RFI; what is not there yet is left out. */
export default function DetailsCard({ rfi }) {
  const items = [
    ['Description', rfi.description],
    ['Submitted', rfi.submittedAt && formatDateTimeIST(rfi.submittedAt)],
    ['Assigned engineer', rfi.assignedEngineer?.name],
    ['Site visit', rfi.scheduledAt && formatDateTimeIST(rfi.scheduledAt)],
    ['Note for the visit', rfi.scheduleNote],
    ['Inspected', rfi.inspectedAt && formatDateTimeIST(rfi.inspectedAt)],
    ['Inspection notes', rfi.inspectionNotes],
    ['Decided', rfi.decidedAt && `${formatDateTimeIST(rfi.decidedAt)} by ${rfi.decidedBy.name}`],
    ['Remarks', rfi.decisionRemarks],
    ['Revoked', rfi.revokedAt && `${formatDateTimeIST(rfi.revokedAt)} by ${rfi.revokedBy.name}`],
    ['Lab test', rfi.labTestRef],
  ].filter(([, value]) => value);

  return (
    <Card title="Details">
      {rfi.revokeReason && (
        <div className="mb-5">
          <Alert kind="error" title="Reason the approval was revoked">
            {rfi.revokeReason}
          </Alert>
        </div>
      )}
      {rfi.rejectReason && (
        <div className="mb-5">
          <Alert kind="error" title="Reason for the rejection">
            {rfi.rejectReason}
          </Alert>
        </div>
      )}
      <dl className="grid gap-4 sm:grid-cols-2">
        {items.map(([label, value]) => (
          <Item key={label} label={label}>
            {value}
          </Item>
        ))}
      </dl>
    </Card>
  );
}
