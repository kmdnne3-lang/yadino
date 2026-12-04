import React, { useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import type { Category, Note } from '../lib/types';
import { CATEGORY_COLORS, CATEGORY_ICONS, colorHex } from '../lib/types';
import { faNum, uid } from '../lib/utils';
import { NoteCard } from './NoteCard';
import { ConfirmDialog, Icon, Modal, type ConfirmState } from './ui';

/* ================= دسته‌بندی‌ها ================= */

export function CategoriesView({ onOpenNote, onImageClick, onToggleLock, onManage }: {
  onOpenNote: (n: Note) => void;
  onImageClick: (src: string) => void;
  onToggleLock: (n: Note) => void;
  onManage: () => void;
}) {
  const store = useStore();
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const n of store.notes.filter((x) => !x.trashedAt && !x.archived)) {
      if (n.categoryId) m.set(n.categoryId, (m.get(n.categoryId) ?? 0) + 1);
    }
    return m;
  }, [store.notes]);

  return (
    <div>
      <h2 className="page-title">دسته‌بندی‌ها</h2>
      <p className="page-sub">یادداشت‌ها را با دسته‌بندی‌های رنگی مرتب و مدیریت کنید.</p>

      <div className="list-rows">
        {store.categories.map((c) => (
          <div className="cat-card" key={c.id}>
            <div
              className="cat-icon"
              style={{
                background: `color-mix(in srgb, ${colorHex(c.color)} 16%, var(--surface))`,
                color: colorHex(c.color)
              }}
            >
              <Icon name={c.icon} />
            </div>
            <div className="info">
              <div className="name">{c.name}</div>
              <div className="sub">{faNum(counts.get(c.id) ?? 0)} یادداشت</div>
            </div>
            <button className="icon-btn" onClick={() => setEditing(c)} title="ویرایش">
              <Icon name="edit" size={20} />
            </button>
            <button
              className="icon-btn danger"
              onClick={() =>
                setConfirm({
                  title: `حذف دسته «${c.name}»؟`,
                  sub: 'یادداشت‌های این دسته حذف نمی‌شوند و فقط بدون دسته می‌شوند.',
                  confirmLabel: 'حذف',
                  danger: true,
                  onConfirm: () => void store.deleteCategory(c.id)
                })
              }
              title="حذف"
            >
              <Icon name="delete" size={20} />
            </button>
          </div>
        ))}
        {store.categories.length === 0 && (
          <div className="empty">
            <Icon name="category" size={52} />
            <div className="t">دسته‌بندی‌ای وجود ندارد</div>
            <div className="s">برای مرتب‌کردن یادداشت‌ها، اولین دسته‌بندی را بسازید.</div>
          </div>
        )}
      </div>

      <button className="btn filled" style={{ marginTop: 18 }} onClick={() => setEditing('new')}>
        <Icon name="add" size={20} />
        دسته‌بندی جدید
      </button>

      {editing && (
        <CategoryDialog
          initial={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSave={async (cat) => {
            await store.saveCategory(cat);
            setEditing(null);
          }}
        />
      )}
      {confirm && <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />}
    </div>
  );
}

function CategoryDialog({ initial, onClose, onSave }: { initial: Category | null; onClose: () => void; onSave: (c: Category) => Promise<void> }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [color, setColor] = useState(initial?.color ?? 'blue');
  const [icon, setIcon] = useState(initial?.icon ?? 'work');
  const [busy, setBusy] = useState(false);

  return (
    <Modal title={initial ? 'ویرایش دسته‌بندی' : 'دسته‌بندی جدید'} onClose={onClose}>
      <label className="field-label">نام دسته</label>
      <input className="input" value={name} placeholder="مثلاً: کار" onChange={(e) => setName(e.target.value)} />

      <label className="field-label">رنگ</label>
      <div className="swatch-row">
        {CATEGORY_COLORS.map((c) => (
          <button
            key={c.id}
            className={`swatch${color === c.id ? ' selected' : ''}`}
            style={{ background: c.hex }}
            onClick={() => setColor(c.id)}
            title={c.label}
            aria-label={c.label}
          />
        ))}
      </div>

      <label className="field-label">آیکون</label>
      <div className="icon-grid">
        {CATEGORY_ICONS.map((ic) => (
          <button key={ic} className={`icon-cell${icon === ic ? ' selected' : ''}`} onClick={() => setIcon(ic)}>
            <Icon name={ic} />
          </button>
        ))}
      </div>

      <div className="modal-actions">
        <button
          className="btn filled"
          disabled={!name.trim() || busy}
          onClick={async () => {
            setBusy(true);
            await onSave({
              id: initial?.id ?? uid(),
              name: name.trim(),
              color,
              icon,
              createdAt: initial?.createdAt ?? Date.now()
            });
            setBusy(false);
          }}
        >
          ذخیره
        </button>
        <button className="btn outline" onClick={onClose}>
          انصراف
        </button>
      </div>
    </Modal>
  );
}

