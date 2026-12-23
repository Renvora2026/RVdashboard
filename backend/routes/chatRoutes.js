import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import express from 'express';
import multer from 'multer';
import { getPool, query } from '../config/db.js';
import { authenticate } from '../middleware/auth.js';
import { compareEmployeeCodes } from '../utils/sorting.js';

const router = express.Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const UPLOAD_DIR = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.resolve(__dirname, '..', 'uploads', 'chat');

const ensureUploadDir = () => {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
};

try {
  ensureUploadDir();
} catch (err) {
  console.error(`Warning: Failed to initialize UPLOAD_DIR (${UPLOAD_DIR}): ${err.message}`);
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    try {
      ensureUploadDir();
      cb(null, UPLOAD_DIR);
    } catch (err) {
      cb(err);
    }
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').slice(0, 15);
    cb(null, `${Date.now()}-${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 }, // 15 MB per file
});

const toUtcDate = (dateVal, epochMs = null) => {
  if (epochMs !== null && epochMs !== undefined && Number.isFinite(Number(epochMs))) {
    return new Date(Number(epochMs));
  }
  return dateVal ? new Date(dateVal) : null;
};

const formatIstTime = (dateVal, epochMs = null) => {
  const date = toUtcDate(dateVal, epochMs);
  if (!date || Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
};

const formatIstDate = (dateVal, epochMs = null) => {
  const date = toUtcDate(dateVal, epochMs);
  if (!date || Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  }).format(date);
};

const formatIstDateTime = (dateVal, epochMs = null) => {
  const date = toUtcDate(dateVal, epochMs);
  if (!date || Number.isNaN(date.getTime())) return null;
  const datePart = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
  const timePart = formatIstTime(date);
  return `${datePart}, ${timePart} IST`;
};

const assertParticipant = async (conversationId, userId) => {
  const rows = await query(
    'SELECT id, is_admin FROM conversation_participants WHERE conversation_id = ? AND user_id = ? LIMIT 1',
    [conversationId, userId]
  );
  return rows[0] || null;
};

const requireConversationParticipant = async (req, res, next) => {
  try {
    const convId = Number(req.params.id);
    if (!convId) return res.status(400).json({ message: 'Invalid conversation ID' });
    const membership = await assertParticipant(convId, req.user.id);
    if (!membership) {
      return res.status(403).json({ message: 'Forbidden: you do not have access to this chat' });
    }
    req.membership = membership;
    next();
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getOnlineMap = (req) => req.app.get('onlineUserCounts') || new Map();

const computeReceiptStatus = (totalRecipients, deliveredCount, seenCount) => {
  if (totalRecipients > 0 && seenCount >= totalRecipients) return 'seen';
  if (deliveredCount > 0) return 'delivered';
  return 'sent';
};

const MESSAGE_EDIT_WINDOW_MS = 15 * 60 * 1000;

const mapMessageRow = (row) => {
  const totalRecipients = Number(row.total_recipients || 0);
  const deliveredCount = Number(row.delivered_count || 0);
  const seenCount = Number(row.seen_count || 0);

  const createdDate = toUtcDate(row.created_at, row.created_at_ms);
  const editedDate = row.edited_at ? toUtcDate(row.edited_at, row.edited_at_ms) : null;
  const deletedDate = row.deleted_at ? toUtcDate(row.deleted_at, row.deleted_at_ms) : null;
  const isDeleted = Boolean(row.is_deleted);

  return {
    _id: String(row.id),
    conversationId: String(row.conversation_id),
    senderId: String(row.sender_id),
    senderName: row.sender_name,
    senderRole: row.sender_role,
    senderAvatar: row.sender_avatar || '',
    body: isDeleted ? '' : row.body || '',
    attachment:
      !isDeleted && row.attachment_path
        ? {
            name: row.attachment_name,
            mime: row.attachment_mime,
            size: Number(row.attachment_size || 0),
            isImage: String(row.attachment_mime || '').startsWith('image/'),
          }
        : null,
    receiptStatus: computeReceiptStatus(totalRecipients, deliveredCount, seenCount),
    totalRecipients,
    deliveredCount,
    seenCount,
    isDeleted,
    deletedAt: deletedDate ? deletedDate.toISOString() : null,
    deletedBy: row.deleted_by ? String(row.deleted_by) : null,
    deletedByRole: row.deleted_by_role || null,
    editedAt: editedDate ? editedDate.toISOString() : null,
    editedIst: editedDate ? formatIstDateTime(editedDate) : null,
    canEditUntilMs: createdDate ? createdDate.getTime() + MESSAGE_EDIT_WINDOW_MS : null,
    createdAt: createdDate ? createdDate.toISOString() : row.created_at,
    istTime: formatIstTime(createdDate),
    istDate: formatIstDate(createdDate),
    istDateTime: formatIstDateTime(createdDate),
  };
};

export const markUserMessagesDelivered = async (userId, io = null) => {
  const undelivered = await query(
    `SELECT mr.message_id, m.conversation_id, m.sender_id
     FROM message_receipts mr
     JOIN messages m ON m.id = mr.message_id
     WHERE mr.user_id = ? AND mr.delivered_at IS NULL`,
    [userId]
  );
  if (!undelivered.length) return;

  await query(
    'UPDATE message_receipts SET delivered_at = NOW() WHERE user_id = ? AND delivered_at IS NULL',
    [userId]
  );

  if (io) {
    const bySenderAndConv = new Map();
    for (const row of undelivered) {
      const key = `${row.sender_id}:${row.conversation_id}`;
      if (!bySenderAndConv.has(key)) {
        bySenderAndConv.set(key, {
          senderId: String(row.sender_id),
          conversationId: String(row.conversation_id),
          messageIds: [],
        });
      }
      bySenderAndConv.get(key).messageIds.push(String(row.message_id));
    }
    for (const entry of bySenderAndConv.values()) {
      io.to(`user:${entry.senderId}`).emit('chat:receipt', {
        conversationId: entry.conversationId,
        messageIds: entry.messageIds,
        status: 'delivered',
        byUserId: String(userId),
      });
    }
  }
};

const markConversationMessagesSeen = async (conversationId, userId, io = null) => {
  const unseen = await query(
    `SELECT mr.message_id, m.sender_id
     FROM message_receipts mr
     JOIN messages m ON m.id = mr.message_id
     WHERE m.conversation_id = ? AND mr.user_id = ? AND mr.seen_at IS NULL`,
    [conversationId, userId]
  );

  await query(
    'UPDATE conversation_participants SET last_read_at = NOW() WHERE conversation_id = ? AND user_id = ?',
    [conversationId, userId]
  );

  if (!unseen.length) return;

  await query(
    `UPDATE message_receipts mr
     JOIN messages m ON m.id = mr.message_id
     SET mr.delivered_at = COALESCE(mr.delivered_at, NOW()), mr.seen_at = NOW()
     WHERE m.conversation_id = ? AND mr.user_id = ? AND mr.seen_at IS NULL`,
    [conversationId, userId]
  );

  if (io) {
    const bySender = new Map();
    for (const row of unseen) {
      const sid = String(row.sender_id);
      if (!bySender.has(sid)) bySender.set(sid, []);
      bySender.get(sid).push(String(row.message_id));
    }
    for (const [senderId, messageIds] of bySender.entries()) {
      io.to(`user:${senderId}`).emit('chat:receipt', {
        conversationId: String(conversationId),
        messageIds,
        status: 'seen',
        byUserId: String(userId),
      });
    }
  }
};

const loadConversationsForUser = async (userId, onlineMap, onlyConvId = null) => {
  const extraWhere = onlyConvId ? 'AND c.id = ?' : '';
  const params = onlyConvId ? [userId, userId, onlyConvId] : [userId, userId];

  const convRows = await query(
    `SELECT c.id, c.type, c.name, c.description, c.created_by, c.created_at, c.updated_at,
            UNIX_TIMESTAMP(c.created_at) * 1000 AS created_at_ms,
            UNIX_TIMESTAMP(c.updated_at) * 1000 AS updated_at_ms,
            cp_me.is_admin AS my_is_admin,
            (SELECT CASE
                      WHEN m.is_deleted = 1 THEN 'This message was deleted'
                      ELSE COALESCE(NULLIF(m.body, ''), CASE WHEN m.attachment_name <> '' THEN CONCAT('📎 ', m.attachment_name) ELSE '' END)
                    END
             FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_message,
            (SELECT m.sender_id FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_sender_id,
            (SELECT u2.name FROM messages m JOIN users u2 ON u2.id = m.sender_id WHERE m.conversation_id = c.id ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_sender_name,
            (SELECT m.created_at FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_message_at,
            (SELECT UNIX_TIMESTAMP(m.created_at) * 1000 FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_message_at_ms,
            (SELECT COUNT(*) FROM messages m
             WHERE m.conversation_id = c.id
               AND m.sender_id <> ?
               AND (cp_me.last_read_at IS NULL OR m.created_at > cp_me.last_read_at)) AS unread_count
     FROM conversations c
     JOIN conversation_participants cp_me ON cp_me.conversation_id = c.id AND cp_me.user_id = ?
     WHERE 1=1 ${extraWhere}
     ORDER BY COALESCE(last_message_at, c.updated_at) DESC`,
    params
  );

  if (!convRows.length) return [];

  const convIds = convRows.map((c) => c.id);
  const placeholders = convIds.map(() => '?').join(',');
  const participantRows = await query(
    `SELECT cp.conversation_id, cp.user_id, cp.is_admin,
            u.name, u.email, u.role, u.avatar_url, e.department, e.role AS job_role, e.employee_code
     FROM conversation_participants cp
     JOIN users u ON u.id = cp.user_id
     LEFT JOIN employees e ON e.id = u.employee_id
     WHERE cp.conversation_id IN (${placeholders})
     ORDER BY cp.is_admin DESC, u.name ASC`,
    convIds
  );

  const membersByConv = {};
  for (const p of participantRows) {
    if (!membersByConv[p.conversation_id]) membersByConv[p.conversation_id] = [];
    membersByConv[p.conversation_id].push({
      userId: String(p.user_id),
      name: p.name,
      email: p.email,
      role: p.role,
      avatarUrl: p.avatar_url || '',
      isAdmin: Boolean(p.is_admin),
      department: p.department || (p.role === 'admin' ? 'Administration' : ''),
      jobRole: p.job_role || (p.role === 'admin' ? 'Administrator' : 'Employee'),
      employeeCode: p.employee_code || '',
      online: (onlineMap.get(String(p.user_id)) || 0) > 0,
    });
  }
  for (const list of Object.values(membersByConv)) {
    list.sort((a, b) => {
      if (a.isAdmin !== b.isAdmin) return a.isAdmin ? -1 : 1;
      return compareEmployeeCodes(a.employeeCode, b.employeeCode, a.name, b.name);
    });
  }

  return convRows.map((c) => {
    const members = membersByConv[c.id] || [];
    const peer =
      c.type === 'direct'
        ? members.find((m) => m.userId !== String(userId)) || null
        : null;

    return {
      _id: String(c.id),
      type: c.type,
      name: c.type === 'group' ? c.name : peer?.name || 'Direct Chat',
      description: c.type === 'group' ? c.description || '' : '',
      myIsAdmin: Boolean(c.my_is_admin),
      createdAt: (() => {
        const d = toUtcDate(c.created_at, c.created_at_ms);
        return d ? d.toISOString() : c.created_at;
      })(),
      createdDate: (() => {
        const d = toUtcDate(c.created_at, c.created_at_ms);
        if (!d || Number.isNaN(d.getTime())) return '';
        return new Intl.DateTimeFormat('en-IN', {
          timeZone: 'Asia/Kolkata',
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }).format(d);
      })(),
      peer,
      members,
      memberCount: members.length,
      lastMessage: c.last_message || '',
      lastSenderId: c.last_sender_id ? String(c.last_sender_id) : null,
      lastSenderName: c.last_sender_name || '',
      lastMessageAt: (() => {
        const d = toUtcDate(
          c.last_message_at || c.updated_at,
          c.last_message_at_ms ?? c.updated_at_ms
        );
        return d ? d.toISOString() : c.last_message_at || c.updated_at;
      })(),
      unreadCount: Number(c.unread_count || 0),
    };
  });
};

// GET /api/chat/users — list active portal users you can message
router.get('/users', authenticate, async (req, res) => {
  try {
    const onlineMap = getOnlineMap(req);
    const rows = await query(
      `SELECT u.id, u.name, u.email, u.role, u.employee_id, u.avatar_url,
              e.department, e.role AS job_role, e.employee_code
       FROM users u
       LEFT JOIN employees e ON e.id = u.employee_id
       WHERE u.is_active = 1 AND u.id <> ?
         AND (u.employee_id IS NULL OR e.status = 'active')
       ORDER BY u.role ASC, u.name ASC`,
      [req.user.id]
    );

    rows.sort((a, b) => {
      if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
      return compareEmployeeCodes(a.employee_code, b.employee_code, a.name, b.name);
    });

    res.status(200).json(
      rows.map((u) => ({
        _id: String(u.id),
        userId: String(u.id),
        name: u.name,
        email: u.email,
        role: u.role,
        avatarUrl: u.avatar_url || '',
        department: u.department || (u.role === 'admin' ? 'Administration' : ''),
        jobRole: u.job_role || (u.role === 'admin' ? 'Administrator' : 'Employee'),
        employeeCode: u.employee_code || '',
        online: (onlineMap.get(String(u.id)) || 0) > 0,
      }))
    );
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/chat/conversations — only conversations where req.user.id is a participant
router.get('/conversations', authenticate, async (req, res) => {
  try {
    await markUserMessagesDelivered(req.user.id, req.app.get('io'));
    const list = await loadConversationsForUser(req.user.id, getOnlineMap(req));
    res.status(200).json(list);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /api/chat/conversations/direct
router.post('/conversations/direct', authenticate, async (req, res) => {
  const conn = await getPool().getConnection();
  try {
    const recipientUserId = Number(req.body.recipientUserId);
    if (!recipientUserId || recipientUserId === req.user.id) {
      return res.status(400).json({ message: 'Valid recipient user is required' });
    }

    const peerRows = await query(
      'SELECT id FROM users WHERE id = ? AND is_active = 1 LIMIT 1',
      [recipientUserId]
    );
    if (!peerRows.length) {
      return res.status(404).json({ message: 'Recipient user not found or inactive' });
    }

    const [minId, maxId] =
      req.user.id < recipientUserId
        ? [req.user.id, recipientUserId]
        : [recipientUserId, req.user.id];
    const directKey = `${minId}:${maxId}`;

    const existing = await query('SELECT id FROM conversations WHERE direct_key = ? LIMIT 1', [
      directKey,
    ]);

    let conversationId;
    if (existing.length) {
      conversationId = existing[0].id;
    } else {
      await conn.beginTransaction();
      const [convRes] = await conn.execute(
        "INSERT INTO conversations (type, name, direct_key, created_by) VALUES ('direct', '', ?, ?)",
        [directKey, req.user.id]
      );
      conversationId = convRes.insertId;
      await conn.execute(
        'INSERT INTO conversation_participants (conversation_id, user_id, is_admin, last_read_at) VALUES (?, ?, 0, NOW()), (?, ?, 0, NULL)',
        [conversationId, req.user.id, conversationId, recipientUserId]
      );
      await conn.commit();
    }

    const [conv] = await loadConversationsForUser(req.user.id, getOnlineMap(req), conversationId);
    res.status(200).json(conv);
  } catch (error) {
    await conn.rollback();
    res.status(500).json({ message: error.message });
  } finally {
    conn.release();
  }
});

// POST /api/chat/conversations/group — create a WhatsApp-style private group
router.post('/conversations/group', authenticate, async (req, res) => {
  const conn = await getPool().getConnection();
  try {
    const groupName = String(req.body.name || '').trim();
    const groupDescription = String(req.body.description || '').trim();
    const rawIds = Array.isArray(req.body.memberUserIds) ? req.body.memberUserIds : [];
    const memberIds = Array.from(
      new Set(rawIds.map((id) => Number(id)).filter((id) => id && id !== req.user.id))
    );

    if (!groupName) {
      return res.status(400).json({ message: 'Group name is required' });
    }
    if (memberIds.length === 0) {
      return res.status(400).json({ message: 'Select at least one group member' });
    }

    const placeholders = memberIds.map(() => '?').join(',');
    const validUsers = await query(
      `SELECT id FROM users WHERE is_active = 1 AND id IN (${placeholders})`,
      memberIds
    );
    const validIds = validUsers.map((u) => u.id);
    if (!validIds.length) {
      return res.status(400).json({ message: 'No valid active members selected' });
    }

    await conn.beginTransaction();
    const [convRes] = await conn.execute(
      "INSERT INTO conversations (type, name, description, direct_key, created_by) VALUES ('group', ?, ?, NULL, ?)",
      [groupName, groupDescription, req.user.id]
    );
    const conversationId = convRes.insertId;

    await conn.execute(
      'INSERT INTO conversation_participants (conversation_id, user_id, is_admin, last_read_at) VALUES (?, ?, 1, NOW())',
      [conversationId, req.user.id]
    );
    for (const mid of validIds) {
      await conn.execute(
        'INSERT INTO conversation_participants (conversation_id, user_id, is_admin, last_read_at) VALUES (?, ?, 0, NULL)',
        [conversationId, mid]
      );
    }
    await conn.commit();

    const onlineMap = getOnlineMap(req);
    const [createdForMe] = await loadConversationsForUser(req.user.id, onlineMap, conversationId);

    const io = req.app.get('io');
    if (io) {
      for (const mid of validIds) {
        const [convForMember] = await loadConversationsForUser(mid, onlineMap, conversationId);
        if (convForMember) {
          io.to(`user:${mid}`).emit('chat:group-created', convForMember);
        }
      }
    }

    res.status(201).json(createdForMe);
  } catch (error) {
    await conn.rollback();
    res.status(500).json({ message: error.message });
  } finally {
    conn.release();
  }
});

// PUT /api/chat/conversations/:id/members — update group name or members (group admin only)
router.put('/conversations/:id/members', authenticate, requireConversationParticipant, async (req, res) => {
  const conn = await getPool().getConnection();
  try {
    const convId = Number(req.params.id);
    const convRows = await query('SELECT * FROM conversations WHERE id = ? LIMIT 1', [convId]);
    const conv = convRows[0];
    if (!conv || conv.type !== 'group') {
      return res.status(400).json({ message: 'Only group conversations can be updated' });
    }
    if (!req.membership.is_admin) {
      return res.status(403).json({ message: 'Only group admin can manage members' });
    }

    const nextName = req.body.name !== undefined ? String(req.body.name).trim() : conv.name;
    if (!nextName) {
      return res.status(400).json({ message: 'Group name cannot be empty' });
    }
    const nextDescription =
      req.body.description !== undefined ? String(req.body.description || '').trim() : conv.description || '';

    const updateMembers = Array.isArray(req.body.memberUserIds);

    await conn.beginTransaction();
    await conn.execute('UPDATE conversations SET name = ?, description = ? WHERE id = ?', [
      nextName,
      nextDescription,
      convId,
    ]);

    const currentRows = await conn.execute(
      'SELECT user_id FROM conversation_participants WHERE conversation_id = ?',
      [convId]
    );
    const currentSet = new Set(currentRows[0].map((r) => r.user_id));

    let targetMemberIds = Array.from(currentSet);
    if (updateMembers) {
      targetMemberIds = Array.from(
        new Set([req.user.id, ...req.body.memberUserIds.map((id) => Number(id)).filter(Boolean)])
      );
      for (const uid of currentSet) {
        if (!targetMemberIds.includes(uid) && uid !== req.user.id) {
          await conn.execute(
            'DELETE FROM conversation_participants WHERE conversation_id = ? AND user_id = ?',
            [convId, uid]
          );
        }
      }
      for (const uid of targetMemberIds) {
        if (!currentSet.has(uid)) {
          await conn.execute(
            'INSERT INTO conversation_participants (conversation_id, user_id, is_admin, last_read_at) VALUES (?, ?, 0, NULL)',
            [convId, uid]
          );
        }
      }
    }

    await conn.commit();

    const onlineMap = getOnlineMap(req);
    const [updated] = await loadConversationsForUser(req.user.id, onlineMap, convId);

    const io = req.app.get('io');
    if (io) {
      for (const uid of targetMemberIds) {
        const [memberConv] = await loadConversationsForUser(uid, onlineMap, convId);
        if (memberConv) io.to(`user:${uid}`).emit('chat:group-updated', memberConv);
      }
      for (const oldUid of currentSet) {
        if (!targetMemberIds.includes(oldUid)) {
          io.to(`user:${oldUid}`).emit('chat:group-removed', { conversationId: String(convId) });
        }
      }
    }

    res.status(200).json(updated);
  } catch (error) {
    await conn.rollback();
    res.status(500).json({ message: error.message });
  } finally {
    conn.release();
  }
});

// Helper to broadcast updated group state to all current participants
const broadcastGroupUpdate = async (req, convId, removedUserIds = []) => {
  const onlineMap = getOnlineMap(req);
  const io = req.app.get('io');
  const participantRows = await query(
    'SELECT user_id FROM conversation_participants WHERE conversation_id = ?',
    [convId]
  );
  if (io) {
    for (const p of participantRows) {
      const [memberConv] = await loadConversationsForUser(p.user_id, onlineMap, convId);
      if (memberConv) io.to(`user:${p.user_id}`).emit('chat:group-updated', memberConv);
    }
    for (const oldUid of removedUserIds) {
      io.to(`user:${oldUid}`).emit('chat:group-removed', { conversationId: String(convId) });
    }
  }
  const [forRequester] = await loadConversationsForUser(req.user.id, onlineMap, convId);
  return forRequester || null;
};

// POST /api/chat/conversations/:id/members — add members to group (group admin only)
router.post('/conversations/:id/members', authenticate, requireConversationParticipant, async (req, res) => {
  try {
    const convId = Number(req.params.id);
    const convRows = await query('SELECT type FROM conversations WHERE id = ? LIMIT 1', [convId]);
    if (!convRows[0] || convRows[0].type !== 'group') {
      return res.status(400).json({ message: 'Only group conversations can add members' });
    }
    if (!req.membership.is_admin) {
      return res.status(403).json({ message: 'Only group admins can add members' });
    }

    const rawIds = Array.isArray(req.body.memberUserIds) ? req.body.memberUserIds : [];
    const candidateIds = Array.from(new Set(rawIds.map((id) => Number(id)).filter(Boolean)));
    if (!candidateIds.length) {
      return res.status(400).json({ message: 'Select at least one member to add' });
    }

    const placeholders = candidateIds.map(() => '?').join(',');
    const validUsers = await query(
      `SELECT id FROM users WHERE is_active = 1 AND id IN (${placeholders})`,
      candidateIds
    );
    const validIds = validUsers.map((u) => u.id);
    if (!validIds.length) {
      return res.status(400).json({ message: 'No valid active users selected' });
    }

    for (const uid of validIds) {
      await query(
        'INSERT IGNORE INTO conversation_participants (conversation_id, user_id, is_admin, last_read_at) VALUES (?, ?, 0, NULL)',
        [convId, uid]
      );
    }

    const updated = await broadcastGroupUpdate(req, convId);
    res.status(200).json(updated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// DELETE /api/chat/conversations/:id/members/:userId — remove member (group admin only)
router.delete(
  '/conversations/:id/members/:userId',
  authenticate,
  requireConversationParticipant,
  async (req, res) => {
    try {
      const convId = Number(req.params.id);
      const targetUserId = Number(req.params.userId);
      const convRows = await query('SELECT type FROM conversations WHERE id = ? LIMIT 1', [convId]);
      if (!convRows[0] || convRows[0].type !== 'group') {
        return res.status(400).json({ message: 'Only group conversations can remove members' });
      }
      if (!req.membership.is_admin) {
        return res.status(403).json({ message: 'Only group admins can remove members' });
      }
      if (!targetUserId || targetUserId === req.user.id) {
        return res.status(400).json({ message: 'Use Exit Group to leave the group yourself' });
      }

      const result = await query(
        'DELETE FROM conversation_participants WHERE conversation_id = ? AND user_id = ?',
        [convId, targetUserId]
      );
      if (result.affectedRows === 0) {
        return res.status(404).json({ message: 'Member not found in this group' });
      }

      const updated = await broadcastGroupUpdate(req, convId, [targetUserId]);
      res.status(200).json(updated);
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
);

// PATCH /api/chat/conversations/:id/members/:userId/admin — promote or dismiss group admin
router.patch(
  '/conversations/:id/members/:userId/admin',
  authenticate,
  requireConversationParticipant,
  async (req, res) => {
    try {
      const convId = Number(req.params.id);
      const targetUserId = Number(req.params.userId);
      const nextIsAdmin = Boolean(req.body.isAdmin);

      const convRows = await query('SELECT type FROM conversations WHERE id = ? LIMIT 1', [convId]);
      if (!convRows[0] || convRows[0].type !== 'group') {
        return res.status(400).json({ message: 'Only group conversations have group admins' });
      }
      if (!req.membership.is_admin) {
        return res.status(403).json({ message: 'Only group admins can change admin roles' });
      }

      const memberRows = await query(
        'SELECT id, is_admin FROM conversation_participants WHERE conversation_id = ? AND user_id = ? LIMIT 1',
        [convId, targetUserId]
      );
      if (!memberRows.length) {
        return res.status(404).json({ message: 'Member not found in this group' });
      }

      if (!nextIsAdmin) {
        const allParticipants = await query(
          'SELECT user_id, is_admin FROM conversation_participants WHERE conversation_id = ?',
          [convId]
        );
        const otherAdmins = allParticipants.filter(
          (p) => Boolean(p.is_admin) && Number(p.user_id) !== targetUserId
        );
        if (allParticipants.length > 1 && otherAdmins.length === 0) {
          return res.status(400).json({
            message: 'Assign another group admin before dismissing the last admin',
          });
        }
      }

      await query(
        'UPDATE conversation_participants SET is_admin = ? WHERE conversation_id = ? AND user_id = ?',
        [nextIsAdmin ? 1 : 0, convId, targetUserId]
      );

      const updated = await broadcastGroupUpdate(req, convId);
      res.status(200).json(updated);
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
);

// POST /api/chat/conversations/:id/exit — exit a group (auto-promotes next member if last admin leaves)
router.post(
  '/conversations/:id/exit',
  authenticate,
  requireConversationParticipant,
  async (req, res) => {
    try {
      const convId = Number(req.params.id);
      const convRows = await query('SELECT type FROM conversations WHERE id = ? LIMIT 1', [convId]);
      if (!convRows[0] || convRows[0].type !== 'group') {
        return res.status(400).json({ message: 'You can only exit group conversations' });
      }

      const wasAdmin = Boolean(req.membership.is_admin);
      await query(
        'DELETE FROM conversation_participants WHERE conversation_id = ? AND user_id = ?',
        [convId, req.user.id]
      );

      const remaining = await query(
        'SELECT id, user_id, is_admin FROM conversation_participants WHERE conversation_id = ? ORDER BY created_at ASC, id ASC',
        [convId]
      );

      if (remaining.length > 0 && wasAdmin && !remaining.some((p) => Boolean(p.is_admin))) {
        await query('UPDATE conversation_participants SET is_admin = 1 WHERE id = ?', [
          remaining[0].id,
        ]);
      }

      await broadcastGroupUpdate(req, convId, [req.user.id]);
      res.status(200).json({ message: 'You left the group', conversationId: String(convId) });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
);

// GET /api/chat/conversations/:id/media — media images, docs, and links shared in conversation
router.get(
  '/conversations/:id/media',
  authenticate,
  requireConversationParticipant,
  async (req, res) => {
    try {
      const convId = Number(req.params.id);
      const rows = await query(
        `SELECT m.id, m.body, m.attachment_name, m.attachment_path, m.attachment_mime, m.attachment_size,
                m.created_at, UNIX_TIMESTAMP(m.created_at) * 1000 AS created_at_ms,
                u.name AS sender_name
         FROM messages m
         JOIN users u ON u.id = m.sender_id
         WHERE m.conversation_id = ? AND m.is_deleted = 0
         ORDER BY m.created_at DESC, m.id DESC`,
        [convId]
      );

      const media = [];
      const docs = [];
      const links = [];
      const urlRegex = /(https?:\/\/[^\s<>"]+|www\.[^\s<>"]+)/gi;

      for (const r of rows) {
        const createdDate = toUtcDate(r.created_at, r.created_at_ms);
        const sentIst = formatIstDateTime(createdDate);
        const base = {
          messageId: String(r.id),
          senderName: r.sender_name,
          createdAt: createdDate ? createdDate.toISOString() : r.created_at,
          istTime: formatIstTime(createdDate),
          istDate: formatIstDate(createdDate),
          istDateTime: sentIst,
        };

        if (r.attachment_path) {
          const isImage = String(r.attachment_mime || '').startsWith('image/');
          const item = {
            ...base,
            name: r.attachment_name,
            mime: r.attachment_mime,
            size: Number(r.attachment_size || 0),
            isImage,
          };
          if (isImage) media.push(item);
          else docs.push(item);
        }

        if (r.body) {
          const matches = String(r.body).match(urlRegex) || [];
          const seenInMsg = new Set();
          for (const rawUrl of matches) {
            const cleanUrl = rawUrl.replace(/[.,!?;:'")\]]+$/, '');
            if (!cleanUrl || seenInMsg.has(cleanUrl)) continue;
            seenInMsg.add(cleanUrl);
            const href = /^https?:\/\//i.test(cleanUrl) ? cleanUrl : `https://${cleanUrl}`;
            links.push({
              ...base,
              url: cleanUrl,
              href,
            });
          }
        }
      }

      res.status(200).json({ media, docs, links });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
);

// GET /api/chat/conversations/:id/messages — marks seen and returns messages with receipts
router.get('/conversations/:id/messages', authenticate, requireConversationParticipant, async (req, res) => {
  try {
    const convId = Number(req.params.id);
    const io = req.app.get('io');

    await markUserMessagesDelivered(req.user.id, io);
    await markConversationMessagesSeen(convId, req.user.id, io);

    const rows = await query(
      `SELECT m.*,
              UNIX_TIMESTAMP(m.created_at) * 1000 AS created_at_ms,
              UNIX_TIMESTAMP(m.edited_at) * 1000 AS edited_at_ms,
              UNIX_TIMESTAMP(m.deleted_at) * 1000 AS deleted_at_ms,
              u.name AS sender_name, u.role AS sender_role, u.avatar_url AS sender_avatar,
              (SELECT cp_del.is_admin FROM conversation_participants cp_del
               WHERE cp_del.conversation_id = m.conversation_id AND cp_del.user_id = m.deleted_by LIMIT 1) AS deleted_by_is_admin,
              (SELECT COUNT(*) FROM message_receipts mr WHERE mr.message_id = m.id) AS total_recipients,
              (SELECT COUNT(*) FROM message_receipts mr WHERE mr.message_id = m.id AND mr.delivered_at IS NOT NULL) AS delivered_count,
              (SELECT COUNT(*) FROM message_receipts mr WHERE mr.message_id = m.id AND mr.seen_at IS NOT NULL) AS seen_count
       FROM messages m
       JOIN users u ON u.id = m.sender_id
       WHERE m.conversation_id = ?
       ORDER BY m.created_at ASC, m.id ASC`,
      [convId]
    );

    res.status(200).json(
      rows.map((r) =>
        mapMessageRow({
          ...r,
          deleted_by_role: r.deleted_by
            ? String(r.deleted_by) === String(r.sender_id)
              ? 'sender'
              : r.deleted_by_is_admin
              ? 'admin'
              : 'member'
            : null,
        })
      )
    );
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /api/chat/conversations/:id/messages — supports text and/or file upload
router.post(
  '/conversations/:id/messages',
  authenticate,
  requireConversationParticipant,
  upload.single('file'),
  async (req, res) => {
    try {
      const convId = Number(req.params.id);
      const body = String(req.body?.body || '').trim();
      const file = req.file;

      if (!body && !file) {
        return res.status(400).json({ message: 'Provide a message or attach a file' });
      }

      const result = await query(
        `INSERT INTO messages (conversation_id, sender_id, body, attachment_name, attachment_path, attachment_mime, attachment_size)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          convId,
          req.user.id,
          body,
          file ? file.originalname : '',
          file ? file.filename : '',
          file ? file.mimetype : '',
          file ? file.size : 0,
        ]
      );

      const messageId = result.insertId;
      await query('UPDATE conversations SET updated_at = NOW() WHERE id = ?', [convId]);
      await query(
        'UPDATE conversation_participants SET last_read_at = NOW() WHERE conversation_id = ? AND user_id = ?',
        [convId, req.user.id]
      );

      const participants = await query(
        'SELECT user_id FROM conversation_participants WHERE conversation_id = ?',
        [convId]
      );

      const onlineMap = getOnlineMap(req);
      const recipients = participants
        .map((p) => p.user_id)
        .filter((uid) => uid !== req.user.id);

      let deliveredCount = 0;
      for (const rid of recipients) {
        const isOnline = (onlineMap.get(String(rid)) || 0) > 0;
        if (isOnline) deliveredCount += 1;
        await query(
          isOnline
            ? 'INSERT INTO message_receipts (message_id, user_id, delivered_at, seen_at) VALUES (?, ?, NOW(), NULL)'
            : 'INSERT INTO message_receipts (message_id, user_id, delivered_at, seen_at) VALUES (?, ?, NULL, NULL)',
          [messageId, rid]
        );
      }

      const msgRows = await query(
        `SELECT m.*, UNIX_TIMESTAMP(m.created_at) * 1000 AS created_at_ms,
                UNIX_TIMESTAMP(m.edited_at) * 1000 AS edited_at_ms,
                UNIX_TIMESTAMP(m.deleted_at) * 1000 AS deleted_at_ms,
                u.name AS sender_name, u.role AS sender_role, u.avatar_url AS sender_avatar,
                ? AS total_recipients, ? AS delivered_count, 0 AS seen_count
         FROM messages m JOIN users u ON u.id = m.sender_id
         WHERE m.id = ? LIMIT 1`,
        [recipients.length, deliveredCount, messageId]
      );

      const payload = mapMessageRow(msgRows[0]);

      const io = req.app.get('io');
      if (io) {
        for (const p of participants) {
          io.to(`user:${p.user_id}`).emit('chat:message', payload);
        }
      }

      res.status(201).json(payload);
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
);

// PATCH /api/chat/messages/:messageId — edit own message within 15 minutes
router.patch('/messages/:messageId', authenticate, async (req, res) => {
  try {
    const messageId = Number(req.params.messageId);
    const body = String(req.body?.body || '').trim();
    if (!messageId) {
      return res.status(400).json({ message: 'Invalid message ID' });
    }
    if (!body) {
      return res.status(400).json({ message: 'Message text cannot be empty' });
    }

    const msgRows = await query(
      `SELECT m.*, UNIX_TIMESTAMP(m.created_at) * 1000 AS created_at_ms,
              UNIX_TIMESTAMP() * 1000 AS now_ms
       FROM messages m
       WHERE m.id = ? LIMIT 1`,
      [messageId]
    );
    const msg = msgRows[0];
    if (!msg) {
      return res.status(404).json({ message: 'Message not found' });
    }

    const membership = await assertParticipant(msg.conversation_id, req.user.id);
    if (!membership) {
      return res.status(403).json({ message: 'Forbidden: you do not have access to this message' });
    }
    if (String(msg.sender_id) !== String(req.user.id)) {
      return res.status(403).json({ message: 'You can only edit your own messages' });
    }
    if (msg.is_deleted) {
      return res.status(400).json({ message: 'Deleted messages cannot be edited' });
    }

    const ageMs = Number(msg.now_ms) - Number(msg.created_at_ms);
    if (ageMs > MESSAGE_EDIT_WINDOW_MS) {
      return res.status(400).json({
        message: 'Messages can only be edited within 15 minutes of sending',
      });
    }

    await query('UPDATE messages SET body = ?, edited_at = NOW() WHERE id = ?', [body, messageId]);

    const updatedRows = await query(
      `SELECT m.*,
              UNIX_TIMESTAMP(m.created_at) * 1000 AS created_at_ms,
              UNIX_TIMESTAMP(m.edited_at) * 1000 AS edited_at_ms,
              UNIX_TIMESTAMP(m.deleted_at) * 1000 AS deleted_at_ms,
              u.name AS sender_name, u.role AS sender_role, u.avatar_url AS sender_avatar,
              (SELECT COUNT(*) FROM message_receipts mr WHERE mr.message_id = m.id) AS total_recipients,
              (SELECT COUNT(*) FROM message_receipts mr WHERE mr.message_id = m.id AND mr.delivered_at IS NOT NULL) AS delivered_count,
              (SELECT COUNT(*) FROM message_receipts mr WHERE mr.message_id = m.id AND mr.seen_at IS NOT NULL) AS seen_count
       FROM messages m
       JOIN users u ON u.id = m.sender_id
       WHERE m.id = ? LIMIT 1`,
      [messageId]
    );
    const payload = mapMessageRow(updatedRows[0]);

    const latestRows = await query(
      'SELECT id FROM messages WHERE conversation_id = ? ORDER BY created_at DESC, id DESC LIMIT 1',
      [msg.conversation_id]
    );
    const isLatest = latestRows[0] && Number(latestRows[0].id) === messageId;

    const participants = await query(
      'SELECT user_id FROM conversation_participants WHERE conversation_id = ?',
      [msg.conversation_id]
    );
    const io = req.app.get('io');
    if (io) {
      for (const p of participants) {
        io.to(`user:${p.user_id}`).emit('chat:message-edited', { ...payload, isLatest });
      }
    }

    res.status(200).json(payload);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// DELETE /api/chat/messages/:messageId — delete message (sender or group admin)
router.delete('/messages/:messageId', authenticate, async (req, res) => {
  try {
    const messageId = Number(req.params.messageId);
    if (!messageId) {
      return res.status(400).json({ message: 'Invalid message ID' });
    }

    const msgRows = await query(
      `SELECT m.*, c.type AS conv_type
       FROM messages m
       JOIN conversations c ON c.id = m.conversation_id
       WHERE m.id = ? LIMIT 1`,
      [messageId]
    );
    const msg = msgRows[0];
    if (!msg) {
      return res.status(404).json({ message: 'Message not found' });
    }

    const membership = await assertParticipant(msg.conversation_id, req.user.id);
    if (!membership) {
      return res.status(403).json({ message: 'Forbidden: you do not have access to this message' });
    }

    const isSender = String(msg.sender_id) === String(req.user.id);
    const isGroupAdmin = msg.conv_type === 'group' && Boolean(membership.is_admin);
    if (!isSender && !isGroupAdmin) {
      return res.status(403).json({
        message: 'Only the message sender or a group admin can delete this message',
      });
    }

    if (msg.is_deleted) {
      return res.status(200).json({ message: 'Message already deleted', _id: String(messageId) });
    }

    const oldFilePath = msg.attachment_path ? path.join(UPLOAD_DIR, path.basename(msg.attachment_path)) : null;

    await query(
      `UPDATE messages
       SET is_deleted = 1,
           deleted_at = NOW(),
           deleted_by = ?,
           body = '',
           attachment_name = '',
           attachment_path = '',
           attachment_mime = '',
           attachment_size = 0
       WHERE id = ?`,
      [req.user.id, messageId]
    );

    if (oldFilePath && fs.existsSync(oldFilePath)) {
      try {
        fs.unlinkSync(oldFilePath);
      } catch {
        // Ignore file unlink failure
      }
    }

    const updatedRows = await query(
      `SELECT m.*,
              UNIX_TIMESTAMP(m.created_at) * 1000 AS created_at_ms,
              UNIX_TIMESTAMP(m.edited_at) * 1000 AS edited_at_ms,
              UNIX_TIMESTAMP(m.deleted_at) * 1000 AS deleted_at_ms,
              u.name AS sender_name, u.role AS sender_role, u.avatar_url AS sender_avatar,
              (SELECT COUNT(*) FROM message_receipts mr WHERE mr.message_id = m.id) AS total_recipients,
              (SELECT COUNT(*) FROM message_receipts mr WHERE mr.message_id = m.id AND mr.delivered_at IS NOT NULL) AS delivered_count,
              (SELECT COUNT(*) FROM message_receipts mr WHERE mr.message_id = m.id AND mr.seen_at IS NOT NULL) AS seen_count
       FROM messages m
       JOIN users u ON u.id = m.sender_id
       WHERE m.id = ? LIMIT 1`,
      [messageId]
    );
    const payload = mapMessageRow({
      ...updatedRows[0],
      deleted_by_role: isSender ? 'sender' : 'admin',
    });

    const latestRows = await query(
      'SELECT id FROM messages WHERE conversation_id = ? ORDER BY created_at DESC, id DESC LIMIT 1',
      [msg.conversation_id]
    );
    const isLatest = latestRows[0] && Number(latestRows[0].id) === messageId;

    const participants = await query(
      'SELECT user_id FROM conversation_participants WHERE conversation_id = ?',
      [msg.conversation_id]
    );
    const io = req.app.get('io');
    if (io) {
      for (const p of participants) {
        io.to(`user:${p.user_id}`).emit('chat:message-deleted', { ...payload, isLatest });
      }
    }

    res.status(200).json(payload);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/chat/messages/:messageId/info — WhatsApp-style sent / delivered / read receipt details
router.get('/messages/:messageId/info', authenticate, async (req, res) => {
  try {
    const messageId = Number(req.params.messageId);
    if (!messageId) {
      return res.status(400).json({ message: 'Invalid message ID' });
    }

    const msgRows = await query(
      `SELECT m.id, m.conversation_id, m.sender_id, m.body, m.attachment_name, m.created_at,
              UNIX_TIMESTAMP(m.created_at) * 1000 AS created_at_ms,
              u.name AS sender_name, u.role AS sender_role, u.avatar_url AS sender_avatar, e.department AS sender_department, e.employee_code AS sender_code
       FROM messages m
       JOIN users u ON u.id = m.sender_id
       LEFT JOIN employees e ON e.id = u.employee_id
       WHERE m.id = ?
       LIMIT 1`,
      [messageId]
    );
    const msg = msgRows[0];
    if (!msg) {
      return res.status(404).json({ message: 'Message not found' });
    }

    const membership = await assertParticipant(msg.conversation_id, req.user.id);
    if (!membership) {
      return res.status(403).json({ message: 'Forbidden: you cannot access this message' });
    }

    const receiptRows = await query(
      `SELECT mr.user_id, mr.delivered_at, mr.seen_at,
              UNIX_TIMESTAMP(mr.delivered_at) * 1000 AS delivered_at_ms,
              UNIX_TIMESTAMP(mr.seen_at) * 1000 AS seen_at_ms,
              u.name, u.role, u.avatar_url, e.department, e.employee_code
       FROM message_receipts mr
       JOIN users u ON u.id = mr.user_id
       LEFT JOIN employees e ON e.id = u.employee_id
       WHERE mr.message_id = ?
       ORDER BY (mr.seen_at IS NULL) ASC, mr.seen_at DESC, (mr.delivered_at IS NULL) ASC, mr.delivered_at DESC, u.name ASC`,
      [messageId]
    );

    const readBy = [];
    const deliveredTo = [];
    const pending = [];

    for (const r of receiptRows) {
      const deliveredDate = r.delivered_at ? toUtcDate(r.delivered_at, r.delivered_at_ms) : null;
      const seenDate = r.seen_at ? toUtcDate(r.seen_at, r.seen_at_ms) : null;
      const entry = {
        userId: String(r.user_id),
        name: r.name,
        role: r.role,
        avatarUrl: r.avatar_url || '',
        department: r.department || (r.role === 'admin' ? 'Administration' : ''),
        employeeCode: r.employee_code || '',
        deliveredAt: deliveredDate ? deliveredDate.toISOString() : null,
        deliveredIst: formatIstDateTime(deliveredDate),
        seenAt: seenDate ? seenDate.toISOString() : null,
        seenIst: formatIstDateTime(seenDate),
      };

      if (r.seen_at) {
        readBy.push(entry);
      } else if (r.delivered_at) {
        deliveredTo.push(entry);
      } else {
        pending.push(entry);
      }
    }

    const sentDate = toUtcDate(msg.created_at, msg.created_at_ms);
    res.status(200).json({
      message: {
        _id: String(msg.id),
        body: msg.body || '',
        attachmentName: msg.attachment_name || '',
        sentAt: sentDate ? sentDate.toISOString() : msg.created_at,
        sentIst: formatIstDateTime(sentDate),
      },
      sender: {
        userId: String(msg.sender_id),
        name: msg.sender_name,
        role: msg.sender_role,
        avatarUrl: msg.sender_avatar || '',
        department: msg.sender_department || (msg.sender_role === 'admin' ? 'Administration' : ''),
        employeeCode: msg.sender_code || '',
        sentAt: sentDate ? sentDate.toISOString() : msg.created_at,
        sentIst: formatIstDateTime(sentDate),
      },
      readBy,
      deliveredTo,
      pending,
      counts: {
        total: receiptRows.length,
        read: readBy.length,
        delivered: deliveredTo.length,
        pending: pending.length,
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/chat/files/:messageId/download — participant-only authenticated file download
router.get('/files/:messageId/download', authenticate, async (req, res) => {
  try {
    const messageId = Number(req.params.messageId);
    const rows = await query('SELECT * FROM messages WHERE id = ? LIMIT 1', [messageId]);
    const msg = rows[0];
    if (!msg || !msg.attachment_path) {
      return res.status(404).json({ message: 'Attachment not found' });
    }

    const membership = await assertParticipant(msg.conversation_id, req.user.id);
    if (!membership) {
      return res.status(403).json({ message: 'Forbidden: you cannot access this file' });
    }

    const safeFileName = path.basename(msg.attachment_path);
    const fullPath = path.join(UPLOAD_DIR, safeFileName);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ message: 'File missing on server storage' });
    }

    if (req.query.inline === '1' && String(msg.attachment_mime || '').startsWith('image/')) {
      res.setHeader('Content-Type', msg.attachment_mime);
      return res.sendFile(fullPath);
    }

    res.download(fullPath, msg.attachment_name || safeFileName);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// PATCH /api/chat/conversations/:id/read
router.patch('/conversations/:id/read', authenticate, requireConversationParticipant, async (req, res) => {
  try {
    await markConversationMessagesSeen(Number(req.params.id), req.user.id, req.app.get('io'));
    res.status(200).json({ message: 'Marked as read' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/chat/unread-count
router.get('/unread-count', authenticate, async (req, res) => {
  try {
    const rows = await query(
      `SELECT COUNT(*) AS total
       FROM messages m
       JOIN conversation_participants cp ON cp.conversation_id = m.conversation_id AND cp.user_id = ?
       WHERE m.sender_id <> ?
         AND (cp.last_read_at IS NULL OR m.created_at > cp.last_read_at)`,
      [req.user.id, req.user.id]
    );
    res.status(200).json({ unreadCount: Number(rows[0]?.total || 0) });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
