import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { tokenStore } from '../src/api/tokenStore.js';
import {
  apiError,
  currentPath,
  jsonResponse,
  makeUser,
  mockApi,
  PACKAGES,
  renderApp,
  sessionOf,
} from './helpers/renderApp.jsx';
import { answersFor, makeDraft } from './helpers/rfis.js';

const LOGGED_OUT = { 'POST /auth/refresh': () => apiError(401, 'INVALID_REFRESH') };

const navLabels = () =>
  within(screen.getByRole('navigation', { name: 'Main' }))
    .getAllByRole('link')
    .map((link) => link.textContent);

const fillLogin = (email, password) => {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
};

// The dashboard is split off and loads Recharts; under a full parallel run that takes longer than
// a test waits, so it is loaded once before the tests.
beforeAll(() => import('../src/pages/dashboard/DashboardPage.jsx'), 60_000);

afterEach(() => {
  tokenStore.clear();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('start', () => {
  test('shows a loader until the session is known', async () => {
    mockApi(sessionOf(makeUser('PM')));
    renderApp('/dashboard');
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
  });

  test('restores the session from the cookie and uses its token', async () => {
    const fetchMock = mockApi(sessionOf(makeUser('PM')));
    renderApp('/dashboard');
    await screen.findByRole('heading', { name: 'Dashboard' });

    const me = fetchMock.mock.calls.find(([url]) => url.endsWith('/me'));
    expect(me[1].headers.Authorization).toBe('Bearer token');
  });

  test('without a session it goes to the login', async () => {
    mockApi(LOGGED_OUT);
    renderApp('/dashboard');
    expect(await screen.findByRole('button', { name: 'Log in' })).toBeInTheDocument();
    expect(currentPath()).toBe('/login');
    expect(screen.queryByText(/expired/i)).not.toBeInTheDocument();
  });

  test('a server that cannot be reached can be tried again', async () => {
    const answers = { 'POST /auth/refresh': () => Promise.reject(new TypeError('Failed')) };
    mockApi(answers);
    renderApp('/dashboard');
    expect(await screen.findByText(/Cannot reach the server/)).toBeInTheDocument();

    Object.assign(answers, sessionOf(makeUser('PM')));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
  });
});

describe('login', () => {
  const loginAs = (user) => ({
    ...answersFor(makeDraft(), user),
    ...LOGGED_OUT,
    'POST /auth/login': [200, { accessToken: 'token', user }],
  });

  test('a demo build offers one-click logins with the demo password', async () => {
    vi.stubEnv('VITE_DEMO_MODE', 'true');
    const fetchMock = mockApi(loginAs(makeUser('PM', 'Priya')));
    renderApp('/login');
    fireEvent.click(await screen.findByRole('button', { name: 'Project manager' }));
    expect(
      await screen.findByRole('heading', { name: 'Dashboard' }, { timeout: 15_000 }),
    ).toBeInTheDocument();
    const [, { body }] = fetchMock.mock.calls.find(([url]) => url.endsWith('/auth/login'));
    expect(JSON.parse(body)).toEqual({ email: 'pm@demo.com', password: 'demo123' });
  });

  test('other builds show no demo logins', async () => {
    mockApi(LOGGED_OUT);
    renderApp('/login');
    await screen.findByLabelText('Email');
    expect(screen.queryByRole('heading', { name: 'Demo accounts' })).not.toBeInTheDocument();
  });

  test.each([
    ['/', 'ENGINEER', '/queue?pkg=PKG-1'],
    ['/admin', 'ADMIN', '/admin/users?pkg=PKG-1'],
  ])('%s sends a %s to their home page', async (path, role, target) => {
    mockApi(answersFor(makeDraft(), makeUser(role)));
    renderApp(path);
    await waitFor(() => expect(currentPath()).toBe(target));
  });

  test.each([
    ['CONTRACTOR', '/rfis', ['My RFIs', 'New RFI', 'Strip view']],
    ['ENGINEER', '/queue', ['Inspection queue', 'All RFIs', 'Strip view', 'Stuck stretches']],
    [
      'PM',
      '/dashboard',
      ['Dashboard', 'Strip view', 'Stuck stretches', 'Monthly plan', 'All RFIs'],
    ],
    [
      'ADMIN',
      '/admin/users',
      [
        'Users',
        'Packages',
        'Layers',
        'Variants',
        'Audit log',
        'Dashboard',
        'Strip view',
        'Stuck stretches',
        'Monthly plan',
        'All RFIs',
      ],
    ],
  ])('%s lands on %s with the right sidebar', async (role, path, labels) => {
    const fetchMock = mockApi(loginAs(makeUser(role, 'Asha')));
    renderApp('/');
    await screen.findByLabelText('Email');
    fillLogin(' asha@demo.com ', 'demo123');

    expect(await screen.findByText('Asha')).toBeInTheDocument();
    await waitFor(() => expect(currentPath()).toBe(`${path}?pkg=PKG-1`));
    expect(navLabels()).toEqual(labels);
    const [, options] = fetchMock.mock.calls.find(([url]) => url.endsWith('/auth/login'));
    expect(JSON.parse(options.body)).toEqual({ email: 'asha@demo.com', password: 'demo123' });
  });

  test('goes on to the page that was asked for', async () => {
    mockApi(loginAs(makeUser('PM')));
    renderApp('/strip?pkg=PKG-2');
    await screen.findByLabelText('Email');
    fillLogin('pm@demo.com', 'demo123');
    expect(await screen.findByRole('heading', { name: 'Strip view' })).toBeInTheDocument();
    expect(currentPath()).toBe('/strip?pkg=PKG-2');
  });

  test('does not go on to a page of another role', async () => {
    mockApi(loginAs(makeUser('PM')));
    renderApp('/queue');
    await screen.findByLabelText('Email');
    fillLogin('pm@demo.com', 'demo123');
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
  });

  test('checks the form before sending it', async () => {
    const fetchMock = mockApi(LOGGED_OUT);
    renderApp('/login');
    await screen.findByLabelText('Email');
    fillLogin('', '');
    expect(screen.getByText('Enter your email')).toBeInTheDocument();
    expect(screen.getByText('Enter your password')).toBeInTheDocument();

    fillLogin('nope', 'x');
    expect(screen.getByText('Enter a valid email')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test('shows the error of the API and can be tried again', async () => {
    mockApi({
      ...LOGGED_OUT,
      'POST /auth/login': () => apiError(401, 'INVALID_CREDENTIALS', 'Email or password is wrong'),
    });
    renderApp('/login');
    await screen.findByLabelText('Email');
    fillLogin('pm@demo.com', 'wrong');
    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is wrong');
    expect(screen.getByRole('button', { name: 'Log in' })).toBeEnabled();
  });

  test('the button is disabled while loading', async () => {
    mockApi({ ...LOGGED_OUT, 'POST /auth/login': () => new Promise(() => {}) });
    renderApp('/login');
    await screen.findByLabelText('Email');
    fillLogin('pm@demo.com', 'demo123');
    const button = screen.getByRole('button', { name: 'Log in' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
  });

  test('users who are logged in are sent on from the login page', async () => {
    mockApi(sessionOf(makeUser('ENGINEER')));
    renderApp('/login');
    expect(await screen.findByRole('heading', { name: 'Inspection queue' })).toBeInTheDocument();
  });
});

describe('end of the session', () => {
  test('logging out leads to the login, and the next user to their own home', async () => {
    const answers = {
      ...sessionOf(makeUser('CONTRACTOR', 'Suresh')),
      'POST /auth/logout': () => jsonResponse(204, null),
    };
    mockApi(answers);
    renderApp('/strip');
    fireEvent.click(await screen.findByRole('button', { name: 'Log out' }));
    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
    expect(tokenStore.get()).toBeNull();

    const pm = makeUser('PM', 'Priya');
    Object.assign(answers, {
      'POST /auth/login': [200, { accessToken: 'b', user: pm }],
      'GET /me': [200, pm],
    });
    fillLogin('pm@demo.com', 'demo123');
    expect(await screen.findByText('Priya')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.queryByText('Suresh')).not.toBeInTheDocument();
  });

  test('a logout in another tab ends the session here too', async () => {
    mockApi(sessionOf(makeUser('CONTRACTOR', 'Suresh')));
    renderApp('/strip');
    await screen.findByRole('button', { name: 'Log out' });

    const otherTab = new BroadcastChannel('rfi-auth');
    otherTab.postMessage({ type: 'logout', tab: 'other-tab' });
    otherTab.close();

    expect(await screen.findByText('You logged out in another tab.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(tokenStore.get()).toBeNull();
  });

  test('logging out tells the other tabs', async () => {
    mockApi({
      ...sessionOf(makeUser('CONTRACTOR', 'Suresh')),
      'POST /auth/logout': () => jsonResponse(204, null),
    });
    const otherTab = new BroadcastChannel('rfi-auth');
    const heard = new Promise((resolve) => {
      otherTab.onmessage = (event) => resolve(event.data);
    });
    renderApp('/strip');
    fireEvent.click(await screen.findByRole('button', { name: 'Log out' }));
    expect(await heard).toEqual({ type: 'logout', tab: expect.any(String) });
    otherTab.close();
  });

  test('the next user sees nothing of the one before', async () => {
    const answers = {
      ...sessionOf(makeUser('PM'), [PACKAGES[0]]),
      'POST /auth/logout': () => jsonResponse(204, null),
    };
    mockApi(answers);
    renderApp('/dashboard');
    expect((await screen.findAllByText('PKG-1')).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
    await screen.findByLabelText('Email');

    const engineer = makeUser('ENGINEER');
    Object.assign(answers, {
      ...sessionOf(engineer, [PACKAGES[1]]),
      'POST /auth/login': [200, { accessToken: 'b', user: engineer }],
    });
    fillLogin('engineer@demo.com', 'demo123');
    expect(await screen.findByText('PKG-2')).toBeInTheDocument();
    expect(screen.queryByText('PKG-1')).not.toBeInTheDocument();
    expect(currentPath()).toBe('/queue?pkg=PKG-2');
  });

  test('a logout that fails keeps the session and says so', async () => {
    mockApi({
      ...sessionOf(makeUser('PM')),
      'POST /auth/logout': () => Promise.reject(new TypeError('Failed')),
    });
    renderApp('/dashboard');
    fireEvent.click(await screen.findByRole('button', { name: 'Log out' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server');
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
  });

  test('an expired session says why on the login page', async () => {
    let refreshes = 0;
    mockApi({
      ...sessionOf(makeUser('PM')),
      'POST /auth/refresh': () => {
        refreshes += 1;
        return refreshes === 1
          ? jsonResponse(200, { accessToken: 'token' })
          : apiError(401, 'INVALID_REFRESH');
      },
      'GET /packages': () => apiError(401, 'TOKEN_EXPIRED'),
    });
    renderApp('/dashboard');
    expect(await screen.findByText('Session expired. Please log in again.')).toBeInTheDocument();
    expect(currentPath()).toBe('/login');
  });

  test('a disabled account is logged out with its reason', async () => {
    mockApi({
      ...sessionOf(makeUser('PM')),
      'GET /packages': () => apiError(401, 'ACCOUNT_DISABLED', 'This account is disabled'),
    });
    renderApp('/dashboard');
    expect(await screen.findByText('This account is disabled')).toBeInTheDocument();
    expect(tokenStore.get()).toBeNull();
  });
});

describe('pages and roles', () => {
  const HEADINGS = {
    '/rfis': /^(My|All) RFIs$/,
    '/rfis/new': 'New RFI',
    '/rfis/42': 'Draft #42',
    '/rfis/42/edit': 'Edit Draft #42',
    '/queue': 'Inspection queue',
    '/dashboard': 'Dashboard',
    '/strip': 'Strip view',
    '/stuck': 'Stuck stretches',
    '/plans': 'Monthly plan',
    '/admin/users': 'Users',
    '/admin/packages': 'Packages',
    '/admin/layers': 'Layers',
    '/admin/audit': 'Audit log',
  };
  const ALLOWED = {
    CONTRACTOR: ['/rfis', '/rfis/new', '/rfis/42', '/rfis/42/edit', '/strip'],
    ENGINEER: ['/rfis', '/rfis/42', '/queue', '/strip', '/stuck'],
    PM: ['/rfis', '/rfis/42', '/dashboard', '/strip', '/stuck', '/plans'],
    ADMIN: Object.keys(HEADINGS).filter(
      (path) => !['/rfis/new', '/rfis/42/edit', '/queue'].includes(path),
    ),
  };
  const CASES = Object.keys(ALLOWED).flatMap((role) =>
    Object.keys(HEADINGS).map((path) => [role, path]),
  );

  test.each(CASES)('%s at %s', async (role, path) => {
    mockApi(answersFor(makeDraft(), makeUser(role)));
    renderApp(path);
    if (ALLOWED[role].includes(path)) {
      const heading = { level: 1, name: HEADINGS[path] };
      expect(await screen.findByRole('heading', heading)).toBeInTheDocument();
    } else {
      expect(await screen.findByText('This page is not for your role')).toBeInTheDocument();
      expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    }
  });

  test.each(['/no-such-page', '/admin/nothing', '/rfis/1/2'])('%s is not found', async (path) => {
    mockApi(sessionOf(makeUser('ADMIN')));
    renderApp(path);
    expect(await screen.findByText('Page not found')).toBeInTheDocument();
  });

  test.each([
    ['/rfis', 'My RFIs'],
    ['/rfis/new', 'New RFI'],
    ['/rfis/42', 'My RFIs'],
  ])('%s marks "%s" as the current page', async (path, label) => {
    mockApi(answersFor(makeDraft()));
    renderApp(path);
    await screen.findByRole('navigation', { name: 'Main' });
    expect(screen.getByRole('link', { current: 'page' })).toHaveTextContent(label);
  });
});

describe('package switcher', () => {
  const switcher = () => screen.findByLabelText('Package');

  test('starts with the first package and puts it into the address', async () => {
    mockApi(sessionOf(makeUser('PM')));
    renderApp('/dashboard');
    expect(await switcher()).toHaveValue('PKG-1');
    await waitFor(() => expect(currentPath()).toBe('/dashboard?pkg=PKG-1'));
  });

  test('takes the package of the address, as after a reload', async () => {
    mockApi(sessionOf(makeUser('PM')));
    renderApp('/dashboard?pkg=PKG-2');
    expect(await switcher()).toHaveValue('PKG-2');
    expect(currentPath()).toBe('/dashboard?pkg=PKG-2');
  });

  test('a change goes into the address and along to other pages', async () => {
    mockApi(sessionOf(makeUser('PM')));
    renderApp('/dashboard?pkg=PKG-1&tab=x');
    fireEvent.change(await switcher(), { target: { value: 'PKG-2' } });
    await waitFor(() => expect(currentPath()).toBe('/dashboard?pkg=PKG-2&tab=x'));

    fireEvent.click(screen.getByRole('link', { name: 'Strip view' }));
    expect(await screen.findByRole('heading', { name: 'Strip view' })).toBeInTheDocument();
    expect(currentPath()).toBe('/strip?pkg=PKG-2');
    expect(await switcher()).toHaveValue('PKG-2');
  });

  test('a package that the user cannot see is replaced', async () => {
    mockApi(sessionOf(makeUser('PM')));
    renderApp('/dashboard?pkg=PKG-9');
    expect(await switcher()).toHaveValue('PKG-1');
    await waitFor(() => expect(currentPath()).toBe('/dashboard?pkg=PKG-1'));
  });

  test('with one package there is nothing to choose, with none it says so', async () => {
    mockApi(sessionOf(makeUser('CONTRACTOR'), [PACKAGES[0]]));
    const { unmount } = renderApp('/strip');
    expect(await screen.findByText('PKG-1')).toBeInTheDocument();
    expect(screen.queryByLabelText('Package')).not.toBeInTheDocument();
    unmount();

    mockApi(sessionOf(makeUser('ENGINEER'), []));
    renderApp('/queue');
    expect(await screen.findByText('No packages')).toBeInTheDocument();
    expect(currentPath()).toBe('/queue');
  });
});

test('the menu of small screens opens, and closes with Esc or after a click', async () => {
  mockApi(sessionOf(makeUser('PM')));
  renderApp('/dashboard');
  const menuButton = await screen.findByRole('button', { name: 'Menu' });
  const navCount = () => screen.getAllByRole('navigation', { name: 'Main' }).length;

  fireEvent.click(menuButton);
  expect(navCount()).toBe(2);
  expect(menuButton).toHaveAttribute('aria-expanded', 'true');
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(navCount()).toBe(1);

  fireEvent.click(menuButton);
  fireEvent.click(screen.getAllByRole('link', { name: 'Strip view' })[1]);
  expect(await screen.findByRole('heading', { name: 'Strip view' })).toBeInTheDocument();
  expect(navCount()).toBe(1);
});
