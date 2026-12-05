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
  const { open } = useSnippetModal();
  const { data } = useSnippets();

  return (
    <>
      <button onClick={() => open({ mode: 'new' })}>Open new snippet</button>
      <button onClick={() => open({ mode: 'update' })}>
        Open update snippet
      </button>
      <output data-testid="snippet-data">{JSON.stringify(data)}</output>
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
});
