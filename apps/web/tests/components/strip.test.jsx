import { fireEvent, render, screen, within } from '@testing-library/react';
import { approvedBelow } from '../../src/components/strip/SegmentPanel.jsx';
import {
  contentWidth,
  labelEvery,
  lengthByStatus,
  makeScale,
  makeTicks,
  windowAt,
  ZOOM_LEVELS,
} from '../../src/components/strip/stripScale.js';
import { styleOf, STRIP_STYLES } from '../../src/components/strip/stripStatus.js';
import StripSvg, { describeSegment } from '../../src/components/strip/StripSvg.jsx';
import StripView from '../../src/components/strip/StripView.jsx';
import { STRIP_LAYERS } from '../helpers/strip.js';

const BOUNDS = { from: 0, to: 20000 };
const [PACKAGE, FIVE_KM, ONE_KM] = ZOOM_LEVELS;

describe('scale', () => {
  test.each([
    [PACKAGE, 1000],
    [FIVE_KM, 4000],
    [ONE_KM, 20000],
  ])('at zoom %# the package runs from the left edge to the right edge', (zoom, width) => {
    expect(contentWidth(zoom, BOUNDS, 1000)).toBe(width);
    const x = makeScale(BOUNDS, contentWidth(zoom, BOUNDS, 1000));
    expect(x(0)).toBe(0);
    expect(x(20000)).toBe(width);
    expect(x(10000)).toBe(width / 2);
    expect(x.invert(width / 4)).toBe(5000);
  });

  test('a package that does not start at 0', () => {
    const x = makeScale({ from: 20000, to: 40000 }, 800);
    expect([x(20000), x(30000), x(40000)]).toEqual([0, 400, 800]);
  });

  test('a window never shows more than the package', () => {
    expect(contentWidth(FIVE_KM, { from: 0, to: 3000 }, 900)).toBe(900);
  });
});

describe('ticks', () => {
  test.each([
    [PACKAGE, 21, 1000],
    [FIVE_KM, 41, 500],
    [ONE_KM, 201, 100],
  ])('zoom %# has %i ticks %i m apart', (zoom, count, step) => {
    const ticks = makeTicks(BOUNDS, zoom.tickM);
    expect(ticks).toHaveLength(count);
    expect(ticks[0]).toBe(0);
    expect(ticks.at(-1)).toBe(20000);
    expect(ticks[1] - ticks[0]).toBe(step);
  });

  test('start at the first multiple inside odd bounds', () => {
    expect(makeTicks({ from: 250, to: 2100 }, 1000)).toEqual([1000, 2000]);
  });

  test.each([
    [100, 1],
    [56, 1],
    [40, 2],
    [10, 6],
  ])('ticks %i px apart get a label every %i', (px, every) => {
    expect(labelEvery(px)).toBe(every);
  });
});

test('a window stays inside the package', () => {
  expect(windowAt(FIVE_KM, BOUNDS, 3000)).toEqual({ from: 3000, to: 8000 });
  expect(windowAt(FIVE_KM, BOUNDS, 18000)).toEqual({ from: 15000, to: 20000 });
  expect(windowAt(FIVE_KM, BOUNDS, -50)).toEqual({ from: 0, to: 5000 });
  expect(windowAt(PACKAGE, BOUNDS, 7000)).toEqual({ from: 0, to: 20000 });
});

test('the legend adds up metres per status inside the window', () => {
  const gsb = STRIP_LAYERS.filter(({ layer }) => layer.code === 'GSB');
  expect(lengthByStatus(gsb, { from: 10000, to: 11000 })).toEqual({
    APPROVED: 800,
    NOT_STARTED: 200,
  });
  expect(lengthByStatus(gsb, { from: 10400, to: 10600 })).toEqual({
    APPROVED: 100,
    NOT_STARTED: 100,
  });
});

test('a segment that only touches the window does not count', () => {
  const gsb = STRIP_LAYERS.filter(({ layer }) => layer.code === 'GSB');
  expect(lengthByStatus(gsb, { from: 10500, to: 10700 })).toEqual({ NOT_STARTED: 200 });
});

