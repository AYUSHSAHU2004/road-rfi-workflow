import { useState } from 'react';
import { useAttachments, useRfiMutation } from '../../../api/hooks/useRfis.js';
import { deleteAttachment, downloadAttachment, uploadFiles } from '../../../api/rfis.js';
import { useAuth } from '../../../auth/AuthContext.js';
import FilePicker from '../../../components/files/FilePicker.jsx';
import Button from '../../../components/ui/Button.jsx';
import Card from '../../../components/ui/Card.jsx';
import ConfirmDialog from '../../../components/ui/ConfirmDialog.jsx';
import ErrorBanner from '../../../components/ui/ErrorBanner.jsx';
import Icon from '../../../components/ui/Icon.jsx';
import Spinner from '../../../components/ui/Spinner.jsx';
import { useToast } from '../../../components/ui/ToastContext.js';
import { findFileErrors, formatFileSize, saveFile } from '../../../lib/files.js';
import { formatDateTimeIST } from '../../../lib/format.js';

/** One file. Its link fetches it with the login, so a plain address would not work. */
function Attachment({ file, canDelete, onDelete, onError }) {
  const [isLoading, setIsLoading] = useState(false);

  const handleDownload = async () => {
    setIsLoading(true);
    try {
      saveFile(await downloadAttachment(file.id), file.originalName);
    } catch (err) {
      onError(err);
    }
    setIsLoading(false);
  };

  return (
    <li className="flex items-center gap-3 py-2 text-sm">
      <Icon name="file" className="text-slate-400" />
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={handleDownload}
          disabled={isLoading}
          className="max-w-full truncate rounded font-medium text-brand-700 underline disabled:opacity-60"
        >
          {file.originalName}
        </button>
        <p className="text-slate-500">
          {formatFileSize(file.sizeBytes)}, {file.uploadedBy.name},{' '}
          {formatDateTimeIST(file.uploadedAt)}
        </p>
      </div>
      {canDelete && (
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Delete ${file.originalName}`}
          onClick={onDelete}
        >
          Delete
        </Button>
      )}
    </li>
  );
}

/** Adds files to the RFI at once. */
function Upload({ rfiId, onError }) {
  const [files, setFiles] = useState([]);
  const toast = useToast();
  const upload = useRfiMutation({
    mutationFn: (chosen) => uploadFiles(rfiId, chosen),
    onSuccess: () => {
      setFiles([]);
      toast.success('Files uploaded');
    },
    onError,
  });

  const handleUpload = () => {
    onError(null);
    upload.mutate(files);
  };
  return (
    <div className="space-y-3">
      <FilePicker files={files} onChange={setFiles} disabled={upload.isPending} />
      {files.length > 0 && (
        <Button
          variant="secondary"
          loading={upload.isPending}
          disabled={findFileErrors(files).length > 0}
          onClick={handleUpload}
        >
          Upload
        </Button>
      )}
    </div>
  );
}

/**
 * Files of an RFI: download, and add or delete while the API allows it.
 * @param {{ rfiId: number, children?: import('react').ReactNode }} props children replace the
 *   upload, for a form that uploads when it is saved
 */
export default function AttachmentsCard({ rfiId, children }) {
  const { user } = useAuth();
  const attachments = useAttachments(rfiId);
  const [error, setError] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const toast = useToast();
  const remove = useRfiMutation({
    mutationFn: (file) => deleteAttachment(file.id),
    onSuccess: (_result, file) => {
      setToDelete(null);
      toast.success(`${file.originalName} deleted`);
    },
    onError: (err) => {
      setToDelete(null);
      setError(err);
    },
  });
  const { items = [], canUpload = false } = attachments.data ?? {};

  const handleDelete = () => {
    setError(null);
    remove.mutate(toDelete);
  };

  return (
    <Card title="Attachments">
      <ErrorBanner error={error ?? attachments.error} />
      {attachments.isPending && <Spinner />}
      {attachments.isSuccess && items.length === 0 && (
        <p className="text-sm text-slate-500">No files yet.</p>
      )}
      <ul className="divide-y divide-slate-100">
        {items.map((file) => (
          <Attachment
            key={file.id}
            file={file}
            canDelete={canUpload && file.uploadedBy.id === user.id}
            onDelete={() => setToDelete(file)}
            onError={setError}
          />
        ))}
      </ul>
      {canUpload && (
        <div className="mt-4 border-t border-slate-200 pt-4">
          {children ?? <Upload rfiId={rfiId} onError={setError} />}
        </div>
      )}
      <ConfirmDialog
        open={toDelete !== null}
        title="Delete file"
        message={`${toDelete?.originalName} will be deleted for good.`}
        confirmLabel="Delete"
        variant="danger"
        loading={remove.isPending}
        onConfirm={handleDelete}
        onCancel={() => setToDelete(null)}
      />
    </Card>
  );
}
