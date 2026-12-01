import { formatChainage, parseChainage } from '../../src/lib/chainage.js';

test('uses the shared chainage functions', () => {
  expect(formatChainage(parseChainage('12+030'))).toBe('12+030');
});
