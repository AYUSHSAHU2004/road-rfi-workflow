import { readdir, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { logger } from '../../common/logger.js';
import { config } from '../../config.js';

/** Folder of the uploaded files. Never served as static files. */
export const UPLOAD_DIR = resolve(config.UPLOAD_DIR);

/** Removes one stored file. A file left behind is logged; it must not fail the request. */
async function removeFile(storedName) {
  try {
    await rm(join(UPLOAD_DIR, storedName), { force: true });
  } catch (err) {
    logger.error({ err, storedName }, 'Cannot remove an uploaded file');
  }
}

/** Removes stored files. Call it after the commit that removed their rows. */
export async function removeFiles(storedNames) {
  await Promise.all(storedNames.map(removeFile));
}

/** Removes all stored files. Only for the demo reset. */
export async function removeAllFiles() {
  const names = await readdir(UPLOAD_DIR).catch(() => []);
  await removeFiles(names);
}
