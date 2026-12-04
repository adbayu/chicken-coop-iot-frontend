import { useEffect, useRef, useState } from 'react';

/** Jeda setelah slider berhenti digeser sebelum volume dikirim. */
export const VOLUME_DEBOUNCE_MS = 400;

/**
 * Slider volume yang mengirim sendiri: nilai terakhir dikirim setelah slider diam sebentar.
 * Selama perintah musik masih berjalan, geseran ditahan lalu nilai terakhirnya dikirim begitu selesai.
 */
export function useAutoVolume(reported: number | null, busy: boolean, send: (volume: number) => void) {
  const [value, setValue] = useState(reported ?? 50);
  const dirty = useRef(false);
  const sendRef = useRef(send);
  sendRef.current = send;

  // laporan perangkat hanya menimpa slider bila pengguna tidak sedang mengubahnya
  useEffect(() => {
    if (!dirty.current && !busy) setValue(reported ?? 50);
  }, [reported, busy]);

  useEffect(() => {
    if (!dirty.current || busy) return;
    const timer = window.setTimeout(() => {
      dirty.current = false;
      if (value !== reported) sendRef.current(value);
    }, VOLUME_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [value, busy, reported]);

  return {
    value,
    change: (next: number) => { dirty.current = true; setValue(next); },
  };
}
