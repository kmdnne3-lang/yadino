import React, { useEffect, useRef, useState } from 'react';
import type { ToastMsg } from '../lib/types';
import { ICON_CODEPOINTS } from '../lib/iconCodepoints';

export function Icon({ name, size, className }: { name: string; size?: number; className?: string }) {
  // آیکون‌ها با codepoint رندر می‌شوند تا به ligature فونت وابسته نباشند
  const glyph = ICON_CODEPOINTS[name] ?? name;
  return (
    <span
      className={`msr${size ? ' small' : ''}${className ? ' ' + className : ''}`}
      style={size ? { fontSize: size } : undefined}
      aria-hidden="true"
    >
      {glyph}
    </span>
  );
}

export function Logo({ size = 44 }: { size?: number }) {
  return <img src="/logo.svg" alt="یادینو" width={size} height={size} style={{ borderRadius: size * 0.24 }} />;
}

export function Modal({
  title,
  sub,
  onClose,
  children,
  wide
}: {
  title: string;
  sub?: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={wide ? { maxWidth: 560 } : undefined}>
        <h3 className="modal-title">{title}</h3>
        {sub && <p className="modal-sub">{sub}</p>}
        {children}
      </div>
    </div>
  );
}

export interface ConfirmState {
  title: string;
  sub?: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
}

export function ConfirmDialog({ state, onClose }: { state: ConfirmState; onClose: () => void }) {
  return (
    <Modal title={state.title} sub={state.sub} onClose={onClose}>
      <div className="modal-actions">
        <button
          className={`btn ${state.danger ? 'danger' : 'filled'}`}
          onClick={() => {
            state.onConfirm();
            onClose();
          }}
        >
          {state.confirmLabel ?? 'تأیید'}
        </button>
        <button className="btn outline" onClick={onClose}>
          انصراف
        </button>
      </div>
    </Modal>
  );
}

export function Toasts({ toasts, onDismiss }: { toasts: ToastMsg[]; onDismiss: (id: string) => void }) {
  return (
    <div className="toasts">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.type}`} onClick={() => onDismiss(t.id)}>
          <Icon name={t.type === 'success' ? 'check_circle' : t.type === 'error' ? 'error' : 'info'} />
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );
}

/** پد عددی برای رمز — روی موبایل با اثر انگشت هم قابل استفاده است */
export function PinPad({
  title,
  sub,
  onDone,
  onCancel,
  biometric,
  onBiometric
}: {
  title: string;
  sub?: string;
  onDone: (pin: string) => void;
  onCancel?: () => void;
  biometric?: boolean;
  onBiometric?: () => void;
}) {
  const [pin, setPin] = useState('');
  const [err, setErr] = useState(false);
  const busy = useRef(false);

  const press = (d: string) => {
    setErr(false);
    setPin((p) => (p.length < 8 ? p + d : p));
  };
  const back = () => setPin((p) => p.slice(0, -1));
  const submit = async () => {
    if (pin.length < 4 || busy.current) return;
    busy.current = true;
    await onDone(pin);
    busy.current = false;
    setPin('');
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') back();
      else if (e.key === 'Enter') void submit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
      {sub && <p className="modal-sub" style={{ marginBottom: 6 }}>{sub}</p>}
      <div className={`pin-dots${err ? ' err' : ''}`}>
        {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
          <span key={i} className={`dot${i < pin.length ? ' filled' : ''}`} />
        ))}
      </div>
      <div className="pinpad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} className="pp-key" onClick={() => press(d)} type="button">
            {d}
          </button>
        ))}
        {biometric && onBiometric ? (
          <button className="pp-key" onClick={onBiometric} type="button" title="ورود با اثر انگشت">
            <Icon name="fingerprint" size={28} />
          </button>
        ) : (
          <span />
        )}
        <button className="pp-key" onClick={() => press('0')} type="button">
          0
        </button>
        {pin.length > 0 ? (
          <button className="pp-key" onClick={back} type="button" title="حذف">
            <Icon name="backspace" size={26} />
          </button>
        ) : onCancel ? (
          <button className="pp-key" onClick={onCancel} type="button" title="انصراف">
            <Icon name="close" size={26} />
          </button>
        ) : (
          <span />
        )}
      </div>
      <button className="btn filled" style={{ marginTop: 18, minWidth: 190 }} disabled={pin.length < 4} onClick={() => void submit()} type="button">
        <Icon name="lock_open" size={20} />
        {title}
      </button>
    </div>
  );
}
