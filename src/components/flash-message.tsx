'use client';

import { useEffect, useState } from 'react';
import type { Flash } from '@/lib/notifications';

export function FlashMessage({ flash }: { flash: Flash | null }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (!flash) return;
    document.cookie = 'rm_flash=; path=/; max-age=0; SameSite=Lax';
    const timer = setTimeout(() => setVisible(false), 3 * 60 * 1000);
    return () => clearTimeout(timer);
  }, [flash]);

  if (!flash || !visible) return null;

  return (
    <div
      className={`pointer-events-none fixed right-4 top-4 z-50 max-w-sm rounded-md border px-4 py-3 text-sm shadow-lg ${
        flash.type === 'ok'
          ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
          : 'border-rose-200 bg-rose-50 text-rose-900'
      }`}
      role="status"
    >
      {flash.message}
    </div>
  );
}
