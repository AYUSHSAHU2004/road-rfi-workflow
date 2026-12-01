import { clock } from '../../src/common/clock.js';
import { db } from '../../src/db/knex.js';
import { listAudit, record, recordChanges } from '../../src/modules/audit/audit.service.js';
import { makeUser } from '../helpers/factories.js';
import { closeDb, resetDb } from '../helpers/testDb.js';

const NOW = new Date('2026-03-05T09:00:00Z');

let user;

/** Audit fields for one record; every test uses its own id. */
const context = (entityId) => ({ entity: 'test', entityId, actorId: user.id, requestId: 'req-1' });

beforeAll(async () => {
  await resetDb();
  user = await makeUser({ name: 'Ravi Kumar' });
});

beforeEach(() => clock.setNow(NOW));
afterEach(() => clock.reset());
afterAll(closeDb);

describe('record', () => {
  test('stores one entry with the time of the clock', async () => {
    await record(db, { ...context(1), action: 'CREATE', newValue: { a: [1, 2] } });

    expect(await listAudit(db, 'test', 1)).toEqual([
      {
        id: expect.any(Number),
        action: 'CREATE',
        field: null,
        oldValue: null,
        newValue: { a: [1, 2] },
        actor: { id: user.id, name: 'Ravi Kumar' },
        requestId: 'req-1',
        at: NOW,
      },
    ]);
  });

  test('stores a list of entries', async () => {
    await record(db, [
      { ...context(2), action: 'UPDATE', field: 'a' },
      { ...context(2), action: 'UPDATE', field: 'b' },
    ]);
    expect((await listAudit(db, 'test', 2)).map((entry) => entry.field)).toEqual(['b', 'a']);
  });

  test.each([['text'], [''], [0], [false], [{ a: null }], [['x']]])(
    'keeps %j as it is',
    async (value) => {
      const entityId = `value-${JSON.stringify(value)}`;
      await record(db, { ...context(entityId), action: 'UPDATE', oldValue: value });
      const [entry] = await listAudit(db, 'test', entityId);
      expect(entry).toMatchObject({ oldValue: value, newValue: null });
    },
  );
});

describe('recordChanges', () => {
  const change = (id, before, after) =>
    recordChanges(db, { ...context(id), before, after, fields: ['a', 'b', 'c'] });

  test('writes one UPDATE per changed field', async () => {
    const changed = await change(10, { a: 1, b: 2, c: 3 }, { a: 1, b: 5, c: null });

    expect(changed).toEqual(['b', 'c']);
    const entries = (await listAudit(db, 'test', 10)).reverse();
    expect(entries.map((e) => [e.action, e.field, e.oldValue, e.newValue])).toEqual([
      ['UPDATE', 'b', 2, 5],
      ['UPDATE', 'c', 3, null],
    ]);
  });

  test('writes nothing when nothing changed', async () => {
    const value = () => ({ a: new Date(0), b: { x: [1] }, c: null });
    expect(await change(11, value(), value())).toEqual([]);
    expect(await listAudit(db, 'test', 11)).toEqual([]);
  });

  test('ignores fields that are not listed', async () => {
    expect(await change(12, { a: 1, other: 1 }, { a: 1, other: 2 })).toEqual([]);
  });
});

test('entries disappear when their transaction is rolled back', async () => {
  const trx = await db.transaction();
  await record(trx, { ...context(20), action: 'CREATE' });
  expect(await listAudit(trx, 'test', 20)).toHaveLength(1);
  await trx.rollback();
  expect(await listAudit(db, 'test', 20)).toEqual([]);
});
