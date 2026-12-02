import { RFI_STATUS } from '@rfi/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { rfiKeys, useRfi } from '../../../api/hooks/useRfis.js';
import { submitRfi, updateDraft, uploadFiles } from '../../../api/rfis.js';
import FilePicker from '../../../components/files/FilePicker.jsx';
import Alert from '../../../components/ui/Alert.jsx';
import ButtonLink from '../../../components/ui/ButtonLink.jsx';
import EmptyState from '../../../components/ui/EmptyState.jsx';
import PageHeader from '../../../components/ui/PageHeader.jsx';
import Spinner from '../../../components/ui/Spinner.jsx';
import { useToast } from '../../../components/ui/ToastContext.js';
import { findFileErrors } from '../../../lib/files.js';
import AttachmentsCard from '../detail/AttachmentsCard.jsx';
import RfiNotFound from '../detail/RfiNotFound.jsx';
import RfiForm from './RfiForm.jsx';

/** Tells what a revision is about: which RFI it repeats and why that one was rejected. */
function RevisionBanner({ rfi }) {
  const { data: source } = useRfi(rfi.parentRfiId);
  return (
    <div className="mb-6">
      <Alert kind="warning">
        <p>
          Revision R{rfi.revision} of {rfi.rfiNo} — fix the issue and submit again.
        </p>
        {source?.rejectReason && (
          <p className="mt-1">
            Engineer&apos;s reason: <strong>{source.rejectReason}</strong>
          </p>
        )}
      </Alert>
    </div>
  );
}

function EditRfi({ rfi }) {
  const [files, setFiles] = useState([]);
  const { state } = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();

  const handleSave = async (input, submit) => {
    try {
      const saved = await updateDraft(rfi.id, input);
      if (files.length > 0) {
        await uploadFiles(rfi.id, files);
        setFiles([]);
      }
      const result = submit ? await submitRfi(rfi.id) : saved;
      return () => {
        toast.success(submit ? `Submitted as ${result.displayNo}` : `${result.displayNo} saved`);
        navigate(`/rfis/${rfi.id}`);
      };
    } finally {
      queryClient.invalidateQueries({ queryKey: rfiKeys.all });
    }
  };

  const initial = {
    packageId: String(rfi.package.id),
    layerCode: rfi.layer.code,
    chFrom: rfi.chFrom,
    chTo: rfi.chTo,
    description: rfi.description ?? '',
  };
  return (
    <>
      {rfi.parentRfiId !== null && <RevisionBanner rfi={rfi} />}
      <RfiForm
        initial={initial}
        rfiId={rfi.id}
        initialError={state?.error ?? null}
        isTargetFixed={rfi.rfiNo !== null}
        isDirty={files.length > 0}
        canSave={findFileErrors(files).length === 0}
        onSave={handleSave}
      >
        <AttachmentsCard rfiId={rfi.id}>
          <FilePicker files={files} onChange={setFiles} />
        </AttachmentsCard>
      </RfiForm>
    </>
  );
}

/** Edits a draft. */
export default function RfiEditPage() {
  const { id } = useParams();
  const { data: rfi, error } = useRfi(id);

  if (error) return <RfiNotFound error={error} />;
  if (!rfi) return <Spinner />;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={`Edit ${rfi.displayNo}`} />
      {rfi.status === RFI_STATUS.DRAFT ? (
        <EditRfi key={rfi.id} rfi={rfi} />
      ) : (
        <EmptyState
          icon="lock"
          title="Only drafts can be edited"
          action={<ButtonLink to={`/rfis/${rfi.id}`}>Open {rfi.displayNo}</ButtonLink>}
        />
      )}
    </div>
  );
}
