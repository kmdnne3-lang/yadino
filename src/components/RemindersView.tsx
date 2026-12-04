import React, { useMemo } from 'react';
import { useStore } from '../lib/store';
import type { Note } from '../lib/types';
import { faNum } from '../lib/utils';
import { faReminderLabel, relReminder } from '../lib/utils';
import { Icon } from './ui';

interface Props {
  query: string;
  onOpenNote: (n: Note) => void;
}

export function RemindersView({ query, onOpenNote }: Props) {
  const store = useStore();
  const now = Date.now();

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    let l = store.notes.filter((n) => !n.trashedAt && !n.archived && n.reminder);
    if (q) {
      l = l.filter(
        (n) =>
          !n.locked &&
          (n.title.toLowerCase().includes(q) ||
            n.body.toLowerCase().includes(q) ||
            (n.items ?? []).some((it) => it.text.toLowerCase().includes(q)))
      );
    }
    return l.slice().sort((a, b) => (a.reminder?.time ?? 0) - (b.reminder?.time ?? 0));
  }, [store.notes, query]);

  const upcoming = list.filter((n) => n.reminder && n.reminder.time > now && n.reminder.enabled);
  const overdue = list.filter((n) => n.reminder && n.reminder.time <= now);
  const paused = list.filter((n) => n.reminder && !n.reminder.enabled);

  const groups: Array<{ key: string; title: string; icon: string; cls: string; items: typeof list }> = [
    { key: 'due', title: 'سررسید گذشته', icon: 'notification_important', cls: 'due', items: overdue },
    { key: 'next', title: 'یادآوری‌های بعدی', icon: 'alarm', cls: 'next', items: upcoming },
    { key: 'paused', title: 'متوقف‌شده', icon: 'notifications_paused', cls: 'paused', items: paused }
  ];

  const total = list.length;
  if (total === 0) {
    return (
      <div className="empty">
        <Icon name="alarm_add" size={56} className="big" />
        <div className="t">{query ? 'نتیجه‌ای پیدا نشد' : 'هیچ یادآوری‌ای ندارید'}</div>
        <div className="s">
          {query
            ? 'عبارت دیگری را جستجو کنید.'
            : 'از داخل هر یادداشت با دکمهٔ زنگ، یادآوری تنظیم کنید تا یادینو به‌موقع خبرتان کند.'}
        </div>
      </div>
    );
  }

  return (
    <div>
      {groups.map(
        (g) =>
          g.items.length > 0 && (
            <div key={g.key}>
              <div className={`section-title rem-sec ${g.cls}`}>
                <Icon name={g.icon} />
                {g.title}
                <span className="badge">{faNum(g.items.length)}</span>
              </div>
              <div className="list-rows">
                {g.items.map((n) => {
                  const r = n.reminder!;
                  const isDue = g.key === 'due';
                  return (
                    <div
                      className={`rem-row${isDue ? ' due' : ''}${r.enabled ? '' : ' paused'}`}
                      key={n.id}
                      onClick={() => onOpenNote(n)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === 'Enter' && onOpenNote(n)}
                    >
                      <div className={`rem-bell${isDue ? ' ring' : ''}`}>
                        <Icon name={isDue ? 'notifications_active' : r.enabled ? 'alarm' : 'notifications_paused'} />
                      </div>
                      <div className="info">
                        <div className="name">
                          {n.locked ? 'یادداشت قفل‌شده' : n.title || 'بدون عنوان'}
                          {!n.locked && n.type === 'checklist' && (n.items?.length ?? 0) > 0 && (
                            <span className="mini-tag">
                              <Icon name="checklist" size={13} />
                              چک‌لیست
                            </span>
                          )}
                        </div>
                        <div className="sub rem-when">
                          <span className="rem-clock">{faReminderLabel(r.time)}</span>
                          <span className={`rem-rel${isDue ? ' due' : ''}`}>{relReminder(r.time, now)}</span>
                        </div>
                      </div>
                      <button
                        className="icon-btn"
                        title={r.enabled ? 'توقف یادآوری' : 'فعال‌سازی یادآوری'}
                        onClick={(e) => {
                          e.stopPropagation();
                          void store.toggleReminderPause(n.id);
                        }}
                      >
                        <Icon name={r.enabled ? 'pause_circle' : 'play_circle'} />
                      </button>
                      <button
                        className="icon-btn danger"
                        title="حذف یادآوری"
                        onClick={(e) => {
                          e.stopPropagation();
                          void store.setReminder(n.id, null);
                        }}
                      >
                        <Icon name="notifications_off" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )
      )}
    </div>
  );
}
