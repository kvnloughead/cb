import '@testing-library/jest-dom';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import AppProviders from '../../renderer/components/AppProviders/AppProviders';
import SnippetModal from '../../renderer/components/SnippetModal/SnippetModal';
import { useSnippetModal } from '../../renderer/contexts/SnippetModalContext';
import { useSnippets } from '../../renderer/contexts/StoreContext';
import type { Snippets } from '../../shared/config';

const snippetsStoreClient = {
  getAll: jest.fn(),
  set: jest.fn(),
};

function SnippetModalHarness() {
  const { open, keyDraft } = useSnippetModal();
  const { data } = useSnippets();

  return (
    <>
      <button onClick={() => open({ mode: 'new' })}>Open new snippet</button>
      <button onClick={() => open({ mode: 'update' })}>
        Open update snippet
      </button>
      <button onClick={() => open({ mode: 'delete' })}>
        Open delete snippet
      </button>
      <output data-testid="snippet-data">{JSON.stringify(data)}</output>
      <output data-testid="key-draft">{keyDraft}</output>
      <SnippetModal />
    </>
  );
}

function renderSnippetModal(snippets: Snippets = {}) {
  render(
    <AppProviders>
      <SnippetModalHarness />
    </AppProviders>,
  );

  return waitFor(() => {
    expect(screen.getByTestId('snippet-data')).toHaveTextContent(
      JSON.stringify(snippets),
    );
  });
}

beforeEach(() => {
  snippetsStoreClient.getAll.mockReset().mockResolvedValue({});
  snippetsStoreClient.set.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(window, 'electron', {
    configurable: true,
    value: {
      platform: 'darwin',
      configStoreClient: {
        getAll: jest.fn().mockResolvedValue({}),
        set: jest.fn().mockResolvedValue(undefined),
      },
      snippetsStoreClient,
    },
  });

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
});

