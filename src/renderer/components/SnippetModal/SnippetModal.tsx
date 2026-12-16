import {
  ChangeEvent,
  KeyboardEvent,
  SubmitEvent,
  useState,
  useRef,
} from 'react';
import { useSnippetModal } from '../../contexts/SnippetModalContext';
import { useSnippets } from '../../contexts/StoreContext';
import { useEscapeKey } from '../../hooks/useEscape';
import { completeKey, matchingKeys } from '../../utils/keyCompletion';
import { ConfirmationModal } from '../ConfirmationModal/ConfirmationModal';
import './SnippetModal.css';

interface FormValues {
  key: string;
  value: string;
}

/** Maximum number of key suggestions shown below the key input. */
const MAX_SUGGESTIONS = 8;

export default function SnippetModal() {
  const { state, close, setKeyDraft } = useSnippetModal();
  const snippetsStore = useSnippets();
  const formRef = useRef<HTMLFormElement>(null);
  const keyInputRef = useRef<HTMLInputElement>(null);
  const valueInputRef = useRef<HTMLTextAreaElement>(null);
  // The value last filled in automatically from an existing snippet, so it
  // can be replaced when the key changes without clobbering user edits.
  const autoFilledValue = useRef('');
  const [values, setValues] = useState<FormValues>({ key: '', value: '' });
  const [error, setError] = useState('');
  const [prompt, setPrompt] = useState('');

  const isMac = window.electron.platform === 'darwin';
  const isDelete = state.mode === 'delete';
  const modKey = isMac ? '⌘' : '⌃';

  const suggestions = values.key
    ? matchingKeys(Object.keys(snippetsStore.data), values.key).filter(
        (key) => key !== values.key,
      )
    : [];

  /**
   * Sets the key and mirrors it to the modal context so the snippets list can
   * filter on it. In update mode, fills the value with the existing snippet's
   * value, unless the user has typed their own value.
   */
  function setKey(key: string) {
    setKeyDraft(key);

    if (state.mode !== 'update') {
      setValues({ ...values, key });
      return;
    }

    const userEditedValue =
      values.value !== '' && values.value !== autoFilledValue.current;
    if (userEditedValue) {
      setValues({ ...values, key });
      return;
    }

    const value = snippetsStore.data[key] ?? '';
    autoFilledValue.current = value;
    setValues({ key, value });
  }

  const handleKeyChange = (event: ChangeEvent<HTMLInputElement>) => {
    setKey(event.target.value);
  };

  /** Mod+ArrowUp: jump back to the key input. */
  const handleValueInputKeyDown = (
    event: KeyboardEvent<HTMLTextAreaElement>,
  ) => {
    const modPressed = isMac ? event.metaKey : event.ctrlKey;
    if (event.key === 'ArrowUp' && modPressed) {
      event.preventDefault();
      keyInputRef.current?.focus();
    }
  };

  const handleValueChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    setValues({ ...values, value: event.target.value });
  };

  /**
   * - Tab: complete the key to the longest prefix shared by matching keys.
   *   Never moves focus, so a partial key isn't replaced by accident.
   * - Mod+ArrowDown: jump to the value input.
   */
  const handleKeyInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (
      event.key === 'Tab' &&
      !event.shiftKey &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey
    ) {
      event.preventDefault();
      const completed = completeKey(
        Object.keys(snippetsStore.data),
        values.key,
      );
      if (completed !== values.key) setKey(completed);
      return;
    }

    const modPressed = isMac ? event.metaKey : event.ctrlKey;
    if (event.key === 'ArrowDown' && modPressed && valueInputRef.current) {
      event.preventDefault();
      valueInputRef.current.focus();
    }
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
          ref={keyInputRef}
          aria-label="Enter key"
          placeholder={
            isDelete
              ? 'Enter key (Tab to complete)'
              : `Enter key (Tab to complete, ${modKey}↓ for value)`
          }
          onChange={handleKeyChange}
          onKeyDown={handleKeyInputKeyDown}
          value={values.key}
          aria-describedby="key-input-error"
          aria-controls="key-suggestions"
          autoComplete="off"
          required
        />
        {suggestions.length > 0 && (
          <ul
            className="key-suggestions"
            id="key-suggestions"
            aria-label="Matching keys"
          >
            {suggestions.slice(0, MAX_SUGGESTIONS).map((key) => (
              <li key={key}>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => {
                    setKey(key);
                    keyInputRef.current?.focus();
                  }}
                >
                  {key}
                </button>
              </li>
            ))}
            {suggestions.length > MAX_SUGGESTIONS && (
              <li className="more">
                …and {suggestions.length - MAX_SUGGESTIONS} more
              </li>
            )}
          </ul>
        )}
        <span className="error" id="key-input-error" role="alert">
          {error}
        </span>
        {!isDelete && (
          <textarea
            name="value"
            id="value-input"
            ref={valueInputRef}
            aria-label="Enter value. Leave blank to use clipboard content"
            placeholder="Enter value. Leave blank to use clipboard content"
            onChange={handleValueChange}
            onKeyDown={handleValueInputKeyDown}
            value={values.value}
          />
        )}
        <button className="submit-btn" type="submit">
          Submit (Enter)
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
