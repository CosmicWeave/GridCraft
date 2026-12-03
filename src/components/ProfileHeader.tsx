import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  Grid3X3,
  LayoutGrid,
  Plus,
  Share2,
  X,
} from 'lucide-react';
import { GridTabMode, ProfileData, ProfileWorkspace } from '../types';

interface ProfileHeaderProps {
  profile: ProfileData;
  postCount: number;
  activeTab: GridTabMode;
  workspaces: ProfileWorkspace[];
  activeWorkspaceId: string;
  onTabChange: (tab: GridTabMode) => void;
  onUpdateProfile: (updates: Partial<ProfileData>) => void;
  onUpdateAvatar: (file: File) => void;
  onRemoveAvatar: () => void;
  onOpenShare: () => void;
  onSwitchWorkspace: (workspaceId: string) => void;
  onRequestCreateWorkspace: () => void;
}

export const ProfileHeader: React.FC<ProfileHeaderProps> = ({
  profile,
  postCount,
  activeTab,
  workspaces,
  activeWorkspaceId,
  onTabChange,
  onUpdateProfile,
  onUpdateAvatar,
  onRemoveAvatar,
  onOpenShare,
  onSwitchWorkspace,
  onRequestCreateWorkspace,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);
  const [avatarDragOver, setAvatarDragOver] = useState(false);
  const [draft, setDraft] = useState<ProfileData>(profile);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const switcherRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setIsEditing(false);
    setIsSwitcherOpen(false);
    setDraft(profile);
  }, [activeWorkspaceId, profile]);

  useEffect(() => {
    if (!isSwitcherOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setIsSwitcherOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isSwitcherOpen]);

  const startEditing = () => {
    setIsSwitcherOpen(false);
    setDraft(profile);
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setDraft(profile);
    setIsEditing(false);
  };

  const saveEditing = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    onUpdateProfile({
      handle: draft.handle.trim().replace(/^@+/, '') || 'atelier.nord',
      displayName: draft.displayName.trim() || 'Atelier Nord',
      category: draft.category.trim(),
      bio: draft.bio.trimEnd(),
      website: draft.website.trim(),
      followersLabel: draft.followersLabel.trim() || '0',
      followingLabel: draft.followingLabel.trim() || '0',
    });
    setIsEditing(false);
  };

  const handleAvatarFile = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (file.type.startsWith('image/')) {
      onUpdateAvatar(file);
    }
  };

  const getInitials = (p: ProfileData) =>
    (p.displayName || p.handle || 'GC')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase() ?? '')
      .join('');

  const initials = getInitials(profile);

  return (
    <div className="bg-white">
      {/* Top Profile Bar */}
      <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3 border-b border-zinc-100">
        <div ref={switcherRef} className="relative min-w-0">
          <button
            type="button"
            onClick={() => setIsSwitcherOpen((open) => !open)}
            aria-expanded={isSwitcherOpen}
            aria-haspopup="menu"
            className="group flex items-center gap-1.5 text-left min-h-[36px] min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0095F6] rounded-md px-1.5 -ml-1.5 hover:bg-zinc-50 transition-colors cursor-pointer"
            title="Switch profile"
          >
            <span className="font-display text-[17px] font-bold tracking-tight text-zinc-950 truncate max-w-[200px]">
              {profile.handle}
            </span>
            <ChevronDown
              className={`w-4 h-4 text-zinc-600 shrink-0 transition-transform duration-150 ${
                isSwitcherOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {isSwitcherOpen && (
            <div
              role="menu"
              className="absolute left-0 top-full mt-1.5 w-64 bg-white border border-zinc-200 rounded-xl shadow-lg z-30 py-1.5"
            >
              <div className="px-3 py-1.5 text-[11px] font-medium text-zinc-400">
                Profiles ({workspaces.length})
              </div>
              <div className="max-h-60 overflow-y-auto">
                {workspaces.map((ws) => {
                  const isActive = ws.id === activeWorkspaceId;
                  return (
                    <button
                      key={ws.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onSwitchWorkspace(ws.id);
                        setIsSwitcherOpen(false);
                      }}
                      className={`w-full px-3 py-2 flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                        isActive ? 'bg-zinc-50' : 'hover:bg-zinc-50'
                      }`}
                    >
                      <div className="w-8 h-8 rounded-full bg-zinc-100 border border-zinc-200 overflow-hidden flex items-center justify-center shrink-0">
                        {ws.profile.avatarUrl ? (
                          <img
                            src={ws.profile.avatarUrl}
                            alt={ws.profile.handle}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-[11px] font-semibold text-zinc-600">
                            {getInitials(ws.profile) || 'GC'}
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-semibold text-zinc-950 truncate">
                          {ws.profile.handle}
                        </div>
                        <div className="text-[11px] text-zinc-500 truncate tabular-nums">
                          {ws.posts.length} {ws.posts.length === 1 ? 'post' : 'posts'}
                        </div>
                      </div>
                      {isActive && <Check className="w-4 h-4 text-[#0095F6] shrink-0" />}
                    </button>
                  );
                })}
              </div>
              <div className="mt-1 pt-1 border-t border-zinc-100 px-1.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsSwitcherOpen(false);
                    onRequestCreateWorkspace();
                  }}
                  className="w-full px-2.5 py-2 rounded-lg flex items-center gap-2 text-xs font-medium text-[#0095F6] hover:bg-[#0095F6]/5 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add New Profile</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isEditing ? (
            <>
              <button
                type="button"
                onClick={startEditing}
                className="px-3.5 py-1.5 text-xs font-medium text-zinc-800 bg-zinc-100 hover:bg-zinc-200/80 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Edit Profile
              </button>
              <button
                type="button"
                onClick={onOpenShare}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-zinc-800 bg-zinc-100 hover:bg-zinc-200/80 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>
            </>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={cancelEditing}
                className="px-3 py-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-900 bg-zinc-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => saveEditing()}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#0095F6] hover:bg-[#0081D6] rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Save
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Profile Identity Section */}
      <div className="px-5 pt-5 pb-4">
        <div className="flex items-center gap-6 sm:gap-8">
          {/* Editable Avatar */}
          <div className="relative shrink-0">
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                handleAvatarFile(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes('Files')) {
                  e.preventDefault();
                  e.stopPropagation();
                  setAvatarDragOver(true);
                }
              }}
              onDragLeave={() => {
                setAvatarDragOver(false);
              }}
              onDrop={(e) => {
                if (e.dataTransfer.files?.length > 0) {
                  e.preventDefault();
                  e.stopPropagation();
                  setAvatarDragOver(false);
                  handleAvatarFile(e.dataTransfer.files);
                }
              }}
              aria-label="Upload profile avatar"
              className={`group relative w-20 h-20 sm:w-22 sm:h-22 rounded-full p-[3px] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0095F6] ${
                avatarDragOver
                  ? 'ring-2 ring-[#0095F6] bg-[#0095F6]/10 scale-105'
                  : 'ring-1 ring-zinc-200 bg-white hover:ring-zinc-400'
              }`}
            >
              <div className="w-full h-full rounded-full overflow-hidden bg-zinc-100 flex items-center justify-center relative">
                {profile.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt={`${profile.displayName} avatar`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="font-display text-xl font-semibold tracking-tight text-zinc-700 select-none">
                    {initials || 'GC'}
                  </span>
                )}
                <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <Camera className="w-5 h-5 text-white" />
                </div>
              </div>
            </button>

            {isEditing && profile.avatarUrl && (
              <button
                type="button"
                onClick={onRemoveAvatar}
                aria-label="Remove avatar"
                className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-zinc-900 text-white flex items-center justify-center shadow-sm hover:bg-zinc-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Stats Row */}
          <div className="flex-1 min-w-0">
            <div className="grid grid-cols-3 gap-2 text-center sm:text-left">
              <div className="py-1">
                <div className="text-[16px] sm:text-[17px] font-semibold text-zinc-950 tabular-nums leading-tight">
                  {postCount}
                </div>
                <div className="text-[13px] text-zinc-500 leading-tight mt-0.5">posts</div>
              </div>

              {isEditing ? (
                <label className="block">
                  <input
                    type="text"
                    value={draft.followersLabel}
                    onChange={(e) => setDraft({ ...draft, followersLabel: e.target.value })}
                    className="w-full text-[15px] font-semibold text-zinc-950 tabular-nums bg-zinc-50 border border-zinc-300 rounded-md px-2 py-0.5 focus:outline-none focus:border-[#0095F6]"
                    aria-label="Followers count"
                  />
                  <span className="block text-[12px] text-zinc-500 mt-0.5">followers</span>
                </label>
              ) : (
                <button
                  type="button"
                  onClick={startEditing}
                  className="text-center sm:text-left py-1 rounded-md hover:bg-zinc-50 transition-colors cursor-pointer"
                  title="Click to edit follower count"
                >
                  <div className="text-[16px] sm:text-[17px] font-semibold text-zinc-950 tabular-nums leading-tight">
                    {profile.followersLabel}
                  </div>
                  <div className="text-[13px] text-zinc-500 leading-tight mt-0.5">followers</div>
                </button>
              )}

              {isEditing ? (
                <label className="block">
                  <input
                    type="text"
                    value={draft.followingLabel}
                    onChange={(e) => setDraft({ ...draft, followingLabel: e.target.value })}
                    className="w-full text-[15px] font-semibold text-zinc-950 tabular-nums bg-zinc-50 border border-zinc-300 rounded-md px-2 py-0.5 focus:outline-none focus:border-[#0095F6]"
                    aria-label="Following count"
                  />
                  <span className="block text-[12px] text-zinc-500 mt-0.5">following</span>
                </label>
              ) : (
                <button
                  type="button"
                  onClick={startEditing}
                  className="text-center sm:text-left py-1 rounded-md hover:bg-zinc-50 transition-colors cursor-pointer"
                  title="Click to edit following count"
                >
                  <div className="text-[16px] sm:text-[17px] font-semibold text-zinc-950 tabular-nums leading-tight">
                    {profile.followingLabel}
                  </div>
                  <div className="text-[13px] text-zinc-500 leading-tight mt-0.5">following</div>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Display Name, Category, Bio, Website */}
        {!isEditing ? (
          <div
            onClick={startEditing}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                startEditing();
              }
            }}
            className="mt-3.5 text-left rounded-lg p-1.5 -m-1.5 hover:bg-zinc-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0095F6]"
            title="Click to edit name and bio"
          >
            <div className="text-[14px] font-semibold text-zinc-950 leading-snug">
              {profile.displayName}
            </div>
            {profile.category && (
              <div className="text-[13px] text-zinc-500 leading-snug mt-0.5">
                {profile.category}
              </div>
            )}
            {profile.bio && (
              <p className="text-[14px] text-zinc-800 whitespace-pre-line leading-snug mt-1">
                {profile.bio}
              </p>
            )}
            {profile.website && (
              <div className="text-[14px] font-medium text-[#00376B] mt-1 truncate">
                {profile.website}
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={saveEditing} className="mt-4 space-y-2.5 bg-zinc-50 border border-zinc-200 rounded-xl p-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Handle
                </label>
                <input
                  type="text"
                  value={draft.handle}
                  onChange={(e) => setDraft({ ...draft, handle: e.target.value })}
                  placeholder="atelier.nord"
                  className="w-full text-[13px] bg-white border border-zinc-200 rounded-lg px-2.5 py-1.5 text-zinc-950 focus:outline-none focus:border-[#0095F6]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  value={draft.displayName}
                  onChange={(e) => setDraft({ ...draft, displayName: e.target.value })}
                  placeholder="Atelier Nord"
                  className="w-full text-[13px] bg-white border border-zinc-200 rounded-lg px-2.5 py-1.5 text-zinc-950 focus:outline-none focus:border-[#0095F6]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Category
                </label>
                <input
                  type="text"
                  value={draft.category}
                  onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                  placeholder="Design Studio"
                  className="w-full text-[13px] bg-white border border-zinc-200 rounded-lg px-2.5 py-1.5 text-zinc-950 focus:outline-none focus:border-[#0095F6]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Website Link
                </label>
                <input
                  type="text"
                  value={draft.website}
                  onChange={(e) => setDraft({ ...draft, website: e.target.value })}
                  placeholder="ateliernord.studio"
                  className="w-full text-[13px] bg-white border border-zinc-200 rounded-lg px-2.5 py-1.5 text-zinc-950 focus:outline-none focus:border-[#0095F6]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                Bio
              </label>
              <textarea
                rows={2}
                value={draft.bio}
                onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
                placeholder="Write a short bio..."
                className="w-full text-[13px] bg-white border border-zinc-200 rounded-lg px-2.5 py-1.5 text-zinc-950 focus:outline-none focus:border-[#0095F6] resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={cancelEditing}
                className="px-3 py-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-900 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#0095F6] hover:bg-[#0081D6] rounded-lg cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Authentic Profile Grid Tab Strip */}
      <div className="grid grid-cols-2 border-t border-zinc-200">
        <button
          type="button"
          onClick={() => onTabChange('all')}
          className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition-colors border-t-2 -mt-[1px] cursor-pointer ${
            activeTab === 'all'
              ? 'border-zinc-950 text-zinc-950'
              : 'border-transparent text-zinc-400 hover:text-zinc-700'
          }`}
        >
          <Grid3X3 className="w-4 h-4" />
          <span className="whitespace-nowrap">All Posts</span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange('top9')}
          className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition-colors border-t-2 -mt-[1px] cursor-pointer ${
            activeTab === 'top9'
              ? 'border-zinc-950 text-zinc-950'
              : 'border-transparent text-zinc-400 hover:text-zinc-700'
          }`}
        >
          <LayoutGrid className="w-4 h-4" />
          <span className="whitespace-nowrap">Top 9 Preview</span>
        </button>
      </div>
    </div>
  );
};
