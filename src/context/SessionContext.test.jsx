import React from 'react';
import { act, render, waitFor } from '@testing-library/react';
import { api } from '../config/api';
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
}));

describe('SessionProvider login', () => {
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
