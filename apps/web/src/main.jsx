import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { createQueryClient } from './api/queryClient.js';
import App from './App.jsx';
import AuthProvider from './auth/AuthProvider.jsx';
import ToastProvider from './components/ui/ToastProvider.jsx';
import './index.css';

const queryClient = createQueryClient();

// A data router, because only that can hold back a navigation (unsaved changes). The routes
// themselves are in App.
const router = createBrowserRouter([
  {
    path: '*',
    element: (
      <AuthProvider>
        <App />
      </AuthProvider>
    ),
  },
]);

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
);
