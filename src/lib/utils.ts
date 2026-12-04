export const uid = (): string =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

export const toFaDigits = (s: string): string =>
  s.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

export const faNum = (n: number): string => toFaDigits(String(n));

const dateFmt = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' });
const dateFullFmt = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'full' });
const timeFmt = new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' });

export const faDate = (ts: number): string => dateFmt.format(new Date(ts));
export const faDateFull = (ts: number): string => dateFullFmt.format(new Date(ts));
export const faTime = (ts: number): string => timeFmt.format(new Date(ts));
export const faDateTime = (ts: number): string => `${faDate(ts)} ساعت ${faTime(ts)}`;

export function relTime(ts: number): string {
  const diff = Date.now() - ts;
  const m = 60_000;
  const h = 3_600_000;
  const d = 86_400_000;
  if (diff < m) return 'همین حالا';
  if (diff < h) return `${faNum(Math.floor(diff / m))} دقیقه پیش`;
  if (diff < d) return `${faNum(Math.floor(diff / h))} ساعت پیش`;
  if (diff < 30 * d) return `${faNum(Math.floor(diff / d))} روز پیش`;
  return faDate(ts);
}

export function debounce<F extends (...args: any[]) => void>(fn: F, ms: number): (...args: Parameters<F>) => void {
  let t: ReturnType<typeof setTimeout> | undefined;
  return (...args: Parameters<F>) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

export async function fileToDataUrl(file: File, maxDim = 1280, quality = 0.82): Promise<string> {
  const dataUrl = await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(file);
  });
  if (file.type === 'image/gif' || file.type === 'image/svg+xml') return dataUrl;
  return new Promise<string>((res) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      if (scale === 1 && dataUrl.length < 400_000) return res(dataUrl);
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * scale));
      c.height = Math.max(1, Math.round(img.height * scale));
      const ctx = c.getContext('2d');
      if (!ctx) return res(dataUrl);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      res(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => res(dataUrl);
    img.src = dataUrl;
  });
}

export function download(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function sanitizeName(s: string): string {
  return (s || 'yadino').replace(/[\\/:*?"<>|\n\r]/g, '-').slice(0, 60).trim() || 'yadino';
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
