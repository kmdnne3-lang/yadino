import React, { useEffect, useMemo, useState } from 'react';
import { StoreProvider, useStore } from './lib/store';
import type { Note, ViewId } from './lib/types';
import { PRIMARY_COLORS } from './lib/types';
import { faNum } from './lib/utils';
import { NotesView } from './components/NotesView';
import { Editor } from './components/Editor';
import { RemindersView } from './components/RemindersView';
import { ArchiveView, CategoriesView, TrashView } from './components/Views';
import { SettingsView } from './components/SettingsView';
import { LockScreen } from './components/LockScreen';
import { ConfirmDialog, Icon, Logo, Modal, PinPad, Toasts, type ConfirmState } from './components/ui';

function Splash() {
  return (
    <div className="splash">
      <Logo size={84} />
      <div className="name">یادینو</div>
    </div>
  );
}

const TABS: Array<{ id: ViewId; label: string; icon: string }> = [
  { id: 'notes', label: 'یادداشت‌ها', icon: 'sticky_note_2' },
  { id: 'reminders', label: 'یادآوری‌ها', icon: 'alarm' },
  { id: 'archive', label: 'آرشیو', icon: 'archive' },
  { id: 'trash', label: 'بازیافت', icon: 'delete' },
  { id: 'settings', label: 'تنظیمات', icon: 'settings' }
];

const SEARCH_PLACEHOLDER: Partial<Record<ViewId, string>> = {
  notes: 'جستجو در یادداشت‌ها…',
  reminders: 'جستجو در یادآوری‌ها…',
  archive: 'جستجو در آرشیو…'
};

interface PinReq {
  title: string;
  sub?: string;
  onDone: (pin: string) => Promise<boolean>;
}

