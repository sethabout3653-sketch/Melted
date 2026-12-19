import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  Activity,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  FileCode2,
  FolderGit2,
  FolderSearch,
  GitBranch,
  GitCommitHorizontal,
  Globe,
  Loader2,
  MessageSquareCode,
  RefreshCw,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import { autoFormatCodeBlocks } from '../utils/assistantCodeFormat';
import { smoothEase } from '../utils/animations';

interface RepoItem {
  id: number;
  fullName: string;
  owner: string;
  name: string;
  defaultBranch: string;
  private: boolean;
  updatedAt: string;
  description: string;
  canPush: boolean;
}

interface GitHubPreviewLine {
  type: 'add' | 'remove' | 'context' | 'info';
  text: string;
}

interface GitHubToolLog {
  id: string;
  tool:
    | 'list_files'
    | 'search_files'
    | 'search_code'
    | 'read_file'
    | 'patch_file'
    | 'edit_file'
    | 'delete_file'
    | 'manage_repo'
    | 'manage_branches'
    | 'manage_issues'
    | 'github_api';
  path?: string;
  status: 'running' | 'ok' | 'error';
  summary: string;
  branch?: string;
  commitSha?: string;
  commitUrl?: string;
  previewTitle?: string;
  previewLines?: GitHubPreviewLine[];
}

interface GitHubAgentMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolLogs?: GitHubToolLog[];
  liveStatus?: string;
  streaming?: boolean;
  error?: boolean;
}

const STORAGE_REPO_KEY = 'frosted_github_selected_repo_v1';

const QUICK_PROMPTS = [
  'List all files in this repo and summarize the codebase',
  'Create a new feature or edit a file and push straight to main',
  'Show recent commits, branches, and open issues in this repo',
];

