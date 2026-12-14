import React, { useEffect, useState } from 'react';
import { LogIn, AlertCircle, Loader, ArrowRight, ShieldCheck, ArrowLeft, MailCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';

export default function Login() {
  const [step, setStep] = useState('email'); // 'email' | 'password' | 'otp'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [requiresOtp, setRequiresOtp] = useState(false);
  const [challengeToken, setChallengeToken] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [infoMessage, setInfoMessage] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const { checkEmail, login, verifyAdminOtp, resendAdminOtp, error, clearError } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = setTimeout(() => setResendCooldown((prev) => prev - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const resetToEmail = () => {
    clearError();
    setStep('email');
    setPassword('');
    setOtp('');
    setChallengeToken('');
    setMaskedEmail('');
    setRequiresOtp(false);
    setInfoMessage('');
  };

  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;

    setSubmitting(true);
    setInfoMessage('');
    const result = await checkEmail(email.trim());
    setSubmitting(false);

    if (result.ok) {
      setRequiresOtp(result.requiresOtp);
      setStep('password');
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (!password) return;

    setSubmitting(true);
    setInfoMessage('');
    const result = await login(email.trim(), password);
    setSubmitting(false);

    if (!result.ok) return;

    if (result.requiresOtp) {
      setChallengeToken(result.challengeToken);
      setMaskedEmail(result.maskedEmail || email.trim());
      setOtp('');
      setResendCooldown(30);
      setInfoMessage(`A 6-digit OTP was sent to ${result.maskedEmail || email.trim()}.`);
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

  const stepIndex = step === 'email' ? 1 : step === 'password' ? 2 : 3;

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#0a1326] via-renvora-deep to-renvora-cyan p-4 relative">
      <div className="absolute inset-0 bg-slate-950/20"></div>

      <div className="relative z-10 w-full max-w-md">
        <div className="bg-white rounded-2xl shadow-2xl p-8 border border-slate-100">
          {/* Logo/Header */}
          <div className="text-center mb-6">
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

          {/* Step Indicator */}
          <div className="flex items-center justify-center gap-2 mb-6 text-xs font-medium">
            <span
              className={`px-2.5 py-1 rounded-full ${
                stepIndex === 1
                  ? 'bg-renvora-blue text-white'
                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              }`}
            >
              1. Email
            </span>
            <span className="text-gray-300">→</span>
            <span
              className={`px-2.5 py-1 rounded-full ${
                stepIndex === 2
                  ? 'bg-renvora-blue text-white'
                  : stepIndex > 2
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-gray-100 text-gray-500'
              }`}
            >
              2. Password
            </span>
            {(requiresOtp || step === 'otp') && (
              <>
                <span className="text-gray-300">→</span>
                <span
                  className={`px-2.5 py-1 rounded-full ${
                    stepIndex === 3
                      ? 'bg-renvora-blue text-white'
                      : 'bg-gray-100 text-gray-500'
                  }`}
                >
                  3. OTP
                </span>
              </>
            )}
          </div>

          {/* Error Message */}
          {error && (
            <div className="mb-4 flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-lg">
              <AlertCircle size={20} className="text-red-600 shrink-0" />
              <p className="text-sm text-red-700">{error}</p>
            </div>
          )}

          {/* Info Message */}
          {infoMessage && !error && (
            <div className="mb-4 flex items-center gap-3 p-3.5 bg-blue-50 border border-blue-200 rounded-lg">
              <MailCheck size={18} className="text-renvora-blue shrink-0" />
              <p className="text-xs text-slate-700">{infoMessage}</p>
            </div>
          )}

          {/* Step 1: Email */}
          {step === 'email' && (
            <form onSubmit={handleEmailSubmit} className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Email Address</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) clearError();
                  }}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue focus:border-transparent transition-all disabled:bg-gray-100"
                  placeholder="Enter your email"
                  disabled={submitting}
                  autoFocus
                  required
                />
              </div>

              <button
                type="submit"
                disabled={submitting || !email.trim()}
                className="w-full bg-gradient-to-r from-renvora-blue to-renvora-cyan hover:from-renvora-deep hover:to-renvora-blue disabled:from-gray-400 disabled:to-gray-400 text-white font-semibold py-3 px-4 rounded-lg transition-all flex items-center justify-center gap-2 shadow-md shadow-renvora-blue/25 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <Loader size={18} className="animate-spin" />
                    Verifying email...
                  </>
                ) : (
                  <>
                    Continue
                    <ArrowRight size={18} />
                  </>
                )}
              </button>
            </form>
          )}

          {/* Step 2: Password */}
          {step === 'password' && (
            <form onSubmit={handlePasswordSubmit} className="space-y-5">
              <div className="flex items-center justify-between px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm">
                <span className="text-slate-700 truncate font-medium">{email.trim()}</span>
                <button
                  type="button"
                  onClick={resetToEmail}
                  disabled={submitting}
                  className="text-xs font-semibold text-renvora-blue hover:underline shrink-0 ml-2"
                >
                  Change
                </button>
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
                    autoFocus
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
                disabled={submitting || !password}
                className="w-full bg-gradient-to-r from-renvora-blue to-renvora-cyan hover:from-renvora-deep hover:to-renvora-blue disabled:from-gray-400 disabled:to-gray-400 text-white font-semibold py-3 px-4 rounded-lg transition-all flex items-center justify-center gap-2 shadow-md shadow-renvora-blue/25 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <Loader size={18} className="animate-spin" />
                    {requiresOtp ? 'Sending OTP...' : 'Signing in...'}
                  </>
                ) : (
                  <>
                    <LogIn size={18} />
                    {requiresOtp ? 'Verify Password & Send OTP' : 'Sign In'}
                  </>
                )}
              </button>
            </form>
          )}

          {/* Step 3: OTP (Mandatory for Admin) */}
          {step === 'otp' && (
            <form onSubmit={handleOtpSubmit} className="space-y-5">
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
                    Verify OTP & Sign In
                  </>
                )}
              </button>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={resetToEmail}
                  disabled={submitting}
                  className="inline-flex items-center gap-1 text-gray-600 hover:text-gray-900"
                >
                  <ArrowLeft size={14} />
                  Start over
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
