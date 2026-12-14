import React, { useEffect, useState } from 'react';
import { LogIn, AlertCircle, Loader, ShieldCheck, ArrowLeft, MailCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';

export default function Login() {
  const [step, setStep] = useState('credentials'); // 'credentials' | 'otp'
  const [employeeId, setEmployeeId] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [challengeToken, setChallengeToken] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [infoMessage, setInfoMessage] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const { login, verifyAdminOtp, resendAdminOtp, error, clearError } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = setTimeout(() => setResendCooldown((prev) => prev - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const resetToCredentials = () => {
    clearError();
    setStep('credentials');
    setPassword('');
    setOtp('');
    setChallengeToken('');
    setMaskedEmail('');
    setInfoMessage('');
  };

  const handleCredentialsSubmit = async (e) => {
    e.preventDefault();
    if (!employeeId.trim() || !password) return;

    setSubmitting(true);
    setInfoMessage('');
    const result = await login(employeeId.trim(), password);
    setSubmitting(false);

    if (!result.ok) return;

    if (result.requiresOtp) {
      setChallengeToken(result.challengeToken);
      setMaskedEmail(result.maskedEmail || 'your default email');
      setOtp('');
      setResendCooldown(30);
      setInfoMessage(`A 6-digit OTP was sent to ${result.maskedEmail || 'your default email'}.`);
      setStep('otp');
      return;
    }

    navigate('/');
  };

  const handleOtpSubmit = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp.trim()) || !challengeToken) return;

    setSubmitting(true);
    setInfoMessage('');
    const result = await verifyAdminOtp(challengeToken, otp.trim());
    setSubmitting(false);

    if (result.ok) {
      navigate('/');
    }
  };

  const handleResendOtp = async () => {
    if (!challengeToken || resendCooldown > 0 || submitting) return;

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
          {error && (
            <div className="mb-4 flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-lg">
              <AlertCircle size={20} className="text-red-600 shrink-0" />
              <p className="text-sm text-red-700">{error}</p>
            </div>
          )}

          {/* Info Message (shown only when OTP step is triggered) */}
          {infoMessage && !error && (
            <div className="mb-4 flex items-center gap-3 p-3.5 bg-blue-50 border border-blue-200 rounded-lg">
              <MailCheck size={18} className="text-renvora-blue shrink-0" />
              <p className="text-xs text-slate-700">{infoMessage}</p>
            </div>
          )}

          {/* Employee ID + Password (Admin login is hidden here) */}
          {step === 'credentials' && (
            <form onSubmit={handleCredentialsSubmit} className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Employee ID</label>
                <input
                  type="text"
                  value={employeeId}
                  onChange={(e) => {
                    setEmployeeId(e.target.value);
                    if (error) clearError();
                  }}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue focus:border-transparent transition-all disabled:bg-gray-100"
                  placeholder="Enter your Employee ID"
                  disabled={submitting}
                  autoFocus
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) clearError();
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

          {/* Verification OTP step (revealed only after valid Admin ID + Password) */}
          {step === 'otp' && (
            <form onSubmit={handleOtpSubmit} className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  6-Digit Verification OTP
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => {
                    setOtp(e.target.value.replace(/\D/g, '').slice(0, 6));
                    if (error) clearError();
                  }}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg text-center text-xl font-bold tracking-[0.45em] focus:outline-none focus:ring-2 focus:ring-renvora-blue focus:border-transparent transition-all disabled:bg-gray-100"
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
                    <ShieldCheck size={18} />
                    Verify & Sign In
                  </>
                )}
              </button>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={resetToCredentials}
                  disabled={submitting}
                  className="inline-flex items-center gap-1 text-gray-600 hover:text-gray-900"
                >
                  <ArrowLeft size={14} />
                  Back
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

          {/* Footer */}
          <p className="text-center text-xs text-gray-500 mt-6">
            © 2026 Renvora Tech. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  );
}
