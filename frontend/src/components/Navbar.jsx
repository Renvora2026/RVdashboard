import React, { useState, useEffect } from 'react';
import { Bell, LogOut, Settings, MessageSquare, Camera, Menu } from 'lucide-react';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { notificationAPI, chatAPI, SOCKET_URL } from '../services/api';
import SquareAvatar from './SquareAvatar';
import ProfilePictureModal from './ProfilePictureModal';

export default function Navbar({ onOpenMobileMenu }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false);

  const fetchUnreadCount = async () => {
    try {
      const res = await chatAPI.getUnreadCount();
      setUnreadChatCount(res.data?.unreadCount || 0);
    } catch (error) {
      setUnreadChatCount(0);
    }
  };

  useEffect(() => {
    const fetchNotifications = async () => {
      try {
        const response = await notificationAPI.getAll();
        setNotifications(response.data);
      } catch (error) {
        setNotifications([]);
      }
    };

    fetchNotifications();
    fetchUnreadCount();

    const handleRefresh = () => fetchUnreadCount();
    window.addEventListener('chat:unread-refresh', handleRefresh);

    const token = localStorage.getItem('authToken');
    let socket;
    if (token) {
      socket = io(SOCKET_URL, { auth: { token }, transports: ['websocket', 'polling'] });
      socket.on('chat:message', () => {
        fetchUnreadCount();
      });
    }

    return () => {
      window.removeEventListener('chat:unread-refresh', handleRefresh);
      if (socket) socket.disconnect();
    };
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleNotificationToggle = () => {
    setShowNotifications((prev) => !prev);
  };

  const handleSettingsClick = () => {
    navigate('/settings');
  };

  return (
    <>
    <nav className="sticky top-0 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-gray-200 dark:border-slate-700 shadow-sm z-30 flex items-center justify-between px-3 sm:px-6 gap-2">
      {/* Left side - Mobile Menu Button & Brand Title */}
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="p-2 -ml-1 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-lg transition-colors md:hidden shrink-0"
            aria-label="Open navigation menu"
          >
            <Menu size={20} className="text-gray-700 dark:text-slate-200" />
          </button>
        )}
        <img
          src="/renvora-logo.png"
          alt="Renvora Tech"
          className="w-8 h-8 object-contain rounded-md md:hidden shrink-0"
        />
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-semibold text-gray-800 dark:text-slate-100 leading-tight truncate">
            Renvora <span className="text-renvora-blue font-bold">Tech</span>
          </h2>
          <p className="text-[11px] text-gray-500 dark:text-slate-400 hidden sm:block">
            Workplace Portal
          </p>
        </div>
      </div>

      {/* Right side - Icons and Profile */}
      <div className="flex items-center gap-1.5 sm:gap-5 shrink-0">
        {/* Private Messages */}
        <button
          type="button"
          onClick={() => navigate('/messages')}
          className="relative p-2 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
          title="Private Messages"
        >
          <MessageSquare size={20} className="text-gray-600 dark:text-slate-300" />
          {unreadChatCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-renvora-blue text-white text-[10px] font-bold rounded-full flex items-center justify-center">
              {unreadChatCount > 9 ? '9+' : unreadChatCount}
            </span>
          )}
        </button>

        {/* Notifications */}
        <div className="relative">
          <button
            type="button"
            onClick={handleNotificationToggle}
            className="relative p-2 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
          >
            <Bell size={20} className="text-gray-600 dark:text-slate-300" />
            {notifications.some((notification) => !notification.read) && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-renvora-blue rounded-full ring-2 ring-white"></span>
            )}
          </button>

          {showNotifications && (
            <div className="absolute -right-14 sm:right-0 mt-2 w-[calc(100vw-2rem)] max-w-xs sm:w-80 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg shadow-lg overflow-hidden z-50">
              <div className="px-4 py-3 bg-renvora-surface dark:bg-slate-800 text-sm font-semibold text-gray-700 dark:text-slate-100 border-b border-gray-200 dark:border-slate-700">
                Notifications
              </div>
              {notifications.length > 0 ? (
                <div className="max-h-80 overflow-y-auto">
                  {notifications.map((notification) => (
                    <div
                      key={notification._id}
                      className="px-4 py-3 border-b border-gray-100 dark:border-slate-800 last:border-b-0 hover:bg-gray-50 dark:hover:bg-slate-800"
                    >
                      <p className="text-sm font-semibold text-gray-800 dark:text-slate-100">{notification.title}</p>
                      <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">{notification.message}</p>
                      <p className="text-xs text-gray-400 mt-2">{notification.time}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="px-4 py-6 text-center text-sm text-gray-500">No new notifications</div>
              )}
            </div>
          )}
        </div>

        {/* Settings (Admin only) */}
        {user?.role === 'admin' && (
          <button
            onClick={handleSettingsClick}
            className="p-2 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
            title="Settings"
          >
            <Settings size={20} className="text-gray-600 dark:text-slate-300" />
          </button>
        )}

        {/* Divider */}
        <div className="w-px h-6 bg-gray-200 dark:bg-slate-700"></div>

        {/* Profile Section (click to update square profile picture) */}
        <button
          type="button"
          onClick={() => setIsAvatarModalOpen(true)}
          className="group flex items-center gap-3 p-1 pr-2 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors text-left"
          title="Update profile picture"
        >
          <div className="relative">
            <SquareAvatar src={user?.avatarUrl} name={user?.name} size="sm" />
            <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-sm">
              <Camera size={10} className="text-renvora-blue" />
            </span>
          </div>
          <div className="hidden sm:block">
            <p className="text-sm font-medium text-gray-800 dark:text-slate-100">{user?.name || 'User'}</p>
            <p className="text-xs text-gray-500 dark:text-slate-400 capitalize">{user?.role || 'Administrator'}</p>
          </div>
        </button>

        {/* Logout */}
        <button
          onClick={handleLogout}
          className="p-2 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors"
          title="Logout"
        >
          <LogOut size={20} className="text-red-500" />
        </button>
      </div>
    </nav>

    <ProfilePictureModal
      isOpen={isAvatarModalOpen}
      onClose={() => setIsAvatarModalOpen(false)}
    />
    </>
  );
}