describe('SnippetModal', () => {
  it('prompts before overwriting an existing key in new mode', async () => {
    const snippets = { existing: 'old value' };
    snippetsStoreClient.getAll.mockResolvedValue(snippets);
    await renderSnippetModal(snippets);

    fireEvent.click(screen.getByRole('button', { name: 'Open new snippet' }));
    fireEvent.change(screen.getByLabelText('Enter key'), {
      target: { value: 'existing' },
    });
    fireEvent.change(
      screen.getByLabelText(
        'Enter value. Leave blank to use clipboard content',
      ),
      { target: { value: 'new value' } },
    );
    fireEvent.click(screen.getByRole('button', { name: /Submit/ }));

    expect(
      await screen.findByRole('heading', {
        name: 'Update existing snippet?',
      }),
    ).toBeVisible();
  });

  it('prompts before creating a missing key in update mode', async () => {
    await renderSnippetModal();

    fireEvent.click(
      screen.getByRole('button', { name: 'Open update snippet' }),
    );
    fireEvent.change(screen.getByLabelText('Enter key'), {
      target: { value: 'missing' },
    });
    fireEvent.change(
      screen.getByLabelText(
        'Enter value. Leave blank to use clipboard content',
      ),
      { target: { value: 'new value' } },
    );
    fireEvent.click(screen.getByRole('button', { name: /Submit/ }));

    expect(
      await screen.findByRole('heading', { name: 'Create new snippet?' }),
    ).toBeVisible();
  });

  it('adds a snippet and closes the modal after successful submission', async () => {
    await renderSnippetModal();

    fireEvent.click(screen.getByRole('button', { name: 'Open new snippet' }));
    fireEvent.change(screen.getByLabelText('Enter key'), {
      target: { value: 'new-key' },
    });
    fireEvent.change(
      screen.getByLabelText(
        'Enter value. Leave blank to use clipboard content',
      ),
      { target: { value: 'new value' } },
    );
    fireEvent.click(screen.getByRole('button', { name: /Submit/ }));

    await waitFor(() => {
      expect(screen.getByTestId('snippet-data')).toHaveTextContent(
        '{"new-key":"new value"}',
      );
    });
    expect(snippetsStoreClient.set).toHaveBeenCalledWith(
      'new-key',
      'new value',
    );
    expect(document.querySelector('.snippet-modal')).not.toHaveClass('open');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('updates an existing snippet and closes the snippet modal', async () => {
    const snippets = { existing: 'old value' };
    snippetsStoreClient.getAll.mockResolvedValue(snippets);
    await renderSnippetModal(snippets);

    fireEvent.click(
      screen.getByRole('button', { name: 'Open update snippet' }),
    );
    fireEvent.change(screen.getByLabelText('Enter key'), {
      target: { value: 'existing' },
    });
    fireEvent.change(
      screen.getByLabelText(
        'Enter value. Leave blank to use clipboard content',
      ),
      { target: { value: 'updated value' } },
    );
    fireEvent.click(screen.getByRole('button', { name: /Submit/ }));

    await waitFor(() => {
      expect(screen.getByTestId('snippet-data')).toHaveTextContent(
        '{"existing":"updated value"}',
      );
    });
    expect(snippetsStoreClient.set).toHaveBeenCalledWith(
      'existing',
      'updated value',
    );
    expect(document.querySelector('.snippet-modal')).not.toHaveClass('open');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('saves an overwrite after confirmation and closes both modals', async () => {
    const snippets = { existing: 'old value' };
    snippetsStoreClient.getAll.mockResolvedValue(snippets);
    await renderSnippetModal(snippets);

    fireEvent.click(screen.getByRole('button', { name: 'Open new snippet' }));
    fireEvent.change(screen.getByLabelText('Enter key'), {
      target: { value: 'existing' },
    });
    fireEvent.change(
      screen.getByLabelText(
        'Enter value. Leave blank to use clipboard content',
      ),
      { target: { value: 'updated value' } },
    );
    fireEvent.click(screen.getByRole('button', { name: /Submit/ }));
    await screen.findByRole('heading', {
      name: 'Update existing snippet?',
    });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));

    await waitFor(() => {
      expect(screen.getByTestId('snippet-data')).toHaveTextContent(
        '{"existing":"updated value"}',
      );
    });
    expect(snippetsStoreClient.set).toHaveBeenCalledWith(
      'existing',
      'updated value',
    );
    expect(document.querySelector('.snippet-modal')).not.toHaveClass('open');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  describe('key completion', () => {
    const snippets = {
      'git-log': 'git log --oneline',
      'git-status': 'git status',
      'docker-ps': 'docker ps',
    };
    const valueLabel = 'Enter value. Leave blank to use clipboard content';

    async function openModal(mode: 'new' | 'update' | 'delete') {
      snippetsStoreClient.getAll.mockResolvedValue(snippets);
      await renderSnippetModal(snippets);
      const buttonName = {
        new: 'Open new snippet',
        update: 'Open update snippet',
        delete: 'Open delete snippet',
      }[mode];
      fireEvent.click(screen.getByRole('button', { name: buttonName }));
      const keyInput = screen.getByLabelText('Enter key');
      keyInput.focus();
      return keyInput;
    }

    it('mirrors the typed key to the modal context', async () => {
      const keyInput = await openModal('new');

      fireEvent.change(keyInput, { target: { value: 'git' } });

      expect(screen.getByTestId('key-draft')).toHaveTextContent('git');
    });

    it('lists matching keys below the input, excluding an exact match', async () => {
      const keyInput = await openModal('delete');

      fireEvent.change(keyInput, { target: { value: 'git' } });
      const listbox = screen.getByRole('listbox', { name: 'Matching keys' });
      expect(
        Array.from(
          listbox.querySelectorAll('[role="option"]'),
          (o) => o.textContent,
        ),
      ).toEqual(['git-log', 'git-status']);

      fireEvent.change(keyInput, { target: { value: 'git-log' } });
      expect(
        screen.queryByRole('listbox', { name: 'Matching keys' }),
      ).not.toBeInTheDocument();
    });

    it('fills the key when a suggestion is clicked', async () => {
      const keyInput = await openModal('delete');

      fireEvent.change(keyInput, { target: { value: 'git' } });
      fireEvent.click(screen.getByRole('option', { name: 'git-status' }));

      expect(keyInput).toHaveValue('git-status');
      expect(keyInput).toHaveFocus();
    });

    it.each([
      { typed: 'dock', expected: 'docker-ps', case: 'a unique match' },
      { typed: 'g', expected: 'git-', case: 'the common prefix' },
      { typed: 'git-', expected: 'git-', case: 'nothing more when ambiguous' },
      { typed: 'npm', expected: 'npm', case: 'nothing when no key matches' },
    ])('Tab completes $case', async ({ typed, expected }) => {
      const keyInput = await openModal('new');
      fireEvent.change(keyInput, { target: { value: typed } });

      const notCancelled = fireEvent.keyDown(keyInput, { key: 'Tab' });

      expect(keyInput).toHaveValue(expected);
      expect(screen.getByTestId('key-draft')).toHaveTextContent(expected);
      // Tab never leaves the key input
      expect(notCancelled).toBe(false);
    });

    it('does not intercept Shift+Tab', async () => {
      const keyInput = await openModal('new');
      fireEvent.change(keyInput, { target: { value: 'dock' } });

      const notCancelled = fireEvent.keyDown(keyInput, {
        key: 'Tab',
        shiftKey: true,
      });

      expect(notCancelled).toBe(true);
      expect(keyInput).toHaveValue('dock');
    });

    it('jumps to the value input with Cmd+ArrowDown', async () => {
      const keyInput = await openModal('new');

      fireEvent.keyDown(keyInput, { key: 'ArrowDown', metaKey: true });

      expect(screen.getByLabelText(valueLabel)).toHaveFocus();
    });

    it('jumps back to the key input with Cmd+ArrowUp', async () => {
      await openModal('new');
      const valueInput = screen.getByLabelText(valueLabel);
      valueInput.focus();

      fireEvent.keyDown(valueInput, { key: 'ArrowUp', metaKey: true });

      expect(screen.getByLabelText('Enter key')).toHaveFocus();
    });

    it('does not jump to the key input on a plain ArrowUp', async () => {
      await openModal('new');
      const valueInput = screen.getByLabelText(valueLabel);
      valueInput.focus();

      fireEvent.keyDown(valueInput, { key: 'ArrowUp' });

      expect(valueInput).toHaveFocus();
    });

    it('does not jump to the value input on a plain ArrowDown', async () => {
      const keyInput = await openModal('new');

      fireEvent.keyDown(keyInput, { key: 'ArrowDown' });

      expect(keyInput).toHaveFocus();
    });

    it('shows the shortcuts in a visible hint', async () => {
      await openModal('new');

      expect(
        screen.getByText('Tab completes · ⌘↑ / ⌘↓ move focus · ⌘Enter submits'),
      ).toBeVisible();
    });

    it('fills the existing value in update mode when the key matches', async () => {
      const keyInput = await openModal('update');
      const valueInput = screen.getByLabelText(valueLabel);

      fireEvent.change(keyInput, { target: { value: 'dock' } });
      expect(valueInput).toHaveValue('');

      fireEvent.keyDown(keyInput, { key: 'Tab' });
      expect(valueInput).toHaveValue('docker ps');

      // Moving to another existing key replaces the auto-filled value
      fireEvent.change(keyInput, { target: { value: 'git-log' } });
      expect(valueInput).toHaveValue('git log --oneline');

      // Leaving existing keys clears it again
      fireEvent.change(keyInput, { target: { value: 'git-lo' } });
      expect(valueInput).toHaveValue('');
    });

    it('does not overwrite a value the user typed in update mode', async () => {
      const keyInput = await openModal('update');
      const valueInput = screen.getByLabelText(valueLabel);

      fireEvent.change(valueInput, { target: { value: 'my own value' } });
      fireEvent.change(keyInput, { target: { value: 'docker-ps' } });

      expect(valueInput).toHaveValue('my own value');
    });

    it('does not fill the value in new mode', async () => {
      const keyInput = await openModal('new');

      fireEvent.change(keyInput, { target: { value: 'docker-ps' } });

      expect(screen.getByLabelText(valueLabel)).toHaveValue('');
    });

    it('submits with Cmd+Enter from the value input', async () => {
      const keyInput = await openModal('new');
      fireEvent.change(keyInput, { target: { value: 'npm-test' } });
      const valueInput = screen.getByLabelText(valueLabel);
      fireEvent.change(valueInput, { target: { value: 'npm test' } });

      fireEvent.keyDown(valueInput, { key: 'Enter', metaKey: true });

      await waitFor(() => {
        expect(snippetsStoreClient.set).toHaveBeenCalledWith(
          'npm-test',
          'npm test',
        );
      });
    });

    it('submits with Cmd+Enter from the key input', async () => {
      const keyInput = await openModal('delete');
      fireEvent.change(keyInput, { target: { value: 'docker-ps' } });

      fireEvent.keyDown(keyInput, { key: 'Enter', metaKey: true });

      expect(
        await screen.findByRole('heading', {
          name: 'Delete snippet "docker-ps"?',
        }),
      ).toBeVisible();
    });

    it('does not submit on a plain Enter in the value input', async () => {
      const keyInput = await openModal('new');
      fireEvent.change(keyInput, { target: { value: 'npm-test' } });
      const valueInput = screen.getByLabelText(valueLabel);

      fireEvent.keyDown(valueInput, { key: 'Enter' });

      expect(snippetsStoreClient.set).not.toHaveBeenCalled();
    });

    it('shows Cmd+Enter on the submit button', async () => {
      await openModal('new');

      expect(screen.getByRole('button', { name: /Submit/ })).toHaveTextContent(
        'Submit (⌘ Enter)',
      );
    });
  });

  describe('screen reader support', () => {
    const snippets = {
      'git-log': 'git log --oneline',
      'git-status': 'git status',
      'docker-ps': 'docker ps',
    };
    const valueLabel = 'Enter value. Leave blank to use clipboard content';

    async function openModal(mode: 'new' | 'update' | 'delete') {
      snippetsStoreClient.getAll.mockResolvedValue(snippets);
      await renderSnippetModal(snippets);
      const buttonName = {
        new: 'Open new snippet',
        update: 'Open update snippet',
        delete: 'Open delete snippet',
      }[mode];
      fireEvent.click(screen.getByRole('button', { name: buttonName }));
      const keyInput = screen.getByRole('combobox', { name: 'Enter key' });
      keyInput.focus();
      return keyInput;
    }

    // Scope to the modal; the test harness's <output> elements are also statuses
    const announcement = () =>
      within(document.querySelector('.snippet-modal') as HTMLElement).getByRole(
        'status',
      );

    it('exposes the key input as a list autocomplete combobox', async () => {
      const keyInput = await openModal('new');

      expect(keyInput).toHaveAttribute('aria-autocomplete', 'list');
      expect(keyInput).toHaveAttribute('aria-controls', 'key-suggestions');
      expect(keyInput).toHaveAttribute('aria-expanded', 'false');

      fireEvent.change(keyInput, { target: { value: 'git' } });
      expect(keyInput).toHaveAttribute('aria-expanded', 'true');
    });

    it('describes the keyboard shortcuts on the key input', async () => {
      const keyInput = await openModal('new');

      expect(keyInput).toHaveAccessibleDescription(
        'Tab completes the key. Up and Down Arrow choose a matching key. Command Down Arrow moves to the value. Command Enter submits.',
      );
    });

    it('omits the value shortcut from the description in delete mode', async () => {
      const keyInput = await openModal('delete');

      expect(keyInput).toHaveAccessibleDescription(
        'Tab completes the key. Up and Down Arrow choose a matching key. Command Enter submits.',
      );
    });

    it('includes a validation error in the key input description', async () => {
      const keyInput = await openModal('delete');
      fireEvent.change(keyInput, { target: { value: 'missing' } });

      fireEvent.click(screen.getByRole('button', { name: /Submit/ }));

      expect(keyInput).toHaveAccessibleDescription(
        expect.stringContaining('No snippet found with key "missing"'),
      );
    });

    it('describes the shortcuts on the value input', async () => {
      await openModal('new');

      expect(screen.getByLabelText(valueLabel)).toHaveAccessibleDescription(
        'Command Up Arrow returns to the key. Command Enter submits.',
      );
    });

    it('uses Control in descriptions on non-macOS platforms', async () => {
      window.electron.platform = 'linux';
      const keyInput = await openModal('new');

      expect(keyInput).toHaveAccessibleDescription(
        expect.stringContaining('Control Down Arrow moves to the value.'),
      );
      fireEvent.keyDown(keyInput, { key: 'ArrowDown', ctrlKey: true });
      expect(screen.getByLabelText(valueLabel)).toHaveFocus();
    });

    it('moves through suggestions with the arrow keys and selects with Enter', async () => {
      const keyInput = await openModal('delete');
      fireEvent.change(keyInput, { target: { value: 'git' } });

      fireEvent.keyDown(keyInput, { key: 'ArrowDown' });
      expect(screen.getByRole('option', { name: 'git-log' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      expect(keyInput).toHaveAttribute(
        'aria-activedescendant',
        'key-suggestion-0',
      );

      fireEvent.keyDown(keyInput, { key: 'ArrowDown' });
      fireEvent.keyDown(keyInput, { key: 'ArrowDown' });
      expect(
        screen.getByRole('option', { name: 'git-status' }),
      ).toHaveAttribute('aria-selected', 'true');

      fireEvent.keyDown(keyInput, { key: 'Enter' });
      expect(keyInput).toHaveValue('git-status');
      expect(keyInput).not.toHaveAttribute('aria-activedescendant');
      // Selecting a suggestion does not submit the form
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('returns to the input text with ArrowUp from the first suggestion', async () => {
      const keyInput = await openModal('delete');
      fireEvent.change(keyInput, { target: { value: 'git' } });

      fireEvent.keyDown(keyInput, { key: 'ArrowDown' });
      fireEvent.keyDown(keyInput, { key: 'ArrowUp' });

      expect(keyInput).not.toHaveAttribute('aria-activedescendant');
      expect(
        screen
          .getAllByRole('option')
          .every((o) => o.getAttribute('aria-selected') === 'false'),
      ).toBe(true);
    });

    it('closes the suggestions with Escape, then the modal with a second Escape', async () => {
      const keyInput = await openModal('delete');
      fireEvent.change(keyInput, { target: { value: 'git' } });

      fireEvent.keyDown(keyInput, { key: 'Escape' });
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
      expect(keyInput).toHaveAttribute('aria-expanded', 'false');
      expect(document.querySelector('.snippet-modal')).toHaveClass('open');

      fireEvent.keyDown(keyInput, { key: 'Escape' });
      expect(document.querySelector('.snippet-modal')).not.toHaveClass('open');
    });

    it('reopens the suggestions when the key changes after Escape', async () => {
      const keyInput = await openModal('delete');
      fireEvent.change(keyInput, { target: { value: 'g' } });
      fireEvent.keyDown(keyInput, { key: 'Escape' });

      fireEvent.change(keyInput, { target: { value: 'gi' } });

      expect(screen.getByRole('listbox')).toBeInTheDocument();
    });

    it.each([
      { typed: 'git', expected: '2 matching keys.' },
      { typed: 'dock', expected: '1 matching key.' },
      { typed: 'npm', expected: 'No matching keys.' },
    ])('announces "$expected" for "$typed"', async ({ typed, expected }) => {
      const keyInput = await openModal('new');

      fireEvent.change(keyInput, { target: { value: typed } });

      expect(announcement()).toHaveTextContent(expected);
    });

    it('announces Tab completions', async () => {
      const keyInput = await openModal('new');
      fireEvent.change(keyInput, { target: { value: 'g' } });

      fireEvent.keyDown(keyInput, { key: 'Tab' });
      expect(announcement()).toHaveTextContent(
        'Completed to "git-". 2 matching keys.',
      );

      fireEvent.keyDown(keyInput, { key: 'Tab' });
      expect(announcement()).toHaveTextContent(
        'No further completion. 2 matching keys.',
      );
    });

    it('announces when a new key already exists', async () => {
      const keyInput = await openModal('new');

      fireEvent.change(keyInput, { target: { value: 'git-log' } });

      expect(announcement()).toHaveTextContent(
        'Snippet "git-log" already exists.',
      );
    });

    it('announces when the existing value is filled in during update', async () => {
      const keyInput = await openModal('update');

      fireEvent.change(keyInput, { target: { value: 'docker-ps' } });

      expect(announcement()).toHaveTextContent(
        'Snippet "docker-ps" found, value filled in.',
      );
    });

    it('announces a found key in delete mode', async () => {
      const keyInput = await openModal('delete');

      fireEvent.change(keyInput, { target: { value: 'docker-ps' } });

      expect(announcement()).toHaveTextContent('Snippet "docker-ps" found.');
    });
  });
});
