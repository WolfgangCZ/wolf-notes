"use client";

import clsx from "clsx";
import { ExternalLink, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { tr } from "@/lib/i18n";

/** Full-screen image viewer. Pinch-zoom is native; click/tap the image toggles 1:1 size on desktop. */
export function Lightbox({ url, onClose }: { url: string; onClose: () => void }) {
  const [zoom, setZoom] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey, true);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return createPortal(
    <div
      className="wolf-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={tr("Image viewer", "Prohlížeč obrázků")}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="wolf-lightbox-bar">
        <a className="wolf-lightbox-btn" href={url} target="_blank" rel="noopener noreferrer" aria-label={tr("Open original", "Otevřít originál")} title={tr("Open original", "Otevřít originál")}>
          <ExternalLink size={20} />
        </a>
        <button type="button" className="wolf-lightbox-btn" onClick={onClose} aria-label={tr("Close", "Zavřít")} title={tr("Close", "Zavřít")}>
          <X size={22} />
        </button>
      </div>
      <div className={clsx("wolf-lightbox-stage", zoom && "is-zoomed")} onClick={(e) => e.target === e.currentTarget && onClose()}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt="" className="wolf-lightbox-img" onClick={() => setZoom((z) => !z)} draggable={false} />
      </div>
    </div>,
    document.body,
  );
}
