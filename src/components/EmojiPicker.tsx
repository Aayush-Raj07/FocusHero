import { useMemo, useState } from 'react';
import { EMOJIS, EMOJI_CATEGORIES } from '../lib/emojis';
import { Modal } from './Modal';

interface EmojiPickerProps {
  value: string;
  onChange: (emoji: string) => void;
  onClose: () => void;
}

export function EmojiPicker({ value, onChange, onClose }: EmojiPickerProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('All');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return EMOJIS.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.keywords.some((k) => k.toLowerCase().includes(q)) ||
        item.emoji === q
      );
    });
  }, [query, category]);

  return (
    <Modal open onClose={onClose} title="Choose an emoji" subtitle="Search or browse categories" titleId="emoji-picker-title">
      <div className="emoji-picker">
        <input
          className="text-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search emoji…"
          aria-label="Search emoji"
          data-autofocus
        />
        <div className="emoji-cat-row" role="tablist" aria-label="Emoji categories">
          <button
            type="button"
            className={`emoji-cat${category === 'All' ? ' selected' : ''}`}
            onClick={() => setCategory('All')}
          >
            All
          </button>
          {EMOJI_CATEGORIES.map((c) => (
            <button
              type="button"
              key={c}
              className={`emoji-cat${category === c ? ' selected' : ''}`}
              onClick={() => setCategory(c)}
            >
              {c}
            </button>
          ))}
        </div>
        <div className="emoji-grid big" role="group" aria-label="Emoji options">
          {filtered.map((item) => (
            <button
              type="button"
              key={item.emoji + item.name}
              className={`emoji-option${item.emoji === value ? ' selected' : ''}`}
              onClick={() => {
                onChange(item.emoji);
                onClose();
              }}
              aria-label={item.name}
              title={item.name}
            >
              {item.emoji}
            </button>
          ))}
          {filtered.length === 0 ? <p className="field-hint">No emojis match.</p> : null}
        </div>
      </div>
    </Modal>
  );
}
