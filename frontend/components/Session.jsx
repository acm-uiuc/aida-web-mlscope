"use client";

import { useEffect, useState } from "react";
import { auth } from "../lib/api";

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
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function sendLink(event) {
    event.preventDefault();
    if (!auth) {
      setMessage("Sign-in is unavailable until Supabase Auth is configured.");
      return;
    }
    const email = new FormData(event.currentTarget).get("email").trim();
    const emailRedirectTo = window.location.origin + window.location.pathname + window.location.search;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await auth.signInWithOtp({ email, options: { emailRedirectTo } });
      setMessage(error ? error.message : "Check your email for a sign-in link.");
    } catch {
      setMessage("Couldn’t send a sign-in link. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="button" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? "Close sign-in" : "Sign in"}
      </button>
      {open && (
        <form className="inline-form" onSubmit={sendLink}>
          <label>Email address <input name="email" type="email" autoComplete="email" required /></label>
          <button className="button primary" disabled={busy}>Email me a sign-in link</button>
          {message && <p className="form-message" role="status">{message}</p>}
        </form>
      )}
    </>
  );
}
