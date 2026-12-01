import { LAYERS } from '@rfi/shared';

test('imports @rfi/shared', () => {
  expect(LAYERS).toHaveLength(6);
});
