import React, { useEffect, useState } from 'react';
import {
  X,
  ArrowLeft,
  Users,
  Pencil,
  Check,
  Image as ImageIcon,
  FileText,
  Link2,
  Download,
  ChevronRight,
  UserPlus,
  Search,
  Shield,
  ShieldOff,
  UserMinus,
  MessageSquare,
  LogOut,
  MoreVertical,
} from 'lucide-react';
import SquareAvatar from './SquareAvatar';
import Modal from './Modal';
import { chatAPI } from '../services/api';
import { FormattedText } from '../utils/linkify';

function MediaThumbnail({ item, onDownload }) {
  const [src, setSrc] = useState(null);

  useEffect(() => {
    let active = true;
    let objectUrl = null;
    chatAPI
      .fetchImagePreview(item.messageId)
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
  }, [item.messageId]);

  return (
    <button
      type="button"
      onClick={() => onDownload(item)}
      className="relative aspect-square rounded-lg overflow-hidden bg-gray-100 border border-gray-200 hover:opacity-90 transition-opacity group"
      title={`${item.name} · ${item.senderName} (${item.istDateTime})`}
    >
      {src ? (
        <img src={src} alt={item.name} className="w-full h-full object-cover" />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-gray-400">
          <ImageIcon size={20} />
        </div>
      )}
      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 flex items-center justify-center transition-colors">
        <Download size={16} className="text-white opacity-0 group-hover:opacity-100" />
      </div>
    </button>
  );
}

