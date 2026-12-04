import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Bot,
  Send,
  User,
  RefreshCw,
  BookOpen,
  Calculator,
  Globe,
  Lightbulb,
  Copy,
  Check,
  Search,
  Sparkles,
  ExternalLink,
  ChevronRight,
  ChevronDown,
  CheckCircle2,
  Paperclip,
  FileText,
  Film,
  Music,
  FileArchive,
  FileCode2,
  File as FileIcon,
  Image as ImageIcon,
  Loader2,
  X,
  Brain,
  Cpu,
  Wand2,
  Layers,
  ScanText,
  Download,
  Lock,
  Upload,
  MessageSquare,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { slideInVariants } from '../utils/animations';
import {
  AUTO_MODEL_ID,
  FALLBACK_HUGGINGFACE_MODELS,
  runHuggingFaceAssistantEdge,
  runOpenRouterFileAnalysis,
  type FreeModelInfo,
} from '../utils/openRouterEdgeHelper';
import {
  IMAGE_GEN_MODELS,
  IMAGE_TO_IMAGE_MODELS,
  IMAGE_TO_TEXT_MODELS,
} from '../data/freeModelsCatalog';
import {
  getModelsForTask,
  isSafeDisplayImageSrc,
  type ImageAIMode,
} from '../utils/hfImageAssistant';
import {
  describeImageClient,
  generateOrEditImageClient,
  getDimensionsForAspectRatio,
  normalizeImageForHuggingFace,
  type AspectRatioOption,
  type NormalizedImageInfo,
} from '../utils/hfImageClient';
import {
  prepareFileForOpenRouter,
  type PreparedFileAttachment,
  type UploadFileKind,
} from '../utils/fileUploadInspector';

export type AssistantWorkspaceMode = 'chat' | ImageAIMode;
export type I2TFocusPreset = 'detailed' | 'ocr' | 'caption' | 'prompt_reverse';
export type EditFidelityPreset = 'strict' | 'balanced' | 'creative';
export type GenQualityPreset = 'best' | 'balanced' | 'fast';

export interface ThinkingStep {
  id: string;
  title: string;
  detail: string;
  icon: string;
  timestamp: number;
  query?: string;
  sources?: MessageSource[];
  isRealThinking?: boolean;
}

export interface MessageSource {
  title: string;
  url: string;
}

export interface MessageAttachmentMeta {
  fileName: string;
  sizeFormatted: string;
  kind: UploadFileKind;
  previewUrl?: string;
}

export interface Message {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  thinking?: string;
  modelUsed?: string;
  timestamp: string;
  sources?: MessageSource[];
  steps?: ThinkingStep[];
  imageUrl?: string;
  imageMeta?: string;
  attachment?: MessageAttachmentMeta;
}

interface PromptOptions {
  attachedFile?: PreparedFileAttachment;
  aspectRatio?: AspectRatioOption;
  qualityPreset?: GenQualityPreset;
  negativePrompt?: string;
  referenceImage?: NormalizedImageInfo;
  fidelityPreset?: EditFidelityPreset;
  i2tPreset?: I2TFocusPreset;
}

type SearchMode = 'auto' | 'always' | 'off';

const QUICK_CHAT_PROMPTS = [
  { icon: Calculator, label: 'Math Formula', prompt: 'What is the quadratic formula and how do you derive it?' },
  { icon: BookOpen, label: 'Science Concept', prompt: 'How does photosynthesis convert light into chemical energy?' },
  { icon: Globe, label: 'Live Web Info', prompt: 'What are the latest breakthroughs in AI this year?' },
  { icon: Lightbulb, label: 'Logic Puzzle', prompt: 'If 3 machines take 3 minutes to make 3 widgets, how long do 100 machines take for 100 widgets?' },
];

const QUICK_IMAGE_PROMPTS = [
  { icon: Wand2, label: 'Studio Product Shot', prompt: 'Ultra-detailed studio product photograph of a sleek matte-black mechanical keyboard on warm walnut wood, soft key lighting, 85mm lens' },
  { icon: Sparkles, label: 'Cyberpunk Skyline', prompt: 'Rainy neon cyberpunk alleyway reflected in puddles at night, cinematic lighting, rich textures, architectural detail' },
  { icon: BookOpen, label: 'Botanical Illustration', prompt: 'Detailed vintage scientific botanical illustration of glowing alpine flowers on cream archival paper, crisp ink lines' },
  { icon: Globe, label: 'Alpine Cabin', prompt: 'Cozy timber A-frame cabin beside a mirror-still glacial lake at golden hour sunrise, crisp mountain peaks, photorealistic' },
];

const QUICK_IMG2IMG_EXAMPLES = [
  { label: 'Golden Hour Relight', prompt: 'Keep the exact subject, pose, composition, and details unchanged, and relight the scene with warm golden hour sunset sunlight.' },
  { label: 'Clean Background Swap', prompt: 'Keep the main subject completely identical and replace only the background with a soft blurred modern architectural studio.' },
  { label: 'Oil Painting Style', prompt: 'Transform into a rich fine-art oil painting with visible brushwork while preserving every object, proportion, and face identically.' },
  { label: 'Rainy Neon Night', prompt: 'Keep all structures and subjects in the exact same positions, converting the lighting to rainy neon-lit night with wet reflections.' },
];

function preprocessLaTeX(text: string): string {
  if (!text) return '';
  return text
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, equation) => `\n$$\n${equation.trim()}\n$$\n`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_, equation) => `$${equation.trim()}$`);
}

function getKindIcon(kind: UploadFileKind) {
  switch (kind) {
    case 'image':
      return ImageIcon;
    case 'video':
      return Film;
    case 'audio':
      return Music;
    case 'archive':
      return FileArchive;
    case 'text':
      return FileCode2;
    case 'pdf':
      return FileText;
    default:
      return FileIcon;
  }
}

interface AIMessageBubbleProps {
  msg: Message;
  idx: number;
  isCopied: boolean;
  isStepExpanded: boolean;
  onCopy: (id: string, text: string) => void;
  onToggleStep: (msgId: string) => void;
  onUseImageForEdit: (dataUrl: string) => void;
  onUseImageForDescribe: (dataUrl: string) => void;
}

