import React, { useState, useEffect, useRef, useCallback } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  Brain,
  Check,
  ChevronDown,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileArchive,
  FileCode2,
  FileText,
  FolderPlus,
  Globe,
  MessageCircle,
  Monitor,
  PanelLeft,
  Plus,
  RotateCcw,
  Save,
  Search,
  Settings2,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import type { AppTab } from './AppSidebar';
import PromptBar from './PromptBar';
import { FilePickerModal } from './FilePickerModal';
import { autoFormatCodeBlocks } from '../utils/assistantCodeFormat';
import {
  applyGeneratedEditToEntry,
  buildAndDownloadZip,
  downloadGeneratedFile,
  isHtmlFilename,
  parseAssistantFileArtifacts,
  saveGeneratedFileToExplorerDocs,
  type GeneratedAssistantFile,
  type GeneratedAssistantZip,
} from '../utils/assistantFileBuilder';
import { formatBytes } from '../services/osFileSystem';
import {
  ASSISTANT_MODEL_OPTIONS,
  DEFAULT_ASSISTANT_SETTINGS,
  PERSONALITY_PROFILES,
  generateAssistantReply,
  loadAssistantMemory,
  loadAssistantSettings,
  loadAssistantThreads,
  saveAssistantMemory,
  saveAssistantSettings,
  saveAssistantThreads,
  type AssistantMemory,
  type AssistantMessage,
  type AssistantModelId,
  type AssistantPacing,
  type AssistantPersonality,
  type AssistantSettings,
  type AssistantThinkingLevel,
  type AssistantThread,
  type AssistantTone,
} from '../services/localAssistantEngine';
import { gentleSpring, smoothEase } from '../utils/animations';
import { CopyButton, CopyButtonIcon, Magnetic, Progress, ShimmeringText } from './animate-ui';
import { BackgroundBeams, FlipWords, HeroHighlight } from './aceternity';

interface AssistantViewProps {
  onNavigateTab?: (tab: AppTab) => void;
}

const STARTER_PROMPTS = [
  "What's trending in tech news today?",
  'Build a downloadable HTML mini-game',
  'Create a .zip portfolio starter site',
  'Help me debug or edit a file',
];

const TONE_OPTIONS: { id: AssistantTone; label: string }[] = [
  { id: 'balanced', label: 'Balanced' },
  { id: 'direct', label: 'Direct' },
  { id: 'casual', label: 'Casual' },
  { id: 'concise', label: 'Concise' },
];

const EFFORT_LABELS = ['Off', 'Low', 'Medium', 'High'];

function createId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function makeTitle(text: string): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  return clean.length > 36 ? `${clean.slice(0, 36)}…` : clean || 'New chat';
}

function isReadableTextFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  if (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/xml' ||
    mime === 'application/javascript' ||
    mime === 'application/typescript'
  ) {
    return true;
  }
  return /\.(txt|md|markdown|json|csv|tsv|js|jsx|ts|tsx|py|html|htm|css|scss|sql|yaml|yml|toml|xml|sh|bash|log|env|ini|c|cpp|h|java|go|rs|php|rb|swift|kt)$/i.test(
    file.name
  );
}

async function buildAttachmentPromptBlock(files: File[]): Promise<string> {
  if (!files.length) return '';
  const blocks: string[] = [];
  for (const file of files.slice(0, 5)) {
    const sizeKb = `${Math.max(1, Math.round(file.size / 1024))} KB`;
    if (isReadableTextFile(file) && file.size <= 1024 * 1024) {
      try {
        const text = (await file.text()).slice(0, 45000);
        blocks.push(`[Attached file: ${file.name} (${sizeKb})]\n\`\`\`\n${text}\n\`\`\``);
        continue;
      } catch {}
    }
    blocks.push(`[Attached file: ${file.name} (${file.type || 'file'}, ${sizeKb})]`);
  }
  return blocks.join('\n\n');
}

const CodeBlock: React.FC<{ children?: React.ReactNode; className?: string }> = ({ children, className }) => {
  const [copied, setCopied] = useState(false);
  const code = String(children ?? '').replace(/\n$/, '');
  const langMatch = /language-([a-zA-Z0-9_-]+)/.exec(className || '');
  const isBlock = Boolean(langMatch) || code.includes('\n');

  if (!isBlock) {
    return (
      <code className="px-1.5 py-0.5 rounded-md bg-slate-200/70 dark:bg-white/[0.1] text-[0.9em] font-mono">
        {children}
      </code>
    );
  }

  const label = langMatch?.[1] || 'code';

  return (
    <div className="my-3 rounded-xl overflow-hidden border border-slate-200/80 dark:border-white/[0.1] bg-[#0d1117] text-slate-100 shadow-sm">
      <div className="flex items-center justify-between px-3 py-1.5 bg-white/[0.04] border-b border-white/[0.07]">
        <span className="text-xs font-medium text-slate-400">{label}</span>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(code).catch(() => {});
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1400);
          }}
          className="px-2 py-0.5 rounded-md bg-white/[0.08] hover:bg-white/[0.15] text-[11px] font-medium text-white/90 inline-flex items-center gap-1 transition-colors cursor-pointer"
        >
          {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-[13px] leading-relaxed font-mono">
        <code>{code}</code>
      </pre>
    </div>
  );
};

