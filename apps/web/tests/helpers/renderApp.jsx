import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import App from '../../src/App.jsx';
import AuthProvider from '../../src/auth/AuthProvider.jsx';
import ToastProvider from '../../src/components/ui/ToastProvider.jsx';

export const PACKAGES = [
  { id: 1, code: 'PKG-1', name: 'Section A' },
  { id: 2, code: 'PKG-2', name: 'Section B' },
];

/** A user as the API returns it. */
export const makeUser = (role, name = 'Test User') => ({
  id: 7,
  name,
  email: 'test@demo.com',
  role,
  company: { id: 1, name: 'Client', type: 'CLIENT' },
  packages: PACKAGES,
});

export const jsonResponse = (status, body) =>
  new Response(body === null ? null : JSON.stringify(body), { status });

export const apiError = (status, code, message = code) =>
  jsonResponse(status, { code, message, details: {} });

/**
 * Answers fetch by "METHOD /path", with or without the query. An answer is [status, body], or a
 * function that gets the request and returns a Response.
 * @param {Record<string, [number, unknown] | ((request: object) => Response)>} answers
 */
export function mockApi(answers) {
  const fetchMock = vi.fn(async (url, { method = 'GET', body } = {}) => {
    const key = `${method} ${url.replace('/api/v1', '')}`;
    const answer = answers[key] ?? answers[key.split('?')[0]];
    if (!answer) throw new Error(`No answer for ${key}`);
    return typeof answer === 'function' ? answer({ url, body }) : jsonResponse(...answer);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** Answers of the API for a user who is logged in. */
export const sessionOf = (user, packages = PACKAGES) => ({
  'POST /auth/refresh': [200, { accessToken: 'token' }],
  'GET /me': [200, user],
  'GET /packages': [200, { items: packages }],
});

let router;

/** The address the app is at now. */
export const currentPath = () => `${router.state.location.pathname}${router.state.location.search}`;

const QUERY_DEFAULTS = { retry: false, staleTime: 30_000 };

/** Renders the whole app at a path. Data stays fresh for a while, as in the real app. */
export function renderApp(path) {
  const queryClient = new QueryClient({ defaultOptions: { queries: QUERY_DEFAULTS } });
  const element = (
    <AuthProvider>
      <App />
    </AuthProvider>
  );
  router = createMemoryRouter([{ path: '*', element }], { initialEntries: [path] });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>,
  );
}
