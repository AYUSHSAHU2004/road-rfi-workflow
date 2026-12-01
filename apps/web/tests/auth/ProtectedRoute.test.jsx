import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AuthContext } from '../../src/auth/AuthContext.js';
import ProtectedRoute from '../../src/auth/ProtectedRoute.jsx';
import { makeUser } from '../helpers/renderApp.jsx';

function LoginSpy() {
  const { state } = useLocation();
  return <p>login, from {state.from?.pathname ?? 'nowhere'}</p>;
}

/** Renders a page for PMs as the given user. */
function renderPage(user, { hasLoggedOut = false } = {}) {
  const hasRole = (...roles) => user !== null && roles.includes(user.role);
  render(
    <AuthContext.Provider value={{ user, hasRole, hasLoggedOut }}>
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="/login" element={<LoginSpy />} />
          <Route element={<ProtectedRoute />}>
            <Route
              path="/dashboard"
              element={<ProtectedRoute roles={['PM']}>the page</ProtectedRoute>}
            />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

test('sends users without a session to the login and remembers the page', () => {
  renderPage(null);
  expect(screen.getByText('login, from /dashboard')).toBeInTheDocument();
});

test('forgets the page after a logout', () => {
  renderPage(null, { hasLoggedOut: true });
  expect(screen.getByText('login, from nowhere')).toBeInTheDocument();
});

test('shows the page to the right role', () => {
  renderPage(makeUser('PM'));
  expect(screen.getByText('the page')).toBeInTheDocument();
});

test('shows a friendly page to the wrong role, with a way home', () => {
  renderPage(makeUser('CONTRACTOR'));
  expect(screen.getByText('This page is not for your role')).toBeInTheDocument();
  expect(screen.getByRole('link')).toHaveAttribute('href', '/rfis');
  expect(screen.queryByText('the page')).not.toBeInTheDocument();
});
