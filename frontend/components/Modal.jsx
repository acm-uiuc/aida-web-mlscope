"use client";

import { useId, useRef } from "react";

export default function Modal({ title, primary = false, initialFocus, onOpen, onClose, children }) {
  const dialog = useRef(null);
  const titleId = useId();

  function open() {
    onOpen?.();
    dialog.current.showModal();
    initialFocus?.current?.focus();
  }

  return (
    <>
      <button type="button" className={primary ? "button primary" : "button"} onClick={open} aria-haspopup="dialog">
        {title}
      </button>
      <dialog ref={dialog} className="modal" aria-labelledby={titleId} onClose={onClose}>
        <div className="modal-heading">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="button compact" onClick={() => dialog.current.close()}>Close</button>
        </div>
        {children}
      </dialog>
    </>
  );
}
