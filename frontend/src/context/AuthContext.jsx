import React, { createContext, useState, useContext, useEffect } from 'react';
import { authAPI } from '../services/api';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const restoreSession = async () => {
      const token = localStorage.getItem('authToken');
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const response = await authAPI.getMe();
        const currentUser = response.data?.user;
        if (currentUser) {
          setUser(currentUser);
          localStorage.setItem('user', JSON.stringify(currentUser));
        } else {
          localStorage.removeItem('authToken');
          localStorage.removeItem('user');
        }
      } catch (err) {
        localStorage.removeItem('authToken');
        localStorage.removeItem('user');
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    restoreSession();
  }, []);

  const clearError = () => setError(null);

  const checkEmail = async (email) => {
    try {
      setError(null);
      const response = await authAPI.checkEmail(email);
      return { ok: true, requiresOtp: Boolean(response.data?.requiresOtp) };
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid email address');
      return { ok: false };
    }
  };

  const login = async (email, password) => {
    try {
      setError(null);
      const response = await authAPI.login({ email, password });
      const data = response.data;
      if (data?.requiresOtp) {
        return {
          ok: true,
          requiresOtp: true,
          challengeToken: data.challengeToken,
          maskedEmail: data.maskedEmail,
          expiresInSeconds: data.expiresInSeconds,
        };
      }
      const { token, user: userData } = data;
      localStorage.setItem('authToken', token);
      localStorage.setItem('user', JSON.stringify(userData));
      setUser(userData);
      return { ok: true, requiresOtp: false };
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid email or password');
      return { ok: false };
    }
  };

  const verifyAdminOtp = async (challengeToken, otp) => {
    try {
      setError(null);
      const response = await authAPI.verifyAdminOtp({ challengeToken, otp });
      const { token, user: userData } = response.data;
      localStorage.setItem('authToken', token);
      localStorage.setItem('user', JSON.stringify(userData));
      setUser(userData);
      return { ok: true };
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid or expired OTP');
      return { ok: false };
    }
  };

  const resendAdminOtp = async (challengeToken) => {
    try {
      setError(null);
      const response = await authAPI.resendAdminOtp(challengeToken);
      return {
        ok: true,
        challengeToken: response.data.challengeToken,
        maskedEmail: response.data.maskedEmail,
        expiresInSeconds: response.data.expiresInSeconds,
      };
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to resend OTP');
      return { ok: false };
    }
  };

  const refreshUser = async () => {
    try {
      const response = await authAPI.getMe();
      if (response.data?.user) {
        setUser(response.data.user);
        localStorage.setItem('user', JSON.stringify(response.data.user));
      }
    } catch (err) {
      // Ignore refresh failure
    }
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('user');
    localStorage.removeItem('authToken');
    setError(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        error,
        clearError,
        checkEmail,
        login,
        verifyAdminOtp,
        resendAdminOtp,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
