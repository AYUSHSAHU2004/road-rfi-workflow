import { useState } from 'react';
import { describeSave, usePlanMonth, useUploadPlan } from '../../api/hooks/usePlans.js';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import ErrorBanner from '../../components/ui/ErrorBanner.jsx';
import Field from '../../components/ui/Field.jsx';
import { Input } from '../../components/ui/inputs.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import { useToast } from '../../components/ui/ToastContext.js';

/** Km of the stored plan by layer code, as text for the inputs. */
const toValues = (items) =>
  Object.fromEntries(items.map((item) => [item.layer.code, String(item.plannedKm)]));

/** Inputs for one month; keyed by package and month, so a new month starts fresh. */
function MonthTable({ pkg, layers, month, items }) {
  const [values, setValues] = useState(() => toValues(items));
  const upload = useUploadPlan();
  const toast = useToast();

  // Empty inputs are left out: the API adds and changes values but never deletes them.
  const rows = layers
    .filter(({ code }) => (values[code] ?? '').trim() !== '')
    .map(({ code }) => ({ package: pkg.code, layer: code, month, plannedKm: values[code].trim() }));
  const errorOf = (code) => {
    const line = rows.findIndex((row) => row.layer === code) + 1;
    return upload.error?.details?.rows?.find((row) => row.line === line)?.errors.join('; ');
  };
  const handleSave = () =>
    upload.mutate(rows, {
      onSuccess: (result) => toast.success(`Plan saved: ${describeSave(result)}`),
    });

  return (
    <div className="space-y-4">
      {upload.error && <ErrorBanner error={upload.error} />}
      <table className="min-w-full text-sm">
        <caption className="sr-only">Planned km in {month}</caption>
        <thead className="text-left text-xs uppercase text-slate-600">
          <tr>
            <th scope="col" className="py-2 pr-4 font-semibold">
              Layer
            </th>
            <th scope="col" className="py-2 font-semibold">
              Planned km
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {layers.map((layer) => (
            <tr key={layer.code}>
              <th scope="row" className="py-2 pr-4 text-left font-normal">
                <span className="font-mono font-semibold">{layer.code}</span>{' '}
                <span className="text-slate-500">{layer.name}</span>
              </th>
              <td className="py-2">
                <Input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.001"
                  aria-label={`${layer.code} planned km`}
                  aria-invalid={errorOf(layer.code) ? true : undefined}
                  className="max-w-40"
                  value={values[layer.code] ?? ''}
                  onChange={(event) => setValues({ ...values, [layer.code]: event.target.value })}
                />
                {errorOf(layer.code) && (
                  <p role="alert" className="mt-1 text-sm text-status-rejected">
                    {errorOf(layer.code)}
                  </p>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex justify-end">
        <Button loading={upload.isPending} disabled={rows.length === 0} onClick={handleSave}>
          Save {month}
        </Button>
      </div>
    </div>
  );
}

/**
 * The plan of one month of the selected package, layer by layer, to change in place.
 * @param {{ pkg: object, layers: object[], month: string, onMonthChange: (month: string) => void }} props
 */
export default function PlanGrid({ pkg, layers, month, onMonthChange }) {
  const { data: items, error, isPending } = usePlanMonth(pkg.id, month);
  return (
    <Card
      title="Edit one month"
      actions={
        <Field label="Month">
          {(props) => (
            <Input
              {...props}
              type="month"
              value={month}
              onChange={(event) => event.target.value && onMonthChange(event.target.value)}
            />
          )}
        </Field>
      }
    >
      <ErrorBanner error={error} />
      {isPending && <Spinner />}
      {items && (
        <MonthTable
          key={`${pkg.id} ${month}`}
          pkg={pkg}
          layers={layers}
          month={month}
          items={items}
        />
      )}
    </Card>
  );
}
