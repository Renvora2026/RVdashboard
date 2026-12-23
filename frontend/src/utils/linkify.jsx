import React from 'react';

const URL_PATTERN = /(https?:\/\/[^\s<>"]+|www\.[^\s<>"]+)/gi;

const splitTrailingPunctuation = (url) => {
  let clean = url;
  let trailing = '';

  while (clean.length > 0) {
    const last = clean[clean.length - 1];
    if (/[.,!?;:'"]/.test(last)) {
      trailing = last + trailing;
      clean = clean.slice(0, -1);
    } else if (last === ')') {
      const openCount = (clean.match(/\(/g) || []).length;
      const closeCount = (clean.match(/\)/g) || []).length;
      if (closeCount > openCount) {
        trailing = last + trailing;
        clean = clean.slice(0, -1);
      } else {
        break;
      }
    } else {
      break;
    }
  }

  return { clean, trailing };
};

export function FormattedText({ text, className = '' }) {
  if (!text) return null;
  const str = String(text);
  const parts = [];
  let lastIndex = 0;
  URL_PATTERN.lastIndex = 0;

  let match;
  while ((match = URL_PATTERN.exec(str)) !== null) {
    if (match.index > lastIndex) {
      parts.push(str.slice(lastIndex, match.index));
    }
    const raw = match[0];
    const { clean, trailing } = splitTrailingPunctuation(raw);
    const href = /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
    if (/^https?:\/\//i.test(href) && clean.length > 0) {
      parts.push(
        <a
          key={`${match.index}-${clean}`}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-renvora-blue underline hover:text-renvora-deep break-all"
        >
          {clean}
        </a>
      );
      if (trailing) parts.push(trailing);
    } else {
      parts.push(raw);
    }
    lastIndex = match.index + raw.length;
  }

  if (lastIndex < str.length) {
    parts.push(str.slice(lastIndex));
  }

  return <div className={`whitespace-pre-wrap break-words leading-relaxed ${className}`}>{parts}</div>;
}
