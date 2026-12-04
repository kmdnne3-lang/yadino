import React, { useEffect, useRef, useState } from 'react';
import type { Category, Note } from '../lib/types';
import { colorHex } from '../lib/types';
import { faNum, faReminderLabel, relTime } from '../lib/utils';
import { Icon } from './ui';

interface Props {
  note: Note;
  category?: Category;
  index: number;
  onOpen: () => void;
  onTogglePin: () => void;
  onToggleArchive: () => void;
  onTrash: () => void;
  onToggleLock: () => void;
  onImageClick?: (src: string) => void;
}

export function NoteCard({ note, category, index, onOpen, onTogglePin, onToggleArchive, onTrash, onToggleLock, onImageClick }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [menuOpen]);

  const hex = colorHex(note.color);
  const items = note.items ?? [];
  const doneCount = items.filter((i) => i.done).length;
  const firstImage = note.images[0];
  const rem = note.reminder;
  const remDue = !!rem && rem.time <= Date.now();

  return (
    <div
      className={`card${note.pinned ? ' pinned' : ''}`}
      style={
        {
          '--card-bg': `color-mix(in srgb, ${hex} 10%, var(--surface))`,
          '--card-accent': hex,
          animationDelay: `${Math.min(index, 10) * 35}ms`
        } as React.CSSProperties
      }
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onOpen()}
    >
      <div className="card-head">
        {note.pinned && <Icon name="push_pin" size={17} className="card-pin-icon" />}
        <div className="card-title">
          {note.locked ? 'یادداشت قفل‌شده' : note.title || 'بدون عنوان'}
        </div>
        <div ref={menuRef} onClick={(e) => e.stopPropagation()} style={{ position: 'relative', flex: 'none' }}>
          <button className="card-menu-btn" onClick={() => setMenuOpen((v) => !v)} aria-label="گزینه‌ها">
            <Icon name="more_vert" size={19} />
          </button>
          {menuOpen && (
            <div className="menu-pop">
              <button className="menu-item" onClick={() => { setMenuOpen(false); onTogglePin(); }}>
                <Icon name="push_pin" />
                {note.pinned ? 'برداشتن سنجاق' : 'سنجاق کردن'}
              </button>
              <button className="menu-item" onClick={() => { setMenuOpen(false); onToggleLock(); }}>
                <Icon name={note.locked ? 'lock_open' : 'lock'} />
                {note.locked ? 'برداشتن قفل' : 'قفل‌گذاری'}
              </button>
              <button className="menu-item" onClick={() => { setMenuOpen(false); onToggleArchive(); }}>
                <Icon name={note.archived ? 'unarchive' : 'archive'} />
                {note.archived ? 'خروج از آرشیو' : 'آرشیو'}
              </button>
              <button className="menu-item danger" onClick={() => { setMenuOpen(false); onTrash(); }}>
                <Icon name="delete" />
                حذف
              </button>
            </div>
          )}
        </div>
      </div>

      {note.locked ? (
        <div className="card-lock-row">
          <Icon name="lock" size={18} />
          <span>برای مشاهده، رمز را وارد کنید</span>
        </div>
      ) : (
        <>
          {!firstImage && note.type === 'text' && note.body && <div className="card-snippet">{note.body}</div>}
          {note.type === 'checklist' && items.length > 0 && (
            <div className="card-checks">
              {items.slice(0, 3).map((it) => (
                <div key={it.id} className={`card-check${it.done ? ' done' : ''}`}>
                  <span className="cbox">{it.done && <Icon name="check" size={13} />}</span>
                  <span style={{ overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{it.text}</span>
                </div>
              ))}
              <div className="card-progress">
                <i style={{ width: `${Math.round((doneCount / items.length) * 100)}%` }} />
              </div>
            </div>
          )}
          {firstImage && (
            <img
              className="card-img"
              src={firstImage.dataUrl}
              alt="پیوست یادداشت"
              onClick={(e) => {
                e.stopPropagation();
                onImageClick?.(firstImage.dataUrl);
              }}
            />
          )}
          {note.type === 'checklist' && items.length > 0 && (
            <div className="card-foot" style={{ marginTop: 6 }}>
              <span>
                {faNum(doneCount)} از {faNum(items.length)} انجام شد
              </span>
            </div>
          )}
        </>
      )}

      {rem && !note.locked && (
        <div className={`rem-chip${remDue ? ' due' : ''}${rem.enabled ? '' : ' off'}`}>
          <Icon name={remDue ? 'notifications_active' : rem.enabled ? 'alarm' : 'notifications_paused'} size={14} />
          <span>{rem.enabled ? faReminderLabel(rem.time) : 'یادآوری متوقف'}</span>
        </div>
      )}

      <div className="card-foot">
        {category && (
          <span className="card-cat" style={{ '--card-bg': undefined } as React.CSSProperties}>
            <span className="dot" style={{ background: colorHex(category.color) }} />
            {category.name}
          </span>
        )}
        <span style={{ marginInlineStart: 'auto' }}>{relTime(note.updatedAt)}</span>
      </div>
    </div>
  );
}
