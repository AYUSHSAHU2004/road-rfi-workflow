import { useParams } from 'react-router-dom';
import { useRfi } from '../../../api/hooks/useRfis.js';
import Alert from '../../../components/ui/Alert.jsx';
import AtRiskBadge from '../../../components/ui/AtRiskBadge.jsx';
import LayerBadge from '../../../components/ui/LayerBadge.jsx';
import Spinner from '../../../components/ui/Spinner.jsx';
import StatusChip from '../../../components/ui/StatusChip.jsx';
import { formatDateTimeIST } from '../../../lib/format.js';
import AttachmentsCard from './AttachmentsCard.jsx';
import AuditTimeline from './AuditTimeline.jsx';
import DetailsCard from './DetailsCard.jsx';
import RevisionChain from './RevisionChain.jsx';
import RfiActions from './RfiActions.jsx';
import RfiNotFound from './RfiNotFound.jsx';

/** Number, status, place and origin of an RFI. */
function Header({ rfi }) {
  return (
    <header className="mb-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">{rfi.displayNo}</h1>
        <StatusChip status={rfi.status} />
        <AtRiskBadge rfi={rfi} />
      </div>
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-700">
        <LayerBadge layer={rfi.layer} />
        <span>{rfi.package.code}</span>
        <span className="font-medium">
          {rfi.chFromLabel} – {rfi.chToLabel}
        </span>
        <span>{rfi.lengthM} m</span>
      </p>
      <p className="mt-1 text-sm text-slate-500">
        Raised by {rfi.raisedBy.name} on {formatDateTimeIST(rfi.createdAt)}
      </p>
    </header>
  );
}

/** Variant B: why the RFI is at risk and what clears it. */
function AtRiskBanner({ rfi }) {
  if (!rfi.atRisk) return null;
  return (
    <div className="mb-6">
      <Alert kind="warning" title="At risk: a layer below was revoked">
        <p>{rfi.atRiskReason}</p>
        <p className="mt-1">
          This work does not count as done and cannot be approved until the layers below are
          approved again on this stretch. It can still be rejected.
        </p>
      </Alert>
    </div>
  );
}

/** One RFI with everything about it, for all roles. */
export default function RfiDetailPage() {
  const { id } = useParams();
  const { data: rfi, error, refetch } = useRfi(id);

  if (error && !rfi) return <RfiNotFound error={error} />;
  if (!rfi) return <Spinner />;
  return (
    <>
      <Header rfi={rfi} />
      <AtRiskBanner rfi={rfi} />
      <RfiActions key={rfi.id} rfi={rfi} onRefresh={refetch} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <DetailsCard rfi={rfi} />
          <AttachmentsCard key={rfi.id} rfiId={rfi.id} />
        </div>
        <div className="space-y-6">
          <RevisionChain rfi={rfi} />
          <AuditTimeline rfi={rfi} />
        </div>
      </div>
    </>
  );
}
