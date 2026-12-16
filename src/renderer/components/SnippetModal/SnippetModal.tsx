import { ChangeEvent, SubmitEvent, useState, useRef } from 'react';
import { useSnippetModal } from '../../contexts/SnippetModalContext';
import { useSnippets } from '../../contexts/StoreContext';
import { useEscapeKey } from '../../hooks/useEscape';
import { ConfirmationModal } from '../ConfirmationModal/ConfirmationModal';
import './SnippetModal.css';

interface FormValues {
  key: string;
  value: string;
}

export default function SnippetModal() {
  const { state, close } = useSnippetModal();
  const snippetsStore = useSnippets();
  const formRef = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState<FormValues>({ key: '', value: '' });
  const [error, setError] = useState('');
  const [prompt, setPrompt] = useState('');

  const isMac = window.electron.platform === 'darwin';
  const isDelete = state.mode === 'delete';

  const handleChange = (
    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = event.target;
    setValues({ ...values, [name]: value });
  };

  /**
   * 1. mode == new
   *  a. 'key' must be non-empty
   *  b. if 'key' exists, prompt for confirmation to overwrite
   *  c. if 'value' is empty, use clipboard content
   *
   * 2. mode == update
   *  a. 'key' must be non-empty
   *  b. if 'key' does not exist, prompt for confirmation to create new
   *  c. if value is empty, use clipboard content
   *
   * 3. mode == delete
   *  a. 'key' must be non-empty
   *  b. if 'key' does not exist, show an error
   *  c. otherwise, prompt for confirmation to delete
   *
   */
  const handleSubmit = async (evt: SubmitEvent<HTMLFormElement>) => {
    evt.preventDefault();

    if (isDelete) {
      if (!(values.key in snippetsStore.data)) {
        setError(`No snippet found with key "${values.key}"`);
        return;
      }
      setError('');
      setPrompt(`Delete snippet "${values.key}"?`);
      return;
    }

    if (state.mode === 'new' && values.key in snippetsStore.data) {
      setPrompt('Update existing snippet?');
      return;
    }

    if (state.mode === 'update' && !(values.key in snippetsStore.data)) {
      setPrompt('Create new snippet?');
      return;
    }

    updateSnippet(values);
  };

  async function updateSnippet(formValues: FormValues) {
    snippetsStore.update(
      formValues.key,
      formValues.value !== ''
        ? formValues.value
        : await navigator.clipboard.readText(),
    );

    setPrompt('');
    setError('');
    close();
  }

  async function deleteSnippet(key: string) {
    setPrompt('');
    try {
      await snippetsStore.remove(key);
    } catch (deleteError) {
      console.error('Failed to delete snippet:', deleteError);
      setError(`Failed to delete snippet "${key}"`);
      return;
    }
    setError('');
    close();
  }

  useEscapeKey(() => {
    close();
  });

  return (
    <div className={`snippet-modal  ${state.mode !== 'closed' ? 'open' : ''}`}>
      <form className="container" onSubmit={handleSubmit} ref={formRef}>
        <input
          type="text"
          name="key"
          id="key-input"
          aria-label="Enter key"
          placeholder="Enter key"
          onChange={handleChange}
          value={values.key}
          aria-describedby="key-input-error"
          required
        />
        <span className="error" id="key-input-error" role="alert">
          {error}
        </span>
        {!isDelete && (
          <textarea
            name="value"
            id="value-input"
            aria-label="Enter value. Leave blank to use clipboard content"
            placeholder="Enter value. Leave blank to use clipboard content"
            onChange={handleChange}
            value={values.value}
          />
        )}
        <button className="submit-btn" type="submit">
          Submit ({isMac ? '⌘' : '⌃'}&nbsp;Enter)
        </button>
      </form>
      <ConfirmationModal
        isOpen={prompt !== ''}
        title={prompt}
        onConfirm={() => {
          if (isDelete) {
            void deleteSnippet(values.key);
          } else {
            updateSnippet(values);
          }
        }}
        onCancel={() => setPrompt('')}
      ></ConfirmationModal>
    </div>
  );
}
