import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MainLayout from '../../renderer/components/MainLayout/MainLayout';
import SnippetsPage from '../../renderer/pages/SnippetsPage';
import Header from '../../renderer/components/Header/Header';
import { Snippets } from '../../shared/config';
import AppProviders from '../../renderer/components/AppProviders/AppProviders';

const snippets: Snippets = {};
for (let i = 1; i <= 10; i++) {
  snippets['snip' + i] = 'val' + i;
}
snippets['abc'] = 'xyz';
snippets['abcd'] = 'xyz';

const invoke = jest.fn();
let consoleError: jest.SpyInstance;

function renderSnippetsPage() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <AppProviders>
        <MainLayout
          header={<Header title="Snippets" />}
          main={<SnippetsPage />}
        />
      </AppProviders>
    </MemoryRouter>,
  );
}

describe('SnippetsPage', () => {
  beforeEach(() => {
    consoleError = jest.spyOn(console, 'error');
    invoke.mockReset();
    invoke.mockResolvedValue(snippets);

    Object.defineProperty(window, 'electron', {
      configurable: true,
      value: {
        platform: 'darwin',
        configStoreClient: {
          getAll: jest.fn().mockResolvedValue(undefined),
          set: jest.fn(),
        },
        snippetsStoreClient: {
          getAll: jest.fn().mockResolvedValue(snippets),
          set: jest.fn().mockResolvedValue(undefined),
        },
        ipcRenderer: {
          invoke,
          sendMessage: jest.fn(),
          on: jest.fn(),
        },
      },
    });
  });

  afterEach(() => {
    consoleError.mockRestore();
  });

  it('renders the header and the h1', async () => {
    renderSnippetsPage();
    await screen.findByText('snip1');

    expect(screen.getByRole('banner')).toBeInTheDocument();
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.textContent).toBe('Snippets');
  });

  it('renders the search input inside SnippetsPage', async () => {
    renderSnippetsPage();
    await screen.findByText('snip1');

    expect(screen.getByRole('searchbox')).toBeInTheDocument();
  });

  it('renders ClipHistoryList inside SnippetsPage', async () => {
    renderSnippetsPage();
    await screen.findByText('snip1');

    const clipList = document.querySelector('.main ul.snippet-list');
    expect(clipList).toBeInTheDocument();
  });

  it('loads snippets from the store on startup', async () => {
    renderSnippetsPage();
    for (let i = 1; i <= 10; i++) {
      expect(
        await screen.findByRole('button', { name: `select snippet ${i}` }),
      ).toBeInTheDocument();
      expect(await screen.findByText('snip' + i)).toBeInTheDocument();
      expect(await screen.findByText('val' + i)).toBeInTheDocument();
    }
  });

  it('filters listed snips according to search query', async () => {
    renderSnippetsPage();
    await screen.findByText('snip1');

    const searchInput: HTMLInputElement = screen.getByRole('searchbox', {
      name: 'Type to search',
    });
    fireEvent.change(searchInput, {
      target: { value: 'abc' },
    });

    expect(screen.queryByText('abc')).toBeInTheDocument();
    expect(screen.queryByText('abcd')).toBeInTheDocument();
    expect(screen.queryByText('snip1')).not.toBeInTheDocument();

    fireEvent.change(searchInput, {
      target: { value: 'abcd' },
    });

    expect(screen.queryByText('abc')).not.toBeInTheDocument();
    expect(screen.queryByText('abcd')).toBeInTheDocument();
    expect(screen.queryByText('snip1')).not.toBeInTheDocument();
  });

  it("sends 'add-to-clipboard' when a snippet's button is clicked", async () => {
    renderSnippetsPage();
    const snippetSelectBtn = await screen.findByRole('button', {
      name: 'select snippet 1',
    });
    fireEvent.click(snippetSelectBtn);
    expect(window.electron.ipcRenderer.sendMessage).toHaveBeenCalledTimes(1);
    expect(window.electron.ipcRenderer.sendMessage).toHaveBeenCalledWith(
      'add-to-clipboard',
      'val1',
    );
  });

  it("sends 'add-to-clipboard' when the appropriate keyboard shortcut is used", async () => {
    renderSnippetsPage();
    await screen.findByText('snip1');

    for (const [key, code, content] of [
      ['1', 'Digit1', 'val1'],
      ['2', 'Digit2', 'val2'],
    ] as const) {
      jest.clearAllMocks();
      fireEvent.keyDown(document, { key, code, metaKey: true });
      expect(window.electron.ipcRenderer.sendMessage).toHaveBeenCalledTimes(1);
      expect(window.electron.ipcRenderer.sendMessage).toHaveBeenCalledWith(
        'add-to-clipboard',
        content,
      );

      jest.clearAllMocks();
      fireEvent.keyDown(document, { key, code, ctrlKey: true });
      expect(window.electron.ipcRenderer.sendMessage).not.toHaveBeenCalled();
    }
  });

  it('adds selection buttons for all snippets', async () => {
    renderSnippetsPage();
    await screen.findByRole('button', { name: 'select snippet 1' });

    for (let i = 1; i <= 10; i++) {
      expect(
        screen.getByRole('button', { name: `select snippet ${i}` }),
      ).toBeInTheDocument();
    }
  });

  it('only shows the keyboard shortcut for the first 9 items', async () => {
    renderSnippetsPage();

    const isMac = window.electron.platform === 'darwin';
    await screen.findByText(`${isMac ? '⌘' : '⌃'} 1`);

    for (let i = 1; i <= 9; i++) {
      expect(screen.getByText(`${isMac ? '⌘' : '⌃'} ${i}`)).toBeInTheDocument();
    }

    expect(
      screen.queryByText(`${isMac ? '⌘' : '⌃'} 10`),
    ).not.toBeInTheDocument();
  });

  describe('while typing a key in the snippet modal', () => {
    beforeEach(() => {
      Element.prototype.scrollIntoView = jest.fn();
    });

    async function openSnippetModal(command: string) {
      renderSnippetsPage();
      await screen.findByText('snip1');
      fireEvent.click(
        screen.getByRole('button', { name: /Open Command Palette/ }),
      );
      fireEvent.click(await screen.findByRole('option', { name: command }));
      return screen.findByLabelText('Enter key');
    }

    function listedKeys() {
      return Array.from(
        document.querySelectorAll('.snippet-list li .key'),
        (el) => el.textContent,
      );
    }

    it('filters the snippets list to keys starting with the typed key', async () => {
      const keyInput = await openSnippetModal('Delete snippet');

      fireEvent.change(keyInput, { target: { value: 'ab' } });

      expect(listedKeys()).toEqual(['abc', 'abcd']);
    });

    it('matches on key prefix only, not values or substrings', async () => {
      const keyInput = await openSnippetModal('New snippet');

      fireEvent.change(keyInput, { target: { value: 'val' } });
      expect(listedKeys()).toEqual([]);

      fireEvent.change(keyInput, { target: { value: 'bc' } });
      expect(listedKeys()).toEqual([]);
    });

    it('highlights the snippet whose key exactly matches', async () => {
      const keyInput = await openSnippetModal('Update snippet');

      fireEvent.change(keyInput, { target: { value: 'abc' } });

      const rows = document.querySelectorAll('.snippet-list li');
      expect(rows).toHaveLength(2);
      expect(rows[0]).toHaveClass('exact-match');
      expect(rows[1]).not.toHaveClass('exact-match');
    });

    it('shows every snippet while the key is empty', async () => {
      await openSnippetModal('New snippet');

      expect(listedKeys()).toHaveLength(12);
    });

    it('restores the full list when the modal closes', async () => {
      const keyInput = await openSnippetModal('Delete snippet');
      fireEvent.change(keyInput, { target: { value: 'ab' } });
      expect(listedKeys()).toEqual(['abc', 'abcd']);

      fireEvent.keyDown(document, { key: 'Escape' });

      await waitFor(() => {
        expect(listedKeys()).toHaveLength(12);
      });
      expect(document.querySelector('.exact-match')).not.toBeInTheDocument();
    });
  });
});
