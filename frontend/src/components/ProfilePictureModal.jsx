import React, { useEffect, useState } from 'react';
import { Camera, Trash2, Upload, AlertCircle, CheckCircle2, Loader } from 'lucide-react';
import Modal from './Modal';
import SquareAvatar from './SquareAvatar';
import { authAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';

const cropImageToSquareFile = (file, targetSize = 400) =>
  new Promise((resolve) => {
    if (file.type === 'image/gif') {
      resolve(file);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const side = Math.min(img.width, img.height);
        const sx = Math.max(0, Math.floor((img.width - side) / 2));
        const sy = Math.max(0, Math.floor((img.height - side) / 2));

        const canvas = document.createElement('canvas');
        canvas.width = targetSize;
        canvas.height = targetSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }

        ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);
        const outType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob) {
              resolve(file);
              return;
            }
            const ext = outType === 'image/png' ? 'png' : 'jpg';
            resolve(new File([blob], `avatar.${ext}`, { type: outType }));
          },
          outType,
          0.88
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });

export default function ProfilePictureModal({ isOpen, onClose }) {
  const { user, refreshUser } = useAuth();
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (!file) {
      setPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (isOpen) {
      setFile(null);
      setError('');
      setSuccess('');
    }
  }, [isOpen]);

  const handleFileSelect = (e) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(picked.type)) {
      setError('Please choose a JPG, PNG, WebP, or GIF image.');
      return;
    }
    if (picked.size > 5 * 1024 * 1024) {
      setError('Image must be 5 MB or smaller.');
      return;
    }
    setError('');
    setSuccess('');
    setFile(picked);
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) return;
    try {
      setSaving(true);
      setError('');
      const squareFile = await cropImageToSquareFile(file, 400);
      await authAPI.updateProfilePicture(squareFile);
      await refreshUser();
      setFile(null);
      setSuccess('Profile picture updated!');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to upload profile picture');
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    try {
      setSaving(true);
      setError('');
      await authAPI.removeProfilePicture();
      await refreshUser();
      setFile(null);
      setSuccess('Profile picture removed.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to remove profile picture');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Update Profile Picture">
      <form onSubmit={handleUpload} className="space-y-5">
        {error && (
          <div className="flex items-center gap-2.5 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
            <AlertCircle size={18} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="flex items-center gap-2.5 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-700">
            <CheckCircle2 size={18} className="shrink-0" />
            <span>{success}</span>
          </div>
        )}

        <div className="flex flex-col items-center gap-3 py-2">
          <SquareAvatar
            src={previewUrl || user?.avatarUrl}
            name={user?.name}
            size="xl"
            className="shadow-md"
          />
          <div className="text-center">
            <p className="text-sm font-semibold text-gray-800">{user?.name}</p>
            <p className="text-xs text-gray-500 capitalize">
              {user?.role} · Square crop (400×400)
            </p>
          </div>
        </div>

        <div>
          <label className="flex items-center justify-center gap-2 w-full px-4 py-3 border-2 border-dashed border-gray-300 hover:border-renvora-blue rounded-xl cursor-pointer transition-colors text-sm font-medium text-gray-700 hover:text-renvora-blue">
            <Camera size={18} />
            <span>{file ? file.name : 'Choose an image (auto-cropped square, max 5 MB)'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleFileSelect}
              disabled={saving}
              className="hidden"
            />
          </label>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2">
          {user?.avatarUrl ? (
            <button
              type="button"
              onClick={handleRemove}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
            >
              <Trash2 size={16} />
              Remove
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={!file || saving}
              className="inline-flex items-center gap-2 px-4 py-2 bg-renvora-blue hover:bg-renvora-deep disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors"
            >
              {saving ? (
                <>
                  <Loader size={16} className="animate-spin" />
                  Uploading...
                </>
              ) : (
                <>
                  <Upload size={16} />
                  Save Picture
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
