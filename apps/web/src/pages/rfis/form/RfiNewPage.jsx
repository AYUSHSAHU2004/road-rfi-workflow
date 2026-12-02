import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { rfiKeys } from '../../../api/hooks/useRfis.js';
import { createDraft, submitRfi, uploadFiles } from '../../../api/rfis.js';
import FilePicker from '../../../components/files/FilePicker.jsx';
import Card from '../../../components/ui/Card.jsx';
import EmptyState from '../../../components/ui/EmptyState.jsx';
import PageHeader from '../../../components/ui/PageHeader.jsx';
import Spinner from '../../../components/ui/Spinner.jsx';
import { useToast } from '../../../components/ui/ToastContext.js';
import { isValidChainage, parseChainage } from '../../../lib/chainage.js';
import { findFileErrors } from '../../../lib/files.js';
import { usePackage } from '../../../packages/PackageContext.js';
import RfiForm from './RfiForm.jsx';

const readChainage = (text) => (text && isValidChainage(text) ? parseChainage(text) : null);

/** Layer and stretch given in the address, for example by the strip view; empty when not given. */
function usePrefill() {
  const [params] = useSearchParams();
  return {
    layerCode: params.get('layer') ?? '',
    chFrom: readChainage(params.get('from')),
    chTo: readChainage(params.get('to')),
  };
}

/** What of an error can travel to the edit page. */
const toPlainError = ({ code, message, details }) => ({ code, message, details });

function NewRfi({ pkg }) {
  const prefill = usePrefill();
  // Stays the same when the switcher changes, so that a started form keeps its package.
  const [initial] = useState({
    packageId: String(pkg.id),
    ...prefill,
    description: '',
  });
  const [files, setFiles] = useState([]);
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();

  /** Uploads and submits a draft that exists now. */
  const finishDraft = async (draft, submit) => {
    if (files.length > 0) await uploadFiles(draft.id, files);
    return submit ? submitRfi(draft.id) : draft;
  };

  const handleSave = async (input, submit) => {
    const draft = await createDraft(input);
    try {
      const rfi = await finishDraft(draft, submit);
      return () => {
        toast.success(submit ? `Submitted as ${rfi.displayNo}` : `${rfi.displayNo} saved`);
        navigate(`/rfis/${rfi.id}`, { replace: true });
      };
    } catch (err) {
      // The draft is saved, so the user goes on with it and cannot create it twice.
      return () => {
        toast.info(
          submit ? `Saved as ${draft.displayNo}, not submitted` : `Saved as ${draft.displayNo}`,
        );
        const state = { error: toPlainError(err) };
        navigate(`/rfis/${draft.id}/edit`, { replace: true, state });
      };
    } finally {
      queryClient.invalidateQueries({ queryKey: rfiKeys.all });
    }
  };

  return (
    <RfiForm
      initial={initial}
      isDirty={files.length > 0}
      canSave={findFileErrors(files).length === 0}
      onSave={handleSave}
    >
      <Card title="Attachments">
        <FilePicker files={files} onChange={setFiles} />
      </Card>
    </RfiForm>
  );
}

/** Creates an RFI on the selected package. */
export default function RfiNewPage() {
  const { selected, isLoading } = usePackage();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="New RFI" subtitle="Ask for an inspection of finished work" />
      {isLoading && <Spinner />}
      {selected && <NewRfi pkg={selected} />}
      {!isLoading && !selected && (
        <EmptyState
          title="You have no package"
          text="Ask an admin to assign one to your company."
        />
      )}
    </div>
  );
}
