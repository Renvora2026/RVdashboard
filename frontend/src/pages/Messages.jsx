import React, { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import {
  MessageSquare,
  Send,
  Search,
  Lock,
  AlertCircle,
  User,
  Users,
  Paperclip,
  Download,
  FileText,
  X,
  Check,
  CheckCheck,
  Plus,
  Settings2,
  Info,
  ArrowLeft,
} from 'lucide-react';
import Modal from '../components/Modal';
import SquareAvatar from '../components/SquareAvatar';
import { chatAPI, SOCKET_URL } from '../services/api';
import { useAuth } from '../context/AuthContext';

const formatBytes = (bytes) => {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

function AuthenticatedImage({ messageId, alt }) {
  const [src, setSrc] = useState(null);

  useEffect(() => {
    let active = true;
    let objectUrl = null;
    chatAPI
      .fetchImagePreview(messageId)
      .then((res) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(res.data);
        setSrc(objectUrl);
      })
      .catch(() => {});

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [messageId]);

  if (!src) {
    return (
      <div className="w-48 h-32 rounded-lg bg-slate-200/50 animate-pulse flex items-center justify-center text-xs text-gray-500">
        Loading image...
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className="max-w-[260px] max-h-56 rounded-lg object-cover border border-black/10"
    />
  );
}

function ReceiptTicks({ msg }) {
  const status = msg.receiptStatus || 'sent';
  const title =
    status === 'seen'
      ? msg.totalRecipients > 1
        ? `Seen by ${msg.seenCount}/${msg.totalRecipients}`
        : 'Seen'
      : status === 'delivered'
      ? msg.totalRecipients > 1
        ? `Delivered to ${msg.deliveredCount}/${msg.totalRecipients}`
        : 'Delivered'
      : 'Sent';

  if (status === 'seen') {
    return (
      <span title={title} className="inline-flex items-center text-cyan-200">
        <CheckCheck size={14} strokeWidth={2.5} />
      </span>
    );
  }
  if (status === 'delivered') {
    return (
      <span title={title} className="inline-flex items-center text-blue-200/90">
        <CheckCheck size={14} />
      </span>
    );
  }
  return (
    <span title={title} className="inline-flex items-center text-blue-200/80">
      <Check size={13} />
    </span>
  );
}

export default function Messages() {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [activeConv, setActiveConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
  const [isManageGroupOpen, setIsManageGroupOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [messageInfo, setMessageInfo] = useState(null);
  const [infoError, setInfoError] = useState(null);
  const [mobileShowChat, setMobileShowChat] = useState(false);

  const activeConvIdRef = useRef(null);
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    activeConvIdRef.current = activeConv?._id || null;
  }, [activeConv]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const loadInitial = async () => {
    try {
      setLoading(true);
      const [usersRes, convRes] = await Promise.all([
        chatAPI.getUsers(),
        chatAPI.getConversations(),
      ]);
      setUsers(usersRes.data || []);
      const convList = convRes.data || [];
      setConversations(convList);
      if (convList.length > 0 && !activeConvIdRef.current) {
        selectConversation(convList[0]);
      }
      setError(null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load messages');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInitial();
  }, []);

  // Real-time Socket.IO connection scoped strictly to this user's private room
  useEffect(() => {
    const token = localStorage.getItem('authToken');
    if (!token) return;

    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    socket.on('chat:message', (msg) => {
      const isCurrentThread = String(msg.conversationId) === String(activeConvIdRef.current);

      if (isCurrentThread) {
        setMessages((prev) => {
          if (prev.some((m) => m._id === msg._id)) return prev;
          return [...prev, msg];
        });
        if (String(msg.senderId) !== String(user?.id)) {
          chatAPI.markRead(msg.conversationId).then(() => {
            window.dispatchEvent(new Event('chat:unread-refresh'));
          });
        }
      } else {
        window.dispatchEvent(new Event('chat:unread-refresh'));
      }

      setConversations((prev) => {
        const exists = prev.some((c) => c._id === msg.conversationId);
        if (!exists) {
          chatAPI.getConversations().then((res) => setConversations(res.data || []));
          return prev;
        }
        const preview =
          msg.body || (msg.attachment ? `📎 ${msg.attachment.name}` : '');
        return prev
          .map((c) => {
            if (c._id !== msg.conversationId) return c;
            const shouldIncrement =
              !isCurrentThread && String(msg.senderId) !== String(user?.id);
            return {
              ...c,
              lastMessage: preview,
              lastSenderId: msg.senderId,
              lastSenderName: msg.senderName,
              lastMessageAt: msg.createdAt,
              unreadCount: isCurrentThread ? 0 : c.unreadCount + (shouldIncrement ? 1 : 0),
            };
          })
          .sort((a, b) => new Date(b.lastMessageAt) - new Date(a.lastMessageAt));
      });
    });

    socket.on('chat:receipt', ({ conversationId, messageIds, status }) => {
      if (String(conversationId) !== String(activeConvIdRef.current)) return;
      const idSet = new Set((messageIds || []).map(String));
      setMessages((prev) =>
        prev.map((m) => {
          if (!idSet.has(String(m._id))) return m;
          const nextSeenCount =
            status === 'seen' ? Math.min(m.totalRecipients || 1, (m.seenCount || 0) + 1) : m.seenCount;
          const nextDeliveredCount =
            status === 'delivered' || status === 'seen'
              ? Math.min(m.totalRecipients || 1, Math.max(m.deliveredCount || 0, 1))
              : m.deliveredCount;

          let nextStatus = m.receiptStatus;
          if (status === 'seen' && (m.totalRecipients <= 1 || nextSeenCount >= m.totalRecipients)) {
            nextStatus = 'seen';
          } else if (status === 'delivered' && m.receiptStatus === 'sent') {
            nextStatus = 'delivered';
          }

          return {
            ...m,
            seenCount: nextSeenCount,
            deliveredCount: nextDeliveredCount,
            receiptStatus: nextStatus,
          };
        })
      );
    });

    socket.on('chat:group-created', (newGroup) => {
      setConversations((prev) => {
        if (prev.some((c) => c._id === newGroup._id)) return prev;
        return [newGroup, ...prev];
      });
    });

    socket.on('chat:group-updated', (updatedGroup) => {
      setConversations((prev) =>
        prev.map((c) => (c._id === updatedGroup._id ? updatedGroup : c))
      );
      setActiveConv((prev) =>
        prev && prev._id === updatedGroup._id ? updatedGroup : prev
      );
    });

    socket.on('chat:group-removed', ({ conversationId }) => {
      setConversations((prev) => prev.filter((c) => c._id !== conversationId));
      setActiveConv((prev) => (prev && prev._id === conversationId ? null : prev));
    });

    socket.on('chat:presence', ({ userId, online }) => {
      setUsers((prev) =>
        prev.map((u) => (u.userId === String(userId) ? { ...u, online } : u))
      );
      setConversations((prev) =>
        prev.map((c) => ({
          ...c,
          peer:
            c.peer && c.peer.userId === String(userId) ? { ...c.peer, online } : c.peer,
          members: (c.members || []).map((m) =>
            m.userId === String(userId) ? { ...m, online } : m
          ),
        }))
      );
      setActiveConv((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          peer:
            prev.peer && prev.peer.userId === String(userId)
              ? { ...prev.peer, online }
              : prev.peer,
          members: (prev.members || []).map((m) =>
            m.userId === String(userId) ? { ...m, online } : m
          ),
        };
      });
    });

    return () => {
      socket.disconnect();
    };
  }, [user?.id]);

  const selectConversation = async (conv) => {
    try {
      setActiveConv(conv);
      setMobileShowChat(true);
      setLoadingMessages(true);
      const res = await chatAPI.getMessages(conv._id);
      setMessages(res.data || []);
      setConversations((prev) =>
        prev.map((c) => (c._id === conv._id ? { ...c, unreadCount: 0 } : c))
      );
      window.dispatchEvent(new Event('chat:unread-refresh'));
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to open conversation');
    } finally {
      setLoadingMessages(false);
    }
  };

  const handleStartDirectChat = async (targetUser) => {
    try {
      setError(null);
      const res = await chatAPI.openDirect(targetUser.userId);
      const conv = res.data;
      setConversations((prev) => {
        if (prev.some((c) => c._id === conv._id)) return prev;
        return [conv, ...prev];
      });
      await selectConversation(conv);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to start private chat');
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    const text = draft.trim();
    if ((!text && !selectedFile) || !activeConv?._id || sending) return;

    const fileToSend = selectedFile;
    try {
      setSending(true);
      setDraft('');
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';

      const res = await chatAPI.sendMessage(activeConv._id, text, fileToSend);
      const saved = res.data;
      setMessages((prev) => (prev.some((m) => m._id === saved._id) ? prev : [...prev, saved]));
      const preview = saved.body || (saved.attachment ? `📎 ${saved.attachment.name}` : '');
      setConversations((prev) =>
        prev
          .map((c) =>
            c._id === activeConv._id
              ? { ...c, lastMessage: preview, lastMessageAt: saved.createdAt, unreadCount: 0 }
              : c
          )
          .sort((a, b) => new Date(b.lastMessageAt) - new Date(a.lastMessageAt))
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send message');
      setDraft(text);
      setSelectedFile(fileToSend);
    } finally {
      setSending(false);
    }
  };

  const handleDownloadAttachment = async (msg) => {
    try {
      const res = await chatAPI.downloadFile(msg._id);
      const url = URL.createObjectURL(res.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = msg.attachment?.name || 'attachment';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to download file');
    }
  };

  const handleOpenMessageInfo = async (messageId) => {
    setInfoOpen(true);
    setLoadingInfo(true);
    setInfoError(null);
    setMessageInfo(null);
    try {
      const res = await chatAPI.getMessageInfo(messageId);
      setMessageInfo(res.data);
    } catch (err) {
      setInfoError(err.response?.data?.message || 'Failed to load message info');
    } finally {
      setLoadingInfo(false);
    }
  };

  const q = search.trim().toLowerCase();
  const filteredConvs = conversations.filter((c) =>
    [c.name, c.peer?.department, c.peer?.employeeCode].some((v) =>
      String(v || '').toLowerCase().includes(q)
    )
  );
  const existingDirectPeerIds = new Set(
    conversations.filter((c) => c.type === 'direct' && c.peer).map((c) => c.peer.userId)
  );
  const otherPeople = users.filter(
    (u) =>
      !existingDirectPeerIds.has(u.userId) &&
      [u.name, u.department, u.employeeCode, u.email].some((v) =>
        String(v || '').toLowerCase().includes(q)
      )
  );

  return (
    <div className="p-6 h-[calc(100vh-4rem)] flex flex-col">
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2.5">
            <MessageSquare className="text-renvora-blue" size={26} />
            Messages
          </h1>
          <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
            <Lock size={12} /> Private 1-on-1 chats &amp; invite-only groups with file sharing
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsGroupModalOpen(true)}
          className="flex items-center gap-2 bg-renvora-blue hover:bg-renvora-deep text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors shadow-sm self-start sm:self-auto"
        >
          <Plus size={16} />
          New Group
        </button>
      </div>

      {error && (
        <div className="mb-3 flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          <AlertCircle size={16} />
          <span className="flex-1">{error}</span>
          <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700">
            <X size={15} />
          </button>
        </div>
      )}

      <div className="flex-1 min-h-0 bg-white rounded-xl shadow-md border border-gray-200 grid grid-cols-1 md:grid-cols-3 overflow-hidden">
        {/* Left Sidebar */}
        <div
          className={`border-r border-gray-200 flex-col min-h-0 ${
            mobileShowChat && activeConv ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="p-3 border-b border-gray-200">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 text-gray-400" size={16} />
              <input
                type="text"
                placeholder="Search chats or people..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-gray-100">
            {loading ? (
              <div className="p-6 text-center text-sm text-gray-500">Loading chats...</div>
            ) : (
              <>
                {filteredConvs.length > 0 && (
                  <div>
                    <div className="px-3 py-1.5 bg-gray-50 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                      Chats &amp; Groups
                    </div>
                    {filteredConvs.map((conv) => {
                      const isActive = conv._id === activeConv?._id;
                      const isGroup = conv.type === 'group';
                      return (
                        <button
                          key={conv._id}
                          type="button"
                          onClick={() => selectConversation(conv)}
                          className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                            isActive
                              ? 'bg-blue-50/80 border-l-4 border-renvora-blue'
                              : 'hover:bg-gray-50'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="relative shrink-0">
                              {isGroup ? (
                                <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-slate-700 to-renvora-blue flex items-center justify-center text-white text-xs font-bold">
                                  <Users size={16} />
                                </div>
                              ) : (
                                <SquareAvatar
                                  src={conv.peer?.avatarUrl}
                                  name={conv.name}
                                  size="sm"
                                />
                              )}
                              {!isGroup && conv.peer && (
                                <span
                                  className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-white ${
                                    conv.peer.online ? 'bg-green-500' : 'bg-gray-300'
                                  }`}
                                />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="text-sm font-semibold text-gray-800 truncate">
                                  {conv.name}
                                </p>
                                {isGroup && (
                                  <span className="text-[10px] px-1.5 py-0.2 bg-blue-100 text-renvora-blue rounded font-semibold">
                                    {conv.memberCount}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-gray-500 truncate">
                                {conv.lastMessage
                                  ? isGroup && conv.lastSenderName
                                    ? `${conv.lastSenderName}: ${conv.lastMessage}`
                                    : conv.lastMessage
                                  : isGroup
                                  ? `${conv.memberCount} members`
                                  : conv.peer?.department || conv.peer?.role}
                              </p>
                            </div>
                          </div>

                          {conv.unreadCount > 0 && (
                            <span className="px-2 py-0.5 text-[11px] font-bold bg-renvora-blue text-white rounded-full shrink-0">
                              {conv.unreadCount}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {otherPeople.length > 0 && (
                  <div>
                    <div className="px-3 py-1.5 bg-gray-50 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                      Start Direct Chat
                    </div>
                    {otherPeople.map((person) => (
                      <button
                        key={person.userId}
                        type="button"
                        onClick={() => handleStartDirectChat(person)}
                        className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-gray-50 transition-colors"
                      >
                        <div className="relative shrink-0">
                          <SquareAvatar
                            src={person.avatarUrl}
                            name={person.name}
                            size="sm"
                            fallbackClassName="bg-slate-200 text-slate-700"
                          />
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-white ${
                              person.online ? 'bg-green-500' : 'bg-gray-300'
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-gray-800 truncate">{person.name}</p>
                          <p className="text-xs text-gray-500 truncate">
                            {person.role === 'admin' ? 'Admin' : person.department}
                            {person.employeeCode ? ` · ${person.employeeCode}` : ''}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {filteredConvs.length === 0 && otherPeople.length === 0 && (
                  <div className="p-6 text-center text-sm text-gray-500">
                    No active portal users found.
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Right Chat Pane */}
        <div
          className={`md:col-span-2 flex-col min-h-0 bg-renvora-surface/40 ${
            mobileShowChat && activeConv ? 'flex' : 'hidden md:flex'
          }`}
        >
          {activeConv ? (
            <>
              <div className="px-3 sm:px-5 py-3.5 bg-white border-b border-gray-200 flex items-center justify-between gap-2 sm:gap-3">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileShowChat(false)}
                    className="p-1.5 -ml-1 rounded-lg hover:bg-gray-100 text-gray-600 md:hidden shrink-0"
                    aria-label="Back to chats"
                  >
                    <ArrowLeft size={18} />
                  </button>
                  {activeConv.type === 'group' ? (
                    <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-renvora-blue to-renvora-cyan flex items-center justify-center text-white shrink-0">
                      <Users size={16} />
                    </div>
                  ) : (
                    <SquareAvatar
                      src={activeConv.peer?.avatarUrl}
                      name={activeConv.name}
                      size="sm"
                    />
                  )}
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-gray-800 truncate">{activeConv.name}</h2>
                    {activeConv.type === 'group' ? (
                      <p className="text-xs text-gray-500 truncate">
                        {(activeConv.members || []).map((m) => m.name).join(', ')}
                      </p>
                    ) : (
                      <p className="text-xs text-gray-500">
                        {activeConv.peer?.role === 'admin'
                          ? 'Administrator'
                          : activeConv.peer?.department}{' '}
                        ·{' '}
                        <span
                          className={
                            activeConv.peer?.online
                              ? 'text-green-600 font-medium'
                              : 'text-gray-400'
                          }
                        >
                          {activeConv.peer?.online ? 'Online' : 'Offline'}
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                {activeConv.type === 'group' ? (
                  <button
                    type="button"
                    onClick={() => setIsManageGroupOpen(true)}
                    className="flex items-center gap-1.5 text-xs font-medium text-renvora-blue bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition-colors shrink-0"
                  >
                    <Settings2 size={14} />
                    {activeConv.myIsAdmin ? 'Manage Group' : `Members (${activeConv.memberCount})`}
                  </button>
                ) : (
                  <span className="text-[11px] text-gray-500 bg-gray-100 px-2.5 py-1 rounded-full flex items-center gap-1 shrink-0">
                    <Lock size={11} /> Private 1-on-1
                  </span>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                {loadingMessages ? (
                  <div className="text-center text-sm text-gray-500 py-8">Loading messages...</div>
                ) : messages.length > 0 ? (
                  messages.map((m) => {
                    const isMine = String(m.senderId) === String(user?.id);
                    return (
                      <div
                        key={m._id}
                        className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[78%] rounded-2xl px-4 py-2.5 shadow-sm ${
                            isMine
                              ? 'bg-renvora-blue text-white rounded-br-sm'
                              : 'bg-white border border-gray-200 text-gray-800 rounded-bl-sm'
                          }`}
                        >
                          {!isMine && activeConv.type === 'group' && (
                            <p className="text-[11px] font-bold text-renvora-blue mb-1">
                              {m.senderName}
                            </p>
                          )}

                          {m.attachment && (
                            <div className="mb-1.5 space-y-1.5">
                              {m.attachment.isImage && (
                                <AuthenticatedImage messageId={m._id} alt={m.attachment.name} />
                              )}
                              <div
                                className={`flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-xs ${
                                  isMine ? 'bg-white/15 text-white' : 'bg-gray-100 text-gray-800'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <FileText size={15} className="shrink-0" />
                                  <div className="min-w-0">
                                    <p className="font-medium truncate">{m.attachment.name}</p>
                                    <p className="text-[10px] opacity-75">
                                      {formatBytes(m.attachment.size)}
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadAttachment(m)}
                                  className={`p-1.5 rounded-md transition-colors shrink-0 ${
                                    isMine
                                      ? 'hover:bg-white/20 text-white'
                                      : 'hover:bg-gray-200 text-renvora-blue'
                                  }`}
                                  title="Download file"
                                >
                                  <Download size={15} />
                                </button>
                              </div>
                            </div>
                          )}

                          {m.body && (
                            <p className="text-sm whitespace-pre-wrap break-words">{m.body}</p>
                          )}

                          <div
                            className={`flex items-center justify-end gap-1.5 mt-1 text-[10px] ${
                              isMine ? 'text-blue-100' : 'text-gray-400'
                            }`}
                          >
                            <span>{m.istTime}</span>
                            {isMine && <ReceiptTicks msg={m} />}
                            <button
                              type="button"
                              onClick={() => handleOpenMessageInfo(m._id)}
                              className={`p-0.5 rounded-full transition-colors ${
                                isMine
                                  ? 'text-blue-100/80 hover:text-white hover:bg-white/15'
                                  : 'text-gray-400 hover:text-renvora-blue hover:bg-gray-100'
                              }`}
                              title="Message info (sent, delivered & read times)"
                            >
                              <Info size={12} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="text-center text-sm text-gray-500 py-12">
                    No messages yet. Say hello to {activeConv.name}.
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Selected Attachment Preview */}
              {selectedFile && (
                <div className="px-4 py-2 bg-blue-50 border-t border-blue-100 flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-renvora-navy font-medium truncate">
                    <Paperclip size={14} className="text-renvora-blue" />
                    {selectedFile.name} ({formatBytes(selectedFile.size)})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="text-gray-500 hover:text-red-600 p-1"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              <form onSubmit={handleSend} className="p-2.5 sm:p-4 bg-white border-t border-gray-200 flex items-center gap-2 sm:gap-2.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="p-2.5 border border-gray-300 hover:bg-gray-100 text-gray-600 rounded-xl transition-colors shrink-0"
                  title="Attach file (max 15 MB)"
                >
                  <Paperclip size={18} />
                </button>
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={`Message ${activeConv.name}...`}
                  className="min-w-0 flex-1 px-3 sm:px-4 py-2.5 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-renvora-blue text-sm"
                />
                <button
                  type="submit"
                  disabled={sending || (!draft.trim() && !selectedFile)}
                  className="flex items-center gap-2 bg-renvora-blue hover:bg-renvora-deep disabled:opacity-50 text-white font-medium px-3.5 sm:px-5 py-2.5 rounded-xl transition-colors shrink-0"
                >
                  <Send size={16} />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-gray-500 p-8 text-center">
              <MessageSquare size={42} className="text-gray-300 mb-3" />
              <p className="font-semibold text-gray-700">Select a colleague or create a group</p>
              <p className="text-xs text-gray-500 mt-1">
                Messages and files are strictly private to the conversation members.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* New Group Modal */}
      <Modal
        isOpen={isGroupModalOpen}
        onClose={() => setIsGroupModalOpen(false)}
        title="Create Private Group"
      >
        <GroupForm
          users={users}
          onClose={() => setIsGroupModalOpen(false)}
          onSuccess={(createdGroup) => {
            setConversations((prev) => [createdGroup, ...prev]);
            setIsGroupModalOpen(false);
            selectConversation(createdGroup);
          }}
        />
      </Modal>

      {/* Manage / View Group Members Modal */}
      <Modal
        isOpen={isManageGroupOpen && Boolean(activeConv)}
        onClose={() => setIsManageGroupOpen(false)}
        title={activeConv?.myIsAdmin ? 'Manage Group' : 'Group Members'}
      >
        {activeConv && (
          <GroupForm
            group={activeConv}
            users={users}
            readOnly={!activeConv.myIsAdmin}
            onClose={() => setIsManageGroupOpen(false)}
            onSuccess={(updatedGroup) => {
              setConversations((prev) =>
                prev.map((c) => (c._id === updatedGroup._id ? updatedGroup : c))
              );
              setActiveConv(updatedGroup);
              setIsManageGroupOpen(false);
            }}
          />
        )}
      </Modal>

      {/* WhatsApp-style Message Info Modal */}
      <Modal
        isOpen={infoOpen}
        onClose={() => {
          setInfoOpen(false);
          setMessageInfo(null);
          setInfoError(null);
        }}
        title="Message Info"
      >
        <MessageInfoContent loading={loadingInfo} error={infoError} info={messageInfo} />
      </Modal>
    </div>
  );
}

function ReceiptSection({ title, icon, items, emptyText, timeField }) {
  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden">
      <div className="px-3.5 py-2 bg-gray-50 border-b border-gray-200 flex items-center justify-between text-xs font-semibold text-gray-700">
        <span className="inline-flex items-center gap-1.5">
          {icon}
          {title}
        </span>
        <span className="text-gray-500">{items.length}</span>
      </div>
      {items.length > 0 ? (
        <div className="divide-y divide-gray-100 max-h-40 overflow-y-auto">
          {items.map((item) => (
            <div key={item.userId} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-sm">
              <div className="flex items-center gap-2.5 min-w-0">
                <SquareAvatar src={item.avatarUrl} name={item.name} size="xs" />
                <div className="min-w-0">
                  <p className="font-medium text-gray-800 truncate">{item.name}</p>
                  <p className="text-[11px] text-gray-500 truncate">
                    {item.role === 'admin' ? 'Admin' : item.department || 'Employee'}
                    {item.employeeCode ? ` · ${item.employeeCode}` : ''}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="text-[11px] font-medium text-gray-700">
                  {timeField ? item[timeField] || '—' : 'Sent'}
                </p>
                {timeField === 'seenIst' && item.deliveredIst && (
                  <p className="text-[10px] text-gray-400">Delivered {item.deliveredIst}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="px-3.5 py-2.5 text-xs text-gray-400">{emptyText}</p>
      )}
    </div>
  );
}

function MessageInfoContent({ loading, error, info }) {
  if (loading) {
    return <div className="py-8 text-center text-sm text-gray-500">Loading message receipts...</div>;
  }
  if (error) {
    return (
      <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
        {error}
      </div>
    );
  }
  if (!info) return null;

  const previewText =
    info.message?.body || (info.message?.attachmentName ? `📎 ${info.message.attachmentName}` : '');

  return (
    <div className="space-y-4">
      <div className="p-3.5 rounded-xl bg-renvora-surface border border-blue-100 space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-renvora-navy">
            Sent by {info.sender?.name}
            {info.sender?.employeeCode ? ` (${info.sender.employeeCode})` : ''}
          </span>
          <span className="text-gray-500 shrink-0">{info.sender?.sentIst}</span>
        </div>
        {previewText && (
          <p className="text-sm text-gray-700 whitespace-pre-wrap break-words line-clamp-3">
            {previewText}
          </p>
        )}
      </div>

      <ReceiptSection
        title="Read by"
        icon={<CheckCheck size={14} className="text-sky-500" />}
        items={info.readBy || []}
        emptyText="Not read by anyone yet"
        timeField="seenIst"
      />

      <ReceiptSection
        title="Delivered to"
        icon={<CheckCheck size={14} className="text-gray-400" />}
        items={info.deliveredTo || []}
        emptyText="No pending unread deliveries"
        timeField="deliveredIst"
      />

      {(info.pending || []).length > 0 && (
        <ReceiptSection
          title="Sent (Waiting for delivery)"
          icon={<Check size={14} className="text-gray-400" />}
          items={info.pending}
          emptyText="Delivered to everyone"
          timeField={null}
        />
      )}
    </div>
  );
}

function GroupForm({ group, users, readOnly = false, onClose, onSuccess }) {
  const { user } = useAuth();
  const [name, setName] = useState(group?.name || '');
  const [selectedIds, setSelectedIds] = useState(
    () =>
      (group?.members || [])
        .map((m) => m.userId)
        .filter((id) => String(id) !== String(user?.id))
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const toggleMember = (uid) => {
    if (readOnly) return;
    setSelectedIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (readOnly) return;
    if (!name.trim()) {
      setError('Group name is required.');
      return;
    }
    if (!selectedIds.length) {
      setError('Select at least one group member.');
      return;
    }

    try {
      setSaving(true);
      setError('');
      const res = group
        ? await chatAPI.updateGroupMembers(group._id, {
            name: name.trim(),
            memberUserIds: selectedIds,
          })
        : await chatAPI.createGroup({
            name: name.trim(),
            memberUserIds: selectedIds,
          });
      onSuccess(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save group');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          {error}
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Group Name</label>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={readOnly}
          placeholder="e.g., Engineering Team"
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue disabled:bg-gray-100"
          required
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          {readOnly ? 'Members' : `Select Members (${selectedIds.length} selected)`}
        </label>
        <div className="max-h-56 overflow-y-auto border border-gray-200 rounded-lg divide-y divide-gray-100">
          {readOnly
            ? (group?.members || []).map((m) => (
                <div key={m.userId} className="px-3 py-2 text-sm flex items-center justify-between">
                  <div>
                    <span className="font-medium text-gray-800">{m.name}</span>
                    <span className="text-xs text-gray-500 ml-2">{m.department}</span>
                  </div>
                  {m.isAdmin && (
                    <span className="text-[10px] font-semibold bg-blue-100 text-renvora-blue px-2 py-0.5 rounded-full">
                      Group Admin
                    </span>
                  )}
                </div>
              ))
            : users.map((u) => (
                <label
                  key={u.userId}
                  className="flex items-center justify-between px-3 py-2 text-sm hover:bg-gray-50 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(u.userId)}
                      onChange={() => toggleMember(u.userId)}
                      className="w-4 h-4 text-renvora-blue rounded"
                    />
                    <span className="font-medium text-gray-800">{u.name}</span>
                    <span className="text-xs text-gray-500">
                      {u.role === 'admin' ? 'Admin' : u.department}
                    </span>
                  </div>
                </label>
              ))}
        </div>
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50"
        >
          {readOnly ? 'Close' : 'Cancel'}
        </button>
        {!readOnly && (
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 bg-renvora-blue hover:bg-renvora-deep disabled:opacity-50 text-white font-medium rounded-lg"
          >
            {saving ? 'Saving...' : group ? 'Save Group' : 'Create Group'}
          </button>
        )}
      </div>
    </form>
  );
}
