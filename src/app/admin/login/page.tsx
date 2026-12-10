"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

export default function AdminLoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!username.trim() || !password) {
      setError("Please enter both username and password.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/admin/auth/login/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = (await res.json()) as { error?: string; ok?: boolean };
      if (!res.ok || !data.ok) {
        setError(data.error || "Sign in failed.");
        return;
      }
      router.push("/admin/");
      router.refresh();
    } catch {
      setError("Network error while signing in.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="adm-login-wrap">
      <div className="adm-login-card">
        <div className="adm-login-brand">
          <img
            alt="Khosla Stone Kidney & Surgical Centre"
            height={52}
            src="/assets/images/logo/logo-khosla.webp"
            style={{ width: "auto", maxWidth: "190px", height: "auto" }}
            width={180}
          />
          <h1>Hospital CMS &amp; SEO Admin</h1>
          <p>Sign in to manage pages, dynamic SEO, head schemas, and inquiries.</p>
        </div>

        {error ? (
          <div aria-live="polite" className="adm-alert adm-alert-error" role="status">
            {error}
          </div>
        ) : null}

        <form onSubmit={handleSubmit}>
          <div className="adm-field">
            <label htmlFor="adminUsername">Username</label>
            <input
              autoCapitalize="none"
              autoComplete="username"
              autoCorrect="off"
              className="adm-input"
              enterKeyHint="next"
              id="adminUsername"
              name="username"
              required
              spellCheck={false}
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>

          <div className="adm-field">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <label htmlFor="adminPassword">Password</label>
              <button
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className="adm-btn-secondary"
                style={{
                  border: 0,
                  background: "transparent",
                  color: "#0f766e",
                  fontSize: "12.5px",
                  fontWeight: 600,
                  cursor: "pointer",
                  padding: "2px 4px",
                }}
                type="button"
                onClick={() => setShowPassword((v) => !v)}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            <input
              autoComplete="current-password"
              className="adm-input"
              enterKeyHint="done"
              id="adminPassword"
              name="password"
              required
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button
            className="adm-btn adm-btn-primary"
            disabled={loading}
            style={{ width: "100%", marginTop: "8px" }}
            type="submit"
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>
      </div>
    </main>
  );
}
