import React from 'react';
import { InlineRun, parseMarkdownBlocks } from '../utils/editorial';
import { ResilientImage } from './ResilientImage';

interface MarkdownRendererProps {
  content: string;
  fontSize?: 'sm' | 'md' | 'lg';
  fontFamily?: 'sans' | 'serif';
  dropCap?: boolean;
}

function renderRuns(runs: InlineRun[]) {
  return runs.map((run, idx) => {
    if (run.type === 'bold') {
      return (
        <strong key={idx} className="font-semibold text-ink">
          {run.text}
        </strong>
      );
    }
    if (run.type === 'italic') {
      return (
        <em key={idx} className="italic">
          {run.text}
        </em>
      );
    }
    if (run.type === 'code') {
      return (
        <code
          key={idx}
          className="font-mono text-[0.875em] px-1.5 py-0.5 rounded bg-soft text-accent"
        >
          {run.text}
        </code>
      );
    }
    if (run.type === 'link') {
      return (
        <a
          key={idx}
          href={run.href}
          target="_blank"
          rel="noopener noreferrer"
          className="underline decoration-line-strong underline-offset-4 text-accent hover:decoration-current transition-colors"
        >
          {run.text}
        </a>
      );
    }
    return <React.Fragment key={idx}>{run.text}</React.Fragment>;
  });
}

export function MarkdownRenderer({
  content,
  fontSize = 'md',
  fontFamily = 'sans',
  dropCap = false,
}: MarkdownRendererProps) {
  const blocks = parseMarkdownBlocks(content);
  let firstParagraphSeen = false;

  const sizeClass =
    fontSize === 'sm'
      ? 'text-[15px] leading-[1.75]'
      : fontSize === 'lg'
        ? 'text-[19px] leading-[1.85]'
        : 'text-[17px] leading-[1.8]';

  const familyClass = fontFamily === 'serif' ? 'font-serif' : 'font-sans';

  return (
    <div className={`space-y-6 text-ink-body ${sizeClass} ${familyClass}`}>
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          if (block.level === 1) {
            return (
              <h1
                key={idx}
                id={block.id}
                className="font-serif text-3xl sm:text-4xl font-semibold text-ink pt-4 scroll-mt-24"
              >
                {renderRuns(block.runs)}
              </h1>
            );
          }
          if (block.level === 2) {
            return (
              <h2
                key={idx}
                id={block.id}
                className="font-serif text-2xl sm:text-[1.75rem] font-semibold text-ink pt-5 scroll-mt-24"
              >
                {renderRuns(block.runs)}
              </h2>
            );
          }
          return (
            <h3
              key={idx}
              id={block.id}
              className="font-serif text-xl font-semibold text-ink pt-3 scroll-mt-24"
            >
              {renderRuns(block.runs)}
            </h3>
          );
        }

        if (block.type === 'paragraph') {
          const applyDropCap = dropCap && !firstParagraphSeen;
          firstParagraphSeen = true;
          return (
            <p
              key={idx}
              className={
                applyDropCap
                  ? 'first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:font-serif first-letter:text-5xl first-letter:font-semibold first-letter:leading-none first-letter:text-accent'
                  : ''
              }
            >
              {renderRuns(block.runs)}
            </p>
          );
        }

        if (block.type === 'blockquote') {
          return (
            <blockquote
              key={idx}
              className="my-8 py-5 border-y border-line text-center font-serif italic text-xl sm:text-2xl text-ink px-4"
            >
              {renderRuns(block.runs)}
            </blockquote>
          );
        }

        if (block.type === 'code') {
          return (
            <div
              key={idx}
              className="my-6 rounded-lg border border-line bg-soft overflow-x-auto"
            >
              <div className="px-4 py-2 border-b border-line text-[11px] font-mono uppercase tracking-wider text-ink-muted">
                {block.language}
              </div>
              <pre className="p-4 text-sm font-mono leading-relaxed text-ink">
                <code>{block.code}</code>
              </pre>
            </div>
          );
        }

        if (block.type === 'list') {
          const Tag = block.ordered ? 'ol' : 'ul';
          return (
            <Tag
              key={idx}
              className={`pl-6 space-y-2 ${block.ordered ? 'list-decimal' : 'list-disc'} marker:text-ink-subtle`}
            >
              {block.items.map((itemRuns, itemIdx) => (
                <li key={itemIdx}>{renderRuns(itemRuns)}</li>
              ))}
            </Tag>
          );
        }

        if (block.type === 'table') {
          return (
            <div key={idx} className="my-6 overflow-x-auto border border-line rounded-lg">
              <table className="w-full text-left border-collapse text-sm font-sans">
                <thead>
                  <tr className="border-b border-line bg-soft">
                    {block.headers.map((h, hIdx) => (
                      <th
                        key={hIdx}
                        className="px-4 py-3 font-semibold text-ink"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      className="border-b last:border-b-0 border-line/70"
                    >
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-4 py-3 text-ink-body tabular-nums">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        if (block.type === 'image') {
          return (
            <figure key={idx} className="my-8">
              <ResilientImage
                src={block.src}
                alt={block.alt}
                className="w-full max-h-[520px] object-cover rounded-lg border border-line"
              />
              {(block.caption || block.alt) && (
                <figcaption className="mt-2.5 text-xs font-serif italic text-ink-muted text-center">
                  {block.caption || block.alt}
                </figcaption>
              )}
            </figure>
          );
        }

        if (block.type === 'youtube') {
          return (
            <div
              key={idx}
              className="my-8 aspect-video w-full overflow-hidden rounded-lg border border-line bg-black"
            >
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${block.videoId}`}
                title="Embedded video"
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          );
        }

        if (block.type === 'hr') {
          return <hr key={idx} className="my-8 border-line" />;
        }

        return null;
      })}
    </div>
  );
}
