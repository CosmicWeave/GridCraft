import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

interface CreateProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (options: {
    handle: string;
    displayName: string;
    category: string;
    withSamples: boolean;
  }) => void;
}

export const CreateProfileModal: React.FC<CreateProfileModalProps> = ({
  isOpen,
  onClose,
  onCreate,
}) => {
  const [handle, setHandle] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [category, setCategory] = useState('');
  const [withSamples, setWithSamples] = useState(false);
  const handleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setHandle('');
    setDisplayName('');
    setCategory('');
    setWithSamples(false);
    window.setTimeout(() => handleInputRef.current?.focus(), 20);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedHandle =
      handle
        .trim()
        .replace(/^@+/, '')
        .toLowerCase()
        .replace(/\s+/g, '.') || 'new.studio';
    const cleanedName = displayName.trim() || cleanedHandle;
    onCreate({
      handle: cleanedHandle,
      displayName: cleanedName,
      category: category.trim(),
      withSamples,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/70 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Create new profile"
    >
      <div
        className="w-full max-w-md bg-white rounded-2xl border border-zinc-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-zinc-100">
          <h2 className="font-display text-base font-semibold text-zinc-950">
            New Instagram Profile
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close new profile dialog"
            className="w-8 h-8 rounded-full hover:bg-zinc-100 text-zinc-500 hover:text-zinc-900 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label
              htmlFor="new-profile-handle"
              className="block text-xs font-medium text-zinc-700 mb-1.5"
            >
              Instagram Handle
            </label>
            <input
              ref={handleInputRef}
              id="new-profile-handle"
              type="text"
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="studio.sol"
              className="w-full text-sm bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-zinc-950 focus:outline-none focus:bg-white focus:border-[#0095F6]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="new-profile-name"
                className="block text-xs font-medium text-zinc-700 mb-1.5"
              >
                Display Name
              </label>
              <input
                id="new-profile-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Studio Sol"
                className="w-full text-sm bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-zinc-950 focus:outline-none focus:bg-white focus:border-[#0095F6]"
              />
            </div>

            <div>
              <label
                htmlFor="new-profile-category"
                className="block text-xs font-medium text-zinc-700 mb-1.5"
              >
                Category (Optional)
              </label>
              <input
                id="new-profile-category"
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Brand Identity"
                className="w-full text-sm bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-zinc-950 focus:outline-none focus:bg-white focus:border-[#0095F6]"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-zinc-700 mb-1.5">
              Starting Grid
            </span>
            <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-100 rounded-lg">
              <button
                type="button"
                onClick={() => setWithSamples(false)}
                className={`py-2 px-3 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  !withSamples
                    ? 'bg-white text-zinc-950 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                Empty Grid
              </button>
              <button
                type="button"
                onClick={() => setWithSamples(true)}
                className={`py-2 px-3 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  withSamples
                    ? 'bg-white text-zinc-950 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                Sample Photos
              </button>
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium text-white bg-[#0095F6] hover:bg-[#0081D6] rounded-lg transition-colors cursor-pointer"
            >
              Create Profile
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
