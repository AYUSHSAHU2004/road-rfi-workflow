/** Errors that the form explains in its own way, under the chainage. */
const STRETCH_CODES = ['LAYER_NOT_READY', 'OVERLAP', 'RFI_TOO_SHORT'];

/** True for a refusal that is about the stretch. */
export const isStretchError = (error) => STRETCH_CODES.includes(error?.code);

/** Puts the message for a stretch outside the package at the end that is outside. */
function outOfPackage({ message }, { chFrom, pkg }) {
  const isStartOutside = pkg && chFrom !== null && chFrom < pkg.startCh;
  return isStartOutside ? { chFrom: message } : { chTo: message };
}

/**
 * Sorts an error of the API by the fields of the form.
 * @param {{ code: string, message: string, details?: object } | null} error
 * @param {{ chFrom: number | null, pkg?: object }} form what the user entered
 * @returns {Record<string, string>} messages by field; empty when it is about no single field
 */
export function toFieldErrors(error, form) {
  switch (error?.code) {
    case 'VALIDATION_ERROR':
      return Object.fromEntries(error.details.fields.map(({ field, message }) => [field, message]));
    case 'OUT_OF_PACKAGE':
      return outOfPackage(error, form);
    case 'UNKNOWN_LAYER':
      return { layerCode: error.message };
    default:
      return {};
  }
}

/** Finds what is missing before anything is sent. */
export function findMissing({ packageId, layerCode, chFrom, chTo, description }) {
  const errors = {};
  if (!packageId) errors.packageId = 'Choose a package';
  if (!layerCode) errors.layerCode = 'Choose a layer';
  if (chFrom === null) errors.chFrom = 'Enter the start';
  if (chTo === null) errors.chTo = 'Enter the end';
  if (!description.trim()) errors.description = 'Describe what is ready for inspection';
  return errors;
}
