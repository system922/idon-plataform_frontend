import { renderHook, waitFor } from '@testing-library/react';
import { useAppVersion } from './useAppVersion';

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
});

test('detects a newer deployed build on initial page load', async () => {
  const currentVersion = process.env.REACT_APP_BUILD_VERSION || 'development';
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({ v: `${currentVersion}-new` }),
  });

  const { result, unmount } = renderHook(() => useAppVersion());

  await waitFor(() => expect(result.current.updateReady).toBe(true));
  expect(global.fetch).toHaveBeenCalledWith(
    expect.stringMatching(/^\/meta\.json\?_=/),
    expect.objectContaining({ cache: 'no-store' })
  );
  unmount();
});
