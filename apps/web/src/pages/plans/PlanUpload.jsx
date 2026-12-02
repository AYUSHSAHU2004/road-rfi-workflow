import clsx from 'clsx';
import { useId, useState } from 'react';
import { describeSave, useUploadPlan } from '../../api/hooks/usePlans.js';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import ErrorBanner from '../../components/ui/ErrorBanner.jsx';
import Icon from '../../components/ui/Icon.jsx';
import { downloadCsv } from '../../lib/csv.js';
import { readText } from '../../lib/files.js';
import { parsePlanCsv, planTemplate } from '../../lib/planCsv.js';

/** Tells how many lines are wrong. */
const describeBadLines = (count) =>
  `${count} ${count === 1 ? 'line has' : 'lines have'} errors. Fix them and upload the file again.`;

/** Errors by line: those of the preview, and those the API sent back. */
function errorsByLine(problems, error) {
  const all = [...problems, ...(error?.code === 'PLAN_INVALID' ? error.details.rows : [])];
  const map = new Map();
  all.forEach(({ line, errors }) => map.set(line, [...(map.get(line) ?? []), ...errors]));
  return map;
}

function Preview({ rows, errors }) {
  const lines = new Set(rows.map(({ line }) => line));
  const others = [...errors].filter(([line]) => !lines.has(line));
  return (
    <div className="space-y-3">
      {others.map(([line, messages]) => (
        <Alert key={line} kind="error">
          Line {line}: {messages.join('; ')}
        </Alert>
      ))}
      <div className="max-h-96 overflow-auto rounded-md border border-slate-200">
        <table className="min-w-full text-sm">
          <caption className="sr-only">Rows of the file</caption>
          <thead className="sticky top-0 bg-slate-50 text-left text-xs uppercase text-slate-600">
            <tr>
              {['Line', 'Package', 'Layer', 'Month', 'Planned km', 'Problems'].map((header) => (
                <th key={header} scope="col" className="px-3 py-2 font-semibold">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => {
              const messages = errors.get(row.line);
              return (
                <tr
                  key={row.line}
                  data-invalid={messages ? 'true' : undefined}
                  className={clsx(messages && 'bg-red-50')}
                >
                  <td className="px-3 py-1.5 tabular-nums text-slate-500">{row.line}</td>
                  <td className="px-3 py-1.5">{row.package}</td>
                  <td className="px-3 py-1.5">{row.layer}</td>
                  <td className="px-3 py-1.5">{row.month}</td>
                  <td className="px-3 py-1.5 tabular-nums">{row.plannedKm}</td>
                  <td className="px-3 py-1.5 text-red-800">{messages?.join('; ')}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Upload of a plan CSV: choose or drop a file, see its rows, then save all of them or none.
 * @param {{ pkg: { code: string }, layerCodes: string[], month: string }} props for the template
 */
export default function PlanUpload({ pkg, layerCodes, month }) {
  const inputId = useId();
  const [file, setFile] = useState(null);
  const [parsed, setParsed] = useState(null);
  const [isOver, setIsOver] = useState(false);
  const upload = useUploadPlan();

  const choose = async (chosen) => {
    if (!chosen) return;
    upload.reset();
    setFile(chosen);
    setParsed(parsePlanCsv(await readText(chosen)));
  };
  const handleDrop = (event) => {
    event.preventDefault();
    setIsOver(false);
    choose(event.dataTransfer.files[0]);
  };
  const errors = parsed && errorsByLine(parsed.problems, upload.error);
  const template = () =>
    downloadCsv(`plan-template-${pkg.code}.csv`, planTemplate(pkg.code, layerCodes, month));

  return (
    <Card
      title="Upload a plan"
      actions={
        <Button variant="ghost" size="sm" onClick={template}>
          <Icon name="file" className="h-4 w-4" />
          Download template
        </Button>
      }
    >
      <div className="space-y-4">
        <label
          htmlFor={inputId}
          onDragOver={(event) => {
            event.preventDefault();
            setIsOver(true);
          }}
          onDragLeave={() => setIsOver(false)}
          onDrop={handleDrop}
          className={clsx(
            'flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed px-6 py-8 text-center text-sm',
            isOver ? 'border-brand-600 bg-brand-50' : 'border-slate-300 hover:bg-slate-50',
          )}
        >
          <Icon name="calendar" className="h-6 w-6 text-slate-500" />
          <span className="font-medium">
            {file ? file.name : 'Drop a CSV file here, or click to choose one'}
          </span>
          <span className="text-slate-500">
            Columns package, layer, month (YYYY-MM), planned_km. All rows are saved, or none.
          </span>
        </label>
        <input
          id={inputId}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          aria-label="Plan file"
          onChange={(event) => choose(event.target.files[0])}
        />
        {upload.isSuccess && (
          <Alert kind="success" title="Plan saved">
            {describeSave(upload.data)}
          </Alert>
        )}
        {upload.error && upload.error.code !== 'PLAN_INVALID' && (
          <ErrorBanner error={upload.error} />
        )}
        {upload.error?.code === 'PLAN_INVALID' && (
          <Alert kind="error" title="Nothing was saved">
            {describeBadLines(upload.error.details.rows.length)}
          </Alert>
        )}
        {parsed && <Preview rows={parsed.rows} errors={errors} />}
        {parsed && (
          <div className="flex justify-end">
            <Button loading={upload.isPending} onClick={() => upload.mutate(file)}>
              Upload {parsed.rows.length} rows
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
