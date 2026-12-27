jest.mock('react-router-dom', () => ({
  BrowserRouter: ({ children }) => children,
  Routes: ({ children }) => children,
  Route: () => null,
  Navigate: () => null,
  Outlet: () => null,
  useLocation: () => ({ pathname: '/', search: '', hash: '' }),
  useNavigate: () => jest.fn(),
}), { virtual: true });

jest.mock('jspdf', () => ({
  __esModule: true,
  default: jest.fn(),
}), { virtual: true });

import App from './App';
import { businessRoutes } from './routes/businessRoutes';

test('loads the app and business route definitions', () => {
  expect(App).toBeTruthy();
  expect(businessRoutes).toBeTruthy();
});
