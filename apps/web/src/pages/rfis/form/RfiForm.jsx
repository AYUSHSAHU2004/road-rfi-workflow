import { useState } from 'react';
import { useLayers } from '../../../api/hooks/useLayers.js';
import ChainageRangeInput from '../../../components/chainage/ChainageRangeInput.jsx';
import Button from '../../../components/ui/Button.jsx';
import Card from '../../../components/ui/Card.jsx';
import ErrorBanner from '../../../components/ui/ErrorBanner.jsx';
import Field from '../../../components/ui/Field.jsx';
import { Select, Textarea } from '../../../components/ui/inputs.jsx';
import { formatChainage } from '../../../lib/chainage.js';
import { usePackage } from '../../../packages/PackageContext.js';
import { findMissing, isStretchError, toFieldErrors } from './formErrors.js';
import StretchCheck from './StretchCheck.jsx';
import StretchRefusal from './StretchRefusal.jsx';
import UnsavedChanges from './UnsavedChanges.jsx';

const MAX_DESCRIPTION = 2000;

/** Turns the values of the form into what the API takes. */
const toInput = ({ packageId, layerCode, chFrom, chTo, description }) => ({
  packageId: Number(packageId),
  layerCode,
  chFrom: formatChainage(chFrom),
  chTo: formatChainage(chTo),
  description: description.trim(),
});

const isChanged = (values, initial) =>
  Object.keys(initial).some((name) => values[name] !== initial[name]);

/** Package and layer. They are fixed for revisions, because the RFI number contains them. */
function TargetFields({ values, errors, isFixed, onChange }) {
  const { packages } = usePackage();
  const layers = useLayers();
  const hint = isFixed ? 'A revision keeps its package and layer' : undefined;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Package" error={errors.packageId} hint={hint} required>
        {(props) => (
          <Select
            {...props}
            disabled={isFixed}
            value={values.packageId}
            onChange={(event) => onChange({ packageId: event.target.value })}
          >
            {packages.map((pkg) => (
              <option key={pkg.id} value={pkg.id}>
                {pkg.code} – {pkg.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Layer" error={errors.layerCode} required>
        {(props) => (
          <Select
            {...props}
            disabled={isFixed}
            value={values.layerCode}
            onChange={(event) => onChange({ layerCode: event.target.value })}
          >
            <option value="">Choose a layer</option>
            {layers.data?.map((layer) => (
              <option key={layer.code} value={layer.code}>
                {layer.code} – {layer.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
    </div>
  );
}

/**
 * Form of an RFI draft.
 * @param {{
 *   initial: {
 *     packageId: string,
 *     layerCode: string,
 *     chFrom: number | null,
 *     chTo: number | null,
 *     description: string,
 *   },
 *   initialError?: object | null,
 *   rfiId?: number,
 *   isTargetFixed?: boolean,
 *   isDirty?: boolean,
 *   canSave?: boolean,
 *   onSave: (input: object, submit: boolean) => Promise<() => void>,
 *   children?: import('react').ReactNode,
 * }} props rfiId of the draft being edited. isDirty and canSave tell about the children, for example chosen files. onSave returns
 *   what to do when the form may be left, usually the navigation.
 */
export default function RfiForm({
  initial,
  initialError = null,
  rfiId,
  isTargetFixed = false,
  isDirty = false,
  canSave = true,
  onSave,
  children,
}) {
  const { packages } = usePackage();
  const [values, setValues] = useState(initial);
  const [error, setError] = useState(initialError);
  const [missing, setMissing] = useState({});
  const [saving, setSaving] = useState(null);
  // Not a state: the navigation right after saving must see it at once.
  const [leave] = useState(() => ({ isAllowed: false }));

  const pkg = packages.find(({ id }) => String(id) === values.packageId);
  const fieldErrors = { ...toFieldErrors(error, { chFrom: values.chFrom, pkg }), ...missing };
  const isExplained = isStretchError(error) || Object.keys(fieldErrors).length > 0;

  const change = (changes) => {
    setValues((current) => ({ ...current, ...changes }));
    setError(null);
    setMissing({});
  };

  const save = async (action) => {
    const problems = findMissing(values);
    const isReversed =
      values.chFrom !== null && values.chTo !== null && values.chTo <= values.chFrom;
    setMissing(problems);
    if (Object.keys(problems).length > 0 || isReversed) return;

    setSaving(action);
    setError(null);
    try {
      const finish = await onSave(toInput(values), action === 'submit');
      leave.isAllowed = true;
      finish();
    } catch (err) {
      setError(err);
      setSaving(null);
    }
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        save('draft');
      }}
      className="space-y-6"
    >
      <UnsavedChanges
        isDirty={isDirty || isChanged(values, initial)}
        mayLeave={() => leave.isAllowed}
      />
      {!isExplained && <ErrorBanner error={error} />}
      <Card title="What is ready">
        <div className="space-y-5">
          <TargetFields
            values={values}
            errors={fieldErrors}
            isFixed={isTargetFixed}
            onChange={change}
          />
          <ChainageRangeInput
            required
            value={{ from: values.chFrom, to: values.chTo }}
            errors={{ from: fieldErrors.chFrom, to: fieldErrors.chTo }}
            onChange={({ from, to }) => change({ chFrom: from, chTo: to })}
          />
          {isStretchError(error) ? (
            <StretchRefusal error={error} range={{ from: values.chFrom, to: values.chTo }} />
          ) : (
            <StretchCheck values={values} rfiId={rfiId} />
          )}
          <Field
            label="Description"
            required
            error={fieldErrors.description}
            hint={`${values.description.length} of ${MAX_DESCRIPTION} characters`}
          >
            {(props) => (
              <Textarea
                {...props}
                maxLength={MAX_DESCRIPTION}
                value={values.description}
                onChange={(event) => change({ description: event.target.value })}
              />
            )}
          </Field>
        </div>
      </Card>
      {children}
      <div className="flex flex-wrap justify-end gap-3">
        <Button
          type="submit"
          variant="secondary"
          loading={saving === 'draft'}
          disabled={saving !== null || !canSave}
        >
          Save draft
        </Button>
        <Button
          loading={saving === 'submit'}
          disabled={saving !== null || !canSave}
          onClick={() => save('submit')}
        >
          Save &amp; submit
        </Button>
      </div>
    </form>
  );
}
