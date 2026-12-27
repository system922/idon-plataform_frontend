import apiClient from './apiClient';

export const authService = {
  register: async (data) => {
    const response = await apiClient.post('/auth/register', data);
    return response.data;
  },

  login: async (email, password) => {
    const response = await apiClient.post('/auth/login', { email, password });
    return response.data.data;
  },

  loginBusiness: async (email, password, businessSlug) => {
    const response = await apiClient.post('/auth/login-business', { email, password, businessSlug });
    return response.data.data;
  },

  logout: async () => {
    await apiClient.post('/auth/logout');
    localStorage.removeItem('idonUser');
  },

  refreshToken: async () => {
    const response = await apiClient.post('/auth/refresh');
    return response.data.data;
  },

  getCurrentUser: () => {
    const user = localStorage.getItem('idonUser');
    return user ? JSON.parse(user) : null;
  },

  getToken: () => null,
};
