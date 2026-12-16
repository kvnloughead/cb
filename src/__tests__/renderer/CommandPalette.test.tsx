import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import CommandPalette from '../../renderer/components/CommandPalette/CommandPalette';
import AppProviders from '../../renderer/components/AppProviders/AppProviders';

const configStoreClient = {
  getAll: jest.fn(),
  set: jest.fn(),
};

const snippetsStoreClient = {
  getAll: jest.fn(),
  set: jest.fn(),
  delete: jest.fn(),
};

function renderCommandPalette(initialPath = '/') {
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AppProviders>
        <Routes>
          <Route
            path="/"
            element={
              <>
                <h1>Snippets page</h1>
                <CommandPalette />
              </>
            }
          />
          <Route
            path="/clipboard-history"
            element={
              <>
                <h1>History page</h1>
                <CommandPalette />
              </>
            }
          />
        </Routes>
      </AppProviders>
    </MemoryRouter>,
  );
}

afterEach(() => {
  jest.restoreAllMocks();
});

beforeEach(() => {
  Element.prototype.scrollIntoView = jest.fn();
  configStoreClient.getAll.mockReset().mockResolvedValue({});
  configStoreClient.set.mockReset().mockResolvedValue(undefined);
  snippetsStoreClient.getAll.mockReset().mockResolvedValue({});
  snippetsStoreClient.set.mockReset().mockResolvedValue(undefined);
  snippetsStoreClient.delete.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.open = true;
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.open = false;
    },
  });
  Object.defineProperty(window, 'electron', {
    configurable: true,
    value: {
      platform: 'darwin',
      configStoreClient,
      snippetsStoreClient,
    },
  });
});

