import React from 'react';
import { act, render, waitFor } from '@testing-library/react';
import { api } from '../config/api';
import { getCurrentToken } from '../config/api';
import { SessionProvider, useSession } from './SessionContext';

jest.mock('../config/api', () => ({
  api: {
    get: jest.fn(),
    post: jest.fn(),
  },
  setAuthToken: jest.fn(),
  removeAuthToken: jest.fn(),
  setBusinessContext: jest.fn(),
  getApiErrorMessage: jest.fn(error => error.message),
  refreshSession: jest.fn(),
  getCurrentToken: jest.fn(() => null),
  getRefreshToken: jest.fn(() => null),
}));

describe('SessionProvider login', () => {
  beforeEach(() => {
    getCurrentToken.mockReturnValue('test-access-token');
  });

  it('coalesces session restoration requests in StrictMode', async () => {
    let resolveSession;
    api.get.mockReturnValueOnce(new Promise(resolve => {
      resolveSession = resolve;
    }));

    render(
      <React.StrictMode>
        <SessionProvider>
          <div>Session</div>
        </SessionProvider>
      </React.StrictMode>
    );

    expect(api.get).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveSession({
        data: {
          ok: true,
          data: {
            id: 7,
            role: 'admin',
            userType: 'admin_idon',
            is_active: true,
            branches: [],
          },
        },
      });
    });

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledTimes(1);
    });
  });

  it('uses the businesses returned by login instead of fetching them again', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    api.get.mockRejectedValueOnce({ response: { status: 401 } });
    api.post.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          user: { id: 7, userType: 'owner', isOwner: true },
          businesses: [{ id: 12, name: 'Negocio' }],
          requiresBusinessSelection: true,
        },
      },
    });
    let login;

    const SessionConsumer = () => {
      login = useSession().login;
      return null;
    };

    const { unmount } = render(
      <SessionProvider>
        <SessionConsumer />
      </SessionProvider>
    );

    try {
      await waitFor(() => expect(login).toEqual(expect.any(Function)));
      await act(async () => {
        await login('owner@example.com', 'password');
      });

      expect(api.get).toHaveBeenCalledTimes(1);
      expect(api.get).toHaveBeenCalledWith('/auth/me');
    } finally {
      unmount();
      consoleError.mockRestore();
    }
  });
});
