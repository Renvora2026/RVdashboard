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
  Bold,
  Italic,
  Strikethrough,
  Code,
  List,
  ListOrdered,
  Quote,
  Eye,
  Pencil,
  Trash2,
  Ban,
  Volume2,
  VolumeX,
} from 'lucide-react';
import Modal from '../components/Modal';
import SquareAvatar from '../components/SquareAvatar';
import GroupInfoPanel from '../components/GroupInfoPanel';
import { chatAPI, SOCKET_URL } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  isSoundEnabled,
  setSoundEnabled,
  unlockNotificationSound,
  playNotificationBeep,
  playChatMessageBeep,
} from '../utils/notificationSound';

const formatBytes = (bytes) => {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const INDIA_TIMEZONE = 'Asia/Kolkata';

const getIstDateKey = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: INDIA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
};

const dateKeyToDayNumber = (dateKey) => {
  const [y, m, d] = dateKey.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
};

const formatTime24h = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: INDIA_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
};

const formatFullIstDateTime24h = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const datePart = new Intl.DateTimeFormat('en-IN', {
    timeZone: INDIA_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
  return `${datePart}, ${formatTime24h(date)} IST`;
};

const formatDateDivider = (value) => {
  const key = getIstDateKey(value);
  if (!key) return '';
  const todayKey = getIstDateKey(new Date());
  const diffDays = dateKeyToDayNumber(todayKey) - dateKeyToDayNumber(key);

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays >= 2 && diffDays <= 6) {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: INDIA_TIMEZONE,
      weekday: 'long',
    }).format(new Date(value));
  }

  return new Intl.DateTimeFormat('en-IN', {
    timeZone: INDIA_TIMEZONE,
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  }).format(new Date(value));
};

const formatConversationTimestamp = (value) => {
  const key = getIstDateKey(value);
  if (!key) return '';
  const todayKey = getIstDateKey(new Date());
  const diffDays = dateKeyToDayNumber(todayKey) - dateKeyToDayNumber(key);

  if (diffDays === 0) return formatTime24h(value);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays >= 2 && diffDays <= 6) {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: INDIA_TIMEZONE,
      weekday: 'long',
    }).format(new Date(value));
  }

  return new Intl.DateTimeFormat('en-IN', {
    timeZone: INDIA_TIMEZONE,
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  }).format(new Date(value));
};

const INLINE_TOKEN_SOURCE =
  '(`[^`\\n]+`|\\*\\*[^*\\n]+\\*\\*|~~[^~\\n]+~~|(?<!\\*)\\*[^*\\n]+\\*(?!\\*)|(?<!\\w)_[^_\\n]+_(?!\\w)|https?:\\/\\/[^\\s<>"]+|www\\.[^\\s<>"]+)';