describe('CommandPalette', () => {
  it('focuses the input when opened', async () => {
    renderCommandPalette();

    fireEvent.click(
      await screen.findByRole('button', { name: /Open Command Palette/ }),
    );

    expect(
      await screen.findByPlaceholderText('Type a command or search...'),
    ).toHaveFocus();
  });

  it('selects command items with arrow keys and Enter', async () => {
    renderCommandPalette();

    fireEvent.click(
      await screen.findByRole('button', { name: /Open Command Palette/ }),
    );
    const input = await screen.findByPlaceholderText(
      'Type a command or search...',
    );
    const selectedBefore = screen.getByRole('option', {
      selected: true,
    });

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    await waitFor(() => {
      expect(screen.getByRole('option', { selected: true })).not.toBe(
        selectedBefore,
      );
    });

    fireEvent.keyDown(input, { key: 'Enter' });
  });

  it('clears the search when entering a submenu from filtered results', async () => {
    renderCommandPalette();

    fireEvent.click(
      await screen.findByRole('button', { name: /Open Command Palette/ }),
    );
    const input = await screen.findByPlaceholderText(
      'Type a command or search...',
    );

    fireEvent.change(input, { target: { value: 'Change theme' } });
    fireEvent.click(screen.getByRole('option', { name: 'Change theme' }));

    expect(input).toHaveValue('');
    expect(
      screen.getByRole('option', { name: 'Change theme to light' }),
    ).toBeVisible();
    expect(
      screen.getByRole('option', { name: 'Change theme to dark' }),
    ).toBeVisible();
    expect(
      screen.getByRole('option', { name: 'Change theme to system' }),
    ).toBeVisible();
    expect(screen.queryByText('No results found.')).not.toBeInTheDocument();
  });

  it('shows matching submenu commands when searching from the main menu', async () => {
    renderCommandPalette();

    fireEvent.click(
      await screen.findByRole('button', { name: /Open Command Palette/ }),
    );
    const input = await screen.findByPlaceholderText(
      'Type a command or search...',
    );

    fireEvent.change(input, { target: { value: 'dark' } });

    expect(
      await screen.findByRole('option', { name: 'Change theme to dark' }),
    ).toBeVisible();
    expect(screen.queryByText('No results found.')).not.toBeInTheDocument();
  });

  it.each([
    { command: 'New snippet' },
    { command: 'Update snippet' },
    { command: 'Delete snippet' },
  ])(
    'opens the snippet modal when $command is selected',
    async ({ command }) => {
      renderCommandPalette();

      fireEvent.click(
        await screen.findByRole('button', { name: /Open Command Palette/ }),
      );
      fireEvent.click(await screen.findByRole('option', { name: command }));

      expect(await screen.findByLabelText('Enter key')).toBeVisible();
      expect(document.querySelector('.snippet-modal')).toHaveClass('open');
    },
  );

  it.each([
    { command: 'New snippet' },
    { command: 'Update snippet' },
    { command: 'Delete snippet' },
  ])(
    'switches to the snippets page when $command is selected from the history page',
    async ({ command }) => {
      renderCommandPalette('/clipboard-history');
      expect(
        await screen.findByRole('heading', { name: 'History page' }),
      ).toBeInTheDocument();

      fireEvent.click(
        await screen.findByRole('button', { name: /Open Command Palette/ }),
      );
      fireEvent.click(await screen.findByRole('option', { name: command }));

      expect(
        await screen.findByRole('heading', { name: 'Snippets page' }),
      ).toBeInTheDocument();
      expect(await screen.findByLabelText('Enter key')).toBeVisible();
    },
  );

  it('clears the search after selecting a filtered theme option', async () => {
    renderCommandPalette();

    fireEvent.click(
      await screen.findByRole('button', { name: /Open Command Palette/ }),
    );
    const input = await screen.findByPlaceholderText(
      'Type a command or search...',
    );

    fireEvent.change(input, { target: { value: 'Change theme' } });
    fireEvent.click(screen.getByRole('option', { name: 'Change theme' }));
    fireEvent.change(input, { target: { value: 'dark' } });
    fireEvent.click(
      screen.getByRole('option', { name: 'Change theme to dark' }),
    );

    await waitFor(() => {
      expect(configStoreClient.set).toHaveBeenCalledWith('theme', 'dark');
    });
    expect(input).toHaveValue('');
    expect(screen.queryByText('No results found.')).not.toBeInTheDocument();
  });

  describe('Delete snippet', () => {
    async function openDeleteSnippet() {
      fireEvent.click(
        await screen.findByRole('button', { name: /Open Command Palette/ }),
      );
      fireEvent.click(
        await screen.findByRole('option', { name: 'Delete snippet' }),
      );
      return screen.findByLabelText('Enter key');
    }

    it('shows only the key input', async () => {
      renderCommandPalette();

      await openDeleteSnippet();

      expect(
        screen.queryByLabelText(
          'Enter value. Leave blank to use clipboard content',
        ),
      ).not.toBeInTheDocument();
    });

    it('deletes the snippet after confirmation and closes the modal', async () => {
      snippetsStoreClient.getAll.mockResolvedValue({
        doomed: 'bye',
        kept: 'hi',
      });
      renderCommandPalette();

      fireEvent.change(await openDeleteSnippet(), {
        target: { value: 'doomed' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Submit/ }));
      expect(
        await screen.findByRole('heading', {
          name: 'Delete snippet "doomed"?',
        }),
      ).toBeVisible();
      expect(snippetsStoreClient.delete).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: 'OK' }));

      await waitFor(() => {
        expect(snippetsStoreClient.delete).toHaveBeenCalledWith('doomed');
      });
      expect(snippetsStoreClient.delete).toHaveBeenCalledTimes(1);
      await waitFor(() => {
        expect(screen.queryByLabelText('Enter key')).not.toBeInTheDocument();
      });
    });

    it('does not delete when the confirmation is cancelled', async () => {
      snippetsStoreClient.getAll.mockResolvedValue({ doomed: 'bye' });
      renderCommandPalette();

      fireEvent.change(await openDeleteSnippet(), {
        target: { value: 'doomed' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Submit/ }));
      await screen.findByRole('heading', { name: 'Delete snippet "doomed"?' });
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(snippetsStoreClient.delete).not.toHaveBeenCalled();
      expect(screen.getByLabelText('Enter key')).toBeVisible();
    });

    it('shows an error and does not delete when the key does not exist', async () => {
      snippetsStoreClient.getAll.mockResolvedValue({ kept: 'hi' });
      renderCommandPalette();

      fireEvent.change(await openDeleteSnippet(), {
        target: { value: 'missing' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Submit/ }));

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'No snippet found with key "missing"',
      );
      expect(
        screen.queryByRole('heading', { name: /Delete snippet/ }),
      ).not.toBeInTheDocument();
      expect(snippetsStoreClient.delete).not.toHaveBeenCalled();
    });

    it('keeps the modal open with an error when the delete fails', async () => {
      const consoleSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});
      snippetsStoreClient.getAll.mockResolvedValue({ doomed: 'bye' });
      snippetsStoreClient.delete.mockRejectedValue(new Error('IPC failed'));
      renderCommandPalette();

      fireEvent.change(await openDeleteSnippet(), {
        target: { value: 'doomed' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Submit/ }));
      await screen.findByRole('heading', { name: 'Delete snippet "doomed"?' });
      fireEvent.click(screen.getByRole('button', { name: 'OK' }));

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Failed to delete snippet "doomed"',
      );
      expect(screen.getByLabelText('Enter key')).toBeVisible();
      consoleSpy.mockRestore();
    });
  });
});