const AssistantCodeBlock: React.FC<{ children?: React.ReactNode; className?: string }> = ({ children, className }) => {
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
        <span className="text-[11px] font-mono uppercase tracking-wide text-slate-400">{label}</span>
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

function toolIcon(tool: GitHubToolLog['tool']) {
  switch (tool) {
    case 'list_files':
    case 'search_files':
    case 'search_code':
      return FolderSearch;
    case 'delete_file':
      return Trash2;
    case 'patch_file':
    case 'edit_file':
      return GitCommitHorizontal;
    case 'manage_repo':
      return FolderGit2;
    case 'manage_branches':
      return GitBranch;
    case 'manage_issues':
      return MessageSquareCode;
    case 'github_api':
      return Globe;
    default:
      return FileCode2;
  }
}

const LiveToolCard: React.FC<{ log: GitHubToolLog; defaultExpanded?: boolean }> = ({ log, defaultExpanded = false }) => {
  const hasPreview = Boolean(log.previewLines && log.previewLines.length > 0);
  const [expanded, setExpanded] = useState(
    defaultExpanded || log.status === 'running' || log.tool === 'patch_file' || log.tool === 'edit_file'
  );
  const Icon = toolIcon(log.tool);

  useEffect(() => {
    if (log.status === 'running' && hasPreview) {
      setExpanded(true);
    }
  }, [log.status, hasPreview]);

  return (
    <div className="rounded-xl border border-slate-200/80 dark:border-white/[0.09] bg-white/70 dark:bg-white/[0.03] overflow-hidden text-xs">
      <div
        onClick={() => hasPreview && setExpanded((v) => !v)}
        className={`flex items-center gap-2 px-3 py-2 ${hasPreview ? 'cursor-pointer hover:bg-slate-100/60 dark:hover:bg-white/[0.03]' : ''}`}
      >
        {log.status === 'running' ? (
          <Loader2 className="w-3.5 h-3.5 text-[var(--brand-blue)] animate-spin shrink-0" />
        ) : log.status === 'ok' ? (
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
        ) : (
          <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
        )}
        <Icon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <span className="text-slate-700 dark:text-slate-200 truncate flex-1 font-medium">{log.summary}</span>
        {log.commitUrl && (
          <a
            href={log.commitUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--brand-blue)] hover:underline shrink-0"
          >
            {log.commitSha || 'view'}
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
        {hasPreview && (
          <span className="text-slate-400 shrink-0">
            {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </span>
        )}
      </div>

      {hasPreview && expanded && (
        <div className="border-t border-slate-200/70 dark:border-white/[0.07] bg-[#0d1117] text-slate-200 font-mono text-[11.5px] leading-relaxed">
          {log.previewTitle && (
            <div className="px-3 py-1 bg-white/[0.04] border-b border-white/[0.06] text-[10.5px] text-slate-400 flex items-center justify-between">
              <span className="truncate">{log.previewTitle}</span>
              {log.status === 'running' && (
                <span className="text-[var(--brand-blue)] font-sans font-medium shrink-0 ml-2">Live preview</span>
              )}
            </div>
          )}
          <div className="max-h-56 overflow-auto py-1.5">
            {log.previewLines!.map((line, idx) => {
              const rowClass =
                line.type === 'add'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : line.type === 'remove'
                  ? 'bg-rose-500/15 text-rose-300'
                  : line.type === 'info'
                  ? 'text-slate-400'
                  : 'text-slate-300';
              const prefix =
                line.type === 'add' ? '+ ' : line.type === 'remove' ? '- ' : line.type === 'context' ? '  ' : '';
              return (
                <div key={idx} className={`px-3 whitespace-pre overflow-x-auto ${rowClass}`}>
                  {prefix}
                  {line.text}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export const GitHubAssistantPanel: React.FC = () => {
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [configured, setConfigured] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [ghUser, setGhUser] = useState<{ login: string; avatarUrl?: string } | null>(null);
  const [repos, setRepos] = useState<RepoItem[]>([]);
  const [selectedFullName, setSelectedFullName] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_REPO_KEY) || '';
    } catch {
      return '';
    }
  });
  const [repoFilter, setRepoFilter] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);

  const [messages, setMessages] = useState<GitHubAgentMessage[]>([]);
  const [input, setInput] = useState('');
  const [running, setRunning] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const pickerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const selectedRepo = useMemo(
    () => repos.find((r) => r.fullName === selectedFullName) || repos[0] || null,
    [repos, selectedFullName]
  );

  const activeBranch = selectedRepo?.defaultBranch || 'main';

  const filteredRepos = useMemo(() => {
    const q = repoFilter.trim().toLowerCase();
    if (!q) return repos;
    return repos.filter(
      (r) => r.fullName.toLowerCase().includes(q) || r.description.toLowerCase().includes(q)
    );
  }, [repos, repoFilter]);

  const loadStatus = useCallback(async (silent = false) => {
    if (!silent) setLoadingStatus(true);
    setStatusError(null);
    try {
      const res = await fetch('/api/assistant/github/status');
      const data = await res.json();
      setConfigured(Boolean(data?.configured));
      setStatusError(data?.error || null);
      setGhUser(data?.user || null);
      const list: RepoItem[] = Array.isArray(data?.repos) ? data.repos : [];
      setRepos(list);
      if (list.length > 0) {
        setSelectedFullName((prev) => (list.some((r) => r.fullName === prev) ? prev : list[0].fullName));
      }
    } catch {
      if (!silent) {
        setConfigured(false);
        setStatusError('Could not check GitHub connection right now.');
      }
    } finally {
      if (!silent) setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (!selectedRepo) return;
    try {
      localStorage.setItem(STORAGE_REPO_KEY, selectedRepo.fullName);
    } catch {}
  }, [selectedRepo]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, running]);

  useEffect(() => {
    if (!pickerOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) setPickerOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [pickerOpen]);

  const sendTask = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || running || !selectedRepo) return;

      const userMsg: GitHubAgentMessage = {
        id: `${Date.now()}-u`,
        role: 'user',
        content: text,
      };
      const assistantId = `${Date.now()}-a`;
      const liveMsg: GitHubAgentMessage = {
        id: assistantId,
        role: 'assistant',
        content: '',
        toolLogs: [],
        liveStatus: `Connecting to ${selectedRepo.name} (${activeBranch})...`,
        streaming: true,
      };

      const prior = messages;
      setMessages((prev) => [...prev, userMsg, liveMsg]);
      setInput('');
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
      setRunning(true);

      const updateAssistant = (updater: (m: GitHubAgentMessage) => GitHubAgentMessage) => {
        setMessages((prev) => prev.map((m) => (m.id === assistantId ? updater(m) : m)));
      };

      try {
        const res = await fetch('/api/assistant/github/agent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            owner: selectedRepo.owner,
            repo: selectedRepo.name,
            branch: activeBranch,
            message: text,
            stream: true,
            history: prior.slice(-8).map((m) => ({ role: m.role, content: m.content })),
          }),
        });

        const contentType = res.headers.get('content-type') || '';

        if (!res.ok || !res.body || contentType.includes('application/json')) {
          const data = await res.json().catch(() => null);
          updateAssistant((m) => ({
            ...m,
            streaming: false,
            liveStatus: undefined,
            error: !res.ok || !data?.success,
            content: data?.error || data?.reply || 'Could not complete that GitHub action.',
            toolLogs: Array.isArray(data?.toolLogs) ? data.toolLogs : m.toolLogs,
          }));
          if (data?.reposChanged) void loadStatus(true);
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let gotDone = false;

        const processLine = (line: string) => {
          const trimmed = line.trim();
          if (!trimmed) return;
          try {
            const evt = JSON.parse(trimmed);
            if (evt.type === 'status' && typeof evt.text === 'string') {
              updateAssistant((m) => ({ ...m, liveStatus: evt.text }));
            } else if (evt.type === 'tool' && evt.log) {
              const incoming: GitHubToolLog = evt.log;
              updateAssistant((m) => {
                const existing = m.toolLogs || [];
                const idx = existing.findIndex((t) => t.id === incoming.id);
                const nextLogs =
                  idx >= 0
                    ? existing.map((t, i) => (i === idx ? incoming : t))
                    : [...existing, incoming];
                return {
                  ...m,
                  toolLogs: nextLogs,
                  liveStatus: incoming.status === 'running' ? incoming.summary : m.liveStatus,
                };
              });
            } else if (evt.type === 'done') {
              gotDone = true;
              updateAssistant((m) => ({
                ...m,
                streaming: false,
                liveStatus: undefined,
                error: evt.success === false,
                content:
                  evt.success === false
                    ? String(evt.error || 'Could not complete that GitHub action.')
                    : String(evt.reply || 'Done.'),
                toolLogs: Array.isArray(evt.toolLogs) ? evt.toolLogs : m.toolLogs,
              }));
              if (evt.reposChanged) void loadStatus(true);
            }
          } catch {}
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const line of lines) processLine(line);
        }
        if (buffer.trim()) processLine(buffer);

        if (!gotDone) {
          updateAssistant((m) => ({
            ...m,
            streaming: false,
            liveStatus: undefined,
            content: m.content || 'Finished running GitHub actions.',
          }));
        }
      } catch {
        updateAssistant((m) => ({
          ...m,
          streaming: false,
          liveStatus: undefined,
          content: 'Network error while running the GitHub agent.',
          error: true,
        }));
      } finally {
        setRunning(false);
      }
    },
    [messages, running, selectedRepo, activeBranch, loadStatus]
  );

  if (loadingStatus) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="flex items-center gap-2.5 text-sm text-slate-500 dark:text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin text-[var(--brand-blue)]" />
          <span>Checking GitHub connection...</span>
        </div>
      </div>
    );
  }

  if (!configured) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: smoothEase }}
          className="max-w-md w-full rounded-3xl border border-slate-200/80 dark:border-white/[0.08] bg-white/75 dark:bg-white/[0.04] p-6 text-center space-y-4"
        >
          <div className="w-12 h-12 rounded-2xl bg-[var(--brand-blue)]/12 text-[var(--brand-blue)] flex items-center justify-center mx-auto">
            <GitBranch className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Connect GitHub on the server</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              Add your <code className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-white/[0.08] font-mono text-xs">GITHUB_TOKEN</code> secret in <strong>Settings → Secrets</strong>. It stays on the server automatically—no manual key entry needed here—and pushes edits straight to <strong>main</strong>.
            </p>
            {statusError && <p className="text-xs text-rose-500 pt-1">{statusError}</p>}
          </div>
          <button
            type="button"
            onClick={() => void loadStatus()}
            className="press inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Check again</span>
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 h-full overflow-hidden">
      {/* Repo & branch toolbar */}
      <div className="shrink-0 px-3 sm:px-5 py-2.5 border-b border-slate-200/70 dark:border-white/[0.07] bg-white/45 dark:bg-[#0d0f14]/50 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1" ref={pickerRef}>
          <div className="relative max-w-sm w-full">
            <button
              type="button"
              onClick={() => setPickerOpen((v) => !v)}
              className="press w-full h-9 px-3 rounded-xl border border-slate-200/80 dark:border-white/[0.1] bg-white/80 dark:bg-white/[0.05] hover:bg-white dark:hover:bg-white/[0.08] flex items-center justify-between gap-2 text-xs sm:text-[13px] font-medium text-slate-900 dark:text-white cursor-pointer"
            >
              <span className="truncate">{selectedRepo ? selectedRepo.fullName : 'Select repository'}</span>
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>

            <AnimatePresence>
              {pickerOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.98 }}
                  transition={{ duration: 0.15, ease: smoothEase }}
                  className="absolute left-0 top-11 w-full min-w-[260px] max-w-[360px] rounded-2xl border border-slate-200/80 dark:border-white/[0.1] bg-white dark:bg-[#151822] shadow-2xl z-50 overflow-hidden"
                >
                  <div className="p-2 border-b border-slate-200/70 dark:border-white/[0.07]">
                    <input
                      type="text"
                      value={repoFilter}
                      onChange={(e) => setRepoFilter(e.target.value)}
                      placeholder="Search repositories..."
                      className="w-full h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>
                  <div className="max-h-64 overflow-y-auto p-1.5 space-y-0.5">
                    {filteredRepos.length === 0 ? (
                      <p className="py-4 text-xs text-center text-slate-400">No matching repos</p>
                    ) : (
                      filteredRepos.map((repo) => (
                        <button
                          key={repo.id}
                          type="button"
                          onClick={() => {
                            setSelectedFullName(repo.fullName);
                            setMessages([]);
                            setPickerOpen(false);
                          }}
                          className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors cursor-pointer ${
                            selectedRepo?.fullName === repo.fullName
                              ? 'bg-[var(--brand-blue)]/12 text-[var(--brand-blue)]'
                              : 'hover:bg-slate-100 dark:hover:bg-white/[0.06] text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold truncate">{repo.fullName}</span>
                            <span className="text-[10px] font-mono text-slate-400 shrink-0">{repo.defaultBranch}</span>
                          </div>
                          {repo.description && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {repo.description}
                            </div>
                          )}
                        </button>
                      ))
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 text-xs text-slate-500 dark:text-slate-400">
          {ghUser?.login && <span className="hidden sm:inline font-medium">{ghUser.login}</span>}
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 font-semibold">
            <GitBranch className="w-3 h-3" />
            {activeBranch} · direct push
          </span>
          <button
            type="button"
            onClick={() => void loadStatus()}
            title="Refresh repositories"
            aria-label="Refresh repositories"
            className="press w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-white/[0.07] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Agent messages & live preview stream */}
      <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-5">
        <div className="max-w-3xl mx-auto">
          {messages.length === 0 ? (
            <div className="min-h-[48vh] flex flex-col items-center justify-center text-center px-2">
              <div className="w-12 h-12 rounded-2xl bg-[var(--brand-blue)]/12 text-[var(--brand-blue)] flex items-center justify-center mb-3">
                <GitCommitHorizontal className="w-6 h-6" />
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                {selectedRepo ? selectedRepo.name : 'GitHub Agent'}
              </h2>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-md">
                Full GitHub access with live step-by-step code &amp; diff previews. Edit, create, or delete files, manage repos, branches, issues, releases, workflows, and push straight to <strong>{activeBranch}</strong>.
              </p>
              <div className="mt-6 grid grid-cols-1 gap-2 w-full max-w-md">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void sendTask(q)}
                    className="press text-left px-4 py-2.5 rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-white/70 dark:bg-white/[0.04] hover:bg-white dark:hover:bg-white/[0.08] text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-5 pb-4">
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, ease: smoothEase }}
                    className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {isUser ? (
                      <div className="max-w-[85%] rounded-2xl rounded-br-md px-4 py-2.5 bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-[14.5px] whitespace-pre-wrap break-words">
                        {msg.content}
                      </div>
                    ) : (
                      <div className="w-full space-y-2.5">
                        {/* Live Activity Banner while streaming */}
                        {msg.streaming && (
                          <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl border border-[var(--brand-blue)]/30 bg-[var(--brand-blue)]/[0.08] text-xs text-slate-800 dark:text-slate-100">
                            <Activity className="w-3.5 h-3.5 text-[var(--brand-blue)] animate-pulse shrink-0" />
                            <span className="font-medium truncate">{msg.liveStatus || 'Working on GitHub...'}</span>
                          </div>
                        )}

                        {/* Live Tool Execution & Diff Preview Cards */}
                        {msg.toolLogs && msg.toolLogs.length > 0 && (
                          <div className="space-y-2">
                            {msg.toolLogs.map((log, i) => (
                              <LiveToolCard
                                key={log.id}
                                log={log}
                                defaultExpanded={i === msg.toolLogs!.length - 1}
                              />
                            ))}
                          </div>
                        )}

                        {/* Final Assistant Reply */}
                        {msg.content && (
                          <div
                            className={`text-[14.5px] leading-relaxed prose prose-sm sm:prose-base dark:prose-invert max-w-none prose-p:my-1.5 prose-ul:my-1.5 prose-li:my-0.5 prose-a:text-[var(--brand-blue)] ${
                              msg.error ? 'text-rose-600 dark:text-rose-400' : 'text-slate-800 dark:text-slate-100'
                            }`}
                          >
                            <ReactMarkdown
                              remarkPlugins={[remarkMath]}
                              rehypePlugins={[rehypeKatex]}
                              components={{
                                code: ({ className, children }) => (
                                  <AssistantCodeBlock className={className}>{children}</AssistantCodeBlock>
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
                        )}
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </div>
          )}
          <div ref={scrollEndRef} />
        </div>
      </div>

      {/* Composer */}
      <div className="shrink-0 px-3 sm:px-6 pb-4 pt-2 bg-gradient-to-t from-white/80 dark:from-[#0b0d11]/85 to-transparent">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendTask(input);
          }}
          className="max-w-3xl mx-auto flex items-end gap-2 p-2 pl-4 rounded-2xl border border-slate-200/90 dark:border-white/[0.1] bg-white dark:bg-[#141720] shadow-lg shadow-slate-900/[0.04] dark:shadow-black/30 focus-within:border-[var(--brand-blue)]/70 transition-colors"
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(180, e.target.scrollHeight)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendTask(input);
              }
            }}
            placeholder={selectedRepo ? `Tell the agent what to code or change in ${selectedRepo.name}...` : 'Select a repository...'}
            className="flex-1 bg-transparent resize-none max-h-[180px] py-2 text-[15px] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none leading-snug"
          />
          <button
            type="submit"
            disabled={!input.trim() || running || !selectedRepo}
            aria-label="Run task"
            className="press w-10 h-10 rounded-xl bg-[var(--brand-blue)] disabled:bg-slate-200 dark:disabled:bg-white/[0.08] text-white disabled:text-slate-400 flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:cursor-default"
          >
            <ArrowUp className="w-4 h-4 stroke-[2.5]" />
          </button>
        </form>
      </div>
    </div>
  );
};
