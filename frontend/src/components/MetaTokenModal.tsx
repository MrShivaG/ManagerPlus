import { useState } from "react";
import { api } from "../api";

interface Props {
  profileId: string | null;
  profileName?: string;
  onClose: () => void;
  onSaved: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function MetaTokenModal({ profileId, profileName, onClose, onSaved, onNotify }: Props) {
  const [fbPageId, setFbPageId] = useState("");
  const [fbPageName, setFbPageName] = useState("");
  const [fbToken, setFbToken] = useState("");
  const [igUserId, setIgUserId] = useState("");
  const [igUsername, setIgUsername] = useState("");
  const [igToken, setIgToken] = useState("");
  const [saving, setSaving] = useState(false);

  if (!profileId) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!profileId) return;
    setSaving(true);
    try {
      await api.connectMetaManual(profileId, {
        facebook:
          fbPageId && fbToken
            ? { pageId: fbPageId, pageName: fbPageName, accessToken: fbToken }
            : undefined,
        instagram:
          igUserId && igToken
            ? { igUserId, username: igUsername, linkedPageId: fbPageId, accessToken: igToken }
            : undefined,
      });
      onSaved();
      onClose();
      onNotify("Saved Meta / Facebook / Instagram account tokens.");
    } catch (err) {
      onNotify((err as Error).message, true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 dark:bg-black/60 backdrop-blur-sm p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg glass-modal rounded-3xl p-5 space-y-4"
      >
        <div>
          <h3 className="text-sm font-semibold text-gh-text">
            Configure Meta Tokens {profileName ? `— ${profileName}` : ""}
          </h3>
          <p className="text-xs text-gh-muted mt-1">
            Paste a Facebook Page ID &amp; Page Access Token and/or Instagram Business Account ID &amp; Token.
          </p>
        </div>

        <div className="space-y-2.5 p-3.5 rounded-2xl glass-well">
          <div className="text-xs font-semibold text-gh-blue">Facebook Page</div>
          <div className="grid grid-cols-2 gap-2">
            <input
              value={fbPageId}
              onChange={(e) => setFbPageId(e.target.value)}
              placeholder="Page ID"
              className="px-2.5 py-1.5 text-xs gh-input"
            />
            <input
              value={fbPageName}
              onChange={(e) => setFbPageName(e.target.value)}
              placeholder="Page Display Name"
              className="px-2.5 py-1.5 text-xs gh-input"
            />
          </div>
          <input
            type="password"
            value={fbToken}
            onChange={(e) => setFbToken(e.target.value)}
            placeholder="Page Access Token"
            className="w-full px-2.5 py-1.5 text-xs gh-input"
          />
        </div>

        <div className="space-y-2.5 p-3.5 rounded-2xl glass-well">
          <div className="text-xs font-semibold text-gh-orange">Instagram Professional Account</div>
          <div className="grid grid-cols-2 gap-2">
            <input
              value={igUserId}
              onChange={(e) => setIgUserId(e.target.value)}
              placeholder="IG User ID"
              className="px-2.5 py-1.5 text-xs gh-input"
            />
            <input
              value={igUsername}
              onChange={(e) => setIgUsername(e.target.value)}
              placeholder="@username"
              className="px-2.5 py-1.5 text-xs gh-input"
            />
          </div>
          <input
            type="password"
            value={igToken}
            onChange={(e) => setIgToken(e.target.value)}
            placeholder="Long-Lived Page/IG Access Token"
            className="w-full px-2.5 py-1.5 text-xs gh-input"
          />
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs text-gh-muted hover:text-gh-text"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-1.5 rounded-xl text-xs font-semibold slice-gradient-btn"
          >
            {saving ? "Saving..." : "Save Tokens"}
          </button>
        </div>
      </form>
    </div>
  );
}
