import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowUpToLine, ImagePlus, Trash2 } from 'lucide-react';
import { AspectRatioMode, FeedPost, FocalPoint, GutterMode } from '../types';

interface FeedGridProps {
  posts: FeedPost[];
  aspectRatio: AspectRatioMode;
  gutterSize: GutterMode;
  onBeginDrag: () => void;
  onLiveReorder: (draggedId: string, targetIndex: number) => void;
  onEndDrag: (didMove: boolean) => void;
  onSelectPost: (postId: string) => void;
  onRemovePost: (postId: string) => void;
  onMoveToTop: (postId: string) => void;
  onDropFilesAt: (files: FileList, insertIndex: number) => void;
  onOpenFilePicker: () => void;
}

interface PointerDragState {
  draggedId: string;
  imageUrl: string;
  focalPoint: FocalPoint;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
  active: boolean;
  didReorder: boolean;
}

const FOCAL_CLASS: Record<FocalPoint, string> = {
  top: 'object-top',
  center: 'object-center',
  bottom: 'object-bottom',
};

export const FeedGrid: React.FC<FeedGridProps> = ({
  posts,
  aspectRatio,
  gutterSize,
  onBeginDrag,
  onLiveReorder,
  onEndDrag,
  onSelectPost,
  onRemovePost,
  onMoveToTop,
  onDropFilesAt,
  onOpenFilePicker,
}) => {
  const [dragState, setDragState] = useState<PointerDragState | null>(null);
  const [fileDropTargetIndex, setFileDropTargetIndex] = useState<number | null>(null);
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({});

  const tileRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const dragRef = useRef<PointerDragState | null>(null);
  const postsRef = useRef<FeedPost[]>(posts);
  const lastSwapTimeRef = useRef<number>(0);

  postsRef.current = posts;
  dragRef.current = dragState;

  useEffect(() => {
    if (!dragState) return;

    const handlePointerMove = (e: PointerEvent) => {
      const current = dragRef.current;
      if (!current) return;

      const dist = Math.hypot(e.clientX - current.startX, e.clientY - current.startY);
      const shouldActivate = current.active || dist > 6;

      if (shouldActivate && !current.active) {
        onBeginDrag();
        document.body.style.userSelect = 'none';
      }

      let didReorder = current.didReorder;

      if (shouldActivate) {
        const now = performance.now();
        if (now - lastSwapTimeRef.current > 95) {
          const currentPosts = postsRef.current;
          const draggedIndex = currentPosts.findIndex((p) => p.id === current.draggedId);

          for (let i = 0; i < currentPosts.length; i++) {
            const post = currentPosts[i];
            if (post.id === current.draggedId) continue;
            const el = tileRefs.current.get(post.id);
            if (!el) continue;

            const rect = el.getBoundingClientRect();
            // Inner 84% hit-zone prevents layout-animation edge jitter
            const padX = rect.width * 0.08;
            const padY = rect.height * 0.08;
            if (
              e.clientX >= rect.left + padX &&
              e.clientX <= rect.right - padX &&
              e.clientY >= rect.top + padY &&
              e.clientY <= rect.bottom - padY
            ) {
              if (draggedIndex !== -1 && draggedIndex !== i) {
                lastSwapTimeRef.current = now;
                didReorder = true;
                onLiveReorder(current.draggedId, i);
              }
              break;
            }
          }
        }
      }

      setDragState({
        ...current,
        active: shouldActivate,
        currentX: e.clientX,
        currentY: e.clientY,
        didReorder,
      });
    };

    const handlePointerUp = () => {
      const current = dragRef.current;
      document.body.style.userSelect = '';
      if (!current) return;

      if (!current.active) {
        onSelectPost(current.draggedId);
      } else {
        onEndDrag(current.didReorder);
      }
      setDragState(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      document.body.style.userSelect = '';
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [Boolean(dragState), onBeginDrag, onEndDrag, onLiveReorder, onSelectPost]);

  const aspectClass = aspectRatio === '3:4' ? 'aspect-[3/4]' : 'aspect-square';
  const gapClass = gutterSize === 'tight' ? 'gap-[2px]' : 'gap-1.5 px-1.5 pb-1.5';

  if (posts.length === 0) {
    return (
      <div className="p-5 bg-white">
        <button
          type="button"
          onClick={onOpenFilePicker}
          className="w-full py-16 px-6 border border-dashed border-zinc-300 hover:border-[#0095F6] rounded-xl bg-zinc-50/70 hover:bg-[#0095F6]/[0.03] transition-colors flex flex-col items-center justify-center text-center cursor-pointer group"
        >
          <div className="w-11 h-11 rounded-full bg-white border border-zinc-200 flex items-center justify-center mb-3 group-hover:border-[#0095F6]/40 transition-colors">
            <ImagePlus className="w-5 h-5 text-zinc-600 group-hover:text-[#0095F6] transition-colors" />
          </div>
          <p className="font-display text-sm font-semibold text-zinc-900">
            Your feed grid is empty
          </p>
          <p className="text-xs text-zinc-500 mt-1 max-w-[240px]">
            Drag and drop photos anywhere on this page, or click here to choose files.
          </p>
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white relative">
      <div className={`grid grid-cols-3 ${gapClass}`}>
        {posts.map((post, index) => {
          const isBeingDragged = dragState?.active && dragState.draggedId === post.id;
          const isFileTarget = fileDropTargetIndex === index;
          const isBroken = Boolean(brokenIds[post.id]);

          return (
            <motion.div
              key={post.id}
              layout
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              ref={(el) => {
                if (el) {
                  tileRefs.current.set(post.id, el);
                } else {
                  tileRefs.current.delete(post.id);
                }
              }}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                // Ignore clicks originating from overlay action buttons
                if ((e.target as HTMLElement).closest('button')) return;
                const rect = e.currentTarget.getBoundingClientRect();
                setDragState({
                  draggedId: post.id,
                  imageUrl: post.imageUrl,
                  focalPoint: post.focalPoint,
                  startX: e.clientX,
                  startY: e.clientY,
                  currentX: e.clientX,
                  currentY: e.clientY,
                  offsetX: e.clientX - rect.left,
                  offsetY: e.clientY - rect.top,
                  width: rect.width,
                  height: rect.height,
                  active: false,
                  didReorder: false,
                });
              }}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes('Files')) {
                  e.preventDefault();
                  e.stopPropagation();
                  if (fileDropTargetIndex !== index) {
                    setFileDropTargetIndex(index);
                  }
                }
              }}
              onDragLeave={(e) => {
                if (e.dataTransfer.types.includes('Files')) {
                  if (fileDropTargetIndex === index) {
                    setFileDropTargetIndex(null);
                  }
                }
              }}
              onDrop={(e) => {
                if (e.dataTransfer.files?.length > 0) {
                  e.preventDefault();
                  e.stopPropagation();
                  setFileDropTargetIndex(null);
                  onDropFilesAt(e.dataTransfer.files, index);
                }
              }}
              className={`group relative ${aspectClass} bg-zinc-100 overflow-hidden select-none touch-none ${
                isBeingDragged ? 'opacity-25 scale-[0.97]' : 'cursor-grab active:cursor-grabbing'
              } ${isFileTarget ? 'ring-2 ring-inset ring-[#0095F6]' : ''}`}
            >
              {!isBroken ? (
                <img
                  src={post.imageUrl}
                  alt={post.caption || post.fileName}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  onError={() => setBrokenIds((prev) => ({ ...prev, [post.id]: true }))}
                  className={`w-full h-full object-cover transition-transform duration-200 ${
                    FOCAL_CLASS[post.focalPoint]
                  } ${!dragState?.active ? 'group-hover:scale-[1.02]' : ''}`}
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-2 bg-zinc-100 text-zinc-400 text-center">
                  <ImagePlus className="w-5 h-5 mb-1" />
                  <span className="text-[11px] truncate max-w-full">{post.fileName}</span>
                </div>
              )}

              {/* Subtle Hover Scrim & Tile Controls (hidden while actively dragging) */}
              {!dragState?.active && (
                <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-black/25 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 pointer-events-none">
                  <div className="flex items-start justify-between p-1.5 pointer-events-auto">
                    <span className="px-1.5 py-0.5 text-[11px] font-medium text-white bg-black/55 rounded tabular-nums">
                      #{index + 1}
                    </span>

                    <div className="flex items-center gap-1">
                      {index > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onMoveToTop(post.id);
                          }}
                          aria-label={`Move post ${index + 1} to top`}
                          title="Move to top (#1)"
                          className="w-7 h-7 rounded-md bg-black/60 hover:bg-black/85 text-white flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <ArrowUpToLine className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemovePost(post.id);
                        }}
                        aria-label={`Remove post ${index + 1}`}
                        title="Remove from grid"
                        className="w-7 h-7 rounded-md bg-black/60 hover:bg-rose-600 text-white flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* External File Slot Drop Highlight */}
              {isFileTarget && (
                <div className="absolute inset-0 bg-[#0095F6]/20 flex items-center justify-center pointer-events-none">
                  <span className="px-2.5 py-1 rounded-md bg-[#0095F6] text-white text-xs font-medium shadow-sm">
                    Insert at #{index + 1}
                  </span>
                </div>
              )}
            </motion.div>
          );
        })}
      </div>

      {/* Floating Drag Ghost Preview */}
      {dragState?.active && (
        <div
          style={{
            position: 'fixed',
            left: dragState.currentX - dragState.offsetX,
            top: dragState.currentY - dragState.offsetY,
            width: dragState.width,
            height: dragState.height,
            zIndex: 60,
          }}
          className="pointer-events-none shadow-2xl ring-2 ring-[#0095F6] overflow-hidden scale-[1.03] opacity-95 bg-zinc-100"
        >
          <img
            src={dragState.imageUrl}
            alt="Reordering post"
            referrerPolicy="no-referrer"
            className={`w-full h-full object-cover ${FOCAL_CLASS[dragState.focalPoint]}`}
          />
        </div>
      )}
    </div>
  );
};
