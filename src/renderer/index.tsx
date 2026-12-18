import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary/ErrorBoundary';
import AppProviders from './components/AppProviders/AppProviders';

// Log event handler errors, rejected promises, and IPC call errors.
window.addEventListener('error', (e) => console.error(e.error));
window.addEventListener('unhandledrejection', (e) => console.error(e.reason));

const container = document.getElementById('root') as HTMLElement;
const root = createRoot(container);
root.render(
  <ErrorBoundary>
    <MemoryRouter>
      <AppProviders>
        <App />
      </AppProviders>
    </MemoryRouter>
  </ErrorBoundary>,
);
