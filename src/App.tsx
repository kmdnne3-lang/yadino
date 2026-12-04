import React, { useEffect, useMemo, useState } from 'react';
import { StoreProvider, useStore } from './lib/store';
import type { Note, ViewId } from './lib/types';
import { colorHex } from './lib/types';
import { PRIMARY_COLORS } from './lib/types';
import { faNum } from './lib/utils';
import { NotesView } from './components/NotesView';
import { Editor } from './components/Editor';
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

const NAV: Array<{ id: ViewId; label: string; icon: string }> = [
  { id: 'notes', label: 'یادداشت‌ها', icon: 'sticky_note_2' },
  { id: 'categories', label: 'دسته‌بندی‌ها', icon: 'category' },
  { id: 'archive', label: 'آرشیو', icon: 'archive' },
  { id: 'trash', label: 'سطل بازیافت', icon: 'delete' },
  { id: 'settings', label: 'تنظیمات', icon: 'settings' }
];

interface PinReq {
  title: string;
  sub?: string;
  onDone: (pin: string) => Promise<boolean>;
}

function Shell() {
  const store = useStore();
  const { settings, notes, categories } = store;

  const [view, setView] = useState<ViewId>('notes');
  const [query, setQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState<string | null>(null);
  const [editorId, setEditorId] = useState<string | null>(null);
  const [pinReq, setPinReq] = useState<PinReq | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [isMobileNav, setIsMobileNav] = useState(() => window.matchMedia('(max-width: 1023px)').matches);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const on = () => setIsMobileNav(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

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
  const catCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const n of notes.filter((x) => !x.trashedAt && !x.archived)) {
      if (n.categoryId) m.set(n.categoryId, (m.get(n.categoryId) ?? 0) + 1);
    }
    return m;
  }, [notes]);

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
    if (!store.security?.enabled) {
      setConfirm({
        title: 'قفل برنامه فعال نیست',
        sub: 'برای قفل‌گذاری روی یادداشت‌ها، ابتدا از تنظیمات رمز عبور تعیین کنید.',
        confirmLabel: 'رفتن به تنظیمات',
        onConfirm: () => setView('settings')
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
  if (store.security?.enabled && !store.unlocked) return <LockScreen />;

  return (
    <div className="shell">
      {/* سایدبار دسکتاپ */}
      <aside className="sidebar">
        <div className="side-logo">
          <Logo size={44} />
          <div>
            <div className="t">یادینو</div>
            <div className="s">دفترچه یادداشت هوشمند</div>
          </div>
        </div>

        <button className="btn filled" style={{ justifyContent: 'center' }} onClick={() => void newNote()}>
          <Icon name="add" size={20} />
          یادداشت جدید
        </button>

        <nav style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 4 }}>
          {NAV.map((item) => (
            <button
              key={item.id}
              className={`nav-item${view === item.id ? ' active' : ''}`}
              onClick={() => {
                setView(item.id);
                setSelectedCat(null);
              }}
            >
              <Icon name={item.icon} />
              {item.label}
              {item.id === 'trash' && trashCount > 0 && <span className="badge">{faNum(trashCount)}</span>}
              {item.id === 'archive' && archiveCount > 0 && <span className="badge">{faNum(archiveCount)}</span>}
            </button>
          ))}
        </nav>

        <div className="side-section">دسته‌بندی‌ها</div>
        {categories.map((c) => (
          <button
            key={c.id}
            className={`side-cat${selectedCat === c.id ? ' active' : ''}`}
            onClick={() => {
              setView('notes');
              setSelectedCat(selectedCat === c.id ? null : c.id);
            }}
          >
            <span className="dot" style={{ background: colorHex(c.color) }} />
            {c.name}
            <span className="count">{catCounts.get(c.id) ?? 0}</span>
          </button>
        ))}

        <div style={{ flex: 1 }} />
        <button className="nav-item" onClick={() => store.lockApp()}>
          <Icon name="lock" />
          قفل کردن برنامه
        </button>
      </aside>

      <div className="main">
        {/* نوار بالا */}
        <header className="topbar">
          <div className="brand-mini">
            <Logo size={34} />
            <span className="t">یادینو</span>
          </div>
          <div className="search-box">
            <Icon name="search" size={21} />
            <input
              placeholder="جستجو در همه یادداشت‌ها…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button className="search-clear" onClick={() => setQuery('')} aria-label="پاک کردن جستجو">
                <Icon name="close" size={18} />
              </button>
            )}
          </div>
          <button
            className="icon-btn"
            title={settings.theme === 'dark' ? 'تم روشن' : 'تم تاریک'}
            onClick={() => void store.updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
          >
            <Icon name={settings.theme === 'dark' ? 'light_mode' : 'dark_mode'} />
          </button>
          {!isMobileNav && (
            <button className="icon-btn" title="تنظیمات" onClick={() => setView('settings')}>
              <Icon name="settings" />
            </button>
          )}
        </header>

        <main className="content" key={view}>
          {view === 'notes' && (
            <NotesView
              query={query}
              selectedCategory={selectedCat}
              onSelectCategory={setSelectedCat}
              onOpenNote={openNote}
              onNewNote={() => void newNote()}
              onImageClick={setLightbox}
              onToggleLock={handleLockToggle}
            />
          )}
          {view === 'categories' && (
            <CategoriesView
              onOpenNote={openNote}
              onImageClick={setLightbox}
              onToggleLock={handleLockToggle}
              onManage={() => setView('categories')}
            />
          )}
          {view === 'archive' && (
            <ArchiveView query={query} onOpenNote={openNote} onImageClick={setLightbox} onToggleLock={handleLockToggle} />
          )}
          {view === 'trash' && <TrashView onOpenNote={openNote} />}
          {view === 'settings' && <SettingsView />}
        </main>
      </div>

      {/* نوار پایین موبایل */}
      {isMobileNav && (
        <nav className="bottomnav">
          {NAV.map((item) => (
            <button key={item.id} className={`bn-item${view === item.id ? ' active' : ''}`} onClick={() => setView(item.id)}>
              <Icon name={item.icon} />
              {item.label}
            </button>
          ))}
        </nav>
      )}

      {view === 'notes' && (
        <button className="fab" onClick={() => void newNote()} aria-label="یادداشت جدید">
          <Icon name="add" />
        </button>
      )}

      {editorId && (
        <Editor
          noteId={editorId}
          onClose={() => setEditorId(null)}
          onNeedPin={(title, sub, onDone) => setPinReq({ title, sub, onDone })}
          onImageClick={setLightbox}
          onManageCategories={() => {
            setEditorId(null);
            setView('categories');
          }}
        />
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
          <button className="icon-btn" style={{ position: 'fixed', top: 18, insetInlineEnd: 18, color: '#fff' }}>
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
