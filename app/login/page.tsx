"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { createSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase";
import { claimPatientInvite, getEffectiveRole } from "@/lib/data";
import { describeAuthError, normalizeAuthEmail, reportAuthError } from "@/lib/auth-errors";

export default function LoginPage() {
  const router = useRouter();
  const [passwordUpdated, setPasswordUpdated] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [errorCode, setErrorCode] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const configured = isSupabaseConfigured();
  const inFlight = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setPasswordUpdated(params.get("password") === "updated");
    // Home-screen launch resumes an existing verified session. Invitation and
    // password-reset flows retain their current behavior.
    if (!isSupabaseConfigured() || params.size || readPendingInvite()) return;
    const supabase = createSupabaseBrowserClient();
    let active = true;
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      const role = await getEffectiveRole(supabase, data.user);
      if (active) router.replace(role === "patient" ? "/patient" : "/dashboard");
    }).catch(() => {});
    return () => { active = false; };
  }, [router]);

  // Invitation storage is optional browser state, never an authorization source.
  // Cookie-backed sign-in must still work when localStorage is unavailable.
  function readPendingInvite() {
    try { return localStorage.getItem("moveFreePatientInvite"); } catch { return null; }
  }

  function clearPendingInvite() {
    try { localStorage.removeItem("moveFreePatientInvite"); } catch { /* Optional state. */ }
  }

  function isStaleInvite(cause: unknown) {
    const message = cause && typeof cause === "object" && "message" in cause ? String(cause.message) : "";
    return /expired|invalid|already claimed/i.test(message);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current) return;
    setMessage("");
    setErrorCode(undefined);

    if (!configured) {
      setMessage("Sign in is temporarily unavailable. Contact your clinician for help.");
      setErrorCode("auth_unavailable");
      return;
    }

    inFlight.current = true;
    setSubmitting(true);
    let checkpoint: "credentials" | "account-access" | "invitation" = "credentials";
    try {
      const supabase = createSupabaseBrowserClient();
      const result = await supabase.auth.signInWithPassword({ email: normalizeAuthEmail(email), password });
      if (result.error) {
        reportAuthError("login", result.error);
        const failure = describeAuthError(result.error, "login");
        setMessage(failure.message);
        setErrorCode(failure.code ?? "login_failed");
        return;
      }

      const user = result.data.user;
      if (!user || !result.data.session) {
        setMessage("Sign in did not establish a session. Try again or ask your clinician for help.");
        setErrorCode("missing_login_session");
        return;
      }

      checkpoint = "account-access";
      const initialRole = await getEffectiveRole(supabase, user);
      const pendingInvite = readPendingInvite();
      if (pendingInvite) {
        // A stale patient invitation must not block a clinician's normal login.
        if (initialRole !== "patient" && user.user_metadata?.role !== "patient") {
          clearPendingInvite();
        } else {
          checkpoint = "invitation";
          try {
            await claimPatientInvite(supabase, pendingInvite);
            clearPendingInvite();
          } catch (cause) {
            if (isStaleInvite(cause)) clearPendingInvite();
            else throw cause;
          }
        }
      }

      checkpoint = "account-access";
      const role = await getEffectiveRole(supabase, user);
      router.replace(role === "patient" ? "/patient" : "/dashboard");
      router.refresh();
    } catch {
      // Never echo database/provider messages or invitation tokens to the page.
      setErrorCode(checkpoint === "credentials" ? "login_unavailable" : "account_access_unavailable");
      setMessage(checkpoint === "credentials"
        ? "Could not connect to Move Free. Check your connection and try again."
        : checkpoint === "invitation"
          ? "You signed in, but your invitation could not be linked. Try again or ask your clinician to check the invitation."
          : "You signed in, but your account access could not be checked. Try again. If this continues, ask your clinician for help.");
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="hero">
        <div className="brand">
          <span className="brand-mark">MF</span>
          <span>
            <h1>Move Free</h1>
            <p>Pilot workspace</p>
          </span>
        </div>
        <div>
          <p className="eyebrow">MVP v1.0</p>
          <h2>Home programs that clinicians can actually steer between visits.</h2>
          <p>Sign in to review patient context, progress goals, treatment decisions, exercise adherence, and pilot feedback.</p>
        </div>
      </section>
      <section className="auth-panel">
        <div className="section-header">
          <div>
            <p className="eyebrow">Secure access</p>
            <h2>Log in</h2>
          </div>
          <ShieldCheck color="var(--accent)" />
        </div>
        <form className="form" onSubmit={submit} style={{ marginTop: 22 }}>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              minLength={6}
            />
          </div>
          <button className="button" type="submit" disabled={submitting}>
            {submitting ? "Please wait..." : "Log in"}
            <ArrowRight size={18} />
          </button>
          <Link href="/forgot-password" className="muted" style={{ textAlign: "center" }}>Forgot password?</Link>
          {passwordUpdated ? <p role="status" className="muted">Password updated. Log in with your new password.</p> : null}
          {message ? <div role={errorCode ? "alert" : "status"} className="muted">
            <p>{message}</p>
            {errorCode ? <p style={{ marginTop: 6, fontSize: 12 }}>Authentication code: {errorCode}</p> : null}
          </div> : null}
        </form>
        <Link className="secondary-button" href="/signup" style={{ marginTop: 14, width: "100%" }}>Create a clinician account</Link>
        <p className="muted" style={{ marginTop: 12 }}>Patients should accept their clinician invitation once, then return here for future logins.</p>
      </section>
    </main>
  );
}
