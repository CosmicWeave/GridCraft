import React, { useEffect } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpToLine,
  Trash2,
  X,
} from 'lucide-react';
import { FeedPost, FocalPoint } from '../types';

interface PostLightboxProps {
  post: FeedPost | null;
  index: number;
  totalCount: number;
  onClose: () => void;
  onUpdatePost: (postId: string, updates: Partial<FeedPost>) => void;
  onMoveStep: (postId: string, direction: -1 | 1) => void;
  onMoveToTop: (postId: string) => void;
  onRemovePost: (postId: string) => void;
}

const FOCAL_OPTIONS: { value: FocalPoint; label: string }[] = [
  { value: 'top', label: 'Top' },
  { value: 'center', label: 'Center' },
  { value: 'bottom', label: 'Bottom' },
];

export const PostLightbox: React.FC<PostLightboxProps> = ({
  post,
  index,
  totalCount,
  onClose,
  onUpdatePost,
  onMoveStep,
  onMoveToTop,
  onRemovePost,
}) => {
  useEffect(() => {
    if (!post) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [post, onClose]);

  if (!post) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-zinc-950/75 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Post preview and crop inspector"
    >
      <div
        className="relative w-full max-w-4xl bg-white rounded-2xl border border-zinc-200 overflow-hidden shadow-2xl grid grid-cols-1 md:grid-cols-[1.25fr_1fr] max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close post preview"
          className="absolute top-3.5 right-3.5 z-10 w-9 h-9 rounded-full bg-white/90 hover:bg-zinc-100 border border-zinc-200 text-zinc-700 flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Image Stage */}
        <div className="bg-zinc-950 flex items-center justify-center min-h-[280px] max-h-[60vh] md:max-h-[85vh] overflow-hidden p-4">
          <img
            src={post.imageUrl}
            alt={post.caption || post.fileName}
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[55vh] md:max-h-[78vh] w-auto h-auto object-contain rounded-sm"
          />
        </div>

        {/* Post Inspector */}
        <div className="flex flex-col justify-between p-6 overflow-y-auto">
          <div className="space-y-6">
            <div>
              <div className="flex items-center gap-2 text-xs text-zinc-500 tabular-nums">
                <span>Position #{index + 1} of {totalCount}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-[180px]">{post.fileName}</span>
              </div>
              <h2 className="font-display text-lg font-semibold text-zinc-950 mt-1">
                Post Framing & Order
              </h2>
            </div>

            {/* Crop Alignment */}
            <div>
              <span className="block text-xs font-medium text-zinc-700 mb-2">
                Grid Crop Focus
              </span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-zinc-100 rounded-lg">
                {FOCAL_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdatePost(post.id, { focalPoint: opt.value })}
                    className={`py-1.5 px-3 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      post.focalPoint === opt.value
                        ? 'bg-white text-zinc-950 shadow-xs'
                        : 'text-zinc-600 hover:text-zinc-950'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Position Nudges */}
            <div>
              <span className="block text-xs font-medium text-zinc-700 mb-2">
                Reorder in Grid
              </span>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => onMoveStep(post.id, -1)}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium border border-zinc-200 rounded-lg text-zinc-800 hover:bg-zinc-50 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Earlier</span>
                </button>
                <button
                  type="button"
                  disabled={index === totalCount - 1}
                  onClick={() => onMoveStep(post.id, 1)}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium border border-zinc-200 rounded-lg text-zinc-800 hover:bg-zinc-50 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  <span>Later</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => onMoveToTop(post.id)}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium border border-zinc-200 rounded-lg text-zinc-800 hover:bg-zinc-50 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  <ArrowUpToLine className="w-3.5 h-3.5" />
                  <span>Top</span>
                </button>
              </div>
            </div>

            {/* Caption / Art Direction Note */}
            <div>
              <label
                htmlFor="post-caption-note"
                className="block text-xs font-medium text-zinc-700 mb-2"
              >
                Caption or Note
              </label>
              <textarea
                id="post-caption-note"
                rows={3}
                value={post.caption}
                onChange={(e) => onUpdatePost(post.id, { caption: e.target.value })}
                placeholder="Add art direction notes or draft caption..."
                className="w-full text-sm text-zinc-900 bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 focus:outline-none focus:bg-white focus:border-[#0095F6] resize-none"
              />
            </div>
          </div>

          <div className="pt-6 mt-6 border-t border-zinc-100 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                onRemovePost(post.id);
                onClose();
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove Post</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-white bg-zinc-950 hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
