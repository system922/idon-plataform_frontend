import { renderHook, waitFor } from '@testing-library/react';
import { useAppVersion } from './useAppVersion';

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
});

test('does not poll or show updates in development builds', async () => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({ v: 'build-new' }),
  });

  const { result, unmount } = renderHook(() => useAppVersion());

  await waitFor(() => expect(result.current.updateReady).toBe(false));
  expect(result.current.updateReady).toBe(false);
  expect(global.fetch).not.toHaveBeenCalled();
  unmount();
});
