export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface NoteImage {
  id: string;
  dataUrl: string;
  name?: string;
}

export interface EncPayload {
  iv: string;
  data: string;
}

export interface NoteReminder {
  /** زمان سررسید (epoch ms) */
  time: number;
  enabled: boolean;
  /** آیا قبلاً اعلام شده است */
  fired: boolean;
}

export interface Note {
  id: string;
  type: 'text' | 'checklist';
  title: string;
  body: string;
  items?: ChecklistItem[];
  images: NoteImage[];
  color: string;
  categoryId: string | null;
  pinned: boolean;
  archived: boolean;
  trashedAt: number | null;
  locked: boolean;
  reminder?: NoteReminder | null;
  enc?: EncPayload;
  createdAt: number;
  updatedAt: number;
}

export interface Category {
  id: string;
  name: string;
  color: string;
  icon: string;
  createdAt: number;
}

export interface Settings {
  theme: 'light' | 'dark' | 'system';
  primary: string;
  fontSize: 'small' | 'medium' | 'large' | 'xlarge';
  showAds: boolean;
  adCode: string;
  view: 'grid' | 'list';
}

export interface Security {
  enabled: boolean;
  pinHash: string;
  salt: string;
  biometricEnrolled: boolean;
  credentialIds: string[];
}

export interface BackupFile {
  app: 'yadino';
  version: 1;
  exportedAt: number;
  notes: Note[];
  categories: Category[];
  settings?: Settings;
  security?: Security | null;
}

export interface ToastMsg {
  id: string;
  text: string;
  type: 'info' | 'success' | 'error';
}

export type ViewId = 'notes' | 'reminders' | 'categories' | 'archive' | 'trash' | 'settings';

export const NOTE_COLORS = [
  { id: 'default', label: 'پیش‌فرض', hex: '#9E9AA7' },
  { id: 'red', label: 'قرمز', hex: '#EF5350' },
  { id: 'orange', label: 'نارنجی', hex: '#FB8C00' },
  { id: 'yellow', label: 'زرد', hex: '#EAB308' },
  { id: 'green', label: 'سبز', hex: '#22C55E' },
  { id: 'teal', label: 'فیروزه‌ای', hex: '#14B8A6' },
  { id: 'blue', label: 'آبی', hex: '#3B82F6' },
  { id: 'purple', label: 'بنفش', hex: '#8B5CF6' },
  { id: 'pink', label: 'صورتی', hex: '#EC4899' }
] as const;

export const colorHex = (id: string): string =>
  NOTE_COLORS.find((c) => c.id === id)?.hex ?? NOTE_COLORS[0].hex;

export const PRIMARY_COLORS = [
  { id: 'violet', label: 'بنفش', hex: '#7C3AED' },
  { id: 'indigo', label: 'نیلی', hex: '#4F46E5' },
  { id: 'blue', label: 'آبی', hex: '#2563EB' },
  { id: 'teal', label: 'فیروزه‌ای', hex: '#0D9488' },
  { id: 'green', label: 'سبز', hex: '#059669' },
  { id: 'rose', label: 'سرخابی', hex: '#E11D48' },
  { id: 'orange', label: 'نارنجی', hex: '#EA580C' }
] as const;

export const CATEGORY_COLORS = NOTE_COLORS.filter((c) => c.id !== 'default') as unknown as ReadonlyArray<{ id: string; label: string; hex: string }>;

export const CATEGORY_ICONS = [
  'work', 'person', 'shopping_bag', 'lightbulb', 'favorite', 'home',
  'school', 'music_note', 'photo_camera', 'code', 'fitness_center', 'flight',
  'restaurant', 'menu_book', 'payments', 'health_and_safety'
] as const;
