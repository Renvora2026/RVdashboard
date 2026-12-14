import React, { useEffect, useState } from 'react';
import { LogIn, AlertCircle, Loader, ShieldCheck, ArrowLeft, MailCheck, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { authAPI } from '../services/api';
import { useNavigate } from 'react-router-dom';

export default function Login() {
  const [mode, setMode] = useState('login'); // 'login' | 'forgot-otp' | 'forgot-new-password'
  const [employeeId, setEmployeeId] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [canForgotPassword, setCanForgotPassword] = useState(false);
  const [remainingResets, setRemainingResets] = useState(null);
  const [localError, setLocalError] = useState('');
  const [challengeToken, setChallengeToken] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [infoMessage, setInfoMessage] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const { login, forgotPassword, verifyResetOtp, resetPassword, resendAdminOtp, error, clearError } =
    useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = setTimeout(() => setResendCooldown((prev) => prev - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const checkForgotStatus = async (idValue) => {
    const trimmed = String(idValue || '').trim();
    if (!trimmed) {
      setCanForgotPassword(false);
      setRemainingResets(null);
      return;
    }

    try {
      const res = await authAPI.forgotPasswordStatus(trimmed);
      setCanForgotPassword(Boolean(res.data?.canForgotPassword));
      setRemainingResets(
        res.data?.remainingResets !== undefined ? res.data.remainingResets : null
      );
    } catch {
      setCanForgotPassword(false);
      setRemainingResets(null);
    }
  };

  useEffect(() => {
    if (mode !== 'login') return undefined;
    const trimmed = employeeId.trim();
    if (!trimmed) {
      setCanForgotPassword(false);
      setRemainingResets(null);
      return undefined;
    }

    const timer = setTimeout(() => {
      checkForgotStatus(trimmed);
    }, 300);

    return () => clearTimeout(timer);
  }, [employeeId, mode]);

  const activeError = localError || error;

  const switchToLogin = (preserveMessage = '') => {
    clearError();
    setLocalError('');
    setMode('login');
    setPassword('');
    setOtp('');
    setNewPassword('');
    setConfirmPassword('');
    setChallengeToken('');
    setResetToken('');
    setMaskedEmail('');
    setInfoMessage(preserveMessage);
    checkForgotStatus(employeeId);
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    if (!employeeId.trim() || !password) return;

    setLocalError('');
    setInfoMessage('');
    setSubmitting(true);
    const result = await login(employeeId.trim(), password);
    setSubmitting(false);

    if (result.ok) {
      navigate('/');
    }
  };

  const handleStartForgotPassword = async () => {
    const trimmed = employeeId.trim();
    if (!trimmed || !canForgotPassword || submitting) return;

    setLocalError('');
    setInfoMessage('');
    setSubmitting(true);
    const result = await forgotPassword(trimmed);
    setSubmitting(false);

    if (!result.ok) {
      checkForgotStatus(trimmed);
      return;
    }

    setChallengeToken(result.challengeToken);
    setResetToken('');
    setMaskedEmail(result.maskedEmail || 'your email');
    setOtp('');
    setNewPassword('');
    setConfirmPassword('');
    setResendCooldown(30);
    setInfoMessage(`A 6-digit OTP was sent to ${result.maskedEmail || 'your email'}.`);
    setMode('forgot-otp');
  };

  const handleVerifyOtpSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');

    if (!/^\d{6}$/.test(otp.trim())) {
      setLocalError('Enter a valid 6-digit OTP code');
      return;
    }

    setSubmitting(true);
    const result = await verifyResetOtp(challengeToken, otp.trim());
    setSubmitting(false);

    if (result.ok) {
      setResetToken(result.resetToken);
      setInfoMessage('OTP verified. Enter your new password below.');
      setMode('forgot-new-password');
    }
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');

    if (newPassword.length < 6) {
      setLocalError('New password must be at least 6 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      setLocalError('Passwords do not match');
      return;
    }

    setSubmitting(true);
    const result = await resetPassword({
      resetToken,
      newPassword,
    });
    setSubmitting(false);

    if (result.ok) {
      switchToLogin(result.message);
    }
  };

  const handleResendOtp = async () => {
    if (!challengeToken || resendCooldown > 0 || submitting) return;

    setLocalError('');
    setSubmitting(true);
    const result = await resendAdminOtp(challengeToken);
    setSubmitting(false);

    if (result.ok) {
      setChallengeToken(result.challengeToken);
      setMaskedEmail(result.maskedEmail || maskedEmail);
      setOtp('');
      setResendCooldown(30);
      setInfoMessage(`A new 6-digit OTP was sent to ${result.maskedEmail || maskedEmail}.`);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#0a1326] via-renvora-deep to-renvora-cyan p-4 relative">
      <div className="absolute inset-0 bg-slate-950/20"></div>

      <div className="relative z-10 w-full max-w-md">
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
            <p className="text-renvora-slate mt-1 text-sm">Employee Portal</p>
          </div>

          {/* Error Message */}
          {activeError && (
            <div className="mb-4 flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-lg">
              <AlertCircle size={20} className="text-red-600 shrink-0" />
              <p className="text-sm text-red-700">{activeError}</p>
            </div>
          )}

          {/* Info Message */}
          {infoMessage && !activeError && (
            <div className="mb-4 flex items-center gap-3 p-3.5 bg-blue-50 border border-blue-200 rounded-lg">
              <MailCheck size={18} className="text-renvora-blue shrink-0" />
              <p className="text-xs text-slate-700">{infoMessage}</p>
            </div>
          )}

          {/* Sign In */}
          {mode === 'login' && (
            <form onSubmit={handleLoginSubmit} className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Employee ID</label>
                <input
                  type="text"
                  value={employeeId}
                  onChange={(e) => {
                    setEmployeeId(e.target.value);
                    if (activeError) {
                      clearError();
                      setLocalError('');
                    }
                  }}
                  onBlur={() => checkForgotStatus(employeeId)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue focus:border-transparent transition-all disabled:bg-gray-100"
                  placeholder="Enter your Employee ID"
                  disabled={submitting}
                  autoFocus
                  required
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-gray-700">Password</label>
                  {canForgotPassword && (
                    <button
                      type="button"
                      onClick={handleStartForgotPassword}
                      disabled={submitting}
                      className="text-xs font-medium text-renvora-blue hover:underline"
                    >
                      Forgot password?
                      {remainingResets !== null ? ` (${remainingResets} left)` : ''}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (activeError) {
                        clearError();
                        setLocalError('');
                      }
                    }}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue focus:border-transparent transition-all disabled:bg-gray-100"
                    placeholder="Enter your password"
                    disabled={submitting}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3 text-gray-500 hover:text-gray-700"
                    disabled={submitting}
                  >
                    {showPassword ? '👁️' : '👁️‍🗨️'}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || !employeeId.trim() || !password}
                className="w-full bg-gradient-to-r from-renvora-blue to-renvora-cyan hover:from-renvora-deep hover:to-renvora-blue disabled:from-gray-400 disabled:to-gray-400 text-white font-semibold py-3 px-4 rounded-lg transition-all transform hover:scale-[1.01] active:scale-[0.99] disabled:hover:scale-100 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-md shadow-renvora-blue/25"
              >
                {submitting ? (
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
          )}

          {/* Forgot Password Step 1: Verify 6-Digit Email OTP */}
          {mode === 'forgot-otp' && (
            <form onSubmit={handleVerifyOtpSubmit} className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  6-Digit Email OTP
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => {
                    setOtp(e.target.value.replace(/\D/g, '').slice(0, 6));
                    if (activeError) {
                      clearError();
                      setLocalError('');
                    }
                  }}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg text-center text-xl font-bold tracking-[0.45em] focus:outline-none focus:ring-2 focus:ring-renvora-blue focus:border-transparent"
                  placeholder="000000"
                  disabled={submitting}
                  autoFocus
                  required
                />
              </div>

              <button
                type="submit"
                disabled={submitting || !/^\d{6}$/.test(otp)}
                className="w-full bg-gradient-to-r from-renvora-blue to-renvora-cyan hover:from-renvora-deep hover:to-renvora-blue disabled:from-gray-400 disabled:to-gray-400 text-white font-semibold py-3 px-4 rounded-lg transition-all flex items-center justify-center gap-2 shadow-md shadow-renvora-blue/25 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <Loader size={18} className="animate-spin" />
                    Verifying OTP...
                  </>
                ) : (
                  <>
                    Verify OTP
                    <ArrowRight size={18} />
                  </>
                )}
              </button>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => switchToLogin('')}
                  disabled={submitting}
                  className="inline-flex items-center gap-1 text-gray-600 hover:text-gray-900"
                >
                  <ArrowLeft size={14} />
                  Back to Sign In
                </button>
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={submitting || resendCooldown > 0}
                  className="font-semibold text-renvora-blue hover:underline disabled:text-gray-400 disabled:no-underline"
                >
                  {resendCooldown > 0 ? `Resend OTP in ${resendCooldown}s` : 'Resend OTP'}
                </button>
              </div>
            </form>
          )}

          {/* Forgot Password Step 2: Enter New Password (shown only after OTP is verified) */}
          {mode === 'forgot-new-password' && (
            <form onSubmit={handleResetSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">New Password</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (activeError) {
                      clearError();
                      setLocalError('');
                    }
                  }}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue focus:border-transparent"
                  placeholder="Min 6 characters"
                  disabled={submitting}
                  autoFocus
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (activeError) {
                      clearError();
                      setLocalError('');
                    }
                  }}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue focus:border-transparent"
                  placeholder="Re-enter new password"
                  disabled={submitting}
                  required
                />
              </div>

              <button
                type="submit"
                disabled={submitting || !newPassword || !confirmPassword}
                className="w-full bg-gradient-to-r from-renvora-blue to-renvora-cyan hover:from-renvora-deep hover:to-renvora-blue disabled:from-gray-400 disabled:to-gray-400 text-white font-semibold py-3 px-4 rounded-lg transition-all flex items-center justify-center gap-2 shadow-md shadow-renvora-blue/25 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <Loader size={18} className="animate-spin" />
                    Resetting password...
                  </>
                ) : (
                  <>
                    <ShieldCheck size={18} />
                    Reset Password
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => switchToLogin('')}
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-1.5 text-xs text-gray-600 hover:text-gray-900"
              >
                <ArrowLeft size={14} />
                Back to Sign In
              </button>
            </form>
          )}

          {/* Footer */}
          <p className="text-center text-xs text-gray-500 mt-6">
            © 2026 Renvora Tech. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  );
}
