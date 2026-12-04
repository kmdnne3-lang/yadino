import type { BackupFile, Category, Note } from './types';
import { download, escapeHtml, faDateTime, sanitizeName } from './utils';

const catName = (n: Note, cats: Category[]): string =>
  cats.find((c) => c.id === n.categoryId)?.name ?? 'بدون دسته';

function noteToText(n: Note, cats: Category[]): string {
  const lines: string[] = [
    n.locked ? 'یادداشت قفل‌شده' : n.title || 'بدون عنوان',
    '',
    `دسته‌بندی: ${catName(n, cats)}`,
    `ایجاد: ${faDateTime(n.createdAt)}`,
    `آخرین ویرایش: ${faDateTime(n.updatedAt)}`,
    '--------------------------------',
    ''
  ];
  if (n.locked) {
    lines.push('(محتوای این یادداشت رمزنگاری‌شده است و در خروجی قرار نگرفت.)');
  } else if (n.type === 'checklist') {
    for (const it of n.items ?? []) lines.push(`[${it.done ? 'انجام شد' : '     '}] ${it.text}`);
  } else {
    lines.push(n.body);
  }
  if (!n.locked && n.images.length) lines.push('', `[پیوست: ${n.images.length} تصویر]`);
  return lines.join('\n');
}

export function exportNoteTxt(n: Note, cats: Category[]): void {
  download(`${sanitizeName(n.locked ? 'locked-note' : n.title)}.txt`, new Blob([noteToText(n, cats)], { type: 'text/plain;charset=utf-8' }));
}

export function exportAllTxt(notes: Note[], cats: Category[]): void {
  const body = notes
    .map((n, i) => `${i + 1}) ${'-'.repeat(24)}\n${noteToText(n, cats)}`)
    .join('\n\n');
  const header = `یادینو — خروجی یادداشت‌ها\nتعداد: ${notes.length}\nتاریخ خروجی: ${faDateTime(Date.now())}\n\n`;
  download('yadino-notes.txt', new Blob([header + body], { type: 'text/plain;charset=utf-8' }));
}

export function exportBackup(data: BackupFile): void {
  const name = `yadino-backup-${new Date().toISOString().slice(0, 10)}.json`;
  download(name, new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
}

/** PDF با html2canvas + jsPDF — متن فارسی به‌صورت بومی در canvas رسم می‌شود */
export async function exportNotePdf(n: Note, cats: Category[]): Promise<void> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas'),
    import('jspdf')
  ]);
  await document.fonts.ready;

  const cat = cats.find((c) => c.id === n.categoryId);
  const holder = document.createElement('div');
  holder.setAttribute('dir', 'rtl');
  holder.style.cssText =
    'position:fixed;left:-10000px;top:0;width:794px;background:#ffffff;color:#1c1b21;font-family:Vazirmatn,Tahoma,sans-serif;direction:rtl;';

  const accent = '#7C3AED';
  let contentHtml = '';
  if (n.locked) {
    contentHtml = '<p style="color:#777;line-height:2;">(محتوای این یادداشت رمزنگاری‌شده است.)</p>';
  } else if (n.type === 'checklist') {
    contentHtml =
      '<ul style="list-style:none;padding:0;margin:0;">' +
      (n.items ?? [])
        .map(
          (it) =>
            `<li style="display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid #ececf2;">
              <span style="flex:none;width:16px;height:16px;border:1.6px solid #666;border-radius:4px;${it.done ? 'background:#666;' : ''}"></span>
              <span style="${it.done ? 'color:#999;text-decoration:line-through;' : ''}font-size:16px;">${escapeHtml(it.text)}</span>
            </li>`
        )
        .join('') +
      '</ul>';
  } else {
    contentHtml = `<p style="white-space:pre-wrap;line-height:2.1;font-size:16px;">${escapeHtml(n.body)}</p>`;
  }

  holder.innerHTML = `
    <div style="padding:48px 44px;">
      <div style="border-bottom:3px solid ${accent};padding-bottom:18px;margin-bottom:26px;">
        <h1 style="margin:0;font-size:30px;color:#111;">${escapeHtml(n.locked ? 'یادداشت قفل‌شده' : n.title || 'بدون عنوان')}</h1>
        <div style="color:#666;font-size:13px;margin-top:10px;line-height:1.9;">
          دسته‌بندی: ${escapeHtml(cat?.name ?? 'بدون دسته')}
          &nbsp;·&nbsp; ایجاد: ${faDateTime(n.createdAt)}
          &nbsp;·&nbsp; آخرین ویرایش: ${faDateTime(n.updatedAt)}
        </div>
      </div>
      ${contentHtml}
      <div style="margin-top:40px;padding-top:14px;border-top:1px solid #e5e5ec;color:#999;font-size:12px;text-align:center;">
        ساخته‌شده با یادینو
      </div>
    </div>`;
  document.body.appendChild(holder);

  const canvas = await html2canvas(holder, { scale: 2, backgroundColor: '#ffffff', useCORS: true });
  holder.remove();

  const pdf = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait' });
  const pageW = 595.28;
  const pageH = 841.89;
  const imgW = pageW;
  const imgH = (canvas.height * pageW) / canvas.width;
  const img = canvas.toDataURL('image/jpeg', 0.92);
  let y = 0;
  let page = 0;
  while (y < imgH - 1 && page < 40) {
    if (page > 0) pdf.addPage();
    pdf.addImage(img, 'JPEG', 0, -y, imgW, imgH);
    y += pageH;
    page++;
  }
  pdf.save(`${sanitizeName(n.locked ? 'locked-note' : n.title)}.pdf`);
}
