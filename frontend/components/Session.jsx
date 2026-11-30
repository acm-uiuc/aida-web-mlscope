"use client";

import { useEffect, useState } from "react";
import { auth } from "../lib/api";

const googleEnabled = process.env.NEXT_PUBLIC_GOOGLE_SIGN_IN_ENABLED === "true";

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
    if (!googleEnabled) {
      setMessage("Google sign-in isn’t configured yet. You can still sign in by email.");
      return;
    }
    if (!auth) {
      setMessage("Sign-in is unavailable until Supabase Auth is configured.");
      return;
    }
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
      <button type="button" className="button" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? "Close sign-in" : "Sign in"}
      </button>
      {open && (
        <div className="sign-in-options">
          <button type="button" className="button" onClick={signInWithGoogle} disabled={busy}>
            Sign in with Google
          </button>
          <form className="inline-form" onSubmit={sendLink}>
            <label>Email address <input name="email" type="email" autoComplete="email" required /></label>
            <button className="button primary" disabled={busy}>Email me a sign-in link</button>
          </form>
          {message && <p className="form-message" role="status">{message}</p>}
        </div>
      )}
    </>
  );
}
