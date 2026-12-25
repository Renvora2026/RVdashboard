import React, { useState, useEffect, useRef } from 'react';
import { Bell, LogOut, Settings, MessageSquare, Camera, Menu, CheckCheck, Trash2, Volume2, VolumeX } from 'lucide-react';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { notificationAPI, chatAPI, SOCKET_URL } from '../services/api';
import {
  isSoundEnabled,
  setSoundEnabled,
  unlockNotificationSound,
  playNotificationBeep,
  playChatMessageBeep,
} from '../utils/notificationSound';
import SquareAvatar from './SquareAvatar';
import ProfilePictureModal from './ProfilePictureModal';

export default function Navbar({ onOpenMobileMenu }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  const notifRef = useRef(null);
  const userIdRef = useRef(user?.id);
  const seenNotifIdsRef = useRef(new Set());

  useEffect(() => {
    userIdRef.current = user?.id;
  }, [user?.id]);

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
    if (next) {
      playNotificationBeep('notification', { force: true });
    }
  };

  const unreadNotifCount = notifications.filter((n) => !n.read).length;

  const fetchNotifications = async () => {
    try {
      const response = await notificationAPI.getAll();
      const list = Array.isArray(response.data) ? response.data : [];
      list.forEach((item) => seenNotifIdsRef.current.add(item._id));
      setNotifications(list);
    } catch (error) {
      setNotifications([]);
    }
  };

  const fetchUnreadCount = async () => {
    try {
      const res = await chatAPI.getUnreadCount();
      setUnreadChatCount(res.data?.unreadCount || 0);
    } catch (error) {
      setUnreadChatCount(0);
    }
  };

  useEffect(() => {
    const handleSoundSync = (e) => setSoundOn(Boolean(e.detail));
    window.addEventListener('renvora:sound-changed', handleSoundSync);
    return () => window.removeEventListener('renvora:sound-changed', handleSoundSync);
  }, []);

  useEffect(() => {
    unlockNotificationSound();
    fetchNotifications();
    fetchUnreadCount();

    const handleRefresh = () => fetchUnreadCount();
    window.addEventListener('chat:unread-refresh', handleRefresh);

    const token = localStorage.getItem('authToken');
    let socket;
    if (token) {
      socket = io(SOCKET_URL, { auth: { token }, transports: ['websocket', 'polling'] });
      socket.on('chat:message', (msg) => {
        fetchUnreadCount();
        if (msg?.senderId && String(msg.senderId) !== String(userIdRef.current)) {
          playChatMessageBeep(msg);
        }
      });
      socket.on('notification:new', (notif) => {
        if (!notif?._id) return;
        if (seenNotifIdsRef.current.has(notif._id)) return;
        seenNotifIdsRef.current.add(notif._id);
        setNotifications((prev) => [notif, ...prev.filter((item) => item._id !== notif._id)].slice(0, 100));
        playNotificationBeep('notification');
      });
    }

    return () => {
      window.removeEventListener('chat:unread-refresh', handleRefresh);
      if (socket) socket.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!showNotifications) return;
    const handleClickOutside = (event) => {
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setShowNotifications(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showNotifications]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleNotificationToggle = () => {
    setShowNotifications((prev) => {
      const next = !prev;
      if (next) fetchNotifications();
      return next;
    });
  };

  const handleNotificationClick = async (notification) => {
    if (!notification.read) {
      setNotifications((prev) =>
        prev.map((item) => (item._id === notification._id ? { ...item, read: true } : item))
      );
      try {
        await notificationAPI.markRead(notification._id);
      } catch (err) {
        fetchNotifications();
      }
    }
    if (notification.link) {
      setShowNotifications(false);
      navigate(notification.link);
    }
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
    try {
      await notificationAPI.markAllRead();
    } catch (err) {
      fetchNotifications();
    }
  };

  const handleDeleteNotification = async (event, notificationId) => {
    event.stopPropagation();
    setNotifications((prev) => prev.filter((item) => item._id !== notificationId));
    try {
      await notificationAPI.delete(notificationId);
    } catch (err) {
      fetchNotifications();
    }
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
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={handleNotificationToggle}
            className="relative p-2 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
            title="Notifications"
          >
            <Bell size={20} className="text-gray-600 dark:text-slate-300" />
            {unreadNotifCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-renvora-blue text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
              </span>
            )}
          </button>

          {showNotifications && (
            <div className="absolute -right-14 sm:right-0 mt-2 w-[calc(100vw-2rem)] max-w-xs sm:w-96 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg shadow-lg overflow-hidden z-50">
              <div className="px-4 py-3 bg-renvora-surface dark:bg-slate-800 text-sm font-semibold text-gray-700 dark:text-slate-100 border-b border-gray-200 dark:border-slate-700 flex items-center justify-between gap-2">
                <span>
                  Notifications
                  {unreadNotifCount > 0 && (
                    <span className="ml-2 text-xs font-medium text-renvora-blue">
                      ({unreadNotifCount} unread)
                    </span>
                  )}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleToggleSound}
                    className={`p-1 rounded-md transition-colors ${
                      soundOn
                        ? 'text-renvora-blue hover:bg-blue-100/70'
                        : 'text-gray-400 hover:bg-gray-200/70'
                    }`}
                    title={soundOn ? 'Mute notification sound' : 'Unmute notification sound'}
                  >
                    {soundOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
                  </button>
                  {unreadNotifCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="inline-flex items-center gap-1 text-xs font-medium text-renvora-blue hover:text-renvora-deep transition-colors"
                    >
                      <CheckCheck size={14} />
                      Mark all read
                    </button>
                  )}
                </div>
              </div>
              {notifications.length > 0 ? (
                <div className="max-h-80 overflow-y-auto">
                  {notifications.map((notification) => (
                    <div
                      key={notification._id}
                      onClick={() => handleNotificationClick(notification)}
                      className={`group px-4 py-3 border-b border-gray-100 dark:border-slate-800 last:border-b-0 transition-colors ${
                        notification.link || !notification.read ? 'cursor-pointer' : ''
                      } ${
                        notification.read
                          ? 'bg-white dark:bg-slate-900 hover:bg-gray-50 dark:hover:bg-slate-800/70'
                          : 'bg-blue-50/60 dark:bg-slate-800/80 hover:bg-blue-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          {!notification.read && (
                            <span className="mt-1.5 w-2 h-2 rounded-full bg-renvora-blue shrink-0" />
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-gray-800 dark:text-slate-100 truncate">
                              {notification.title}
                            </p>
                            <p className="text-xs text-gray-600 dark:text-slate-400 mt-0.5 break-words">
                              {notification.message}
                            </p>
                            <p className="text-[11px] text-gray-400 mt-1.5 flex items-center gap-2">
                              <span>{notification.time}</span>
                              {notification.type && (
                                <span className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-slate-800 text-gray-500 dark:text-slate-400 text-[10px] font-medium">
                                  {notification.type}
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteNotification(e, notification._id)}
                          className="p-1 text-gray-400 hover:text-red-500 rounded transition-colors opacity-70 sm:opacity-0 sm:group-hover:opacity-100 shrink-0"
                          title="Delete notification"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="px-4 py-6 text-center text-sm text-gray-500">No notifications yet</div>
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
