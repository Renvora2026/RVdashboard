import React, { useState } from 'react';
import { LogIn, AlertCircle, Loader } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const { login, error } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email || !password) return;

    setSubmitting(true);
    const success = await login(email, password);
    setSubmitting(false);

    if (success) {
      navigate('/');
    }
  };

  const isDisabled = submitting;

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#0a1326] via-renvora-deep to-renvora-cyan p-4 relative">
      <div className="absolute inset-0 bg-slate-950/20"></div>

      <div className="relative z-10 w-full max-w-md">
        {/* Card */}
        <div className="bg-white rounded-2xl shadow-2xl p-8 border border-slate-100">
          {/* Logo/Header */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-24 h-24 bg-white rounded-2xl border border-slate-100 shadow-sm p-2 mb-3">
              <img
                src="/renvora-logo.png"
                alt="Renvora Tech"
                className="w-full h-full object-contain"
              />
            </div>
            <h1 className="text-2xl font-bold text-renvora-navy">Renvora Tech</h1>
            <p className="text-renvora-slate mt-1 text-sm">Admin & Employee Portal</p>
          </div>

          {/* Error Message */}
          {error && (
            <div className="mb-4 flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-lg">
              <AlertCircle size={20} className="text-red-600 shrink-0" />
              <p className="text-sm text-red-700">{error}</p>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Email Field */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue focus:border-transparent transition-all disabled:bg-gray-100"
                placeholder="admin@example.com"
                disabled={isDisabled}
                required
              />
            </div>

            {/* Password Field */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue focus:border-transparent transition-all disabled:bg-gray-100"
                  placeholder="••••••••"
                  disabled={isDisabled}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-3 text-gray-500 hover:text-gray-700"
                  disabled={isDisabled}
                >
                  {showPassword ? '👁️' : '👁️‍🗨️'}
                </button>
              </div>
            </div>

            {/* Login Button */}
            <button
              type="submit"
              disabled={isDisabled || !email || !password}
              className="w-full bg-gradient-to-r from-renvora-blue to-renvora-cyan hover:from-renvora-deep hover:to-renvora-blue disabled:from-gray-400 disabled:to-gray-400 text-white font-semibold py-3 px-4 rounded-lg transition-all transform hover:scale-[1.01] active:scale-[0.99] disabled:hover:scale-100 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-md shadow-renvora-blue/25"
            >
              {isDisabled ? (
                <>
                  <Loader size={18} className="animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  <LogIn size={18} />
                  Sign In
                </>
              )}
            </button>
          </form>

          {/* Demo / Portal Info */}
          <div className="mt-6 p-4 bg-renvora-surface border border-blue-100 rounded-lg space-y-2">
            <div>
              <p className="text-xs font-semibold text-gray-700">Admin Portal Login:</p>
              <p className="text-xs text-gray-600 mt-0.5">
                Email: <code className="bg-white px-1.5 py-0.5 rounded">admin@example.com</code> · Password:{' '}
                <code className="bg-white px-1.5 py-0.5 rounded">password</code>
              </p>
            </div>
            <p className="text-[11px] text-gray-500 pt-1 border-t border-blue-100">
              Employees sign in using their company email and portal password set by Admin.
            </p>
          </div>

          {/* Footer */}
          <p className="text-center text-xs text-gray-500 mt-6">
            © 2026 Renvora Tech. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  );
}
