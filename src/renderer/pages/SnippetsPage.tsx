import { useContext } from 'react';

import { SnippetsProvider } from '../contexts/StoreContext';
import ClipHistoryContext from '../contexts/ClipHistoryContext';
import SnippetsList from '../components/SnippetsList/SnippetsList';
import Search from '../components/Search/Search';

export default function SnippetsPage() {
  const { setFilterQuery } = useContext(ClipHistoryContext);

  return (
    <SnippetsProvider>
      <div className="search-row">
        <Search onChange={setFilterQuery} />
      </div>
      <SnippetsList />
    </SnippetsProvider>
  );
}
