"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

const emptySubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

const Modal = ({
  open,
  onClose,
  body,
  title,
}: {
  open: boolean;
  onClose: () => void;
  body: React.ReactNode;
  title: string;
}) => {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    getClientSnapshot,
    getServerSnapshot,
  );

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!isClient) return null;

  return createPortal(
    <div
      className={`fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-ink/35 backdrop-blur-sm transition-all duration-200 ${
        open ? "opacity-100 visible" : "opacity-0 pointer-events-none invisible"
      }`}
      onClick={onClose}
    >
      <div
        className={`relative p-6 rounded-3xl shadow-[0_24px_60px_rgba(28,28,31,0.18)] border border-line bg-card max-w-full transition-all duration-200 ${
          open ? "scale-100 translate-y-0" : "scale-95 translate-y-2"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="absolute top-4 right-4 p-1.5 rounded-full text-ink-muted hover:text-ink hover:bg-highlight transition-colors cursor-pointer"
          onClick={onClose}
          aria-label="Close modal"
        >
          <X className="w-4 h-4" />
        </button>
        <h2 className="text-lg font-bold text-ink mb-4 pr-8 tracking-tight">{title}</h2>
        {body}
      </div>
    </div>,
    document.body,
  );
};

export default Modal;
