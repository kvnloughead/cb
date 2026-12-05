import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import App from '../../renderer/App';
import AppProviders from '../../renderer/components/AppProviders/AppProviders';

const invoke = jest.fn();

function renderApp(historyEntries: string[]) {
  render(
    <AppProviders>
      <MemoryRouter initialEntries={historyEntries}>
        <App />
      </MemoryRouter>
    </AppProviders>,
  );
}

describe('App', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/');

    invoke.mockResolvedValue([]);
    Object.defineProperty(window, 'electron', {
      configurable: true,
      value: {
        configStoreClient: {
          getAll: jest.fn().mockResolvedValue(undefined),
          set: jest.fn(),
        },
        snippetsStoreClient: {
          getAll: jest.fn().mockResolvedValue({}),
          set: jest.fn().mockResolvedValue(undefined),
        },
        ipcRenderer: {
          invoke,
          sendMessage: jest.fn(),
          on: jest.fn(),
        },
      },
    });

    const mockMatchMedia = jest.fn().mockReturnValue({
      matches: [],
      addEventListener: () => {},
      removeEventListener: () => {},
    });

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: mockMatchMedia,
    });
  });

  it('renders the app and its main heading', async () => {
    renderApp(['/clipboard-history']);
    invoke.mockResolvedValue([{ id: 1, content: 'app test clip' }]);

    expect(
      await screen.findByRole('heading', { name: 'cb' }),
    ).toHaveTextContent('History');
    expect(await screen.findByText('app test clip')).toBeInTheDocument();
  });

  it('initially focuses on the search input', async () => {
    renderApp(['/']);
    expect(await screen.findByRole('searchbox')).toHaveFocus();

    renderApp(['clipboard-history']);
    expect(await screen.findByRole('searchbox')).toHaveFocus();
  });
});
