import { createContext, useContext, useState, type ReactNode } from 'react';

/**
 * The state of the snippet modal.
 *
 * - 'new': value must be the current clipboard content. User is prompted to
 * enter the key. An input for the value is provided as well. If left blank,
 * the clipboard content is used.
 *
 * - When mode is 'update', inputs for key and value are shown. The key is
 * key input is filled if its value is provided.
 *
 * - 'delete': only the key input is shown. The user confirms before the
 * snippet is removed.
 */
type SnippetModalState =
  | { mode: 'closed' }
  | { mode: 'new'; value?: string }
  | { mode: 'update'; key?: string }
  | { mode: 'delete' };

type SnippetModalContextValue = {
  state: SnippetModalState;
  open: (state: Exclude<SnippetModalState, { mode: 'closed' }>) => void;
  close: () => void;
};

const SnippetModalContext = createContext<SnippetModalContextValue | null>(
  null,
);

interface SnippetModalProviderProps {
  children: ReactNode;
}

export function SnippetModalProvider({ children }: SnippetModalProviderProps) {
  const [state, setState] = useState<SnippetModalState>({
    mode: 'closed',
  });

  const open = (newState: Exclude<SnippetModalState, { mode: 'closed' }>) => {
    setState(newState);
  };

  const close = () => {
    setState({ mode: 'closed' });
  };

  return (
    <SnippetModalContext.Provider value={{ state, open, close }}>
      {children}
    </SnippetModalContext.Provider>
  );
}

export function useSnippetModal(): SnippetModalContextValue {
  const ctx = useContext(SnippetModalContext);
  if (!ctx)
    throw new Error(
      'useSnippetModal must be used within a SnippetModalProvider',
    );
  return ctx;
}
