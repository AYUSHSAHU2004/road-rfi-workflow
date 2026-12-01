import { Select } from '../components/ui/inputs.jsx';
import { usePackage } from './PackageContext.js';

/** Chooses the package of the pages. With one package there is nothing to choose. */
export default function PackageSwitcher() {
  const { packages, selected, select, isLoading, error } = usePackage();

  if (isLoading) return <div className="h-5 w-24 animate-pulse rounded bg-slate-200" />;
  if (error) return <p className="text-sm text-status-rejected">Packages not available</p>;
  if (!selected) return <p className="text-sm text-slate-500">No packages</p>;
  if (packages.length === 1) {
    return (
      <p className="truncate text-sm" title={selected.name}>
        <span className="font-semibold">{selected.code}</span>
        <span className="hidden text-slate-600 sm:inline"> {selected.name}</span>
      </p>
    );
  }
  return (
    <Select
      aria-label="Package"
      className="max-w-[9rem] font-semibold sm:max-w-xs"
      value={selected.code}
      onChange={(event) => select(event.target.value)}
    >
      {packages.map((pkg) => (
        <option key={pkg.id} value={pkg.code}>
          {pkg.code} – {pkg.name}
        </option>
      ))}
    </Select>
  );
}
