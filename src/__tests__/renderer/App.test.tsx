import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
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
        platform: 'darwin',
        snippetsStoreClient: {
          getAll: jest.fn().mockResolvedValue({ greeting: 'hello world' }),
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

  it.each(['New snippet', 'Update snippet', 'Delete snippet'])(
    'switches from the history page to the snippets page when %s is selected',
    async (command) => {
      Element.prototype.scrollIntoView = jest.fn();
      renderApp(['/clipboard-history']);
      expect(
        await screen.findByRole('heading', { name: 'cb' }),
      ).toHaveTextContent('History');

      fireEvent.click(
        screen.getByRole('button', { name: /Open Command Palette/ }),
      );
      fireEvent.click(await screen.findByRole('option', { name: command }));

      expect(
        await screen.findByRole('heading', { name: 'cb' }),
      ).toHaveTextContent('Snippets');
      expect(await screen.findByLabelText('Enter key')).toBeVisible();
      expect(await screen.findByText('hello world')).toBeInTheDocument();
    },
  );

  it.each([
    ['New snippet', '/'],
    ['Update snippet', '/'],
    ['Delete snippet', '/'],
    ['New snippet', '/clipboard-history'],
    ['Update snippet', '/clipboard-history'],
    ['Delete snippet', '/clipboard-history'],
  ])(
    'focuses the key input when %s is selected on %s',
    async (command, path) => {
      Element.prototype.scrollIntoView = jest.fn();
      renderApp([path]);

      fireEvent.click(
        await screen.findByRole('button', { name: /Open Command Palette/ }),
      );
      fireEvent.click(await screen.findByRole('option', { name: command }));

      // Wait for the snippets page, whose search input focuses itself on mount
      expect(await screen.findByText('hello world')).toBeInTheDocument();
      expect(screen.getByLabelText('Enter key')).toHaveFocus();
    },
  );

  it('fills the value field with the existing value when an update key matches', async () => {
    Element.prototype.scrollIntoView = jest.fn();
    renderApp(['/']);

    fireEvent.click(
      await screen.findByRole('button', { name: /Open Command Palette/ }),
    );
    fireEvent.click(
      await screen.findByRole('option', { name: 'Update snippet' }),
    );
    fireEvent.change(await screen.findByLabelText('Enter key'), {
      target: { value: 'greeting' },
    });

    expect(
      screen.getByLabelText(
        'Enter value. Leave blank to use clipboard content',
      ),
    ).toHaveValue('hello world');
  });
});
