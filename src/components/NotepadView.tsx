import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Download,
  FilePlus2,
  FileText,
  FolderOpen,
  Save,
  Search,
  WrapText,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  SYSTEM_FOLDER_IDS,
  createTextFile,
  exportBlobToDevice,
  formatBytes,
  getEntry,
  listAllEntries,
  subscribeFileSystem,
  updateTextFile,
  type OSFileEntry,
} from '../services/osFileSystem';
import { cn } from '../lib/utils';
import {
  MagneticButton,
  StatefulButton,
  TracingBeam,
  type ButtonActionState,
} from './aceternity';
import { ShimmeringText } from './animate-ui';

interface NotepadViewProps {
  requestedFile?: { entryId: string; nonce: number } | null;
}

type OpenMenu = 'file' | 'edit' | 'view' | null;

const TEXT_EXT_RE = /\.(txt|md|json|js|jsx|ts|tsx|css|html|csv|log|ini|xml|yml|yaml|sql|py|c|cpp|rs|go|sh)$/i;

export const NotepadView: React.FC<NotepadViewProps> = React.memo(({ requestedFile }) => {
  const [fileId, setFileId] = useState<string | null>(null);
  const [fileName, setFileName] = useState('Untitled.txt');
  const [content, setContent] = useState('');
  const [savedContent, setSavedContent] = useState('');
  const [wordWrap, setWordWrap] = useState(true);
  const [monospace, setMonospace] = useState(true);
  const [zoom, setZoom] = useState(100);
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [cursor, setCursor] = useState({ line: 1, col: 1 });
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<ButtonActionState>('idle');

  // Dialogs
  const [openPickerOpen, setOpenPickerOpen] = useState(false);
  const [textFiles, setTextFiles] = useState<OSFileEntry[]>([]);
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [saveAsName, setSaveAsName] = useState('Untitled.txt');
  const [saveAsFolder, setSaveAsFolder] = useState<string>(SYSTEM_FOLDER_IDS.DOCUMENTS);
  const [folders, setFolders] = useState<OSFileEntry[]>([]);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const menuBarRef = useRef<HTMLDivElement | null>(null);
  const findInputRef = useRef<HTMLInputElement | null>(null);
  const lastNonceRef = useRef<number | null>(null);
  const statusTimerRef = useRef<number | null>(null);

  const isDirty = content !== savedContent;

  const flashStatus = useCallback((msg: string) => {
    setStatusMsg(msg);
    if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => setStatusMsg(null), 2400);
  }, []);

  const loadFilesList = useCallback(async () => {
    const all = await listAllEntries();
    setFolders(all.filter((e) => e.kind === 'folder').sort((a, b) => a.name.localeCompare(b.name)));
    const readable = all
      .filter(
        (e) =>
          e.kind === 'file' &&
          (e.mimeType.startsWith('text/') ||
            e.mimeType === 'application/json' ||
            TEXT_EXT_RE.test(e.name))
      )
      .sort((a, b) => b.updatedAt - a.updatedAt);
    setTextFiles(readable);
  }, []);

  useEffect(() => {
    void loadFilesList();
    return subscribeFileSystem(() => {
      void loadFilesList();
    });
  }, [loadFilesList]);

  const openEntryById = useCallback(
    async (id: string) => {
      const entry = await getEntry(id);
      if (!entry || entry.kind !== 'file' || !entry.blob) {
        flashStatus('Unable to open file');
        return;
      }
      try {
        const text = await entry.blob.text();
        setFileId(entry.id);
        setFileName(entry.name);
        setContent(text);
        setSavedContent(text);
        setCursor({ line: 1, col: 1 });
        flashStatus(`Opened ${entry.name}`);
      } catch {
        flashStatus('Failed to read file contents');
      }
    },
    [flashStatus]
  );

  // Load file requested externally from File Explorer
  useEffect(() => {
    if (!requestedFile) return;
    if (lastNonceRef.current === requestedFile.nonce) return;
    lastNonceRef.current = requestedFile.nonce;
    void openEntryById(requestedFile.entryId);
  }, [requestedFile, openEntryById]);

  useEffect(() => {
    if (!openMenu) return;
    const onOutside = (e: MouseEvent) => {
      if (menuBarRef.current && !menuBarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [openMenu]);

  const updateCursorPos = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    const pos = el.selectionStart || 0;
    const before = el.value.slice(0, pos);
    const lines = before.split('\n');
    setCursor({ line: lines.length, col: (lines[lines.length - 1]?.length || 0) + 1 });
  }, []);

  const handleNew = () => {
    setOpenMenu(null);
    setFileId(null);
    setFileName('Untitled.txt');
    setContent('');
    setSavedContent('');
    setCursor({ line: 1, col: 1 });
    textareaRef.current?.focus();
    flashStatus('New document');
  };

  const handleOpenSaveAs = () => {
    setOpenMenu(null);
    setSaveAsName(fileName || 'Untitled.txt');
    setSaveAsOpen(true);
  };

  const handleSave = useCallback(async () => {
    setOpenMenu(null);
    if (fileId) {
      setSaveState('loading');
      const updated = await updateTextFile(fileId, content);
      if (updated) {
        setSavedContent(content);
        setSaveState('success');
        flashStatus(`Saved ${updated.name}`);
        window.setTimeout(() => setSaveState('idle'), 1200);
        return;
      }
      setSaveState('idle');
    }
    setSaveAsName(fileName || 'Untitled.txt');
    setSaveAsOpen(true);
  }, [fileId, fileName, content, flashStatus]);

  const handleConfirmSaveAs = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveState('loading');
    const cleaned = saveAsName.trim() || 'Untitled.txt';
    const created = await createTextFile(cleaned, content, saveAsFolder);
    setFileId(created.id);
    setFileName(created.name);
    setSavedContent(content);
    setSaveAsOpen(false);
    setSaveState('success');
    flashStatus(`Saved ${created.name} to Files`);
    window.setTimeout(() => setSaveState('idle'), 1200);
  };

  const handleExportDevice = () => {
    setOpenMenu(null);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    exportBlobToDevice(blob, fileName || 'Untitled.txt');
    flashStatus('Exported to device');
  };

  const handleInsertDate = () => {
    setOpenMenu(null);
    const el = textareaRef.current;
    const stamp = new Date().toLocaleString([], {
      hour: 'numeric',
      minute: '2-digit',
      month: 'numeric',
      day: 'numeric',
      year: 'numeric',
    });
    if (!el) {
      setContent((prev) => prev + stamp);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next = content.slice(0, start) + stamp + content.slice(end);
    setContent(next);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + stamp.length, start + stamp.length);
      updateCursorPos();
    });
  };

  const handleSelectAll = () => {
    setOpenMenu(null);
    const el = textareaRef.current;
    if (el) {
      el.focus();
      el.select();
    }
  };

  const handleFindNext = () => {
    const el = textareaRef.current;
    if (!el || !findQuery) return;
    const lowerVal = content.toLowerCase();
    const lowerQ = findQuery.toLowerCase();
    let idx = lowerVal.indexOf(lowerQ, el.selectionEnd);
    if (idx === -1) idx = lowerVal.indexOf(lowerQ, 0);
    if (idx === -1) {
      flashStatus(`Cannot find "${findQuery}"`);
      return;
    }
    el.focus();
    el.setSelectionRange(idx, idx + findQuery.length);
    updateCursorPos();
  };

  const handleReplaceAll = () => {
    if (!findQuery) return;
    const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(escaped, 'gi');
    const matches = content.match(re);
    if (!matches?.length) {
      flashStatus(`No matches for "${findQuery}"`);
      return;
    }
    setContent(content.replace(re, replaceQuery));
    flashStatus(`Replaced ${matches.length} ${matches.length === 1 ? 'occurrence' : 'occurrences'}`);
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      void handleSave();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      setFindOpen(true);
      window.requestAnimationFrame(() => findInputRef.current?.focus());
    } else if (e.key === 'F5') {
      e.preventDefault();
      handleInsertDate();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = content.slice(0, start) + '  ' + content.slice(end);
      setContent(next);
      window.requestAnimationFrame(() => {
        el.setSelectionRange(start + 2, start + 2);
        updateCursorPos();
      });
    }
  };

  const wordCount = useMemo(() => {
    const trimmed = content.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [content]);

  const matchCount = useMemo(() => {
    if (!findQuery) return 0;
    const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return (content.match(new RegExp(escaped, 'gi')) || []).length;
  }, [content, findQuery]);

  const menuBtnClass = (active: boolean) =>
    cn(
      'px-2.5 h-7 rounded-md text-[12px] font-medium transition-colors cursor-pointer',
      active
        ? 'bg-black/[0.08] dark:bg-white/[0.12] text-zinc-950 dark:text-white'
        : 'text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
    );

  const itemClass =
    'w-full flex items-center justify-between gap-4 px-2.5 py-1.5 rounded-md text-[12px] text-zinc-800 dark:text-zinc-100 hover:bg-[var(--brand-blue)] hover:text-white transition-colors cursor-pointer text-left';

  const fontSizePx = Math.round((14 * zoom) / 100);

  return (
    <TracingBeam accent="from-amber-400 via-sky-400 to-indigo-400" className="h-full">
    <div className="flex flex-col h-full w-full bg-[#fdfcfa] dark:bg-[#1b1c1f] text-zinc-900 dark:text-zinc-100 select-none overflow-hidden">
      {/* Editorial Paper Document Tab Header */}
      <div className="shrink-0 h-9 px-3 flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.07] bg-[#f5f3ee] dark:bg-[#1e1f23]">
        <div className="flex items-center gap-2 min-w-0">
          <div className="inline-flex items-center gap-2 px-3 h-7 rounded-t-lg bg-[#fdfcfa] dark:bg-[#1b1c1f] border border-b-0 border-black/[0.07] dark:border-white/[0.08] translate-y-[4px] max-w-[260px]">
            <FileText className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span className="text-[12px] font-medium truncate">
              <ShimmeringText text={fileName} duration={3.2} />
            </span>
            {isDirty && (
              <span
                className="w-2 h-2 rounded-full bg-amber-500 shrink-0"
                title="Unsaved changes"
              />
            )}
          </div>
          <button
            type="button"
            onClick={handleNew}
            title="New document"
            className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          <MagneticButton
            maxOffset={4}
            onClick={() => {
              void loadFilesList();
              setOpenPickerOpen(true);
            }}
            className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-[11.5px] font-medium text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Open</span>
          </MagneticButton>
          <StatefulButton
            state={saveState}
            loadingLabel="Saving…"
            successLabel="Saved"
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-[11.5px] font-medium bg-[var(--brand-blue)] text-white hover:opacity-90"
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Save</span>
          </StatefulButton>
        </div>
      </div>

      {/* Menu Bar (File / Edit / View) */}
      <div
        ref={menuBarRef}
        className="shrink-0 h-9 px-2 flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.07] bg-[#f9f9f9] dark:bg-[#24262b]"
      >
        <div className="flex items-center gap-0.5">
          {/* File */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'file' ? null : 'file'))}
              className={menuBtnClass(openMenu === 'file')}
            >
              File
            </button>
            <AnimatePresence>
              {openMenu === 'file' && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.12 }}
                  className="absolute left-0 top-full mt-1 w-56 p-1.5 rounded-xl border border-black/10 dark:border-white/[0.12] bg-white/95 dark:bg-[#2a2d34]/95 backdrop-blur-xl shadow-2xl z-40"
                >
                  <button type="button" onClick={handleNew} className={itemClass}>
                    <span>New</span>
                    <span className="text-[10.5px] opacity-60">Ctrl+N</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      void loadFilesList();
                      setOpenPickerOpen(true);
                    }}
                    className={itemClass}
                  >
                    <span>Open from Files…</span>
                    <span className="text-[10.5px] opacity-60">Ctrl+O</span>
                  </button>
                  <div className="my-1 border-t border-black/[0.07] dark:border-white/[0.08]" />
                  <button type="button" onClick={() => void handleSave()} className={itemClass}>
                    <span>Save</span>
                    <span className="text-[10.5px] opacity-60">Ctrl+S</span>
                  </button>
                  <button type="button" onClick={handleOpenSaveAs} className={itemClass}>
                    <span>Save As…</span>
                    <span className="text-[10.5px] opacity-60">Ctrl+Shift+S</span>
                  </button>
                  <div className="my-1 border-t border-black/[0.07] dark:border-white/[0.08]" />
                  <button type="button" onClick={handleExportDevice} className={itemClass}>
                    <span className="inline-flex items-center gap-2">
                      <Download className="w-3.5 h-3.5" />
                      <span>Download to device</span>
                    </span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Edit */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'edit' ? null : 'edit'))}
              className={menuBtnClass(openMenu === 'edit')}
            >
              Edit
            </button>
            <AnimatePresence>
              {openMenu === 'edit' && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.12 }}
                  className="absolute left-0 top-full mt-1 w-52 p-1.5 rounded-xl border border-black/10 dark:border-white/[0.12] bg-white/95 dark:bg-[#2a2d34]/95 backdrop-blur-xl shadow-2xl z-40"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      setFindOpen(true);
                      window.requestAnimationFrame(() => findInputRef.current?.focus());
                    }}
                    className={itemClass}
                  >
                    <span>Find / Replace</span>
                    <span className="text-[10.5px] opacity-60">Ctrl+F</span>
                  </button>
                  <button type="button" onClick={handleSelectAll} className={itemClass}>
                    <span>Select All</span>
                    <span className="text-[10.5px] opacity-60">Ctrl+A</span>
                  </button>
                  <div className="my-1 border-t border-black/[0.07] dark:border-white/[0.08]" />
                  <button type="button" onClick={handleInsertDate} className={itemClass}>
                    <span>Time / Date</span>
                    <span className="text-[10.5px] opacity-60">F5</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* View */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'view' ? null : 'view'))}
              className={menuBtnClass(openMenu === 'view')}
            >
              View
            </button>
            <AnimatePresence>
              {openMenu === 'view' && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.12 }}
                  className="absolute left-0 top-full mt-1 w-52 p-1.5 rounded-xl border border-black/10 dark:border-white/[0.12] bg-white/95 dark:bg-[#2a2d34]/95 backdrop-blur-xl shadow-2xl z-40"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setWordWrap((v) => !v);
                      setOpenMenu(null);
                    }}
                    className={itemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <WrapText className="w-3.5 h-3.5" />
                      <span>Word Wrap</span>
                    </span>
                    {wordWrap && <Check className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMonospace((v) => !v);
                      setOpenMenu(null);
                    }}
                    className={itemClass}
                  >
                    <span>Monospace Font</span>
                    {monospace && <Check className="w-3.5 h-3.5" />}
                  </button>
                  <div className="my-1 border-t border-black/[0.07] dark:border-white/[0.08]" />
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(200, z + 10))}
                    className={itemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <ZoomIn className="w-3.5 h-3.5" />
                      <span>Zoom In</span>
                    </span>
                    <span className="text-[10.5px] opacity-60">{zoom}%</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(60, z - 10))}
                    className={itemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <ZoomOut className="w-3.5 h-3.5" />
                      <span>Zoom Out</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setZoom(100);
                      setOpenMenu(null);
                    }}
                    className={itemClass}
                  >
                    <span>Restore Default Zoom</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setFindOpen((v) => !v);
            window.requestAnimationFrame(() => findInputRef.current?.focus());
          }}
          title="Find & Replace (Ctrl+F)"
          className={cn(
            'inline-flex items-center gap-1.5 px-2 h-7 rounded-md text-[11.5px] font-medium transition-colors cursor-pointer',
            findOpen
              ? 'bg-black/[0.08] dark:bg-white/[0.12] text-zinc-950 dark:text-white'
              : 'text-zinc-500 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] hover:text-zinc-900 dark:hover:text-white'
          )}
        >
          <Search className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Find</span>
        </button>
      </div>

      {/* Collapsible Find & Replace Bar */}
      <AnimatePresence>
        {findOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="shrink-0 overflow-hidden border-b border-black/[0.06] dark:border-white/[0.08] bg-[#f4f5f7] dark:bg-[#272930]"
          >
            <div className="px-3 py-2 flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[150px] max-w-xs">
                <input
                  ref={findInputRef}
                  type="text"
                  value={findQuery}
                  onChange={(e) => setFindQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleFindNext();
                    if (e.key === 'Escape') setFindOpen(false);
                  }}
                  placeholder="Find…"
                  className="w-full h-7 px-2.5 rounded-md border border-black/10 dark:border-white/15 bg-white dark:bg-[#1a1c21] text-[12px] outline-none focus:border-[var(--brand-blue)]"
                />
              </div>
              <div className="relative flex-1 min-w-[150px] max-w-xs">
                <input
                  type="text"
                  value={replaceQuery}
                  onChange={(e) => setReplaceQuery(e.target.value)}
                  placeholder="Replace with…"
                  className="w-full h-7 px-2.5 rounded-md border border-black/10 dark:border-white/15 bg-white dark:bg-[#1a1c21] text-[12px] outline-none focus:border-[var(--brand-blue)]"
                />
              </div>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                {findQuery ? `${matchCount} found` : ''}
              </span>
              <button
                type="button"
                onClick={handleFindNext}
                className="h-7 px-2.5 rounded-md text-[11.5px] font-medium bg-white dark:bg-white/[0.08] border border-black/10 dark:border-white/10 hover:bg-black/[0.04] dark:hover:bg-white/[0.14] cursor-pointer"
              >
                Next
              </button>
              <button
                type="button"
                onClick={handleReplaceAll}
                className="h-7 px-2.5 rounded-md text-[11.5px] font-medium bg-white dark:bg-white/[0.08] border border-black/10 dark:border-white/10 hover:bg-black/[0.04] dark:hover:bg-white/[0.14] cursor-pointer"
              >
                Replace all
              </button>
              <button
                type="button"
                onClick={() => setFindOpen(false)}
                aria-label="Close find bar"
                className="ml-auto w-7 h-7 rounded-md flex items-center justify-center text-zinc-500 hover:bg-black/[0.06] dark:hover:bg-white/[0.1] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Writing Area */}
      <div className="relative flex-1 min-h-0">
        <textarea
          ref={textareaRef}
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            updateCursorPos();
          }}
          onClick={updateCursorPos}
          onKeyUp={updateCursorPos}
          onKeyDown={handleEditorKeyDown}
          spellCheck
          wrap={wordWrap ? 'soft' : 'off'}
          placeholder="Start typing…"
          style={{ fontSize: `${fontSizePx}px`, lineHeight: 1.55 }}
          className={cn(
            'w-full h-full resize-none border-0 outline-none bg-transparent px-5 py-4 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 select-text',
            monospace ? 'font-mono' : 'font-sans',
            wordWrap ? 'whitespace-pre-wrap' : 'whitespace-pre overflow-x-auto'
          )}
        />
      </div>

      {/* Windows 11 Notepad Status Bar */}
      <footer className="shrink-0 h-7 px-3.5 flex items-center justify-between gap-3 border-t border-black/[0.06] dark:border-white/[0.07] bg-[#f3f3f3] dark:bg-[#202124] text-[11px] text-zinc-600 dark:text-zinc-400 tabular-nums">
        <div className="flex items-center gap-3 min-w-0">
          <span className="shrink-0">
            Ln {cursor.line}, Col {cursor.col}
          </span>
          <span className="hidden sm:inline text-zinc-300 dark:text-zinc-600">|</span>
          <span className="hidden sm:inline shrink-0">{content.length} characters</span>
          <span className="hidden md:inline text-zinc-300 dark:text-zinc-600">|</span>
          <span className="hidden md:inline shrink-0">
            {wordCount} {wordCount === 1 ? 'word' : 'words'}
          </span>
          {statusMsg && (
            <span className="ml-1 text-[var(--brand-blue)] font-medium truncate">
              {statusMsg}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span>{zoom}%</span>
          <span className="text-zinc-300 dark:text-zinc-600">|</span>
          <span>{isDirty ? 'Modified' : 'Saved'}</span>
          <span className="hidden sm:inline text-zinc-300 dark:text-zinc-600">|</span>
          <span className="hidden sm:inline">UTF-8</span>
        </div>
      </footer>

      {/* Open From Frosted Files Dialog */}
      <AnimatePresence>
        {openPickerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setOpenPickerOpen(false);
            }}
            className="absolute inset-0 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4 z-50"
          >
            <div className="w-full max-w-md rounded-2xl border border-black/10 dark:border-white/[0.12] bg-white dark:bg-[#1f2127] shadow-2xl overflow-hidden flex flex-col max-h-[75%]">
              <div className="px-4 py-3 border-b border-black/[0.07] dark:border-white/[0.08] flex items-center justify-between">
                <h3 className="text-sm font-semibold">Open from Frosted Files</h3>
                <button
                  type="button"
                  onClick={() => setOpenPickerOpen(false)}
                  className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-500 hover:bg-black/[0.06] dark:hover:bg-white/[0.1] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
                {textFiles.length === 0 ? (
                  <div className="py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
                    No text files saved yet. Save a note to see it here.
                  </div>
                ) : (
                  textFiles.map((f) => (
                    <motion.button
                      key={f.id}
                      type="button"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      whileTap={{ scale: 0.98 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      onClick={() => {
                        setOpenPickerOpen(false);
                        void openEntryById(f.id);
                      }}
                      className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 text-sky-500 shrink-0" />
                        <span className="text-[12.5px] font-medium truncate">{f.name}</span>
                      </span>
                      <span className="text-[11px] text-zinc-400 shrink-0 tabular-nums">
                        {formatBytes(f.size)}
                      </span>
                    </motion.button>
                  ))
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Save As Dialog */}
      <AnimatePresence>
        {saveAsOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setSaveAsOpen(false);
            }}
            className="absolute inset-0 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4 z-50"
          >
            <form
              onSubmit={handleConfirmSaveAs}
              className="w-full max-w-sm rounded-2xl border border-black/10 dark:border-white/[0.12] bg-white dark:bg-[#1f2127] shadow-2xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Save As to Frosted Files</h3>
                <button
                  type="button"
                  onClick={() => setSaveAsOpen(false)}
                  className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-500 hover:bg-black/[0.06] dark:hover:bg-white/[0.1] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-zinc-500">File name</label>
                <input
                  type="text"
                  autoFocus
                  value={saveAsName}
                  onChange={(e) => setSaveAsName(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-black/10 dark:border-white/15 bg-zinc-50 dark:bg-[#14161a] text-sm outline-none focus:border-[var(--brand-blue)]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-zinc-500">Folder</label>
                <select
                  value={saveAsFolder}
                  onChange={(e) => setSaveAsFolder(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-black/10 dark:border-white/15 bg-zinc-50 dark:bg-[#14161a] text-sm outline-none focus:border-[var(--brand-blue)]"
                >
                  {folders.map((folder) => (
                    <option key={folder.id} value={folder.id}>
                      {folder.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSaveAsOpen(false)}
                  className="h-8 px-3 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-8 px-3.5 rounded-lg text-xs font-semibold bg-[var(--brand-blue)] text-white hover:opacity-90 cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
    </TracingBeam>
  );
});
