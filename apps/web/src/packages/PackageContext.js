import { createContext, useContext } from 'react';

export const PackageContext = createContext(null);

/**
 * The package that the pages are about.
 * @returns {{
 *   packages: object[],
 *   selected: object | null,
 *   select: (code: string) => void,
 *   isLoading: boolean,
 *   error: Error | null,
 * }} selected is null while loading and for users without a package
 */
export function usePackage() {
  return useContext(PackageContext);
}
