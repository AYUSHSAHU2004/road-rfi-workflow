import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../src/App.jsx';

/** Renders the app at a path, without query retries. */
function renderApp(path) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Home', () => {
  test('shows "API: ok" when the health check succeeds', async () => {
    fetch.mockResolvedValue(new Response('{"status":"ok","db":"up"}'));
    renderApp('/');
    expect(await screen.findByText('API: ok')).toBeInTheDocument();
  });

  test.each([
    ['the API reports 503', () => new Response('{"status":"degraded"}', { status: 503 })],
    ['the API cannot be reached', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('shows "API: down" when %s', async (_name, answer) => {
    fetch.mockImplementation(async () => answer());
    renderApp('/');
    expect(await screen.findByText('API: down')).toBeInTheDocument();
  });
});

describe('routes', () => {
  test.each([
    ['/login', 'Login'],
    ['/rfis', 'RFIs'],
    ['/rfis/new', 'New RFI'],
    ['/rfis/42', 'RFI details'],
    ['/queue', 'Inspection queue'],
    ['/dashboard', 'Dashboard'],
    ['/strip', 'Strip view'],
    ['/stuck', 'Stuck stretches'],
    ['/plans', 'Plans'],
    ['/admin/users', 'Admin'],
    ['/no-such-page', 'Page not found'],
  ])('%s shows "%s"', (path, heading) => {
    renderApp(path);
    expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
  });
});
