import { z } from 'zod';

/** Replaces one request part; Express 5 exposes req.query as a getter, so plain assignment fails. */
function replaceRequestPart(req, part, value) {
  Object.defineProperty(req, part, {
    value,
    writable: true,
    configurable: true,
    enumerable: true,
  });
}

/**
 * Middleware that validates request parts and replaces them with the parsed values.
 * Use it on the route itself: Express resets req.params for every router level.
 * @param {{ body?: z.ZodType, query?: z.ZodType, params?: z.ZodType }} schemas
 */
export function validate(schemas) {
  return (req, res, next) => {
    const results = Object.entries(schemas).map(([part, schema]) => ({
      part,
      result: schema.safeParse(req[part] ?? {}),
    }));

    const issues = results.flatMap(({ result }) => result.error?.issues ?? []);
    if (issues.length > 0) throw new z.ZodError(issues);

    results.forEach(({ part, result }) => replaceRequestPart(req, part, result.data));
    next();
  };
}
