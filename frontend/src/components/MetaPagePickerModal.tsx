import { useEffect, useState } from "react";
import { AlertCircle, Check, Facebook, Instagram, RefreshCw, X } from "lucide-react";
import { api } from "../api";

interface PendingPage {
  id: string;
  name: string;
  igUserId: string;
  igUsername: string;
}

interface Props {
  pickId: string | null;
  onClose: () => void;
  onSelected: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function MetaPagePickerModal({ pickId, onClose, onSelected, onNotify }: Props) {
  const [targetProfileId, setTargetProfileId] = useState<string>("");
  const [fromSavedSession, setFromSavedSession] = useState(false);
  const [pages, setPages] = useState<PendingPage[]>([]);
  const [granted, setGranted] = useState<string[]>([]);
  const [declined, setDeclined] = useState<string[]>([]);
  const [manualIgByPage, setManualIgByPage] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [reauthing, setReauthing] = useState(false);
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  useEffect(() => {
    if (!pickId) return;
    setLoading(true);
    api
      .getPendingMetaSelection(pickId)
      .then((res) => {
        setTargetProfileId(res.profileId);
        setFromSavedSession(Boolean(res.fromSavedSession));
        setPages(res.pages);
        setGranted(res.grantedPermissions || []);
        setDeclined(res.declinedPermissions || []);
      })
      .catch((err) => {
        onNotify((err as Error).message, true);
        onClose();
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickId]);

  if (!pickId) return null;

  async function handleReauthenticate() {
    if (!targetProfileId) return;
    setReauthing(true);
    try {
      const res = await api.getMetaOAuthUrl(targetProfileId, true);
      if (res.authUrl) {
        window.location.href = res.authUrl;
      }
    } catch (err) {
      onNotify((err as Error).message, true);
      setReauthing(false);
    }
  }

  async function handleChoose(page: PendingPage, target: "both" | "facebook" | "instagram") {
    if (!pickId) return;
    const manualIgUserId = manualIgByPage[page.id]?.trim() || "";
    const resolvedIg = manualIgUserId || page.igUserId;

    if (target === "instagram" && !resolvedIg) {
      onNotify("No Instagram account ID found on this Page. Check Instagram permissions or paste IG User ID.", true);
      return;
    }

    setSubmittingId(`${page.id}-${target}`);
    try {
      await api.selectMetaPage(pickId, page.id, { target, manualIgUserId });
      onSelected();
      onClose();
      onNotify(
        resolvedIg
          ? `Connected Facebook (${page.name}) & Instagram (@${page.igUsername || resolvedIg}).`
          : `Connected Facebook Page (${page.name}).`
      );
    } catch (err) {
      onNotify((err as Error).message, true);
    } finally {
      setSubmittingId(null);
    }
  }

  const missingIgPerm =
    !granted.includes("instagram_basic") || !granted.includes("instagram_content_publish");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 dark:bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl glass-modal rounded-3xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-gh-text">
                Choose Facebook Page &amp; Linked Instagram Account
              </h3>
              {fromSavedSession && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gh-green/15 text-gh-green border border-gh-green/30">
                  Saved Facebook session (no re-login)
                </span>
              )}
            </div>
            <p className="text-xs text-gh-muted mt-0.5">
              Found {pages.length} Page(s) on your Meta login. Pick which asset to bind to this profile.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {targetProfileId && (
              <button
                onClick={() => void handleReauthenticate()}
                disabled={reauthing || submittingId !== null}
                title="Sign in with Facebook again or grant access to newly added Pages"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-medium glass-well hover:border-gh-borderStrong text-gh-text"
              >
                <RefreshCw className={`w-3 h-3 ${reauthing ? "animate-spin" : ""}`} />
                Re-authenticate
              </button>
            )}
            <button onClick={onClose} className="text-gh-muted hover:text-gh-text p-1">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {(missingIgPerm || declined.length > 0) && (
          <div className="p-3 rounded-2xl bg-gh-amber/15 border border-gh-amber/30 text-xs text-gh-amber space-y-1">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              Meta Permission Notice
            </div>
            <div className="text-gh-text">
              Granted: <code className="font-mono">{granted.join(", ") || "none"}</code>
              {declined.length > 0 && (
                <>
                  {" · "}Declined: <code className="font-mono text-gh-red">{declined.join(", ")}</code>
                </>
              )}
            </div>
            {missingIgPerm && (
              <div className="text-gh-muted">
                <code>instagram_basic</code> / <code>instagram_content_publish</code> were not granted, so Meta hides linked Instagram accounts. Enable them in Meta App → Use cases → Customize, and opt into your Instagram accounts in Facebook Login.
              </div>
            )}
          </div>
        )}

        <div className="p-3 rounded-2xl glass-well text-[11px] text-gh-muted space-y-1">
          <div className="font-semibold text-gh-text">Missing one of your 3 Pages?</div>
          <div>
            Facebook hides unchecked Pages from earlier logins. Open{" "}
            <a
              href="https://www.facebook.com/settings?tab=business_tools"
              target="_blank"
              rel="noreferrer"
              className="text-gh-blue underline"
            >
              Facebook Business Integrations
            </a>{" "}
            → click <strong>View and edit</strong> next to your app → check <strong>all 3 Pages</strong> &amp; their Instagram accounts, then reconnect OAuth. Also ensure you have <strong>Full Control</strong> on all Pages in <code>business.facebook.com</code>.
          </div>
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-gh-muted">Loading Pages...</div>
        ) : (
          <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
            {pages.map((p) => (
              <div key={p.id} className="p-3.5 rounded-2xl glass-well space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-gh-text">
                      <Facebook className="w-3.5 h-3.5 text-gh-blue shrink-0" />
                      <span className="truncate">{p.name}</span>
                      <span className="text-[10px] font-mono text-gh-subtle">({p.id})</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-gh-muted">
                      <Instagram className="w-3.5 h-3.5 text-gh-orange shrink-0" />
                      {p.igUserId ? (
                        <span className="text-gh-green font-medium">
                          @{p.igUsername || p.igUserId} ({p.igUserId})
                        </span>
                      ) : (
                        <span className="text-gh-orange">
                          No linked IG Business account returned by Meta
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => void handleChoose(p, "facebook")}
                      disabled={submittingId !== null}
                      className="px-2.5 py-1.5 rounded-xl text-[11px] font-medium glass-panel hover:border-gh-borderStrong text-gh-text"
                    >
                      FB Only
                    </button>
                    <button
                      onClick={() => void handleChoose(p, "both")}
                      disabled={submittingId !== null}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold slice-gradient-btn"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {p.igUserId || manualIgByPage[p.id]?.trim() ? "Connect FB + IG" : "Connect Page"}
                    </button>
                  </div>
                </div>

                {!p.igUserId && (
                  <input
                    value={manualIgByPage[p.id] || ""}
                    onChange={(e) =>
                      setManualIgByPage((prev) => ({ ...prev, [p.id]: e.target.value }))
                    }
                    placeholder="Optional: paste IG Business User ID if linked IG didn't return automatically"
                    className="w-full px-2.5 py-1.5 text-[11px] gh-input"
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