const ThinkingDisclosure: React.FC<{
  thinking: string;
  isLive?: boolean;
}> = ({ thinking, isLive = false }) => {
  const [open, setOpen] = useState(isLive);

  useEffect(() => {
    if (isLive) setOpen(true);
  }, [isLive]);

  if (!thinking.trim() && !isLive) return null;

  return (
    <div className="mb-2.5 rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-black/[0.025] dark:bg-white/[0.03] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-3.5 py-2 flex items-center justify-between gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <Brain className={`w-3.5 h-3.5 text-[var(--brand-blue)] shrink-0 ${isLive ? 'animate-pulse' : ''}`} />
          <span>{isLive ? 'Thinking...' : 'Thought process'}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 shrink-0 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>
      {open && thinking.trim() && (
        <div className="px-3.5 pb-3 pt-1 border-t border-black/[0.05] dark:border-white/[0.06] text-xs leading-relaxed text-slate-500 dark:text-slate-400 whitespace-pre-wrap">
          {thinking}
        </div>
      )}
    </div>
  );
};

export const AssistantView: React.FC<AssistantViewProps> = React.memo(({ onNavigateTab }) => {
  const [threads, setThreads] = useState<AssistantThread[]>(() => loadAssistantThreads());
  const [activeThreadId, setActiveThreadId] = useState<string | null>(() => {
    const saved = loadAssistantThreads();
    return saved[0]?.id ?? null;
  });
  const [settings, setSettings] = useState<AssistantSettings>(() => loadAssistantSettings());
  const [memory, setMemory] = useState<AssistantMemory>(() => loadAssistantMemory());
  const [isThinking, setIsThinking] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [streamingThinking, setStreamingThinking] = useState('');
  const [searchingQueries, setSearchingQueries] = useState<string[] | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draftName, setDraftName] = useState(settings.name);
  const [isFilePickerOpen, setIsFilePickerOpen] = useState(false);
  const [previewHtmlFile, setPreviewHtmlFile] = useState<GeneratedAssistantFile | null>(null);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [artifactStatusById, setArtifactStatusById] = useState<Record<string, string>>({});
  const [expandedCodeId, setExpandedCodeId] = useState<string | null>(null);
  const [isDarkTheme, setIsDarkTheme] = useState(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : true
  );

  const attachedFilesMapRef = useRef<Map<string, File>>(new Map());
  const attachedEntryIdsRef = useRef<Map<string, string>>(new Map());
  const threadEntryIdsRef = useRef<Record<string, Record<string, string>>>({});
  const filePickerResolveRef = useRef<((fileNames: string[]) => void) | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const settingsRef = useRef<HTMLDivElement | null>(null);

  const markArtifactStatus = useCallback((key: string, label: string) => {
    setArtifactStatusById((prev) => ({ ...prev, [key]: label }));
    window.setTimeout(() => {
      setArtifactStatusById((prev) => {
        if (prev[key] !== label) return prev;
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    }, 2400);
  }, []);

  const activeThread = threads.find((t) => t.id === activeThreadId) ?? null;
  const messages = activeThread?.messages ?? [];

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const sync = () => setIsDarkTheme(document.documentElement.classList.contains('dark'));
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    saveAssistantThreads(threads);
  }, [threads]);

  useEffect(() => {
    saveAssistantSettings(settings);
    setDraftName(settings.name);
  }, [settings]);

  useEffect(() => {
    saveAssistantMemory(memory);
  }, [memory]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({
      behavior: streamingText || streamingThinking ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [messages.length, isThinking, streamingText, streamingThinking]);

  useEffect(() => {
    if (!settingsOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [settingsOpen]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const stopGeneration = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreamingText('');
    setStreamingThinking('');
    setSearchingQueries(null);
    setIsThinking(false);
  }, []);

  const startNewChat = useCallback(() => {
    stopGeneration();
    setActiveThreadId(null);
    setSidebarOpen(false);
  }, [stopGeneration]);

  const deleteThread = useCallback(
    (id: string) => {
      setThreads((prev) => {
        const next = prev.filter((t) => t.id !== id);
        if (activeThreadId === id) {
          setActiveThreadId(next[0]?.id ?? null);
        }
        return next;
      });
    },
    [activeThreadId]
  );

  const sendMessage = useCallback(
    async (
      rawText: string,
      overrideThreadId?: string,
      baseHistory?: AssistantMessage[],
      attachmentNames: string[] = []
    ) => {
      const filesToAttach = attachmentNames
        .map((name) => attachedFilesMapRef.current.get(name))
        .filter((f): f is File => Boolean(f));

      const attachmentBlock = filesToAttach.length > 0 ? await buildAttachmentPromptBlock(filesToAttach) : '';
      const cleanUserDisplay =
        rawText.trim() || (attachmentNames.length > 0 ? `Attached ${attachmentNames.join(', ')}` : '');
      const promptPayload = [rawText.trim(), attachmentBlock].filter(Boolean).join('\n\n');

      if (!promptPayload || isThinking) return;

      for (const name of attachmentNames) {
        attachedFilesMapRef.current.delete(name);
      }

      const targetId = overrideThreadId ?? activeThreadId ?? createId();
      const currentEntryMap: Record<string, string> = {
        ...(threadEntryIdsRef.current[targetId] || {}),
      };
      for (const name of attachmentNames) {
        const entryId = attachedEntryIdsRef.current.get(name);
        if (entryId) {
          currentEntryMap[name] = entryId;
        }
        attachedEntryIdsRef.current.delete(name);
      }
      if (Object.keys(currentEntryMap).length > 0) {
        threadEntryIdsRef.current[targetId] = currentEntryMap;
      }

      const userMsg: AssistantMessage = {
        id: createId(),
        role: 'user',
        content:
          attachmentNames.length > 0 && rawText.trim()
            ? `${rawText.trim()}\n\n${attachmentNames.map((n) => `📎 ${n}`).join('  ')}`
            : cleanUserDisplay,
        createdAt: Date.now(),
      };
      const priorMessages = baseHistory ?? (threads.find((t) => t.id === targetId)?.messages ?? []);
      const nextHistory = [...priorMessages, userMsg];

      setActiveThreadId(targetId);
      setThreads((prev) => {
        const existing = prev.find((t) => t.id === targetId);
        if (existing) {
          return prev
            .map((t) => (t.id === targetId ? { ...t, messages: nextHistory, updatedAt: Date.now() } : t))
            .sort((a, b) => b.updatedAt - a.updatedAt);
        }
        return [
          { id: targetId, title: makeTitle(cleanUserDisplay), messages: nextHistory, updatedAt: Date.now() },
          ...prev,
        ];
      });

      setIsThinking(true);
      setStreamingText('');
      setStreamingThinking('');
      setSearchingQueries(null);
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const result = await generateAssistantReply(promptPayload, priorMessages, settings, memory, controller.signal, {
          onThinking: (partialThinking) => {
            if (!controller.signal.aborted) {
              setStreamingThinking(partialThinking);
            }
          },
          onDelta: (partial) => {
            if (!controller.signal.aborted) {
              setStreamingText(partial);
            }
          },
          onSearching: (queries) => {
            if (!controller.signal.aborted) {
              setSearchingQueries(queries);
            }
          },
        });
        if (controller.signal.aborted) return;

        if (result.updatedMemory) {
          setMemory(result.updatedMemory);
        }

        const matchedSourceIds: Record<string, string> = {
          ...(threadEntryIdsRef.current[targetId] || {}),
        };
        const botMsg: AssistantMessage = {
          id: createId(),
          role: 'assistant',
          content: result.content,
          thinking: result.thinking,
          createdAt: Date.now(),
          sources: result.sources,
          searchQueries: result.searchQueries,
          generatedFiles: result.generatedFiles,
          generatedZips: result.generatedZips,
          sourceEntryIds: Object.keys(matchedSourceIds).length > 0 ? matchedSourceIds : undefined,
          followUps: result.followUps,
          action: result.action,
          topic: result.topic,
        };

        setStreamingText('');
        setStreamingThinking('');
        setSearchingQueries(null);
        setThreads((prev) =>
          prev
            .map((t) => (t.id === targetId ? { ...t, messages: [...nextHistory, botMsg], updatedAt: Date.now() } : t))
            .sort((a, b) => b.updatedAt - a.updatedAt)
        );
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          const detail = typeof err?.message === 'string' && err.message.trim() ? err.message.trim() : '';
          const errMsg: AssistantMessage = {
            id: createId(),
            role: 'assistant',
            content: detail
              ? `Couldn't finish that right now (${detail}). Try sending it again.`
              : 'Something interrupted that — try sending it again.',
            createdAt: Date.now(),
          };
          setStreamingText('');
          setStreamingThinking('');
          setSearchingQueries(null);
          setThreads((prev) =>
            prev.map((t) => (t.id === targetId ? { ...t, messages: [...nextHistory, errMsg], updatedAt: Date.now() } : t))
          );
        }
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        setStreamingText('');
        setStreamingThinking('');
        setSearchingQueries(null);
        setIsThinking(false);
      }
    },
    [activeThreadId, isThinking, memory, settings, threads]
  );

  const handleRegenerate = useCallback(
    (assistantIndex: number) => {
      if (!activeThread || isThinking) return;
      const prevUserIdx = assistantIndex - 1;
      if (prevUserIdx < 0 || activeThread.messages[prevUserIdx]?.role !== 'user') return;
      const prompt = activeThread.messages[prevUserIdx].content;
      const prior = activeThread.messages.slice(0, prevUserIdx);
      void sendMessage(prompt, activeThread.id, prior);
    },
    [activeThread, isThinking, sendMessage]
  );

  const activeModelMeta =
    ASSISTANT_MODEL_OPTIONS.find((m) => m.id === settings.modelId) ?? ASSISTANT_MODEL_OPTIONS[0];
  const defaultEffortLabel =
    EFFORT_LABELS.find((l) => l.toLowerCase() === settings.thinkingLevel) || 'High';

  const threadListContent = (
    <div className="flex flex-col h-full">
      <div className="p-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={startNewChat}
          className="press flex-1 flex items-center justify-center gap-2 px-3.5 py-2 rounded-full bg-zinc-900 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-200 text-white dark:text-zinc-950 text-[13px] font-semibold transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>New chat</span>
        </button>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close history"
          className="xl:hidden p-2 rounded-full text-zinc-500 hover:bg-black/[0.05] dark:text-zinc-400 dark:hover:bg-white/[0.07] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
        {threads.length === 0 ? (
          <p className="px-3 py-6 text-xs text-slate-400 dark:text-slate-500 text-center">No chats yet</p>
        ) : (
          threads.map((t) => {
            const active = t.id === activeThreadId;
            return (
              <div
                key={t.id}
                className={`group flex items-center gap-1 rounded-full px-3 py-2 transition-colors cursor-pointer ${
                  active
                    ? 'bg-black/[0.065] dark:bg-white/[0.09] text-zinc-950 dark:text-white font-medium'
                    : 'text-zinc-600 hover:bg-black/[0.04] dark:text-zinc-400 dark:hover:bg-white/[0.05] dark:hover:text-zinc-200'
                }`}
                onClick={() => {
                  stopGeneration();
                  setActiveThreadId(t.id);
                  setSidebarOpen(false);
                }}
              >
                <span className="flex-1 truncate text-[13px]">{t.title}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteThread(t.id);
                  }}
                  aria-label="Delete chat"
                  className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-md text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-[opacity,color,background-color] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="flex-1 flex min-h-0 h-full w-full relative overflow-hidden">
      {/* Desktop Chat History Rail */}
      <aside className="hidden xl:flex flex-col w-[240px] shrink-0 bg-[#f9f9fb] dark:bg-[#0c0c0e] border-r border-black/[0.05] dark:border-white/[0.06]">
        {threadListContent}
      </aside>

      {/* Mobile / Compact Drawer */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: smoothEase }}
            className="xl:hidden fixed inset-0 z-[200]"
          >
            <div onClick={() => setSidebarOpen(false)} className="absolute inset-0 bg-black/55" />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={gentleSpring}
              className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-[#f9f9fb] dark:bg-[#0c0c0e] shadow-2xl"
            >
              {threadListContent}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Conversation Column */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 h-full bg-white dark:bg-[#09090b]">
        {/* Top Bar */}
        <HeroHighlight
          dotColor="rgba(99, 102, 241, 0.42)"
          spotlightColor="rgba(99, 102, 241, 0.14)"
          containerClassName="shrink-0 bg-white dark:bg-[#09090b] border-b border-black/[0.05] dark:border-white/[0.06]"
        >
        <header className="h-14 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Chat history"
              className="xl:hidden press w-9 h-9 rounded-xl flex items-center justify-center text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/[0.07] cursor-pointer shrink-0"
            >
              <PanelLeft className="w-4 h-4" />
            </button>
            <div className="w-8 h-8 rounded-xl bg-indigo-500/12 dark:bg-indigo-400/15 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
              <MessageCircle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[15px] font-semibold text-slate-900 dark:text-white truncate leading-tight">
                <ShimmeringText text={settings.name} duration={3} />
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate leading-tight">
                {activeModelMeta.label} · {PERSONALITY_PROFILES.find((p) => p.id === settings.personality)?.label || 'Chill'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0" ref={settingsRef}>
            <Magnetic strength={0.22} range={52}>
            <button
              type="button"
              onClick={startNewChat}
              aria-label="New chat"
              title="New chat"
              className="xl:hidden press w-9 h-9 rounded-xl flex items-center justify-center text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/[0.07] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
            </Magnetic>
            <div className="relative">
              <button
                type="button"
                onClick={() => setSettingsOpen((v) => !v)}
                aria-label="Assistant settings"
                className={`press w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                  settingsOpen
                    ? 'bg-slate-900/[0.08] dark:bg-white/[0.1] text-slate-950 dark:text-white'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/[0.07]'
                }`}
              >
                <Settings2 className="w-4 h-4" />
              </button>

              <AnimatePresence>
                {settingsOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                    transition={{ duration: 0.16, ease: smoothEase }}
                    className="frost-popover absolute right-0 top-11 w-80 p-4 rounded-2xl z-50 space-y-4"
                  >
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                        Assistant name
                      </label>
                      <input
                        type="text"
                        value={draftName}
                        maxLength={32}
                        onChange={(e) => setDraftName(e.target.value)}
                        onBlur={() => {
                          const clean = draftName.trim() || DEFAULT_ASSISTANT_SETTINGS.name;
                          setSettings((prev) => ({ ...prev, name: clean }));
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            const clean = draftName.trim() || DEFAULT_ASSISTANT_SETTINGS.name;
                            setSettings((prev) => ({ ...prev, name: clean }));
                            (e.target as HTMLInputElement).blur();
                          }
                        }}
                        className="w-full h-9 px-3 rounded-xl bg-slate-100 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.08] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[var(--brand-blue)]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                        Personality
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {PERSONALITY_PROFILES.map((p) => (
                          <motion.button
                            key={p.id}
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            onClick={() =>
                              setSettings((prev) => ({ ...prev, personality: p.id as AssistantPersonality }))
                            }
                            title={p.tagline}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                              settings.personality === p.id
                                ? 'bg-[var(--brand-blue)] text-white'
                                : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.1]'
                            }`}
                          >
                            {p.label}
                          </motion.button>
                        ))}
                      </div>
                      {settings.personality === 'custom' && (
                        <input
                          type="text"
                          value={settings.customPersonality}
                          maxLength={120}
                          onChange={(e) => setSettings((prev) => ({ ...prev, customPersonality: e.target.value }))}
                          placeholder="Describe your vibe (e.g. hype gamer)"
                          className="mt-2 w-full h-9 px-3 rounded-xl bg-slate-100 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.08] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[var(--brand-blue)]"
                        />
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                        Reply style
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {TONE_OPTIONS.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setSettings((prev) => ({ ...prev, tone: t.id }))}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                              settings.tone === t.id
                                ? 'bg-[var(--brand-blue)] text-white'
                                : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.1]'
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                        Response pacing
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(['natural', 'instant'] as AssistantPacing[]).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setSettings((prev) => ({ ...prev, pacing: p }))}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer ${
                              settings.pacing === p
                                ? 'bg-[var(--brand-blue)] text-white'
                                : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.1]'
                            }`}
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                    </div>

                    {(memory.userName || memory.notes.length > 0) && (
                      <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {memory.notes.length + (memory.userName ? 1 : 0)} saved memory item(s)
                        </span>
                        <button
                          type="button"
                          onClick={() => setMemory({ notes: [] })}
                          className="text-xs font-medium text-rose-500 hover:underline cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>
        </HeroHighlight>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-6">
          <div className="max-w-3xl mx-auto">
            {messages.length === 0 ? (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, ease: smoothEase }}
                className="relative overflow-hidden rounded-3xl min-h-[56vh] flex flex-col items-center justify-center text-center px-2"
              >
                <BackgroundBeams className="opacity-30" />
                <h2 className="relative z-10 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
                  {memory.userName ? `yo ${memory.userName}, what's up?` : `what's on your mind?`}
                </h2>
                <p className="mt-2.5 text-sm text-slate-500 dark:text-slate-400 max-w-md leading-relaxed">
                  Ask {settings.name} for{' '}
                  <FlipWords
                    words={[
                      'instant HTML pages',
                      'downloadable ZIP kits',
                      'file edits & fixes',
                      'live web answers',
                    ]}
                    className="font-medium text-slate-800 dark:text-slate-200"
                  />{' '}
                  right inside Frosted.
                </p>
                <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-lg">
                  {STARTER_PROMPTS.map((prompt) => (
                    <motion.button
                      key={prompt}
                      type="button"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.98 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 30, mass: 0.55 }}
                      onClick={() => void sendMessage(prompt)}
                      className="text-left px-4 py-3 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] hover:bg-slate-50 dark:hover:bg-white/[0.07] text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                    >
                      {prompt}
                    </motion.button>
                  ))}
                </div>
              </motion.div>
            ) : (
              <div className="space-y-5 pb-4">
                {messages.map((msg, idx) => {
                  const isUser = msg.role === 'user';
                  return (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.22, ease: smoothEase }}
                      className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      <div className={`max-w-[88%] sm:max-w-[82%] ${isUser ? '' : 'w-full'}`}>
                        {isUser ? (
                          <div className="inline-block rounded-2xl rounded-br-md px-4 py-2.5 bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-[14.5px] leading-relaxed whitespace-pre-wrap break-words shadow-xs">
                            {msg.content}
                          </div>
                        ) : (
                          <div className="group space-y-2">
                            {msg.thinking && <ThinkingDisclosure thinking={msg.thinking} />}

                            <div className="text-[14.5px] leading-relaxed text-slate-800 dark:text-slate-100 prose prose-sm sm:prose-base dark:prose-invert max-w-none prose-p:my-1.5 prose-ul:my-1.5 prose-ol:my-1.5 prose-li:my-0.5 prose-headings:my-2 prose-a:text-[var(--brand-blue)]">
                              <ReactMarkdown
                                remarkPlugins={[remarkMath]}
                                rehypePlugins={[rehypeKatex]}
                                components={{
                                  code: ({ className, children }) => (
                                    <CodeBlock className={className}>{children}</CodeBlock>
                                  ),
                                  a: ({ href, children }) => (
                                    <a href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                                      {children}
                                    </a>
                                  ),
                                }}
                              >
                                {autoFormatCodeBlocks(msg.content)}
                              </ReactMarkdown>
                            </div>

                            {/* Generated Downloadable Files & ZIP Bundles */}
                            {((msg.generatedZips && msg.generatedZips.length > 0) ||
                              (msg.generatedFiles && msg.generatedFiles.length > 0)) && (
                              <div className="pt-1.5 space-y-2.5">
                                {/* ZIP Archives */}
                                {msg.generatedZips?.map((zipItem) => {
                                  const zipStatus = artifactStatusById[zipItem.id];
                                  return (
                                    <div
                                      key={zipItem.id}
                                      className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-slate-50/90 dark:bg-white/[0.03] overflow-hidden"
                                    >
                                      <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 border-b border-black/[0.06] dark:border-white/[0.07]">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                          <div className="w-8 h-8 rounded-xl bg-[var(--brand-blue)]/15 text-[var(--brand-blue)] flex items-center justify-center shrink-0">
                                            <FileArchive className="w-4 h-4" />
                                          </div>
                                          <div className="min-w-0">
                                            <div className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">
                                              {zipItem.name}
                                            </div>
                                            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                              {zipItem.files.length} file{zipItem.files.length === 1 ? '' : 's'} · {formatBytes(zipItem.totalSize)}
                                            </div>
                                          </div>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            void buildAndDownloadZip(zipItem.name, zipItem.files).then(() =>
                                              markArtifactStatus(zipItem.id, 'Downloaded ZIP')
                                            );
                                          }}
                                          className="press px-3.5 py-1.5 rounded-full bg-[var(--brand-blue)] hover:opacity-95 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 shadow-xs"
                                        >
                                          {zipStatus ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                                          <span>{zipStatus || 'Download .zip'}</span>
                                        </button>
                                      </div>

                                      <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                                        {zipItem.files.map((f) => {
                                          const fStatus = artifactStatusById[f.id];
                                          const matchEntryId =
                                            msg.sourceEntryIds?.[f.targetName || f.name] ||
                                            msg.sourceEntryIds?.[f.name];
                                          const isHtml = isHtmlFilename(f.name, f.mimeType);
                                          return (
                                            <div
                                              key={f.id}
                                              className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                                            >
                                              <div className="flex items-center gap-2 min-w-0">
                                                <FileCode2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                                <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                                                  {f.name}
                                                </span>
                                                <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                                                  {formatBytes(f.size)}
                                                </span>
                                              </div>
                                              <div className="flex items-center gap-1.5 shrink-0">
                                                {isHtml && (
                                                  <button
                                                    type="button"
                                                    onClick={() => setPreviewHtmlFile(f)}
                                                    className="px-2.5 py-1 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.09] dark:hover:bg-white/[0.14] text-slate-700 dark:text-slate-200 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                                                  >
                                                    <Eye className="w-3 h-3" />
                                                    <span>Preview</span>
                                                  </button>
                                                )}
                                                {matchEntryId && (
                                                  <button
                                                    type="button"
                                                    onClick={() => {
                                                      void applyGeneratedEditToEntry(matchEntryId, f).then(() =>
                                                        markArtifactStatus(f.id, 'Updated')
                                                      );
                                                    }}
                                                    className="px-2.5 py-1 rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                                  >
                                                    <Save className="w-3 h-3" />
                                                    <span>Apply Edit</span>
                                                  </button>
                                                )}
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    void downloadGeneratedFile(f).then(() =>
                                                      markArtifactStatus(f.id, 'Saved')
                                                    );
                                                  }}
                                                  className="px-2.5 py-1 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.09] dark:hover:bg-white/[0.14] text-slate-700 dark:text-slate-200 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                                                >
                                                  {fStatus ? <Check className="w-3 h-3 text-emerald-500" /> : <Download className="w-3 h-3" />}
                                                  <span>{fStatus || 'Download'}</span>
                                                </button>
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  );
                                })}

                                {/* Individual Generated Files */}
                                {msg.generatedFiles && msg.generatedFiles.length > 0 && (
                                  <div className="space-y-2">
                                    {msg.generatedFiles.length > 1 && (
                                      <div className="flex justify-end">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            void buildAndDownloadZip('frosted-files.zip', msg.generatedFiles!).then(() =>
                                              markArtifactStatus(`${msg.id}-allzip`, 'ZIP Downloaded')
                                            );
                                          }}
                                          className="press px-3 py-1.5 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                                        >
                                          <FileArchive className="w-3.5 h-3.5" />
                                          <span>
                                            {artifactStatusById[`${msg.id}-allzip`] ||
                                              `Download All as .zip (${msg.generatedFiles.length})`}
                                          </span>
                                        </button>
                                      </div>
                                    )}

                                    {msg.generatedFiles.map((file) => {
                                      const status = artifactStatusById[file.id];
                                      const isHtml = isHtmlFilename(file.name, file.mimeType);
                                      const matchEntryId =
                                        msg.sourceEntryIds?.[file.targetName || file.name] ||
                                        msg.sourceEntryIds?.[file.name];
                                      const codeOpen = expandedCodeId === file.id;

                                      return (
                                        <div
                                          key={file.id}
                                          className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-slate-50/90 dark:bg-white/[0.03] overflow-hidden"
                                        >
                                          <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                              <div className="w-8 h-8 rounded-xl bg-[var(--brand-blue)]/15 text-[var(--brand-blue)] flex items-center justify-center shrink-0">
                                                <FileCode2 className="w-4 h-4" />
                                              </div>
                                              <div className="min-w-0">
                                                <div className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">
                                                  {file.name}
                                                </div>
                                                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                                  {file.mimeType} · {formatBytes(file.size)}
                                                </div>
                                              </div>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                              <button
                                                type="button"
                                                onClick={() => setExpandedCodeId(codeOpen ? null : file.id)}
                                                className="px-2.5 py-1.5 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.09] dark:hover:bg-white/[0.14] text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                                                title="Inspect source"
                                              >
                                                <Code2 className="w-3.5 h-3.5" />
                                                <span>{codeOpen ? 'Hide' : 'Code'}</span>
                                              </button>

                                              {isHtml && (
                                                <button
                                                  type="button"
                                                  onClick={() => setPreviewHtmlFile(file)}
                                                  className="press px-3 py-1.5 rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                                                >
                                                  <Eye className="w-3.5 h-3.5" />
                                                  <span>Preview HTML</span>
                                                </button>
                                              )}

                                              {matchEntryId && (
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    void applyGeneratedEditToEntry(matchEntryId, file).then(() =>
                                                      markArtifactStatus(file.id, 'Updated File')
                                                    );
                                                  }}
                                                  className="press px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                                                  title="Overwrite selected file in Frosted File Explorer"
                                                >
                                                  <Save className="w-3.5 h-3.5" />
                                                  <span>Apply Edit</span>
                                                </button>
                                              )}

                                              <button
                                                type="button"
                                                onClick={() => {
                                                  void saveGeneratedFileToExplorerDocs(file).then(() =>
                                                    markArtifactStatus(file.id, 'Saved to Docs')
                                                  );
                                                }}
                                                className="px-2.5 py-1.5 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.09] dark:hover:bg-white/[0.14] text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                                                title="Save copy into Frosted Documents"
                                              >
                                                <FolderPlus className="w-3.5 h-3.5" />
                                                <span className="hidden sm:inline">Save to Files</span>
                                              </button>

                                              <button
                                                type="button"
                                                onClick={() => {
                                                  void downloadGeneratedFile(file).then(() =>
                                                    markArtifactStatus(file.id, 'Downloaded')
                                                  );
                                                }}
                                                className="press px-3.5 py-1.5 rounded-full bg-[var(--brand-blue)] hover:opacity-95 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                                              >
                                                {status ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                                                <span>{status || 'Download'}</span>
                                              </button>
                                            </div>
                                          </div>

                                          {codeOpen && (
                                            <div className="border-t border-black/[0.06] dark:border-white/[0.07] bg-[#0d1117] text-slate-100">
                                              <div className="px-3.5 py-1.5 flex items-center justify-end border-b border-white/[0.07]">
                                                <CopyButton
                                                  content={file.content}
                                                  aria-label="Copy source"
                                                  onCopiedChange={(c) =>
                                                    markArtifactStatus(`${file.id}-copy`, c ? 'Copied' : '')
                                                  }
                                                  className="text-[11px] text-slate-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                                                >
                                                  <CopyButtonIcon
                                                    icon={<Copy className="w-3 h-3" />}
                                                    copiedIcon={<Check className="w-3 h-3 text-emerald-400" />}
                                                  />
                                                  <span>{artifactStatusById[`${file.id}-copy`] || 'Copy source'}</span>
                                                </CopyButton>
                                              </div>
                                              <pre className="p-3.5 max-h-72 overflow-auto text-xs font-mono leading-relaxed">
                                                <code>{file.content}</code>
                                              </pre>
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            )}

                            {msg.action && onNavigateTab && (
                              <div>
                                <button
                                  type="button"
                                  onClick={() => onNavigateTab(msg.action!.tab)}
                                  className="press inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--brand-blue)] text-white text-xs font-semibold hover:opacity-95 transition-opacity cursor-pointer"
                                >
                                  <span>{msg.action.label}</span>
                                </button>
                              </div>
                            )}

                            {msg.sources && msg.sources.length > 0 && (
                              <div className="pt-2 space-y-2">
                                <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <Search className="w-3.5 h-3.5 text-[var(--brand-blue)] shrink-0" />
                                    <span className="truncate">
                                      {msg.searchQueries && msg.searchQueries.length > 0
                                        ? `Google Search · ${msg.searchQueries[0]}`
                                        : `Google Search results (${msg.sources.length})`}
                                    </span>
                                  </div>
                                  {msg.searchQueries && msg.searchQueries.length > 0 && (
                                    <a
                                      href={`https://www.google.com/search?q=${encodeURIComponent(msg.searchQueries[0])}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-[var(--brand-blue)] transition-colors shrink-0"
                                    >
                                      <span>Open on Google</span>
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {msg.sources.map((src) => {
                                    let host = src.domain || '';
                                    if (!host) {
                                      try {
                                        host = new URL(src.url).hostname.replace(/^www\./i, '');
                                      } catch {
                                        host = '';
                                      }
                                    }
                                    const showFavicon = host && !host.includes('vertexaisearch.cloud.google.com') && host.includes('.');
                                    return (
                                      <a
                                        key={src.url}
                                        href={src.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="group/src flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/80 hover:bg-slate-100/90 dark:bg-white/[0.03] dark:hover:bg-white/[0.07] transition-colors"
                                      >
                                        <div className="w-6 h-6 rounded-lg bg-white dark:bg-white/[0.08] border border-slate-200/70 dark:border-white/[0.06] flex items-center justify-center shrink-0 mt-0.5 overflow-hidden">
                                          {showFavicon ? (
                                            <img
                                              src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=32`}
                                              alt=""
                                              className="w-3.5 h-3.5 object-contain"
                                              loading="eager"
                                            />
                                          ) : (
                                            <Globe className="w-3.5 h-3.5 text-slate-400" />
                                          )}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                          <div className="flex items-center justify-between gap-1.5">
                                            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 group-hover/src:text-[var(--brand-blue)] truncate transition-colors">
                                              {src.title}
                                            </span>
                                            <ExternalLink className="w-3 h-3 shrink-0 text-slate-400 opacity-60 group-hover/src:opacity-100" />
                                          </div>
                                          {host && host !== src.title && (
                                            <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate mt-0.5">
                                              {host}
                                            </div>
                                          )}
                                          {src.snippet && (
                                            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-1 leading-snug">
                                              {src.snippet}
                                            </p>
                                          )}
                                        </div>
                                      </a>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {msg.followUps && msg.followUps.length > 0 && idx === messages.length - 1 && !isThinking && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                {msg.followUps.map((f) => (
                                  <button
                                    key={f}
                                    type="button"
                                    onClick={() => void sendMessage(f)}
                                    className="press px-3 py-1 rounded-xl border border-slate-200/80 dark:border-white/[0.1] bg-white/60 dark:bg-white/[0.03] hover:bg-slate-100 dark:hover:bg-white/[0.08] text-xs font-medium text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                                  >
                                    {f}
                                  </button>
                                ))}
                              </div>
                            )}

                            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity pt-0.5">
                              <CopyButton
                                content={msg.content}
                                aria-label="Copy message"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-white/[0.06]"
                              >
                                <CopyButtonIcon
                                  icon={<Copy className="w-3 h-3" />}
                                  copiedIcon={<Check className="w-3 h-3 text-emerald-500" />}
                                />
                                <span>Copy</span>
                              </CopyButton>
                              <button
                                type="button"
                                onClick={() => handleRegenerate(idx)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-white/[0.06] cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Retry</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  );
                })}

                {isThinking && (
                  <div className="space-y-2 max-w-[88%] sm:max-w-[82%]">
                    {searchingQueries !== null && (
                      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100/90 dark:bg-white/[0.06] text-xs font-medium text-slate-600 dark:text-slate-300">
                        <Search className="w-3.5 h-3.5 text-[var(--brand-blue)] animate-pulse shrink-0" />
                        <span className="truncate max-w-[260px] sm:max-w-md">
                          {searchingQueries.length > 0
                            ? `Searching Google for "${searchingQueries[0]}"...`
                            : 'Searching Google...'}
                        </span>
                      </div>
                    )}

                    {(streamingThinking || settings.thinkingLevel !== 'off') && (
                      <ThinkingDisclosure thinking={streamingThinking} isLive={!streamingText} />
                    )}

                    {streamingText ? (() => {
                      const liveParsed = parseAssistantFileArtifacts(streamingText);
                      return (
                        <div className="space-y-2.5">
                          {liveParsed.displayContent && (
                            <div className="text-[14.5px] leading-relaxed text-slate-800 dark:text-slate-100 prose prose-sm sm:prose-base dark:prose-invert max-w-none prose-p:my-1.5 prose-ul:my-1.5 prose-ol:my-1.5 prose-li:my-0.5 prose-headings:my-2 prose-a:text-[var(--brand-blue)]">
                              <ReactMarkdown
                                remarkPlugins={[remarkMath]}
                                rehypePlugins={[rehypeKatex]}
                                components={{
                                  code: ({ className, children }) => (
                                    <CodeBlock className={className}>{children}</CodeBlock>
                                  ),
                                  a: ({ href, children }) => (
                                    <a href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                                      {children}
                                    </a>
                                  ),
                                }}
                              >
                                {autoFormatCodeBlocks(liveParsed.displayContent)}
                              </ReactMarkdown>
                            </div>
                          )}
                          {(liveParsed.isBuildingInStream ||
                            liveParsed.files.length > 0 ||
                            liveParsed.zips.length > 0) && (
                            <div className="w-full max-w-xs px-3.5 py-2.5 rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-black/[0.03] dark:bg-white/[0.04] space-y-2">
                              <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                                <FileCode2 className="w-4 h-4 text-[var(--brand-blue)] shrink-0" />
                                <span>
                                  Building downloadable file{liveParsed.files.length + liveParsed.zips.length > 1 ? 's' : ''}...
                                </span>
                              </div>
                              <Progress.Root value={null} aria-label="Building files">
                                <Progress.Track className="h-1.5">
                                  <Progress.Indicator />
                                </Progress.Track>
                              </Progress.Root>
                            </div>
                          )}
                        </div>
                      );
                    })() : !streamingThinking ? (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.14, ease: smoothEase }}
                        className="flex items-center gap-1.5 py-2"
                        aria-label="Thinking"
                      >
                        {[0, 1, 2].map((i) => (
                          <motion.span
                            key={i}
                            className="w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500"
                            animate={{ opacity: [0.35, 1, 0.35], y: [0, -3, 0] }}
                            transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.12, ease: 'easeInOut' }}
                          />
                        ))}
                      </motion.div>
                    ) : null}
                  </div>
                )}
              </div>
            )}
            <div ref={scrollEndRef} />
          </div>
        </div>

        {/* Composer / PromptBar */}
        <div className="shrink-0 px-3 sm:px-6 pb-3 sm:pb-4 pt-2 bg-gradient-to-t from-white dark:from-[#09090b] to-transparent flex justify-center overflow-visible">
          <PromptBar
            placeholder="Ask anything"
            sources={[
              {
                key: 'files',
                name: 'Attach files',
                description: 'Frosted Files or Device Explorer',
                icon: <FileText className="w-4 h-4" />,
                attach: true,
              },
              {
                key: 'web',
                name: 'Web search',
                description: 'Search live info',
                icon: <Globe className="w-4 h-4" />,
              },
            ]}
            models={ASSISTANT_MODEL_OPTIONS.map((m) => ({ key: m.id, name: m.label, tag: m.tagline }))}
            defaultModel={settings.modelId}
            onModelChange={(key) => {
              const mod = ASSISTANT_MODEL_OPTIONS.find((m) => m.id === key);
              setSettings((prev) => ({ ...prev, modelId: key as AssistantModelId, name: mod?.label || prev.name }));
            }}
            efforts={EFFORT_LABELS}
            defaultEffort={defaultEffortLabel}
            onEffortChange={(effort) =>
              setSettings((prev) => ({ ...prev, thinkingLevel: effort.toLowerCase() as AssistantThinkingLevel }))
            }
            busy={isThinking}
            onSend={(text, { attachments }) => {
              void sendMessage(text, undefined, undefined, attachments);
            }}
            onStop={stopGeneration}
            onAttach={() => {
              return new Promise<string[]>((resolve) => {
                filePickerResolveRef.current = resolve;
                setIsFilePickerOpen(true);
              });
            }}
            background={isDarkTheme ? '#18191d' : '#f4f5f8'}
            color={isDarkTheme ? '#fafafa' : '#09090b'}
            menuBackground={isDarkTheme ? '#1b1d24' : '#ffffff'}
            sparkColor="#905bff"
            width={680}
          />
        </div>
      </div>

      {/* File Picker Modal (Frosted Files or Real File Explorer) */}
      <FilePickerModal
        isOpen={isFilePickerOpen}
        onClose={() => {
          setIsFilePickerOpen(false);
          filePickerResolveRef.current?.([]);
          filePickerResolveRef.current = null;
        }}
        onSelectFiles={(files, frostedEntries) => {
          const names: string[] = [];
          for (let i = 0; i < files.length; i++) {
            const f = files[i];
            attachedFilesMapRef.current.set(f.name, f);
            const matchedEntry = frostedEntries?.find((e) => e.name === f.name) || frostedEntries?.[i];
            if (matchedEntry?.id) {
              attachedEntryIdsRef.current.set(f.name, matchedEntry.id);
            }
            names.push(f.name);
          }
          filePickerResolveRef.current?.(names);
          filePickerResolveRef.current = null;
          setIsFilePickerOpen(false);
        }}
      />

      {/* Live HTML File Builder Preview Modal */}
      <AnimatePresence>
        {previewHtmlFile && (
          <div
            className="fixed inset-0 z-[340] flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-md"
            onClick={() => setPreviewHtmlFile(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.16, ease: smoothEase }}
              onClick={(e) => e.stopPropagation()}
              className="frost-modal w-full max-w-5xl h-[86vh] rounded-3xl border border-black/[0.08] dark:border-white/[0.1] shadow-2xl overflow-hidden flex flex-col"
            >
              <div className="px-4 sm:px-5 py-3 border-b border-black/[0.07] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                    <Eye className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-zinc-950 dark:text-white truncate">
                      {previewHtmlFile.name}
                    </h3>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Sandboxed Live HTML Preview
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="inline-flex items-center rounded-full bg-black/[0.05] dark:bg-white/[0.06] p-0.5">
                    <button
                      type="button"
                      onClick={() => setPreviewViewport('desktop')}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                        previewViewport === 'desktop'
                          ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      <Monitor className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Desktop</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewViewport('mobile')}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                        previewViewport === 'mobile'
                          ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Mobile</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      void downloadGeneratedFile(previewHtmlFile).then(() =>
                        markArtifactStatus(`${previewHtmlFile.id}-modal`, 'Downloaded')
                      );
                    }}
                    className="press px-3.5 py-1.5 rounded-full bg-[var(--brand-blue)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{artifactStatusById[`${previewHtmlFile.id}-modal`] || 'Download HTML'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPreviewHtmlFile(null)}
                    aria-label="Close HTML preview"
                    className="w-8 h-8 rounded-full bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 bg-zinc-100 dark:bg-zinc-950 flex items-center justify-center p-2 sm:p-4 overflow-hidden">
                <iframe
                  title={previewHtmlFile.name}
                  srcDoc={previewHtmlFile.content}
                  sandbox="allow-scripts allow-forms allow-modals"
                  className={`h-full bg-white rounded-2xl border border-black/[0.08] dark:border-white/[0.1] shadow-lg transition-all duration-200 ${
                    previewViewport === 'mobile' ? 'w-[390px] max-w-full' : 'w-full'
                  }`}
                />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
});