const formatBytes = (bytes) => {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export default function GroupInfoPanel({
  group,
  currentUserId,
  allUsers,
  onClose,
  onGroupUpdated,
  onExitedGroup,
  onStartDirectChat,
}) {
  const isAdmin = Boolean(group?.myIsAdmin);
  const [view, setView] = useState('info'); // 'info' | 'media'
  const [mediaTab, setMediaTab] = useState('media'); // 'media' | 'docs' | 'links'
  const [mediaData, setMediaData] = useState({ media: [], docs: [], links: [] });
  const [loadingMedia, setLoadingMedia] = useState(false);

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(group?.name || '');
  const [editingDesc, setEditingDesc] = useState(false);
  const [descDraft, setDescDraft] = useState(group?.description || '');
  const [savingMeta, setSavingMeta] = useState(false);

  const [memberSearchOpen, setMemberSearchOpen] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [openMenuUserId, setOpenMenuUserId] = useState(null);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addSearch, setAddSearch] = useState('');
  const [selectedToAdd, setSelectedToAdd] = useState([]);
  const [addingMembers, setAddingMembers] = useState(false);

  const [actionBusyId, setActionBusyId] = useState(null);
  const [exiting, setExiting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setNameDraft(group?.name || '');
    setDescDraft(group?.description || '');
    setEditingName(false);
    setEditingDesc(false);
    setOpenMenuUserId(null);
    setError('');
  }, [group?._id, group?.name, group?.description]);

  const loadMedia = async () => {
    if (!group?._id) return;
    try {
      setLoadingMedia(true);
      const res = await chatAPI.getConversationMedia(group._id);
      setMediaData(res.data || { media: [], docs: [], links: [] });
    } catch {
      setMediaData({ media: [], docs: [], links: [] });
    } finally {
      setLoadingMedia(false);
    }
  };

  useEffect(() => {
    loadMedia();
  }, [group?._id]);

  const handleSaveName = async () => {
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      setError('Group name cannot be empty.');
      return;
    }
    try {
      setSavingMeta(true);
      setError('');
      const res = await chatAPI.updateGroupMembers(group._id, {
        name: trimmed,
        description: group.description || '',
      });
      onGroupUpdated(res.data);
      setEditingName(false);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update group name');
    } finally {
      setSavingMeta(false);
    }
  };

  const handleSaveDescription = async () => {
    try {
      setSavingMeta(true);
      setError('');
      const res = await chatAPI.updateGroupMembers(group._id, {
        name: group.name,
        description: descDraft.trim(),
      });
      onGroupUpdated(res.data);
      setEditingDesc(false);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update description');
    } finally {
      setSavingMeta(false);
    }
  };

  const handleToggleAdmin = async (member) => {
    setOpenMenuUserId(null);
    try {
      setActionBusyId(member.userId);
      setError('');
      const res = await chatAPI.setGroupMemberAdmin(group._id, member.userId, !member.isAdmin);
      onGroupUpdated(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update admin role');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRemoveMember = async (member) => {
    setOpenMenuUserId(null);
    if (!window.confirm(`Remove ${member.name} from "${group.name}"?`)) return;
    try {
      setActionBusyId(member.userId);
      setError('');
      const res = await chatAPI.removeGroupMember(group._id, member.userId);
      onGroupUpdated(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to remove member');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleAddMembers = async () => {
    if (!selectedToAdd.length) return;
    try {
      setAddingMembers(true);
      setError('');
      const res = await chatAPI.addGroupMembers(group._id, selectedToAdd);
      onGroupUpdated(res.data);
      setSelectedToAdd([]);
      setAddSearch('');
      setIsAddModalOpen(false);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add members');
    } finally {
      setAddingMembers(false);
    }
  };

  const handleExitGroup = async () => {
    if (!window.confirm(`Exit "${group.name}"? You will no longer receive messages from this group.`)) {
      return;
    }
    try {
      setExiting(true);
      setError('');
      await chatAPI.exitGroup(group._id);
      onExitedGroup(group._id);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to exit group');
    } finally {
      setExiting(false);
    }
  };

  const handleDownloadFile = async (item) => {
    try {
      const res = await chatAPI.downloadFile(item.messageId);
      const url = URL.createObjectURL(res.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = item.name || 'attachment';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError('Failed to download file');
    }
  };

  const currentMemberIds = new Set((group?.members || []).map((m) => String(m.userId)));
  const availableToAdd = (allUsers || []).filter((u) => {
    if (currentMemberIds.has(String(u.userId))) return false;
    const q = addSearch.trim().toLowerCase();
    if (!q) return true;
    return [u.name, u.department, u.employeeCode, u.email].some((v) =>
      String(v || '').toLowerCase().includes(q)
    );
  });

  const filteredMembers = (group?.members || []).filter((m) => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return true;
    return [m.name, m.department, m.employeeCode, m.email].some((v) =>
      String(v || '').toLowerCase().includes(q)
    );
  });

  const totalMediaCount =
    (mediaData.media?.length || 0) +
    (mediaData.docs?.length || 0) +
    (mediaData.links?.length || 0);

  return (
    <div className="flex flex-col h-full bg-gray-100 border-l border-gray-200">
      {/* Top Bar */}
      <div className="px-4 py-3.5 bg-white border-b border-gray-200 flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={() => (view === 'media' ? setView('info') : onClose())}
          className="p-1.5 -ml-1 rounded-lg hover:bg-gray-100 text-gray-600 transition-colors"
          aria-label={view === 'media' ? 'Back to group info' : 'Close group info'}
        >
          {view === 'media' ? <ArrowLeft size={18} /> : <X size={18} />}
        </button>
        <h3 className="text-sm font-bold text-gray-800">
          {view === 'media' ? 'Media, links and docs' : 'Group info'}
        </h3>
      </div>

      {error && (
        <div className="mx-3 mt-3 px-3 py-2 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
          {error}
        </div>
      )}

      {view === 'info' ? (
        <div className="flex-1 overflow-y-auto space-y-2.5 pb-6">
          {/* Group Identity Card */}
          <div className="bg-white px-5 py-6 flex flex-col items-center text-center shadow-sm">
            <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-renvora-blue to-renvora-cyan flex items-center justify-center text-white shadow-md mb-4">
              <Users size={36} />
            </div>

            {editingName && isAdmin ? (
              <div className="w-full flex items-center gap-2">
                <input
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveName();
                    if (e.key === 'Escape') {
                      setNameDraft(group.name);
                      setEditingName(false);
                    }
                  }}
                  autoFocus
                  className="flex-1 px-3 py-1.5 text-sm font-semibold border-b-2 border-renvora-blue focus:outline-none text-center"
                />
                <button
                  type="button"
                  disabled={savingMeta}
                  onClick={handleSaveName}
                  className="p-1.5 rounded-lg bg-renvora-blue text-white hover:bg-renvora-deep disabled:opacity-50"
                  title="Save name"
                >
                  <Check size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNameDraft(group.name);
                    setEditingName(false);
                  }}
                  className="p-1.5 rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200"
                  title="Cancel"
                >
                  <X size={15} />
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-2 max-w-full">
                <h2 className="text-lg font-bold text-gray-900 break-words">{group.name}</h2>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setNameDraft(group.name);
                      setEditingName(true);
                    }}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-renvora-blue hover:bg-blue-50 transition-colors shrink-0"
                    title="Edit group name"
                  >
                    <Pencil size={14} />
                  </button>
                )}
              </div>
            )}

            <p className="text-xs text-gray-500 mt-1">
              Group · {group.memberCount} participant{group.memberCount === 1 ? '' : 's'}
            </p>
            {group.createdDate && (
              <p className="text-[11px] text-gray-400 mt-0.5">Created {group.createdDate}</p>
            )}
          </div>

          {/* Description Card */}
          <div className="bg-white px-5 py-4 shadow-sm">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold text-gray-500">Description</span>
              {isAdmin && !editingDesc && (
                <button
                  type="button"
                  onClick={() => {
                    setDescDraft(group.description || '');
                    setEditingDesc(true);
                  }}
                  className="p-1 rounded-md text-gray-400 hover:text-renvora-blue hover:bg-blue-50 transition-colors"
                  title="Edit description"
                >
                  <Pencil size={14} />
                </button>
              )}
            </div>

            {editingDesc && isAdmin ? (
              <div className="space-y-2">
                <textarea
                  rows={3}
                  value={descDraft}
                  onChange={(e) => setDescDraft(e.target.value)}
                  placeholder="Write a group description..."
                  autoFocus
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue resize-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDescDraft(group.description || '');
                      setEditingDesc(false);
                    }}
                    className="px-3 py-1 text-xs font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-md"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={savingMeta}
                    onClick={handleSaveDescription}
                    className="px-3 py-1 text-xs font-medium text-white bg-renvora-blue hover:bg-renvora-deep disabled:opacity-50 rounded-md"
                  >
                    {savingMeta ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
            ) : group.description ? (
              <FormattedText text={group.description} className="text-sm text-gray-800" />
            ) : (
              <p
                className={`text-sm ${
                  isAdmin ? 'text-renvora-blue cursor-pointer hover:underline' : 'text-gray-400 italic'
                }`}
                onClick={() => isAdmin && setEditingDesc(true)}
              >
                {isAdmin ? 'Add group description' : 'No description added'}
              </p>
            )}
          </div>

          {/* Media, Links and Docs Preview Card */}
          <div className="bg-white shadow-sm">
            <button
              type="button"
              onClick={() => {
                setView('media');
                loadMedia();
              }}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-gray-50 transition-colors"
            >
              <span className="text-xs font-semibold text-gray-600">Media, links and docs</span>
              <span className="flex items-center gap-1 text-xs font-semibold text-gray-500">
                {totalMediaCount}
                <ChevronRight size={16} />
              </span>
            </button>

            {mediaData.media?.length > 0 && (
              <div className="px-5 pb-4 grid grid-cols-3 gap-1.5">
                {mediaData.media.slice(0, 3).map((item) => (
                  <MediaThumbnail key={item.messageId} item={item} onDownload={handleDownloadFile} />
                ))}
              </div>
            )}
          </div>

          {/* Participants Card */}
          <div className="bg-white shadow-sm py-3">
            <div className="px-5 pb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-gray-500">
                {group.memberCount} participant{group.memberCount === 1 ? '' : 's'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setMemberSearchOpen((prev) => !prev);
                  if (memberSearchOpen) setMemberSearch('');
                }}
                className="p-1 rounded-md text-gray-400 hover:text-renvora-blue hover:bg-blue-50"
                title="Search participants"
              >
                <Search size={15} />
              </button>
            </div>

            {memberSearchOpen && (
              <div className="px-5 pb-2">
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Search participants..."
                  className="w-full px-3 py-1.5 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
                />
              </div>
            )}

            {/* Add Member Button (Group Admins Only) */}
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setSelectedToAdd([]);
                  setAddSearch('');
                  setIsAddModalOpen(true);
                }}
                className="w-full px-5 py-2.5 flex items-center gap-3 hover:bg-gray-50 transition-colors text-left"
              >
                <div className="w-9 h-9 rounded-full bg-renvora-blue text-white flex items-center justify-center shrink-0">
                  <UserPlus size={16} />
                </div>
                <span className="text-sm font-semibold text-gray-800">Add member</span>
              </button>
            )}

            <div className="divide-y divide-gray-50">
              {filteredMembers.map((member) => {
                const isSelf = String(member.userId) === String(currentUserId);
                const isBusy = String(actionBusyId) === String(member.userId);
                const menuOpen = String(openMenuUserId) === String(member.userId);

                return (
                  <div
                    key={member.userId}
                    className="relative px-5 py-2.5 flex items-center justify-between gap-2 hover:bg-gray-50 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="relative shrink-0">
                        <SquareAvatar src={member.avatarUrl} name={member.name} size="sm" />
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-white ${
                            member.online ? 'bg-green-500' : 'bg-gray-300'
                          }`}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-sm font-medium text-gray-800 truncate">
                            {isSelf ? 'You' : member.name}
                          </p>
                          {member.isAdmin && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-green-100 text-green-700 shrink-0">
                              Group Admin
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-gray-500 truncate">
                          {member.role === 'admin'
                            ? 'Administrator'
                            : [member.employeeCode, member.department].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                    </div>

                    {!isSelf && (
                      <div className="shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setOpenMenuUserId(menuOpen ? null : member.userId)}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-200/70 transition-colors"
                          title="Member actions"
                        >
                          <MoreVertical size={16} />
                        </button>

                        {menuOpen && (
                          <div className="absolute right-5 top-11 w-48 bg-white border border-gray-200 rounded-lg shadow-xl py-1 z-30 text-xs">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuUserId(null);
                                onStartDirectChat(member);
                              }}
                              className="w-full px-3 py-2 flex items-center gap-2 hover:bg-gray-50 text-gray-700 text-left"
                            >
                              <MessageSquare size={14} className="text-renvora-blue" />
                              Message {member.name.split(' ')[0]}
                            </button>

                            {isAdmin && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleToggleAdmin(member)}
                                  className="w-full px-3 py-2 flex items-center gap-2 hover:bg-gray-50 text-gray-700 text-left"
                                >
                                  {member.isAdmin ? (
                                    <>
                                      <ShieldOff size={14} className="text-amber-600" />
                                      Dismiss as admin
                                    </>
                                  ) : (
                                    <>
                                      <Shield size={14} className="text-green-600" />
                                      Make group admin
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveMember(member)}
                                  className="w-full px-3 py-2 flex items-center gap-2 hover:bg-red-50 text-red-600 text-left border-t border-gray-100"
                                >
                                  <UserMinus size={14} />
                                  Remove from group
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Exit Group Card */}
          <div className="bg-white shadow-sm">
            <button
              type="button"
              disabled={exiting}
              onClick={handleExitGroup}
              className="w-full px-5 py-3.5 flex items-center gap-3 text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
            >
              <LogOut size={18} />
              <span className="text-sm font-semibold">
                {exiting ? 'Exiting...' : 'Exit group'}
              </span>
            </button>
          </div>
        </div>
      ) : (
        /* Media, Links and Docs Sub-View */
        <div className="flex-1 flex flex-col min-h-0 bg-white">
          <div className="grid grid-cols-3 border-b border-gray-200 shrink-0">
            {[
              { id: 'media', label: `Media (${mediaData.media?.length || 0})` },
              { id: 'docs', label: `Docs (${mediaData.docs?.length || 0})` },
              { id: 'links', label: `Links (${mediaData.links?.length || 0})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMediaTab(tab.id)}
                className={`py-2.5 text-xs font-semibold border-b-2 transition-colors ${
                  mediaTab === tab.id
                    ? 'border-renvora-blue text-renvora-blue'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3">
            {loadingMedia ? (
              <div className="text-center text-xs text-gray-400 py-10">Loading...</div>
            ) : mediaTab === 'media' ? (
              mediaData.media?.length > 0 ? (
                <div className="grid grid-cols-3 gap-2">
                  {mediaData.media.map((item) => (
                    <MediaThumbnail
                      key={item.messageId}
                      item={item}
                      onDownload={handleDownloadFile}
                    />
                  ))}
                </div>
              ) : (
                <div className="text-center text-xs text-gray-400 py-10">No media shared yet</div>
              )
            ) : mediaTab === 'docs' ? (
              mediaData.docs?.length > 0 ? (
                <div className="space-y-2">
                  {mediaData.docs.map((item) => (
                    <div
                      key={item.messageId}
                      className="p-2.5 border border-gray-200 rounded-lg flex items-center justify-between gap-2 hover:bg-gray-50"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded bg-blue-50 text-renvora-blue flex items-center justify-center shrink-0">
                          <FileText size={16} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-gray-800 truncate">{item.name}</p>
                          <p className="text-[10px] text-gray-500 truncate">
                            {formatBytes(item.size)} · {item.senderName} · {item.istDate} {item.istTime}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadFile(item)}
                        className="p-1.5 rounded-lg text-renvora-blue hover:bg-blue-50 shrink-0"
                        title="Download"
                      >
                        <Download size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center text-xs text-gray-400 py-10">No documents shared yet</div>
              )
            ) : mediaData.links?.length > 0 ? (
              <div className="space-y-2">
                {mediaData.links.map((item, idx) => (
                  <a
                    key={`${item.messageId}-${idx}`}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block p-2.5 border border-gray-200 rounded-lg hover:bg-blue-50/40 transition-colors"
                  >
                    <div className="flex items-start gap-2">
                      <Link2 size={14} className="text-renvora-blue shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-renvora-blue break-all underline">
                          {item.url}
                        </p>
                        <p className="text-[10px] text-gray-500 mt-0.5">
                          {item.senderName} · {item.istDate} {item.istTime}
                        </p>
                      </div>
                    </div>
                  </a>
                ))}
              </div>
            ) : (
              <div className="text-center text-xs text-gray-400 py-10">No links shared yet</div>
            )}
          </div>
        </div>
      )}

      {/* Add Members Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title={`Add members to ${group.name}`}
      >
        <div className="space-y-4">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-2.5 text-gray-400" />
            <input
              type="text"
              value={addSearch}
              onChange={(e) => setAddSearch(e.target.value)}
              placeholder="Search by name, ID, or department..."
              className="w-full pl-8 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            />
          </div>

          <div className="max-h-60 overflow-y-auto border border-gray-200 rounded-lg divide-y divide-gray-100">
            {availableToAdd.length > 0 ? (
              availableToAdd.map((u) => {
                const checked = selectedToAdd.includes(u.userId);
                return (
                  <label
                    key={u.userId}
                    className={`flex items-center justify-between px-3 py-2.5 text-sm cursor-pointer ${
                      checked ? 'bg-blue-50/60' : 'hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedToAdd((prev) =>
                            prev.includes(u.userId)
                              ? prev.filter((id) => id !== u.userId)
                              : [...prev, u.userId]
                          )
                        }
                        className="w-4 h-4 text-renvora-blue rounded shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-medium text-gray-800 truncate">{u.name}</p>
                        <p className="text-xs text-gray-500 truncate">
                          {u.role === 'admin'
                            ? 'Admin'
                            : [u.employeeCode, u.department].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                    </div>
                  </label>
                );
              })
            ) : (
              <div className="p-6 text-center text-xs text-gray-500">
                Everyone is already in this group or no matches found.
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsAddModalOpen(false)}
              className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 text-sm font-medium hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={addingMembers || selectedToAdd.length === 0}
              onClick={handleAddMembers}
              className="px-4 py-2 bg-renvora-blue hover:bg-renvora-deep disabled:opacity-50 text-white text-sm font-medium rounded-lg"
            >
              {addingMembers ? 'Adding...' : `Add (${selectedToAdd.length})`}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