/* ================= آرشیو ================= */

export function ArchiveView({ query, onOpenNote, onImageClick, onToggleLock }: {
  query: string;
  onOpenNote: (n: Note) => void;
  onImageClick: (src: string) => void;
  onToggleLock: (n: Note) => void;
}) {
  const store = useStore();
  const q = query.trim().toLowerCase();
  const list = useMemo(() => {
    let l = store.notes.filter((n) => n.archived && !n.trashedAt);
    if (q) l = l.filter((n) => !n.locked && (n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q)));
    return l.slice().sort((a, b) => b.updatedAt - a.updatedAt);
  }, [store.notes, q]);

  return (
    <div>
      <h2 className="page-title">آرشیو</h2>
      <p className="page-sub">یادداشت‌های آرشیوشده از صفحه اصلی مخفی می‌شوند ولی همیشه در دسترس‌اند.</p>
      {list.length === 0 ? (
        <div className="empty">
          <Icon name="archive" size={56} />
          <div className="t">آرشیو خالی است</div>
          <div className="s">از منوی هر یادداشت می‌توانید آن را آرشیو کنید.</div>
        </div>
      ) : (
        <div className="colwrap" data-view={store.settings.view}>
          {list.map((n, i) => (
            <NoteCard
              key={n.id}
              note={n}
              category={store.categories.find((c) => c.id === n.categoryId)}
              index={i}
              onOpen={() => onOpenNote(n)}
              onImageClick={onImageClick}
              onTogglePin={() => void store.togglePin(n.id)}
              onToggleArchive={() => void store.toggleArchive(n.id)}
              onTrash={() => void store.trashNote(n.id)}
              onToggleLock={() => onToggleLock(n)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* ================= سطل بازیافت ================= */

export function TrashView({ onOpenNote }: { onOpenNote: (n: Note) => void }) {
  const store = useStore();
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);

  const list = useMemo(
    () => store.notes.filter((n) => n.trashedAt).slice().sort((a, b) => (b.trashedAt ?? 0) - (a.trashedAt ?? 0)),
    [store.notes]
  );

  return (
    <div>
      <h2 className="page-title">سطل بازیافت</h2>
      <p className="page-sub">
        یادداشت‌های حذف‌شده ۳۰ روز نگه‌داری می‌شوند و سپس به‌صورت خودکار پاک می‌شوند.
        {list.length > 0 && ` (${faNum(list.length)} یادداشت)`}
      </p>

      {list.length > 0 && (
        <button
          className="btn danger"
          style={{ marginBottom: 16 }}
          onClick={() =>
            setConfirm({
              title: 'خالی کردن سطل بازیافت؟',
              sub: 'همه یادداشت‌های داخل سطل برای همیشه حذف می‌شوند و قابل بازیابی نخواهند بود.',
              confirmLabel: 'حذف همیشگی',
              danger: true,
              onConfirm: () => void store.emptyTrash()
            })
          }
        >
          <Icon name="delete_forever" size={20} />
          خالی کردن سطل
        </button>
      )}

      <div className="list-rows">
        {list.map((n) => (
          <div className="cat-card" key={n.id}>
            <div className="cat-icon" style={{ background: 'var(--surface2)', color: 'var(--text3)' }}>
              <Icon name={n.locked ? 'lock' : 'sticky_note_2'} />
            </div>
            <div className="info" style={{ cursor: n.locked ? 'default' : 'pointer' }} onClick={() => !n.locked && onOpenNote(n)}>
              <div className="name">{n.locked ? 'یادداشت قفل‌شده' : n.title || 'بدون عنوان'}</div>
              <div className="sub">{!n.locked && (n.body || (n.items ?? []).length ? 'محتوا قابل مشاهده است' : 'بدون متن')}</div>
            </div>
            <button className="icon-btn" onClick={() => void store.restoreNote(n.id)} title="بازیابی">
              <Icon name="restore_from_trash" size={20} />
            </button>
            <button
              className="icon-btn danger"
              onClick={() =>
                setConfirm({
                  title: 'حذف همیشگی؟',
                  sub: 'این یادداشت برای همیشه پاک می‌شود و دیگر قابل بازیابی نیست.',
                  confirmLabel: 'حذف همیشگی',
                  danger: true,
                  onConfirm: () => void store.deleteForever(n.id)
                })
              }
              title="حذف همیشگی"
            >
              <Icon name="delete_forever" size={20} />
            </button>
          </div>
        ))}
        {list.length === 0 && (
          <div className="empty">
            <Icon name="delete_sweep" size={56} />
            <div className="t">سطل بازیافت خالی است</div>
            <div className="s">یادداشت‌های حذف‌شده ابتدا اینجا می‌روند و تا ۳۰ روز قابل بازیابی هستند.</div>
          </div>
        )}
      </div>

      {confirm && <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />}
    </div>
  );
}
