import { Fragment } from 'react';

function renderInline(text) {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-text-primary">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-warm-white px-1.5 py-0.5 font-mono text-xs text-deep-teal"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

/**
 * Lightweight, zero-dependency Markdown renderer for assistant chat replies.
 * Safely renders paragraphs, bold text, inline code, headings, and lists.
 */
export function MarkdownText({ content }) {
  const lines = String(content || '').split('\n');
  const blocks = [];
  let listBuffer = null;

  const flushList = () => {
    if (listBuffer) {
      blocks.push(listBuffer);
      listBuffer = null;
    }
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      return;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      if (!listBuffer || listBuffer.type !== 'ul') {
        flushList();
        listBuffer = { type: 'ul', items: [], key: `ul-${index}` };
      }
      listBuffer.items.push(bulletMatch[1]);
      return;
    }

    const numMatch = line.match(/^\d+[.)]\s+(.+)$/);
    if (numMatch) {
      if (!listBuffer || listBuffer.type !== 'ol') {
        flushList();
        listBuffer = { type: 'ol', items: [], key: `ol-${index}` };
      }
      listBuffer.items.push(numMatch[1]);
      return;
    }

    flushList();
    const headingMatch = line.match(/^#{1,3}\s+(.+)$/);
    if (headingMatch) {
      blocks.push({ type: 'h', text: headingMatch[1], key: `h-${index}` });
    } else {
      blocks.push({ type: 'p', text: line, key: `p-${index}` });
    }
  });

  flushList();

  return (
    <div className="space-y-2 break-words text-sm leading-relaxed sm:text-base">
      {blocks.map((block) => {
        if (block.type === 'h') {
          return (
            <p key={block.key} className="font-bold text-deep-teal">
              {renderInline(block.text)}
            </p>
          );
        }
        if (block.type === 'ul') {
          return (
            <ul key={block.key} className="list-disc space-y-1 pl-5">
              {block.items.map((item, i) => (
                <li key={i}>{renderInline(item)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === 'ol') {
          return (
            <ol key={block.key} className="list-decimal space-y-1 pl-5">
              {block.items.map((item, i) => (
                <li key={i}>{renderInline(item)}</li>
              ))}
            </ol>
          );
        }
        return <p key={block.key}>{renderInline(block.text)}</p>;
      })}
    </div>
  );
}