function Shell() {
  const store = useStore();
  const { settings, notes, categories, security } = store;

  const [view, setView] = useState<ViewId>('notes');
  const [query, setQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState<string | null>(null);
  const [editorId, setEditorId] = useState<string | null>(null);
  const [pinReq, setPinReq] = useState<PinReq | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [lightbox, setLightbox] = useState<string | null>(null);

  /* اعمال تم و رنگ اصلی */
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = settings.theme === 'dark' || (settings.theme === 'system' && mq.matches);
      const root = document.documentElement;
      root.dataset.theme = dark ? 'dark' : 'light';
      root.dataset.fs = settings.fontSize;
      const p = PRIMARY_COLORS.find((c) => c.id === settings.primary) ?? PRIMARY_COLORS[0];
      root.style.setProperty('--primary', p.hex);
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', dark ? '#0F1015' : p.hex);
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [settings.theme, settings.fontSize, settings.primary]);

  const trashCount = useMemo(() => notes.filter((n) => n.trashedAt).length, [notes]);
  const archiveCount = useMemo(() => notes.filter((n) => n.archived && !n.trashedAt).length, [notes]);
  const remCount = useMemo(
    () => notes.filter((n) => !n.trashedAt && !n.archived && n.reminder && n.reminder.enabled).length,
    [notes]
  );
  const catCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const n of notes.filter((x) => !x.trashedAt && !x.archived)) {
      if (n.categoryId) m.set(n.categoryId, (m.get(n.categoryId) ?? 0) + 1);
    }
    return m;
  }, [notes]);

  /* تغییر تب → پاک‌کردن جستجو و انتخاب دسته */
  const go = (v: ViewId) => {
    setView(v);
    setQuery('');
    if (v !== 'notes') setSelectedCat(null);
  };

  /* باز کردن یادداشت (با مدیریت رمز) */
  const openNote = (n: Note) => {
    if (n.locked) {
      if (store.decrypted[n.id]) {
        setEditorId(n.id);
        return;
      }
      setPinReq({
        title: 'برداشتن قفل موقت',
        sub: 'برای مشاهده محتوای این یادداشت رمز را وارد کنید.',
        onDone: async (pin) => {
          const ok = await store.revealNote(n.id, pin);
          if (ok) setEditorId(n.id);
          return ok;
        }
      });
      return;
    }
    setEditorId(n.id);
  };

  const newNote = async () => {
    const n = await store.createNote(selectedCat ? { categoryId: selectedCat } : undefined);
    setEditorId(n.id);
  };

  const handleLockToggle = (n: Note) => {
    if (!security?.enabled) {
      setConfirm({
        title: 'قفل برنامه فعال نیست',
        sub: 'برای قفل‌گذاری روی یادداشت‌ها، ابتدا از تنظیمات رمز عبور تعیین کنید.',
        confirmLabel: 'رفتن به تنظیمات',
        onConfirm: () => go('settings')
      });
      return;
    }
    setPinReq({
      title: n.locked ? 'برداشتن قفل یادداشت' : 'قفل‌گذاری یادداشت',
      sub: n.locked
        ? 'برای رمزگشایی کامل محتوای این یادداشت، رمز را وارد کنید.'
        : 'محتوای این یادداشت با رمز شما رمزنگاری (AES) می‌شود.',
      onDone: async (pin) => store.setNoteLocked(n.id, !n.locked, pin)
    });
  };

  if (!store.ready) return <Splash />;
  if (security?.enabled && !store.unlocked) return <LockScreen />;

  const showSearch = view in SEARCH_PLACEHOLDER;
  const catPage = view === 'categories';

  return (
    <div className="app">
      {/* هدر اپلیکیشنی */}
      <header className="hdr">
        {catPage ? (
          <button className="icon-btn" onClick={() => go('notes')} title="بازگشت">
            <Icon name="arrow_forward" />
          </button>
        ) : (
          <div className="hdr-brand">
            <Logo size={34} />
            <span className="t">یادینو</span>
          </div>
        )}
        <span className="hdr-title">{catPage ? 'دسته‌بندی‌ها' : ''}</span>
        <div style={{ flex: 1 }} />
        <button
          className="icon-btn"
          title={settings.theme === 'dark' ? 'تم روشن' : 'تم تاریک'}
          onClick={() => void store.updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
        >
          <Icon name={settings.theme === 'dark' ? 'light_mode' : 'dark_mode'} />
        </button>
        {security?.enabled && (
          <button className="icon-btn" title="قفل کردن برنامه" onClick={() => store.lockApp()}>
            <Icon name="lock" />
          </button>
        )}
      </header>

      {/* جستجوی بزرگ و همیشه در دسترس */}
      {showSearch && (
        <div className="searchzone">
          <div className="search-hero">
            <Icon name="search" size={22} />
            <input
              placeholder={SEARCH_PLACEHOLDER[view]}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              inputMode="search"
              enterKeyHint="search"
            />
            {query ? (
              <button className="search-clear" onClick={() => setQuery('')} aria-label="پاک کردن جستجو">
                <Icon name="close" size={18} />
              </button>
            ) : (
              <span className="search-hint">
                <Icon name="bolt" size={16} />
              </span>
            )}
          </div>
        </div>
      )}

      {/* صفحهٔ اصلی — اسکرول داخلی */}
      <main className="screen" key={view}>
        {view === 'notes' && (
          <NotesView
            query={query}
            selectedCategory={selectedCat}
            onSelectCategory={setSelectedCat}
            onOpenNote={openNote}
            onNewNote={() => void newNote()}
            onImageClick={setLightbox}
            onToggleLock={handleLockToggle}
            onManageCategories={() => go('categories')}
          />
        )}
        {view === 'reminders' && <RemindersView query={query} onOpenNote={openNote} />}
        {view === 'categories' && (
          <CategoriesView
            onOpenNote={openNote}
            onImageClick={setLightbox}
            onToggleLock={handleLockToggle}
            onManage={() => go('categories')}
          />
        )}
        {view === 'archive' && (
          <ArchiveView query={query} onOpenNote={openNote} onImageClick={setLightbox} onToggleLock={handleLockToggle} />
        )}
        {view === 'trash' && <TrashView onOpenNote={openNote} />}
        {view === 'settings' && <SettingsView />}
      </main>

      {/* تب‌بار پایین — همیشه */}
      <nav className="tabbar">
        {TABS.map((item) => {
          const badge =
            item.id === 'trash' ? trashCount : item.id === 'archive' ? archiveCount : item.id === 'reminders' ? remCount : 0;
          return (
            <button key={item.id} className={`tab${view === item.id ? ' active' : ''}`} onClick={() => go(item.id)}>
              <span className="tab-ic">
                <Icon name={item.icon} />
                {badge > 0 && <span className="tab-badge">{faNum(badge)}</span>}
              </span>
              <span className="tab-t">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {view === 'notes' && (
        <button className="fab" onClick={() => void newNote()} aria-label="یادداشت جدید">
          <Icon name="add" />
        </button>
      )}

      {editorId && (
        <div className="editor-layer">
          <Editor
            noteId={editorId}
            onClose={() => setEditorId(null)}
            onNeedPin={(title, sub, onDone) => setPinReq({ title, sub, onDone })}
            onImageClick={setLightbox}
            onManageCategories={() => {
              setEditorId(null);
              go('categories');
            }}
          />
        </div>
      )}

      {pinReq && (
        <Modal title={pinReq.title} sub={pinReq.sub} onClose={() => setPinReq(null)}>
          <PinPad
            title="تأیید"
            onDone={async (pin) => {
              const ok = await pinReq.onDone(pin);
              if (ok) setPinReq(null);
              else store.toast('رمز اشتباه است', 'error');
            }}
          />
        </Modal>
      )}

      {confirm && <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />}

      {lightbox && (
        <div className="lightbox" onClick={() => setLightbox(null)}>
          <img src={lightbox} alt="نمایش تصویر" />
          <button className="icon-btn" style={{ position: 'absolute', top: 18, insetInlineEnd: 18, color: '#fff' }}>
            <Icon name="close" />
          </button>
        </div>
      )}

      <Toasts toasts={store.toasts} onDismiss={store.dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
