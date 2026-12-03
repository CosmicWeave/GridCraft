/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, Upload } from 'lucide-react';
import { FeedGrid } from './components/FeedGrid';
import { PostLightbox } from './components/PostLightbox';
import { ProfileHeader } from './components/ProfileHeader';
import { StudioRail } from './components/StudioRail';
import { createSamplePosts, DEFAULT_PROFILE, DEFAULT_SETTINGS } from './lib/sampleFeed';
import {
  loadStudioState,
  savePostsState,
  saveProfileState,
  saveSettingsState,
} from './lib/storage';
import {
  AspectRatioMode,
  FeedPost,
  GridTabMode,
  GutterMode,
  ProfileData,
  StudioSettings,
  ToastMessage,
} from './types';

function isImageFile(file: File): boolean {
  if (file.type.startsWith('image/')) return true;
  return /\.(png|jpe?g|webp|gif|avif|svg)$/i.test(file.name);
}

export default function App() {
  const [isReady, setIsReady] = useState(false);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [profile, setProfile] = useState<ProfileData>(DEFAULT_PROFILE);
  const [settings, setSettings] = useState<StudioSettings>(DEFAULT_SETTINGS);
  const [activeTab, setActiveTab] = useState<GridTabMode>('all');
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<FeedPost[][]>([]);
  const [isDraggingExternalFiles, setIsDraggingExternalFiles] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const preDragSnapshotRef = useRef<FeedPost[] | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const postsRef = useRef<FeedPost[]>(posts);
  postsRef.current = posts;

  const showToast = useCallback((text: string) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    const id = `${Date.now()}-${Math.random()}`;
    setToast({ id, text });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2600);
  }, []);

  // Hydrate persisted state from IndexedDB on startup
  useEffect(() => {
    let cancelled = false;
    loadStudioState().then((loaded) => {
      if (cancelled) return;
      setPosts(loaded.posts);
      setProfile(loaded.profile);
      setSettings(loaded.settings);
      setIsReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const pushUndoSnapshot = useCallback((snapshot: FeedPost[]) => {
    setUndoStack((prev) => [...prev.slice(-19), snapshot]);
  }, []);

  const commitPosts = useCallback((nextPosts: FeedPost[]) => {
    setPosts(nextPosts);
    void savePostsState(nextPosts);
  }, []);

  const ingestFiles = useCallback(
    (fileList: FileList | File[], insertIndex = 0) => {
      dragDepthRef.current = 0;
      setIsDraggingExternalFiles(false);

      const files = Array.from(fileList).filter(isImageFile);
      if (files.length === 0) {
        showToast('Please drop valid image files (JPG, PNG, WebP).');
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

      const prev = postsRef.current;
      pushUndoSnapshot(prev);

      const boundedIndex = Math.max(0, Math.min(insertIndex, prev.length));
      const next = [
        ...prev.slice(0, boundedIndex),
        ...newPosts,
        ...prev.slice(boundedIndex),
      ];
      commitPosts(next);
      setActiveTab('all');
      showToast(
        newPosts.length === 1
          ? 'Added 1 photo to feed'
          : `Added ${newPosts.length} photos to feed`
      );
    },
    [commitPosts, pushUndoSnapshot, showToast]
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
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      commitPosts(previous);
      showToast('Undid last grid change');
      return prev.slice(0, -1);
    });
  }, [commitPosts, showToast]);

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
        if (undoStack.length > 0) {
          e.preventDefault();
          handleUndo();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, undoStack.length]);

  const handleBeginDrag = useCallback(() => {
    preDragSnapshotRef.current = [...postsRef.current];
  }, []);

  const handleLiveReorder = useCallback((draggedId: string, targetIndex: number) => {
    setPosts((prev) => {
      const fromIndex = prev.findIndex((p) => p.id === draggedId);
      if (fromIndex === -1 || fromIndex === targetIndex) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(fromIndex, 1);
      copy.splice(targetIndex, 0, moved);
      return copy;
    });
  }, []);

  const handleEndDrag = useCallback(
    (didMove: boolean) => {
      const snapshot = preDragSnapshotRef.current;
      preDragSnapshotRef.current = null;
      if (didMove && snapshot) {
        pushUndoSnapshot(snapshot);
        void savePostsState(postsRef.current);
      }
    },
    [pushUndoSnapshot]
  );

  const handleRemovePost = useCallback(
    (postId: string) => {
      const prev = postsRef.current;
      pushUndoSnapshot(prev);
      const next = prev.filter((p) => p.id !== postId);
      commitPosts(next);
      showToast('Removed post from grid');
    },
    [commitPosts, pushUndoSnapshot, showToast]
  );

  const handleMoveToTop = useCallback(
    (postId: string) => {
      const prev = postsRef.current;
      const idx = prev.findIndex((p) => p.id === postId);
      if (idx <= 0) return;
      pushUndoSnapshot(prev);
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.unshift(item);
      commitPosts(next);
      showToast('Moved post to position #1');
    },
    [commitPosts, pushUndoSnapshot, showToast]
  );

  const handleMoveStep = useCallback(
    (postId: string, direction: -1 | 1) => {
      const prev = postsRef.current;
      const idx = prev.findIndex((p) => p.id === postId);
      const targetIdx = idx + direction;
      if (idx === -1 || targetIdx < 0 || targetIdx >= prev.length) return;
      pushUndoSnapshot(prev);
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(targetIdx, 0, item);
      commitPosts(next);
    },
    [commitPosts, pushUndoSnapshot]
  );

  const handleUpdatePost = useCallback(
    (postId: string, updates: Partial<FeedPost>) => {
      const next = postsRef.current.map((p) =>
        p.id === postId ? { ...p, ...updates } : p
      );
      commitPosts(next);
    },
    [commitPosts]
  );

  const handleClearGrid = useCallback(() => {
    const prev = postsRef.current;
    if (prev.length === 0) return;
    pushUndoSnapshot(prev);
    commitPosts([]);
    showToast('Cleared all posts');
  }, [commitPosts, pushUndoSnapshot, showToast]);

  const handleLoadSamples = useCallback(() => {
    const prev = postsRef.current;
    pushUndoSnapshot(prev);
    const samples = createSamplePosts();
    commitPosts(samples);
    showToast('Loaded 6 sample editorial posts');
  }, [commitPosts, pushUndoSnapshot, showToast]);

  const handleUpdateProfile = useCallback((updates: Partial<ProfileData>) => {
    setProfile((prev) => {
      const next = { ...prev, ...updates };
      void saveProfileState(next);
      return next;
    });
    showToast('Profile updated');
  }, [showToast]);

  const handleUpdateAvatar = useCallback(
    (file: File) => {
      dragDepthRef.current = 0;
      setIsDraggingExternalFiles(false);
      setProfile((prev) => {
        if (prev.avatarUrl) {
          URL.revokeObjectURL(prev.avatarUrl);
        }
        const next: ProfileData = {
          ...prev,
          avatarBlob: file,
          avatarUrl: URL.createObjectURL(file),
        };
        void saveProfileState(next);
        return next;
      });
      showToast('Profile avatar updated');
    },
    [showToast]
  );

  const handleRemoveAvatar = useCallback(() => {
    setProfile((prev) => {
      if (prev.avatarUrl) {
        URL.revokeObjectURL(prev.avatarUrl);
      }
      const next: ProfileData = {
        ...prev,
        avatarBlob: null,
        avatarUrl: null,
      };
      void saveProfileState(next);
      return next;
    });
    showToast('Profile avatar reset');
  }, [showToast]);

  const handleAspectRatioChange = useCallback((aspectRatio: AspectRatioMode) => {
    setSettings((prev) => {
      const next = { ...prev, aspectRatio };
      void saveSettingsState(next);
      return next;
    });
  }, []);

  const handleGutterSizeChange = useCallback((gutterSize: GutterMode) => {
    setSettings((prev) => {
      const next = { ...prev, gutterSize };
      void saveSettingsState(next);
      return next;
    });
  }, []);

  const visiblePosts = useMemo(
    () => (activeTab === 'top9' ? posts.slice(0, 9) : posts),
    [activeTab, posts]
  );

  const selectedIndex = useMemo(
    () => (selectedPostId ? posts.findIndex((p) => p.id === selectedPostId) : -1),
    [posts, selectedPostId]
  );

  const selectedPost = selectedIndex >= 0 ? posts[selectedIndex] : null;

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-zinc-950 flex flex-col">
      {/* Hidden Global Multi-File Picker */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*"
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
              Aspect Ratio
            </a>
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
                  profile={profile}
                  postCount={posts.length}
                  activeTab={activeTab}
                  onTabChange={setActiveTab}
                  onUpdateProfile={handleUpdateProfile}
                  onUpdateAvatar={handleUpdateAvatar}
                  onRemoveAvatar={handleRemoveAvatar}
                />

                <FeedGrid
                  posts={visiblePosts}
                  aspectRatio={settings.aspectRatio}
                  gutterSize={settings.gutterSize}
                  onBeginDrag={handleBeginDrag}
                  onLiveReorder={handleLiveReorder}
                  onEndDrag={handleEndDrag}
                  onSelectPost={setSelectedPostId}
                  onRemovePost={handleRemovePost}
                  onMoveToTop={handleMoveToTop}
                  onDropFilesAt={(files, idx) => ingestFiles(files, idx)}
                  onOpenFilePicker={() => fileInputRef.current?.click()}
                />

                {activeTab === 'top9' && posts.length > 9 && (
                  <div className="px-5 py-3 bg-zinc-50 border-t border-zinc-200 flex items-center justify-between text-xs text-zinc-600">
                    <span>Showing first 9 posts in grid preview</span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('all')}
                      className="font-medium text-[#0095F6] hover:underline cursor-pointer"
                    >
                      Show all {posts.length} posts
                    </button>
                  </div>
                )}
              </>
            )}
          </section>

          {/* Studio Control Rail */}
          <StudioRail
            postCount={posts.length}
            aspectRatio={settings.aspectRatio}
            gutterSize={settings.gutterSize}
            canUndo={undoStack.length > 0}
            onAspectRatioChange={handleAspectRatioChange}
            onGutterSizeChange={handleGutterSizeChange}
            onOpenFilePicker={() => fileInputRef.current?.click()}
            onDropFiles={(files) => ingestFiles(files, 0)}
            onUndo={handleUndo}
            onClearGrid={handleClearGrid}
            onLoadSamples={handleLoadSamples}
          />
        </div>
      </main>

      {/* Post Preview & Framing Lightbox */}
      <PostLightbox
        post={selectedPost}
        index={selectedIndex}
        totalCount={posts.length}
        onClose={() => setSelectedPostId(null)}
        onUpdatePost={handleUpdatePost}
        onMoveStep={handleMoveStep}
        onMoveToTop={handleMoveToTop}
        onRemovePost={handleRemovePost}
      />

      {/* Full-Canvas External File Drop Overlay */}
      {isDraggingExternalFiles && (
        <div className="fixed inset-0 z-40 pointer-events-none p-6 sm:p-10 bg-white/75 backdrop-blur-xs flex items-center justify-center">
          <div className="w-full max-w-xl py-16 px-8 rounded-2xl border-2 border-dashed border-[#0095F6] bg-white/95 shadow-xl flex flex-col items-center text-center">
            <div className="w-14 h-14 rounded-full bg-[#0095F6]/10 flex items-center justify-center mb-4">
              <Upload className="w-6 h-6 text-[#0095F6]" />
            </div>
            <p className="font-display text-lg font-semibold text-zinc-950">
              Drop images to add to your feed
            </p>
            <p className="text-sm text-zinc-500 mt-1">
              Release anywhere to prepend to the top, or hover a grid tile to insert at a specific slot.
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
