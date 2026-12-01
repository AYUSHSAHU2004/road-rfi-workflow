import { LAYERS } from '@rfi/shared';
import { render, screen } from '@testing-library/react';

test('renders React and imports @rfi/shared', () => {
  render(<p>{LAYERS[0].name}</p>);
  expect(screen.getByText('Embankment')).toBeTruthy();
});
