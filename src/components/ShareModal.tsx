import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FolderInput,
  Link2,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';

interface ShareModalProps {
  isOpen: boolean;
  postCount: number;
  cloudSharingEnabled: boolean;
  activeShareId: string | null;
  hasUnsavedShareChanges: boolean;
  isBusy: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onCreateShareLink: () => Promise<string | null>;
  onUpdateShareLink: () => Promise<boolean>;
  onDownloadBundle: () => Promise<void>;
  onImportBundleFile: (file: File) => Promise<void>;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  postCount,
  cloudSharingEnabled,
  activeShareId,
  hasUnsavedShareChanges,
  isBusy,
  errorMessage,
  onClose,
  onCreateShareLink,
  onUpdateShareLink,
  onDownloadBundle,
  onImportBundleFile,
}) => {
  const [copied, setCopied] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  if (!isOpen) return null;

  const shareUrl = activeShareId
    ? `${window.location.origin}/?grid=${encodeURIComponent(activeShareId)}`
    : '';

  const copyLinkToClipboard = async (urlToCopy: string) => {
    try {
      await navigator.clipboard.writeText(urlToCopy);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const handleGenerateAndCopy = async () => {
    const newId = await onCreateShareLink();
    if (newId) {
      const nextUrl = `${window.location.origin}/?grid=${encodeURIComponent(newId)}`;
      await copyLinkToClipboard(nextUrl);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-zinc-950/70 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Share or transfer grid"
    >
      <div
        className="relative w-full max-w-lg bg-white rounded-2xl border border-zinc-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={importInputRef}
          type="file"
          accept=".gridcraft,.json,application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              void onImportBundleFile(file);
            }
            e.target.value = '';
          }}
        />

        {/* Header */}
        <div className="flex items-start justify-between px-6 pt-5 pb-4 border-b border-zinc-100">
          <div>
            <h2 className="font-display text-base font-semibold text-zinc-950">
              Share & Continue on Another Computer
            </h2>
            <p className="text-xs text-zinc-500 mt-1">
              Includes all {postCount} {postCount === 1 ? 'post' : 'posts'}, crop focus, profile bio, and layout settings.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="w-8 h-8 rounded-full hover:bg-zinc-100 text-zinc-500 hover:text-zinc-900 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {errorMessage && (
            <div className="px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {errorMessage}
            </div>
          )}

          {/* Method 1: Shareable Link */}
          {cloudSharingEnabled ? <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Link2 className="w-4 h-4 text-[#0095F6]" />
                <h3 className="font-display text-sm font-semibold text-zinc-950">
                  Shareable Link
                </h3>
              </div>
              {activeShareId && (
                <span className="text-xs text-zinc-500">
                  {hasUnsavedShareChanges ? 'Local edits pending sync' : 'Link up to date'}
                </span>
              )}
            </div>

            <p className="text-xs text-zinc-500 leading-relaxed">
              Send this URL to a collaborator. When they open it on another computer, your exact grid loads into their workspace so they can keep rearranging and adding photos.
            </p>

            {activeShareId ? (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    aria-label="Shareable grid link"
                    className="flex-1 min-w-0 text-xs text-zinc-800 bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 focus:outline-none focus:border-[#0095F6]"
                  />
                  <button
                    type="button"
                    onClick={() => void copyLinkToClipboard(shareUrl)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0095F6] hover:bg-[#0081D6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy Link'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void onUpdateShareLink()}
                    className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium border border-zinc-200 rounded-lg text-zinc-800 hover:bg-zinc-50 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {isBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>Save Changes to Link</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleGenerateAndCopy()}
                    className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium border border-zinc-200 rounded-lg text-zinc-800 hover:bg-zinc-50 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>New Separate Link</span>
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleGenerateAndCopy()}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-medium text-white bg-[#0095F6] hover:bg-[#0081D6] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {isBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Link2 className="w-4 h-4" />
                )}
                <span>{isBusy ? 'Creating Share Link...' : 'Create & Copy Share Link'}</span>
              </button>
            )}
          </div> : (
            <p className="text-xs text-zinc-500">
              Cloud sharing is unavailable on this site. Use a project file to transfer your grid.
            </p>
          )}

          {/* Method 2: Portable Project File */}
          <div className="pt-5 border-t border-zinc-100 space-y-3">
            <div className="flex items-center gap-2">
              <Download className="w-4 h-4 text-zinc-700" />
              <h3 className="font-display text-sm font-semibold text-zinc-950">
                Portable Project File
              </h3>
            </div>
            <p className="text-xs text-zinc-500 leading-relaxed">
              Export a self-contained <code className="px-1 py-0.5 bg-zinc-100 rounded text-zinc-700">.gridcraft.json</code> file to send via AirDrop, Slack, or email. Drop the file anywhere on the page on another computer to resume.
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void onDownloadBundle()}
                className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium border border-zinc-200 rounded-lg text-zinc-900 hover:bg-zinc-50 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export File</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => importInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium border border-zinc-200 rounded-lg text-zinc-900 hover:bg-zinc-50 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <FolderInput className="w-3.5 h-3.5" />
                <span>Import File</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
