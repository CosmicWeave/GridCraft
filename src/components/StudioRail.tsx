import React, { useState } from 'react';
import {
  Check,
  Copy,
  CopyPlus,
  ImagePlus,
  Plus,
  RefreshCw,
  RotateCcw,
  Share2,
  Trash2,
  Undo2,
} from 'lucide-react';
import { AspectRatioMode, GutterMode, ProfileData, ProfileWorkspace } from '../types';

interface StudioRailProps {
  postCount: number;
  aspectRatio: AspectRatioMode;
  gutterSize: GutterMode;
  canUndo: boolean;
  cloudSharingEnabled: boolean;
  activeShareId: string | null;
  hasUnsavedShareChanges: boolean;
  isSharingBusy: boolean;
  workspaces: ProfileWorkspace[];
  activeWorkspaceId: string;
  onAspectRatioChange: (ratio: AspectRatioMode) => void;
  onGutterSizeChange: (gutter: GutterMode) => void;
  onOpenFilePicker: () => void;
  onDropFiles: (files: FileList) => void;
  onUndo: () => void;
  onClearGrid: () => void;
  onLoadSamples: () => void;
  onOpenShareModal: () => void;
  onQuickUpdateShareLink: () => Promise<boolean>;
  onSwitchWorkspace: (workspaceId: string) => void;
  onRequestCreateWorkspace: () => void;
  onDuplicateWorkspace: (workspaceId: string) => void;
  onDeleteWorkspace: (workspaceId: string) => void;
}

function getInitials(p: ProfileData): string {
  return (
    (p.displayName || p.handle || 'GC')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase() ?? '')
      .join('') || 'GC'
  );
}

