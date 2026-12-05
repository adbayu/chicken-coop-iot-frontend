import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { telegramUrl, whatsappUrl } from '../../share-text.ts';
import { Icon } from './ui.tsx';

/**
 * Tombol "Bagikan": teks disiapkan saat menu dibuka, lalu dikirim ke WhatsApp, Telegram,
 * menu bagikan bawaan HP (bila ada), atau disalin ke papan klip.
 */
export function ShareMenu({ label = 'Bagikan', title, getText, notify, className = '' }: {
  label?: string; title: string; getText: () => string | Promise<string>; notify: (text: string) => void; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  // popover dirender di <body> (posisi fixed) supaya tidak terpotong kartu yang overflow:hidden
  const [place, setPlace] = useState<CSSProperties>({});
  const native = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !box.current?.contains(event.target as Node) && !pop.current?.contains(event.target as Node)) setOpen(false);
    };
    const shut = () => setOpen(false);
    window.addEventListener('resize', shut);
    window.addEventListener('scroll', shut, true);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close);
      window.removeEventListener('resize', shut); window.removeEventListener('scroll', shut, true);
    };
  }, [open]);

  const toggle = async () => {
    if (open) { setOpen(false); return; }
    setText(null);
    const rect = box.current!.getBoundingClientRect();
    const width = Math.min(300, window.innerWidth * 0.86);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const below = window.innerHeight - rect.bottom > 320;
    setPlace(below ? { left, top: rect.bottom + 6, width } : { left, bottom: window.innerHeight - rect.top + 6, width });
    setOpen(true);
    try { setText(await getText()); } catch (error) { setOpen(false); notify(error instanceof Error ? error.message : String(error)); }
  };

  const openUrl = (url: string) => { window.open(url, '_blank', 'noopener'); setOpen(false); };
  const copy = async () => {
    try { await navigator.clipboard.writeText(text ?? ''); notify('Teks disalin. Tempel di aplikasi chat.'); } catch { notify('Gagal menyalin teks.'); }
    setOpen(false);
  };
  const shareNative = async () => {
    setOpen(false);
    try { await navigator.share({ title, text: text ?? '' }); } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) notify('Menu bagikan tidak bisa dibuka di perangkat ini.');
    }
  };

  return <div className={`share-menu ${className}`} ref={box}>
    <button className="secondary-button share-trigger" type="button" aria-haspopup="true" aria-expanded={open} onClick={() => void toggle()}><Icon name="share" /><span>{label}</span></button>
    {open && createPortal(<div className="share-popover" ref={pop} role="group" aria-label={title} style={place}>
      {text === null ? <p className="share-loading"><span className="spinner" aria-hidden="true" />Menyiapkan…</p> : <>
        <button type="button" className="share-option share-wa" onClick={() => openUrl(whatsappUrl(text))}><Icon name="chat" />WhatsApp</button>
        <button type="button" className="share-option share-tg" onClick={() => openUrl(telegramUrl(text, window.location.origin))}><Icon name="send" />Telegram</button>
        {native && <button type="button" className="share-option" onClick={() => void shareNative()}><Icon name="share" />Aplikasi lain…</button>}
        <button type="button" className="share-option" onClick={() => void copy()}><Icon name="copy" />Salin teks</button>
        <pre className="share-preview" aria-label="Pratinjau teks">{text}</pre>
      </>}
    </div>, document.body)}
  </div>;
}

/** Bagikan file (mis. PDF) lewat menu bagikan HP; bila tidak didukung, unduh saja. */
export async function shareFile(file: File, title: string, text: string, fallback: () => void, notify: (text: string) => void) {
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title, text }); return; } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
  }
  fallback();
  notify('Perangkat ini tidak bisa membagikan file langsung. PDF sudah diunduh, lampirkan manual di WhatsApp.');
}
