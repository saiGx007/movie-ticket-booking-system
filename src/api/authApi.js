import signupExample from '../../docs/examples/signup.json';
import loginExample from '../../docs/examples/login.json';
import meExample from '../../docs/examples/me.json';
import { apiRequest, ApiError } from './client.js';
import { getUser } from '../auth/session.js';

const mocksRequested = import.meta.env.VITE_USE_MOCKS === 'true';
if (mocksRequested && !import.meta.env.DEV) {
  throw new Error('VITE_USE_MOCKS is development-only; disable it for production builds.');
}

export const mocksEnabled = mocksRequested && import.meta.env.DEV;
const mockUsers = new Map();
const waitForMock = () => new Promise(resolve => setTimeout(resolve, 260));

export async function signUp(credentials) {
  if (!mocksEnabled) {
    return apiRequest('/auth/signup', {
      method: 'POST',
      body: credentials,
      authenticated: false,
    });
  }

  await waitForMock();
  const user = {
    ...signupExample,
    name: credentials.name.trim(),
    email: credentials.email.trim(),
  };
  mockUsers.set(user.email.toLowerCase(), user.name);
  return user;
}

export async function logIn(credentials) {
  if (!mocksEnabled) {
    return apiRequest('/auth/login', {
      method: 'POST',
      body: credentials,
      authenticated: false,
    });
  }

  await waitForMock();
  const email = credentials.email.trim().toLowerCase();
  const isExampleAccount = email === loginExample.user.email.toLowerCase()
    && credentials.password === 'DemoOnly!482';
  const isCreatedMockAccount = mockUsers.has(email);
  if (!isExampleAccount && !isCreatedMockAccount) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  }

  const user = {
    ...loginExample.user,
    email,
    name: mockUsers.get(email) || loginExample.user.name,
  };
  return { ...loginExample, user };
}

export async function getCurrentUser() {
  if (mocksEnabled) {
    await waitForMock();
    return getUser() || meExample;
  }

  return apiRequest('/auth/me');
}