test.each([
  ['APPROVED', '#16a34a', 'green'],
  ['UNDER_INSPECTION', '#f59e0b', 'amber'],
  ['REJECTED', '#dc2626', 'red'],
  ['NOT_STARTED', '#e2e8f0', 'light grey'],
])('%s is drawn %s (%s)', (status, fill) => {
  expect(styleOf(status).fill).toBe(fill);
});

test('a segment is described as in its tooltip', () => {
  const gsb = STRIP_LAYERS[2].segments;
  expect(describeSegment('GSB', gsb[1])).toBe('GSB · 10+000 – 10+500 · APPROVED · 500 m · 1 RFI');
  expect(describeSegment('GSB', gsb[2])).toBe(
    'GSB · 10+500 – 10+700 · NOT_STARTED · 200 m · 0 RFIs',
  );
});

test('a status the map does not know is grey and keeps its name', () => {
  expect(styleOf('SOMETHING_NEW')).toMatchObject({ label: 'SOMETHING_NEW', fill: '#94a3b8' });
});

test('variant B: at-risk work is hatched, a revoked stretch is dark red with a dashed border', () => {
  const segments = [
    { from: 0, to: 500, status: 'REVOKED', rfiIds: [1] },
    { from: 500, to: 1000, status: 'AT_RISK', rfiIds: [2] },
    { from: 1000, to: 2000, status: 'APPROVED', rfiIds: [3] },
  ];
  const { container } = render(
    <StripSvg
      rows={[{ layer: { code: 'WMM' }, segments }]}
      scale={(metres) => metres / 10}
      width={200}
      ticks={[0, 2000]}
    />,
  );
  const rect = (status) => container.querySelector(`rect[data-status="${status}"]`);
  expect(container.querySelector('pattern#strip-at-risk')).not.toBeNull();
  expect(rect('AT_RISK')).toHaveAttribute('fill', 'url(#strip-at-risk)');
  expect(rect('REVOKED')).toHaveAttribute('fill', '#991b1b');
  expect(rect('REVOKED')).toHaveAttribute('stroke-dasharray', '4 2');
  expect(rect('REVOKED').getAttribute('stroke')).not.toBe('#ffffff');
  expect(rect('APPROVED')).toHaveAttribute('stroke', '#ffffff');
  expect(rect('APPROVED')).not.toHaveAttribute('stroke-dasharray');
  expect(STRIP_STYLES.AT_RISK.label).toBe('At risk');
  expect(STRIP_STYLES.REVOKED.label).toBe('Revoked');
});

test('approvedBelow finds where the layer below is approved', () => {
  expect(approvedBelow(STRIP_LAYERS, 'WMM', { from: 10500, to: 20000 })).toEqual({
    below: 'GSB',
    parts: [{ from: 10700, to: 11000 }],
  });
  expect(approvedBelow(STRIP_LAYERS, 'EMB', { from: 0, to: 500 })).toEqual({
    below: null,
    parts: [{ from: 0, to: 500 }],
  });
  expect(approvedBelow(STRIP_LAYERS, 'BC', { from: 0, to: 500 }).parts).toEqual([]);
});

