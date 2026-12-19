// Smart code block auto-detection & language inference for Assistant responses.
// Ensures both fenced and accidentally unfenced code always renders cleanly with a language tag and Copy button.

export function inferCodeLanguage(code: string): string {
  const s = code.trim();
  if (!s) return 'code';
  if (/^<!DOCTYPE\s+html/i.test(s) || /<(html|head|body|div|span|section|main|script|style|button|input)\b/i.test(s)) {
    if (/\b(className=|useState\(|useEffect\(|React\.FC|return\s*\(\s*<)/.test(s)) return 'tsx';
    return 'html';
  }
  if (/^\s*[\[{]/.test(s) && /[\]}]\s*$/.test(s)) {
    try {
      JSON.parse(s);
      return 'json';
    } catch {}
  }
  if (/^(def |class \w+.*:|from \w+ import |import (os|sys|re|json|math|time|random|asyncio|requests|numpy|pandas)\b)/m.test(s) || /print\s*\(/.test(s) && /:\s*$/m.test(s)) {
    return 'python';
  }
  if (/\b(interface |type \w+\s*=|:\s*(string|number|boolean|unknown|any)\b|as const\b)/.test(s)) {
    return 'typescript';
  }
  if (/^(import .+ from ['"]|export (default |const |function |class )|const \w+\s*=|let \w+\s*=|function \w+\s*\(|console\.log\()/m.test(s)) {
    return 'javascript';
  }
  if (/^\s*(SELECT|INSERT INTO|UPDATE|DELETE FROM|CREATE TABLE|ALTER TABLE|WITH)\b/im.test(s)) {
    return 'sql';
  }
  if (/^(\$ |#!\/bin\/|npm |pnpm |yarn |git |curl |cd |mkdir |ls |echo |export |chmod |sudo |docker )/m.test(s)) {
    return 'bash';
  }
  if (/[.#]?[a-zA-Z0-9_-]+\s*\{[^}]*:[^}]+;[^}]*\}/.test(s) && !/\bfunction\b|\bconst\b|\blet\b/.test(s)) {
    return 'css';
  }
  return 'code';
}

function isLikelyCodeLine(line: string): boolean {
  const t = line.trim();
  if (!t) return false;
  if (/^(\/\/|\/\*|\*\/|<!--|#include|#define|#!\/)/.test(t)) return true;
  if (/^<\/?[a-zA-Z!][a-zA-Z0-9:-]*(\s+[^>]*)?\/?>$/.test(t)) return true;
  if (/^(import |export |const |let |var |function |async function |return |if\s*\(|for\s*\(|while\s*\(|switch\s*\(|try\s*\{|catch\s*\(|class |interface |type |def |from \w+ import |print\(|console\.|document\.|window\.|fetch\(|await |SELECT |INSERT |UPDATE |DELETE |CREATE TABLE|npm |git |curl |pip )/.test(t)) {
    return true;
  }
  if (/^[{}()\[\];,]+$/.test(t)) return true;
  if (/^\.[a-zA-Z0-9_-]+\s*\{/.test(t) || /^[a-z-]+:\s*[^;]+;$/.test(t)) return true;
  if (/[{};]\s*$/.test(t) && (t.includes('=') || t.includes('(') || t.includes(':') || t.includes('=>') || t.includes('<'))) {
    return true;
  }
  if (/\w+\s*=\s*("[^"]*"|'[^']*'|`[^`]*`|\d+|true|false|null|\{|\[)/.test(t) && !/^[A-Z][a-z]+ [a-z]+ [a-z]+/.test(t)) {
    return true;
  }
  return false;
}

export function autoFormatCodeBlocks(markdown: string): string {
  if (!markdown) return '';

  // Step 1: Split by existing fenced code blocks so we preserve them and only auto-label missing langs
  const parts = markdown.split(/(```[\s\S]*?```)/g);
  return parts
    .map((part) => {
      if (part.startsWith('```') && part.endsWith('```')) {
        const firstNewline = part.indexOf('\n');
        if (firstNewline === -1) return part;
        const opener = part.slice(3, firstNewline).trim();
        const body = part.slice(firstNewline + 1, -3);
        if (opener) return part;
        const lang = inferCodeLanguage(body);
        return `\`\`\`${lang}\n${body}\`\`\``;
      }

      // Step 2: Detect unfenced multi-line raw code blocks outside prose
      const lines = part.split('\n');
      const out: string[] = [];
      let i = 0;

      while (i < lines.length) {
        if (isLikelyCodeLine(lines[i])) {
          let j = i;
          let codeLineCount = 0;
          let braceDepth = 0;
          while (j < lines.length) {
            const cur = lines[j];
            if (isLikelyCodeLine(cur)) {
              codeLineCount++;
              braceDepth += (cur.match(/\{/g) || []).length - (cur.match(/\}/g) || []).length;
              j++;
              continue;
            }
            if (cur.trim() === '' && j + 1 < lines.length && isLikelyCodeLine(lines[j + 1])) {
              j++;
              continue;
            }
            if (braceDepth > 0 && cur.trim() !== '') {
              j++;
              continue;
            }
            break;
          }
          // Trim trailing blank lines from detected code block
          while (j > i && lines[j - 1].trim() === '') j--;
          const snippet = lines.slice(i, j).join('\n').trim();
          const isSubstantial = codeLineCount >= 2 || (snippet.includes('{') && snippet.includes('}')) || /^<!DOCTYPE/i.test(snippet);

          if (isSubstantial && !snippet.startsWith('- ') && !snippet.startsWith('* ')) {
            const lang = inferCodeLanguage(snippet);
            out.push(`\`\`\`${lang}\n${snippet}\n\`\`\``);
            i = j;
            continue;
          }
        }
        out.push(lines[i]);
        i++;
      }

      return out.join('\n');
    })
    .join('');
}
