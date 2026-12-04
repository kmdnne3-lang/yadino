import React, { useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import type { Note } from '../lib/types';
import { colorHex } from '../lib/types';
import { faNum } from '../lib/utils';
import { NoteCard } from './NoteCard';
import { Icon } from './ui';

interface Props {
  query: string;
  selectedCategory: string | null;
  onSelectCategory: (id: string | null) => void;
  onOpenNote: (note: Note) => void;
  onNewNote: () => void;
  onImageClick: (src: string) => void;
  onToggleLock: (note: Note) => void;
  onManageCategories: () => void;
}

function AdSlot() {
  const { settings } = useStore();
  if (!settings.showAds) return null;
  return (
    <div className="adslot">
      <div className="adslot-label">جایگاه تبلیغات</div>
      {settings.adCode ? (
        <div className="adslot-inner" dangerouslySetInnerHTML={{ __html: settings.adCode }} />
      ) : (
        <div className="adslot-inner">
          <div>
            کد تبلیغ خود را از بخش «تنظیمات ← تبلیغات» وارد کنید تا اینجا نمایش داده شود.
            <br />
            (در نسخه اندروید می‌توانید AdMob را به همین بخش متصل کنید.)
          </div>
        </div>
      )}
    </div>
  );
}

export function NotesView({ query, selectedCategory, onSelectCategory, onOpenNote, onNewNote, onImageClick, onToggleLock, onManageCategories }: Props) {
  const store = useStore();
  const { notes, categories } = store;

  const pool = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = notes.filter((n) => !n.trashedAt && !n.archived);
    if (selectedCategory) list = list.filter((n) => n.categoryId === selectedCategory);
    if (q) {
      list = list.filter(
        (n) =>
          !n.locked &&
          (n.title.toLowerCase().includes(q) ||
            n.body.toLowerCase().includes(q) ||
            (n.items ?? []).some((it) => it.text.toLowerCase().includes(q)))
      );
    }
    return list.slice().sort((a, b) => b.updatedAt - a.updatedAt);
  }, [notes, query, selectedCategory]);

  const pinned = useMemo(() => pool.filter((n) => n.pinned), [pool]);
  const others = useMemo(() => pool.filter((n) => !n.pinned), [pool]);

  const catCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const n of notes.filter((x) => !x.trashedAt && !x.archived)) {
      if (n.categoryId) m.set(n.categoryId, (m.get(n.categoryId) ?? 0) + 1);
    }
    return m;
  }, [notes]);

  const cardHandlers = (n: Note) => ({
    onTogglePin: () => void store.togglePin(n.id),
    onToggleArchive: () => void store.toggleArchive(n.id),
    onTrash: () => void store.trashNote(n.id),
    onToggleLock: () => onToggleLock(n)
  });

  return (
    <div>
      <div className="chips">
        <button className={`chip${!selectedCategory ? ' active' : ''}`} onClick={() => onSelectCategory(null)}>
          <Icon name="apps" size={15} />
          همه
          <span className="count">{pool.length}</span>
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            className={`chip${selectedCategory === c.id ? ' active' : ''}`}
            onClick={() => onSelectCategory(selectedCategory === c.id ? null : c.id)}
          >
            <span className="dot" style={{ background: colorHex(c.color) }} />
            {c.name}
            <span className="count">{catCounts.get(c.id) ?? 0}</span>
          </button>
        ))}
        <button className="chip manage" onClick={onManageCategories}>
          <Icon name="tune" size={15} />
          مدیریت دسته‌ها
        </button>
      </div>

      {pool.length === 0 ? (
        <div className="empty">
          <Icon name={query ? 'search_off' : 'edit_note'} size={56} />
          <div className="t">{query ? 'نتیجه‌ای پیدا نشد' : 'هنوز یادداشتی ندارید'}</div>
          <div className="s">
            {query
              ? 'عبارت دیگری را جستجو کنید یا فیلتر دسته‌بندی را بردارید.'
              : 'اولین یادداشت خود را بسازید؛ متن، چک‌لیست، تصویر و رنگ — همه چیز در دسترس است.'}
          </div>
          {!query && (
            <button className="btn filled" onClick={onNewNote} style={{ marginTop: 8 }}>
              <Icon name="add" size={20} />
              یادداشت جدید
            </button>
          )}
        </div>
      ) : (
        <>
          {pinned.length > 0 && !query && (
            <>
              <div className="section-title">
                <Icon name="push_pin" />
                سنجاق‌شده
              </div>
              <div className="colwrap" data-view={store.settings.view}>
                {pinned.map((n, i) => {
                  const cat = categories.find((c) => c.id === n.categoryId);
                  return (
                    <NoteCard
                      key={n.id}
                      note={n}
                      category={cat}
                      index={i}
                      onOpen={() => onOpenNote(n)}
                      onImageClick={onImageClick}
                      {...cardHandlers(n)}
                    />
                  );
                })}
              </div>
            </>
          )}
          <div className="section-title">
            <Icon name={query ? 'search' : 'sticky_note_2'} />
            {query ? `نتایج جستجو (${faNum(pool.length)})` : 'یادداشت‌ها'}
          </div>
          <div className="colwrap" data-view={store.settings.view}>
            {others.map((n, i) => {
              const cat = categories.find((c) => c.id === n.categoryId);
              return (
                <NoteCard
                  key={n.id}
                  note={n}
                  category={cat}
                  index={i}
                  onOpen={() => onOpenNote(n)}
                  onImageClick={onImageClick}
                  {...cardHandlers(n)}
                />
              );
            })}
          </div>
        </>
      )}

      <AdSlot />
    </div>
  );
}
