import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { dbDelete, dbGet, dbGetAll, dbPut, dbPutKV } from './db';
import { decryptJson, encryptJson, makeVerifier, randomHex, verifyPin, verifyBiometric } from './security';
import { uid } from './utils';
import { faReminderLabel } from './utils';
import type { BackupFile, Category, Note, NoteReminder, Settings, Security, ToastMsg } from './types';

const SESSION_KEY = 'yadino_session';
const TRASH_TTL = 30 * 86_400_000;

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  primary: 'violet',
  fontSize: 'medium',
  showAds: true,
  adCode: '',
  view: 'grid'
};

const DEFAULT_CATEGORIES: Array<Omit<Category, 'createdAt'>> = [
  { id: 'c-work', name: 'کار', color: 'blue', icon: 'work' },
  { id: 'c-personal', name: 'شخصی', color: 'green', icon: 'person' },
  { id: 'c-shopping', name: 'خرید', color: 'orange', icon: 'shopping_bag' },
  { id: 'c-ideas', name: 'ایده‌ها', color: 'purple', icon: 'lightbulb' }
];

export interface DecryptedContent {
  title: string;
  body: string;
  items?: Note['items'];
}

interface StoreCtx {
  ready: boolean;
  notes: Note[];
  categories: Category[];
  settings: Settings;
  security: Security | null;
  unlocked: boolean;
  hasPin: boolean;
  toasts: ToastMsg[];
  decrypted: Record<string, DecryptedContent>;

  createNote: (init?: Partial<Note>) => Promise<Note>;
  saveNote: (note: Note) => Promise<void>;
  trashNote: (id: string) => Promise<void>;
  restoreNote: (id: string) => Promise<void>;
  deleteForever: (id: string) => Promise<void>;
  emptyTrash: () => Promise<void>;
  togglePin: (id: string) => Promise<void>;
  toggleArchive: (id: string) => Promise<void>;
  setNoteLocked: (id: string, locked: boolean, pin: string) => Promise<boolean>;
  setReminder: (id: string, time: number | null) => Promise<void>;
  toggleReminderPause: (id: string) => Promise<void>;
  requestNotifPermission: () => Promise<boolean>;

  saveCategory: (cat: Category) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;

  updateSettings: (patch: Partial<Settings>) => Promise<void>;

  setupSecurity: (pin: string) => Promise<void>;
  changePin: (pin: string) => Promise<void>;
  clearSecurity: (pin: string) => Promise<boolean>;
  unlockApp: (pin: string) => Promise<boolean>;
  unlockAppBiometric: () => Promise<boolean>;
  lockApp: () => void;
  enrollBiometricNow: () => Promise<boolean>;

  toast: (text: string, type?: ToastMsg['type']) => void;
  dismissToast: (id: string) => void;
  restoreBackup: (data: BackupFile) => Promise<void>;
  revealNote: (id: string, pin: string) => Promise<boolean>;
}

