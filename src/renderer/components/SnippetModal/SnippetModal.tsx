import {
  ChangeEvent,
  KeyboardEvent,
  SubmitEvent,
  useEffect,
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

type Mode = 'new' | 'update' | 'delete' | 'closed';

/**
 * Describes how `key` relates to the stored keys, for screen reader
 * announcements. Returns an empty string for an empty key.
 */
function describeKey(
  key: string,
  keys: string[],
  mode: Mode,
  valueFilled: boolean,
): string {
  if (!key) return '';

  const exists = keys.includes(key);
  const others = matchingKeys(keys, key).filter((k) => k !== key).length;
  const parts: string[] = [];

  if (exists) {
    if (mode === 'new') parts.push(`Snippet "${key}" already exists.`);
    else if (valueFilled)
      parts.push(`Snippet "${key}" found, value filled in.`);
    else parts.push(`Snippet "${key}" found.`);
  }

  if (others > 0) {
    parts.push(
      `${others} ${exists ? 'other ' : ''}matching ${others === 1 ? 'key' : 'keys'}.`,
    );
  } else if (!exists) {
    parts.push('No matching keys.');
  }

  return parts.join(' ');
}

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
  // Index of the highlighted suggestion, or -1 when focus is on the input text
  const [activeIndex, setActiveIndex] = useState(-1);
  // Set by Escape to hide the suggestions until the key changes
  const [listDismissed, setListDismissed] = useState(false);
  // Read out by screen readers through the polite live region
  const [announcement, setAnnouncement] = useState('');

  const isMac = window.electron.platform === 'darwin';
  const isDelete = state.mode === 'delete';
  const modKey = isMac ? '⌘' : '⌃';
  const modName = isMac ? 'Command' : 'Control';
  const keys = Object.keys(snippetsStore.data);

  const suggestions = values.key
    ? matchingKeys(keys, values.key).filter((key) => key !== values.key)
    : [];
  const visibleSuggestions = suggestions.slice(0, MAX_SUGGESTIONS);
  const listOpen = visibleSuggestions.length > 0 && !listDismissed;
  const activeSuggestion = listOpen
    ? visibleSuggestions[activeIndex]
    : undefined;

  /**
   * Sets the key and mirrors it to the modal context so the snippets list can
   * filter on it. In update mode, fills the value with the existing snippet's
   * value, unless the user has typed their own value.
   */
  function setKey(key: string, announcementPrefix = '') {
    setKeyDraft(key);
    setActiveIndex(-1);
    setListDismissed(false);

    let next: FormValues = { ...values, key };
    let valueFilled = false;
    const userEditedValue =
      values.value !== '' && values.value !== autoFilledValue.current;

    if (state.mode === 'update' && !userEditedValue) {
      const value = snippetsStore.data[key] ?? '';
      autoFilledValue.current = value;
      valueFilled = value !== '';
      next = { key, value };
    }

    setValues(next);
    setAnnouncement(
      `${announcementPrefix}${describeKey(key, keys, state.mode, valueFilled)}`,
    );
  }

  function selectSuggestion(key: string) {
    setKey(key);
    keyInputRef.current?.focus();
  }

  const handleKeyChange = (event: ChangeEvent<HTMLInputElement>) => {
    setKey(event.target.value);
  };

  /** Mod+ArrowUp: jump back to the key input. Mod+Enter: submit. */
  const handleValueInputKeyDown = (
    event: KeyboardEvent<HTMLTextAreaElement>,
  ) => {
    if (handleSubmitShortcut(event)) return;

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
   * Follows the ARIA combobox pattern, plus:
   * - Tab: complete the key to the longest prefix shared by matching keys.
   *   Never moves focus, so a partial key isn't replaced by accident.
   * - Mod+ArrowDown: jump to the value input.
   *
   * Combobox keys, while the suggestions list is open:
   * - ArrowDown / ArrowUp: move through the suggestions
   * - Enter: select the highlighted suggestion
   * - Escape: close the list (a second Escape closes the modal)
   */
  const handleKeyInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (handleSubmitShortcut(event)) return;

    const modPressed = isMac ? event.metaKey : event.ctrlKey;
    const noModifiers =
      !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey;

    if (event.key === 'Tab' && noModifiers) {
      event.preventDefault();
      const completed = completeKey(keys, values.key);
      if (completed !== values.key) {
        setKey(completed, `Completed to "${completed}". `);
      } else if (values.key) {
        setAnnouncement(
          `No further completion. ${describeKey(values.key, keys, state.mode, false)}`,
        );
      }
      return;
    }

    if (event.key === 'ArrowDown' && modPressed) {
      if (valueInputRef.current) {
        event.preventDefault();
        valueInputRef.current.focus();
      }
      return;
    }

    if (!listOpen || !noModifiers) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, visibleSuggestions.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, -1));
    } else if (event.key === 'Enter' && activeSuggestion) {
      event.preventDefault();
      selectSuggestion(activeSuggestion);
    } else if (event.key === 'Escape') {
      // Keep the modal open; only close the suggestions list
      event.stopPropagation();
      setListDismissed(true);
      setActiveIndex(-1);
    }
  };

  /** Mod+Enter submits from either input. Returns true if it submitted. */
  function handleSubmitShortcut(event: KeyboardEvent<HTMLElement>) {
    const modPressed = isMac ? event.metaKey : event.ctrlKey;
    if (event.key !== 'Enter' || !modPressed) return false;
    event.preventDefault();
    formRef.current?.requestSubmit();
    return true;
  }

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

  useEffect(() => {
    if (state.mode !== 'closed') keyInputRef.current?.focus();
  }, [state.mode]);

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
          role="combobox"
          aria-label="Enter key"
          aria-autocomplete="list"
          aria-expanded={listOpen}
          aria-controls="key-suggestions"
          aria-activedescendant={
            activeSuggestion ? `key-suggestion-${activeIndex}` : undefined
          }
          aria-describedby={
            error ? 'key-input-hint key-input-error' : 'key-input-hint'
          }
          placeholder="Enter key"
          onChange={handleKeyChange}
          onKeyDown={handleKeyInputKeyDown}
          value={values.key}
          autoComplete="off"
          required
        />
        <p className="hint" id="key-input-hint">
          <span aria-hidden="true">
            {isDelete
              ? `Tab completes · ${modKey}Enter submits`
              : `Tab completes · ${modKey}↑ / ${modKey}↓ move focus · ${modKey}Enter submits`}
          </span>
          <span className="visually-hidden">
            {isDelete
              ? `Tab completes the key. Up and Down Arrow choose a matching key. ${modName} Enter submits.`
              : `Tab completes the key. Up and Down Arrow choose a matching key. ${modName} Down Arrow moves to the value. ${modName} Enter submits.`}
          </span>
        </p>
        <ul
          className="key-suggestions"
          id="key-suggestions"
          role="listbox"
          aria-label="Matching keys"
          hidden={!listOpen}
        >
          {listOpen &&
            visibleSuggestions.map((key, i) => (
              // Keyboard selection is handled on the combobox input
              // eslint-disable-next-line jsx-a11y/click-events-have-key-events
              <li
                key={key}
                id={`key-suggestion-${i}`}
                role="option"
                aria-selected={i === activeIndex}
                // Keep focus in the input when clicking a suggestion
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => selectSuggestion(key)}
              >
                {key}
              </li>
            ))}
        </ul>
        {listOpen && suggestions.length > MAX_SUGGESTIONS && (
          <p className="more-suggestions" aria-hidden="true">
            …and {suggestions.length - MAX_SUGGESTIONS} more
          </p>
        )}
        <p className="visually-hidden" role="status" aria-live="polite">
          {announcement}
        </p>
        <span className="error" id="key-input-error" role="alert">
          {error}
        </span>
        {!isDelete && (
          <textarea
            name="value"
            id="value-input"
            ref={valueInputRef}
            aria-label="Enter value. Leave blank to use clipboard content"
            aria-describedby="value-input-hint"
            placeholder="Enter value. Leave blank to use clipboard content"
            onChange={handleValueChange}
            onKeyDown={handleValueInputKeyDown}
            value={values.value}
          />
        )}
        {!isDelete && (
          <p className="visually-hidden" id="value-input-hint">
            {modName} Up Arrow returns to the key. {modName} Enter submits.
          </p>
        )}
        <button className="submit-btn" type="submit">
          Submit ({modKey}&nbsp;Enter)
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
