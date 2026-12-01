/** Stops the Postgres container started by globalSetup. */
export default async function globalTeardown() {
  await globalThis.testDbContainer?.stop();
}
