import { useEffect, useRef, useState } from "react";

import { type Api, ApiError } from "../api";
import type { Order, Preview } from "../types";
import { PreviewCard } from "./PreviewCard";

interface Props {
  api: Api;
  onClose: () => void;
  onOrdered: (order: Order) => void;
}

/** Orders the cart without Genie. The server makes the same checks either way. */
export function ReviewDialog({ api, onClose, onOrdered }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [askedAgain, setAskedAgain] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const explain = (problem: unknown) => {
    if (!(problem instanceof ApiError)) throw problem;
    setError(problem.message);
  };

  const asked = useRef(false); // each preview replaces the one before it
  useEffect(() => {
    dialog.current?.showModal();
    if (asked.current) return;
    asked.current = true;
    api.previewOrder().then(setPreview, explain);
  }, [api]);

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      onOrdered(await api.placeOrder(preview!.confirmation_id, askedAgain));
    } catch (problem) {
      setBusy(false);
      if (
        problem instanceof ApiError &&
        problem.code === "high_value_confirmation_required"
      )
        setAskedAgain(true);
      else explain(problem);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="dialog review"
      aria-label="Review your order"
      onClose={onClose}
    >
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {preview ? (
        <PreviewCard
          preview={preview}
          askedAgain={askedAgain}
          busy={busy}
          renew="Close this and review your cart again."
          onConfirm={confirm}
          onCancel={onClose}
        />
      ) : (
        <>
          {!error && <p className="thinking">Checking your cart</p>}
          <button className="button-link" onClick={onClose}>
            Close
          </button>
        </>
      )}
    </dialog>
  );
}
