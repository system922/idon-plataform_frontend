import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

const PageMetaContext = createContext(null);

export function PageMetaProvider({ children }) {
  const [pageMeta, setPageMeta] = useState(null);
  const resetPageMeta = useCallback(() => setPageMeta(null), []);
  const value = useMemo(() => ({
    pageMeta,
    setPageMeta,
    resetPageMeta,
  }), [pageMeta, resetPageMeta]);

  return (
    <PageMetaContext.Provider value={value}>
      {children}
    </PageMetaContext.Provider>
  );
}

export function usePageMeta() {
  return useContext(PageMetaContext);
}
