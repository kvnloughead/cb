import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
      const list = screen.getByRole('list', { name: 'Matching keys' });
      expect(list).toHaveTextContent('git-log');
      expect(list).toHaveTextContent('git-status');
      expect(list).not.toHaveTextContent('docker-ps');

      fireEvent.change(keyInput, { target: { value: 'git-log' } });
      expect(
        screen.queryByRole('list', { name: 'Matching keys' }),
      ).not.toBeInTheDocument();
    });

    it('fills the key when a suggestion is clicked', async () => {
      const keyInput = await openModal('delete');

      fireEvent.change(keyInput, { target: { value: 'git' } });
      fireEvent.click(screen.getByRole('button', { name: 'git-status' }));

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

    it('shows the shortcuts in the key placeholder', async () => {
      const keyInput = await openModal('new');

      expect(keyInput).toHaveAttribute(
        'placeholder',
        'Enter key (Tab to complete, ⌘↓ for value)',
      );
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
  });
});
