import React, { useEffect, useState } from 'react';
import { Settings as SettingsIcon, Bell, Lock, User } from 'lucide-react';
import { settingsAPI, authAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function Settings() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [activeTab, setActiveTab] = useState('notifications');

  const [settings, setSettings] = useState({
    notificationsEnabled: true,
    emailAlerts: true,
    twoFactorAuth: false,
    darkMode: false,
    accountName: '',
    accountEmail: '',
  });
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(null);

  useEffect(() => {
    const loadSettings = async () => {
      try {
        setLoading(true);
        const response = await settingsAPI.get();
        const data = response.data;
        setSettings({
          notificationsEnabled: data.notificationsEnabled ?? true,
          emailAlerts: data.emailAlerts ?? true,
          twoFactorAuth: data.twoFactorAuth ?? false,
          darkMode: data.darkMode ?? false,
          accountName: user?.name || data.accountName || 'Admin User',
          accountEmail: user?.email || data.accountEmail || 'admin@example.com',
        });
        applyTheme(data.darkMode ?? false);
        setError(null);
      } catch (err) {
        setError(err.response?.data?.message || err.message || 'Unable to load settings');
      } finally {
        setLoading(false);
      }
    };

    loadSettings();
  }, [user]);

  const applyTheme = (enabled) => {
    if (enabled) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('darkMode', enabled ? 'true' : 'false');
  };

  const saveSettings = async (updatedSettings) => {
    try {
      setSaving(true);
      const response = await settingsAPI.update(updatedSettings);
      setSettings((prev) => ({
        ...prev,
        ...response.data,
        accountName: isAdmin ? response.data.accountName : prev.accountName,
        accountEmail: isAdmin ? response.data.accountEmail : prev.accountEmail,
      }));
      setMessage('Settings saved successfully.');
      setError(null);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Unable to save settings');
      setMessage('');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (key) => {
    const updated = {
      ...settings,
      [key]: !settings[key],
    };
    setSettings(updated);

    if (key === 'darkMode') {
      applyTheme(updated.darkMode);
    }

    await saveSettings(updated);
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setMessage('');
    setError(null);

    if (passwordForm.newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    try {
      setSaving(true);
      await authAPI.changePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setMessage('Password updated successfully.');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to update password');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-renvora-surface dark:bg-slate-950">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-renvora-blue"></div>
      </div>
    );
  }

  return (
    <div className="p-8 bg-renvora-surface dark:bg-slate-950 min-h-screen text-gray-900 dark:text-slate-100">
      <div className="mb-6">
        <div className="flex items-center gap-3">
          <SettingsIcon className="w-8 h-8 text-renvora-blue" />
          <div>
            <h1 className="text-3xl font-bold">Settings</h1>
            <p className="text-gray-600 dark:text-slate-300 mt-1">
              Manage your account, security, and application preferences.
            </p>
          </div>
        </div>
      </div>

      {message && (
        <div className="mb-4 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800 dark:bg-emerald-900 dark:text-emerald-200">
          {message}
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:bg-red-900 dark:text-red-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1">
          <div className="bg-white dark:bg-slate-800 rounded-xl shadow-md p-4">
            <nav className="space-y-2">
              <button
                type="button"
                onClick={() => setActiveTab('notifications')}
                className={`w-full text-left px-4 py-3 rounded-lg font-medium flex items-center gap-2 transition-colors ${
                  activeTab === 'notifications'
                    ? 'bg-blue-50 text-renvora-blue dark:bg-slate-700 dark:text-white'
                    : 'hover:bg-gray-50 text-gray-700 dark:hover:bg-slate-700 dark:text-slate-200'
                }`}
              >
                <Bell size={18} />
                Preferences & Appearance
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('security')}
                className={`w-full text-left px-4 py-3 rounded-lg font-medium flex items-center gap-2 transition-colors ${
                  activeTab === 'security'
                    ? 'bg-blue-50 text-renvora-blue dark:bg-slate-700 dark:text-white'
                    : 'hover:bg-gray-50 text-gray-700 dark:hover:bg-slate-700 dark:text-slate-200'
                }`}
              >
                <Lock size={18} />
                Security & Password
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('account')}
                className={`w-full text-left px-4 py-3 rounded-lg font-medium flex items-center gap-2 transition-colors ${
                  activeTab === 'account'
                    ? 'bg-blue-50 text-renvora-blue dark:bg-slate-700 dark:text-white'
                    : 'hover:bg-gray-50 text-gray-700 dark:hover:bg-slate-700 dark:text-slate-200'
                }`}
              >
                <User size={18} />
                Account Info
              </button>
            </nav>
          </div>
        </div>

        <div className="lg:col-span-2">
          <div className="bg-white dark:bg-slate-800 rounded-xl shadow-md p-6">
            {activeTab === 'notifications' && (
              <>
                <div className="mb-6">
                  <h2 className="text-xl font-bold text-gray-900 dark:text-slate-100">
                    Preferences & Appearance
                  </h2>
                  <p className="text-sm text-gray-600 dark:text-slate-300 mt-1">
                    Configure alerts and light/dark theme preferences.
                  </p>
                </div>

                <div className="border-b border-gray-200 dark:border-slate-700 pb-4 mb-4 flex items-center justify-between">
                  <div>
                    <p className="font-medium text-gray-900 dark:text-slate-100">Push Notifications</p>
                    <p className="text-sm text-gray-600 dark:text-slate-400 mt-1">
                      Receive notifications for leave, task, and attendance updates.
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.notificationsEnabled}
                      onChange={() => handleToggle('notificationsEnabled')}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-gray-300 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-renvora-blue"></div>
                  </label>
                </div>

                {isAdmin && (
                  <div className="border-b border-gray-200 dark:border-slate-700 pb-4 mb-4 flex items-center justify-between">
                    <div>
                      <p className="font-medium text-gray-900 dark:text-slate-100">Email Alerts</p>
                      <p className="text-sm text-gray-600 dark:text-slate-400 mt-1">
                        Get email alerts for leave requests and attendance.
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.emailAlerts}
                        onChange={() => handleToggle('emailAlerts')}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-gray-300 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-renvora-blue"></div>
                    </label>
                  </div>
                )}

                <div className="pb-2 flex items-center justify-between">
                  <div>
                    <p className="font-medium text-gray-900 dark:text-slate-100">Dark Mode</p>
                    <p className="text-sm text-gray-600 dark:text-slate-400 mt-1">
                      Toggle the application theme between light and dark.
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.darkMode}
                      onChange={() => handleToggle('darkMode')}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-gray-300 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-renvora-blue"></div>
                  </label>
                </div>
              </>
            )}

            {activeTab === 'security' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold text-gray-900 dark:text-slate-100">
                    Security & Password
                  </h2>
                  <p className="text-sm text-gray-600 dark:text-slate-300 mt-1">
                    Update your login password and security preferences.
                  </p>
                </div>

                {isAdmin && (
                  <div className="border-b border-gray-200 dark:border-slate-700 pb-4 flex items-center justify-between">
                    <div>
                      <p className="font-medium text-gray-900 dark:text-slate-100">
                        Two-Factor Authentication (Policy Flag)
                      </p>
                      <p className="text-sm text-gray-600 dark:text-slate-400 mt-1">
                        Enable organization 2FA enforcement preference.
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.twoFactorAuth}
                        onChange={() => handleToggle('twoFactorAuth')}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-gray-300 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-renvora-blue"></div>
                    </label>
                  </div>
                )}

                <form onSubmit={handlePasswordChange} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">
                      Current Password
                    </label>
                    <input
                      type="password"
                      value={passwordForm.currentPassword}
                      onChange={(e) =>
                        setPasswordForm((p) => ({ ...p, currentPassword: e.target.value }))
                      }
                      className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2 text-gray-900 focus:border-renvora-blue focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">
                      New Password
                    </label>
                    <input
                      type="password"
                      value={passwordForm.newPassword}
                      onChange={(e) =>
                        setPasswordForm((p) => ({ ...p, newPassword: e.target.value }))
                      }
                      className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2 text-gray-900 focus:border-renvora-blue focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">
                      Confirm New Password
                    </label>
                    <input
                      type="password"
                      value={passwordForm.confirmPassword}
                      onChange={(e) =>
                        setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))
                      }
                      className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2 text-gray-900 focus:border-renvora-blue focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-6 py-2 rounded-lg bg-renvora-blue text-white hover:bg-renvora-deep transition-colors disabled:opacity-50"
                  >
                    {saving ? 'Updating...' : 'Update Password'}
                  </button>
                </form>
              </div>
            )}

            {activeTab === 'account' && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-xl font-bold text-gray-900 dark:text-slate-100">Account Info</h2>
                  <p className="text-sm text-gray-600 dark:text-slate-300 mt-1">
                    Signed in as <span className="font-semibold capitalize">{user?.role}</span>.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-slate-300">
                    Account Name
                  </label>
                  <input
                    type="text"
                    value={settings.accountName}
                    onChange={(e) => setSettings((p) => ({ ...p, accountName: e.target.value }))}
                    disabled={!isAdmin}
                    className="mt-2 w-full rounded-lg border border-gray-300 bg-white px-4 py-2 text-gray-900 focus:border-renvora-blue focus:outline-none disabled:bg-gray-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-slate-300">
                    Account Email
                  </label>
                  <input
                    type="email"
                    value={settings.accountEmail}
                    onChange={(e) => setSettings((p) => ({ ...p, accountEmail: e.target.value }))}
                    disabled={!isAdmin}
                    className="mt-2 w-full rounded-lg border border-gray-300 bg-white px-4 py-2 text-gray-900 focus:border-renvora-blue focus:outline-none disabled:bg-gray-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                {isAdmin && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => saveSettings(settings)}
                      disabled={saving}
                      className="px-6 py-2 rounded-lg bg-renvora-blue text-white hover:bg-renvora-deep transition-colors disabled:opacity-50"
                    >
                      {saving ? 'Saving...' : 'Save Account Settings'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
