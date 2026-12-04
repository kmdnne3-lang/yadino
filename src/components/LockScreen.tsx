import React, { useEffect, useState } from 'react';
import { useStore } from '../lib/store';
import { Logo, PinPad } from './ui';

export function LockScreen() {
  const store = useStore();
  const [shake, setShake] = useState(false);

  useEffect(() => {
    document.body.dataset.locked = '1';
    return () => {
      delete document.body.dataset.locked;
    };
  }, []);

  const tryPin = async (pin: string) => {
    const ok = await store.unlockApp(pin);
    if (!ok) {
      setShake(true);
      setTimeout(() => setShake(false), 450);
    }
  };

  const tryBiometric = async () => {
    await store.unlockAppBiometric();
  };

  return (
    <div className="pin-screen">
      <Logo size={76} />
      <div className="t">یادینو</div>
      <div className="s">برای ادامه، رمز عبور را وارد کنید</div>
      <div className={shake ? 'shake' : ''} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <PinPad
          title="ورود به یادینو"
          onDone={(p) => tryPin(p)}
          biometric={store.security?.biometricEnrolled ?? false}
          onBiometric={() => void tryBiometric()}
        />
      </div>
    </div>
  );
}
