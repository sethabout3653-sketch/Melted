import JSZip from 'jszip';
import {
  SYSTEM_FOLDER_IDS,
  exportBlobToDevice,
  saveBlobToExplorer,
  updateTextFile,
  type OSFileEntry,
} from '../services/osFileSystem';

export interface GeneratedAssistantFile {
  id: string;
  name: string;
  mimeType: string;
  content: string;
  size: number;
  targetName?: string;
}

export interface GeneratedAssistantZip {
  id: string;
  name: string;
  files: GeneratedAssistantFile[];
  totalSize: number;
}

export interface ParsedAssistantArtifacts {
  displayContent: string;
  files: GeneratedAssistantFile[];
  zips: GeneratedAssistantZip[];
  isBuildingInStream: boolean;
}

export function guessMimeTypeFromFilename(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'text/html';
  if (lower.endsWith('.css')) return 'text/css';
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'text/javascript';
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'text/plain';
  if (lower.endsWith('.jsx')) return 'text/plain';
  if (lower.endsWith('.json')) return 'application/json';
  if (lower.endsWith('.md')) return 'text/markdown';
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.xml')) return 'application/xml';
  if (lower.endsWith('.py')) return 'text/x-python';
  if (lower.endsWith('.txt') || lower.endsWith('.log')) return 'text/plain';
  if (lower.endsWith('.zip')) return 'application/zip';
  return 'text/plain';
}