const splitTrailingPunctuation = (url) => {
  let clean = url;
  let trailing = '';

  while (clean.length > 0) {
    const last = clean[clean.length - 1];
    if (/[.,!?;:'"]/.test(last)) {
      trailing = last + trailing;
      clean = clean.slice(0, -1);
    } else if (last === ')') {
      const openCount = (clean.match(/\(/g) || []).length;
      const closeCount = (clean.match(/\)/g) || []).length;
      if (closeCount > openCount) {
        trailing = last + trailing;
        clean = clean.slice(0, -1);
      } else {
        break;
      }
    } else {
      break;
    }
  }

  return { clean, trailing };
};

const renderInlineFormatted = (text, isMine, keyPrefix = 'in', depth = 0) => {
  if (!text) return text;
  if (depth > 4) return text;

  const pattern = new RegExp(INLINE_TOKEN_SOURCE, 'gi');
  const parts = [];
  let lastIndex = 0;

  let match;
  while ((match = pattern.exec(text)) !== null) {
    if (match[0].length === 0) {
      pattern.lastIndex += 1;
      continue;
    }
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const key = `${keyPrefix}-${match.index}`;

    if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={key}
          className={`px-1.5 py-0.5 rounded text-[12px] font-mono ${
            isMine ? 'bg-white/20 text-white' : 'bg-gray-100 text-slate-800 border border-gray-200'
          }`}
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={key} className="font-semibold">
          {renderInlineFormatted(token.slice(2, -2), isMine, `${key}-b`, depth + 1)}
        </strong>
      );
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      parts.push(
        <del key={key} className="line-through opacity-85">
          {renderInlineFormatted(token.slice(2, -2), isMine, `${key}-s`, depth + 1)}
        </del>
      );
    } else if (
      (token.startsWith('*') && token.endsWith('*')) ||
      (token.startsWith('_') && token.endsWith('_'))
    ) {
      parts.push(
        <em key={key} className="italic">
          {renderInlineFormatted(token.slice(1, -1), isMine, `${key}-i`, depth + 1)}
        </em>
      );
    } else {
      const { clean, trailing } = splitTrailingPunctuation(token);
      const href = /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;

      if (/^https?:\/\//i.test(href) && clean.length > 0) {
        parts.push(
          <a
            key={key}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className={`underline break-all transition-colors ${
              isMine
                ? 'text-white decoration-white/80 hover:text-blue-100'
                : 'text-renvora-blue decoration-renvora-blue/60 hover:text-renvora-deep'
            }`}
          >
            {clean}
          </a>
        );
        if (trailing) parts.push(trailing);
      } else {
        parts.push(token);
      }
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts.length ? parts : text;
};

const renderMessageBody = (text, isMine) => {
  if (!text) return null;
  const normalized = String(text).replace(/\r\n/g, '\n');
  const codeBlockRegex = /```([\w+-]*)\n?([\s\S]*?)```/g;

  const segments = [];
  let lastIndex = 0;
  let match;
  while ((match = codeBlockRegex.exec(normalized)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', content: normalized.slice(lastIndex, match.index) });
    }
    segments.push({ type: 'code', lang: match[1] || '', content: match[2].replace(/\n$/, '') });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < normalized.length) {
    segments.push({ type: 'text', content: normalized.slice(lastIndex) });
  }

  const elements = [];
  let blockKey = 0;

  for (const seg of segments) {
    if (seg.type === 'code') {
      elements.push(
        <pre
          key={`code-${blockKey++}`}
          className={`my-1.5 px-3 py-2 rounded-lg text-xs font-mono overflow-x-auto leading-relaxed ${
            isMine
              ? 'bg-black/25 text-blue-50'
              : 'bg-slate-900 text-slate-100 border border-slate-700'
          }`}
        >
          <code>{seg.content}</code>
        </pre>
      );
      continue;
    }

    const lines = seg.content.split('\n');
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];

      if (!line.trim()) {
        i += 1;
        continue;
      }

      // Bullet list block (- item, * item, • item)
      if (/^\s*[-*•]\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*[-*•]\s+/, ''));
          i += 1;
        }
        elements.push(
          <ul key={`ul-${blockKey++}`} className="list-disc pl-5 my-1 space-y-0.5 leading-relaxed">
            {items.map((item, idx) => (
              <li key={idx}>{renderInlineFormatted(item, isMine, `ul-${blockKey}-${idx}`)}</li>
            ))}
          </ul>
        );
        continue;
      }

      // Numbered list block (1. item)
      if (/^\s*\d+[.)]\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*\d+[.)]\s+/, ''));
          i += 1;
        }
        elements.push(
          <ol key={`ol-${blockKey++}`} className="list-decimal pl-5 my-1 space-y-0.5 leading-relaxed">
            {items.map((item, idx) => (
              <li key={idx}>{renderInlineFormatted(item, isMine, `ol-${blockKey}-${idx}`)}</li>
            ))}
          </ol>
        );
        continue;
      }

      // Blockquote (> quote)
      if (/^\s*>\s?/.test(line)) {
        const quotes = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
          quotes.push(lines[i].replace(/^\s*>\s?/, ''));
          i += 1;
        }
        elements.push(
          <blockquote
            key={`bq-${blockKey++}`}
            className={`my-1 pl-3 border-l-2 italic leading-relaxed ${
              isMine ? 'border-white/70 text-blue-50' : 'border-renvora-blue/60 text-gray-600'
            }`}
          >
            {quotes.map((q, idx) => (
              <div key={idx}>{renderInlineFormatted(q, isMine, `bq-${blockKey}-${idx}`)}</div>
            ))}
          </blockquote>
        );
        continue;
      }

      // Regular paragraph lines (preserve single line breaks)
      const paraLines = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^\s*[-*•]\s+/.test(lines[i]) &&
        !/^\s*\d+[.)]\s+/.test(lines[i]) &&
        !/^\s*>\s?/.test(lines[i])
      ) {
        paraLines.push(lines[i]);
        i += 1;
      }
      elements.push(
        <p key={`p-${blockKey++}`} className="leading-relaxed break-words">
          {paraLines.map((pLine, idx) => (
            <React.Fragment key={idx}>
              {idx > 0 && <br />}
              {renderInlineFormatted(pLine, isMine, `p-${blockKey}-${idx}`)}
            </React.Fragment>
          ))}
        </p>
      );
    }
  }

  return <div className="space-y-1 text-sm">{elements}</div>;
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
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [editingBody, setEditingBody] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());

  useEffect(() => {
    unlockNotificationSound();
    const handleSoundSync = (e) => setSoundOn(Boolean(e.detail));
    window.addEventListener('renvora:sound-changed', handleSoundSync);
    return () => window.removeEventListener('renvora:sound-changed', handleSoundSync);
  }, []);

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
    if (next) {
      playNotificationBeep('message', { force: true });
    }
  };

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const canEditMessage = (msg, isMine) => {
    if (!isMine || msg?.isDeleted || !msg?.body) return false;
    const deadline = msg.canEditUntilMs
      ? Number(msg.canEditUntilMs)
      : new Date(msg.createdAt).getTime() + 15 * 60 * 1000;
    return Number.isFinite(deadline) && nowTick <= deadline;
  };

  const getEditMinutesLeft = (msg) => {
    const deadline = msg.canEditUntilMs
      ? Number(msg.canEditUntilMs)
      : new Date(msg.createdAt).getTime() + 15 * 60 * 1000;
    return Math.max(1, Math.ceil((deadline - Date.now()) / 60000));
  };

  const handleStartEdit = (msg) => {
    setEditingMessageId(msg._id);
    setEditingBody(msg.body || '');
  };

  const handleCancelEdit = () => {
    setEditingMessageId(null);
    setEditingBody('');
  };

  const handleSaveEdit = async (msg) => {
    const trimmed = editingBody.trim();
    if (!trimmed) {
      setError('Message text cannot be empty');
      return;
    }
    if (trimmed === msg.body) {
      handleCancelEdit();
      return;
    }
    try {
      setSavingEdit(true);
      setError(null);
      const res = await chatAPI.editMessage(msg._id, trimmed);
      const updated = res.data;
      setMessages((prev) => prev.map((item) => (item._id === updated._id ? updated : item)));
      setConversations((prev) =>
        prev.map((c) => {
          if (c._id !== updated.conversationId) return c;
          const isLatest =
            messages.length > 0 && messages[messages.length - 1]?._id === updated._id;
          return isLatest ? { ...c, lastMessage: updated.body } : c;
        })
      );
      handleCancelEdit();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to edit message');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteMessage = async (msg) => {
    if (!window.confirm('Delete this message for everyone?')) return;
    try {
      setError(null);
      const res = await chatAPI.deleteMessage(msg._id);
      const updated = res.data;
      setMessages((prev) => prev.map((item) => (item._id === updated._id ? updated : item)));
      setConversations((prev) =>
        prev.map((c) => {
          if (c._id !== updated.conversationId) return c;
          const isLatest =
            messages.length > 0 && messages[messages.length - 1]?._id === updated._id;
          return isLatest ? { ...c, lastMessage: 'This message was deleted' } : c;
        })
      );
      if (editingMessageId === msg._id) handleCancelEdit();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete message');
    }
  };

  const activeConvIdRef = useRef(null);
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);

  const resizeComposer = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  };

  useEffect(() => {
    resizeComposer();
  }, [draft]);

  const applyFormat = (type) => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? draft.length;
    const end = el.selectionEnd ?? draft.length;
    const selected = draft.slice(start, end);
    let replacement = selected;
    let cursorStart = start;
    let cursorEnd = end;

    if (type === 'bold') {
      replacement = `**${selected || 'bold text'}**`;
      cursorStart = start + 2;
      cursorEnd = start + replacement.length - 2;
    } else if (type === 'italic') {
      replacement = `*${selected || 'italic text'}*`;
      cursorStart = start + 1;
      cursorEnd = start + replacement.length - 1;
    } else if (type === 'strike') {
      replacement = `~~${selected || 'text'}~~`;
      cursorStart = start + 2;
      cursorEnd = start + replacement.length - 2;
    } else if (type === 'code') {
      if (selected.includes('\n')) {
        replacement = `\`\`\`\n${selected}\n\`\`\``;
        cursorStart = start + 4;
        cursorEnd = start + replacement.length - 4;
      } else {
        replacement = `\`${selected || 'code'}\``;
        cursorStart = start + 1;
        cursorEnd = start + replacement.length - 1;
      }
    } else if (type === 'ul') {
      const lines = (selected || 'Item').split('\n');
      replacement = lines.map((l) => `- ${l.replace(/^\s*[-*•]\s+/, '')}`).join('\n');
      const prefix = start > 0 && draft[start - 1] !== '\n' ? '\n' : '';
      replacement = `${prefix}${replacement}`;
      cursorStart = start + replacement.length;
      cursorEnd = cursorStart;
    } else if (type === 'ol') {
      const lines = (selected || 'Item').split('\n');
      replacement = lines.map((l, i) => `${i + 1}. ${l.replace(/^\s*\d+[.)]\s+/, '')}`).join('\n');
      const prefix = start > 0 && draft[start - 1] !== '\n' ? '\n' : '';
      replacement = `${prefix}${replacement}`;
      cursorStart = start + replacement.length;
      cursorEnd = cursorStart;
    } else if (type === 'quote') {
      const lines = (selected || 'Quote').split('\n');
      replacement = lines.map((l) => `> ${l.replace(/^\s*>\s?/, '')}`).join('\n');
      const prefix = start > 0 && draft[start - 1] !== '\n' ? '\n' : '';
      replacement = `${prefix}${replacement}`;
      cursorStart = start + replacement.length;
      cursorEnd = cursorStart;
    }

    const nextValue = draft.slice(0, start) + replacement + draft.slice(end);
    setDraft(nextValue);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(cursorStart, cursorEnd);
    });
  };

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
      const isFromOther = String(msg.senderId) !== String(user?.id);

      if (isFromOther) {
        playChatMessageBeep(msg);
      }

      if (isCurrentThread) {
        setMessages((prev) => {
          if (prev.some((m) => m._id === msg._id)) return prev;
          return [...prev, msg];
        });
        if (isFromOther) {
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

    socket.on('chat:message-edited', (updated) => {
      if (String(updated.conversationId) === String(activeConvIdRef.current)) {
        setMessages((prev) => prev.map((m) => (m._id === updated._id ? updated : m)));
      }
      if (updated.isLatest) {
        setConversations((prev) =>
          prev.map((c) =>
            c._id === updated.conversationId ? { ...c, lastMessage: updated.body } : c
          )
        );
      }
    });

    socket.on('chat:message-deleted', (updated) => {
      if (String(updated.conversationId) === String(activeConvIdRef.current)) {
        setMessages((prev) => prev.map((m) => (m._id === updated._id ? updated : m)));
        setEditingMessageId((prevId) => (prevId === updated._id ? null : prevId));
      }
      if (updated.isLatest) {
        setConversations((prev) =>
          prev.map((c) =>
            c._id === updated.conversationId
              ? { ...c, lastMessage: 'This message was deleted' }
              : c
          )
        );
      }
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
      activeConvIdRef.current = conv._id;
      setActiveConv(conv);
      setIsManageGroupOpen(false);
      setMobileShowChat(true);
      setMessages([]);
      setLoadingMessages(true);
      const res = await chatAPI.getMessages(conv._id);
      if (String(activeConvIdRef.current) !== String(conv._id)) return;
      setMessages(res.data || []);
      setConversations((prev) =>
        prev.map((c) => (c._id === conv._id ? { ...c, unreadCount: 0 } : c))
      );
      window.dispatchEvent(new Event('chat:unread-refresh'));
    } catch (err) {
      if (String(activeConvIdRef.current) === String(conv._id)) {
        setError(err.response?.data?.message || 'Failed to open conversation');
      }
    } finally {
      if (String(activeConvIdRef.current) === String(conv._id)) {
        setLoadingMessages(false);
      }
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

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleToggleSound}
            className={`flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg border transition-colors ${
              soundOn
                ? 'bg-white border-gray-200 text-renvora-blue hover:bg-blue-50'
                : 'bg-gray-50 border-gray-200 text-gray-500 hover:bg-gray-100'
            }`}
            title={soundOn ? 'Chat sound ON (click to mute)' : 'Chat sound muted (click to turn ON)'}
          >
            {soundOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
            <span className="hidden sm:inline">{soundOn ? 'Sound On' : 'Muted'}</span>
          </button>
          <button
            type="button"
            onClick={() => setIsGroupModalOpen(true)}
            className="flex items-center gap-2 bg-renvora-blue hover:bg-renvora-deep text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors shadow-sm"
          >
            <Plus size={16} />
            New Group
          </button>
        </div>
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
                          <div className="flex items-center gap-3 min-w-0 flex-1">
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
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <p className="text-sm font-semibold text-gray-800 truncate">
                                    {conv.name}
                                  </p>
                                  {isGroup && (
                                    <span className="text-[10px] px-1.5 py-0.2 bg-blue-100 text-renvora-blue rounded font-semibold shrink-0">
                                      {conv.memberCount}
                                    </span>
                                  )}
                                </div>
                                {conv.lastMessageAt && (
                                  <span
                                    className={`text-[10px] shrink-0 ${
                                      conv.unreadCount > 0
                                        ? 'text-renvora-blue font-semibold'
                                        : 'text-gray-400'
                                    }`}
                                    title={formatFullIstDateTime24h(conv.lastMessageAt)}
                                  >
                                    {formatConversationTimestamp(conv.lastMessageAt)}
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
          className={`md:col-span-2 flex-col min-h-0 bg-renvora-surface/40 relative overflow-hidden ${
            mobileShowChat && activeConv ? 'flex' : 'hidden md:flex'
          }`}
        >
          {activeConv ? (
            <div className="flex flex-1 min-h-0 relative">
              <div className="flex flex-col flex-1 min-w-0 min-h-0">
              <div className="px-3 sm:px-5 py-3.5 bg-white border-b border-gray-200 flex items-center justify-between gap-2 sm:gap-3">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => setMobileShowChat(false)}
                    className="p-1.5 -ml-1 rounded-lg hover:bg-gray-100 text-gray-600 md:hidden shrink-0"
                    aria-label="Back to chats"
                  >
                    <ArrowLeft size={18} />
                  </button>
                  {activeConv.type === 'group' ? (
                    <button
                      type="button"
                      onClick={() => setIsManageGroupOpen((prev) => !prev)}
                      className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 text-left rounded-lg hover:bg-gray-50 p-1 -m-1 transition-colors"
                      title="Click for group info"
                    >
                      <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-renvora-blue to-renvora-cyan flex items-center justify-center text-white shrink-0">
                        <Users size={16} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h2 className="text-sm font-bold text-gray-800 truncate">
                          {activeConv.name}
                        </h2>
                        <p className="text-xs text-gray-500 truncate">
                          {(activeConv.members || [])
                            .map((m) => (String(m.userId) === String(user?.id) ? 'You' : m.name))
                            .join(', ')}
                        </p>
                      </div>
                    </button>
                  ) : (
                    <>
                      <SquareAvatar
                        src={activeConv.peer?.avatarUrl}
                        name={activeConv.name}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <h2 className="text-sm font-bold text-gray-800 truncate">
                          {activeConv.name}
                        </h2>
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
                      </div>
                    </>
                  )}
                </div>

                {activeConv.type === 'group' ? (
                  <button
                    type="button"
                    onClick={() => setIsManageGroupOpen((prev) => !prev)}
                    className={`p-2 rounded-lg transition-colors shrink-0 ${
                      isManageGroupOpen
                        ? 'bg-renvora-blue text-white'
                        : 'text-gray-500 hover:text-renvora-blue hover:bg-blue-50'
                    }`}
                    title="Group info"
                  >
                    <Info size={18} />
                  </button>
                ) : (
                  <span className="text-[11px] text-gray-500 bg-gray-100 px-2.5 py-1 rounded-full flex items-center gap-1 shrink-0">
                    <Lock size={11} /> Private 1-on-1
                  </span>
                )}
              </div>

              <div className="flex-1 overflow-y-auto px-3 sm:px-5 py-4">
                {loadingMessages ? (
                  <div className="text-center text-sm text-gray-500 py-8">Loading messages...</div>
                ) : messages.length > 0 ? (
                  messages.map((m, idx) => {
                    const isMine = String(m.senderId) === String(user?.id);
                    const prev = idx > 0 ? messages[idx - 1] : null;
                    const dateKey = getIstDateKey(m.createdAt);
                    const prevDateKey = prev ? getIstDateKey(prev.createdAt) : '';
                    const showDateDivider = dateKey && dateKey !== prevDateKey;
                    const isGrouped =
                      !showDateDivider &&
                      prev &&
                      String(prev.senderId) === String(m.senderId);
                    const senderAvatar =
                      activeConv.type === 'group' && !isMine
                        ? activeConv.members?.find((mem) => String(mem.userId) === String(m.senderId))
                            ?.avatarUrl
                        : '';

                    return (
                      <React.Fragment key={m._id}>
                        {showDateDivider && (
                          <div className="flex justify-center my-4 first:mt-0">
                            <span className="px-3 py-1 rounded-full bg-white border border-gray-200 text-[11px] font-semibold text-gray-500 shadow-sm">
                              {formatDateDivider(m.createdAt)}
                            </span>
                          </div>
                        )}
                        <div
                          className={`flex items-end gap-2 ${
                            isMine ? 'justify-end' : 'justify-start'
                          } ${isGrouped ? 'mt-1' : 'mt-3 first:mt-0'}`}
                        >
                          {!isMine && activeConv.type === 'group' && (
                            <div className="w-7 shrink-0">
                              {!isGrouped && (
                                <SquareAvatar src={senderAvatar} name={m.senderName} size="xs" />
                              )}
                            </div>
                          )}

                          <div
                            className={`group max-w-[82%] sm:max-w-[74%] rounded-2xl px-4 py-2.5 shadow-sm ${
                              m.isDeleted
                                ? 'bg-gray-100 border border-gray-200 text-gray-500 rounded-br-sm'
                                : isMine
                                ? `bg-renvora-blue text-white ${isGrouped ? 'rounded-tr-md' : ''} rounded-br-sm`
                                : `bg-white border border-gray-200 text-gray-800 ${
                                    isGrouped ? 'rounded-tl-md' : ''
                                  } rounded-bl-sm`
                            }`}
                          >
                            {!isMine && activeConv.type === 'group' && !isGrouped && (
                              <p className="text-[11px] font-bold text-renvora-blue mb-1">
                                {m.senderName}
                              </p>
                            )}

                            {m.isDeleted ? (
                              <p className="flex items-center gap-1.5 text-xs italic text-gray-500">
                                <Ban size={13} className="shrink-0" />
                                {String(m.deletedBy) === String(user?.id)
                                  ? 'You deleted this message'
                                  : m.deletedByRole === 'admin'
                                  ? 'This message was deleted by an admin'
                                  : 'This message was deleted'}
                              </p>
                            ) : editingMessageId === m._id ? (
                              <div className="space-y-2 min-w-[220px]">
                                <textarea
                                  rows={2}
                                  value={editingBody}
                                  onChange={(e) => setEditingBody(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.shiftKey) {
                                      e.preventDefault();
                                      handleSaveEdit(m);
                                    }
                                    if (e.key === 'Escape') {
                                      handleCancelEdit();
                                    }
                                  }}
                                  autoFocus
                                  className="w-full px-2.5 py-1.5 text-sm rounded-lg text-gray-800 bg-white border border-blue-200 focus:outline-none focus:ring-2 focus:ring-renvora-cyan resize-none"
                                />
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className={isMine ? 'text-blue-100' : 'text-gray-400'}>
                                    {getEditMinutesLeft(m)} min left to edit
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={handleCancelEdit}
                                      className="px-2 py-0.5 rounded bg-white/20 hover:bg-white/30 text-white font-medium"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      disabled={savingEdit || !editingBody.trim()}
                                      onClick={() => handleSaveEdit(m)}
                                      className="px-2.5 py-0.5 rounded bg-white text-renvora-blue hover:bg-blue-50 font-semibold disabled:opacity-50"
                                    >
                                      {savingEdit ? 'Saving...' : 'Save'}
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <>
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

                                {m.body && renderMessageBody(m.body, isMine)}
                              </>
                            )}

                            <div
                              className={`flex items-center justify-end gap-1.5 mt-1 text-[10px] ${
                                m.isDeleted
                                  ? 'text-gray-400'
                                  : isMine
                                  ? 'text-blue-100'
                                  : 'text-gray-400'
                              }`}
                            >
                              {!m.isDeleted && m.editedAt && (
                                <span
                                  className="italic opacity-90"
                                  title={m.editedIst ? `Edited ${m.editedIst}` : 'Edited'}
                                >
                                  Edited
                                </span>
                              )}
                              <span title={formatFullIstDateTime24h(m.createdAt) || m.istDateTime || ''}>
                                {formatTime24h(m.createdAt) || m.istTime}
                              </span>
                              {isMine && !m.isDeleted && <ReceiptTicks msg={m} />}
                              {!m.isDeleted && canEditMessage(m, isMine) && editingMessageId !== m._id && (
                                <button
                                  type="button"
                                  onClick={() => handleStartEdit(m)}
                                  className={`p-0.5 rounded-full transition-colors ${
                                    isMine
                                      ? 'text-blue-100/80 hover:text-white hover:bg-white/15'
                                      : 'text-gray-400 hover:text-renvora-blue hover:bg-gray-100'
                                  }`}
                                  title={`Edit message (${getEditMinutesLeft(m)} min left)`}
                                >
                                  <Pencil size={12} />
                                </button>
                              )}
                              {!m.isDeleted &&
                                (isMine || (activeConv.type === 'group' && activeConv.myIsAdmin)) &&
                                editingMessageId !== m._id && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteMessage(m)}
                                    className={`p-0.5 rounded-full transition-colors ${
                                      isMine
                                        ? 'text-blue-100/80 hover:text-red-200 hover:bg-white/15'
                                        : 'text-gray-400 hover:text-red-600 hover:bg-red-50'
                                    }`}
                                    title={isMine ? 'Delete message' : 'Delete member message (Admin)'}
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                )}
                              {!m.isDeleted && (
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
                              )}
                            </div>
                          </div>
                        </div>
                      </React.Fragment>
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

              <form
                onSubmit={handleSend}
                className="p-2.5 sm:p-3 bg-white border-t border-gray-200 space-y-2"
              >
                {/* Formatting Toolbar */}
                <div className="flex items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-0.5 overflow-x-auto">
                    {[
                      { type: 'bold', icon: Bold, title: 'Bold (**text**)' },
                      { type: 'italic', icon: Italic, title: 'Italic (*text*)' },
                      { type: 'strike', icon: Strikethrough, title: 'Strikethrough (~~text~~)' },
                      { type: 'code', icon: Code, title: 'Code (`code` or block)' },
                      { type: 'ul', icon: List, title: 'Bullet list (- item)' },
                      { type: 'ol', icon: ListOrdered, title: 'Numbered list (1. item)' },
                      { type: 'quote', icon: Quote, title: 'Quote (> text)' },
                    ].map(({ type, icon: Icon, title }) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => applyFormat(type)}
                        className="p-1.5 text-gray-500 hover:text-renvora-blue hover:bg-blue-50 rounded-md transition-colors shrink-0"
                        title={title}
                      >
                        <Icon size={14} />
                      </button>
                    ))}
                  </div>
                  <span className="hidden sm:inline text-[10px] text-gray-400 shrink-0">
                    Enter to send · Shift+Enter for new line
                  </span>
                </div>

                <div className="flex items-end gap-2 sm:gap-2.5">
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
                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSend(e);
                      }
                    }}
                    placeholder={`Message ${activeConv.name}...`}
                    className="min-w-0 flex-1 px-3 sm:px-4 py-2.5 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-renvora-blue text-sm resize-none leading-relaxed max-h-36 overflow-y-auto"
                  />
                  <button
                    type="submit"
                    disabled={sending || (!draft.trim() && !selectedFile)}
                    className="flex items-center gap-2 bg-renvora-blue hover:bg-renvora-deep disabled:opacity-50 text-white font-medium px-3.5 sm:px-5 py-2.5 rounded-xl transition-colors shrink-0"
                  >
                    <Send size={16} />
                    <span className="hidden sm:inline">Send</span>
                  </button>
                </div>
              </form>
              </div>

              {/* WhatsApp-style Group Info Drawer */}
              {activeConv.type === 'group' && isManageGroupOpen && (
                <div className="absolute inset-0 lg:static lg:inset-auto w-full lg:w-80 xl:w-96 shrink-0 z-20 h-full min-h-0">
                  <GroupInfoPanel
                    group={activeConv}
                    currentUserId={user?.id}
                    allUsers={users}
                    onClose={() => setIsManageGroupOpen(false)}
                    onGroupUpdated={(updatedGroup) => {
                      setConversations((prev) =>
                        prev.map((c) => (c._id === updatedGroup._id ? updatedGroup : c))
                      );
                      setActiveConv(updatedGroup);
                    }}
                    onExitedGroup={(convId) => {
                      setConversations((prev) => prev.filter((c) => c._id !== convId));
                      setActiveConv(null);
                      setMessages([]);
                      setIsManageGroupOpen(false);
                      setMobileShowChat(false);
                    }}
                    onStartDirectChat={(member) => {
                      setIsManageGroupOpen(false);
                      handleStartDirectChat(member);
                    }}
                  />
                </div>
              )}
            </div>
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
  const [description, setDescription] = useState(group?.description || '');
  const [memberSearch, setMemberSearch] = useState('');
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

  const filteredUsers = users.filter((u) => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return true;
    return [u.name, u.department, u.employeeCode, u.email].some((v) =>
      String(v || '').toLowerCase().includes(q)
    );
  });

  const selectedUsers = selectedIds
    .map(
      (id) =>
        users.find((u) => String(u.userId) === String(id)) ||
        (group?.members || []).find((m) => String(m.userId) === String(id))
    )
    .filter(Boolean);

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
      const payload = {
        name: name.trim(),
        description: description.trim(),
        memberUserIds: selectedIds,
      };
      const res = group
        ? await chatAPI.updateGroupMembers(group._id, payload)
        : await chatAPI.createGroup(payload);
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
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Description <span className="text-gray-400 font-normal">(optional)</span>
        </label>
        <textarea
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={readOnly}
          placeholder="Add group purpose, rules, or important links..."
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue disabled:bg-gray-100 text-sm resize-none"
        />
      </div>

      {!readOnly && selectedUsers.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-gray-600 mb-1.5">
            Assigned Members ({selectedUsers.length})
          </p>
          <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
            {selectedUsers.map((m) => (
              <span
                key={m.userId}
                className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-xs font-medium text-renvora-blue"
              >
                {m.name}
                <button
                  type="button"
                  onClick={() => toggleMember(m.userId)}
                  className="p-0.5 rounded-full hover:bg-blue-200/70 text-renvora-blue"
                  title={`Remove ${m.name}`}
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="block text-sm font-medium text-gray-700">
            {readOnly ? `Members (${group?.members?.length || 0})` : 'Assign / Remove Members'}
          </label>
        </div>

        {!readOnly && (
          <div className="relative mb-2">
            <Search size={14} className="absolute left-3 top-2.5 text-gray-400" />
            <input
              type="text"
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              placeholder="Search by name, ID, or department..."
              className="w-full pl-8 pr-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            />
          </div>
        )}

        <div className="max-h-56 overflow-y-auto border border-gray-200 rounded-lg divide-y divide-gray-100">
          {readOnly
            ? (group?.members || []).map((m) => (
                <div key={m.userId} className="px-3 py-2 text-sm flex items-center justify-between">
                  <div>
                    <span className="font-medium text-gray-800">{m.name}</span>
                    <span className="text-xs text-gray-500 ml-2">
                      {[m.employeeCode, m.department].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                  {m.isAdmin && (
                    <span className="text-[10px] font-semibold bg-blue-100 text-renvora-blue px-2 py-0.5 rounded-full">
                      Group Admin
                    </span>
                  )}
                </div>
              ))
            : filteredUsers.map((u) => {
                const isSelected = selectedIds.includes(u.userId);
                return (
                  <label
                    key={u.userId}
                    className={`flex items-center justify-between px-3 py-2 text-sm cursor-pointer transition-colors ${
                      isSelected ? 'bg-blue-50/50 hover:bg-blue-50' : 'hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleMember(u.userId)}
                        className="w-4 h-4 text-renvora-blue rounded shrink-0"
                      />
                      <span className="font-medium text-gray-800 truncate">{u.name}</span>
                      <span className="text-xs text-gray-500 truncate">
                        {u.role === 'admin'
                          ? 'Admin'
                          : [u.employeeCode, u.department].filter(Boolean).join(' · ')}
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                        isSelected
                          ? 'bg-green-100 text-green-700'
                          : 'bg-gray-100 text-gray-500'
                      }`}
                    >
                      {isSelected ? 'Assigned' : 'Add'}
                    </span>
                  </label>
                );
              })}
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
            {saving ? 'Saving...' : group ? 'Save Changes' : 'Create Group'}
          </button>
        )}
      </div>
    </form>
  );
}
