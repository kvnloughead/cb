import { useState, useEffect, useRef } from 'react';
import type { ComponentProps } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Command } from 'cmdk';
import { useLocation, useNavigate } from 'react-router-dom';

import { useSnippetModal } from '../../contexts/SnippetModalContext';
import SnippetModal from '../SnippetModal/SnippetModal';
import { useConfig } from '../../contexts/StoreContext';
import './CommandPalette.css';

type SubItemProps = ComponentProps<typeof Command.Item> & { search: string };

const SubItem = ({ search, ...props }: SubItemProps) => {
  if (!search) return null;
  return <Command.Item {...props} />;
};

type Pages = 'theme' | 'other';

const CommandPalette = () => {
  const isMac = window.electron.platform === 'darwin';
  const [isOpen, setIsOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [pages, setPages] = useState<Pages[]>([]);
  const page = pages[pages.length - 1];

  const configStore = useConfig();

  const snippetModal = useSnippetModal();
  const snippetOpen = snippetModal.state.mode !== 'closed';
  const navigate = useNavigate();
  const location = useLocation();

  /**
   * Opens the snippet modal on the snippets page, so the snippets list is
   * visible to preview which keys match what's typed.
   */
  function openSnippetModal(state: Parameters<typeof snippetModal.open>[0]) {
    setSearch('');
    setIsOpen(false);
    if (location.pathname !== '/') navigate('/');
    snippetModal.open(state);
  }

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        setIsOpen((open) => !open);
      }
    };
    document.addEventListener('keydown', down);
    return () => document.removeEventListener('keydown', down);
  }, []);

  return (
    <>
      <div className="command-palette">
        <Popover.Root open={isOpen || snippetOpen} onOpenChange={setIsOpen}>
          <Popover.Trigger className="command-palette-trigger" asChild>
            <button>Open Command Palette {isMac ? '⌘' : '⌃'}&nbsp;K</button>
          </Popover.Trigger>

          <Popover.Portal>
            <Popover.Content
              className="popover-content"
              align="start"
              side="bottom"
              sideOffset={0}
              onOpenAutoFocus={(event) => {
                event.preventDefault();
                inputRef.current?.focus();
              }}
              onEscapeKeyDown={(event) => {
                if (pages) {
                  event.preventDefault();
                  setPages((oldPages) => oldPages.slice(0, -1));
                }
              }}
            >
              {snippetOpen ? (
                <SnippetModal />
              ) : (
                <Command
                  label="Command Palette"
                  onKeyDown={(e) => {
                    if (
                      e.key === 'Escape' ||
                      (e.key === 'Backspace' && !search)
                    ) {
                      setPages((oldPages) => oldPages.slice(0, -1));
                    }
                  }}
                >
                  <Command.Input
                    ref={inputRef}
                    placeholder="Type a command or search..."
                    className="command-palette-trigger"
                    value={search}
                    onValueChange={setSearch}
                  />

                  <Command.List className="items">
                    <Command.Empty>No results found.</Command.Empty>

                    {!page && (
                      <Command.Group>
                        <>
                          <Command.Item
                            className="item"
                            onSelect={() => {
                              setSearch('');
                              setPages([...pages, 'theme']);
                            }}
                          >
                            Change theme
                          </Command.Item>
                          {(['light', 'dark', 'system'] as const).map(
                            (theme) => (
                              <SubItem
                                key={theme}
                                className="item"
                                search={search}
                                onSelect={() => {
                                  setSearch('');
                                  configStore
                                    .update('theme', theme)
                                    .catch((error) =>
                                      console.error(
                                        'Failed to update theme:',
                                        error,
                                      ),
                                    );
                                }}
                              >
                                Change theme to {theme}
                              </SubItem>
                            ),
                          )}
                        </>
                        <Command.Item
                          className="item"
                          onSelect={window.electron.openConfigFile}
                        >
                          Open configuration file
                        </Command.Item>

                        <Command.Item
                          className="item"
                          onSelect={window.electron.openSnippetsFile}
                        >
                          Open snippets file
                        </Command.Item>

                        <Command.Item
                          className="item"
                          onSelect={() => openSnippetModal({ mode: 'new' })}
                        >
                          New snippet
                        </Command.Item>

                        <Command.Item
                          className="item"
                          onSelect={() => openSnippetModal({ mode: 'update' })}
                        >
                          Update snippet
                        </Command.Item>

                        <Command.Item
                          className="item"
                          onSelect={() => openSnippetModal({ mode: 'delete' })}
                        >
                          Delete snippet
                        </Command.Item>
                      </Command.Group>
                    )}

                    {page === 'theme' && (
                      <>
                        {(['light', 'dark', 'system'] as const).map((theme) => (
                          <Command.Item
                            key={theme}
                            className="item"
                            onSelect={() => {
                              setSearch('');
                              configStore
                                .update('theme', theme)
                                .catch((error) =>
                                  console.error(
                                    'Failed to update theme:',
                                    error,
                                  ),
                                );
                            }}
                          >
                            Change theme to {theme}
                          </Command.Item>
                        ))}
                      </>
                    )}
                  </Command.List>
                </Command>
              )}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      </div>
    </>
  );
};

export default CommandPalette;
