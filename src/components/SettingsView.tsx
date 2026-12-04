import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../lib/store';
import { PRIMARY_COLORS } from '../lib/types';
import { biometricAvailable } from '../lib/security';
import { exportAllTxt, exportBackup } from '../lib/exporters';
import type { BackupFile } from '../lib/types';
import { ConfirmDialog, Icon, Modal, PinPad, type ConfirmState } from './ui';

export function SettingsView() {
  const store = useStore();
  const { settings, security } = store;

  const [bioAvailable, setBioAvailable] = useState(false);
  const [notifState, setNotifState] = useState<NotificationPermission>('default');
  const [setupStep, setSetupStep] = useState<0 | 1 | 2>(0);
  const [pinFirst, setPinFirst] = useState('');
  const [disableOpen, setDisableOpen] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const restoreRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void biometricAvailable().then(setBioAvailable);
    if (typeof Notification !== 'undefined') setNotifState(Notification.permission);
  }, []);

  const askNotif = async () => {
    const ok = await store.requestNotifPermission();
    setNotifState(typeof Notification !== 'undefined' ? Notification.permission : 'denied');
    store.toast(ok ? 'اعلان‌ها فعال شد' : 'اعلان‌ها فعال نشد؛ در تنظیمات مرورگر/دستگاه مجوز دهید', ok ? 'success' : 'error');
  };

  const activeNotes = store.notes.filter((n) => !n.trashedAt);

  const doRestore = async (file: File) => {
    try {
      const text = await file.text();
      const data = JSON.parse(text) as BackupFile;
      if (data.app !== 'yadino' || !Array.isArray(data.notes)) {
        store.toast('فایل پشتیبان معتبر نیست', 'error');
        return;
      }
      setConfirm({
        title: 'بازیابی اطلاعات',
        sub: `همه داده‌های فعلی با ${data.notes.length} یادداشتِ پشتیبان جایگزین می‌شود. ادامه می‌دهید؟`,
        confirmLabel: 'بازیابی',
        onConfirm: () => {
          void store.restoreBackup(data);
        }
      });
    } catch {
      store.toast('خواندن فایل ناموفق بود', 'error');
    }
  };

  return (
    <div>
      <h2 className="page-title">تنظیمات</h2>
      <p className="page-sub">شخصی‌سازی ظاهر، امنیت، داده‌ها و تبلیغات یادینو.</p>

      {/* ---------- ظاهر ---------- */}
      <div className="set-section">
        <div className="set-section-title">
          <Icon name="palette" />
          ظاهر برنامه
        </div>

        <div className="set-row">
          <div className="info">
            <div className="t">تم برنامه</div>
            <div className="s">حالت روشن، تاریک یا هماهنگ با سیستم</div>
          </div>
          <div className="seg">
            {([
              { id: 'light', label: 'روشن', icon: 'light_mode' },
              { id: 'dark', label: 'تاریک', icon: 'dark_mode' },
              { id: 'system', label: 'سیستم', icon: 'brightness_auto' }
            ] as const).map((t) => (
              <button
                key={t.id}
                className={`seg-btn${settings.theme === t.id ? ' active' : ''}`}
                onClick={() => void store.updateSettings({ theme: t.id })}
              >
                <Icon name={t.icon} size={17} />
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="set-row">
          <div className="info">
            <div className="t">رنگ اصلی</div>
            <div className="s">رنگ دکمه‌ها، لینک‌ها و عناصر اصلی برنامه</div>
          </div>
          <div className="swatch-row">
            {PRIMARY_COLORS.map((c) => (
              <button
                key={c.id}
                className={`swatch${settings.primary === c.id ? ' selected' : ''}`}
                style={{ background: c.hex }}
                onClick={() => void store.updateSettings({ primary: c.id })}
                title={c.label}
                aria-label={c.label}
              />
            ))}
          </div>
        </div>

        <div className="set-row">
          <div className="info">
            <div className="t">اندازه فونت</div>
            <div className="s">متن‌های برنامه را بزرگ‌تر یا کوچک‌تر کنید</div>
          </div>
          <div className="seg">
            {([
              { id: 'small', label: 'کوچک' },
              { id: 'medium', label: 'متوسط' },
              { id: 'large', label: 'بزرگ' },
              { id: 'xlarge', label: 'بزرگ‌تر' }
            ] as const).map((f) => (
              <button
                key={f.id}
                className={`seg-btn${settings.fontSize === f.id ? ' active' : ''}`}
                onClick={() => void store.updateSettings({ fontSize: f.id })}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="set-row">
          <div className="info">
            <div className="t">نمایش یادداشت‌ها</div>
            <div className="s">چیدمان کارت‌ها در صفحه اصلی</div>
          </div>
          <div className="seg">
            <button className={`seg-btn${settings.view === 'grid' ? ' active' : ''}`} onClick={() => void store.updateSettings({ view: 'grid' })}>
              <Icon name="grid_view" size={17} />
              شبکه‌ای
            </button>
            <button className={`seg-btn${settings.view === 'list' ? ' active' : ''}`} onClick={() => void store.updateSettings({ view: 'list' })}>
              <Icon name="view_agenda" size={17} />
              تک‌ستون
            </button>
          </div>
        </div>
      </div>

      {/* ---------- یادآوری‌ها ---------- */}
      <div className="set-section">
        <div className="set-section-title">
          <Icon name="alarm" />
          یادآوری‌ها
        </div>

        <div className="set-row">
          <div className="info">
            <div className="t">اعلان سیستمی یادآوری</div>
            <div className="s">
              {notifState === 'granted'
                ? 'اعلان‌ها فعال است؛ هنگام سررسید، پیام یادآوری دریافت می‌کنید.'
                : notifState === 'denied'
                  ? 'اعلان‌ها مسدود شده است؛ از تنظیمات مرورگر یا دستگاه اجازهٔ اعلان بدهید.'
                  : 'با فعال‌سازی، هنگام رسیدن زمان یادآوری، اعلان سیستمی نمایش داده می‌شود.'}
            </div>
          </div>
          {notifState === 'granted' ? (
            <span className="mini-tag" style={{ fontSize: '0.72rem' }}>
              <Icon name="check_circle" size={15} />
              فعال
            </span>
          ) : (
            <button className="btn filled" onClick={() => void askNotif()}>
              <Icon name="notifications_active" size={18} />
              فعال‌سازی اعلان‌ها
            </button>
          )}
        </div>
      </div>

      {/* ---------- امنیت ---------- */}
      <div className="set-section">
        <div className="set-section-title">
          <Icon name="shield" />
          امنیت و قفل
        </div>

        {security?.enabled ? (
          <>
            <div className="set-row">
              <div className="info">
                <div className="t">قفل برنامه فعال است</div>
                <div className="s">
                  ورود با رمز عبور فعال شده و یادداشت‌های قفل‌شده با AES-GCM رمزنگاری می‌شوند.
                </div>
              </div>
              <button className="btn outline" onClick={() => setSetupStep(1)}>
                <Icon name="password" size={18} />
                تغییر رمز
              </button>
            </div>

            <div className="set-row">
              <div className="info">
                <div className="t">ورود با اثر انگشت</div>
                <div className="s">
                  {bioAvailable
                    ? security.biometricEnrolled
                      ? 'اثر انگشت برای ورود سریع ثبت شده است.'
                      : 'دستگاه شما از احراز هویت بیومتریک پشتیبانی می‌کند.'
                    : 'این دستگاه/مرورگر از احراز هویت بیومتریک وب پشتیبانی نمی‌کند (در نسخه اندروید پس از افزودن پلاگین Biometric فعال می‌شود).'}
                </div>
              </div>
              {bioAvailable && (
                <button className="btn toned" disabled={security.biometricEnrolled} onClick={() => void store.enrollBiometricNow()}>
                  <Icon name="fingerprint" size={18} />
                  {security.biometricEnrolled ? 'ثبت شده' : 'فعال‌سازی'}
                </button>
              )}
            </div>

            <div className="set-row">
              <div className="info">
                <div className="t">غیرفعال‌سازی قفل</div>
                <div className="s">یادداشت‌های قفل‌شده قبل از غیرفعال‌سازی، رمزگشایی می‌شوند.</div>
              </div>
              <button className="btn danger" onClick={() => setDisableOpen(true)}>
                غیرفعال‌سازی
              </button>
            </div>
          </>
        ) : (
          <div className="set-row">
            <div className="info">
              <div className="t">ورود با رمز عبور</div>
              <div className="s">
                با فعال‌سازی قفل، هنگام باز کردن برنامه رمز پرسیده می‌شود و می‌توانید روی تک‌تک یادداشت‌ها هم قفل بگذارید
                (رمزنگاری واقعی محتوا با AES).
              </div>
            </div>
            <button className="btn filled" onClick={() => setSetupStep(1)}>
              <Icon name="lock" size={18} />
              فعال‌سازی قفل
            </button>
          </div>
        )}
      </div>

      {/* ---------- داده‌ها ---------- */}
      <div className="set-section">
        <div className="set-section-title">
          <Icon name="cloud_sync" />
          داده‌ها و پشتیبان‌گیری
        </div>

        <div className="set-row">
          <div className="info">
            <div className="t">دریافت فایل پشتیبان</div>
            <div className="s">همه یادداشت‌ها، دسته‌بندی‌ها و تنظیمات در یک فایل JSON (شامل تصاویر).</div>
          </div>
          <button
            className="btn toned"
            onClick={() => {
              exportBackup({
                app: 'yadino',
                version: 1,
                exportedAt: Date.now(),
                notes: store.notes,
                categories: store.categories,
                settings,
                security
              });
              store.toast('فایل پشتیبان دانلود شد', 'success');
            }}
          >
            <Icon name="download" size={18} />
            پشتیبان‌گیری
          </button>
        </div>

        <div className="set-row">
          <div className="info">
            <div className="t">بازیابی از فایل پشتیبان</div>
            <div className="s">فایل JSON پشتیبان را انتخاب کنید تا اطلاعات بازگردانده شود.</div>
          </div>
          <button className="btn toned" onClick={() => restoreRef.current?.click()}>
            <Icon name="upload" size={18} />
            بازیابی
          </button>
          <input
            ref={restoreRef}
            type="file"
            accept="application/json,.json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void doRestore(f);
              e.target.value = '';
            }}
          />
        </div>

        <div className="set-row">
          <div className="info">
            <div className="t">خروجی همه یادداشت‌ها (TXT)</div>
            <div className="s">یک فایل متنی شامل تمام یادداشت‌های موجود.</div>
          </div>
          <button className="btn toned" onClick={() => exportAllTxt(activeNotes, store.categories)}>
            <Icon name="description" size={18} />
            خروجی
          </button>
        </div>
      </div>

      {/* ---------- تبلیغات ---------- */}
      <div className="set-section">
        <div className="set-section-title">
          <Icon name="campaign" />
          تبلیغات
        </div>

        <div className="set-row">
          <div className="info">
            <div className="t">نمایش جایگاه تبلیغات</div>
            <div className="s">بنر پایین صفحه اصلی را نشان بده یا پنهان کن.</div>
          </div>
          <button
            className={`switch${settings.showAds ? ' on' : ''}`}
            onClick={() => void store.updateSettings({ showAds: !settings.showAds })}
            aria-label="نمایش تبلیغات"
          />
        </div>

        <div className="set-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <div className="info" style={{ marginBottom: 10 }}>
            <div className="t">کد تبلیغ</div>
            <div className="s">
              کد HTML بنر تبلیغ (مثلاً کد شبکه تبلیغاتی) را اینجا بگذارید تا در صفحه اصلی نمایش داده شود. برای
              AdMob در نسخه اندروید، می‌توانید این بخش را به شناسه واحدهای تبلیغاتی متصل کنید.
            </div>
          </div>
          <textarea
            className="input"
            style={{ minHeight: 90, resize: 'vertical', fontSize: '0.82rem', direction: 'ltr', textAlign: 'left' }}
            placeholder="<script>…</script> یا <a href='…'>…</a>"
            value={settings.adCode}
            onChange={(e) => void store.updateSettings({ adCode: e.target.value })}
          />
        </div>
      </div>

      {/* ---------- درباره ---------- */}
      <div className="set-section">
        <div className="set-section-title">
          <Icon name="info" />
          درباره یادینو
        </div>
        <div className="set-row">
          <div className="info">
            <div className="t">یادینو نسخه ۱.۱.۰</div>
            <div className="s">
              دفترچه یادداشت فارسی موبایل‌محور با یادآوری، جستجوی سریع و قفل امن — همه داده‌ها فقط روی همین
              دستگاه ذخیره می‌شوند و بدون اینترنت هم کامل کار می‌کند. کد منبع در گیت‌هاب منتشر شده است.
            </div>
          </div>
          <a className="btn outline" href="https://github.com/kmdnne3-lang/yadino" target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>
            <Icon name="code" size={18} />
            گیت‌هاب
          </a>
        </div>
      </div>

      {/* ---------- مودال‌ها ---------- */}
      {setupStep > 0 && (
        <Modal
          title={setupStep === 1 ? 'تعیین رمز عبور' : 'تکرار رمز عبور'}
          sub={setupStep === 1 ? 'رمز ۴ تا ۸ رقمی انتخاب کنید. این رمز هش می‌شود و ذخیره نمی‌شود.' : 'برای اطمینان، رمز را دوباره وارد کنید.'}
          onClose={() => {
            setSetupStep(0);
            setPinFirst('');
          }}
        >
          <PinPad
            title={setupStep === 1 ? 'ادامه' : 'فعال‌سازی قفل'}
            onDone={async (pin) => {
              if (setupStep === 1) {
                setPinFirst(pin);
                setSetupStep(2);
              } else if (pin === pinFirst) {
                await store.setupSecurity(pinFirst);
                setSetupStep(0);
                setPinFirst('');
              } else {
                store.toast('رمزها یکسان نیستند؛ دوباره تلاش کنید', 'error');
                setSetupStep(1);
                setPinFirst('');
              }
            }}
          />
        </Modal>
      )}

      {disableOpen && security && (
        <Modal title="غیرفعال‌سازی قفل" sub="برای تأیید و رمزگشایی یادداشت‌های قفل‌شده، رمز عبور را وارد کنید." onClose={() => setDisableOpen(false)}>
          <PinPad
            title="غیرفعال‌سازی"
            onDone={async (pin) => {
              const ok = await store.clearSecurity(pin);
              if (ok) setDisableOpen(false);
              else store.toast('رمز اشتباه است', 'error');
            }}
          />
        </Modal>
      )}

      {confirm && <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />}
    </div>
  );
}
