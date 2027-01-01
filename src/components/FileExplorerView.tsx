import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Download,
  File as FileIcon,
  FileArchive,
  FileAudio,
  FileCode2,
  FileImage,
  FilePlus2,
  FileText,
  FileVideo,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Home,
  LayoutGrid,
  Link2,
  List,
  Loader2,
  Monitor,
  Music,
  PanelRight,
  Pencil,
  RefreshCw,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { GooeyInput } from './ui/gooey-input';
import {
  SYSTEM_FOLDER_IDS,
  captureDownloadFromUrl,
  createFolder,
  createTextFile,
  deleteEntries,
  exportEntryToDevice,
  formatBytes,
  listAllEntries,
  moveEntry,
  renameEntry,
  subscribeFileSystem,
  toggleStarEntry,
  uploadFilesToExplorer,
  type OSFileEntry,
} from '../services/osFileSystem';
import { cn } from '../lib/utils';
import {
  DirectionAwareHover,
  GlareCard,
  Lens,
  StatefulButton,
  type ButtonActionState,
} from './aceternity';
import { FileUpload } from './ui/file-upload';
import { Magnetic, Progress, ShimmeringText } from './animate-ui';
import { WindowsContextMenu, type WindowsContextMenuState } from './WindowsContextMenu';

type VirtualViewId = 'home' | 'starred';
type LocationId = VirtualViewId | string;
type SortKey = 'date' | 'name' | 'size' | 'type';

interface FileExplorerViewProps {
  requestedLocation?: { folderId: string; highlightId?: string; nonce: number; autoOpen?: boolean } | null;
  onOpenInNotepad?: (entryId: string) => void;
}

const PINNED_FOLDERS: Array<{
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
  bgTint: string;
}> = [
  { id: SYSTEM_FOLDER_IDS.DESKTOP, label: 'Desktop', icon: Monitor, accent: 'text-indigo-500', bgTint: 'bg-indigo-500/12' },
  { id: SYSTEM_FOLDER_IDS.DOWNLOADS, label: 'Downloads', icon: Download, accent: 'text-sky-500', bgTint: 'bg-sky-500/12' },
  { id: SYSTEM_FOLDER_IDS.DOCUMENTS, label: 'Documents', icon: FileText, accent: 'text-blue-500', bgTint: 'bg-blue-500/12' },
  { id: SYSTEM_FOLDER_IDS.PICTURES, label: 'Pictures', icon: FileImage, accent: 'text-emerald-500', bgTint: 'bg-emerald-500/12' },
  { id: SYSTEM_FOLDER_IDS.MUSIC, label: 'Music', icon: Music, accent: 'text-pink-500', bgTint: 'bg-pink-500/12' },
];

