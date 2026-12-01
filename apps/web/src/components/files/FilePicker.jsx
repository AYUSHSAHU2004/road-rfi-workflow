import { useEffect, useState } from 'react';
import {
  ACCEPTED_FILES,
  findFileErrors,
  formatFileSize,
  isImage,
  MAX_FILE_MB,
  MAX_FILES,
} from '../../lib/files.js';
import Field from '../ui/Field.jsx';
import Icon from '../ui/Icon.jsx';

/** Address of a local file, as long as it is shown. */
function usePreviewUrl(file) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!isImage(file)) return undefined;
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  return url;
}

function SelectedFile({ file, onRemove }) {
  const previewUrl = usePreviewUrl(file);
  return (
    <li className="flex items-center gap-3 rounded-md border border-slate-200 p-2 text-sm">
      {previewUrl ? (
        <img src={previewUrl} alt="" className="h-12 w-12 rounded object-cover" />
      ) : (
        <span className="flex h-12 w-12 items-center justify-center rounded bg-slate-100 text-slate-500">
          <Icon name="file" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate">{file.name}</span>
        <span className="text-slate-500">{formatFileSize(file.size)}</span>
      </span>
      <button
        type="button"
        aria-label={`Remove ${file.name}`}
        onClick={onRemove}
        className="rounded p-1 text-slate-500 hover:bg-slate-100"
      >
        <Icon name="close" className="h-4 w-4" />
      </button>
    </li>
  );
}

/**
 * Chooses photos and reports, with previews. Files with errors stay listed until they are removed.
 * @param {{ files: File[], onChange: (files: File[]) => void, disabled?: boolean }} props
 */
export default function FilePicker({ files, onChange, disabled = false }) {
  const errors = findFileErrors(files);

  const handleChange = (event) => {
    onChange([...files, ...event.target.files]);
    event.target.value = '';
  };
  const remove = (file) => onChange(files.filter((other) => other !== file));

  return (
    <div className="space-y-3">
      <Field
        label="Photos and reports"
        error={errors.join('. ')}
        hint={`JPEG, PNG or PDF, up to ${MAX_FILES} files of ${MAX_FILE_MB} MB`}
      >
        {(props) => (
          <input
            type="file"
            multiple
            accept={ACCEPTED_FILES}
            disabled={disabled}
            onChange={handleChange}
            className="block w-full text-sm text-transparent file:mr-4 file:h-10 file:rounded-md file:border file:border-solid file:border-slate-300 file:bg-white file:px-4 file:text-sm file:font-medium file:text-slate-800 hover:file:bg-slate-50"
            {...props}
          />
        )}
      </Field>
      {files.length > 0 && (
        <ul aria-label="Selected files" className="grid gap-2 sm:grid-cols-2">
          {files.map((file, i) => (
            <SelectedFile key={`${i} ${file.name}`} file={file} onRemove={() => remove(file)} />
          ))}
        </ul>
      )}
    </div>
  );
}
