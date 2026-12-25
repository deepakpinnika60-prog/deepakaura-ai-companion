import { useCallback, useEffect, useState } from "react";
import {
  Link2,
  RefreshCw,
  Search,
  ShieldCheck,
  Loader2,
  ArrowLeft,
  Plus,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import {
  MAX_CONNECTOR_CATALOG,
  maxCustomConnection,
  maxCatalogConnection,
} from "@/lib/auraMaxCatalog";
import { AuraMaxAppIcon } from "./AuraMaxAppIcon";
import { GoogleApps } from "./MaxExtras";
import { authHeaders } from "@/lib/authHeaders";
import {
  maxConnectionState,
  maxConnectionUrl,
  parseMaxConnections,
  type MaxConnection,
} from "@/lib/auraMaxConnections";

/** Uses the same owner-scoped app connections as MAX's research engine. */
export function AuraMaxConnectors({ onBrowse }: { onBrowse?: (goal: string) => void }) {
  const [connections, setConnections] = useState<MaxConnection[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "signed-out" | "error">("loading");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [selected, setSelected] = useState<string>();
  const [busy, setBusy] = useState<string>();
  const [googleReady, setGoogleReady] = useState(false);
  const [googleError, setGoogleError] = useState("");
  const [custom, setCustom] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customUrl, setCustomUrl] = useState("");
  const [customError, setCustomError] = useState("");
  const load = useCallback(async () => {
    setState("loading");
    setError("");
    setGoogleReady(false);
    setGoogleError("");
    try {
      const headers = await authHeaders();
      if (!headers.Authorization) {
        setConnections([]);
        setState("signed-out");
        return;
      }
      const res = await fetch("/api/mcp/list", { headers });
      if (!res.ok)
        throw new Error(
          "Your connections could not be loaded. Retry when your account service is available.",
        );
      setConnections(parseMaxConnections(await res.json()));
      setState("ready");
      try {
        const google = await fetch("/api/max", {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ action: "google", op: "status" }),
        });
        if (!google.ok) throw new Error();
        const data: unknown = await google.json();
        const ready = data && typeof data === "object" && "ready" in data ? data.ready : null;
        if (!Array.isArray(ready)) throw new Error();
        setGoogleReady(ready.length > 0);
        if (!ready.length)
          setGoogleError("Google connections are not configured for this app yet.");
      } catch {
        setGoogleError(
          "Google connection availability could not be checked. Retry before connecting.",
        );
      }
    } catch (e) {
      setConnections([]);
      setState("error");
      setError(e instanceof Error ? e.message : "Connections are unavailable.");
    }
  }, []);
  useEffect(() => {
    void load();
    const refresh = () => {
      void load();
    };
    const message = (ev: MessageEvent) => {
      if (ev.origin === window.location.origin && ev.data?.type === "aura-mcp") refresh();
    };
    window.addEventListener("aura-apps-changed", refresh);
    window.addEventListener("message", message);
    return () => {
      window.removeEventListener("aura-apps-changed", refresh);
      window.removeEventListener("message", message);
    };
  }, [load]);

  async function change(name: string, url: string, connection?: MaxConnection) {
    if (state !== "ready") return;
    const popup = connection
      ? null
      : window.open("", "max-app-signin", "width=520,height=720,popup=yes");
    if (!connection && !popup) {
      toast.error("Allow the sign-in popup, then connect again.");
      return;
    }
    setBusy(url);
    try {
      const headers = await authHeaders();
      if (!headers.Authorization)
        throw new Error("A verified account is required to connect apps.");
      const res = await fetch(connection ? "/api/mcp/disconnect" : "/api/mcp/connect", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(connection ? { id: connection.id } : { name, url }),
      });
      const data = (await res.json()) as {
        error?: string;
        status?: string;
        authorizationUrl?: string;
      };
      if (!res.ok) throw new Error(data.error || "The service could not complete this request.");
      if (connection) toast.success(`${name} disconnected`);
      else if (data.status === "oauth" && data.authorizationUrl && popup) {
        popup.location.href = data.authorizationUrl;
        toast.info(`Finish ${name} sign-in in the popup. MAX will refresh after authorization.`);
      } else {
        popup?.close();
        if (data.status === "api_key_required")
          throw new Error(`${name} needs official sign-in configuration before it can connect.`);
        toast.info(`${name} connection requested. Check its status below.`);
      }
      window.dispatchEvent(new Event("aura-apps-changed"));
    } catch (e) {
      popup?.close();
      toast.error(e instanceof Error ? e.message : "Could not update this connection.");
    } finally {
      setBusy(undefined);
    }
  }
  const app = MAX_CONNECTOR_CATALOG.find((a) => a.id === selected);
  const conn = app
    ? maxCatalogConnection(app, connections)
    : connections.find((c) => c.id === selected);
  const connected = connections.filter((c) => c.status === "connected").length;
  const matches = MAX_CONNECTOR_CATALOG.filter(
    (a) =>
      (filter === "All" ||
        (filter === "Connected" && maxCatalogConnection(a, connections)?.status === "connected") ||
        a.category === filter) &&
      `${a.name} ${a.tagline} ${a.setup ?? ""}`.toLowerCase().includes(query.toLowerCase().trim()),
  );
  return (
    <section className="mx-connectors">
      <div className="mx-connect-heading">
        <div>
          <h3>Connect your world.</h3>
          <p className="mx-footnote">
            One workspace for your apps. Choose what MAX can read, and review what it changes.
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Refresh MAX connectors"
          onClick={() => void load()}
          disabled={state === "loading" || !!busy}
        >
          <RefreshCw size={16} />
        </Button>
      </div>
      <div className="mx-connection-summary">
        <Link2 size={16} />
        <span>
          {state === "ready"
            ? `${connected} connected · ${connections.filter((c) => c.status === "pending").length} awaiting sign-in`
            : state === "loading"
              ? "Checking your connections…"
              : "Account connections unavailable"}
        </span>
      </div>
      {state === "signed-out" && (
        <p role="status" className="mx-connector-notice">
          The website password opens screens only. A verified account and active Lovable Cloud are
          required to connect private apps.
        </p>
      )}
      {error && (
        <p role="alert" className="mx-error-banner">
          {error}
        </p>
      )}
      {custom ? (
        <form
          className="mx-connector-detail"
          onSubmit={(event) => {
            event.preventDefault();
            try {
              const value = maxCustomConnection(customName, customUrl);
              setCustomError("");
              void change(value.name, value.url);
            } catch (error) {
              setCustomError(
                error instanceof Error ? error.message : "Check the connection details.",
              );
            }
          }}
        >
          <Button type="button" variant="ghost" onClick={() => setCustom(false)}>
            <ArrowLeft size={15} />
            All connectors
          </Button>
          <h3>Connect another app</h3>
          <p className="mx-footnote">
            Use a remote MCP link published by the service. You will review its sign-in permissions
            before access is granted. Never paste a private key here.
          </p>
          <label className="mx-field">
            App name
            <input
              aria-label="Custom app name"
              maxLength={60}
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
            />
          </label>
          <label className="mx-field">
            Official connection link
            <input
              aria-label="Custom connection link"
              type="url"
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              placeholder="https://service.example/mcp"
            />
          </label>
          {customError && (
            <p role="alert" className="mx-connector-notice">
              {customError}
            </p>
          )}
          <Button
            type="submit"
            disabled={state !== "ready" || !!busy || !customName.trim() || !customUrl.trim()}
          >
            <Link2 size={15} />
            Continue to authorization
          </Button>
        </form>
      ) : selected && (app || conn) ? (
        <div className="mx-connector-detail">
          <Button variant="ghost" onClick={() => setSelected(undefined)}>
            <ArrowLeft size={15} /> All connectors
          </Button>
          <AuraMaxAppIcon id={app?.id ?? "custom"} name={app?.name ?? conn?.name ?? "App"} />
          <h3>{app?.name ?? conn?.name}</h3>
          <p className="mx-footnote">{app?.about ?? "A service connected to your own account."}</p>
          <strong>
            {app?.mode === "website"
              ? "Website access · not an account connection"
              : app?.mode === "google"
                ? "Uses Google authorization"
                : maxConnectionState(conn)}
          </strong>
          {app?.setup && !conn && (
            <p className="mx-connector-notice">{app.setup}. This is not enabled in MAX yet.</p>
          )}
          {app?.source && (
            <a
              className="mx-source-link"
              href={app.source}
              target="_blank"
              rel="noopener noreferrer"
            >
              Official setup guide
              <ExternalLink size={13} />
            </a>
          )}
          <p className="mx-footnote">
            MAX background tasks use read-only actions. Sending, publishing and other changes wait
            for your approval. No access is granted just by opening this screen.
          </p>
          {conn && (
            <ul className="mx-connector-tools">
              {conn.tools.map((t) => (
                <li key={t.name}>
                  <span>{t.title ?? t.name}</span>
                  <small>{t.readOnly ? "Read-only" : "Approval required"}</small>
                </li>
              ))}
              {!conn.tools.length && <li>Actions appear after successful authorization.</li>}
            </ul>
          )}
          {app?.mode === "google" ? (
            googleReady ? (
              <ul className="mx-google-connectors">
                <GoogleApps rows only={[app.googleId!]} />
              </ul>
            ) : (
              <p className="mx-connector-notice">
                {googleError ||
                  "Google authorization requires a verified account and configured Google connections."}
              </p>
            )
          ) : app?.mode !== "website" ? (
            <Button
              disabled={state !== "ready" || !!busy || (!!app?.setup && !conn)}
              onClick={() => void change(app?.name ?? conn!.name, app?.url ?? conn!.url, conn)}
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Link2 size={15} />}
              {conn ? "Disconnect" : "Connect account"}
            </Button>
          ) : null}
          {app?.website && (
            <div className="mx-service-actions">
              <a
                className="mx-website-link"
                href={app.website}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink size={15} />
                Open {app.name} website
              </a>
              {onBrowse && (
                <Button
                  variant="outline"
                  onClick={() =>
                    onBrowse(
                      `Research ${app.website} for me. ${app.tagline}. Do not sign in, publish, order or pay without my involvement.`,
                    )
                  }
                >
                  <Search size={15} />
                  Plan a browser task
                </Button>
              )}
            </div>
          )}
          {conn && conn.status !== "connected" && (
            <p className="mx-footnote">
              To reconnect, disconnect this incomplete connection, then connect again. No existing
              authorization is removed automatically.
            </p>
          )}
        </div>
      ) : (
        <>
          <label className="mx-connector-search">
            <Search size={16} />
            <input
              aria-label="Search MAX connectors"
              placeholder="Find an app or a capability"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="mx-connector-filters">
            {[
              "All",
              "Connected",
              "Google",
              "Food & shopping",
              "Social",
              "Popular",
              "Productivity",
              "Developer",
              "Learning",
            ].map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
              >
                {f}
              </button>
            ))}
          </div>
          <div className="mx-catalog-caption">
            <span>{matches.length} options · authorization required</span>
            <Button variant="outline" size="sm" onClick={() => setCustom(true)}>
              <Plus size={14} />
              Add another app
            </Button>
          </div>
          <div className="mx-connector-grid">
            {matches.map((a) => {
              const c = maxCatalogConnection(a, connections);
              return (
                <button
                  type="button"
                  key={a.id}
                  className="mx-connector-card"
                  onClick={() => setSelected(a.id)}
                  aria-label={`Manage ${a.name}`}
                >
                  <AuraMaxAppIcon id={a.id} name={a.name} />
                  <span>
                    <strong>{a.name}</strong>
                    <span>{a.tagline}</span>
                    <small>
                      {a.mode === "google"
                        ? "Google authorization"
                        : a.mode === "website"
                          ? "Website · no direct integration"
                          : !c && a.setup
                            ? "Setup required"
                            : maxConnectionState(c)}
                    </small>
                  </span>
                  <Link2 size={15} />
                </button>
              );
            })}
          </div>
          {!matches.length && <p className="mx-footnote">No matching connectors.</p>}
          {connections
            .filter(
              (c) =>
                !MAX_CONNECTOR_CATALOG.some((a) => maxCatalogConnection(a, [c]) !== undefined) &&
                `${c.name} ${c.url}`.toLowerCase().includes(query.toLowerCase().trim()) &&
                (filter === "All" || (filter === "Connected" && c.status === "connected")),
            )
            .map((c) => (
              <Button variant="outline" key={c.id} onClick={() => setSelected(c.id)}>
                {c.name} · {maxConnectionState(c)}
              </Button>
            ))}
        </>
      )}
      <p className="mx-footnote mx-connector-boundary">
        <ShieldCheck size={14} /> Catalog entries are connection options, not proof of
        authorization. Service permissions and configuration determine which actions can run.
      </p>
    </section>
  );
}
