import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  HardDrive,
  Upload,
  FileText,
  Image as ImageIcon,
  Film,
  Music,
  Check,
  Search,
  FolderOpen,
  Sparkles,
} from 'lucide-react';
import {
  listAllEntries,
  uploadFilesToExplorer,
  formatBytes,
  SYSTEM_FOLDER_IDS,
  type OSFileEntry,
} from '../services/osFileSystem';
import { GooeyTabs } from './animata';

export interface FilePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectFiles: (files: File[], frostedEntries?: OSFileEntry[]) => void;
  multiple?: boolean;
  accept?: string;
  title?: string;
  subtitle?: string;
}

const FOLDER_FILTERS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All files' },
  { id: SYSTEM_FOLDER_IDS.DOWNLOADS, label: 'Downloads' },
  { id: SYSTEM_FOLDER_IDS.UPLOADS, label: 'Uploads' },
  { id: SYSTEM_FOLDER_IDS.DOCUMENTS, label: 'Documents' },
  { id: SYSTEM_FOLDER_IDS.PICTURES, label: 'Pictures' },
  { id: SYSTEM_FOLDER_IDS.MUSIC, label: 'Music' },
];

function entryToFile(entry: OSFileEntry): File {
  const mime = entry.mimeType && entry.mimeType !== 'inode/directory'
    ? entry.mimeType
    : 'application/octet-stream';
  if (entry.blob) {
    return new File([entry.blob], entry.name, {
      type: mime,
      lastModified: entry.updatedAt || entry.createdAt || Date.now(),
    });
  }
  return new File([], entry.name, {
    type: mime,
    lastModified: entry.updatedAt || entry.createdAt || Date.now(),
  });
}

