import { createContext, useContext, useState, useCallback, useMemo } from 'react';
import { loginRequest, registerRequest } from '../api.js';

const AuthContext = createContext(null);

function parseJwt(token) {
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(base64));
  } catch {
    return {};
  }
}

function readStoredUser() {
  try {
    const raw = localStorage.getItem('lottery_auth') || sessionStorage.getItem('lottery_auth');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function clearStoredSession() {
  localStorage.removeItem('token');
  localStorage.removeItem('lottery_auth');
  localStorage.removeItem('lottery_auth_remember');
  sessionStorage.removeItem('token');
  sessionStorage.removeItem('lottery_auth');
}

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(readStoredUser);
  const [error, setError] = useState('');

  const clearError = useCallback(() => setError(''), []);

  const persistUser = useCallback((token, profileOverride, remember = false) => {
    const payload = parseJwt(token);
    const email = payload.email;
    let profile = profileOverride;

    if (!profile) {
      try {
        profile = JSON.parse(localStorage.getItem(`lottery_profile_${email}`) || 'null');
      } catch {
        profile = null;
      }
    }

    const user = {
      id: payload.id,
      email,
      firstName: profile?.firstName || '',
      lastName: profile?.lastName || '',
      name: email,
      role: payload.role || 'user',
      token
    };

    clearStoredSession();
    if (remember) {
      localStorage.setItem('token', token);
      localStorage.setItem('lottery_auth', JSON.stringify(user));
      localStorage.setItem('lottery_auth_remember', 'true');
    } else {
      sessionStorage.setItem('token', token);
      sessionStorage.setItem('lottery_auth', JSON.stringify(user));
    }
    setCurrentUser(user);
    return user;
  }, []);

  const register = useCallback(
    async (firstName, lastName, email, password, remember) => {
      clearError();
      if (!firstName || !lastName || !email || !password) {
        setError('Заполните имя, фамилию, email и пароль.');
        return false;
      }
      if (password.length < 4) {
        setError('Пароль должен содержать минимум 4 символа.');
        return false;
      }

      try {
        await registerRequest(email, password);
        const data = await loginRequest(email, password);
        try {
          localStorage.setItem(
            `lottery_profile_${email}`,
            JSON.stringify({ firstName, lastName })
          );
        } catch {
          // хранилище недоступно — не критично для входа
        }
        persistUser(data.token, { firstName, lastName }, remember);
        return true;
      } catch (err) {
        setError(err.message || 'Ошибка регистрации');
        return false;
      }
    },
    [clearError, persistUser]
  );

  const login = useCallback(
    async (email, password, remember) => {
      clearError();
      if (!email || !password) {
        setError('Введите email и пароль.');
        return false;
      }

      try {
        const data = await loginRequest(email, password);
        let profile = null;
        try {
          profile = JSON.parse(localStorage.getItem(`lottery_profile_${email}`) || 'null');
        } catch {
          profile = null;
        }
        persistUser(data.token, profile, remember);
        return true;
      } catch (err) {
        setError(err.message || 'Неверный email или пароль');
        return false;
      }
    },
    [clearError, persistUser]
  );

  const logout = useCallback(() => {
    clearStoredSession();
    setCurrentUser(null);
    setError('');
  }, []);

  const value = useMemo(() => ({
    currentUser,
    isAuthenticated: !!currentUser,
    isAdmin: currentUser?.role === 'admin',
    error,
    setError,
    clearError,
    login,
    register,
    logout
  }), [currentUser, error, clearError, login, register, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth должен использоваться внутри AuthProvider');
  }
  return context;
}

export function clearAuthStorage() {
  clearStoredSession();
}
