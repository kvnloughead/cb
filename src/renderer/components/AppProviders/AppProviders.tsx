import { ShortcutProvider } from '../../contexts/ShortcutContext';
import { ConfigProvider, SnippetsProvider } from '../../contexts/StoreContext';
import { SnippetModalProvider } from '../../contexts/SnippetModalContext';

export default function AppProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ConfigProvider>
      <ShortcutProvider>
        <SnippetsProvider>
          <SnippetModalProvider>{children}</SnippetModalProvider>
        </SnippetsProvider>
      </ShortcutProvider>
    </ConfigProvider>
  );
}
