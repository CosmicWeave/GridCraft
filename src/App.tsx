/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, Upload } from 'lucide-react';
import { CreateProfileModal } from './components/CreateProfileModal';
import { FeedGrid } from './components/FeedGrid';
import { PostLightbox } from './components/PostLightbox';
import { ProfileHeader } from './components/ProfileHeader';
import { ShareModal } from './components/ShareModal';
import { StudioRail } from './components/StudioRail';
import {
  createDefaultWorkspace,
  createSamplePosts,
  DEFAULT_SETTINGS,
} from './lib/sampleFeed';
import {
  cloudSharingEnabled,
  deserializeStudioBundle,
  downloadGridcraftFile,
  fetchSharedGrid,
  isGridcraftProjectFile,
  parseGridcraftFile,
  publishSharedGrid,
  serializeStudioBundle,
  updateSharedGrid,
} from './lib/shareBundle';
import { loadWorkspacesState, saveWorkspacesState } from './lib/storage';
import {
  AspectRatioMode,
  FeedPost,
  GridTabMode,
  GutterMode,
  ProfileData,
  ProfileWorkspace,
  StudioSettings,
  ToastMessage,
} from './types';

function isImageFile(file: File): boolean {
  if (file.type.startsWith('image/')) return true;
  return /\.(png|jpe?g|webp|gif|avif|svg)$/i.test(file.name);
}

const VALID_GRID_ID_RE = /^[A-Za-z0-9_-]{6,32}$/;

function syncUrlWithShareId(shareId: string | null): void {
  if (!cloudSharingEnabled) return;
  try {
    const nextUrl = new URL(window.location.href);
    if (shareId) {
      nextUrl.searchParams.set('grid', shareId);
    } else {
      nextUrl.searchParams.delete('grid');
    }
    window.history.replaceState({}, '', nextUrl.toString());
  } catch {
    // Ignore history API restrictions
  }
}

