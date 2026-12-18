import { useCallback, useRef, useState, useContext } from 'react';

import { useSnippets } from '../../contexts/StoreContext';
import ClipHistoryContext from '../../contexts/ClipHistoryContext';
import { useSnippetModal } from '../../contexts/SnippetModalContext';
import useShortcut from '../../hooks/useShortcut';
import Pagination from '../Pagination/Pagination';
import { Snippets, Entries } from '../../../shared/config';
import './SnippetList.css';

export default function SnippetsList() {
  const snippetsStore = useSnippets();
  const { filterQuery } = useContext(ClipHistoryContext);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(20);
  const currentItemsRef = useRef<Entries<Snippets>>([]);

  const { state: modalState, keyDraft } = useSnippetModal();
  // While a key is being typed in the snippet modal, preview the snippets
  // whose keys start with it instead of applying the search filter.
  const previewingKey = modalState.mode !== 'closed' && keyDraft !== '';

  const filteredEntries = Object.entries(snippetsStore.data).filter(([k, v]) =>
    previewingKey
      ? k.startsWith(keyDraft)
      : k.includes(filterQuery) || v.includes(filterQuery),
  );
  const setCurrentItems = useCallback((items: Entries<Snippets>) => {
    currentItemsRef.current = items;
  }, []);

  const isMac = window.electron.platform === 'darwin';

  function addToClipboard(content: string) {
    window.electron.ipcRenderer.sendMessage('add-to-clipboard', content);
  }

  function selectSnippetByNumber(num: number) {
    if (!Number.isInteger(num) || num < 0) return;

    const entry = currentItemsRef.current[num];
    if (!entry) return;

    addToClipboard(entry[1]);
  }

  useShortcut({
    selectItem1: () => selectSnippetByNumber(0),
    selectItem2: () => selectSnippetByNumber(1),
    selectItem3: () => selectSnippetByNumber(2),
    selectItem4: () => selectSnippetByNumber(3),
    selectItem5: () => selectSnippetByNumber(4),
    selectItem6: () => selectSnippetByNumber(5),
    selectItem7: () => selectSnippetByNumber(6),
    selectItem8: () => selectSnippetByNumber(7),
    selectItem9: () => selectSnippetByNumber(8),
    previousPage: () => setCurrentPage((page) => Math.max(1, page - 1)),
    nextPage: () => setCurrentPage((page) => page + 1),
  });

  return (
    <Pagination
      items={filteredEntries}
      itemsPerPage={itemsPerPage}
      currentPage={currentPage}
      onPageChange={setCurrentPage}
      onItemsPerPageChange={setItemsPerPage}
      onCurrentPageItemsChange={setCurrentItems}
      containerClassName="snippet-list"
    >
      {(currentItems) =>
        currentItems.map(([k, v], i) => (
          <li
            key={k}
            className={previewingKey && k === keyDraft ? 'exact-match' : ''}
          >
            <p className="truncate-line key">{k}</p>
            <p className="truncate-line value">{v}</p>
            {i + 1 < 10 && (
              <p className="text">
                {isMac ? '⌘' : '⌃'}&nbsp;{i + 1}
              </p>
            )}
            <button
              type="button"
              className="select-snippet-btn"
              aria-label={`select snippet ${i + 1}`}
              onClick={() => addToClipboard(v)}
            ></button>
          </li>
        ))
      }
    </Pagination>
  );
}
