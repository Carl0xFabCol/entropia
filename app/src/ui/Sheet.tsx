import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

/** Hoja que sube desde abajo, con <dialog> para que el foco y Escape funcionen solos. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    const close = () => onClose();
    d.addEventListener('close', close);
    return () => d.removeEventListener('close', close);
  }, []);
  return (
    <dialog ref={ref} class="sheet" aria-labelledby="sheet-title" onClick={(e) => { if (e.target === ref.current) ref.current!.close(); }}>
      <div class="sheet-in">
        <div class="row">
          <h2 id="sheet-title">{title}</h2>
          <button class="btn" type="button" onClick={() => ref.current!.close()}>Cerrar</button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