export const StudioRail: React.FC<StudioRailProps> = ({
  postCount,
  aspectRatio,
  gutterSize,
  canUndo,
  cloudSharingEnabled,
  activeShareId,
  hasUnsavedShareChanges,
  isSharingBusy,
  workspaces,
  activeWorkspaceId,
  onAspectRatioChange,
  onGutterSizeChange,
  onOpenFilePicker,
  onDropFiles,
  onUndo,
  onClearGrid,
  onLoadSamples,
  onOpenShareModal,
  onQuickUpdateShareLink,
  onSwitchWorkspace,
  onRequestCreateWorkspace,
  onDuplicateWorkspace,
  onDeleteWorkspace,
}) => {
  const [dropActive, setDropActive] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedQuickLink, setCopiedQuickLink] = useState(false);

  const handleQuickCopy = async () => {
    if (!activeShareId) return;
    const url = `${window.location.origin}/?grid=${encodeURIComponent(activeShareId)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedQuickLink(true);
      window.setTimeout(() => setCopiedQuickLink(false), 1800);
    } catch {
      onOpenShareModal();
    }
  };

  return (
    <aside id="studio-controls" className="w-full lg:w-[340px] shrink-0 space-y-5">
      {/* Multi-Profile Switcher Card */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="font-display text-sm font-semibold text-zinc-950">
              Profiles
            </h2>
            <span className="text-xs text-zinc-400 tabular-nums">
              {workspaces.length}
            </span>
          </div>
          <button
            type="button"
            onClick={onRequestCreateWorkspace}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0095F6] hover:bg-[#0095F6]/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Profile</span>
          </button>
        </div>

        <div className="space-y-1.5 max-h-[220px] overflow-y-auto pr-0.5">
          {workspaces.map((ws) => {
            const isActive = ws.id === activeWorkspaceId;
            const isPendingDelete = confirmDeleteId === ws.id;

            return (
              <div
                key={ws.id}
                className={`group flex items-center gap-2.5 p-2 rounded-xl border transition-colors ${
                  isActive
                    ? 'border-zinc-950/20 bg-zinc-50'
                    : 'border-transparent hover:bg-zinc-50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDeleteId(null);
                    onSwitchWorkspace(ws.id);
                  }}
                  className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer"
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
                        {getInitials(ws.profile)}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-zinc-950 truncate">
                      {ws.profile.handle}
                    </div>
                    <div className="text-[11px] text-zinc-500 truncate tabular-nums">
                      {ws.posts.length} {ws.posts.length === 1 ? 'post' : 'posts'}
                      {cloudSharingEnabled && ws.activeShareId ? ' · Shared' : ''}
                    </div>
                  </div>
                </button>

                {isPendingDelete ? (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteId(null);
                        onDeleteWorkspace(ws.id);
                      }}
                      className="px-2 py-1 text-[11px] font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-md cursor-pointer"
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2 py-1 text-[11px] font-medium text-zinc-600 bg-zinc-200/70 hover:bg-zinc-200 rounded-md cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => onDuplicateWorkspace(ws.id)}
                      title={`Duplicate ${ws.profile.handle}`}
                      aria-label={`Duplicate ${ws.profile.handle}`}
                      className="w-7 h-7 rounded-md text-zinc-500 hover:text-zinc-950 hover:bg-zinc-200/70 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <CopyPlus className="w-3.5 h-3.5" />
                    </button>
                    {workspaces.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(ws.id)}
                        title={`Delete ${ws.profile.handle}`}
                        aria-label={`Delete ${ws.profile.handle}`}
                        className="w-7 h-7 rounded-md text-zinc-500 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Dropzone Card */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-5">
        <h2 className="font-display text-sm font-semibold text-zinc-950">
          Add Photos to Feed
        </h2>
        <p className="text-xs text-zinc-500 mt-1">
          Drop images anywhere on the page or right below to prepend them to your grid.
        </p>

        <button
          type="button"
          onClick={onOpenFilePicker}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes('Files')) {
              e.preventDefault();
              e.stopPropagation();
              setDropActive(true);
            }
          }}
          onDragLeave={() => {
            setDropActive(false);
          }}
          onDrop={(e) => {
            if (e.dataTransfer.files?.length > 0) {
              e.preventDefault();
              e.stopPropagation();
              setDropActive(false);
              onDropFiles(e.dataTransfer.files);
            }
          }}
          className={`mt-4 w-full py-6 px-4 rounded-xl border border-dashed transition-colors flex flex-col items-center justify-center text-center cursor-pointer ${
            dropActive
              ? 'border-[#0095F6] bg-[#0095F6]/5'
              : 'border-zinc-300 bg-zinc-50/70 hover:border-[#0095F6] hover:bg-[#0095F6]/[0.03]'
          }`}
        >
          <div className="w-10 h-10 rounded-full bg-white border border-zinc-200 flex items-center justify-center mb-2.5">
            <ImagePlus className="w-4 h-4 text-[#0095F6]" />
          </div>
          <span className="text-xs font-medium text-zinc-900">
            Drop images or click to browse
          </span>
          <span className="text-[11px] text-zinc-500 mt-1">
            JPG, PNG, WebP · Auto-saved locally
          </span>
        </button>
      </div>

      {/* Share & Handoff Card */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-zinc-950">
            Share & Handoff
          </h2>
          {cloudSharingEnabled && activeShareId && (
            <span className="text-[11px] text-zinc-500 truncate">
              {hasUnsavedShareChanges ? 'Unsynced edits' : 'Synced'}
            </span>
          )}
        </div>
        <p className="text-xs text-zinc-500 leading-relaxed">
          {!cloudSharingEnabled
            ? 'Export a project file so another person can continue editing on their computer.'
            : activeShareId
            ? 'This profile is linked to a share URL so teammates can open and continue editing from another computer.'
            : 'Generate a shareable link or export a project file so another person can continue editing on their computer.'}
        </p>

        {cloudSharingEnabled && activeShareId ? (
          <div className="space-y-2">
            {hasUnsavedShareChanges && (
              <button
                type="button"
                disabled={isSharingBusy}
                onClick={() => void onQuickUpdateShareLink()}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium text-white bg-[#0095F6] hover:bg-[#0081D6] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSharingBusy ? 'animate-spin' : ''}`} />
                <span>Save Changes to Shared Link</span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleQuickCopy()}
                className="flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium border border-zinc-200 rounded-lg text-zinc-800 hover:bg-zinc-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                {copiedQuickLink ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedQuickLink ? 'Copied' : 'Copy Link'}</span>
              </button>

              <button
                type="button"
                onClick={onOpenShareModal}
                className="flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium border border-zinc-200 rounded-lg text-zinc-800 hover:bg-zinc-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share / Export</span>
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenShareModal}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-medium text-zinc-900 bg-zinc-100 hover:bg-zinc-200/80 rounded-lg transition-colors cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>{cloudSharingEnabled ? 'Share Grid or Export File' : 'Export or Import File'}</span>
          </button>
        )}
      </div>

      {/* Grid Format Controls */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-5">
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="font-display text-sm font-semibold text-zinc-950">
              Tile Aspect Ratio
            </span>
            <span className="text-xs text-zinc-500 tabular-nums">
              {aspectRatio === '3:4' ? 'Modern 3:4' : 'Classic 1:1'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-100 rounded-lg">
            <button
              type="button"
              onClick={() => onAspectRatioChange('3:4')}
              className={`py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                aspectRatio === '3:4'
                  ? 'bg-white text-zinc-950 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              3:4 Portrait
            </button>
            <button
              type="button"
              onClick={() => onAspectRatioChange('1:1')}
              className={`py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                aspectRatio === '1:1'
                  ? 'bg-white text-zinc-950 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              1:1 Square
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-zinc-100">
          <div className="flex items-center justify-between mb-2">
            <span className="font-display text-sm font-semibold text-zinc-950">
              Grid Gutter
            </span>
            <span className="text-xs text-zinc-500">
              {gutterSize === 'tight' ? 'Authentic 2px' : 'Airy 6px'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-100 rounded-lg">
            <button
              type="button"
              onClick={() => onGutterSizeChange('tight')}
              className={`py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                gutterSize === 'tight'
                  ? 'bg-white text-zinc-950 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              Tight
            </button>
            <button
              type="button"
              onClick={() => onGutterSizeChange('airy')}
              className={`py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                gutterSize === 'airy'
                  ? 'bg-white text-zinc-950 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              Airy
            </button>
          </div>
        </div>
      </div>

      {/* Workspace Actions */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-zinc-950">
            Grid Actions
          </h2>
          <span className="text-xs text-zinc-500 tabular-nums">
            {postCount} {postCount === 1 ? 'post' : 'posts'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            className="flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium border border-zinc-200 rounded-lg text-zinc-800 hover:bg-zinc-50 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>Undo</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setConfirmClear(false);
              onLoadSamples();
            }}
            className="flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium border border-zinc-200 rounded-lg text-zinc-800 hover:bg-zinc-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Load Samples</span>
          </button>
        </div>

        {!confirmClear ? (
          <button
            type="button"
            disabled={postCount === 0}
            onClick={() => setConfirmClear(true)}
            className="w-full flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium border border-zinc-200 rounded-lg text-rose-600 hover:bg-rose-50/70 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear All Posts</span>
          </button>
        ) : (
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                onClearGrid();
                setConfirmClear(false);
              }}
              className="flex-1 py-2 px-3 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors cursor-pointer"
            >
              Confirm Clear
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="flex-1 py-2 px-3 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {/* Workflow Guide */}
      <div id="quick-guide" className="px-1 space-y-2 text-xs text-zinc-500 leading-relaxed">
        <div className="font-display font-semibold text-zinc-800">
          Designer Shortcuts
        </div>
        <p>
          Drag image files (or a <code className="px-1 py-0.5 bg-zinc-100 rounded text-zinc-700">.gridcraft.json</code> bundle) anywhere onto the browser window to load them, or drop images onto a tile to insert at that slot.
        </p>
        <p>
          Drag any tile inside the 3-column grid to test visual rhythm, click a tile to adjust crop focus, or press <kbd className="px-1.5 py-0.5 bg-zinc-100 border border-zinc-200 rounded text-[11px] text-zinc-700">Ctrl/⌘ Z</kbd> to undo.
        </p>
      </div>
    </aside>
  );
};