function getFileCategory(
  entry: OSFileEntry
): 'folder' | 'image' | 'video' | 'audio' | 'pdf' | 'html' | 'text' | 'code' | 'archive' | 'other' {
  if (entry.kind === 'folder') return 'folder';
  const mt = (entry.mimeType || '').toLowerCase();
  const ext = (entry.name.split('.').pop() || '').toLowerCase();
  if (mt.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif'].includes(ext)) return 'image';
  if (mt.startsWith('video/') || ['mp4', 'webm', 'mov', 'mkv', 'm4v', 'avi'].includes(ext)) return 'video';
  if (mt.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac', 'opus'].includes(ext)) return 'audio';
  if (mt === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (mt === 'text/html' || ['html', 'htm', 'xhtml'].includes(ext)) return 'html';
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext) || mt.includes('zip') || mt.includes('compressed')) return 'archive';
  if (['js', 'ts', 'tsx', 'jsx', 'css', 'json', 'py', 'java', 'cpp', 'c', 'rs', 'go', 'sql', 'xml', 'yml', 'yaml'].includes(ext)) return 'code';
  if (mt.startsWith('text/') || ['txt', 'md', 'csv', 'log', 'ini'].includes(ext)) return 'text';
  return 'other';
}

function getFileTypeLabel(entry: OSFileEntry): string {
  if (entry.kind === 'folder') return 'File folder';
  const ext = (entry.name.split('.').pop() || '').toUpperCase();
  const cat = getFileCategory(entry);
  switch (cat) {
    case 'image':
      return ext ? `${ext} File` : 'Image file';
    case 'video':
      return ext ? `${ext} Video` : 'Video file';
    case 'audio':
      return ext ? `${ext} Audio` : 'Audio file';
    case 'pdf':
      return 'PDF Document';
    case 'text':
      return ext === 'MD' ? 'Markdown File' : 'Text Document';
    case 'code':
      return ext ? `${ext} Source File` : 'Code file';
    case 'html':
      return 'HTML Document';
    case 'archive':
      return 'Compressed Folder';
    default:
      return ext && ext !== entry.name.toUpperCase() ? `${ext} File` : 'File';
  }
}

function isEditableText(entry: OSFileEntry): boolean {
  const cat = getFileCategory(entry);
  return cat === 'text' || cat === 'code' || cat === 'html';
}

function renderEntryIcon(entry: OSFileEntry, className = 'w-5 h-5') {
  const cat = getFileCategory(entry);
  switch (cat) {
    case 'folder':
      return <Folder className={cn(className, 'text-amber-400 fill-amber-400/75')} />;
    case 'image':
      return <FileImage className={cn(className, 'text-emerald-500')} />;
    case 'video':
      return <FileVideo className={cn(className, 'text-violet-500')} />;
    case 'audio':
      return <FileAudio className={cn(className, 'text-pink-500')} />;
    case 'pdf':
      return <FileText className={cn(className, 'text-rose-500')} />;
    case 'html':
      return <FileCode2 className={cn(className, 'text-orange-500')} />;
    case 'code':
      return <FileCode2 className={cn(className, 'text-amber-500')} />;
    case 'text':
      return <FileText className={cn(className, 'text-sky-500')} />;
    case 'archive':
      return <FileArchive className={cn(className, 'text-orange-500')} />;
    default:
      return <FileIcon className={cn(className, 'text-zinc-500 dark:text-zinc-400')} />;
  }
}

function formatDateWin11(ts: number): string {
  if (!ts || ts < 1000) return '—';
  const d = new Date(ts);
  return `${d.toLocaleDateString([], {
    month: 'numeric',
    day: 'numeric',
    year: 'numeric',
  })} ${d.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  })}`;
}

const ImageThumb: React.FC<{ blob?: Blob; alt: string; className?: string }> = ({
  blob,
  alt,
  className,
}) => {
  const [src, setSrc] = useState<string | null>(null);
  const isVideo = Boolean(blob && blob.type && blob.type.startsWith('video/'));

  useEffect(() => {
    if (!blob) {
      setSrc(null);
      return;
    }
    const url = URL.createObjectURL(blob);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [blob]);

  if (!src) {
    return isVideo ? (
      <FileVideo className="w-9 h-9 text-violet-500/70" />
    ) : (
      <FileImage className="w-9 h-9 text-emerald-500/70" />
    );
  }

  if (isVideo) {
    return (
      <video
        src={`${src}#t=0.1`}
        muted
        playsInline
        preload="metadata"
        aria-label={alt}
        className={cn('w-full h-full object-cover pointer-events-none', className)}
      />
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="eager"
      draggable={false}
      className={cn('w-full h-full object-cover', className)}
    />
  );
};

function hasVisualThumbnail(entry: OSFileEntry): boolean {
  if (entry.kind !== 'file' || !entry.blob) return false;
  const cat = getFileCategory(entry);
  return cat === 'image' || cat === 'video';
}

export const FileExplorerView: React.FC<FileExplorerViewProps> = React.memo(({
  requestedLocation,
  onOpenInNotepad,
}) => {
  const [entries, setEntries] = useState<OSFileEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [history, setHistory] = useState<LocationId[]>([SYSTEM_FOLDER_IDS.DOWNLOADS]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const location = history[historyIndex];

  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pendingOpenId, setPendingOpenId] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  // Command bar dropdowns
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const commandBarRef = useRef<HTMLDivElement | null>(null);

  // Dialogs
  const [previewEntry, setPreviewEntry] = useState<OSFileEntry | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [htmlPreviewMode, setHtmlPreviewMode] = useState<'render' | 'source'>('render');

  const [renameTarget, setRenameTarget] = useState<OSFileEntry | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const [moveTarget, setMoveTarget] = useState<OSFileEntry | null>(null);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const [newNoteOpen, setNewNoteOpen] = useState(false);
  const [newNoteName, setNewNoteName] = useState('New Text Document.txt');
  const [newNoteBody, setNewNoteBody] = useState('');

  const [urlDownloadOpen, setUrlDownloadOpen] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [urlFilename, setUrlFilename] = useState('');
  const [urlActionState, setUrlActionState] = useState<ButtonActionState>('idle');
  const [itemCtxMenu, setItemCtxMenu] = useState<WindowsContextMenuState | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastReqNonceRef = useRef<number | null>(null);
  const historyRef = useRef<LocationId[]>([SYSTEM_FOLDER_IDS.DOWNLOADS]);
  const historyIndexRef = useRef<number>(0);

  const commitHistory = useCallback((nextHistory: LocationId[], nextIdx: number) => {
    historyRef.current = nextHistory;
    historyIndexRef.current = nextIdx;
    setHistory(nextHistory);
    setHistoryIndex(nextIdx);
  }, []);

  const showNotice = useCallback((text: string, tone: 'ok' | 'err' = 'ok') => {
    setStatusToast({ text, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setStatusToast(null), 2800);
  }, []);

  const refresh = useCallback(async () => {
    const data = await listAllEntries();
    setEntries(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
    return subscribeFileSystem(() => {
      void refresh();
    });
  }, [refresh]);

  useEffect(() => {
    if (!newMenuOpen && !sortMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (commandBarRef.current && !commandBarRef.current.contains(e.target as Node)) {
        setNewMenuOpen(false);
        setSortMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [newMenuOpen, sortMenuOpen]);

  // Honor external jump requests (e.g., clicking "Show" from download toast)
  useEffect(() => {
    if (!requestedLocation) return;
    if (lastReqNonceRef.current === requestedLocation.nonce) return;
    lastReqNonceRef.current = requestedLocation.nonce;
    const targetLoc = requestedLocation.folderId || SYSTEM_FOLDER_IDS.DOWNLOADS;
    const next = historyRef.current.slice(0, historyIndexRef.current + 1);
    if (next[next.length - 1] !== targetLoc) next.push(targetLoc);
    commitHistory(next, next.length - 1);
    setSearchQuery('');
    if (requestedLocation.highlightId) {
      setSelectedId(requestedLocation.highlightId);
      if (requestedLocation.autoOpen) {
        setPendingOpenId(requestedLocation.highlightId);
      }
    }
  }, [requestedLocation, commitHistory]);

  // Preview blob URL management
  useEffect(() => {
    setHtmlPreviewMode('render');
    if (!previewEntry || previewEntry.kind !== 'file' || !previewEntry.blob) {
      setPreviewUrl(null);
      setPreviewText(null);
      return;
    }
    const cat = getFileCategory(previewEntry);
    const url = URL.createObjectURL(previewEntry.blob);
    setPreviewUrl(url);
    if (cat === 'text' || cat === 'code' || cat === 'html') {
      let cancelled = false;
      previewEntry.blob
        .slice(0, 200_000)
        .text()
        .then((txt) => {
          if (!cancelled) setPreviewText(txt);
        })
        .catch(() => {
          if (!cancelled) setPreviewText('Unable to preview text content.');
        });
      return () => {
        cancelled = true;
        URL.revokeObjectURL(url);
      };
    }
    setPreviewText(null);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [previewEntry]);

  const byId = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);

  const selectedEntry = useMemo(
    () => (selectedId ? byId.get(selectedId) || null : null),
    [selectedId, byId]
  );

  const navigateTo = useCallback(
    (nextLoc: LocationId) => {
      if (nextLoc === location) return;
      const sliced = historyRef.current.slice(0, historyIndexRef.current + 1);
      sliced.push(nextLoc);
      commitHistory(sliced, sliced.length - 1);
      setSelectedId(null);
    },
    [commitHistory, location]
  );

  // Once entries are loaded, actually open a file requested from outside (e.g. double-click on Desktop)
  useEffect(() => {
    if (!pendingOpenId) return;
    const entry = byId.get(pendingOpenId);
    if (!entry) {
      if (!loading) setPendingOpenId(null);
      return;
    }
    setPendingOpenId(null);
    setSelectedId(entry.id);
    if (entry.kind === 'folder') {
      navigateTo(entry.id);
      return;
    }
    if (!entry.blob) {
      showNotice(`Could not open "${entry.name}" (file data missing)`, 'err');
      return;
    }
    const cat = getFileCategory(entry);
    if ((cat === 'text' || cat === 'code') && onOpenInNotepad) {
      onOpenInNotepad(entry.id);
      return;
    }
    setPreviewEntry(entry);
  }, [pendingOpenId, byId, loading, navigateTo, onOpenInNotepad, showNotice]);

  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < history.length - 1;

  const canGoUp = useMemo(() => {
    if (location === 'home' || location === 'starred') return false;
    return true;
  }, [location]);

  const handleGoUp = () => {
    if (!canGoUp) return;
    const current = byId.get(location);
    if (!current || !current.parentId || current.parentId === SYSTEM_FOLDER_IDS.ROOT) {
      navigateTo('home');
    } else {
      navigateTo(current.parentId);
    }
  };

  const totalBytes = useMemo(
    () => entries.reduce((sum, e) => sum + (e.kind === 'file' ? e.size || 0 : 0), 0),
    [entries]
  );

  const folderCounts = useMemo(() => {
    const map: Record<string, number> = { starred: 0 };
    for (const e of entries) {
      if (e.kind !== 'file') continue;
      if (e.starred) map.starred = (map.starred || 0) + 1;
      map[e.parentId] = (map[e.parentId] || 0) + 1;
    }
    return map;
  }, [entries]);

  const visibleEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list: OSFileEntry[];
    if (q) {
      list = entries.filter((e) => !e.system && e.name.toLowerCase().includes(q));
    } else if (location === 'starred') {
      list = entries.filter((e) => e.starred);
    } else if (location === 'home') {
      list = entries
        .filter((e) => e.kind === 'file')
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
        .slice(0, 20);
    } else {
      list = entries.filter((e) => e.parentId === location);
    }

    const dir = sortAsc ? 1 : -1;
    return [...list].sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1;
      switch (sortKey) {
        case 'name':
          return a.name.localeCompare(b.name) * dir;
        case 'size':
          return ((a.size || 0) - (b.size || 0)) * dir;
        case 'type':
          return getFileTypeLabel(a).localeCompare(getFileTypeLabel(b)) * dir;
        case 'date':
        default:
          return ((a.updatedAt || 0) - (b.updatedAt || 0)) * dir;
      }
    });
  }, [entries, location, searchQuery, sortKey, sortAsc]);

  const breadcrumbs = useMemo(() => {
    if (location === 'home') return [{ id: 'home', label: 'Home' }];
    if (location === 'starred') return [{ id: 'starred', label: 'Favorites' }];
    const chain: Array<{ id: string; label: string }> = [];
    let cur = byId.get(location);
    let guard = 0;
    while (cur && guard < 12) {
      chain.unshift({ id: cur.id, label: cur.name });
      if (cur.parentId === SYSTEM_FOLDER_IDS.ROOT) break;
      cur = byId.get(cur.parentId);
      guard += 1;
    }
    return [{ id: 'home', label: 'Home' }, ...chain];
  }, [location, byId]);

  const currentFolderName = breadcrumbs[breadcrumbs.length - 1]?.label || 'Files';

  const currentUploadTarget = useMemo(() => {
    if (location === 'starred' || location === 'home') {
      return SYSTEM_FOLDER_IDS.DOCUMENTS;
    }
    return location;
  }, [location]);

  const allFolders = useMemo(
    () =>
      entries
        .filter((e) => e.kind === 'folder' && e.id !== SYSTEM_FOLDER_IDS.UPLOADS)
        .sort((a, b) => (a.system === b.system ? a.name.localeCompare(b.name) : a.system ? -1 : 1)),
    [entries]
  );

  const handleSortSelect = (key: SortKey) => {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(key === 'name' || key === 'type');
    }
    setSortMenuOpen(false);
  };

  const handleOpenEntry = useCallback(
    (entry: OSFileEntry) => {
      if (entry.kind === 'folder') {
        navigateTo(entry.id);
        return;
      }
      const cat = getFileCategory(entry);
      if ((cat === 'text' || cat === 'code') && onOpenInNotepad) {
        onOpenInNotepad(entry.id);
        return;
      }
      setPreviewEntry(entry);
    },
    [navigateTo, onOpenInNotepad]
  );

  const handleUploadFiles = useCallback(
    async (fileList: FileList | File[]) => {
      if (!fileList || fileList.length === 0) return;
      setBusyMessage(`Uploading ${fileList.length} ${fileList.length === 1 ? 'item' : 'items'}…`);
      try {
        const autoSort = location === 'starred' || location === 'home';
        const created = await uploadFilesToExplorer(fileList, currentUploadTarget, autoSort);
        if (created[0]) setSelectedId(created[0].id);
        showNotice(`Uploaded ${created.length} ${created.length === 1 ? 'file' : 'files'}`);
      } catch {
        showNotice('Upload failed. Please try again.', 'err');
      } finally {
        setBusyMessage(null);
      }
    },
    [currentUploadTarget, location, showNotice]
  );

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim() || 'New folder';
    const target =
      location === 'starred' || location === 'home'
        ? SYSTEM_FOLDER_IDS.DOCUMENTS
        : location;
    const folder = await createFolder(trimmed, target);
    setNewFolderOpen(false);
    setNewFolderName('');
    setSelectedId(folder.id);
    showNotice(`Created folder "${folder.name}"`);
  };

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const target =
      location === 'starred' || location === 'home'
        ? SYSTEM_FOLDER_IDS.DOCUMENTS
        : location;
    const created = await createTextFile(
      newNoteName.trim() || 'New Text Document.txt',
      newNoteBody,
      target
    );
    setNewNoteOpen(false);
    setNewNoteName('New Text Document.txt');
    setNewNoteBody('');
    setSelectedId(created.id);
    showNotice(`Created "${created.name}"`);
  };

  const handleUrlDownload = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    setBusyMessage('Downloading into Downloads…');
    setUrlActionState('loading');
    try {
      const target =
        location === 'starred' || location === 'home'
          ? SYSTEM_FOLDER_IDS.DOWNLOADS
          : location;
      const entry = await captureDownloadFromUrl(trimmed, urlFilename.trim() || undefined, {
        alsoSaveToDevice: false,
        targetFolder: target,
      });
      setUrlActionState('success');
      setSelectedId(entry.id);
      navigateTo(target);
      showNotice(`Saved "${entry.name}"`);
      window.setTimeout(() => {
        setUrlDownloadOpen(false);
        setUrlInput('');
        setUrlFilename('');
        setUrlActionState('idle');
      }, 550);
    } catch (err) {
      setUrlActionState('idle');
      showNotice(err instanceof Error ? err.message : 'Download failed', 'err');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget) return;
    await renameEntry(renameTarget.id, renameDraft);
    setRenameTarget(null);
    showNotice('Renamed');
  };

  const handleDelete = async (entry: OSFileEntry) => {
    await deleteEntries([entry.id]);
    if (selectedId === entry.id) setSelectedId(null);
    if (previewEntry?.id === entry.id) setPreviewEntry(null);
    showNotice(`Deleted "${entry.name}"`);
  };

  const openEntryContextMenu = (e: React.MouseEvent, entry: OSFileEntry) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedId(entry.id);
    const items = [
      {
        id: 'fe-open',
        label: entry.kind === 'folder' ? 'Open folder' : isEditableText(entry) ? 'Open / Preview' : 'Open',
        icon: FolderOpen,
        onSelect: () => handleOpenEntry(entry),
      },
      ...(entry.kind === 'file' && isEditableText(entry) && onOpenInNotepad
        ? [
            {
              id: 'fe-edit-notepad',
              label: 'Edit in Notepad',
              icon: FileText,
              onSelect: () => onOpenInNotepad(entry.id),
            },
          ]
        : []),
      ...(entry.kind === 'file'
        ? [
            {
              id: 'fe-export',
              label: 'Download to device',
              icon: Download,
              onSelect: () => {
                exportEntryToDevice(entry);
                showNotice(`Downloaded "${entry.name}"`);
              },
            },
          ]
        : []),
      { id: 'fe-sep-1', separator: true },
      {
        id: 'fe-star',
        label: entry.starred ? 'Remove from Favorites' : 'Add to Favorites',
        icon: Star,
        onSelect: () => void toggleStarEntry(entry.id),
      },
      ...(!entry.system
        ? [
            {
              id: 'fe-rename',
              label: 'Rename',
              icon: Pencil,
              onSelect: () => {
                setRenameTarget(entry);
                setRenameDraft(entry.name);
              },
            },
            {
              id: 'fe-move',
              label: 'Move to…',
              icon: FolderInput,
              onSelect: () => setMoveTarget(entry),
            },
            { id: 'fe-sep-2', separator: true },
            {
              id: 'fe-delete',
              label: 'Delete',
              icon: Trash2,
              danger: true,
              onSelect: () => void handleDelete(entry),
            },
          ]
        : []),
    ];
    setItemCtxMenu({
      x: e.clientX,
      y: e.clientY,
      title: entry.name,
      items,
    });
  };

  const navItemClass = (active: boolean) =>
    cn(
      'w-full flex items-center justify-between gap-2 px-2.5 h-8 rounded-md text-[12.5px] font-normal transition-colors cursor-pointer relative',
      active
        ? 'bg-black/[0.06] dark:bg-white/[0.09] text-zinc-950 dark:text-white font-medium before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-full before:bg-[var(--brand-blue)]'
        : 'text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
    );

  const cmdBtnClass =
    'inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md text-[12px] font-medium text-zinc-800 dark:text-zinc-200 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer whitespace-nowrap';

  return (
    <div
      className="relative flex flex-col h-full w-full bg-[#ffffff] dark:bg-[#191a1f] text-zinc-900 dark:text-zinc-100 select-none overflow-hidden"
      onDragEnter={(e) => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          setDragActive(true);
        }
      }}
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          setDragActive(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragActive(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragActive(false);
        if (e.dataTransfer?.files?.length) {
          void handleUploadFiles(e.dataTransfer.files);
        }
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            void handleUploadFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* Row 1: Windows 11 Navigation & Address Bar */}
      <div className="shrink-0 h-11 px-2.5 flex items-center gap-2 border-b border-black/[0.06] dark:border-white/[0.07] bg-[#f7f7f9] dark:bg-[#202127]">
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            disabled={!canGoBack}
            onClick={() => canGoBack && commitHistory(historyRef.current, historyIndexRef.current - 1)}
            aria-label="Back"
            title="Back"
            className="w-8 h-8 rounded-md flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!canGoForward}
            onClick={() => canGoForward && commitHistory(historyRef.current, historyIndexRef.current + 1)}
            aria-label="Forward"
            title="Forward"
            className="w-8 h-8 rounded-md flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!canGoUp}
            onClick={handleGoUp}
            aria-label="Up"
            title="Up one level"
            className="w-8 h-8 rounded-md flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => void refresh()}
            aria-label="Refresh"
            title="Refresh"
            className="w-8 h-8 rounded-md flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Recessed Address Bar */}
        <div className="flex-1 min-w-0 h-8 px-2.5 rounded-md border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#2a2c34] flex items-center gap-1 overflow-x-auto scrollbar-none">
          {location === 'home' ? (
            <Home className="w-3.5 h-3.5 text-sky-500 shrink-0 mr-1" />
          ) : (
            <FolderOpen className="w-3.5 h-3.5 text-amber-400 shrink-0 mr-1" />
          )}
          {breadcrumbs.map((crumb, idx) => (
            <React.Fragment key={crumb.id}>
              {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />}
              <button
                type="button"
                onClick={() => navigateTo(crumb.id)}
                className={cn(
                  'text-[12px] px-1.5 h-6 rounded hover:bg-black/[0.05] dark:hover:bg-white/[0.08] whitespace-nowrap cursor-pointer transition-colors',
                  idx === breadcrumbs.length - 1
                    ? 'font-medium text-zinc-950 dark:text-white'
                    : 'text-zinc-600 dark:text-zinc-300'
                )}
              >
                {idx === breadcrumbs.length - 1 ? (
                  <ShimmeringText text={crumb.label} duration={3.2} />
                ) : (
                  crumb.label
                )}
              </button>
            </React.Fragment>
          ))}
        </div>

        {/* Search Box */}
        <div className="flex items-center justify-end shrink-0">
          <GooeyInput
            placeholder={`Search ${currentFolderName}`}
            value={searchQuery}
            onValueChange={setSearchQuery}
            collapsedWidth={128}
            expandedWidth={198}
            expandedOffset={40}
            gooeyBlur={4}
            classNames={{
              buttonRow: 'h-8',
              filterWrap: 'h-8',
              trigger: 'h-8 text-[12px] px-3',
              bubble: 'size-8',
              bubbleSurface: 'size-8',
            }}
          />
        </div>
      </div>

      {/* Row 2: Windows 11 Command Bar */}
      <div
        ref={commandBarRef}
        className="shrink-0 h-11 px-2.5 flex items-center justify-between gap-2 border-b border-black/[0.06] dark:border-white/[0.07] bg-[#f3f3f6] dark:bg-[#1e1f25] overflow-x-auto scrollbar-none"
      >
        <div className="flex items-center gap-0.5 shrink-0">
          {/* + New Dropdown */}
          <div className="relative">
            <Magnetic strength={0.2} range={52}>
            <button
              type="button"
              onClick={() => {
                setSortMenuOpen(false);
                setNewMenuOpen((v) => !v);
              }}
              className={cn(cmdBtnClass, 'font-semibold')}
            >
              <span className="w-4 h-4 rounded-full bg-[var(--brand-blue)] text-white flex items-center justify-center text-[11px] leading-none">
                +
              </span>
              <span>New</span>
              <ChevronDown className="w-3 h-3 opacity-65" />
            </button>
            </Magnetic>
            <AnimatePresence>
              {newMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.12 }}
                  className="fixed sm:absolute left-3 sm:left-0 top-24 sm:top-full mt-1 w-52 p-1.5 rounded-xl border border-black/10 dark:border-white/[0.12] bg-white/95 dark:bg-[#2a2d36]/95 backdrop-blur-xl shadow-2xl z-40"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setNewMenuOpen(false);
                      setNewFolderOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[12px] font-medium hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer text-left"
                  >
                    <FolderPlus className="w-4 h-4 text-amber-400" />
                    <span>Folder</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNewMenuOpen(false);
                      setNewNoteOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[12px] font-medium hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer text-left"
                  >
                    <FilePlus2 className="w-4 h-4 text-sky-500" />
                    <span>Text Document</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <span className="w-px h-5 bg-black/10 dark:bg-white/10 mx-1" />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={cmdBtnClass}
            title="Upload files from your computer"
          >
            <Upload className="w-3.5 h-3.5 text-[var(--brand-blue)]" />
            <span className="hidden sm:inline">Upload</span>
          </button>

          <button
            type="button"
            onClick={() => setUrlDownloadOpen(true)}
            className={cmdBtnClass}
            title="Download file from URL into Frosted Files"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span className="hidden md:inline">From URL</span>
          </button>

          <span className="w-px h-5 bg-black/10 dark:bg-white/10 mx-1" />

          {/* Selection Actions */}
          <button
            type="button"
            disabled={!selectedEntry || selectedEntry.kind !== 'file' || !isEditableText(selectedEntry) || !onOpenInNotepad}
            onClick={() => {
              if (selectedEntry && onOpenInNotepad) onOpenInNotepad(selectedEntry.id);
            }}
            className={cmdBtnClass}
            title="Edit in Notepad"
          >
            <FileText className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Notepad</span>
          </button>

          <button
            type="button"
            disabled={!selectedEntry || Boolean(selectedEntry.system)}
            onClick={() => {
              if (!selectedEntry) return;
              setRenameTarget(selectedEntry);
              setRenameDraft(selectedEntry.name);
            }}
            className={cmdBtnClass}
            title="Rename"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={!selectedEntry || Boolean(selectedEntry.system)}
            onClick={() => selectedEntry && setMoveTarget(selectedEntry)}
            className={cmdBtnClass}
            title="Move to folder"
          >
            <FolderInput className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={!selectedEntry || Boolean(selectedEntry.system)}
            onClick={() => selectedEntry && void toggleStarEntry(selectedEntry.id)}
            className={cmdBtnClass}
            title="Add to Favorites"
          >
            <Star
              className={cn(
                'w-3.5 h-3.5',
                selectedEntry?.starred && 'text-amber-400 fill-amber-400'
              )}
            />
          </button>

          <button
            type="button"
            disabled={!selectedEntry || selectedEntry.kind !== 'file'}
            onClick={() => {
              if (!selectedEntry) return;
              exportEntryToDevice(selectedEntry);
              showNotice(`Saved "${selectedEntry.name}" to device`);
            }}
            className={cmdBtnClass}
            title="Download to device"
          >
            <Download className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={!selectedEntry || Boolean(selectedEntry.system)}
            onClick={() => selectedEntry && void handleDelete(selectedEntry)}
            className={cn(cmdBtnClass, 'hover:text-rose-500')}
            title="Delete"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {/* Sort Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setNewMenuOpen(false);
                setSortMenuOpen((v) => !v);
              }}
              className={cmdBtnClass}
            >
              {sortAsc ? <ArrowUp className="w-3.5 h-3.5" /> : <ArrowDown className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">Sort</span>
              <ChevronDown className="w-3 h-3 opacity-65" />
            </button>
            <AnimatePresence>
              {sortMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.12 }}
                  className="fixed sm:absolute right-3 sm:right-0 top-24 sm:top-full mt-1 w-44 p-1.5 rounded-xl border border-black/10 dark:border-white/[0.12] bg-white/95 dark:bg-[#2a2d36]/95 backdrop-blur-xl shadow-2xl z-40"
                >
                  {(
                    [
                      ['name', 'Name'],
                      ['date', 'Date modified'],
                      ['type', 'Type'],
                      ['size', 'Size'],
                    ] as Array<[SortKey, string]>
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleSortSelect(key)}
                      className={cn(
                        'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[12px] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer text-left',
                        sortKey === key && 'font-semibold text-[var(--brand-blue)]'
                      )}
                    >
                      <span>{label}</span>
                      {sortKey === key &&
                        (sortAsc ? (
                          <ArrowUp className="w-3 h-3" />
                        ) : (
                          <ArrowDown className="w-3 h-3" />
                        ))}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'list' ? 'grid' : 'list'))}
            className={cmdBtnClass}
            title={viewMode === 'list' ? 'Switch to Large icons' : 'Switch to Details view'}
          >
            {viewMode === 'list' ? (
              <LayoutGrid className="w-3.5 h-3.5" />
            ) : (
              <List className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">{viewMode === 'list' ? 'Icons' : 'Details'}</span>
          </button>

          <span className="w-px h-5 bg-black/10 dark:bg-white/10 mx-1" />

          <button
            type="button"
            onClick={() => setDetailsOpen((v) => !v)}
            className={cn(
              cmdBtnClass,
              detailsOpen && 'bg-black/[0.07] dark:bg-white/[0.11] text-[var(--brand-blue)]'
            )}
            title="Toggle details pane"
          >
            <PanelRight className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Details</span>
          </button>
        </div>
      </div>

      {/* Main Split Body: Navigation Pane + File View + Optional Details Pane */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Windows 11 Left Navigation Pane */}
        <aside className="hidden sm:flex flex-col w-48 lg:w-52 shrink-0 border-r border-black/[0.06] dark:border-white/[0.07] bg-[#f7f7f9] dark:bg-[#1c1d22] p-2 gap-0.5 overflow-y-auto">
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              navigateTo('home');
            }}
            className={navItemClass(location === 'home' && !searchQuery)}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Home className="w-4 h-4 text-sky-500 shrink-0" />
              <span className="truncate">Home</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              navigateTo('starred');
            }}
            className={navItemClass(location === 'starred' && !searchQuery)}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Star className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="truncate">Favorites</span>
            </span>
            {folderCounts.starred > 0 && (
              <span className="text-[10.5px] text-zinc-400 tabular-nums">{folderCounts.starred}</span>
            )}
          </button>

          <div className="my-2 border-t border-black/[0.06] dark:border-white/[0.07]" />

          {PINNED_FOLDERS.map((item) => {
            const Icon = item.icon;
            const active = location === item.id && !searchQuery;
            const count = folderCounts[item.id] || 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  navigateTo(item.id);
                }}
                className={navItemClass(active)}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className={cn('w-4 h-4 shrink-0', item.accent)} />
                  <span className="truncate">{item.label}</span>
                </span>
                {count > 0 && (
                  <span className="text-[10.5px] text-zinc-400 tabular-nums">{count}</span>
                )}
              </button>
            );
          })}

          {/* Local Storage Footer */}
          <div className="mt-auto pt-3 px-2 pb-1 space-y-1.5">
            <div className="flex items-center gap-2 text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
              <HardDrive className="w-3.5 h-3.5 text-zinc-500" />
              <span>Local Drive (C:)</span>
            </div>
            <Progress.Root
              value={Math.min(100, Math.max(4, Math.round((totalBytes / (100 * 1024 * 1024)) * 100)))}
              aria-label="Local drive usage"
            >
              <Progress.Track className="h-1.5">
                <Progress.Indicator />
              </Progress.Track>
            </Progress.Root>
            <div className="text-[10.5px] text-zinc-500 dark:text-zinc-400 tabular-nums">
              {formatBytes(totalBytes)} used
            </div>
          </div>
        </aside>

        {/* Main File Listing Pane */}
        <div
          className="relative flex-1 min-w-0 overflow-y-auto p-3 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedId(null);
          }}
        >
          {/* Mobile folder chips */}
          <div className="flex sm:hidden items-center gap-1 overflow-x-auto scrollbar-none pb-2.5 mb-2 border-b border-black/[0.06] dark:border-white/[0.07]">
            <button
              type="button"
              onClick={() => navigateTo('home')}
              className={cn(
                'px-2.5 h-7 rounded-md text-[11.5px] font-medium whitespace-nowrap cursor-pointer',
                location === 'home' ? 'bg-[var(--brand-blue)] text-white' : 'bg-black/[0.05] dark:bg-white/[0.07]'
              )}
            >
              Home
            </button>
            {PINNED_FOLDERS.map((item) => (
              <button
                key={`mob-${item.id}`}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={cn(
                  'px-2.5 h-7 rounded-md text-[11.5px] font-medium whitespace-nowrap cursor-pointer',
                  location === item.id ? 'bg-[var(--brand-blue)] text-white' : 'bg-black/[0.05] dark:bg-white/[0.07]'
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Windows 11 Home Quick Access Pinned Folders */}
          {location === 'home' && !searchQuery && (
            <div className="mb-6">
              <div className="text-[12px] font-semibold text-zinc-600 dark:text-zinc-300 mb-2.5 px-1">
                Quick access
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                {PINNED_FOLDERS.map((item) => {
                  const Icon = item.icon;
                  const count = folderCounts[item.id] || 0;
                  return (
                    <GlareCard
                      key={`qa-${item.id}`}
                      maxTilt={5}
                      glareOpacity={0.22}
                      className="rounded-lg border border-black/[0.06] dark:border-white/[0.07] bg-zinc-50/85 dark:bg-white/[0.035] hover:bg-black/[0.04] dark:hover:bg-white/[0.07]"
                    >
                      <button
                        type="button"
                        onClick={() => navigateTo(item.id)}
                        className="w-full flex items-center gap-2.5 p-2.5 transition-colors cursor-pointer text-left"
                      >
                        <span className={cn('w-9 h-9 rounded-lg flex items-center justify-center shrink-0', item.bgTint)}>
                          <Icon className={cn('w-4.5 h-4.5', item.accent)} />
                        </span>
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-medium truncate">{item.label}</div>
                          <div className="text-[10.5px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                            {count} {count === 1 ? 'item' : 'items'}
                          </div>
                        </div>
                      </button>
                    </GlareCard>
                  );
                })}
              </div>
              <div className="text-[12px] font-semibold text-zinc-600 dark:text-zinc-300 mt-6 mb-2 px-1">
                Recent
              </div>
            </div>
          )}

          {loading ? (
            <div className="h-48 flex items-center justify-center gap-2 text-xs text-zinc-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading files…</span>
            </div>
          ) : visibleEntries.length === 0 ? (
            searchQuery ? (
              <div className="h-56 flex flex-col items-center justify-center text-center gap-2.5 px-6">
                <FolderOpen className="w-12 h-12 text-zinc-300 dark:text-zinc-600" />
                <div className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  No items match your search.
                </div>
              </div>
            ) : (
              <div className="max-w-xl mx-auto py-6 px-4 flex flex-col items-center gap-3">
                <FileUpload
                  className="rounded-xl border border-dashed border-black/15 dark:border-white/15 bg-white dark:bg-black"
                  title={`Drop files into ${currentFolderName}`}
                  subtitle="Drag and drop files here, or click to upload from your computer"
                  onChange={(files) => void handleUploadFiles(files)}
                />
                <button
                  type="button"
                  onClick={() => setNewNoteOpen(true)}
                  className="h-8 px-3.5 rounded-lg border border-black/10 dark:border-white/15 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  New Text Document
                </button>
              </div>
            )
          ) : viewMode === 'list' ? (
            /* Windows 11 Details View */
            <div className="w-full min-w-0">
              <div className="grid grid-cols-[minmax(180px,1.8fr)_140px_115px_80px] gap-2 px-2.5 h-8 items-center text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400 border-b border-black/[0.06] dark:border-white/[0.07]">
                <button
                  type="button"
                  onClick={() => handleSortSelect('name')}
                  className="text-left hover:text-zinc-900 dark:hover:text-white cursor-pointer flex items-center gap-1"
                >
                  <span>Name</span>
                  {sortKey === 'name' && (sortAsc ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />)}
                </button>
                <button
                  type="button"
                  onClick={() => handleSortSelect('date')}
                  className="text-left hidden sm:flex items-center gap-1 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                >
                  <span>Date modified</span>
                  {sortKey === 'date' && (sortAsc ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />)}
                </button>
                <button
                  type="button"
                  onClick={() => handleSortSelect('type')}
                  className="text-left hidden md:flex items-center gap-1 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                >
                  <span>Type</span>
                  {sortKey === 'type' && (sortAsc ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />)}
                </button>
                <button
                  type="button"
                  onClick={() => handleSortSelect('size')}
                  className="text-right justify-end flex items-center gap-1 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                >
                  <span>Size</span>
                  {sortKey === 'size' && (sortAsc ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />)}
                </button>
              </div>

              <div className="mt-1 space-y-0.5">
                {visibleEntries.map((entry) => {
                  const selected = selectedId === entry.id;
                  return (
                    <div
                      key={entry.id}
                      onClick={() => setSelectedId(entry.id)}
                      onDoubleClick={() => handleOpenEntry(entry)}
                      onContextMenu={(e) => openEntryContextMenu(e, entry)}
                      className={cn(
                        'grid grid-cols-[minmax(180px,1.8fr)_140px_115px_80px] gap-2 px-2.5 h-9 items-center rounded-md text-[12.5px] cursor-pointer transition-colors',
                        selected
                          ? 'bg-[var(--brand-blue)]/14 ring-1 ring-inset ring-[var(--brand-blue)]/45 text-zinc-950 dark:text-white'
                          : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-zinc-800 dark:text-zinc-200'
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {hasVisualThumbnail(entry) ? (
                          <span className="w-6 h-6 rounded-md overflow-hidden bg-black/[0.05] dark:bg-white/[0.08] flex items-center justify-center shrink-0 border border-black/[0.06] dark:border-white/[0.08]">
                            <ImageThumb blob={entry.blob} alt={entry.name} />
                          </span>
                        ) : (
                          renderEntryIcon(entry, 'w-4.5 h-4.5 shrink-0')
                        )}
                        <span className="truncate">{entry.name}</span>
                        {entry.starred && (
                          <Star className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0" />
                        )}
                      </div>
                      <span className="hidden sm:block text-[11.5px] text-zinc-500 dark:text-zinc-400 truncate tabular-nums">
                        {formatDateWin11(entry.updatedAt)}
                      </span>
                      <span className="hidden md:block text-[11.5px] text-zinc-500 dark:text-zinc-400 truncate">
                        {getFileTypeLabel(entry)}
                      </span>
                      <span className="text-right text-[11.5px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                        {entry.kind === 'folder' ? '' : formatBytes(entry.size)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Windows 11 Large Icons Grid View */
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5">
              {visibleEntries.map((entry) => {
                const selected = selectedId === entry.id;
                const isImg = hasVisualThumbnail(entry);
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setSelectedId(entry.id)}
                    onDoubleClick={() => handleOpenEntry(entry)}
                    onContextMenu={(e) => openEntryContextMenu(e, entry)}
                    className={cn(
                      'group flex flex-col items-center gap-2 p-3 rounded-lg text-center transition-colors cursor-pointer',
                      selected
                        ? 'bg-[var(--brand-blue)]/14 ring-1 ring-inset ring-[var(--brand-blue)]/45'
                        : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                    )}
                  >
                    <div className="relative w-16 h-16 rounded-lg overflow-hidden flex items-center justify-center">
                      {isImg ? (
                        <DirectionAwareHover
                          className="w-full h-full rounded-md"
                          overlayClassName="p-1 text-[9.5px] font-semibold"
                          overlay={<span className="truncate">{formatBytes(entry.size)}</span>}
                        >
                          <ImageThumb blob={entry.blob} alt={entry.name} className="rounded-md" />
                        </DirectionAwareHover>
                      ) : (
                        renderEntryIcon(entry, 'w-12 h-12')
                      )}
                      {entry.starred && (
                        <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 absolute top-0.5 right-0.5 drop-shadow z-10" />
                      )}
                    </div>
                    <div className="w-full min-w-0">
                      <div className="text-[12px] font-medium truncate text-zinc-900 dark:text-zinc-100">
                        {entry.name}
                      </div>
                      <div className="text-[10.5px] text-zinc-500 dark:text-zinc-400 truncate tabular-nums">
                        {entry.kind === 'folder' ? 'Folder' : formatBytes(entry.size)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Optional Windows 11 Right Details Pane */}
        <AnimatePresence>
          {detailsOpen && (
            <motion.aside
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 256, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="hidden md:flex flex-col shrink-0 border-l border-black/[0.06] dark:border-white/[0.07] bg-[#f7f7f9] dark:bg-[#1c1d22] overflow-hidden"
            >
              <div className="w-64 p-4 flex flex-col h-full overflow-y-auto gap-4">
                {selectedEntry ? (
                  <>
                    <div className="h-32 rounded-xl bg-white dark:bg-[#25272e] border border-black/[0.06] dark:border-white/[0.07] flex items-center justify-center overflow-hidden">
                      {hasVisualThumbnail(selectedEntry) ? (
                        <ImageThumb blob={selectedEntry.blob} alt={selectedEntry.name} />
                      ) : (
                        renderEntryIcon(selectedEntry, 'w-14 h-14')
                      )}
                    </div>
                    <div className="space-y-1">
                      <div className="text-[13.5px] font-semibold break-words leading-snug">
                        {selectedEntry.name}
                      </div>
                      <div className="text-[11.5px] text-zinc-500 dark:text-zinc-400">
                        {getFileTypeLabel(selectedEntry)}
                      </div>
                    </div>
                    <div className="space-y-2 border-t border-black/[0.07] dark:border-white/[0.08] pt-3 text-[11.5px]">
                      <div className="flex justify-between gap-2">
                        <span className="text-zinc-500">Size</span>
                        <span className="tabular-nums font-medium">
                          {selectedEntry.kind === 'folder' ? '—' : formatBytes(selectedEntry.size)}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-zinc-500">Modified</span>
                        <span className="tabular-nums text-right">
                          {formatDateWin11(selectedEntry.updatedAt)}
                        </span>
                      </div>
                      {selectedEntry.source && (
                        <div className="flex justify-between gap-2">
                          <span className="text-zinc-500">Origin</span>
                          <span className="capitalize">{selectedEntry.source}</span>
                        </div>
                      )}
                    </div>
                    <div className="mt-auto space-y-1.5 pt-2">
                      {selectedEntry.kind === 'file' && isEditableText(selectedEntry) && onOpenInNotepad && (
                        <button
                          type="button"
                          onClick={() => onOpenInNotepad(selectedEntry.id)}
                          className="w-full h-8 rounded-md bg-[var(--brand-blue)] text-white text-xs font-medium hover:opacity-90 cursor-pointer"
                        >
                          Open in Notepad
                        </button>
                      )}
                      {selectedEntry.kind === 'file' && (
                        <>
                          <button
                            type="button"
                            onClick={() => setPreviewEntry(selectedEntry)}
                            className="w-full h-8 rounded-md border border-black/10 dark:border-white/15 text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.07] cursor-pointer"
                          >
                            Preview
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              exportEntryToDevice(selectedEntry);
                              showNotice(`Saved "${selectedEntry.name}" to device`);
                            }}
                            className="w-full h-8 rounded-md border border-black/10 dark:border-white/15 text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.07] cursor-pointer"
                          >
                            Download to device
                          </button>
                        </>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center text-xs text-zinc-500 dark:text-zinc-400 px-3">
                    Select a single item to get more details.
                  </div>
                )}
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      {/* Windows 11 Bottom Status Bar */}
      <footer className="shrink-0 h-7 px-3 flex items-center justify-between gap-3 border-t border-black/[0.06] dark:border-white/[0.07] bg-[#f7f7f9] dark:bg-[#202127] text-[11px] text-zinc-600 dark:text-zinc-400 tabular-nums">
        <div className="flex items-center gap-3 min-w-0">
          <span>
            {visibleEntries.length} {visibleEntries.length === 1 ? 'item' : 'items'}
          </span>
          {selectedEntry && (
            <>
              <span className="text-zinc-300 dark:text-zinc-600">|</span>
              <span className="truncate">
                1 item selected
                {selectedEntry.kind === 'file' ? ` (${formatBytes(selectedEntry.size)})` : ''}
              </span>
            </>
          )}
          {busyMessage && (
            <div className="inline-flex items-center gap-2 text-[var(--brand-blue)] font-medium">
              <div className="w-16">
                <Progress.Root value={null} aria-label={busyMessage}>
                  <Progress.Track className="h-1">
                    <Progress.Indicator />
                  </Progress.Track>
                </Progress.Root>
              </div>
              <span>{busyMessage}</span>
            </div>
          )}
          {statusToast && (
            <span
              className={cn(
                'font-medium truncate',
                statusToast.tone === 'err' ? 'text-rose-500' : 'text-[var(--brand-blue)]'
              )}
            >
              {statusToast.text}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            aria-label="Details view"
            title="Details view"
            className={cn(
              'w-5.5 h-5.5 rounded flex items-center justify-center cursor-pointer',
              viewMode === 'list' ? 'bg-black/[0.08] dark:bg-white/[0.12] text-zinc-950 dark:text-white' : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
            )}
          >
            <List className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            aria-label="Large icons view"
            title="Large icons view"
            className={cn(
              'w-5.5 h-5.5 rounded flex items-center justify-center cursor-pointer',
              viewMode === 'grid' ? 'bg-black/[0.08] dark:bg-white/[0.12] text-zinc-950 dark:text-white' : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
            )}
          >
            <LayoutGrid className="w-3 h-3" />
          </button>
        </div>
      </footer>

      {/* Drag & Drop Upload Overlay */}
      <AnimatePresence>
        {dragActive && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-[var(--brand-blue)]/15 backdrop-blur-[2px] border-2 border-dashed border-[var(--brand-blue)] flex flex-col items-center justify-center gap-2 z-50 pointer-events-none"
          >
            <Upload className="w-10 h-10 text-[var(--brand-blue)]" />
            <span className="text-sm font-semibold">Drop files to upload to {currentFolderName}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quick Preview Modal */}
      <AnimatePresence>
        {previewEntry && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setPreviewEntry(null);
            }}
            className="absolute inset-0 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          >
            <div
              className={cn(
                'w-full max-h-[85%] rounded-2xl border border-black/10 dark:border-white/[0.12] bg-white dark:bg-[#1e1f25] shadow-2xl overflow-hidden flex flex-col',
                getFileCategory(previewEntry) === 'html' ? 'max-w-4xl' : 'max-w-2xl'
              )}
            >
              <div className="px-4 py-3 border-b border-black/[0.07] dark:border-white/[0.08] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  {renderEntryIcon(previewEntry, 'w-4.5 h-4.5 shrink-0')}
                  <span className="text-sm font-semibold truncate">{previewEntry.name}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {getFileCategory(previewEntry) === 'html' && (
                    <div className="flex items-center p-0.5 rounded-md border border-black/10 dark:border-white/15 mr-1">
                      <button
                        type="button"
                        onClick={() => setHtmlPreviewMode('render')}
                        className={cn(
                          'h-6 px-2 rounded text-[11px] font-medium transition-colors cursor-pointer',
                          htmlPreviewMode === 'render'
                            ? 'bg-[var(--brand-blue)] text-white'
                            : 'text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                        )}
                      >
                        Viewer
                      </button>
                      <button
                        type="button"
                        onClick={() => setHtmlPreviewMode('source')}
                        className={cn(
                          'h-6 px-2 rounded text-[11px] font-medium transition-colors cursor-pointer',
                          htmlPreviewMode === 'source'
                            ? 'bg-[var(--brand-blue)] text-white'
                            : 'text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                        )}
                      >
                        Source
                      </button>
                    </div>
                  )}
                  {isEditableText(previewEntry) && onOpenInNotepad && (
                    <button
                      type="button"
                      onClick={() => {
                        const id = previewEntry.id;
                        setPreviewEntry(null);
                        onOpenInNotepad(id);
                      }}
                      className="h-7 px-2.5 rounded-md bg-[var(--brand-blue)] text-white text-xs font-medium hover:opacity-90 cursor-pointer"
                    >
                      Edit in Notepad
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => exportEntryToDevice(previewEntry)}
                    className="h-7 px-2.5 rounded-md border border-black/10 dark:border-white/15 text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.08] cursor-pointer"
                  >
                    Download
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewEntry(null)}
                    className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-black/[0.06] dark:hover:bg-white/[0.1] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex-1 min-h-0 overflow-auto p-4 flex items-center justify-center bg-zinc-50 dark:bg-[#14151a]">
                {(() => {
                  const cat = getFileCategory(previewEntry);
                  if (cat === 'image' && previewUrl) {
                    return (
                      <Lens zoomFactor={2} lensSize={155}>
                        <img
                          src={previewUrl}
                          alt={previewEntry.name}
                          className="max-w-full max-h-[60vh] object-contain rounded-lg block"
                        />
                      </Lens>
                    );
                  }
                  if (cat === 'video' && previewUrl) {
                    return <video src={previewUrl} controls className="max-w-full max-h-[60vh] rounded-lg" />;
                  }
                  if (cat === 'audio' && previewUrl) {
                    return <audio src={previewUrl} controls className="w-full max-w-md" />;
                  }
                  if (cat === 'pdf' && previewUrl) {
                    return <iframe src={previewUrl} title={previewEntry.name} className="w-full h-[60vh] rounded-lg border border-black/10" />;
                  }
                  if (cat === 'html' && previewUrl) {
                    if (htmlPreviewMode === 'source' && previewText !== null) {
                      return (
                        <pre className="w-full h-full max-h-[60vh] overflow-auto p-4 rounded-lg bg-white dark:bg-[#1b1c21] border border-black/[0.06] dark:border-white/[0.07] text-xs font-mono whitespace-pre-wrap break-words text-left">
                          {previewText}
                        </pre>
                      );
                    }
                    return (
                      <iframe
                        src={previewUrl}
                        title={previewEntry.name}
                        sandbox="allow-scripts allow-forms allow-modals allow-popups allow-downloads"
                        className="w-full h-[60vh] rounded-lg border border-black/10 dark:border-white/10 bg-white"
                      />
                    );
                  }
                  if ((cat === 'text' || cat === 'code') && previewText !== null) {
                    return (
                      <pre className="w-full h-full max-h-[60vh] overflow-auto p-4 rounded-lg bg-white dark:bg-[#1b1c21] border border-black/[0.06] dark:border-white/[0.07] text-xs font-mono whitespace-pre-wrap break-words text-left">
                        {previewText}
                      </pre>
                    );
                  }
                  return (
                    <div className="text-center space-y-2 py-10">
                      {renderEntryIcon(previewEntry, 'w-14 h-14 mx-auto')}
                      <div className="text-xs text-zinc-500">Preview unavailable for this file type.</div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* New Folder Dialog */}
      <AnimatePresence>
        {newFolderOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setNewFolderOpen(false);
            }}
            className="absolute inset-0 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4 z-50"
          >
            <form
              onSubmit={handleCreateFolder}
              className="w-full max-w-sm rounded-2xl border border-black/10 dark:border-white/[0.12] bg-white dark:bg-[#1f2127] shadow-2xl p-4 space-y-3"
            >
              <h3 className="text-sm font-semibold">New folder</h3>
              <input
                type="text"
                autoFocus
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Folder name"
                className="w-full h-9 px-3 rounded-lg border border-black/10 dark:border-white/15 bg-zinc-50 dark:bg-[#14161a] text-sm outline-none focus:border-[var(--brand-blue)]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNewFolderOpen(false)}
                  className="h-8 px-3 rounded-lg text-xs font-medium hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-8 px-3.5 rounded-lg bg-[var(--brand-blue)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
                >
                  Create
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* New Text Document Dialog */}
      <AnimatePresence>
        {newNoteOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setNewNoteOpen(false);
            }}
            className="absolute inset-0 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4 z-50"
          >
            <form
              onSubmit={handleCreateNote}
              className="w-full max-w-md rounded-2xl border border-black/10 dark:border-white/[0.12] bg-white dark:bg-[#1f2127] shadow-2xl p-4 space-y-3"
            >
              <h3 className="text-sm font-semibold">New Text Document</h3>
              <input
                type="text"
                autoFocus
                value={newNoteName}
                onChange={(e) => setNewNoteName(e.target.value)}
                placeholder="Document name"
                className="w-full h-9 px-3 rounded-lg border border-black/10 dark:border-white/15 bg-zinc-50 dark:bg-[#14161a] text-sm outline-none focus:border-[var(--brand-blue)]"
              />
              <textarea
                rows={4}
                value={newNoteBody}
                onChange={(e) => setNewNoteBody(e.target.value)}
                placeholder="Optional content…"
                className="w-full p-3 rounded-lg border border-black/10 dark:border-white/15 bg-zinc-50 dark:bg-[#14161a] text-xs font-mono outline-none focus:border-[var(--brand-blue)] resize-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNewNoteOpen(false)}
                  className="h-8 px-3 rounded-lg text-xs font-medium hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-8 px-3.5 rounded-lg bg-[var(--brand-blue)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
                >
                  Create
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Download From URL Dialog */}
      <AnimatePresence>
        {urlDownloadOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setUrlDownloadOpen(false);
            }}
            className="absolute inset-0 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4 z-50"
          >
            <form
              onSubmit={handleUrlDownload}
              className="w-full max-w-md rounded-2xl border border-black/10 dark:border-white/[0.12] bg-white dark:bg-[#1f2127] shadow-2xl p-4 space-y-3"
            >
              <h3 className="text-sm font-semibold">Download from URL</h3>
              <input
                type="url"
                autoFocus
                required
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://example.com/file.pdf"
                className="w-full h-9 px-3 rounded-lg border border-black/10 dark:border-white/15 bg-zinc-50 dark:bg-[#14161a] text-sm outline-none focus:border-[var(--brand-blue)]"
              />
              <input
                type="text"
                value={urlFilename}
                onChange={(e) => setUrlFilename(e.target.value)}
                placeholder="Optional filename"
                className="w-full h-9 px-3 rounded-lg border border-black/10 dark:border-white/15 bg-zinc-50 dark:bg-[#14161a] text-sm outline-none focus:border-[var(--brand-blue)]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setUrlDownloadOpen(false)}
                  className="h-8 px-3 rounded-lg text-xs font-medium hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                >
                  Cancel
                </button>
                <StatefulButton
                  type="submit"
                  state={urlActionState}
                  loadingLabel="Saving…"
                  successLabel="Saved!"
                  className="h-8 px-3.5 rounded-lg bg-[var(--brand-blue)] text-white text-xs font-semibold hover:opacity-90"
                >
                  Save to Files
                </StatefulButton>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Rename Dialog */}
      <AnimatePresence>
        {renameTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setRenameTarget(null);
            }}
            className="absolute inset-0 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4 z-50"
          >
            <form
              onSubmit={handleRenameSubmit}
              className="w-full max-w-sm rounded-2xl border border-black/10 dark:border-white/[0.12] bg-white dark:bg-[#1f2127] shadow-2xl p-4 space-y-3"
            >
              <h3 className="text-sm font-semibold">Rename</h3>
              <input
                type="text"
                autoFocus
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-black/10 dark:border-white/15 bg-zinc-50 dark:bg-[#14161a] text-sm outline-none focus:border-[var(--brand-blue)]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRenameTarget(null)}
                  className="h-8 px-3 rounded-lg text-xs font-medium hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-8 px-3.5 rounded-lg bg-[var(--brand-blue)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Move To Dialog */}
      <AnimatePresence>
        {moveTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setMoveTarget(null);
            }}
            className="absolute inset-0 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4 z-50"
          >
            <div className="w-full max-w-sm rounded-2xl border border-black/10 dark:border-white/[0.12] bg-white dark:bg-[#1f2127] shadow-2xl p-4 space-y-3">
              <h3 className="text-sm font-semibold">Move "{moveTarget.name}" to…</h3>
              <div className="max-h-56 overflow-y-auto space-y-0.5">
                {allFolders
                  .filter((f) => f.id !== moveTarget.id && f.id !== moveTarget.parentId)
                  .map((folder) => (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => {
                        void moveEntry(moveTarget.id, folder.id);
                        setMoveTarget(null);
                        showNotice(`Moved to ${folder.name}`);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[12.5px] font-medium hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer text-left"
                    >
                      <Folder className="w-4 h-4 text-amber-400 fill-amber-400/75" />
                      <span className="truncate">{folder.name}</span>
                    </button>
                  ))}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setMoveTarget(null)}
                  className="h-8 px-3 rounded-lg text-xs font-medium hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <WindowsContextMenu menu={itemCtxMenu} onClose={() => setItemCtxMenu(null)} />
    </div>
  );
});
