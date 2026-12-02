import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PlanSection from '../../src/pages/dashboard/PlanSection.jsx';

// Charts do not draw in jsdom; this one shows what it was given.
vi.mock('../../src/pages/dashboard/PlanChart.jsx', () => ({
  default: ({ comparison, yMax }) => (
    <p data-testid="chart">
      {comparison.layer.code} {String(yMax)}
    </p>
  ),
  ChartLegend: () => null,
}));

const layer = (code, plannedCumKm, todayActualKm, status = 'BEHIND', daysBehind = 2) => ({
  layer: { code, name: code, seq: 1 },
  points: [{ month: '2026-06', plannedKm: plannedCumKm, plannedCumKm, actualCumKm: null }],
  todayPlannedKm: plannedCumKm,
  todayActualKm,
  status,
  daysBehind,
});

const DATA = {
  asOn: '2026-06-15',
  layers: [layer('EMB', 4, 3), layer('SG', 9.5, 2, 'BEHIND', 30), layer('GSB', 1, 1.25)],
};

const renderSection = () =>
  render(
    <MemoryRouter>
      <PlanSection data={DATA} canUploadPlan />
    </MemoryRouter>,
  );
const charts = () => screen.getAllByTestId('chart').map((chart) => chart.textContent);

test('one chart, of the layer most behind, on its own scale', () => {
  renderSection();
  expect(charts()).toEqual(['SG undefined']);
});

test('all layers share the highest km of any of them', () => {
  renderSection();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Show all layers' }));
  expect(charts()).toEqual(['EMB 9.5', 'SG 9.5', 'GSB 9.5']);
});
