import { useState } from 'react';
import { sendAdmin, useAdminMutation } from '../../api/hooks/useAdmin.js';
import Card from '../../components/ui/Card.jsx';
import ErrorBanner from '../../components/ui/ErrorBanner.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { formatDateTimeIST } from '../../lib/format.js';
import { useVariants } from '../../variant.js';

/** One variant with its switch. */
function VariantSwitch({ variant, isSaving, onChange }) {
  const title = `${variant.code} — ${variant.name}`;
  const toggle = (
    <label className="flex items-center gap-2 text-sm font-medium">
      <input
        type="checkbox"
        role="switch"
        aria-label={title}
        checked={variant.enabled}
        disabled={isSaving}
        onChange={(event) => onChange(event.target.checked)}
        className="h-5 w-5 rounded border-slate-300"
      />
      {variant.enabled ? 'On' : 'Off'}
    </label>
  );
  return (
    <Card title={title} actions={toggle}>
      <p className="text-sm text-slate-600">{variant.description}</p>
      {variant.updatedAt && (
        <p className="mt-2 text-xs text-slate-500">
          Last changed {formatDateTimeIST(variant.updatedAt)}
        </p>
      )}
    </Card>
  );
}

/** Switches of the variants of this build; each change goes into the audit log. */
export default function VariantsAdminPage() {
  const { variants, isLoading } = useVariants();
  const change = useAdminMutation(({ code, enabled }) =>
    sendAdmin('PUT', `variants/${code}`, { enabled }),
  );
  const [error, setError] = useState(null);
  const toast = useToast();

  const handleChange = async (code, enabled) => {
    setError(null);
    try {
      await change.mutateAsync({ code, enabled });
      toast.success(`Variant ${code} ${enabled ? 'on' : 'off'}`);
    } catch (err) {
      setError(err);
    }
  };

  return (
    <>
      <PageHeader
        title="Variants"
        subtitle="Rules on top of the base workflow. The API applies them at once for everybody."
      />
      <ErrorBanner error={error} />
      {isLoading ? (
        <Spinner />
      ) : (
        <div className="space-y-4">
          {variants.map((variant) => (
            <VariantSwitch
              key={variant.code}
              variant={variant}
              isSaving={change.isPending}
              onChange={(enabled) => handleChange(variant.code, enabled)}
            />
          ))}
        </div>
      )}
    </>
  );
}