export default function App() {
  const [isReady, setIsReady] = useState(false);
  const [workspaces, setWorkspaces] = useState<ProfileWorkspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>('profile-default');
  const [activeTab, setActiveTab] = useState<GridTabMode>('all');
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [undoStacks, setUndoStacks] = useState<Record<string, FeedPost[][]>>({});
  const [isDraggingExternalFiles, setIsDraggingExternalFiles] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isCreateProfileOpen, setIsCreateProfileOpen] = useState(false);
  const [isSharingBusy, setIsSharingBusy] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const preDragSnapshotRef = useRef<FeedPost[] | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const workspacesRef = useRef<ProfileWorkspace[]>(workspaces);
  const activeIdRef = useRef<string>(activeWorkspaceId);
  workspacesRef.current = workspaces;
  activeIdRef.current = activeWorkspaceId;

  const activeWorkspace = useMemo(
    () =>
      workspaces.find((w) => w.id === activeWorkspaceId) ??
      workspaces[0] ??
      createDefaultWorkspace('profile-default'),
    [activeWorkspaceId, workspaces]
  );

  const activeUndoStack = undoStacks[activeWorkspace.id] ?? [];

  const showToast = useCallback((text: string) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    const id = `${Date.now()}-${Math.random()}`;
    setToast({ id, text });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2800);
  }, []);

  const persistState = useCallback(
    (nextActiveId: string, nextWorkspaces: ProfileWorkspace[]) => {
      setActiveWorkspaceId(nextActiveId);
      setWorkspaces(nextWorkspaces);
      void saveWorkspacesState(nextActiveId, nextWorkspaces);
    },
    []
  );

  const updateActiveWorkspace = useCallback(
    (updater: (ws: ProfileWorkspace) => ProfileWorkspace, persist = true) => {
      const targetId = activeIdRef.current;
      setWorkspaces((prev) => {
        const next = prev.map((ws) => (ws.id === targetId ? updater(ws) : ws));
        if (persist) {
          void saveWorkspacesState(targetId, next);
        }
        return next;
      });
    },
    []
  );

  // Hydrate all saved profiles from IndexedDB, plus shared URL (?grid=<id>) if present
  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      const loaded = await loadWorkspacesState();
      if (cancelled) return;

      let nextWorkspaces = loaded.workspaces;
      let nextActiveId = loaded.activeWorkspaceId;

      const params = new URLSearchParams(window.location.search);
      const sharedId = params.get('grid');

      if (sharedId && !cloudSharingEnabled) {
        showToast('Cloud sharing is unavailable on this site — showing your saved profiles');
      } else if (sharedId && VALID_GRID_ID_RE.test(sharedId)) {
        try {
          const payload = await fetchSharedGrid(sharedId);
          if (cancelled) return;
          const hydrated = deserializeStudioBundle(payload);
          const existingIndex = nextWorkspaces.findIndex(
            (w) => w.activeShareId === sharedId
          );

          if (existingIndex >= 0) {
            const existing = nextWorkspaces[existingIndex];
            const updated: ProfileWorkspace = {
              ...existing,
              profile: hydrated.profile,
              posts: hydrated.posts,
              settings: hydrated.settings,
              activeShareId: sharedId,
              hasUnsavedShareChanges: false,
              updatedAt: Date.now(),
            };
            nextWorkspaces = nextWorkspaces.map((w, idx) =>
              idx === existingIndex ? updated : w
            );
            nextActiveId = existing.id;
          } else {
            const newId = `profile-shared-${Date.now()}`;
            const importedWorkspace: ProfileWorkspace = {
              id: newId,
              profile: hydrated.profile,
              posts: hydrated.posts,
              settings: hydrated.settings,
              activeShareId: sharedId,
              hasUnsavedShareChanges: false,
              updatedAt: Date.now(),
            };
            nextWorkspaces = [importedWorkspace, ...nextWorkspaces];
            nextActiveId = newId;
          }

          await saveWorkspacesState(nextActiveId, nextWorkspaces);
          if (cancelled) return;
          setWorkspaces(nextWorkspaces);
          setActiveWorkspaceId(nextActiveId);
          setIsReady(true);
          showToast('Loaded shared profile into your workspace');
          return;
        } catch {
          if (cancelled) return;
          showToast('Shared grid link was not found — showing your saved profiles');
        }
      }

      setWorkspaces(nextWorkspaces);
      setActiveWorkspaceId(nextActiveId);
      setIsReady(true);
    };

    void init();
    return () => {
      cancelled = true;
    };
  }, [showToast]);

  const pushUndoSnapshot = useCallback((workspaceId: string, snapshot: FeedPost[]) => {
    setUndoStacks((prev) => ({
      ...prev,
      [workspaceId]: [...(prev[workspaceId] ?? []).slice(-19), snapshot],
    }));
  }, []);

  const commitPosts = useCallback(
    (nextPosts: FeedPost[]) => {
      updateActiveWorkspace((ws) => ({
        ...ws,
        posts: nextPosts,
        hasUnsavedShareChanges: ws.activeShareId ? true : ws.hasUnsavedShareChanges,
        updatedAt: Date.now(),
      }));
    },
    [updateActiveWorkspace]
  );

  const handleImportBundleFile = useCallback(
    async (file: File) => {
      setIsSharingBusy(true);
      setShareError(null);
      try {
        const parsed = await parseGridcraftFile(file);
        const hydrated = deserializeStudioBundle(parsed);
        const newId = `profile-import-${Date.now()}`;
        const importedWorkspace: ProfileWorkspace = {
          id: newId,
          profile: hydrated.profile,
          posts: hydrated.posts,
          settings: hydrated.settings,
          activeShareId: null,
          hasUnsavedShareChanges: false,
          updatedAt: Date.now(),
        };
        const nextWorkspaces = [importedWorkspace, ...workspacesRef.current];
        persistState(newId, nextWorkspaces);
        syncUrlWithShareId(null);
        setSelectedPostId(null);
        setActiveTab('all');
        setIsShareModalOpen(false);
        showToast(`Imported @${hydrated.profile.handle} as a new profile`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to import project file.';
        setShareError(msg);
        showToast(msg);
      } finally {
        setIsSharingBusy(false);
      }
    },
    [persistState, showToast]
  );

  const ingestFiles = useCallback(
    (fileList: FileList | File[], insertIndex = 0) => {
      dragDepthRef.current = 0;
      setIsDraggingExternalFiles(false);

      const allFiles = Array.from(fileList);
      const projectFile = allFiles.find(isGridcraftProjectFile);
      if (projectFile) {
        void handleImportBundleFile(projectFile);
        return;
      }

      const files = allFiles.filter(isImageFile);
      if (files.length === 0) {
        showToast('Please drop valid image files (JPG, PNG, WebP) or a .gridcraft.json file.');
        return;
      }

      const now = Date.now();
      const newPosts: FeedPost[] = files.map((file, idx) => ({
        id: `post-${now}-${idx}-${Math.random().toString(36).slice(2, 8)}`,
        imageUrl: URL.createObjectURL(file),
        blob: file,
        isSample: false,
        focalPoint: 'center',
        caption: '',
        fileName: file.name,
        createdAt: now + idx,
      }));

      const currentWs =
        workspacesRef.current.find((w) => w.id === activeIdRef.current) ??
        workspacesRef.current[0];
      if (!currentWs) return;

      pushUndoSnapshot(currentWs.id, currentWs.posts);

      const boundedIndex = Math.max(0, Math.min(insertIndex, currentWs.posts.length));
      const nextPosts = [
        ...currentWs.posts.slice(0, boundedIndex),
        ...newPosts,
        ...currentWs.posts.slice(boundedIndex),
      ];
      commitPosts(nextPosts);
      setActiveTab('all');
      showToast(
        newPosts.length === 1
          ? 'Added 1 photo to feed'
          : `Added ${newPosts.length} photos to feed`
      );
    },
    [commitPosts, handleImportBundleFile, pushUndoSnapshot, showToast]
  );

  // Global window-level drag-and-drop for OS files
  useEffect(() => {
    const hasFiles = (e: DragEvent) =>
      Boolean(e.dataTransfer?.types && Array.from(e.dataTransfer.types).includes('Files'));

    const resetDragOverlay = () => {
      dragDepthRef.current = 0;
      setIsDraggingExternalFiles(false);
    };

    const handleDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setIsDraggingExternalFiles(true);
    };

    const handleDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
    };

    const handleDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setIsDraggingExternalFiles(false);
      }
    };

    const handleDropCapture = () => {
      resetDragOverlay();
    };

    const handleDrop = (e: DragEvent) => {
      resetDragOverlay();
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        ingestFiles(e.dataTransfer.files, 0);
      }
    };

    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('drop', handleDropCapture, true);
    window.addEventListener('drop', handleDrop);
    window.addEventListener('dragend', resetDragOverlay, true);
    window.addEventListener('blur', resetDragOverlay);

    return () => {
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('drop', handleDropCapture, true);
      window.removeEventListener('drop', handleDrop);
      window.removeEventListener('dragend', resetDragOverlay, true);
      window.removeEventListener('blur', resetDragOverlay);
    };
  }, [ingestFiles]);

  const handleUndo = useCallback(() => {
    const targetId = activeIdRef.current;
    const stack = undoStacks[targetId] ?? [];
    if (stack.length === 0) return;

    const previous = stack[stack.length - 1];
    setUndoStacks((prev) => ({
      ...prev,
      [targetId]: (prev[targetId] ?? []).slice(0, -1),
    }));
    commitPosts(previous);
    showToast('Undid last grid change');
  }, [commitPosts, showToast, undoStacks]);

  // Ctrl/Cmd + Z undo shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (isEditable) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (activeUndoStack.length > 0) {
          e.preventDefault();
          handleUndo();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeUndoStack.length, handleUndo]);

  const handleBeginDrag = useCallback(() => {
    const currentWs = workspacesRef.current.find((w) => w.id === activeIdRef.current);
    preDragSnapshotRef.current = currentWs ? [...currentWs.posts] : null;
  }, []);

  const handleLiveReorder = useCallback((draggedId: string, targetIndex: number) => {
    const targetWorkspaceId = activeIdRef.current;
    setWorkspaces((prev) =>
      prev.map((ws) => {
        if (ws.id !== targetWorkspaceId) return ws;
        const fromIndex = ws.posts.findIndex((p) => p.id === draggedId);
        if (fromIndex === -1 || fromIndex === targetIndex) return ws;
        const copy = [...ws.posts];
        const [moved] = copy.splice(fromIndex, 1);
        copy.splice(targetIndex, 0, moved);
        return { ...ws, posts: copy };
      })
    );
  }, []);

  const handleEndDrag = useCallback(
    (didMove: boolean) => {
      const snapshot = preDragSnapshotRef.current;
      preDragSnapshotRef.current = null;
      const targetId = activeIdRef.current;
      if (didMove && snapshot) {
        pushUndoSnapshot(targetId, snapshot);
        updateActiveWorkspace((ws) => ({
          ...ws,
          hasUnsavedShareChanges: ws.activeShareId ? true : ws.hasUnsavedShareChanges,
          updatedAt: Date.now(),
        }));
      }
    },
    [pushUndoSnapshot, updateActiveWorkspace]
  );

  const handleRemovePost = useCallback(
    (postId: string) => {
      const currentWs = workspacesRef.current.find((w) => w.id === activeIdRef.current);
      if (!currentWs) return;
      pushUndoSnapshot(currentWs.id, currentWs.posts);
      commitPosts(currentWs.posts.filter((p) => p.id !== postId));
      showToast('Removed post from grid');
    },
    [commitPosts, pushUndoSnapshot, showToast]
  );

  const handleMoveToTop = useCallback(
    (postId: string) => {
      const currentWs = workspacesRef.current.find((w) => w.id === activeIdRef.current);
      if (!currentWs) return;
      const idx = currentWs.posts.findIndex((p) => p.id === postId);
      if (idx <= 0) return;
      pushUndoSnapshot(currentWs.id, currentWs.posts);
      const next = [...currentWs.posts];
      const [item] = next.splice(idx, 1);
      next.unshift(item);
      commitPosts(next);
      showToast('Moved post to position #1');
    },
    [commitPosts, pushUndoSnapshot, showToast]
  );

  const handleMoveStep = useCallback(
    (postId: string, direction: -1 | 1) => {
      const currentWs = workspacesRef.current.find((w) => w.id === activeIdRef.current);
      if (!currentWs) return;
      const idx = currentWs.posts.findIndex((p) => p.id === postId);
      const targetIdx = idx + direction;
      if (idx === -1 || targetIdx < 0 || targetIdx >= currentWs.posts.length) return;
      pushUndoSnapshot(currentWs.id, currentWs.posts);
      const next = [...currentWs.posts];
      const [item] = next.splice(idx, 1);
      next.splice(targetIdx, 0, item);
      commitPosts(next);
    },
    [commitPosts, pushUndoSnapshot]
  );

  const handleUpdatePost = useCallback(
    (postId: string, updates: Partial<FeedPost>) => {
      const currentWs = workspacesRef.current.find((w) => w.id === activeIdRef.current);
      if (!currentWs) return;
      const next = currentWs.posts.map((p) =>
        p.id === postId ? { ...p, ...updates } : p
      );
      commitPosts(next);
    },
    [commitPosts]
  );

  const handleClearGrid = useCallback(() => {
    const currentWs = workspacesRef.current.find((w) => w.id === activeIdRef.current);
    if (!currentWs || currentWs.posts.length === 0) return;
    pushUndoSnapshot(currentWs.id, currentWs.posts);
    commitPosts([]);
    showToast('Cleared all posts');
  }, [commitPosts, pushUndoSnapshot, showToast]);

  const handleLoadSamples = useCallback(() => {
    const currentWs = workspacesRef.current.find((w) => w.id === activeIdRef.current);
    if (!currentWs) return;
    pushUndoSnapshot(currentWs.id, currentWs.posts);
    commitPosts(createSamplePosts());
    showToast('Loaded 6 sample editorial posts');
  }, [commitPosts, pushUndoSnapshot, showToast]);

  const handleUpdateProfile = useCallback(
    (updates: Partial<ProfileData>) => {
      updateActiveWorkspace((ws) => ({
        ...ws,
        profile: { ...ws.profile, ...updates },
        hasUnsavedShareChanges: ws.activeShareId ? true : ws.hasUnsavedShareChanges,
        updatedAt: Date.now(),
      }));
      showToast('Profile updated');
    },
    [showToast, updateActiveWorkspace]
  );

  const handleUpdateAvatar = useCallback(
    (file: File) => {
      dragDepthRef.current = 0;
      setIsDraggingExternalFiles(false);
      updateActiveWorkspace((ws) => {
        if (ws.profile.avatarUrl) {
          URL.revokeObjectURL(ws.profile.avatarUrl);
        }
        return {
          ...ws,
          profile: {
            ...ws.profile,
            avatarBlob: file,
            avatarUrl: URL.createObjectURL(file),
          },
          hasUnsavedShareChanges: ws.activeShareId ? true : ws.hasUnsavedShareChanges,
          updatedAt: Date.now(),
        };
      });
      showToast('Profile avatar updated');
    },
    [showToast, updateActiveWorkspace]
  );

  const handleRemoveAvatar = useCallback(() => {
    updateActiveWorkspace((ws) => {
      if (ws.profile.avatarUrl) {
        URL.revokeObjectURL(ws.profile.avatarUrl);
      }
      return {
        ...ws,
        profile: {
          ...ws.profile,
          avatarBlob: null,
          avatarUrl: null,
        },
        hasUnsavedShareChanges: ws.activeShareId ? true : ws.hasUnsavedShareChanges,
        updatedAt: Date.now(),
      };
    });
    showToast('Profile avatar reset');
  }, [showToast, updateActiveWorkspace]);

  const handleAspectRatioChange = useCallback(
    (aspectRatio: AspectRatioMode) => {
      updateActiveWorkspace((ws) => ({
        ...ws,
        settings: { ...ws.settings, aspectRatio },
        hasUnsavedShareChanges: ws.activeShareId ? true : ws.hasUnsavedShareChanges,
        updatedAt: Date.now(),
      }));
    },
    [updateActiveWorkspace]
  );

  const handleGutterSizeChange = useCallback(
    (gutterSize: GutterMode) => {
      updateActiveWorkspace((ws) => ({
        ...ws,
        settings: { ...ws.settings, gutterSize },
        hasUnsavedShareChanges: ws.activeShareId ? true : ws.hasUnsavedShareChanges,
        updatedAt: Date.now(),
      }));
    },
    [updateActiveWorkspace]
  );

  // Multi-profile management handlers
  const handleSwitchWorkspace = useCallback(
    (workspaceId: string) => {
      const target = workspacesRef.current.find((w) => w.id === workspaceId);
      if (!target || target.id === activeIdRef.current) return;
      setSelectedPostId(null);
      setActiveTab('all');
      persistState(target.id, workspacesRef.current);
      syncUrlWithShareId(target.activeShareId);
      showToast(`Switched to @${target.profile.handle}`);
    },
    [persistState, showToast]
  );

  const handleCreateWorkspace = useCallback(
    ({
      handle,
      displayName,
      category,
      withSamples,
    }: {
      handle: string;
      displayName: string;
      category: string;
      withSamples: boolean;
    }) => {
      const newId = `profile-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const newWorkspace: ProfileWorkspace = {
        id: newId,
        profile: {
          handle,
          displayName,
          category,
          bio: '',
          website: '',
          followersLabel: '1.2K',
          followingLabel: '180',
          avatarUrl: null,
          avatarBlob: null,
        },
        posts: withSamples ? createSamplePosts() : [],
        settings: { ...DEFAULT_SETTINGS },
        activeShareId: null,
        hasUnsavedShareChanges: false,
        updatedAt: Date.now(),
      };
      const nextWorkspaces = [newWorkspace, ...workspacesRef.current];
      setSelectedPostId(null);
      setActiveTab('all');
      persistState(newId, nextWorkspaces);
      syncUrlWithShareId(null);
      showToast(`Created profile @${handle}`);
    },
    [persistState, showToast]
  );

  const handleDuplicateWorkspace = useCallback(
    (workspaceId: string) => {
      const source = workspacesRef.current.find((w) => w.id === workspaceId);
      if (!source) return;
      const now = Date.now();
      const newId = `profile-copy-${now}`;

      const clonedPosts: FeedPost[] = source.posts.map((post, idx) => {
        if (!post.isSample && post.blob) {
          return {
            ...post,
            id: `post-${now}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
            imageUrl: URL.createObjectURL(post.blob),
          };
        }
        return {
          ...post,
          id: `sample-${now}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
        };
      });

      const clonedAvatarUrl = source.profile.avatarBlob
        ? URL.createObjectURL(source.profile.avatarBlob)
        : null;

      const copyHandle = `${source.profile.handle}.v2`;
      const duplicate: ProfileWorkspace = {
        id: newId,
        profile: {
          ...source.profile,
          handle: copyHandle,
          displayName: `${source.profile.displayName} (Copy)`,
          avatarUrl: clonedAvatarUrl,
        },
        posts: clonedPosts,
        settings: { ...source.settings },
        activeShareId: null,
        hasUnsavedShareChanges: false,
        updatedAt: now,
      };

      const nextWorkspaces = [duplicate, ...workspacesRef.current];
      setSelectedPostId(null);
      setActiveTab('all');
      persistState(newId, nextWorkspaces);
      syncUrlWithShareId(null);
      showToast(`Duplicated as @${copyHandle}`);
    },
    [persistState, showToast]
  );

  const handleDeleteWorkspace = useCallback(
    (workspaceId: string) => {
      const currentList = workspacesRef.current;
      if (currentList.length <= 1) {
        showToast('At least one profile must remain.');
        return;
      }

      const target = currentList.find((w) => w.id === workspaceId);
      if (!target) return;

      // Revoke object URLs owned by the removed workspace
      if (target.profile.avatarUrl) {
        URL.revokeObjectURL(target.profile.avatarUrl);
      }
      target.posts.forEach((p) => {
        if (!p.isSample && p.imageUrl.startsWith('blob:')) {
          URL.revokeObjectURL(p.imageUrl);
        }
      });

      const nextWorkspaces = currentList.filter((w) => w.id !== workspaceId);
      const nextActive =
        activeIdRef.current === workspaceId
          ? nextWorkspaces[0]
          : nextWorkspaces.find((w) => w.id === activeIdRef.current) ?? nextWorkspaces[0];

      setUndoStacks((prev) => {
        const next = { ...prev };
        delete next[workspaceId];
        return next;
      });

      setSelectedPostId(null);
      setActiveTab('all');
      persistState(nextActive.id, nextWorkspaces);
      syncUrlWithShareId(nextActive.activeShareId);
      showToast(`Deleted profile @${target.profile.handle}`);
    },
    [persistState, showToast]
  );

  const handleCreateShareLink = useCallback(async (): Promise<string | null> => {
    const currentWs = workspacesRef.current.find((w) => w.id === activeIdRef.current);
    if (!currentWs) return null;

    setIsSharingBusy(true);
    setShareError(null);
    try {
      const payload = await serializeStudioBundle(
        currentWs.posts,
        currentWs.profile,
        currentWs.settings
      );
      const { id } = await publishSharedGrid(payload);
      updateActiveWorkspace((ws) => ({
        ...ws,
        activeShareId: id,
        hasUnsavedShareChanges: false,
      }));
      syncUrlWithShareId(id);
      showToast('Share link created and copied');
      return id;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not create share link.';
      setShareError(msg);
      return null;
    } finally {
      setIsSharingBusy(false);
    }
  }, [showToast, updateActiveWorkspace]);

  const handleUpdateShareLink = useCallback(async (): Promise<boolean> => {
    const currentWs = workspacesRef.current.find((w) => w.id === activeIdRef.current);
    if (!currentWs?.activeShareId) return false;

    setIsSharingBusy(true);
    setShareError(null);
    try {
      const payload = await serializeStudioBundle(
        currentWs.posts,
        currentWs.profile,
        currentWs.settings
      );
      await updateSharedGrid(currentWs.activeShareId, payload);
      updateActiveWorkspace((ws) => ({
        ...ws,
        hasUnsavedShareChanges: false,
      }));
      showToast('Shared link updated with your latest changes');
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not update shared link.';
      setShareError(msg);
      return false;
    } finally {
      setIsSharingBusy(false);
    }
  }, [showToast, updateActiveWorkspace]);

  const handleDownloadBundle = useCallback(async () => {
    const currentWs = workspacesRef.current.find((w) => w.id === activeIdRef.current);
    if (!currentWs) return;

    setIsSharingBusy(true);
    setShareError(null);
    try {
      const payload = await serializeStudioBundle(
        currentWs.posts,
        currentWs.profile,
        currentWs.settings
      );
      downloadGridcraftFile(payload, currentWs.profile.handle);
      showToast('Exported portable .gridcraft.json file');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not export project file.';
      setShareError(msg);
    } finally {
      setIsSharingBusy(false);
    }
  }, [showToast]);

  const visiblePosts = useMemo(
    () =>
      activeTab === 'top9'
        ? activeWorkspace.posts.slice(0, 9)
        : activeWorkspace.posts,
    [activeTab, activeWorkspace.posts]
  );

  const selectedIndex = useMemo(
    () =>
      selectedPostId
        ? activeWorkspace.posts.findIndex((p) => p.id === selectedPostId)
        : -1,
    [activeWorkspace.posts, selectedPostId]
  );

  const selectedPost =
    selectedIndex >= 0 ? activeWorkspace.posts[selectedIndex] : null;

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-zinc-950 flex flex-col">
      {/* Hidden Global Multi-File Picker */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.gridcraft,.json"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            ingestFiles(e.target.files, 0);
          }
          e.target.value = '';
        }}
      />

      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-zinc-200">
        <div className="max-w-[1120px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <a
            href="#feed-canvas"
            className="font-display text-lg font-bold tracking-tight text-zinc-950 whitespace-nowrap shrink-0"
          >
            Gridcraft
          </a>

          {/* Zone 2: Concise single-line navigation links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-600">
            <a
              href="#feed-canvas"
              className="hover:text-zinc-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Feed Canvas
            </a>
            <a
              href="#studio-controls"
              className="hover:text-zinc-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Profiles
            </a>
            <button
              type="button"
              onClick={() => {
                setShareError(null);
                setIsShareModalOpen(true);
              }}
              className="hover:text-zinc-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Share Grid
            </button>
            <a
              href="#quick-guide"
              className="hover:text-zinc-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Shortcuts
            </a>
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0095F6] hover:bg-[#0081D6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>Add Images</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Two-Column Studio Stage */}
      <main className="flex-1 max-w-[1120px] w-full mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <div className="flex flex-col lg:flex-row items-start justify-center gap-8 lg:gap-10">
          {/* Primary Anchor: Realistic Instagram Profile & 3-Column Feed Frame */}
          <section
            id="feed-canvas"
            aria-label="Instagram feed preview"
            className="w-full max-w-[560px] mx-auto lg:mx-0 bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-xs"
          >
            {!isReady ? (
              <div className="p-6 space-y-6 animate-pulse">
                <div className="flex items-center gap-6">
                  <div className="w-20 h-20 rounded-full bg-zinc-200" />
                  <div className="flex-1 grid grid-cols-3 gap-4">
                    <div className="h-8 bg-zinc-100 rounded" />
                    <div className="h-8 bg-zinc-100 rounded" />
                    <div className="h-8 bg-zinc-100 rounded" />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div key={idx} className="aspect-[3/4] bg-zinc-100" />
                  ))}
                </div>
              </div>
            ) : (
              <>
                <ProfileHeader
                  profile={activeWorkspace.profile}
                  postCount={activeWorkspace.posts.length}
                  activeTab={activeTab}
                  workspaces={workspaces}
                  activeWorkspaceId={activeWorkspace.id}
                  onTabChange={setActiveTab}
                  onUpdateProfile={handleUpdateProfile}
                  onUpdateAvatar={handleUpdateAvatar}
                  onRemoveAvatar={handleRemoveAvatar}
                  onOpenShare={() => {
                    setShareError(null);
                    setIsShareModalOpen(true);
                  }}
                  onSwitchWorkspace={handleSwitchWorkspace}
                  onRequestCreateWorkspace={() => setIsCreateProfileOpen(true)}
                />

                <FeedGrid
                  posts={visiblePosts}
                  aspectRatio={activeWorkspace.settings.aspectRatio}
                  gutterSize={activeWorkspace.settings.gutterSize}
                  onBeginDrag={handleBeginDrag}
                  onLiveReorder={handleLiveReorder}
                  onEndDrag={handleEndDrag}
                  onSelectPost={setSelectedPostId}
                  onRemovePost={handleRemovePost}
                  onMoveToTop={handleMoveToTop}
                  onDropFilesAt={(files, idx) => ingestFiles(files, idx)}
                  onOpenFilePicker={() => fileInputRef.current?.click()}
                />

                {activeTab === 'top9' && activeWorkspace.posts.length > 9 && (
                  <div className="px-5 py-3 bg-zinc-50 border-t border-zinc-200 flex items-center justify-between text-xs text-zinc-600">
                    <span>Showing first 9 posts in grid preview</span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('all')}
                      className="font-medium text-[#0095F6] hover:underline cursor-pointer"
                    >
                      Show all {activeWorkspace.posts.length} posts
                    </button>
                  </div>
                )}
              </>
            )}
          </section>

          {/* Studio Control Rail */}
          <StudioRail
            postCount={activeWorkspace.posts.length}
            aspectRatio={activeWorkspace.settings.aspectRatio}
            gutterSize={activeWorkspace.settings.gutterSize}
            canUndo={activeUndoStack.length > 0}
            cloudSharingEnabled={cloudSharingEnabled}
            activeShareId={activeWorkspace.activeShareId}
            hasUnsavedShareChanges={activeWorkspace.hasUnsavedShareChanges}
            isSharingBusy={isSharingBusy}
            workspaces={workspaces}
            activeWorkspaceId={activeWorkspace.id}
            onAspectRatioChange={handleAspectRatioChange}
            onGutterSizeChange={handleGutterSizeChange}
            onOpenFilePicker={() => fileInputRef.current?.click()}
            onDropFiles={(files) => ingestFiles(files, 0)}
            onUndo={handleUndo}
            onClearGrid={handleClearGrid}
            onLoadSamples={handleLoadSamples}
            onOpenShareModal={() => {
              setShareError(null);
              setIsShareModalOpen(true);
            }}
            onQuickUpdateShareLink={handleUpdateShareLink}
            onSwitchWorkspace={handleSwitchWorkspace}
            onRequestCreateWorkspace={() => setIsCreateProfileOpen(true)}
            onDuplicateWorkspace={handleDuplicateWorkspace}
            onDeleteWorkspace={handleDeleteWorkspace}
          />
        </div>
      </main>

      {/* Post Preview & Framing Lightbox */}
      <PostLightbox
        post={selectedPost}
        index={selectedIndex}
        totalCount={activeWorkspace.posts.length}
        onClose={() => setSelectedPostId(null)}
        onUpdatePost={handleUpdatePost}
        onMoveStep={handleMoveStep}
        onMoveToTop={handleMoveToTop}
        onRemovePost={handleRemovePost}
      />

      {/* Share & Portable Bundle Modal */}
      <ShareModal
        isOpen={isShareModalOpen}
        postCount={activeWorkspace.posts.length}
        cloudSharingEnabled={cloudSharingEnabled}
        activeShareId={activeWorkspace.activeShareId}
        hasUnsavedShareChanges={activeWorkspace.hasUnsavedShareChanges}
        isBusy={isSharingBusy}
        errorMessage={shareError}
        onClose={() => setIsShareModalOpen(false)}
        onCreateShareLink={handleCreateShareLink}
        onUpdateShareLink={handleUpdateShareLink}
        onDownloadBundle={handleDownloadBundle}
        onImportBundleFile={handleImportBundleFile}
      />

      {/* Create New Profile Modal */}
      <CreateProfileModal
        isOpen={isCreateProfileOpen}
        onClose={() => setIsCreateProfileOpen(false)}
        onCreate={handleCreateWorkspace}
      />

      {/* Full-Canvas External File Drop Overlay */}
      {isDraggingExternalFiles && (
        <div className="fixed inset-0 z-40 pointer-events-none p-6 sm:p-10 bg-white/75 backdrop-blur-xs flex items-center justify-center">
          <div className="w-full max-w-xl py-16 px-8 rounded-2xl border-2 border-dashed border-[#0095F6] bg-white/95 shadow-xl flex flex-col items-center text-center">
            <div className="w-14 h-14 rounded-full bg-[#0095F6]/10 flex items-center justify-center mb-4">
              <Upload className="w-6 h-6 text-[#0095F6]" />
            </div>
            <p className="font-display text-lg font-semibold text-zinc-950">
              Drop images to add to @{activeWorkspace.profile.handle}
            </p>
            <p className="text-sm text-zinc-500 mt-1">
              Release anywhere to prepend to the top, hover a grid tile to insert at a slot, or drop a .gridcraft.json file to import as a profile.
            </p>
          </div>
        </div>
      )}

      {/* Subtle Action Feedback Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-zinc-950 text-white text-xs font-medium shadow-lg"
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
