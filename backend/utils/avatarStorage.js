import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const getChatUploadDir = () =>
  process.env.UPLOAD_DIR
    ? path.resolve(process.env.UPLOAD_DIR)
    : path.resolve(__dirname, '..', 'uploads', 'chat');

export const getAvatarUploadDir = () => {
  if (process.env.AVATAR_DIR) {
    return path.resolve(process.env.AVATAR_DIR);
  }
  return path.resolve(getChatUploadDir(), '..', 'avatars');
};

export const ensureAvatarDir = () => {
  const dir = getAvatarUploadDir();
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};

const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

export const saveAvatarFile = ({ buffer, mimeType, userId }) => {
  const dir = ensureAvatarDir();
  const ext = MIME_TO_EXT[String(mimeType || '').toLowerCase()] || '.jpg';
  const fileName = `avatar-${userId}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}${ext}`;
  const fullPath = path.join(dir, fileName);
  fs.writeFileSync(fullPath, buffer);
  return {
    fileName,
    avatarUrl: `/api/auth/avatars/${fileName}`,
  };
};

export const deleteAvatarFile = (fileNameOrUrl) => {
  if (!fileNameOrUrl) return;
  const safeName = path.basename(String(fileNameOrUrl));
  if (!safeName) return;
  const fullPath = path.join(getAvatarUploadDir(), safeName);
  try {
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  } catch {
    // Ignore file cleanup errors
  }
};

export const getDirectoryStats = (dirPath) => {
  if (!fs.existsSync(dirPath)) {
    return { path: dirPath, exists: false, fileCount: 0, totalBytes: 0 };
  }
  let fileCount = 0;
  let totalBytes = 0;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isFile()) {
      fileCount += 1;
      try {
        totalBytes += fs.statSync(path.join(dirPath, entry.name)).size;
      } catch {
        // Ignore stat error on transient files
      }
    }
  }
  return { path: dirPath, exists: true, fileCount, totalBytes };
};