const AIMessageBubble: React.FC<AIMessageBubbleProps> = React.memo(({
  msg,
  isCopied,
  isStepExpanded,
  onCopy,
  onToggleStep,
  onUseImageForEdit,
  onUseImageForDescribe,
}) => {
  const rawPreview = msg.attachment?.previewUrl || msg.imageUrl;
  const previewSrc = isSafeDisplayImageSrc(rawPreview) ? rawPreview : undefined;
  const aiImageSrc = msg.sender === 'ai' && isSafeDisplayImageSrc(msg.imageUrl) ? msg.imageUrl : undefined;
  const KindIcon = msg.attachment ? getKindIcon(msg.attachment.kind) : FileIcon;
  const hasRealThinking = Boolean(msg.thinking && msg.thinking.trim());
  const nonThinkingSteps = useMemo(
    () => (msg.steps || []).filter((s) => !s.isRealThinking),
    [msg.steps]
  );
  const hasThoughtProcess = hasRealThinking || nonThinkingSteps.length > 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className={`flex gap-3 w-full ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
    >
      {msg.sender === 'ai' && (
        <div
          style={{ backgroundColor: 'var(--brand-blue)' }}
          className="w-10 h-10 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-lg glow-subtle-blue"
        >
          <Bot className="w-6 h-6" />
        </div>
      )}

      <div
        style={msg.sender === 'user' ? { backgroundColor: 'var(--brand-blue)' } : {}}
        className={`group relative rounded-[2rem] p-5 sm:p-6 text-[15px] leading-relaxed max-w-[90%] sm:max-w-[78%] ${
          msg.sender === 'user'
            ? 'text-white rounded-tr-md shadow-xl'
            : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 rounded-tl-md border border-slate-100 dark:border-slate-800 shadow-md'
        }`}
      >
        {msg.sender === 'ai' && hasThoughtProcess && (
          <div className="mb-3.5 pb-3 border-b border-slate-100 dark:border-slate-800/80">
            <button
              type="button"
              onClick={() => onToggleStep(msg.id)}
              className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <Brain className="w-3.5 h-3.5 text-[var(--brand-blue)] shrink-0" />
              <span>
                {isStepExpanded
                  ? 'Hide thought process'
                  : hasRealThinking
                  ? 'View reasoning & search trace'
                  : `View ${nonThinkingSteps.length} search steps`}
              </span>
              <ChevronRight className={`w-3.5 h-3.5 transition-transform ${isStepExpanded ? 'rotate-90' : ''}`} />
            </button>

            {isStepExpanded && (
              <div className="mt-2.5 space-y-2.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-3.5 text-xs">
                {nonThinkingSteps.length > 0 && (
                  <div className="space-y-1.5">
                    {nonThinkingSteps.map((st, sIdx) => (
                      <div key={sIdx} className="flex items-start gap-2 text-slate-600 dark:text-slate-300">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-800 dark:text-slate-100">{st.title}: </span>
                          <span className="text-slate-500 dark:text-slate-400">{st.detail}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {hasRealThinking && (
                  <div className={nonThinkingSteps.length > 0 ? 'pt-2.5 border-t border-slate-200/80 dark:border-slate-800' : ''}>
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Model Reasoning
                    </div>
                    <div className="whitespace-pre-wrap text-[12px] leading-relaxed text-slate-600 dark:text-slate-300 max-h-60 overflow-y-auto custom-scrollbar">
                      {msg.thinking}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {msg.sender === 'ai' ? (
          <div className="prose prose-sm dark:prose-invert max-w-none font-[family-name:var(--app-font-family)] prose-p:leading-relaxed prose-pre:bg-slate-50 dark:prose-pre:bg-slate-800/50 prose-pre:border prose-pre:border-slate-100 dark:prose-pre:border-slate-700/50 [&_.katex-display]:my-4 [&_.katex-display]:overflow-x-auto [&_.katex-display]:overflow-y-hidden [&_.katex]:text-[1.1em]">
            <ReactMarkdown
              remarkPlugins={[remarkMath]}
              rehypePlugins={[rehypeKatex]}
            >
              {preprocessLaTeX(msg.text)}
            </ReactMarkdown>
          </div>
        ) : (
          <div className="whitespace-pre-wrap font-[family-name:var(--app-font-family)]">{msg.text}</div>
        )}

        {aiImageSrc && (
          <div className="mt-3 space-y-2.5">
            <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              <img
                src={aiImageSrc}
                alt={msg.imageMeta || 'Generated AI image'}
                className="max-h-[420px] w-auto max-w-full mx-auto object-contain"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={aiImageSrc}
                download={`ai-image-${msg.id}.png`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </a>
              <button
                type="button"
                onClick={() => onUseImageForEdit(aiImageSrc)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-[var(--brand-blue)]" />
                <span>Image to Image</span>
              </button>
              <button
                type="button"
                onClick={() => onUseImageForDescribe(aiImageSrc)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ScanText className="w-3.5 h-3.5 text-emerald-500" />
                <span>Image to Text</span>
              </button>
              {msg.imageMeta && (
                <span className="text-[11px] text-slate-400 dark:text-slate-500 ml-auto">
                  {msg.imageMeta}
                </span>
              )}
            </div>
          </div>
        )}

        {msg.sender === 'user' && previewSrc && (
          <div className="mt-3 space-y-1.5">
            <img
              src={previewSrc}
              alt={msg.attachment?.fileName || 'Attached visual preview'}
              className="max-h-64 max-w-full rounded-xl object-contain"
            />
            {msg.imageMeta && (
              <div className="text-[11px] text-white/80 font-medium">{msg.imageMeta}</div>
            )}
          </div>
        )}

        {msg.sender === 'user' && msg.attachment && (
          <div className="mt-2.5 inline-flex items-center gap-2 rounded-xl bg-black/20 px-3 py-1.5 text-xs text-white/95 max-w-full">
            <KindIcon className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate font-semibold">{msg.attachment.fileName}</span>
            <span className="shrink-0 opacity-80">({msg.attachment.sizeFormatted})</span>
          </div>
        )}

        {msg.sources && msg.sources.length > 0 && (
          <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800/80 space-y-2">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-[var(--brand-blue)] shrink-0" />
              <span>Web Sources ({msg.sources.length})</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {msg.sources.map((src, i) => {
                let host = '';
                try {
                  host = new URL(src.url).hostname.replace(/^www\./, '');
                } catch {}
                return (
                  <a
                    key={i}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors duration-150 border border-slate-200/80 dark:border-slate-700/60"
                    title={src.url}
                  >
                    <span className="max-w-[160px] truncate">{src.title}</span>
                    {host && <span className="text-[10px] text-slate-400 hidden sm:inline">· {host}</span>}
                    <ExternalLink className="w-3 h-3 opacity-60 shrink-0" />
                  </a>
                );
              })}
            </div>
          </div>
        )}

        <div className={`mt-3 flex items-center justify-between gap-3 text-[11px] ${
          msg.sender === 'user' ? 'text-white/80' : 'text-slate-400 dark:text-slate-500'
        }`}>
          <div className="flex items-center gap-2 min-w-0 truncate">
            <span className="tabular-nums shrink-0">{msg.timestamp}</span>
            {msg.sender === 'ai' && msg.modelUsed && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">{msg.modelUsed}</span>
                <span aria-hidden="true">·</span>
                <span className="shrink-0">Free</span>
              </>
            )}
          </div>
          {msg.sender === 'ai' && msg.text && (
            <button
              type="button"
              onClick={() => onCopy(msg.id, msg.text)}
              className="opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity p-1 hover:text-[var(--brand-blue)] flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
              title="Copy response"
            >
              {isCopied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
              <span>{isCopied ? 'Copied' : 'Copy'}</span>
            </button>
          )}
        </div>
      </div>

      {msg.sender === 'user' && (
        <div className="w-9 h-9 rounded-2xl bg-slate-900 dark:bg-slate-800 text-white flex items-center justify-center shrink-0 shadow-sm">
          <User className="w-5 h-5" />
        </div>
      )}
    </motion.div>
  );
});

interface AIInputBoxProps {
  workspaceMode: AssistantWorkspaceMode;
  onSend: (text: string, options: PromptOptions) => void;
  isLoading: boolean;
  reasoningEnabled: boolean;
  onToggleReasoning: () => void;
  searchMode: SearchMode;
  onCycleSearchMode: () => void;
  referenceImage: NormalizedImageInfo | null;
  onSetReferenceImage: (img: NormalizedImageInfo | null) => void;
  draftText: string;
  onDraftTextChange: (val: string) => void;
}

const AIInputBox: React.FC<AIInputBoxProps> = React.memo(({
  workspaceMode,
  onSend,
  isLoading,
  reasoningEnabled,
  onToggleReasoning,
  searchMode,
  onCycleSearchMode,
  referenceImage,
  onSetReferenceImage,
  draftText,
  onDraftTextChange,
}) => {
  const [attachedFile, setAttachedFile] = useState<PreparedFileAttachment | null>(null);
  const [isPreparingFile, setIsPreparingFile] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [attachmentError, setAttachmentError] = useState('');

  // Image Generation & Edit parameters
  const [aspectRatio, setAspectRatio] = useState<AspectRatioOption>('1:1');
  const [qualityPreset, setQualityPreset] = useState<GenQualityPreset>('best');
  const [showNegative, setShowNegative] = useState(false);
  const [negativePrompt, setNegativePrompt] = useState('');
  const [fidelityPreset, setFidelityPreset] = useState<EditFidelityPreset>('strict');
  const [i2tPreset, setI2tPreset] = useState<I2TFocusPreset>('detailed');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const isImageStudioMode = workspaceMode !== 'chat';
  const requiresImageInput = workspaceMode === 'image-to-image' || workspaceMode === 'image-to-text';

  const processSelectedFile = async (file: File) => {
    setAttachmentError('');
    setIsPreparingFile(true);
    try {
      if (isImageStudioMode) {
        if (!file.type.startsWith('image/') && !/\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name)) {
          throw new Error('Please upload an image file (PNG, JPEG, or WebP).');
        }
        const normalized = await normalizeImageForHuggingFace(file);
        onSetReferenceImage(normalized);
      } else {
        const prepared = await prepareFileForOpenRouter(file);
        setAttachedFile(prepared);
      }
    } catch (err: any) {
      setAttachmentError(err?.message || 'Could not inspect this file. Try another file.');
      if (!isImageStudioMode) setAttachedFile(null);
    } finally {
      setIsPreparingFile(false);
    }
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    void processSelectedFile(file);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDraggingOver(false);
    if (isLoading || isPreparingFile) return;
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void processSelectedFile(file);
    }
  };

  const handleTriggerSend = () => {
    if (isLoading || isPreparingFile) return;
    const trimmedText = draftText.trim();

    if (workspaceMode === 'text-to-image') {
      if (!trimmedText) return;
      onSend(trimmedText, {
        aspectRatio,
        qualityPreset,
        negativePrompt: showNegative ? negativePrompt.trim() : '',
      });
      onDraftTextChange('');
      return;
    }

    if (workspaceMode === 'image-to-image') {
      if (!referenceImage || !trimmedText) return;
      onSend(trimmedText, {
        referenceImage,
        fidelityPreset,
      });
      onDraftTextChange('');
      return;
    }

    if (workspaceMode === 'image-to-text') {
      if (!referenceImage) return;
      const presetDefault =
        i2tPreset === 'ocr'
          ? 'Extract and transcribe all visible text accurately.'
          : i2tPreset === 'prompt_reverse'
          ? 'Write a detailed recreation prompt for this image.'
          : i2tPreset === 'caption'
          ? 'Provide a clear caption for this image.'
          : 'Analyze and describe this image in high detail.';
      onSend(trimmedText || presetDefault, {
        referenceImage,
        i2tPreset,
      });
      onDraftTextChange('');
      return;
    }

    // Chat Mode
    if (!trimmedText && !attachedFile) return;
    const fallbackPrompt = attachedFile
      ? attachedFile.kind === 'image'
        ? 'Describe and analyze this image.'
        : attachedFile.kind === 'video'
        ? `Analyze this video (${attachedFile.fileName}).`
        : `Inspect and explain this file (${attachedFile.fileName}).`
      : '';

    onSend(trimmedText || fallbackPrompt, {
      attachedFile: attachedFile || undefined,
    });
    onDraftTextChange('');
    setAttachedFile(null);
    setAttachmentError('');
  };

  const canSend =
    !isLoading &&
    !isPreparingFile &&
    (workspaceMode === 'text-to-image'
      ? Boolean(draftText.trim())
      : workspaceMode === 'image-to-image'
      ? Boolean(referenceImage && draftText.trim())
      : workspaceMode === 'image-to-text'
      ? Boolean(referenceImage)
      : Boolean(draftText.trim() || attachedFile));

  const PreviewKindIcon = attachedFile ? getKindIcon(attachedFile.kind) : FileIcon;
  const previewThumb = attachedFile?.previewImageUrls?.[0];
  const searchLabel =
    searchMode === 'always' ? 'Web On' : searchMode === 'off' ? 'Web Off' : 'Web Auto';

  const placeholderText =
    workspaceMode === 'text-to-image'
      ? 'Describe the image you want to generate...'
      : workspaceMode === 'image-to-image'
      ? referenceImage
        ? 'Describe the exact edit (e.g., "Make the jacket dark emerald green, keep everything else identical")...'
        : 'Upload a reference image above first, then describe the edit...'
      : workspaceMode === 'image-to-text'
      ? referenceImage
        ? 'Ask any question about this image (or leave blank for the selected preset)...'
        : 'Upload an image above to analyze, caption, or extract text (OCR)...'
      : 'Ask anything or drop any file...';

  const sendLabel =
    workspaceMode === 'text-to-image'
      ? 'Generate'
      : workspaceMode === 'image-to-image'
      ? 'Apply Edit'
      : workspaceMode === 'image-to-text'
      ? 'Analyze'
      : 'Send';

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={handleDrop}
      className={`w-full shrink-0 space-y-2.5 rounded-2xl border p-2.5 sm:p-3 shadow-xl shadow-slate-200/50 transition-colors dark:bg-slate-900 dark:shadow-none bg-white ${
        isDraggingOver
          ? 'border-[var(--brand-blue)] ring-2 ring-[var(--brand-blue)]/25'
          : 'border-slate-200 dark:border-slate-800'
      }`}
    >
      <input
        ref={fileInputRef}
        type="file"
        onChange={handleFileSelect}
        className="sr-only"
        aria-label="Choose any file to attach"
      />
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={handleFileSelect}
        className="sr-only"
        aria-label="Choose reference image"
      />

      {requiresImageInput && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/70 p-2.5">
          {referenceImage ? (
            <div className="flex items-center gap-3">
              <img
                src={referenceImage.dataUrl}
                alt="Reference source"
                className="h-14 w-14 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                  <Lock className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>
                    {workspaceMode === 'image-to-image'
                      ? 'Reference Locked — Proportions Preserved'
                      : 'Image Ready for Vision Analysis'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  Source: {referenceImage.naturalWidth}×{referenceImage.naturalHeight} · Output locked to{' '}
                  {referenceImage.targetWidth}×{referenceImage.targetHeight} ({referenceImage.aspectLabel})
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  disabled={isLoading || isPreparingFile}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Swap
                </button>
                <button
                  type="button"
                  onClick={() => onSetReferenceImage(null)}
                  disabled={isLoading}
                  aria-label="Clear reference image"
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              disabled={isLoading || isPreparingFile}
              className="w-full flex items-center justify-center gap-2.5 py-2 px-3 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 hover:border-[var(--brand-blue)] text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[var(--brand-blue)] transition-colors cursor-pointer"
            >
              {isPreparingFile ? (
                <Loader2 className="w-4 h-4 animate-spin text-[var(--brand-blue)]" />
              ) : (
                <Upload className="w-4 h-4 text-[var(--brand-blue)]" />
              )}
              <span>
                {workspaceMode === 'image-to-image'
                  ? 'Upload or Drop Reference Image (aspect ratio automatically locked so edits never distort)'
                  : 'Upload or Drop Image to Extract Text (OCR), Caption, or Ask Questions'}
              </span>
            </button>
          )}
        </div>
      )}

      {workspaceMode === 'text-to-image' && showNegative && (
        <div className="px-1">
          <input
            type="text"
            value={negativePrompt}
            onChange={(e) => setNegativePrompt(e.target.value)}
            placeholder="Negative prompt (what to avoid, e.g., blurry, watermark, extra fingers, distorted text)..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[var(--brand-blue)]"
          />
        </div>
      )}

      <div className="flex items-center gap-2">
        <textarea
          rows={1}
          value={draftText}
          onChange={(event) => onDraftTextChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
              event.preventDefault();
              handleTriggerSend();
            }
          }}
          placeholder={placeholderText}
          className="min-w-0 flex-1 resize-none bg-transparent px-3 py-2.5 text-base text-slate-900 placeholder-slate-400 focus:outline-none dark:text-white md:text-sm"
        />
        <motion.button
          type="button"
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={handleTriggerSend}
          disabled={!canSend}
          style={{ backgroundColor: 'var(--brand-blue)' }}
          className="flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-md transition-colors duration-150 enabled:cursor-pointer disabled:opacity-40 whitespace-nowrap"
        >
          {workspaceMode === 'text-to-image' ? (
            <Wand2 className="h-4 w-4" />
          ) : workspaceMode === 'image-to-image' ? (
            <Layers className="h-4 w-4" />
          ) : workspaceMode === 'image-to-text' ? (
            <ScanText className="h-4 w-4" />
          ) : (
            <Send className="h-4 w-4" />
          )}
          <span className="hidden sm:inline">{sendLabel}</span>
        </motion.button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 pt-0.5">
        {workspaceMode === 'chat' && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={onToggleReasoning}
              disabled={isLoading}
              aria-pressed={reasoningEnabled}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
                reasoningEnabled
                  ? 'bg-[var(--brand-blue)] text-white border-transparent shadow-sm'
                  : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Show step-by-step model reasoning before answering"
            >
              <Brain className="h-3.5 w-3.5 shrink-0" />
              <span>Reasoning</span>
            </button>

            <button
              type="button"
              onClick={onCycleSearchMode}
              disabled={isLoading}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
                searchMode === 'always'
                  ? 'bg-emerald-600 text-white border-transparent shadow-sm'
                  : searchMode === 'off'
                  ? 'bg-slate-50 dark:bg-slate-800/60 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-800 hover:text-slate-600 dark:hover:text-slate-300'
                  : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Cycle live web search mode: Auto, Always On, or Off"
            >
              <Globe className="h-3.5 w-3.5 shrink-0" />
              <span>{searchLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isLoading || isPreparingFile}
              aria-label={attachedFile ? 'Replace attached file' : 'Attach any file'}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer border border-slate-200 dark:border-slate-700 whitespace-nowrap shrink-0"
            >
              {isPreparingFile ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Paperclip className="h-3.5 w-3.5" />}
              <span>{isPreparingFile ? 'Reading...' : 'Attach'}</span>
            </button>
          </div>
        )}

        {workspaceMode === 'text-to-image' && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {(['1:1', '16:9', '9:16', '4:3', '3:4'] as AspectRatioOption[]).map((ratio) => (
              <button
                key={ratio}
                type="button"
                onClick={() => setAspectRatio(ratio)}
                disabled={isLoading}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer border ${
                  aspectRatio === ratio
                    ? 'bg-[var(--brand-blue)] text-white border-transparent shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                }`}
              >
                {ratio}
              </button>
            ))}

            <select
              value={qualityPreset}
              onChange={(e) => setQualityPreset(e.target.value as GenQualityPreset)}
              disabled={isLoading}
              aria-label="Image generation quality"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer focus:outline-none"
            >
              <option value="best">Best Accuracy (28 steps)</option>
              <option value="balanced">Balanced (20 steps)</option>
              <option value="fast">Ultra Fast (4 steps)</option>
            </select>

            <button
              type="button"
              onClick={() => setShowNegative((v) => !v)}
              disabled={isLoading}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer border ${
                showNegative
                  ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900 border-transparent'
                  : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              Negative
            </button>
          </div>
        )}

        {workspaceMode === 'image-to-image' && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">Fidelity:</span>
            {(
              [
                { id: 'strict', label: 'Strict Structure Lock' },
                { id: 'balanced', label: 'Balanced Edit' },
                { id: 'creative', label: 'Creative Restyle' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFidelityPreset(opt.id)}
                disabled={isLoading}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer border ${
                  fidelityPreset === opt.id
                    ? 'bg-[var(--brand-blue)] text-white border-transparent shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {workspaceMode === 'image-to-text' && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { id: 'detailed', label: 'Detailed Vision' },
                { id: 'ocr', label: 'Extract Text (OCR)' },
                { id: 'caption', label: 'Caption' },
                { id: 'prompt_reverse', label: 'Reverse Prompt' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setI2tPreset(opt.id)}
                disabled={isLoading}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer border ${
                  i2tPreset === opt.id
                    ? 'bg-[var(--brand-blue)] text-white border-transparent shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        <span className="text-[11px] text-slate-400 dark:text-slate-500 hidden lg:inline whitespace-nowrap">
          Free forever · No credits required
        </span>
      </div>

      {!isImageStudioMode && (isPreparingFile || attachedFile || attachmentError) && (
        <div className="flex items-center gap-3 px-2 pb-1">
          {isPreparingFile && (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--brand-blue)]" />
              <span>Inspecting file...</span>
            </div>
          )}
          {!isPreparingFile && attachedFile && (
            <>
              {previewThumb ? (
                <img
                  src={previewThumb}
                  alt={attachedFile.fileName}
                  className="h-12 w-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
                />
              ) : (
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  <PreviewKindIcon className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {attachedFile.fileName}
                </div>
                <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {attachedFile.kind.toUpperCase()} · {attachedFile.sizeFormatted}
                  {attachedFile.previewImageUrls.length > 1
                    ? ` · ${attachedFile.previewImageUrls.length} frames`
                    : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAttachedFile(null)}
                aria-label="Remove attached file"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </>
          )}
          {attachmentError && (
            <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
              {attachmentError}
            </p>
          )}
        </div>
      )}

      {isImageStudioMode && attachmentError && (
        <p role="alert" className="px-2 pb-1 text-xs text-rose-600 dark:text-rose-400">
          {attachmentError}
        </p>
      )}
    </div>
  );
});

export const AIAssistantView: React.FC = () => {
  const [workspaceMode, setWorkspaceMode] = useState<AssistantWorkspaceMode>('chat');
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome-1',
      sender: 'ai',
      text: "What's on your mind? Choose Auto or any of 100+ free-forever models, toggle Reasoning to see step-by-step thinking, search the web, or switch modes for Text to Image, Image to Image, and Image to Text.",
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [isLoading, setIsLoading] = useState(false);
  const [activeSteps, setActiveSteps] = useState<ThinkingStep[]>([]);
  const [liveThinking, setLiveThinking] = useState('');
  const [liveReply, setLiveReply] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedStepsMap, setExpandedStepsMap] = useState<Record<string, boolean>>({});
  const [draftText, setDraftText] = useState('');
  const [referenceImage, setReferenceImage] = useState<NormalizedImageInfo | null>(null);

  const [chatModels, setChatModels] = useState<FreeModelInfo[]>(FALLBACK_HUGGINGFACE_MODELS);
  const [imageGenModels, setImageGenModels] = useState<FreeModelInfo[]>(IMAGE_GEN_MODELS);
  const [imageToImageModels, setImageToImageModels] = useState<FreeModelInfo[]>(IMAGE_TO_IMAGE_MODELS);
  const [imageToTextModels, setImageToTextModels] = useState<FreeModelInfo[]>(IMAGE_TO_TEXT_MODELS);

  const [selectedModelByMode, setSelectedModelByMode] = useState<Record<AssistantWorkspaceMode, string>>(() => {
    let savedChat = AUTO_MODEL_ID;
    try {
      savedChat = localStorage.getItem('frosthub_ai_model') || AUTO_MODEL_ID;
    } catch {}
    return {
      chat: savedChat,
      'text-to-image': AUTO_MODEL_ID,
      'image-to-image': AUTO_MODEL_ID,
      'image-to-text': AUTO_MODEL_ID,
    };
  });

  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [modelSearch, setModelSearch] = useState('');
  const [modelFilter, setModelFilter] = useState<'all' | 'reasoning' | 'vision' | 'verified'>('all');

  const [reasoningEnabled, setReasoningEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('frosthub_ai_reasoning') === 'true';
    } catch {
      return false;
    }
  });
  const [searchMode, setSearchMode] = useState<SearchMode>('auto');

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const assistantScrollRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef<number>(0);
  const modelDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/ai/models')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.success) {
          if (Array.isArray(data.models) && data.models.length > 0) setChatModels(data.models);
          if (Array.isArray(data.imageGenModels) && data.imageGenModels.length > 0) setImageGenModels(data.imageGenModels);
          if (Array.isArray(data.imageToImageModels) && data.imageToImageModels.length > 0) {
            setImageToImageModels(data.imageToImageModels);
          }
          if (Array.isArray(data.imageToTextModels) && data.imageToTextModels.length > 0) {
            setImageToTextModels(data.imageToTextModels);
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (modelDropdownRef.current && !modelDropdownRef.current.contains(event.target as Node)) {
        setModelPickerOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setModelPickerOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const activeModeModels = useMemo(() => {
    if (workspaceMode === 'text-to-image') return imageGenModels;
    if (workspaceMode === 'image-to-image') return imageToImageModels;
    if (workspaceMode === 'image-to-text') return imageToTextModels;
    return getModelsForTask('chat', chatModels);
  }, [workspaceMode, chatModels, imageGenModels, imageToImageModels, imageToTextModels]);

  const selectedModel = selectedModelByMode[workspaceMode] || AUTO_MODEL_ID;

  const handleSelectModel = (modelId: string) => {
    setSelectedModelByMode((prev) => ({ ...prev, [workspaceMode]: modelId }));
    setModelPickerOpen(false);
    if (workspaceMode === 'chat') {
      try {
        localStorage.setItem('frosthub_ai_model', modelId);
      } catch {}
    }
  };

  const handleSwitchMode = (nextMode: AssistantWorkspaceMode) => {
    setWorkspaceMode(nextMode);
    setModelPickerOpen(false);
    setModelSearch('');
    setModelFilter('all');
  };

  const handleUseImageForEdit = React.useCallback(async (dataUrl: string) => {
    try {
      const normalized = await normalizeImageForHuggingFace(dataUrl);
      setReferenceImage(normalized);
      setWorkspaceMode('image-to-image');
      setModelPickerOpen(false);
    } catch {}
  }, []);

  const handleUseImageForDescribe = React.useCallback(async (dataUrl: string) => {
    try {
      const normalized = await normalizeImageForHuggingFace(dataUrl);
      setReferenceImage(normalized);
      setWorkspaceMode('image-to-text');
      setModelPickerOpen(false);
    } catch {}
  }, []);

  const handleToggleReasoning = () => {
    setReasoningEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('frosthub_ai_reasoning', String(next));
      } catch {}
      return next;
    });
  };

  const handleCycleSearchMode = () => {
    setSearchMode((prev) => (prev === 'auto' ? 'always' : prev === 'always' ? 'off' : 'auto'));
  };

  const selectedModelInfo = useMemo(
    () => activeModeModels.find((m) => m.id === selectedModel) || activeModeModels[0] || FALLBACK_HUGGINGFACE_MODELS[0],
    [activeModeModels, selectedModel]
  );

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    return activeModeModels.filter((m) => {
      if (m.id === AUTO_MODEL_ID) return !q;
      if (workspaceMode === 'chat') {
        if (modelFilter === 'reasoning' && !m.reasoning) return false;
        if (modelFilter === 'vision' && !m.vision) return false;
        if (modelFilter === 'verified' && !m.verifiedSpace) return false;
      }
      if (!q) return true;
      return (
        m.id.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.owned_by.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q)
      );
    });
  }, [activeModeModels, workspaceMode, modelSearch, modelFilter]);

  const scrollToBottom = () => {
    const container = assistantScrollRef.current;
    if (!container) return;
    const threshold = 220;
    const isNearBottom = container.scrollHeight - container.scrollTop <= container.clientHeight + threshold;
    const lastMsg = messages[messages.length - 1];
    const isFromMe = lastMsg?.sender === 'user';
    if (isNearBottom || isFromMe || isLoading) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading, activeSteps, liveThinking, liveReply]);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const handleNewSession = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    requestIdRef.current += 1;
    setIsLoading(false);
    setActiveSteps([]);
    setLiveThinking('');
    setLiveReply('');
    setMessages([
      {
        id: 'welcome-1',
        sender: 'ai',
        text: "What's on your mind? Choose Auto or any of 100+ free-forever models, toggle Reasoning to see step-by-step thinking, search the web, or switch modes for Text to Image, Image to Image, and Image to Text.",
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  };

  const callDirectFallback = async (
    promptText: string,
    msgHistory: any[],
    signal?: AbortSignal
  ): Promise<{ reply: string; thinking?: string; modelUsed?: string; sources: MessageSource[]; steps: ThinkingStep[] }> => {
    if (signal?.aborted) return { reply: '', sources: [], steps: [] };
    const res = await runHuggingFaceAssistantEdge({
      prompt: promptText,
      history: msgHistory,
      model: selectedModel,
      searchMode,
      reasoning: reasoningEnabled,
      onThinking: (t) => setLiveThinking(t),
      onToken: (tok) => setLiveReply(tok),
    });
    if (signal?.aborted) return { reply: '', sources: [], steps: [] };
    if (res.reply) {
      return {
        reply: res.reply,
        thinking: res.thinking,
        modelUsed: res.modelUsed,
        sources: res.sources,
        steps: res.steps,
      };
    }
    throw new Error(res.errorDetail || 'Free AI models are temporarily busy.');
  };

  const toggleStepExpansion = React.useCallback((msgId: string) => {
    setExpandedStepsMap((prev) => ({ ...prev, [msgId]: !prev[msgId] }));
  }, []);

  const handleSend = async (promptText?: string, options: PromptOptions = {}) => {
    const textToSend = promptText?.trim();
    if (!textToSend || isLoading) return;
    if (abortControllerRef.current) abortControllerRef.current.abort();
    const abortController = new AbortController();
    abortControllerRef.current = abortController;
    const currentRequestId = ++requestIdRef.current;

    const nowTime = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    // =========================================================================
    // 1. IMAGE AI: TEXT-TO-IMAGE & STRUCTURE-LOCKED IMAGE-TO-IMAGE
    // =========================================================================
    if (workspaceMode === 'text-to-image' || workspaceMode === 'image-to-image') {
      const isEdit = workspaceMode === 'image-to-image';
      const refImg = options.referenceImage || referenceImage;

      if (isEdit && !refImg) return;

      const dims =
        isEdit && refImg
          ? { width: refImg.targetWidth, height: refImg.targetHeight }
          : getDimensionsForAspectRatio(options.aspectRatio || '1:1', options.qualityPreset || 'best');

      const steps =
        options.qualityPreset === 'fast'
          ? 4
          : options.qualityPreset === 'balanced'
          ? 20
          : isEdit
          ? 28
          : 28;

      const guidanceScale = isEdit
        ? options.fidelityPreset === 'creative'
          ? 4.2
          : options.fidelityPreset === 'balanced'
          ? 2.8
          : 2.3
        : 3.5;

      const userMsg: Message = {
        id: Date.now().toString(),
        sender: 'user',
        text: isEdit ? `[Image Edit] ${textToSend}` : `[Generate Image] ${textToSend}`,
        imageUrl: isEdit && refImg ? refImg.dataUrl : undefined,
        imageMeta: isEdit && refImg ? `Locked ${refImg.targetWidth}×${refImg.targetHeight} (${refImg.aspectLabel})` : `${dims.width}×${dims.height}`,
        timestamp: nowTime(),
      };

      setMessages((prev) => [...prev, userMsg]);
      setIsLoading(true);
      setLiveThinking('');
      setLiveReply('');
      setActiveSteps([
        {
          id: 'hf-image-run',
          title: isEdit ? 'Uploading Reference & Preserving Geometry' : 'Generating High-Accuracy Image',
          detail: isEdit
            ? `Running ${selectedModelInfo.name} at exact locked ${dims.width}×${dims.height} (${refImg?.aspectLabel})...`
            : `Synthesizing ${dims.width}×${dims.height} render with ${selectedModelInfo.name}...`,
          icon: 'sparkles',
          timestamp: Date.now(),
        },
      ]);

      try {
        const result = await generateOrEditImageClient(
          {
            mode: isEdit ? 'image-to-image' : 'text-to-image',
            prompt: textToSend,
            negativePrompt: options.negativePrompt || undefined,
            model: selectedModel,
            width: dims.width,
            height: dims.height,
            steps,
            guidanceScale,
            sourceImageDataUrl: isEdit && refImg ? refImg.dataUrl : undefined,
          },
          abortController.signal
        );

        if (abortController.signal.aborted || currentRequestId !== requestIdRef.current) return;

        if (!result.success || !result.imageDataUrl) {
          throw new Error(result.error || 'Image generation failed. Please try again.');
        }

        const aiMsg: Message = {
          id: (Date.now() + 1).toString(),
          sender: 'ai',
          text: isEdit
            ? `Edited with source proportions preserved: **${textToSend}**`
            : `Generated image for: **${textToSend}**`,
          imageUrl: result.imageDataUrl,
          imageMeta: `${result.width || dims.width}×${result.height || dims.height}`,
          modelUsed: result.modelUsed || selectedModelInfo.name,
          timestamp: nowTime(),
        };
        setMessages((prev) => [...prev, aiMsg]);
      } catch (err: any) {
        if (err?.name !== 'AbortError' && currentRequestId === requestIdRef.current) {
          setMessages((prev) => [
            ...prev,
            {
              id: (Date.now() + 1).toString(),
              sender: 'ai',
              text: err?.message || 'Image request failed. Please retry.',
              timestamp: nowTime(),
            },
          ]);
        }
      } finally {
        if (currentRequestId === requestIdRef.current) {
          setIsLoading(false);
          setActiveSteps([]);
        }
      }
      return;
    }

    // =========================================================================
    // 2. IMAGE-TO-TEXT: VISION Q&A, OCR & DENSE CAPTIONING
    // =========================================================================
    if (workspaceMode === 'image-to-text') {
      const refImg = options.referenceImage || referenceImage;
      if (!refImg) return;

      const userMsg: Message = {
        id: Date.now().toString(),
        sender: 'user',
        text: `[Image to Text] ${textToSend}`,
        imageUrl: refImg.dataUrl,
        imageMeta: `${refImg.naturalWidth}×${refImg.naturalHeight}`,
        timestamp: nowTime(),
      };

      setMessages((prev) => [...prev, userMsg]);
      setIsLoading(true);
      setLiveThinking('');
      setLiveReply('');
      setActiveSteps([
        {
          id: 'hf-vision-run',
          title: 'Inspecting Image Pixels',
          detail: `Running ${selectedModelInfo.name} vision analysis on ${refImg.naturalWidth}×${refImg.naturalHeight} image...`,
          icon: 'sparkles',
          timestamp: Date.now(),
        },
      ]);

      try {
        const result = await describeImageClient(
          {
            imageDataUrl: refImg.dataUrl,
            prompt: textToSend,
            taskHint: options.i2tPreset || 'detailed',
            model: selectedModel,
          },
          abortController.signal
        );

        if (abortController.signal.aborted || currentRequestId !== requestIdRef.current) return;

        if (!result.success || !result.text) {
          throw new Error(result.error || 'Could not analyze image.');
        }

        const aiMsg: Message = {
          id: (Date.now() + 1).toString(),
          sender: 'ai',
          text: result.text,
          modelUsed: result.modelUsed || selectedModelInfo.name,
          timestamp: nowTime(),
        };
        setMessages((prev) => [...prev, aiMsg]);
      } catch (err: any) {
        if (err?.name !== 'AbortError' && currentRequestId === requestIdRef.current) {
          setMessages((prev) => [
            ...prev,
            {
              id: (Date.now() + 1).toString(),
              sender: 'ai',
              text: err?.message || 'Image-to-text analysis failed. Please try again.',
              timestamp: nowTime(),
            },
          ]);
        }
      } finally {
        if (currentRequestId === requestIdRef.current) {
          setIsLoading(false);
          setActiveSteps([]);
        }
      }
      return;
    }

    // =========================================================================
    // 3. CHAT MODE (Existing Text / File / Reasoning / Search Workflow)
    // =========================================================================
    const attached = options.attachedFile;
    const userMsg: Message = {
      id: Date.now().toString(),
      sender: 'user',
      text: textToSend,
      imageUrl: attached?.previewImageUrls?.[0],
      attachment: attached
        ? {
            fileName: attached.fileName,
            sizeFormatted: attached.sizeFormatted,
            kind: attached.kind,
            previewUrl: attached.previewImageUrls?.[0],
          }
        : undefined,
      timestamp: nowTime(),
    };

    const history = messages
      .filter((m) => m.id !== 'welcome-1')
      .map((m) => ({
        role: m.sender === 'user' ? 'user' : 'assistant',
        text: m.text,
      }));

    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);
    setActiveSteps([]);
    setLiveThinking('');
    setLiveReply('');

    if (attached) {
      setActiveSteps([
        {
          id: 'inspect-file',
          title: `Inspecting ${attached.fileName}`,
          detail: `Analyzing ${attached.sizeFormatted} ${attached.kind} with free AI models...`,
          icon: 'sparkles',
          timestamp: Date.now(),
        },
      ]);

      try {
        const payload = {
          prompt: textToSend,
          fileName: attached.fileName,
          mimeType: attached.mimeType,
          sizeBytes: attached.sizeBytes,
          sizeFormatted: attached.sizeFormatted,
          kind: attached.kind,
          previewImageUrls: attached.previewImageUrls,
          fileDataUrl: attached.fileDataUrl,
          extractedText: attached.extractedText,
          binarySummary: attached.binarySummary,
          history,
          model: selectedModel,
          reasoning: reasoningEnabled,
        };

        let replyText = '';
        let thinkingText = '';
        let modelUsed = '';
        let backendError = '';

        try {
          const response = await fetch('/api/ai/assistant/vision', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: abortController.signal,
          });
          const data = await response.json().catch(() => ({}));
          if (response.ok && data?.success && data?.reply) {
            replyText = String(data.reply);
            thinkingText = data.thinking ? String(data.thinking) : '';
            modelUsed = data.modelUsed ? String(data.modelUsed) : '';
          } else if (data?.error) {
            backendError = String(data.error);
          }
        } catch (err: any) {
          if (err?.name === 'AbortError' || abortController.signal.aborted) return;
          backendError = err?.message || 'File analysis request failed.';
        }

        if (!replyText && !abortController.signal.aborted) {
          const directResult = await runOpenRouterFileAnalysis({ payload });
          if (directResult.reply) {
            replyText = directResult.reply;
            thinkingText = directResult.thinking || '';
            modelUsed = directResult.modelUsed || '';
          } else if (directResult.errorDetail) {
            backendError = directResult.errorDetail;
          }
        }

        if (abortController.signal.aborted || currentRequestId !== requestIdRef.current) return;

        if (!replyText) {
          throw new Error(backendError || 'Free AI could not analyze this file. Please try again.');
        }

        const msgId = (Date.now() + 1).toString();
        setMessages((prev) => [
          ...prev,
          {
            id: msgId,
            sender: 'ai',
            text: replyText,
            thinking: thinkingText || undefined,
            modelUsed: modelUsed || undefined,
            timestamp: nowTime(),
          },
        ]);
        if (thinkingText) {
          setExpandedStepsMap((prev) => ({ ...prev, [msgId]: true }));
        }
      } catch (error: any) {
        if (error?.name !== 'AbortError' && currentRequestId === requestIdRef.current) {
          setMessages((prev) => [
            ...prev,
            {
              id: (Date.now() + 1).toString(),
              sender: 'ai',
              text: error?.message || 'File analysis failed. Please try again.',
              timestamp: nowTime(),
            },
          ]);
        }
      } finally {
        if (currentRequestId === requestIdRef.current) {
          setIsLoading(false);
          setActiveSteps([]);
          setLiveThinking('');
          setLiveReply('');
        }
      }
      return;
    }

    let replyText = '';
    let thinkingText = '';
    let modelUsed = '';
    let serverError = '';
    let messageSources: MessageSource[] = [];
    let completedSteps: ThinkingStep[] = [];

    try {
      const res = await fetch('/api/ai/assistant/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: textToSend,
          history,
          model: selectedModel,
          searchMode,
          reasoning: reasoningEnabled,
        }),
        signal: abortController.signal,
      });
      if (abortController.signal.aborted || currentRequestId !== requestIdRef.current) return;
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (res.ok && res.body && contentType.includes('text/event-stream')) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (abortController.signal.aborted || currentRequestId !== requestIdRef.current) {
            reader.cancel();
            return;
          }
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n\n');
          buffer = lines.pop() || '';
          for (const line of lines) {
            const trimmed = line.trim();
            if (trimmed.startsWith('data:')) {
              try {
                const event = JSON.parse(trimmed.slice(5).trim());
                if (event.type === 'step') {
                  const newStep: ThinkingStep = {
                    id: event.id || Date.now().toString(),
                    title: event.title || 'Processing',
                    detail: event.detail || '',
                    icon: event.icon || 'sparkles',
                    timestamp: event.timestamp || Date.now(),
                    query: event.query,
                    sources: event.sources,
                    isRealThinking: Boolean(event.isRealThinking),
                  };
                  completedSteps = [
                    ...completedSteps.filter((s) => s.id !== newStep.id),
                    newStep,
                  ];
                  setActiveSteps((prev) => [...prev.filter((s) => s.id !== newStep.id), newStep]);
                } else if (event.type === 'thinking' && typeof event.text === 'string') {
                  thinkingText = event.text;
                  setLiveThinking(event.text);
                } else if (event.type === 'token' && typeof event.text === 'string') {
                  setLiveReply(event.text);
                } else if (event.type === 'done') {
                  replyText = event.reply || '';
                  if (event.thinking) thinkingText = String(event.thinking);
                  if (event.modelUsed) modelUsed = String(event.modelUsed);
                  messageSources = event.sources || [];
                  if (event.steps && Array.isArray(event.steps)) {
                    completedSteps = event.steps;
                  }
                } else if (event.type === 'error' && event.error) {
                  serverError = String(event.error);
                }
              } catch {}
            }
          }
        }
      }
    } catch (streamErr: any) {
      if (streamErr?.name === 'AbortError' || abortController.signal.aborted || currentRequestId !== requestIdRef.current) return;
    }

    if (abortController.signal.aborted || currentRequestId !== requestIdRef.current) return;

    if (!replyText) {
      try {
        const standardRes = await fetch('/api/ai/assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: textToSend,
            history,
            model: selectedModel,
            searchMode,
            reasoning: reasoningEnabled,
          }),
          signal: abortController.signal,
        });
        const standardCt = (standardRes.headers.get('content-type') || '').toLowerCase();
        if (standardCt.includes('application/json')) {
          const data = await standardRes.json();
          if (standardRes.ok && data.success && data.reply) {
            replyText = data.reply;
            if (data.thinking) thinkingText = String(data.thinking);
            if (data.modelUsed) modelUsed = String(data.modelUsed);
            messageSources = data.sources || [];
            completedSteps = data.steps || completedSteps;
          } else if (data?.error) {
            serverError = String(data.error);
          }
        }
      } catch (jsonErr: any) {
        if (jsonErr?.name === 'AbortError' || abortController.signal.aborted || currentRequestId !== requestIdRef.current) return;
      }
    }

    if (!replyText) {
      try {
        const fallback = await callDirectFallback(textToSend, history, abortController.signal);
        replyText = fallback.reply;
        if (fallback.thinking) thinkingText = fallback.thinking;
        if (fallback.modelUsed) modelUsed = fallback.modelUsed;
        messageSources = fallback.sources;
        completedSteps = fallback.steps;
      } catch (clientErr: any) {
        if (clientErr?.name === 'AbortError' || abortController.signal.aborted || currentRequestId !== requestIdRef.current) return;
      }
    }

    if (abortController.signal.aborted || currentRequestId !== requestIdRef.current) return;

    if (!replyText) {
      const errorMsg: Message = {
        id: (Date.now() + 1).toString(),
        sender: 'ai',
        text: serverError || "I'm currently unable to retrieve a response.",
        timestamp: nowTime(),
      };
      setMessages((prev) => [...prev, errorMsg]);
      setIsLoading(false);
      setActiveSteps([]);
      setLiveThinking('');
      setLiveReply('');
      return;
    }

    const aiMsgId = (Date.now() + 1).toString();
    const cleaned = replyText.trim();
    const aiMsg: Message = {
      id: aiMsgId,
      sender: 'ai',
      text: cleaned,
      thinking: thinkingText.trim() || undefined,
      modelUsed: modelUsed || undefined,
      timestamp: nowTime(),
      sources: messageSources.length > 0 ? messageSources : undefined,
      steps: completedSteps.length > 0 ? completedSteps : undefined,
    };
    setMessages((prev) => [...prev, aiMsg]);
    if (thinkingText.trim()) {
      setExpandedStepsMap((prev) => ({ ...prev, [aiMsgId]: true }));
    }
    setIsLoading(false);
    setActiveSteps([]);
    setLiveThinking('');
    setLiveReply('');
  };

  const handleCopy = React.useCallback((id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }, []);

  const latestStep = activeSteps.filter((s) => !s.isRealThinking).slice(-1)[0];

  return (
    <div className="w-full h-full flex-1 min-h-0 px-3 sm:px-8 py-2.5 sm:py-4 flex flex-col font-sans overflow-hidden">
      <div className="mb-2.5 sm:mb-4 flex flex-wrap items-center justify-between gap-2 sm:gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {/* Workspace Mode Switcher */}
          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/90 dark:bg-slate-900 p-1">
            {(
              [
                { id: 'chat', label: 'Chat', icon: MessageSquare },
                { id: 'text-to-image', label: 'Text to Image', icon: Wand2 },
                { id: 'image-to-image', label: 'Image to Image', icon: Layers },
                { id: 'image-to-text', label: 'Image to Text', icon: ScanText },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = workspaceMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSwitchMode(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-[var(--brand-blue)] shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Model Picker */}
          <div className="relative min-w-0" ref={modelDropdownRef}>
            <button
              type="button"
              onClick={() => setModelPickerOpen((o) => !o)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer max-w-[220px] sm:max-w-[300px]"
              title="Choose a free-forever AI model or Auto"
            >
              <Cpu className="w-4 h-4 text-[var(--brand-blue)] shrink-0" />
              <span className="truncate">{selectedModelInfo.name}</span>
              <span className="text-[11px] font-normal text-slate-400 dark:text-slate-500 hidden md:inline whitespace-nowrap shrink-0">
                · {activeModeModels.length} free
              </span>
              <ChevronDown className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${modelPickerOpen ? 'rotate-180' : ''}`} />
            </button>

            {modelPickerOpen && (
              <div className="absolute left-0 mt-2 w-[310px] sm:w-[400px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl z-50 overflow-hidden">
                <div className="p-3 border-b border-slate-100 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {workspaceMode === 'text-to-image'
                        ? `Text to Image Models (${activeModeModels.length})`
                        : workspaceMode === 'image-to-image'
                        ? `Image to Image Models (${activeModeModels.length})`
                        : workspaceMode === 'image-to-text'
                        ? `Image to Text Models (${activeModeModels.length})`
                        : `Free-Forever Models (${activeModeModels.length})`}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      No credits required
                    </span>
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={modelSearch}
                      onChange={(e) => setModelSearch(e.target.value)}
                      placeholder="Search free models..."
                      autoFocus
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[var(--brand-blue)]"
                    />
                  </div>

                  {workspaceMode === 'chat' && (
                    <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
                      {(['all', 'verified', 'reasoning', 'vision'] as const).map((tab) => (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setModelFilter(tab)}
                          className={`flex-1 py-1 px-2 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            modelFilter === tab
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                          }`}
                        >
                          {tab === 'all' ? 'All' : tab === 'verified' ? 'Direct HF' : tab === 'reasoning' ? 'Reasoning' : 'Vision'}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="max-h-72 overflow-y-auto custom-scrollbar divide-y divide-slate-100 dark:divide-slate-800/60">
                  {filteredModels.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                      No matching models found.
                    </div>
                  ) : (
                    filteredModels.map((m) => {
                      const isSelected = m.id === selectedModel;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => handleSelectModel(m.id)}
                          className={`w-full text-left px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                            isSelected ? 'bg-slate-50 dark:bg-slate-800/80' : ''
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {m.name}
                              </span>
                              {m.accuracyRank && (
                                <span className="text-[10px] font-semibold text-[var(--brand-blue)] shrink-0">
                                  · {m.accuracyRank}
                                </span>
                              )}
                              {isSelected && <Check className="w-3.5 h-3.5 text-[var(--brand-blue)] shrink-0 ml-auto" />}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {m.owned_by} · {m.description}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <motion.button
          type="button"
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={handleNewSession}
          style={{ backgroundColor: 'var(--brand-blue)' }}
          className="px-3.5 py-2 sm:px-4 sm:py-2 rounded-xl text-white hover:opacity-95 transition-all cursor-pointer text-xs font-bold flex items-center gap-2 shadow-lg glow-subtle-blue shrink-0 whitespace-nowrap"
          title="Reset conversation"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">New Session</span>
        </motion.button>
      </div>

      <div
        ref={assistantScrollRef}
        className="flex-1 min-h-0 overflow-y-auto space-y-4 sm:space-y-6 pr-1 sm:pr-2 custom-scrollbar pb-4 sm:pb-6 w-full"
      >
        <AnimatePresence initial={false}>
          {messages.map((msg, idx) => (
            <AIMessageBubble
              key={msg.id}
              msg={msg}
              idx={idx}
              isCopied={copiedId === msg.id}
              isStepExpanded={Boolean(expandedStepsMap[msg.id])}
              onCopy={handleCopy}
              onToggleStep={toggleStepExpansion}
              onUseImageForEdit={handleUseImageForEdit}
              onUseImageForDescribe={handleUseImageForDescribe}
            />
          ))}
        </AnimatePresence>

        {isLoading && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex gap-3 w-full will-change-transform"
          >
            <div
              style={{ backgroundColor: 'var(--brand-blue)' }}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-lg glow-subtle-blue"
            >
              <Bot className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl rounded-tl-sm p-4 shadow-md max-w-[92%] sm:max-w-[78%] space-y-3">
              {latestStep ? (
                <div className="flex items-start gap-3">
                  <div
                    style={{ backgroundColor: 'color-mix(in srgb, var(--brand-blue) 15%, transparent)' }}
                    className="w-8 h-8 rounded-xl text-[var(--brand-blue)] flex items-center justify-center shrink-0 mt-0.5"
                  >
                    {latestStep.icon === 'search' ? (
                      <Search className="w-4 h-4 animate-spin" />
                    ) : latestStep.icon === 'globe' ? (
                      <Globe className="w-4 h-4" />
                    ) : (
                      <Sparkles className="w-4 h-4 animate-spin" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-100">{latestStep.title}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-words">{latestStep.detail}</div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--brand-blue)]" />
                  <span>Connecting to free model...</span>
                </div>
              )}

              {liveThinking && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/70 p-3 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--brand-blue)]">
                    <Brain className="w-3.5 h-3.5 shrink-0" />
                    <span>Thinking live</span>
                  </div>
                  <div className="whitespace-pre-wrap text-xs leading-relaxed text-slate-600 dark:text-slate-300 max-h-48 overflow-y-auto custom-scrollbar">
                    {liveThinking}
                  </div>
                </div>
              )}

              {liveReply && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 prose prose-sm dark:prose-invert max-w-none text-slate-800 dark:text-slate-100">
                  <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                    {preprocessLaTeX(liveReply)}
                  </ReactMarkdown>
                </div>
              )}
            </div>
          </motion.div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {messages.length <= 2 && !isLoading && workspaceMode === 'chat' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 mb-2.5 sm:mb-3 shrink-0 w-full">
          {QUICK_CHAT_PROMPTS.map((qp, idx) => {
            const Icon = qp.icon;
            return (
              <motion.button
                key={idx}
                variants={slideInVariants}
                whileHover={{ scale: 1.02, y: -2 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => handleSend(qp.prompt)}
                className="p-2.5 sm:p-3.5 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-100 dark:border-slate-800 rounded-2xl text-left transition-colors duration-150 cursor-pointer group shadow-sm flex flex-col justify-between will-change-transform"
              >
                <Icon style={{ color: 'var(--brand-blue)' }} className="w-4 h-4 mb-1 group-hover:scale-110 transition-transform" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block truncate">{qp.label}</span>
              </motion.button>
            );
          })}
        </div>
      )}

      {messages.length <= 2 && !isLoading && workspaceMode === 'text-to-image' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 mb-2.5 sm:mb-3 shrink-0 w-full">
          {QUICK_IMAGE_PROMPTS.map((qp, idx) => {
            const Icon = qp.icon;
            return (
              <motion.button
                key={idx}
                variants={slideInVariants}
                whileHover={{ scale: 1.02, y: -2 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => setDraftText(qp.prompt)}
                className="p-2.5 sm:p-3 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-100 dark:border-slate-800 rounded-2xl text-left transition-colors duration-150 cursor-pointer group shadow-sm flex flex-col justify-between will-change-transform"
              >
                <Icon style={{ color: 'var(--brand-blue)' }} className="w-4 h-4 mb-1 group-hover:scale-110 transition-transform" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block truncate">{qp.label}</span>
              </motion.button>
            );
          })}
        </div>
      )}

      {!isLoading && workspaceMode === 'image-to-image' && referenceImage && (
        <div className="flex flex-wrap items-center gap-1.5 mb-2 shrink-0">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">Quick Edit Prompts:</span>
          {QUICK_IMG2IMG_EXAMPLES.map((ex, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setDraftText(ex.prompt)}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:border-[var(--brand-blue)] transition-colors cursor-pointer"
            >
              {ex.label}
            </button>
          ))}
        </div>
      )}

      <AIInputBox
        workspaceMode={workspaceMode}
        onSend={handleSend}
        isLoading={isLoading}
        reasoningEnabled={reasoningEnabled}
        onToggleReasoning={handleToggleReasoning}
        searchMode={searchMode}
        onCycleSearchMode={handleCycleSearchMode}
        referenceImage={referenceImage}
        onSetReferenceImage={setReferenceImage}
        draftText={draftText}
        onDraftTextChange={setDraftText}
      />
    </div>
  );
};