const Ctx = createContext<StoreCtx | null>(null);
export const useStore = (): StoreCtx => {
  const v = useContext(Ctx);
  if (!v) throw new Error('Store not mounted');
  return v;
};

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [notes, setNotes] = useState<Note[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [security, setSecurity] = useState<Security | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [pin, setPin] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMsg[]>([]);
  const [decrypted, setDecrypted] = useState<Record<string, DecryptedContent>>({});
  const loadedRef = useRef(false);
  const notesRef = useRef<Note[]>([]);

  const toast = useCallback((text: string, type: ToastMsg['type'] = 'info') => {
    const id = uid();
    setToasts((t) => [...t, { id, text, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((t) => t.filter((x) => x.id !== id));
  }, []);

  /* ---------- بارگذاری اولیه ---------- */
  useEffect(() => {
    if (loadedRef.current) return;
    loadedRef.current = true;
    (async () => {
      try {
        const [n, c, s, sec] = await Promise.all([
          dbGetAll<Note>('notes'),
          dbGetAll<Category>('categories'),
          dbGet<Settings>('kv', 'settings'),
          dbGet<Security>('kv', 'security')
        ]);

        // پاک‌سازی خودکار سطل زباله (بیش از ۳۰ روز)
        const now = Date.now();
        const keep: Note[] = [];
        for (const note of n) {
          if (note.trashedAt && now - note.trashedAt > TRASH_TTL) await dbDelete('notes', note.id);
          else keep.push(note);
        }
        notesRef.current = keep;
        setNotes(keep);

        if (!c.length) {
          const seeded = DEFAULT_CATEGORIES.map((x) => ({ ...x, createdAt: now }));
          for (const cat of seeded) await dbPut('categories', cat);
          setCategories(seeded);
        } else {
          setCategories(c);
        }

        if (s) setSettings({ ...DEFAULT_SETTINGS, ...s });
        else await dbPutKV('settings', DEFAULT_SETTINGS);

        if (sec?.enabled) {
          setSecurity(sec);
          if (sessionStorage.getItem(SESSION_KEY) === '1') setUnlocked(true);
        }
      } catch (e) {
        console.error('load error', e);
        toast('خطا در بارگذاری داده‌ها', 'error');
      } finally {
        setReady(true);
      }
    })();
  }, [toast]);

  const persistSettings = useCallback(async (next: Settings) => {
    setSettings(next);
    await dbPutKV('settings', next);
  }, []);

  const updateSettings = useCallback(
    async (patch: Partial<Settings>) => {
      await persistSettings({ ...settings, ...patch });
    },
    [settings, persistSettings]
  );

  /* ---------- یادداشت‌ها ---------- */
  const putNote = useCallback(async (note: Note) => {
    await dbPut('notes', note);
    const list = notesRef.current;
    const i = list.findIndex((x) => x.id === note.id);
    let next: Note[];
    if (i === -1) next = [note, ...list];
    else {
      next = list.slice();
      next[i] = note;
    }
    notesRef.current = next;
    setNotes(next);
  }, []);

  const createNote = useCallback(
    async (init?: Partial<Note>): Promise<Note> => {
      const now = Date.now();
      const note: Note = {
        id: uid(),
        type: 'text',
        title: '',
        body: '',
        items: undefined,
        images: [],
        color: 'default',
        categoryId: null,
        pinned: false,
        archived: false,
        trashedAt: null,
        locked: false,
        createdAt: now,
        updatedAt: now,
        ...init
      };
      await putNote(note);
      return note;
    },
    [putNote]
  );

  const saveNote = useCallback(
    async (note: Note) => {
      let toSave = note;
      if (note.locked) {
        if (pin != null) {
          const payload = await encryptJson({ title: note.title, body: note.body, items: note.items }, pin, security?.salt ?? '');
          toSave = {
            ...note,
            title: '',
            body: '',
            items: undefined,
            enc: payload
          };
        }
        // اگر PIN در حافظه نیست، محتوای موجود (رمزنگاری‌شده) دست‌نخورده می‌ماند
      }
      await putNote(toSave);
    },
    [pin, security, putNote]
  );

  const trashNote = useCallback(
    async (id: string) => {
      const n = notesRef.current.find((x) => x.id === id);
      if (!n) return;
      await putNote({ ...n, trashedAt: Date.now(), pinned: false });
      toast('یادداشت به سطل بازیافت منتقل شد', 'success');
    },
    [putNote, toast]
  );

  const restoreNote = useCallback(
    async (id: string) => {
      const n = notesRef.current.find((x) => x.id === id);
      if (!n) return;
      await putNote({ ...n, trashedAt: null });
      toast('یادداشت بازیابی شد', 'success');
    },
    [putNote, toast]
  );

  const deleteForever = useCallback(
    async (id: string) => {
      await dbDelete('notes', id);
      setNotes((list) => list.filter((x) => x.id !== id));
      toast('یادداشت برای همیشه حذف شد', 'success');
    },
    [toast]
  );

  const emptyTrash = useCallback(async () => {
    const trashIds = notesRef.current.filter((n) => n.trashedAt).map((n) => n.id);
    for (const id of trashIds) await dbDelete('notes', id);
    notesRef.current = notesRef.current.filter((n) => !n.trashedAt);
    setNotes(notesRef.current);
    toast('سطل بازیافت خالی شد', 'success');
  }, [toast]);

  const togglePin = useCallback(
    async (id: string) => {
      const n = notesRef.current.find((x) => x.id === id);
      if (!n) return;
      await putNote({ ...n, pinned: !n.pinned });
    },
    [putNote]
  );

  const toggleArchive = useCallback(
    async (id: string) => {
      const n = notesRef.current.find((x) => x.id === id);
      if (!n) return;
      await putNote({ ...n, archived: !n.archived, pinned: false });
      toast(n.archived ? 'یادداشت از آرشیو خارج شد' : 'یادداشت آرشیو شد', 'success');
    },
    [putNote, toast]
  );

  /* ---------- یادآوری‌ها ---------- */
  const setReminder = useCallback(
    async (id: string, time: number | null) => {
      const n = notesRef.current.find((x) => x.id === id);
      if (!n) return;
      if (time === null) {
        await putNote({ ...n, reminder: null });
        toast('یادآوری حذف شد', 'success');
        return;
      }
      const reminder: NoteReminder = { time, enabled: true, fired: false };
      await putNote({ ...n, reminder });
      toast(`یادآوری تنظیم شد: ${faReminderLabel(time)}`, 'success');
    },
    [putNote, toast]
  );

  const toggleReminderPause = useCallback(
    async (id: string) => {
      const n = notesRef.current.find((x) => x.id === id);
      if (!n?.reminder) return;
      const enabled = !n.reminder.enabled;
      await putNote({ ...n, reminder: { ...n.reminder, enabled, fired: enabled ? false : n.reminder.fired } });
      toast(enabled ? 'یادآوری فعال شد' : 'یادآوری متوقف شد', 'success');
    },
    [putNote, toast]
  );

  const requestNotifPermission = useCallback(async (): Promise<boolean> => {
    try {
      if (typeof Notification === 'undefined') return false;
      if (Notification.permission === 'granted') return true;
      if (Notification.permission === 'denied') return false;
      const r = await Notification.requestPermission();
      return r === 'granted';
    } catch {
      return false;
    }
  }, []);

  /* موتور یادآوری: هر ۲۰ ثانیه سررسیدها را بررسی می‌کند */
  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      const due = notesRef.current.filter(
        (n) => n.reminder && n.reminder.enabled && !n.reminder.fired && n.reminder.time <= now && !n.trashedAt
      );
      if (!due.length) return;
      for (const n of due) {
        void putNote({ ...n, reminder: n.reminder ? { ...n.reminder, fired: true } : null });
        const title = n.locked ? 'یادداشت قفل‌شده' : n.title || 'یادداشت بدون عنوان';
        toast(`⏰ یادآوری: ${title}`, 'info');
        try {
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            new Notification('یادآوری یادینو', { body: title, tag: `yadino-${n.id}`, dir: 'rtl', lang: 'fa' });
          }
        } catch {
          /* اعلان سیستم در دسترس نیست */
        }
      }
    };
    const iv = setInterval(tick, 20_000);
    tick();
    return () => clearInterval(iv);
  }, [putNote, toast]);

  const setNoteLocked = useCallback(
    async (id: string, locked: boolean, enteredPin: string): Promise<boolean> => {
      const n = notesRef.current.find((x) => x.id === id);
      if (!n || !security?.enabled) return false;
      const okPin = await verifyPin(enteredPin, security.salt, security.pinHash);
      if (!okPin) return false;
      setPin(enteredPin);
      if (locked) {
        const payload = await encryptJson({ title: n.title, body: n.body, items: n.items }, enteredPin, security.salt);
        await putNote({ ...n, locked: true, title: '', body: '', items: undefined, enc: payload });
        setDecrypted((d) => {
          const c = { ...d };
          delete c[id];
          return c;
        });
        toast('یادداشت قفل شد', 'success');
      } else {
        if (!n.enc) return false;
        try {
          const data = await decryptJson<DecryptedContent>(n.enc, enteredPin, security.salt);
          await putNote({ ...n, locked: false, title: data.title, body: data.body, items: data.items, enc: undefined });
          toast('قفل یادداشت برداشته شد', 'success');
        } catch {
          toast('رمزنگاشت نامعتبر است', 'error');
          return false;
        }
      }
      return true;
    },
    [security, putNote, toast]
  );

  const revealNote = useCallback(
    async (id: string, enteredPin: string): Promise<boolean> => {
      const n = notesRef.current.find((x) => x.id === id);
      if (!n || !security) return false;
      const ok = await verifyPin(enteredPin, security.salt, security.pinHash);
      if (!ok) return false;
      setPin(enteredPin);
      if (n.locked && n.enc) {
        try {
          const data = await decryptJson<DecryptedContent>(n.enc, enteredPin, security.salt);
          setDecrypted((d) => ({ ...d, [id]: data }));
        } catch {
          toast('رمز اشتباه است یا رمزنگاشت خراب شده', 'error');
          return false;
        }
      }
      return true;
    },
    [security, toast]
  );

  /* ---------- دسته‌بندی‌ها ---------- */
  const saveCategory = useCallback(
    async (cat: Category) => {
      await dbPut('categories', cat);
      setCategories((list) => {
        const i = list.findIndex((x) => x.id === cat.id);
        if (i === -1) return [...list, cat];
        const copy = list.slice();
        copy[i] = cat;
        return copy;
      });
    },
    []
  );

  const deleteCategory = useCallback(
    async (id: string) => {
      await dbDelete('categories', id);
      setCategories((list) => list.filter((c) => c.id !== id));
      const affected = notesRef.current.filter((n) => n.categoryId === id);
      for (const n of affected) await putNote({ ...n, categoryId: null });
      toast('دسته‌بندی حذف شد', 'success');
    },
    [putNote, toast]
  );

  /* ---------- امنیت ---------- */
  const persistSecurity = useCallback(async (sec: Security | null) => {
    setSecurity(sec);
    if (sec) await dbPutKV('security', sec);
    else await dbDelete('kv', 'security');
  }, []);

  const setupSecurity = useCallback(
    async (newPin: string) => {
      const salt = randomHex(16);
      const pinHash = await makeVerifier(newPin, salt);
      const sec: Security = { enabled: true, pinHash, salt, biometricEnrolled: false, credentialIds: [] };
      await persistSecurity(sec);
      setPin(newPin);
      setUnlocked(true);
      sessionStorage.setItem(SESSION_KEY, '1');
      toast('قفل برنامه فعال شد', 'success');
    },
    [persistSecurity, toast]
  );

  const changePin = useCallback(
    async (newPin: string) => {
      if (!security) return;
      const pinHash = await makeVerifier(newPin, security.salt);
      await persistSecurity({ ...security, pinHash });
      setPin(newPin);
      toast('رمز تغییر کرد', 'success');
    },
    [security, persistSecurity, toast]
  );

  const clearSecurity = useCallback(
    async (enteredPin: string): Promise<boolean> => {
      if (!security) return false;
      const ok = await verifyPin(enteredPin, security.salt, security.pinHash);
      if (!ok) return false;
      // رمزگشایی همه یادداشت‌های قفل‌شده قبل از غیرفعال‌سازی
      for (const n of notesRef.current.filter((x) => x.locked && x.enc)) {
        try {
          const data = await decryptJson<DecryptedContent>(n.enc!, enteredPin, security.salt);
          await putNote({ ...n, locked: false, title: data.title, body: data.body, items: data.items, enc: undefined });
        } catch {
          /* رمزگشایی ناموفق — یادداشت باقی می‌ماند */
        }
      }
      await persistSecurity(null);
      setPin(null);
      setUnlocked(false);
      setDecrypted({});
      sessionStorage.removeItem(SESSION_KEY);
      toast('قفل برنامه غیرفعال شد', 'success');
      return true;
    },
    [security, putNote, persistSecurity, toast]
  );

  const unlockApp = useCallback(
    async (enteredPin: string): Promise<boolean> => {
      if (!security) return false;
      const ok = await verifyPin(enteredPin, security.salt, security.pinHash);
      if (ok) {
        setPin(enteredPin);
        setUnlocked(true);
        sessionStorage.setItem(SESSION_KEY, '1');
      }
      return ok;
    },
    [security]
  );

  const unlockAppBiometric = useCallback(async (): Promise<boolean> => {
    if (!security || !security.biometricEnrolled) return false;
    for (const credId of security.credentialIds) {
      const r = await verifyBiometric(credId);
      if (r.ok) {
        setUnlocked(true);
        sessionStorage.setItem(SESSION_KEY, '1');
        return true;
      }
    }
    return false;
  }, [security]);

  const enrollBiometricNow = useCallback(async (): Promise<boolean> => {
    if (!security) return false;
    const { enrollBiometric } = await import('./security');
    const r = await enrollBiometric();
    if (r.ok && r.credentialId) {
      await persistSecurity({
        ...security,
        biometricEnrolled: true,
        credentialIds: [...security.credentialIds, r.credentialId]
      });
      toast('ورود با اثر انگشت فعال شد', 'success');
      return true;
    }
    toast(r.error ? `اثر انگشت ثبت نشد: ${r.error}` : 'اثر انگشت ثبت نشد', 'error');
    return false;
  }, [security, persistSecurity, toast]);

  const lockApp = useCallback(() => {
    setUnlocked(false);
    setPin(null);
    setDecrypted({});
    sessionStorage.removeItem(SESSION_KEY);
  }, []);

  /* ---------- پشتیبان‌گیری ---------- */
  const restoreBackup = useCallback(
    async (data: BackupFile) => {
      for (const n of notesRef.current) await dbDelete('notes', n.id);
      for (const c of categories) await dbDelete('categories', c.id);
      notesRef.current = [];
      setNotes([]);
      setCategories([]);
      for (const n of data.notes) await dbPut('notes', n);
      for (const c of data.categories) await dbPut('categories', c);
      setNotes(data.notes);
      setCategories(data.categories);
      if (data.settings) await persistSettings(data.settings);
      if (data.security !== undefined) await persistSecurity(data.security);
      setDecrypted({});
      toast('اطلاعات با موفقیت بازیابی شد', 'success');
    },
    [categories, persistSettings, persistSecurity, toast]
  );

  const value: StoreCtx = {
    ready,
    notes,
    categories,
    settings,
    security,
    unlocked,
    hasPin: pin != null,
    toasts,
    decrypted,
    createNote,
    saveNote,
    trashNote,
    restoreNote,
    deleteForever,
    emptyTrash,
    togglePin,
    toggleArchive,
    setNoteLocked,
    setReminder,
    toggleReminderPause,
    requestNotifPermission,
    saveCategory,
    deleteCategory,
    updateSettings,
    setupSecurity,
    changePin,
    clearSecurity,
    unlockApp,
    unlockAppBiometric,
    lockApp,
    enrollBiometricNow,
    toast,
    dismissToast,
    restoreBackup,
    revealNote
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