function parseAttributes(rawAttrs: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([a-zA-Z_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null;
  while ((match = attrRe.exec(rawAttrs)) !== null) {
    attrs[match[1].toLowerCase()] = (match[2] ?? match[3] ?? '').trim();
  }
  return attrs;
}

function cleanFileContent(raw: string): string {
  let text = raw.replace(/^\r?\n/, '').replace(/\r?\n$/, '');
  // Unwrap accidental outer markdown fence if model wrapped content inside <frosted_file>
  const fenceMatch = text.match(/^```[a-zA-Z0-9_-]*\r?\n([\s\S]*?)\r?\n```$/);
  if (fenceMatch) {
    text = fenceMatch[1];
  }
  return text;
}

export function isHtmlFilename(name: string, mimeType?: string): boolean {
  const lower = (name || '').toLowerCase();
  const mime = (mimeType || '').toLowerCase();
  return lower.endsWith('.html') || lower.endsWith('.htm') || mime.includes('text/html');
}

export function parseAssistantFileArtifacts(
  rawMarkdown: string,
  userPromptHint?: string
): ParsedAssistantArtifacts {
  if (!rawMarkdown) {
    return { displayContent: '', files: [], zips: [], isBuildingInStream: false };
  }

  let working = rawMarkdown;
  const zips: GeneratedAssistantZip[] = [];
  const files: GeneratedAssistantFile[] = [];

  const fileTagRe = /<frosted_file\b([^>]*)>([\s\S]*?)<\/frosted_file>/gi;
  const zipTagRe = /<frosted_zip\b([^>]*)>([\s\S]*?)<\/frosted_zip>/gi;

  // 1. Extract complete <frosted_zip>...</frosted_zip> bundles first
  working = working.replace(zipTagRe, (_full, rawAttrs: string, inner: string) => {
    const attrs = parseAttributes(rawAttrs || '');
    let zipName = attrs.name || 'frosted-bundle.zip';
    if (!zipName.toLowerCase().endsWith('.zip')) zipName += '.zip';

    const innerFiles: GeneratedAssistantFile[] = [];
    inner.replace(fileTagRe, (_fFull, fAttrsRaw: string, fBody: string) => {
      const fAttrs = parseAttributes(fAttrsRaw || '');
      const fileName = fAttrs.name || `file-${innerFiles.length + 1}.txt`;
      const content = cleanFileContent(fBody);
      const mimeType = fAttrs.mime || guessMimeTypeFromFilename(fileName);
      innerFiles.push({
        id: `file-${zips.length}-${innerFiles.length}-${Date.now()}`,
        name: fileName,
        mimeType,
        content,
        size: new Blob([content]).size,
        targetName: fAttrs.target || undefined,
      });
      return '';
    });

    if (innerFiles.length > 0) {
      zips.push({
        id: `zip-${zips.length}-${Date.now()}`,
        name: zipName,
        files: innerFiles,
        totalSize: innerFiles.reduce((acc, f) => acc + f.size, 0),
      });
    }
    return '';
  });

  // 2. Extract standalone <frosted_file>...</frosted_file> items
  working = working.replace(fileTagRe, (_full, rawAttrs: string, body: string) => {
    const attrs = parseAttributes(rawAttrs || '');
    const fileName = attrs.name || `generated-${files.length + 1}.txt`;
    const content = cleanFileContent(body);
    const mimeType = attrs.mime || guessMimeTypeFromFilename(fileName);
    files.push({
      id: `file-standalone-${files.length}-${Date.now()}`,
      name: fileName,
      mimeType,
      content,
      size: new Blob([content]).size,
      targetName: attrs.target || undefined,
    });
    return '';
  });

  // 3. Check for incomplete trailing streaming tag so raw XML doesn't flash in UI
  let isBuildingInStream = false;
  const incompleteZipIdx = working.search(/<frosted_zip\b/i);
  const incompleteFileIdx = working.search(/<frosted_file\b/i);
  const cutIndexes = [incompleteZipIdx, incompleteFileIdx].filter((i) => i !== -1);
  if (cutIndexes.length > 0) {
    isBuildingInStream = true;
    const minCut = Math.min(...cutIndexes);
    working = working.slice(0, minCut);
  }

  // 4. Smart fallback: if user asked to create an HTML builder, downloadable file, edit a file, or build a ZIP,
  //    and the model responded with fenced code blocks instead of <frosted_file>, extract them cleanly.
  if (
    !isBuildingInStream &&
    files.length === 0 &&
    zips.length === 0 &&
    userPromptHint &&
    /\b(zip|html|builder|download|export|create\s+a?\s*file|make\s+a?\s*file|edit\b|modify\b|rewrite\b)\b|\[Attached file:/i.test(
      userPromptHint
    )
  ) {
    const attachedNameMatch = userPromptHint.match(/\[Attached file:\s*([^\s(\]]+)/i);
    const attachedName = attachedNameMatch?.[1];
    const fenceRe = /```([a-zA-Z0-9_.-]*)\r?\n([\s\S]*?)```/g;
    let m: RegExpExecArray | null;
    const extracted: GeneratedAssistantFile[] = [];

    while ((m = fenceRe.exec(rawMarkdown)) !== null) {
      const lang = (m[1] || '').toLowerCase().trim();
      const body = m[2].trim();
      if (!body || body.length < 20) continue;
      let fname = '';
      if (attachedName && extracted.length === 0) {
        fname = attachedName;
      } else if (lang === 'html' || /<!doctype html>|<html[\s>]/i.test(body)) {
        fname = extracted.some((x) => x.name === 'index.html')
          ? `page-${extracted.length + 1}.html`
          : 'index.html';
      } else if (lang === 'css') {
        fname = 'styles.css';
      } else if (lang === 'js' || lang === 'javascript') {
        fname = 'script.js';
      } else if (lang === 'ts' || lang === 'typescript') {
        fname = 'index.ts';
      } else if (lang === 'json') {
        fname = 'data.json';
      } else if (lang === 'py' || lang === 'python') {
        fname = 'main.py';
      } else if (lang === 'svg') {
        fname = 'graphic.svg';
      } else if (lang) {
        fname = `file-${extracted.length + 1}.${lang}`;
      } else {
        fname = `file-${extracted.length + 1}.txt`;
      }

      extracted.push({
        id: `file-fence-${extracted.length}-${Date.now()}`,
        name: fname,
        mimeType: guessMimeTypeFromFilename(fname),
        content: body,
        size: new Blob([body]).size,
        targetName: attachedName || undefined,
      });
    }

    if (extracted.length > 0) {
      if (/\bzip\b/i.test(userPromptHint) && extracted.length >= 1) {
        zips.push({
          id: `zip-fence-${Date.now()}`,
          name: 'frosted-project.zip',
          files: extracted,
          totalSize: extracted.reduce((acc, f) => acc + f.size, 0),
        });
      } else {
        files.push(...extracted);
      }
    }
  }

  return {
    displayContent: working.replace(/\n{3,}/g, '\n\n').trim(),
    files,
    zips,
    isBuildingInStream,
  };
}

export async function downloadGeneratedFile(
  file: Pick<GeneratedAssistantFile, 'name' | 'mimeType' | 'content'>
): Promise<OSFileEntry> {
  const mime = file.mimeType || guessMimeTypeFromFilename(file.name);
  const blob = new Blob([file.content], { type: mime });
  const entry = await saveBlobToExplorer(blob, file.name, SYSTEM_FOLDER_IDS.DOWNLOADS, 'download');
  exportBlobToDevice(blob, entry.name);
  return entry;
}

export async function saveGeneratedFileToExplorerDocs(
  file: Pick<GeneratedAssistantFile, 'name' | 'mimeType' | 'content'>,
  folderId: string = SYSTEM_FOLDER_IDS.DOCUMENTS
): Promise<OSFileEntry> {
  const mime = file.mimeType || guessMimeTypeFromFilename(file.name);
  const blob = new Blob([file.content], { type: mime });
  return saveBlobToExplorer(blob, file.name, folderId, 'upload');
}

export async function applyGeneratedEditToEntry(
  entryId: string,
  file: Pick<GeneratedAssistantFile, 'name' | 'content'>
): Promise<OSFileEntry | null> {
  return updateTextFile(entryId, file.content, file.name);
}

export async function buildAndDownloadZip(
  zipName: string,
  files: Array<Pick<GeneratedAssistantFile, 'name' | 'content'>>
): Promise<OSFileEntry> {
  const safeZipName = zipName.toLowerCase().endsWith('.zip') ? zipName : `${zipName}.zip`;
  const zip = new JSZip();

  for (const item of files) {
    const cleanPath = item.name.replace(/^\/+/, '').trim() || 'file.txt';
    zip.file(cleanPath, item.content);
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const typedZipBlob = new Blob([blob], { type: 'application/zip' });
  const entry = await saveBlobToExplorer(
    typedZipBlob,
    safeZipName,
    SYSTEM_FOLDER_IDS.DOWNLOADS,
    'download'
  );
  exportBlobToDevice(typedZipBlob, entry.name);
  return entry;
}
