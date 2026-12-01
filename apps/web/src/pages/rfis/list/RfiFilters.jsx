import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { useLayers } from '../../../api/hooks/useLayers.js';
import ChainageRangeInput from '../../../components/chainage/ChainageRangeInput.jsx';
import Button from '../../../components/ui/Button.jsx';
import Field from '../../../components/ui/Field.jsx';
import { Input, Select } from '../../../components/ui/inputs.jsx';
import { STATUS_LABELS } from '../../../lib/rfiStatus.js';
import { hasFilters } from './useRfiFilters.js';

const SEARCH_DELAY_MS = 300;

/** Text that is searched for a moment after typing stops. */
function SearchInput({ value, onChange, ...props }) {
  const [text, setText] = useState(value);

  useEffect(() => {
    const searched = text.trim();
    if (searched === value) return undefined;
    const timer = setTimeout(() => onChange(searched), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text, value, onChange]);

  return (
    <Input
      type="search"
      value={text}
      onChange={(event) => setText(event.target.value)}
      {...props}
    />
  );
}

/** Buttons of which several can be on. */
function StatusToggles({ value, onChange }) {
  const toggle = (status) =>
    onChange(value.includes(status) ? value.filter((s) => s !== status) : [...value, status]);

  return (
    <div role="group" aria-label="Status" className="flex flex-wrap gap-2">
      {Object.entries(STATUS_LABELS).map(([status, label]) => {
        const isOn = value.includes(status);
        return (
          <button
            key={status}
            type="button"
            aria-pressed={isOn}
            onClick={() => toggle(status)}
            className={clsx(
              'rounded-full border px-3 py-1 text-sm',
              isOn
                ? 'border-brand-700 bg-brand-700 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

/** Chainage window; it counts as soon as it is not reversed. */
function ChainageWindow({ from, to, onChange }) {
  const [value, setValue] = useState({ from, to });
  const handleChange = (next) => {
    setValue(next);
    const isReversed = next.from !== null && next.to !== null && next.to <= next.from;
    if (!isReversed) onChange(next);
  };
  return <ChainageRangeInput label="Chainage window" value={value} onChange={handleChange} />;
}

/**
 * Filters above the RFI list.
 * @param {{ filters: object, onChange: (changes: object) => void, onClear: () => void }} props
 */
export default function RfiFilters({ filters, onChange, onClear }) {
  const layers = useLayers();
  const handleSearch = (q) => onChange({ q });

  return (
    <section
      aria-label="Filters"
      className="mb-6 space-y-4 rounded-lg border border-slate-200 bg-white p-4"
    >
      <div className="grid gap-4 lg:grid-cols-4">
        <Field label="RFI number">
          {(props) => (
            <SearchInput
              {...props}
              placeholder="PKG-1/GSB/0042"
              value={filters.q}
              onChange={handleSearch}
            />
          )}
        </Field>
        <Field label="Layer">
          {(props) => (
            <Select
              {...props}
              value={filters.layer}
              onChange={(event) => onChange({ layer: event.target.value })}
            >
              <option value="">All layers</option>
              {layers.data?.map((layer) => (
                <option key={layer.code} value={layer.code}>
                  {layer.code} – {layer.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="lg:col-span-2">
          <ChainageWindow from={filters.from} to={filters.to} onChange={onChange} />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StatusToggles value={filters.statuses} onChange={(statuses) => onChange({ statuses })} />
        {hasFilters(filters) && (
          <Button variant="ghost" size="sm" onClick={onClear}>
            Clear filters
          </Button>
        )}
      </div>
    </section>
  );
}
