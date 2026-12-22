import { useState } from "react";
import { Eye, EyeOff, Lock, Moon, ShieldCheck, Sun, X } from "lucide-react";
import { api, setStoredToken } from "../api";

interface Props {
  needsSetup: boolean;
  darkMode: boolean;
  onToggleTheme: () => void;
  onAuthenticated: (username: string) => void;
}

export function LoginView({ needsSetup, darkMode, onToggleTheme, onAuthenticated }: Props) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (needsSetup && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = needsSetup
        ? await api.setupAdmin(username.trim(), password)
        : await api.login(username.trim(), password);
      setStoredToken(res.token);
      onAuthenticated(res.username);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative">
      <button
        onClick={onToggleTheme}
        title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
        className="fixed top-5 right-5 p-2.5 rounded-xl glass-panel hover:border-gh-borderStrong text-gh-text transition"
      >
        {darkMode ? <Sun className="w-4 h-4 text-gh-orange" /> : <Moon className="w-4 h-4 text-gh-blue" />}
      </button>

      <div className="w-full max-w-md glass-panel rounded-3xl p-7 space-y-6 border border-gh-borderStrong">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl slice-gradient-btn flex items-center justify-center font-bold text-base">
            M+
          </div>
          <div>
            <h1 className="text-xl font-bold text-gh-text tracking-tight">ManagerPlus</h1>
            <p className="text-xs text-gh-muted">
              {needsSetup
                ? "First-time setup · Create the single owner login"
                : "Single-owner protected creator workspace"}
            </p>
          </div>
        </div>

        <div className="p-3 rounded-2xl glass-well flex items-center gap-2.5 text-xs text-gh-muted">
          <ShieldCheck className="w-4 h-4 text-gh-green shrink-0" />
          <span>
            {needsSetup
              ? "Once created, public registration permanently locks so only you can log in."
              : "Protected by scrypt hashing, signed session tokens & login rate limiting."}
          </span>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-gh-red/15 border border-gh-red/35 text-xs text-gh-red flex items-start justify-between gap-2">
            <span className="break-words">{error}</span>
            <button
              type="button"
              onClick={() => setError("")}
              aria-label="Close error"
              title="Dismiss error"
              className="p-0.5 rounded-md hover:bg-gh-red/20 text-gh-red shrink-0 transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-gh-muted mb-1.5">Username</label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. shiva"
              minLength={3}
              required
              autoFocus
              className="w-full px-3.5 py-2.5 text-sm gh-input"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gh-muted mb-1.5">Password</label>
            <div className="relative">
              <input
                type={showPwd ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={needsSetup ? "Minimum 8 characters" : "Enter your password"}
                minLength={needsSetup ? 8 : 1}
                required
                className="w-full pl-3.5 pr-10 py-2.5 text-sm gh-input"
              />
              <button
                type="button"
                onClick={() => setShowPwd((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gh-subtle hover:text-gh-text"
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {needsSetup && (
            <div>
              <label className="block text-xs font-medium text-gh-muted mb-1.5">Confirm Password</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                minLength={8}
                required
                className="w-full px-3.5 py-2.5 text-sm gh-input"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl text-sm font-semibold slice-gradient-btn flex items-center justify-center gap-2"
          >
            <Lock className="w-4 h-4" />
            {submitting
              ? "Verifying..."
              : needsSetup
                ? "Create Owner Account & Enter"
                : "Sign In"}
          </button>
        </form>

        <div className="pt-2 border-t border-gh-border flex items-center justify-center gap-3 text-[11px] text-gh-muted">
          <a href="/privacy.html" className="hover:text-gh-text underline">
            Privacy Policy
          </a>
          <span>·</span>
          <a href="/terms.html" className="hover:text-gh-text underline">
            Terms of Service
          </a>
        </div>
      </div>
    </div>
  );
}
