import { useState } from 'react';
import { sendAdmin, useAdminList, useAdminMutation } from '../../api/hooks/useAdmin.js';
import Button from '../../components/ui/Button.jsx';
import DataTable from '../../components/ui/DataTable.jsx';
import ErrorBanner from '../../components/ui/ErrorBanner.jsx';
import { Input } from '../../components/ui/inputs.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { SHOW_CURING_HOURS } from '../../variant.js';

const NO_ITEMS = [];

/** Name of a layer, renamed in place. */
function NameCell({ layer, isEditing, onEdit, onDone, run }) {
  const [name, setName] = useState(layer.name);
  const [error, setError] = useState(null);
  const toast = useToast();

  if (!isEditing) {
    return (
      <span className="flex items-center justify-between gap-3">
        {layer.name}
        <Button variant="ghost" size="sm" aria-label={`Rename ${layer.code}`} onClick={onEdit}>
          Rename
        </Button>
      </span>
    );
  }
  const save = async (event) => {
    event.preventDefault();
    try {
      await run(() => sendAdmin('PUT', `layers/${layer.id}`, { name }));
      toast.success(`${layer.code} renamed`);
      onDone();
    } catch (err) {
      setError(err);
    }
  };
  return (
    <form onSubmit={save} className="space-y-2">
      <div className="flex items-center gap-2">
        <Input
          aria-label={`Name of ${layer.code}`}
          value={name}
          autoFocus
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => event.key === 'Escape' && onDone()}
        />
        <Button type="submit" size="sm">
          Save
        </Button>
        <Button variant="ghost" size="sm" onClick={onDone}>
          Cancel
        </Button>
      </div>
      <ErrorBanner error={error} />
    </form>
  );
}

/** The road layers from the bottom up; names can be changed. */
export default function LayersAdminPage() {
  const layers = useAdminList('layers');
  const change = useAdminMutation((request) => request());
  const [editingId, setEditingId] = useState(null);
  const run = (request) => change.mutateAsync(request);

  const columns = [
    { key: 'seq', header: 'Order', align: 'right' },
    {
      key: 'code',
      header: 'Code',
      render: (layer) => <span className="font-mono font-semibold">{layer.code}</span>,
    },
    {
      key: 'name',
      header: 'Name',
      render: (layer) => (
        <NameCell
          key={`${layer.id} ${editingId === layer.id}`}
          layer={layer}
          isEditing={editingId === layer.id}
          onEdit={() => setEditingId(layer.id)}
          onDone={() => setEditingId(null)}
          run={run}
        />
      ),
    },
  ];
  if (SHOW_CURING_HOURS) {
    columns.push({
      key: 'curingHours',
      header: 'Curing hours',
      align: 'right',
      render: (layer) => layer.curingHours ?? '–',
    });
  }
  return (
    <>
      <PageHeader
        title="Layers"
        subtitle="Bottom layer first. The order is fixed once there are RFIs, because each layer needs the one below."
      />
      <ErrorBanner error={layers.error} />
      <DataTable
        caption="Layers"
        columns={columns}
        rows={layers.data?.items ?? NO_ITEMS}
        loading={layers.isPending}
      />
    </>
  );
}
