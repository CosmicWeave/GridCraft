import React, { useState } from 'react';
import { ImagePlus, RotateCcw, Trash2, Undo2 } from 'lucide-react';
import { AspectRatioMode, GutterMode } from '../types';

interface StudioRailProps {
  postCount: number;
  aspectRatio: AspectRatioMode;
  gutterSize: GutterMode;
  canUndo: boolean;
  onAspectRatioChange: (ratio: AspectRatioMode) => void;
  onGutterSizeChange: (gutter: GutterMode) => void;
  onOpenFilePicker: () => void;
  onDropFiles: (files: FileList) => void;
  onUndo: () => void;
  onClearGrid: () => void;
  onLoadSamples: () => void;
}

export const StudioRail: React.FC<StudioRailProps> = ({
  postCount,
  aspectRatio,
  gutterSize,
  canUndo,
  onAspectRatioChange,
  onGutterSizeChange,
  onOpenFilePicker,
  onDropFiles,
  onUndo,
  onClearGrid,
  onLoadSamples,
}) => {
  const [dropActive, setDropActive] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <aside id="studio-controls" className="w-full lg:w-[340px] shrink-0 space-y-5">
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
          className={`mt-4 w-full py-7 px-4 rounded-xl border border-dashed transition-colors flex flex-col items-center justify-center text-center cursor-pointer ${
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
          Drag image files anywhere onto the browser window to prepend them to your feed, or drop directly onto a specific tile to insert at that slot.
        </p>
        <p>
          Drag any tile inside the 3-column grid to test visual rhythm, click a tile to adjust crop focus, or press <kbd className="px-1.5 py-0.5 bg-zinc-100 border border-zinc-200 rounded text-[11px] text-zinc-700">Ctrl/⌘ Z</kbd> to undo.
        </p>
      </div>
    </aside>
  );
};