const EntryThumbnail: React.FC<{ entry: OSFileEntry }> = ({ entry }) => {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const mime = (entry.mimeType || '').toLowerCase();

  useEffect(() => {
    if (!entry.blob || !mime.startsWith('image/')) {
      setThumbUrl(null);
      return;
    }
    const url = URL.createObjectURL(entry.blob);
    setThumbUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [entry.blob, mime]);

  if (thumbUrl) {
    return (
      <img
        src={thumbUrl}
        alt={entry.name}
        className="w-10 h-10 rounded-xl object-cover border border-black/[0.06] dark:border-white/10 shrink-0"
      />
    );
  }

  return (
    <div className="w-10 h-10 rounded-xl bg-black/[0.05] dark:bg-white/[0.07] flex items-center justify-center text-[var(--brand-blue)] shrink-0">
      {mime.startsWith('image/') ? (
        <ImageIcon className="w-4 h-4" />
      ) : mime.startsWith('video/') ? (
        <Film className="w-4 h-4" />
      ) : mime.startsWith('audio/') ? (
        <Music className="w-4 h-4" />
      ) : (
        <FileText className="w-4 h-4" />
      )}
    </div>
  );
};

export const FilePickerModal: React.FC<FilePickerModalProps> = ({
  isOpen,
  onClose,
  onSelectFiles,
  multiple = true,
  accept = '*',
  title = 'Attach Files',
  subtitle = 'Pick from Frosted File Explorer or your device storage',
}) => {
  const [activeTab, setActiveTab] = useState<'frosted' | 'device'>('frosted');
  const [frostedEntries, setFrostedEntries] = useState<OSFileEntry[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [saveDeviceToFrosted, setSaveDeviceToFrosted] = useState(true);
  const [dragActive, setDragActive] = useState(false);
  const deviceInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    setSelectedIds([]);
    setSearchQuery('');
    setFolderFilter('all');
    listAllEntries()
      .then((entries) => {
        const files = entries
          .filter((e) => e.kind === 'file')
          .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
        setFrostedEntries(files);
        if (files.length === 0) {
          setActiveTab('device');
        } else {
          setActiveTab('frosted');
        }
      })
      .catch(() => {
        setFrostedEntries([]);
      })
      .finally(() => setLoading(false));
  }, [isOpen]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return frostedEntries.filter((entry) => {
      if (folderFilter !== 'all' && entry.parentId !== folderFilter) return false;
      if (q && !entry.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [frostedEntries, folderFilter, searchQuery]);

  const processDeviceFiles = async (fileList: FileList | File[] | null) => {
    if (!fileList) return;
    const rawFiles = Array.from(fileList);
    if (rawFiles.length === 0) return;
    const picked = multiple ? rawFiles : [rawFiles[0]];

    let savedEntries: OSFileEntry[] | undefined;
    if (saveDeviceToFrosted) {
      try {
        savedEntries = await uploadFilesToExplorer(picked, SYSTEM_FOLDER_IDS.UPLOADS, true);
      } catch {}
    }

    onSelectFiles(picked, savedEntries);
    onClose();
  };

  const handleDeviceUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    void processDeviceFiles(files);
    e.target.value = '';
  };

  const toggleSelect = (id: string) => {
    if (multiple) {
      setSelectedIds((prev) =>
        prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
      );
    } else {
      setSelectedIds((prev) => (prev[0] === id ? [] : [id]));
    }
  };

  const handleConfirmFrosted = () => {
    const selectedEntries = frostedEntries.filter((e) => selectedIds.includes(e.id));
    const finalEntries = multiple ? selectedEntries : selectedEntries.slice(0, 1);
    const chosen = finalEntries.map(entryToFile);
    if (chosen.length > 0) {
      onSelectFiles(chosen, finalEntries);
    }
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[320] flex items-center justify-center p-4 bg-black/65 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="frost-modal w-full max-w-2xl rounded-3xl border border-black/[0.08] dark:border-white/[0.1] shadow-2xl overflow-hidden flex flex-col max-h-[86vh]"
          >
            {/* Header */}
            <div className="px-5 sm:px-6 py-4 border-b border-black/[0.07] dark:border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-[var(--brand-blue)]/15 text-[var(--brand-blue)] flex items-center justify-center shrink-0">
                  <HardDrive className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold text-zinc-950 dark:text-white text-base leading-tight truncate">
                    {title}
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                    {subtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close file picker"
                className="w-8 h-8 rounded-full bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Source Switcher */}
            <div className="flex items-center gap-2 px-5 sm:px-6 py-3 border-b border-black/[0.07] dark:border-white/[0.08] shrink-0 overflow-x-auto">
              <GooeyTabs
                activeIndex={activeTab === 'device' ? 1 : 0}
                onActiveIndexChange={(idx) => setActiveTab(idx === 1 ? 'device' : 'frosted')}
                className="shrink-0"
              >
                <GooeyTabs.List aria-label="File source">
                  <GooeyTabs.Tab
                    color="bg-blue-600"
                    badge={frostedEntries.length > 0 ? frostedEntries.length : undefined}
                  >
                    <GooeyTabs.Icon>
                      <FolderOpen />
                    </GooeyTabs.Icon>
                    <GooeyTabs.Label>Frosted Files</GooeyTabs.Label>
                  </GooeyTabs.Tab>
                  <GooeyTabs.Tab color="bg-purple-600">
                    <GooeyTabs.Icon>
                      <Upload />
                    </GooeyTabs.Icon>
                    <GooeyTabs.Label>Real File Explorer</GooeyTabs.Label>
                  </GooeyTabs.Tab>
                </GooeyTabs.List>
              </GooeyTabs>
            </div>

            {/* Content */}
            <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6">
              {activeTab === 'frosted' ? (
                <div className="space-y-4">
                  {/* Search + Folder Filter */}
                  <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
                    <div className="relative flex-1 min-w-0">
                      <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search Frosted Files..."
                        className="w-full h-9 pl-9 pr-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/[0.07] dark:border-white/[0.08] text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:border-[var(--brand-blue)]"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                    {FOLDER_FILTERS.map((f) => (
                      <motion.button
                        key={f.id}
                        type="button"
                        whileTap={{ scale: 0.95 }}
                        transition={{ type: 'spring', stiffness: 520, damping: 32, mass: 0.5 }}
                        onClick={() => setFolderFilter(f.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium shrink-0 transition-colors cursor-pointer ${
                          folderFilter === f.id
                            ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-semibold'
                            : 'bg-black/[0.04] dark:bg-white/[0.05] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.08] dark:hover:bg-white/[0.1]'
                        }`}
                      >
                        {f.label}
                      </motion.button>
                    ))}
                  </div>

                  {loading ? (
                    <div className="py-12 text-center text-zinc-500 dark:text-zinc-400 text-sm">
                      Loading Frosted Files...
                    </div>
                  ) : filteredEntries.length === 0 ? (
                    <div className="py-12 text-center space-y-3">
                      <p className="text-sm text-zinc-500 dark:text-zinc-400">
                        {frostedEntries.length === 0
                          ? 'No files in Frosted File Explorer yet.'
                          : 'No files match your filter.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('device')}
                        className="px-4 py-2 rounded-xl bg-[var(--brand-blue)] text-white text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                      >
                        Upload from Device Explorer
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {filteredEntries.map((entry) => {
                        const isSelected = selectedIds.includes(entry.id);
                        return (
                          <motion.button
                            key={entry.id}
                            type="button"
                            whileTap={{ scale: 0.98 }}
                            transition={{ type: 'spring', stiffness: 480, damping: 32, mass: 0.5 }}
                            onClick={() => toggleSelect(entry.id)}
                            className={`text-left group p-3 rounded-2xl border transition-all cursor-pointer flex items-center gap-3 ${
                              isSelected
                                ? 'bg-[var(--brand-blue)]/12 border-[var(--brand-blue)] text-zinc-950 dark:text-white'
                                : 'bg-black/[0.025] dark:bg-white/[0.03] border-black/[0.06] dark:border-white/[0.07] hover:border-black/[0.14] dark:hover:border-white/[0.16] text-zinc-800 dark:text-zinc-200'
                            }`}
                          >
                            <EntryThumbnail entry={entry} />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium truncate">{entry.name}</p>
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
                                {formatBytes(entry.size)}
                              </p>
                            </div>
                            <motion.div
                              animate={{ scale: isSelected ? 1 : 0.9 }}
                              transition={{ type: 'spring', stiffness: 560, damping: 26, mass: 0.45 }}
                              className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                                isSelected
                                  ? 'bg-[var(--brand-blue)] border-[var(--brand-blue)] text-white'
                                  : 'border-zinc-300 dark:border-zinc-600 bg-transparent'
                              }`}
                            >
                              <AnimatePresence initial={false}>
                                {isSelected && (
                                  <motion.span
                                    key="check"
                                    initial={{ scale: 0, opacity: 0 }}
                                    animate={{ scale: 1, opacity: 1 }}
                                    exit={{ scale: 0, opacity: 0 }}
                                    transition={{ type: 'spring', stiffness: 600, damping: 24, mass: 0.4 }}
                                    className="flex items-center justify-center"
                                  >
                                    <Check className="w-3 h-3 stroke-[3]" />
                                  </motion.span>
                                )}
                              </AnimatePresence>
                            </motion.div>
                          </motion.button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    void processDeviceFiles(e.dataTransfer.files);
                  }}
                  className={`py-10 px-6 rounded-3xl border-2 border-dashed flex flex-col items-center justify-center text-center transition-colors ${
                    dragActive
                      ? 'border-[var(--brand-blue)] bg-[var(--brand-blue)]/8'
                      : 'border-black/[0.12] dark:border-white/[0.12] bg-black/[0.02] dark:bg-white/[0.02]'
                  }`}
                >
                  <motion.div
                    animate={{ y: dragActive ? -5 : 0, scale: dragActive ? 1.06 : 1 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 24, mass: 0.5 }}
                    className="w-14 h-14 rounded-2xl bg-[var(--brand-blue)]/15 text-[var(--brand-blue)] flex items-center justify-center mb-4"
                  >
                    <Upload className="w-7 h-7" />
                  </motion.div>
                  <h4 className="text-zinc-950 dark:text-white font-semibold text-base mb-1">
                    Upload from Real File Explorer
                  </h4>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mb-5 leading-relaxed">
                    Drag and drop files here, or browse your computer/phone storage for documents, code, photos, audio, or video.
                  </p>

                  <label className="px-5 py-2.5 rounded-2xl bg-[var(--brand-blue)] hover:opacity-95 text-white font-semibold text-sm transition-opacity cursor-pointer shadow-sm">
                    Browse Device Files
                    <input
                      ref={deviceInputRef}
                      type="file"
                      accept={accept}
                      multiple={multiple}
                      onChange={handleDeviceUpload}
                      className="hidden"
                    />
                  </label>

                  <label className="mt-5 inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={saveDeviceToFrosted}
                      onChange={(e) => setSaveDeviceToFrosted(e.target.checked)}
                      className="rounded border-zinc-300 dark:border-zinc-600 accent-[var(--brand-blue)]"
                    />
                    <span className="inline-flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-[var(--brand-blue)]" />
                      Also save a copy to Frosted File Explorer
                    </span>
                  </label>
                </div>
              )}
            </div>

            {/* Footer */}
            {activeTab === 'frosted' && (
              <div className="px-5 sm:px-6 py-3.5 border-t border-black/[0.07] dark:border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
                <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                  {selectedIds.length} file{selectedIds.length === 1 ? '' : 's'} selected
                </span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-xl bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.06] dark:hover:bg-white/[0.11] text-zinc-700 dark:text-zinc-300 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={selectedIds.length === 0}
                    onClick={handleConfirmFrosted}
                    className={`px-5 py-2 rounded-xl text-xs font-semibold transition-opacity ${
                      selectedIds.length > 0
                        ? 'bg-[var(--brand-blue)] hover:opacity-95 text-white shadow-sm cursor-pointer'
                        : 'bg-black/[0.06] dark:bg-white/[0.08] text-zinc-400 dark:text-zinc-500 cursor-not-allowed'
                    }`}
                  >
                    Attach Selected
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
