'use client';

import React from 'react';

interface RpsSection {
  heading: string | null;
  lines: string[];
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  // Safely tokenize **bold**, *italic*, and `code` without dangerouslySetInnerHTML
  const tokens: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0];
    if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push(
        <strong key={key++} className="font-semibold text-slate-800">
          {raw.slice(2, -2)}
        </strong>
      );
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push(
        <em key={key++} className="italic text-slate-700">
          {raw.slice(1, -1)}
        </em>
      );
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push(
        <code
          key={key++}
          className="px-1 py-0.5 rounded bg-slate-100 text-[#0D253F] font-mono text-[11px]"
        >
          {raw.slice(1, -1)}
        </code>
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }

  return tokens;
}

function parseRpsSections(raw: string): RpsSection[] {
  // Normalize literal "\n" sequences if ever stored escaped, and ensure inline ### headings split onto new lines
  const normalized = raw
    .replace(/\r\n/g, '\n')
    .replace(/([^\n])\s*(#{2,3}\s+)/g, '$1\n$2')
    .trim();

  if (!normalized) return [];

  const rawLines = normalized.split('\n');
  const sections: RpsSection[] = [];
  let current: RpsSection = { heading: null, lines: [] };

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      if (current.heading !== null || current.lines.length > 0) {
        sections.push(current);
      }
      current = { heading: headingMatch[1].trim(), lines: [] };
    } else {
      current.lines.push(trimmed);
    }
  }

  if (current.heading !== null || current.lines.length > 0) {
    sections.push(current);
  }

  return sections;
}

function sectionBadgeColor(heading: string): string {
  const lower = heading.toLowerCase();
  if (lower.includes('cpmk')) return 'bg-teal-50 text-[#0D9488] border-teal-200/70';
  if (lower.includes('pokok') || lower.includes('materi'))
    return 'bg-sky-50 text-[#3B82C4] border-sky-200/70';
  if (lower.includes('metode') || lower.includes('aktivitas'))
    return 'bg-slate-100 text-[#0D253F] border-slate-200';
  if (lower.includes('indikator') || lower.includes('penilaian') || lower.includes('ujian'))
    return 'bg-orange-50 text-[#F05A3F] border-orange-200/70';
  return 'bg-slate-100 text-slate-700 border-slate-200';
}

export default function RpsDescriptionView({
  description,
}: {
  description: string;
}) {
  const sections = parseRpsSections(description);
  if (sections.length === 0) return null;

  return (
    <div className="divide-y divide-slate-100 rounded-xl bg-[#F8FAFC] border border-[#E8EEF4] overflow-hidden">
      {sections.map((sec, sIdx) => {
        const bullets: string[] = [];
        const paragraphs: string[] = [];

        for (const l of sec.lines) {
          const bulletMatch = l.match(/^[-*•]\s+(.+)$/);
          if (bulletMatch) {
            bullets.push(bulletMatch[1]);
          } else {
            paragraphs.push(l);
          }
        }

        return (
          <div key={sIdx} className="px-3.5 py-2.5 space-y-1.5">
            {sec.heading && (
              <div>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10.5px] font-bold tracking-wide ${sectionBadgeColor(
                    sec.heading
                  )}`}
                >
                  {sec.heading}
                </span>
              </div>
            )}

            {paragraphs.map((p, pIdx) => (
              <p
                key={`p-${pIdx}`}
                className="text-xs text-slate-600 leading-relaxed"
              >
                {renderInlineMarkdown(p)}
              </p>
            ))}

            {bullets.length > 0 && (
              <ul className="space-y-1 pl-4 list-disc marker:text-[#0D9488]">
                {bullets.map((b, bIdx) => (
                  <li
                    key={`b-${bIdx}`}
                    className="text-xs text-slate-600 leading-relaxed"
                  >
                    {renderInlineMarkdown(b)}
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
