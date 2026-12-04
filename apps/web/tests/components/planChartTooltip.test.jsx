import { render, screen } from '@testing-library/react';
import { ChartTooltip } from '../../src/pages/dashboard/PlanChart.jsx';

const point = (plannedKm, actualKm) => ({
  payload: { label: 'Nov 2026', plannedKm, actualKm },
});

test.each([
  [2.5, 2, '0.500 km behind plan'],
  [2, 2.75, '0.750 km ahead of plan'],
  [1.2, 1.2, 'On plan'],
])('planned %s km and actual %s km read "%s"', (planned, actual, gap) => {
  render(<ChartTooltip active payload={[point(planned, actual)]} />);
  expect(screen.getByText('Nov 2026')).toBeInTheDocument();
  expect(screen.getByText(gap)).toBeInTheDocument();
});

test('a month after the "as on" day has only the plan', () => {
  render(<ChartTooltip active payload={[point(3, null)]} />);
  expect(screen.getByText('Planned: 3.000 km')).toBeInTheDocument();
  expect(screen.queryByText(/Actual/)).not.toBeInTheDocument();
});

test('nothing while the pointer is not on the chart', () => {
  const { container } = render(<ChartTooltip active={false} payload={[point(1, 1)]} />);
  expect(container).toBeEmptyDOMElement();
});
