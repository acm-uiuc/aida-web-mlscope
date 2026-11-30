"use client";

import { useEffect, useId, useRef, useState } from "react";
import { auth, isGoogleSignInEnabled } from "../lib/api";

function returnUrl() {
  return window.location.origin + window.location.pathname + window.location.search;
}

export function useSession() {
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(!auth);

  useEffect(() => {
    if (!auth) return;
    const { data: { subscription } } = auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setReady(true);
    });
    return () => subscription.unsubscribe();
  }, []);

  return { session, ready };
}

export function SignIn() {
  const dialog = useRef(null);
  const titleId = useId();
  const googleStatusId = useId();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [google, setGoogle] = useState("loading");

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    isGoogleSignInEnabled(controller.signal)
      .then((enabled) => {
        if (!controller.signal.aborted) setGoogle(enabled ? "enabled" : "unavailable");
      })
      .catch(() => {
        if (!controller.signal.aborted) setGoogle("error");
      });
    return () => controller.abort();
  }, [open]);

  function openSignIn() {
    setMessage("");
    setGoogle("loading");
    dialog.current.showModal();
    setOpen(true);
  }

  async function sendLink(event) {
    event.preventDefault();
    if (!auth) {
      setMessage("Sign-in is unavailable until Supabase Auth is configured.");
      return;
    }
    const email = new FormData(event.currentTarget).get("email").trim();
    setBusy(true);
    setMessage("");
    try {
      const { error } = await auth.signInWithOtp({ email, options: { emailRedirectTo: returnUrl() } });
      setMessage(error ? error.message : "Check your email for a sign-in link.");
    } catch {
      setMessage("Couldn’t send a sign-in link. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  async function signInWithGoogle() {
    if (google !== "enabled") return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: returnUrl() },
      });
      if (error) setMessage(error.message);
    } catch {
      setMessage("Couldn’t start Google sign-in. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="button" onClick={openSignIn} aria-haspopup="dialog">Sign in</button>
      <dialog ref={dialog} className="sign-in-dialog" aria-labelledby={titleId} onClose={() => setOpen(false)}>
        <div className="sign-in-heading">
          <h2 id={titleId}>Sign in</h2>
          <button type="button" className="button compact" onClick={() => dialog.current.close()} autoFocus>Close</button>
        </div>
        <div className="sign-in-options">
          <button type="button" className="button" onClick={signInWithGoogle}
            disabled={busy || google !== "enabled"} aria-describedby={google !== "enabled" ? googleStatusId : undefined}>
            Sign in with Google
          </button>
          {google !== "enabled" && (
            <p className="sign-in-note" id={googleStatusId} role="status">
              {google === "loading" ? "Checking Google sign-in…" :
                google === "error" ? "Couldn’t check Google sign-in. You can still sign in by email." :
                "Google sign-in isn’t set up yet. You can still sign in by email."}
            </p>
          )}
          <form onSubmit={sendLink}>
            <label>Email address <input name="email" type="email" autoComplete="email" required /></label>
            <button className="button primary" disabled={busy}>Email me a sign-in link</button>
          </form>
          {message && <p className="form-message" role="status">{message}</p>}
        </div>
      </dialog>
    </>
  );
}
