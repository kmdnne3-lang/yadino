import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../lib/store';
import type { ChecklistItem, Note } from '../lib/types';
import { NOTE_COLORS, colorHex } from '../lib/types';
import {
  faDateTime,
  faNum,
  faReminderLabel,
  fileToDataUrl,
  localInputToTs,
  relReminder,
  tsToLocalInput,
  uid
} from '../lib/utils';
import { exportNotePdf, exportNoteTxt } from '../lib/exporters';
import { Icon } from './ui';

type SaveState = 'idle' | 'saving' | 'saved';

interface Props {
  noteId: string;
  onClose: () => void;
  onNeedPin: (title: string, sub: string, onDone: (pin: string) => Promise<boolean>) => void;
  onImageClick: (src: string) => void;
  onManageCategories: () => void;
}

interface ReminderDraft {
  input: string;
}

export function Editor({ noteId, onClose, onNeedPin, onImageClick, onManageCategories }: Props) {
  const store = useStore();
  const { notes, categories, decrypted } = store;

  const note = useMemo(() => notes.find((n) => n.id === noteId), [notes, noteId]);
  const content = note?.locked ? decrypted[noteId] : note;

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [type, setType] = useState<'text' | 'checklist'>('text');
  const [color, setColor] = useState('default');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [images, setImages] = useState<Note['images']>([]);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [menuOpen, setMenuOpen] = useState(false);
  const [catMenuOpen, setCatMenuOpen] = useState(false);
  const [newItem, setNewItem] = useState('');
  const [exporting, setExporting] = useState(false);
  const [remSheetOpen, setRemSheetOpen] = useState(false);
  const [remDraft, setRemDraft] = useState<ReminderDraft>({ input: '' });

  const fileRef = useRef<HTMLInputElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const initialized = useRef(false);
  const dirtyRef = useRef(false);
  const storeRef = useRef(store);
  const noteRef = useRef<Note | null>(null);
  const draftRef = useRef({
    title: '',
    body: '',
    items: [] as ChecklistItem[],
    type: 'text' as 'text' | 'checklist',
    color: 'default',
    categoryId: null as string | null,
    images: [] as Note['images']
  });

  /* همگام‌سازی refها در هر رندر تا ذخیره خودکار همیشه از آخرین وضعیت استفاده کند */
  storeRef.current = store;
  noteRef.current = note ?? null;
  draftRef.current = { title, body, items, type, color, categoryId, images };

  /* مقداردهی اولیه از داده‌های ذخیره‌شده */
  useEffect(() => {
    if (initialized.current || !note || !content) return;
    initialized.current = true;
    setTitle(note.locked ? content.title : note.title);
    setBody(note.locked ? content.body : note.body);
    setItems((note.locked ? content.items : note.items) ?? []);
    setType(note.type);
    setColor(note.color);
    setCategoryId(note.categoryId);
    setImages(note.images);
  }, [note, content]);

  /* ذخیره خودکار با تأخیر */
  const buildNote = (): Note | null => {
    const n0 = noteRef.current;
    if (!n0) return null;
    const d = draftRef.current;
    return {
      ...n0,
      type: d.type,
      title: d.title,
      body: d.body,
      items: d.type === 'checklist' ? d.items : undefined,
      color: d.color,
      categoryId: d.categoryId,
      images: d.images,
      updatedAt: Date.now()
    };
  };

  const flush = async () => {
    const n = buildNote();
    if (!n) return;
    setSaveState('saving');
    await storeRef.current.saveNote(n);
    dirtyRef.current = false;
    setSaveState('saved');
  };

  const markDirty = () => {
    dirtyRef.current = true;
    setSaveState('saving');
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => void flush(), 600);
  };

  /* ذخیره هنگام بستن ویرایشگر — فقط اگر تغییر واقعی وجود داشته باشد و یادداشت قفل نباشد */
  useEffect(() => {
    return () => {
      clearTimeout(timerRef.current);
      const n0 = noteRef.current;
      if (!dirtyRef.current || !n0 || n0.locked) return;
      const n = buildNote();
      if (n) void storeRef.current.saveNote(n);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!note || (note.locked && !decrypted[noteId])) {
    return (
      <div className="editor">
        <div className="ed-top">
          <button className="icon-btn" onClick={onClose} title="بازگشت">
            <Icon name="arrow_forward" />
          </button>
        </div>
        <div className="ed-body" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <button className="btn outline" onClick={onClose}>
            بستن
          </button>
        </div>
      </div>
    );
  }

  const cat = categories.find((c) => c.id === categoryId);
  const rem = note.reminder ?? null;

  const addImages = async (files: FileList | null) => {
    if (!files?.length) return;
    const added: Note['images'] = [];
    for (const f of Array.from(files)) {
      if (!f.type.startsWith('image/')) continue;
      const dataUrl = await fileToDataUrl(f);
      added.push({ id: uid(), dataUrl, name: f.name });
    }
    setImages((prev) => [...prev, ...added]);
    markDirty();
    if (fileRef.current) fileRef.current.value = '';
  };

  const addItem = () => {
    const t = newItem.trim();
    if (!t) return;
    setItems((prev) => [...prev, { id: uid(), text: t, done: false }]);
    setNewItem('');
    markDirty();
  };

  const changeType = (t: 'text' | 'checklist') => {
    if (t === type) return;
    if (t === 'checklist') {
      const lines = body
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length && items.length === 0) {
        setItems(lines.map((l) => ({ id: uid(), text: l, done: false })));
        setBody('');
      }
    } else {
      if (items.length && !body.trim()) {
        setBody(items.map((i) => i.text).join('\n'));
        setItems([]);
      }
    }
    setType(t);
    markDirty();
  };

  const handleLockToggle = () => {
    const target = !note.locked;
    onNeedPin(
      target ? 'قفل‌گذاری یادداشت' : 'برداشتن قفل یادداشت',
      target ? 'برای رمزنگاری محتوای این یادداشت، رمز عبور را وارد کنید.' : 'برای رمزگشایی محتوای این یادداشت، رمز عبور را وارد کنید.',
      async (pin) => {
        clearTimeout(timerRef.current);
        const n = buildNote();
        if (n) await store.saveNote(n);
        dirtyRef.current = false;
        const ok = await store.setNoteLocked(note.id, target, pin);
        if (ok) {
          if (target) onClose();
          // قفل برداشته شد؛ محتوا در decrypted به‌روز شده است
        }
        return ok;
      }
    );
  };

  const doExport = async (kind: 'txt' | 'pdf') => {
    setMenuOpen(false);
    const n = buildNote();
    if (!n) return;
    if (n.type === 'checklist' && items.length) n.items = items;
    try {
      setExporting(true);
      if (kind === 'txt') exportNoteTxt(n, categories);
      else await exportNotePdf(n, categories);
      store.toast('خروجی آماده شد', 'success');
    } catch (e) {
      store.toast('خطا در ساخت خروجی', 'error');
      console.error(e);
    } finally {
      setExporting(false);
    }
  };

  /* ---------- یادآوری ---------- */
  const openRemSheet = () => {
    setRemDraft({ input: rem && rem.enabled ? tsToLocalInput(rem.time) : tsToLocalInput(Date.now() + 3_600_000) });
    setRemSheetOpen(true);
    setMenuOpen(false);
    setCatMenuOpen(false);
  };

  const presetReminders = () => {
    const h = 3_600_000;
    const d = 86_400_000;
    const mk = (label: string, icon: string, time: number) => ({ label, icon, time });
    const tonight = () => {
      const t = new Date();
      t.setHours(21, 0, 0, 0);
      if (t.getTime() <= Date.now()) t.setDate(t.getDate() + 1);
      return t.getTime();
    };
    const tomorrow9 = () => {
      const t = new Date();
      t.setDate(t.getDate() + 1);
      t.setHours(9, 0, 0, 0);
      return t.getTime();
    };
    return [
      mk('۱ ساعت دیگر', 'schedule', Date.now() + h),
      mk('۳ ساعت دیگر', 'schedule', Date.now() + 3 * h),
      mk('امشب ۲۱:۰۰', 'nights_stay', tonight()),
      mk('فردا ۹ صبح', 'wb_twilight', tomorrow9()),
      mk('هفته بعد', 'event', Date.now() + 7 * d)
    ];
  };

  const saveReminderFromSheet = async () => {
    const ts = localInputToTs(remDraft.input);
    if (ts === null) {
      store.toast('زمان یادآوری را انتخاب کنید', 'error');
      return;
    }
    if (ts <= Date.now() - 60_000) {
      store.toast('زمان یادآوری باید در آینده باشد', 'error');
      return;
    }
    setRemSheetOpen(false);
    clearTimeout(timerRef.current);
    const n = buildNote();
    if (n) await store.saveNote(n);
    dirtyRef.current = false;
    await store.setReminder(note.id, ts);
    await store.requestNotifPermission();
  };

  const removeReminder = async () => {
    setRemSheetOpen(false);
    await store.setReminder(note.id, null);
  };

  const quickSetReminder = async (ts: number) => {
    setRemSheetOpen(false);
    clearTimeout(timerRef.current);
    const n = buildNote();
    if (n) await store.saveNote(n);
    dirtyRef.current = false;
    await store.setReminder(note.id, ts);
    await store.requestNotifPermission();
  };

  const doneCount = items.filter((i) => i.done).length;

  return (
    <div className="editor">
      <div className="ed-top">
        <button className="icon-btn" onClick={onClose} title="بازگشت">
          <Icon name="arrow_forward" />
        </button>
        <div className={`save-state ${saveState === 'idle' ? '' : saveState}`}>
          <span className="dot" />
          {saveState === 'saving' ? 'در حال ذخیره…' : saveState === 'saved' ? 'ذخیره شد' : 'ذخیره خودکار'}
        </div>
        <div style={{ flex: 1 }} />
        <button
          className={`icon-btn${note.pinned ? ' toned' : ''}`}
          onClick={() => void store.togglePin(note.id)}
          title="سنجاق کردن"
        >
          <Icon name="push_pin" />
        </button>
        <button className={`icon-btn${note.locked ? ' toned' : ''}`} onClick={handleLockToggle} title="قفل">
          <Icon name={note.locked ? 'lock_open' : 'lock'} />
        </button>
        <div style={{ position: 'relative' }}>
          <button className="icon-btn" onClick={() => setMenuOpen((v) => !v)} title="گزینه‌های بیشتر">
            <Icon name="more_vert" />
          </button>
          {menuOpen && (
            <div className="menu-pop" style={{ top: 50 }}>
              <button className="menu-item" onClick={() => void doExport('txt')} disabled={exporting}>
                <Icon name="description" />
                خروجی TXT
              </button>
              <button className="menu-item" onClick={() => void doExport('pdf')} disabled={exporting}>
                <Icon name="picture_as_pdf" />
                خروجی PDF
              </button>
              <button
                className="menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  void store.toggleArchive(note.id).then(onClose);
                }}
              >
                <Icon name={note.archived ? 'unarchive' : 'archive'} />
                {note.archived ? 'خروج از آرشیو' : 'آرشیو کردن'}
              </button>
              <button
                className="menu-item danger"
                onClick={() => {
                  setMenuOpen(false);
                  clearTimeout(timerRef.current);
                  dirtyRef.current = false;
                  void store.trashNote(note.id).then(onClose);
                }}
              >
                <Icon name="delete" />
                حذف به سطل بازیافت
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="ed-body">
        <input
          className="ed-title-input"
          placeholder="عنوان یادداشت"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            markDirty();
          }}
        />

        {rem && (
          <button className={`rem-bar${rem.time <= Date.now() ? ' due' : ''}${rem.enabled ? '' : ' off'}`} onClick={openRemSheet}>
            <Icon name={rem.time <= Date.now() ? 'notifications_active' : 'alarm'} size={17} />
            <span className="t">
              {rem.enabled ? `یادآوری: ${faReminderLabel(rem.time)}` : 'یادآوری متوقف‌شده'}
              <span className="s">{rem.enabled ? relReminder(rem.time) : 'برای فعال‌سازی لمس کنید'}</span>
            </span>
            <span
              className="rem-x"
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                void removeReminder();
              }}
              onKeyDown={(e) => e.key === 'Enter' && void removeReminder()}
              title="حذف یادآوری"
            >
              <Icon name="close" size={16} />
            </span>
          </button>
        )}

        <div className="ed-toolbar">
          <div className="seg">
            <button className={`seg-btn${type === 'text' ? ' active' : ''}`} onClick={() => changeType('text')}>
              <Icon name="notes" size={17} />
              متن
            </button>
            <button className={`seg-btn${type === 'checklist' ? ' active' : ''}`} onClick={() => changeType('checklist')}>
              <Icon name="checklist" size={17} />
              چک‌لیست
            </button>
          </div>

          <div className="cat-select">
            <button className="cat-pill" onClick={() => setCatMenuOpen((v) => !v)}>
              {cat ? (
                <>
                  <span className="dot" style={{ background: colorHex(cat.color) }} />
                  {cat.name}
                </>
              ) : (
                <>
                  <Icon name="label" size={17} />
                  دسته‌بندی
                </>
              )}
            </button>
            {catMenuOpen && (
              <div className="cat-menu">
                <button
                  className="menu-item"
                  onClick={() => {
                    setCategoryId(null);
                    setCatMenuOpen(false);
                    markDirty();
                  }}
                >
                  <Icon name="block" />
                  بدون دسته
                </button>
                {categories.map((c) => (
                  <button
                    key={c.id}
                    className="menu-item"
                    onClick={() => {
                      setCategoryId(c.id);
                      setCatMenuOpen(false);
                      markDirty();
                    }}
                  >
                    <span className="dot" style={{ width: 10, height: 10, borderRadius: 99, background: colorHex(c.color), display: 'inline-block', marginInlineEnd: 2 }} />
                    {c.name}
                  </button>
                ))}
                <button
                  className="menu-item"
                  onClick={() => {
                    setCatMenuOpen(false);
                    onManageCategories();
                  }}
                >
                  <Icon name="tune" />
                  مدیریت دسته‌بندی‌ها
                </button>
              </div>
            )}
          </div>

          <div className="tool-group" title="رنگ یادداشت">
            {NOTE_COLORS.map((c) => (
              <button
                key={c.id}
                className={`swatch${color === c.id ? ' selected' : ''}`}
                style={{ background: c.hex }}
                onClick={() => {
                  setColor(c.id);
                  markDirty();
                }}
                title={c.label}
                aria-label={c.label}
              />
            ))}
          </div>
        </div>

        {type === 'text' ? (
          <textarea
            className="ed-textarea"
            placeholder="یادداشت خود را بنویسید…"
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              markDirty();
            }}
          />
        ) : (
          <div className="checklist">
            {items.map((it) => (
              <div key={it.id} className={`check-row${it.done ? ' done' : ''}`}>
                <button
                  className="check-circle"
                  onClick={() => {
                    setItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)));
                    markDirty();
                  }}
                  aria-label="تغییر وضعیت"
                >
                  {it.done && <Icon name="check" size={16} />}
                </button>
                <input
                  className="check-text"
                  value={it.text}
                  onChange={(e) => {
                    setItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, text: e.target.value } : x)));
                    markDirty();
                  }}
                />
                <button
                  className="check-row-del"
                  onClick={() => {
                    setItems((prev) => prev.filter((x) => x.id !== it.id));
                    markDirty();
                  }}
                  title="حذف مورد"
                >
                  <Icon name="close" />
                </button>
              </div>
            ))}
            <div className="check-add">
              <Icon name="add" size={20} />
              <input
                placeholder="مورد جدید… (Enter برای افزودن)"
                value={newItem}
                onChange={(e) => setNewItem(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addItem()}
              />
            </div>
            {items.length > 0 && (
              <>
                <div className="card-progress" style={{ marginTop: 4 }}>
                  <i style={{ width: `${Math.round((doneCount / items.length) * 100)}%` }} />
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text3)', padding: '4px 10px' }}>
                  {faNum(doneCount)} از {faNum(items.length)} انجام شد
                </div>
              </>
            )}
          </div>
        )}

        <div className="ed-images">
          {images.map((img) => (
            <div className="img-thumb" key={img.id}>
              <img src={img.dataUrl} alt={img.name ?? 'تصویر'} onClick={() => onImageClick(img.dataUrl)} />
              <button
                className="img-del"
                onClick={() => {
                  setImages((prev) => prev.filter((x) => x.id !== img.id));
                  markDirty();
                }}
                title="حذف تصویر"
              >
                <Icon name="close" size={15} />
              </button>
            </div>
          ))}
          <button className="img-add" onClick={() => fileRef.current?.click()}>
            <Icon name="add_photo_alternate" size={24} />
            افزودن تصویر
          </button>
          <input ref={fileRef} type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={(e) => void addImages(e.target.files)} />
        </div>

        <div className="ed-meta">
          <span>
            <Icon name="schedule" size={14} />
            ایجاد: {faDateTime(note.createdAt)}
          </span>
          <span>
            <Icon name="edit" size={14} />
            ویرایش: {faDateTime(note.updatedAt)}
          </span>
        </div>
      </div>

      {/* نوار ابزار پایین — اپلیکیشنی */}
      <div className="ed-actions">
        <button className={`ed-act${rem ? ' active' : ''}`} onClick={openRemSheet}>
          <Icon name={rem ? 'alarm_on' : 'alarm_add'} />
          یادآوری
        </button>
        <button className="ed-act" onClick={() => fileRef.current?.click()}>
          <Icon name="add_photo_alternate" />
          تصویر
        </button>
        <button
          className="ed-act"
          onClick={() => {
            const t = type === 'text' ? 'checklist' : 'text';
            changeType(t);
          }}
        >
          <Icon name={type === 'checklist' ? 'notes' : 'checklist'} />
          {type === 'checklist' ? 'متن ساده' : 'چک‌لیست'}
        </button>
        <button className="ed-act" onClick={() => void doExport('txt')} disabled={exporting}>
          <Icon name="description" />
          TXT
        </button>
        <button className="ed-act" onClick={() => void doExport('pdf')} disabled={exporting}>
          <Icon name="picture_as_pdf" />
          PDF
        </button>
      </div>

      {/* ---------- شیت یادآوری ---------- */}
      {remSheetOpen && (
        <div className="sheet-overlay" onMouseDown={(e) => e.target === e.currentTarget && setRemSheetOpen(false)}>
          <div className="sheet">
            <div className="sheet-grab" />
            <h3 className="sheet-title">
              <Icon name="alarm_add" />
              تنظیم یادآوری
            </h3>

            <label className="field-label">زمان یادآوری</label>
            <input
              className="input"
              type="datetime-local"
              value={remDraft.input}
              onChange={(e) => setRemDraft({ input: e.target.value })}
            />

            <label className="field-label">انتخاب سریع</label>
            <div className="preset-grid">
              {presetReminders().map((p) => (
                <button key={p.label} className="preset-btn" onClick={() => setRemDraft({ input: tsToLocalInput(p.time) })}>
                  <Icon name={p.icon} size={17} />
                  {p.label}
                </button>
              ))}
            </div>

            <div className="modal-actions">
              <button className="btn filled" onClick={() => void saveReminderFromSheet()}>
                <Icon name="check" size={18} />
                ذخیره یادآوری
              </button>
              {rem && (
                <button className="btn danger" onClick={() => void removeReminder()}>
                  <Icon name="notifications_off" size={18} />
                  حذف
                </button>
              )}
              <button className="btn outline" onClick={() => setRemSheetOpen(false)}>
                انصراف
              </button>
            </div>
            <p className="sheet-hint">
              <Icon name="info" size={15} />
              وقتی زمان سررسید برسد (و برنامه باز یا در پس‌زمینه باشد)، اعلان یادآوری نمایش داده می‌شود.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
