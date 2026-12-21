export interface TocHeading {
  id: string;
  text: string;
  level: 1 | 2 | 3;
}

export type InlineRun =
  | { type: 'text'; text: string }
  | { type: 'bold'; text: string }
  | { type: 'italic'; text: string }
  | { type: 'code'; text: string }
  | { type: 'link'; text: string; href: string };

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3; id: string; runs: InlineRun[] }
  | { type: 'paragraph'; runs: InlineRun[] }
  | { type: 'blockquote'; runs: InlineRun[] }
  | { type: 'code'; language: string; code: string }
  | { type: 'list'; ordered: boolean; items: InlineRun[][] }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'image'; src: string; alt: string; caption?: string }
  | { type: 'youtube'; videoId: string; url: string }
  | { type: 'hr' };

export function slugify(input: string): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'untitled';
}

export function sanitizeUrl(rawUrl: string): string | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) {
    return trimmed.startsWith('//') ? null : trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function extractYouTubeVideoId(url: string): string | null {
  const safe = sanitizeUrl(url);
  if (!safe) return null;
  try {
    const parsed = new URL(safe);
    const host = parsed.hostname.replace(/^www\./, '');
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts[0] === 'embed' && parts[1] && /^[a-zA-Z0-9_-]{6,20}$/.test(parts[1])) {
        return parts[1];
      }
    }
    if (host === 'youtu.be') {
      const id = parsed.pathname.replace('/', '').trim();
      if (/^[a-zA-Z0-9_-]{6,20}$/.test(id)) return id;
    }
  } catch {
    return null;
  }
  return null;
}

export const MAX_ARTICLE_WORDS = 2000;

export function calculateReadingStats(content: string): {
  wordCount: number;
  readingTimeMinutes: number;
} {
  const plain = (content || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`[\]()|-]/g, ' ')
    .trim();
  if (!plain) {
    return { wordCount: 0, readingTimeMinutes: 1 };
  }
  const words = plain.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const readingTimeMinutes = Math.max(1, Math.ceil(wordCount / 220));
  return { wordCount, readingTimeMinutes };
}

export function parseInlineRuns(text: string): InlineRun[] {
  const runs: InlineRun[] = [];
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      runs.push({ type: 'text', text: text.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      runs.push({ type: 'bold', text: token.slice(2, -2) });
    } else if (token.startsWith('*') && token.endsWith('*')) {
      runs.push({ type: 'italic', text: token.slice(1, -1) });
    } else if (token.startsWith('`') && token.endsWith('`')) {
      runs.push({ type: 'code', text: token.slice(1, -1) });
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch) {
        const safeHref = sanitizeUrl(linkMatch[2]);
        if (safeHref) {
          runs.push({ type: 'link', text: linkMatch[1], href: safeHref });
        } else {
          runs.push({ type: 'text', text: linkMatch[1] });
        }
      } else {
        runs.push({ type: 'text', text: token });
      }
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    runs.push({ type: 'text', text: text.slice(lastIndex) });
  }

  return runs.length > 0 ? runs : [{ type: 'text', text }];
}

export function extractTableOfContents(markdown: string): TocHeading[] {
  const lines = (markdown || '').split(/\r?\n/);
  const headings: TocHeading[] = [];
  const seenIds = new Map<string, number>();
  let inCode = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith('```')) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;

    const m = /^(#{1,3})\s+(.+)$/.exec(line);
    if (m) {
      const level = m[1].length as 1 | 2 | 3;
      const text = m[2].replace(/\*\*/g, '').replace(/\*/g, '').trim();
      const baseId = slugify(text);
      const count = seenIds.get(baseId) ?? 0;
      seenIds.set(baseId, count + 1);
      const id = count === 0 ? baseId : `${baseId}-${count + 1}`;
      headings.push({ id, text, level });
    }
  }

  return headings;
}

export function parseMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const lines = (markdown || '').split(/\r?\n/);
  const blocks: MarkdownBlock[] = [];
  const seenIds = new Map<string, number>();

  let i = 0;
  while (i < lines.length) {
    const raw = lines[i];
    const line = raw.trim();

    if (!line) {
      i++;
      continue;
    }

    if (line === '---' || line === '***') {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    if (line.startsWith('```')) {
      const language = line.slice(3).trim() || 'text';
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing fence
      blocks.push({ type: 'code', language, code: codeLines.join('\n') });
      continue;
    }

    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3;
      const headingText = headingMatch[2].trim();
      const baseId = slugify(headingText.replace(/[*`]/g, ''));
      const count = seenIds.get(baseId) ?? 0;
      seenIds.set(baseId, count + 1);
      const id = count === 0 ? baseId : `${baseId}-${count + 1}`;
      blocks.push({
        type: 'heading',
        level,
        id,
        runs: parseInlineRuns(headingText),
      });
      i++;
      continue;
    }

    const imgMatch = /^!\[([^\]]*)\]\(([^)]+)\)(?:\s*"([^"]*)")?$/.exec(line);
    if (imgMatch) {
      const safeSrc = sanitizeUrl(imgMatch[2]);
      if (safeSrc) {
        blocks.push({
          type: 'image',
          alt: imgMatch[1] || 'Editorial illustration',
          src: safeSrc,
          caption: imgMatch[3] || undefined,
        });
      }
      i++;
      continue;
    }

    const ytVideoId = extractYouTubeVideoId(line);
    if (ytVideoId) {
      blocks.push({ type: 'youtube', videoId: ytVideoId, url: line });
      i++;
      continue;
    }

    if (line.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({ type: 'blockquote', runs: parseInlineRuns(quoteLines.join(' ')) });
      continue;
    }

    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
    ) {
      const splitRow = (r: string) =>
        r
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const headers = splitRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        rows.push(splitRow(lines[i]));
        i++;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      const items: InlineRun[][] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(parseInlineRuns(lines[i].trim().replace(/^[-*]\s+/, '')));
        i++;
      }
      blocks.push({ type: 'list', ordered: false, items });
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      const items: InlineRun[][] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(parseInlineRuns(lines[i].trim().replace(/^\d+\.\s+/, '')));
        i++;
      }
      blocks.push({ type: 'list', ordered: true, items });
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,3}\s+|```|>|[-*]\s+|\d+\.\s+|---|\*\*\*|!\[)/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    blocks.push({ type: 'paragraph', runs: parseInlineRuns(paraLines.join(' ')) });
  }

  return blocks;
}

export function validatePasswordStrength(password: string): {
  valid: boolean;
  message?: string;
} {
  if (!password || password.length < 8) {
    return { valid: false, message: 'Password must be at least 8 characters long.' };
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return { valid: false, message: 'Password must include at least one letter and one number.' };
  }
  return { valid: true };
}

export function computeEditorialTrendingScore(input: {
  viewsCount: number;
  likesCount: number;
  commentsCount: number;
  clapsCount: number;
  publishedAt: Date | string | null;
  nowMs?: number;
}): number {
  const now = input.nowMs ?? Date.now();
  const publishedMs = input.publishedAt ? new Date(input.publishedAt).getTime() : now;
  const ageHours = Math.max(1, (now - publishedMs) / (1000 * 60 * 60));
  const engagement =
    input.viewsCount * 0.15 +
    input.likesCount * 4 +
    input.commentsCount * 6 +
    input.clapsCount * 0.5;
  return Number((engagement / Math.pow(ageHours + 2, 1.15)).toFixed(4));
}
