import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { usePackages } from '../api/hooks/usePackages.js';
import { PackageContext } from './PackageContext.js';

const PARAM = 'pkg';
const NO_PACKAGES = [];

/**
 * Keeps the selected package in the URL as ?pkg=PKG-1, so links can be shared, and remembers it for
 * pages that are opened without it. Without any choice it is the first package.
 */
export default function PackageProvider({ children }) {
  const { data: packages = NO_PACKAGES, isPending, error } = usePackages();
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const [lastCode, setLastCode] = useState(null);

  const urlCode = params.get(PARAM);
  const find = (code) => packages.find((pkg) => pkg.code === code);
  const selected = find(urlCode) ?? find(lastCode) ?? packages[0] ?? null;
  const selectedCode = selected?.code ?? null;

  const select = useCallback(
    (code) => {
      const withCode = (current) => {
        current.set(PARAM, code);
        return current;
      };
      setParams(withCode, { replace: true, state });
    },
    [setParams, state],
  );

  useEffect(() => {
    if (selectedCode === null) return;
    setLastCode(selectedCode);
    if (urlCode !== selectedCode) select(selectedCode);
  }, [selectedCode, urlCode, select]);

  const value = useMemo(
    () => ({ packages, selected, select, isLoading: isPending, error }),
    [packages, selected, select, isPending, error],
  );
  return <PackageContext.Provider value={value}>{children}</PackageContext.Provider>;
}