describe('StripView', () => {
  const renderView = (props = {}) => {
    const onSelect = vi.fn();
    render(<StripView layers={STRIP_LAYERS} bounds={BOUNDS} onSelect={onSelect} {...props} />);
    return onSelect;
  };
  const segmentNamed = (text) => screen.getByRole('button', { name: text });
  const rowOf = (code) => document.querySelector(`[data-layer="${code}"]`);
  const yOf = (code) => Number(rowOf(code).querySelector('rect').getAttribute('y'));

  test('draws BC on top and EMB at the bottom, in build order between', () => {
    renderView();
    const ys = ['BC', 'DBM', 'WMM', 'GSB', 'SG', 'EMB'].map(yOf);
    expect(ys).toEqual([...ys].sort((a, b) => a - b));
    expect(yOf('BC')).toBeLessThan(yOf('EMB'));
  });

  test('colours segments by status and spans the whole width', () => {
    renderView();
    const fills = [...rowOf('WMM').querySelectorAll('rect')].map((rect) => [
      rect.dataset.status,
      rect.getAttribute('fill'),
    ]);
    expect(fills).toEqual([
      ['NOT_STARTED', STRIP_STYLES.NOT_STARTED.fill],
      ['APPROVED', STRIP_STYLES.APPROVED.fill],
      ['REJECTED', STRIP_STYLES.REJECTED.fill],
      ['NOT_STARTED', STRIP_STYLES.NOT_STARTED.fill],
    ]);
    expect(rowOf('BC').querySelector('rect')).toHaveAttribute(
      'fill',
      STRIP_STYLES.UNDER_INSPECTION.fill,
    );
    const gap = segmentNamed(/^GSB · 10\+500 – 10\+700/);
    expect(gap).toHaveAttribute('x', '504');
    expect(gap).toHaveAttribute('width', '9.600000000000023');
    expect(gap).toHaveAttribute('stroke', '#ffffff');
  });

  test('a click or Enter selects the segment', () => {
    const onSelect = renderView();
    fireEvent.click(segmentNamed(/^GSB · 10\+000 – 10\+500/));
    expect(onSelect).toHaveBeenLastCalledWith('GSB', STRIP_LAYERS[2].segments[1]);
    fireEvent.keyDown(segmentNamed(/^WMM · 10\+300/), { key: 'Enter' });
    expect(onSelect).toHaveBeenLastCalledWith('WMM', STRIP_LAYERS[3].segments[2]);
    fireEvent.keyDown(segmentNamed(/^WMM · 10\+300/), { key: 'a' });
    expect(onSelect).toHaveBeenCalledTimes(2);
  });

  test('segments are focusable, hover and focus show the tooltip', () => {
    renderView();
    const segment = segmentNamed(/^GSB · 10\+000 – 10\+500/);
    expect(segment).toHaveAttribute('tabindex', '0');
    fireEvent.mouseMove(segment, { clientX: 10, clientY: 10 });
    expect(screen.getByRole('tooltip')).toHaveTextContent(
      'GSB · 10+000 – 10+500 · APPROVED · 500 m · 1 RFI',
    );
    fireEvent.mouseLeave(segment.closest('div'));
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    fireEvent.focus(segment);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
  });

  test('scrolling moves the window to whole metres', () => {
    renderView();
    fireEvent.click(screen.getByRole('button', { name: '1 km' }));
    const scroller = screen.getByRole('group', { name: 'Strip' }).parentElement;
    scroller.scrollLeft = 9899.8113;
    fireEvent.scroll(scroller);
    expect(screen.getByText('Showing 10+312 – 11+312')).toBeInTheDocument();
    expect(screen.getByRole('slider')).toHaveValue('10312');
  });

  test('highlight fades the other statuses', () => {
    renderView({ highlight: 'REJECTED' });
    expect(segmentNamed(/^WMM · 10\+300/)).toHaveAttribute('fill-opacity', '1');
    expect(segmentNamed(/^WMM · 10\+000/)).toHaveAttribute('fill-opacity', '0.15');
  });

  test('zoom changes the ticks and offers a window', () => {
    renderView();
    const labels = () => [...document.querySelectorAll('svg text')].map((text) => text.textContent);
    // 1 km is 48 px of the 960 px the view has in tests, too little for a label each.
    expect(labels()).toHaveLength(11);
    expect(labels()[1]).toBe('2+000');
    expect(screen.queryByRole('slider')).not.toBeInTheDocument();
    expect(screen.getByText('Showing 0+000 – 20+000')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '1 km' }));
    expect(screen.getByRole('button', { name: '1 km' })).toHaveAttribute('aria-pressed', 'true');
    expect(labels()).toContain('10+100');
    fireEvent.change(screen.getByRole('slider'), { target: { value: '10000' } });
    expect(screen.getByText('Showing 10+000 – 11+000')).toBeInTheDocument();
    const legend = within(screen.getByRole('list', { name: 'Legend' }));
    expect(legend.getByText(/^Approved/)).toHaveTextContent('Approved: 3.100 km');
    expect(legend.getByText(/^Rejected/)).toHaveTextContent('Rejected: 0.200 km');
  });
});
