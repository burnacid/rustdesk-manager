import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Plus } from "lucide-react";
import { api, type ClientSetup, type DeployToken, type OIDCProvider, type ServerSettings } from "../lib/api";
import { dateTime, timeAgo } from "../lib/format";
import { Badge, Button, Card, ErrorText, Field, Input, Loading, Modal, PageHeader, Select, Table, Td } from "../components/ui";

export function Settings() {
  return (
    <>
      <PageHeader title="Settings" />
      <div className="space-y-6">
        <General />
        <ClientSetupCard />
        <Providers />
        <DeployTokens />
        <APITokens />
      </div>
    </>
  );
}

function Toggle({ label, help, checked, onChange, disabled }: { label: string; help: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="flex items-start gap-3 px-4 py-3">
      <input type="checkbox" className="mt-1" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="text-sm">
        <span className="font-medium">{label}</span>
        <span className="block text-slate-500 dark:text-slate-400">{help}</span>
      </span>
    </label>
  );
}

function General() {
  const qc = useQueryClient();
  const s = useQuery({ queryKey: ["settings"], queryFn: () => api<ServerSettings>("/settings") });
  const save = useMutation({
    mutationFn: (body: Partial<ServerSettings>) => api<ServerSettings>("/settings", { method: "PATCH", body }),
    onSuccess: (data) => qc.setQueryData(["settings"], data),
  });
  if (s.isPending) return <Loading />;
  if (s.error) return <ErrorText error={s.error} />;
  return (
    <Card title="General">
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        <Toggle
          label="Only accept registered devices"
          help="Machines must be registered with a deploy token (rustdesk --assign) before they appear. Devices already listed keep working."
          checked={s.data.require_registered}
          disabled={save.isPending}
          onChange={(v) => save.mutate({ require_registered: v })}
        />
        <Toggle
          label="Accept session recording uploads"
          help="The standard RustDesk app never uploads recordings; only custom-built clients do. Leave this off unless you use one."
          checked={s.data.accept_recordings}
          disabled={save.isPending}
          onChange={(v) => save.mutate({ accept_recordings: v })}
        />
        <Retention settings={s.data} />
        <div className="px-4 py-3 text-sm">
          <span className="font-medium">Public URL</span>
          <span className="block font-mono text-slate-500">{s.data.public_url}</span>
          <span className="block text-xs text-slate-500">Set with the PUBLIC_URL environment variable. Single sign-on redirects use it.</span>
        </div>
      </div>
      <div className="px-4 pb-3">
        <ErrorText error={save.error} />
      </div>
    </Card>
  );
}

function Retention({ settings }: { settings: ServerSettings }) {
  const qc = useQueryClient();
  const [audit, setAudit] = useState(String(settings.audit_retention_days));
  const [rec, setRec] = useState(String(settings.recording_retention_days));
  const [saved, setSaved] = useState(false);
  const save = useMutation({
    mutationFn: () =>
      api<ServerSettings>("/settings", {
        method: "PATCH",
        body: { audit_retention_days: Number(audit) || 0, recording_retention_days: Number(rec) || 0 },
      }),
    onSuccess: (data) => {
      qc.setQueryData(["settings"], data);
      setSaved(true);
    },
  });
  return (
    <form
      className="space-y-3 px-4 py-3 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        setSaved(false);
        save.mutate();
      }}
    >
      <div>
        <span className="font-medium">Keep old data</span>
        <span className="block text-slate-500 dark:text-slate-400">
          Older entries are deleted automatically once an hour. 0 keeps everything forever.
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Audit log (days)">
          <Input type="number" min={0} max={36500} value={audit} onChange={(e) => setAudit(e.target.value)} />
        </Field>
        <Field label="Recordings (days)">
          <Input type="number" min={0} max={36500} value={rec} onChange={(e) => setRec(e.target.value)} />
        </Field>
      </div>
      <ErrorText error={save.error} />
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={save.isPending}>
          Save
        </Button>
        {saved && <span className="text-green-700 dark:text-green-400">Saved</span>}
      </div>
    </form>
  );
}

function SetupRow({ label, value, help }: { label: string; value: string; help?: string }) {
  return (
    <div className="px-4 py-3 text-sm">
      <span className="mb-1 block font-medium">{label}</span>
      {value ? <CopyText text={value} /> : <span className="block text-slate-500">(leave empty)</span>}
      {help && <span className="mt-1 block text-xs text-slate-500">{help}</span>}
    </div>
  );
}

function ClientSetupCard() {
  const q = useQuery({ queryKey: ["client-setup"], queryFn: () => api<ClientSetup>("/client-setup") });
  if (q.isPending) return <Loading />;
  if (q.error) return <ErrorText error={q.error} />;
  const d = q.data;
  return (
    <Card title="RustDesk client setup">
      <p className="px-4 pt-3 text-sm text-slate-500 dark:text-slate-400">
        Enter these in the RustDesk app under Settings → Network → ID/Relay server. Fill in the Key too: without it the app can&apos;t
        verify your ID server. Signing in to the app also needs an hbbs that supports the secure TCP handshake; see Troubleshooting in
        the README.
      </p>
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        <SetupRow label="ID server" value={d.id_server} help="Set with ID_SERVER; defaults to the host of PUBLIC_URL." />
        <SetupRow label="Relay server" value={d.relay_server} help="Set with RELAY_SERVER. Empty means the client uses the ID server host." />
        <SetupRow label="API server" value={d.api_server} />
        {d.key_configured ? (
          <>
            <SetupRow label="Key" value={d.key} />
            <SetupRow
              label="Config string"
              value={d.config_string ?? ""}
              help="Paste with Import server config in the app's network settings, or run the command below as administrator on an installed client."
            />
            <SetupRow label="Install command" value={d.config_command ?? ""} />
            <SetupRow label="Set only the key" value={d.key_command ?? ""} />
          </>
        ) : (
          <div className="px-4 py-3 text-sm">
            <span className="font-medium">Key</span>
            <span className="block text-amber-600 dark:text-amber-400">
              Not found. Mount the hbbs data folder so {d.key_file || "id_ed25519.pub"} exists, or set HBBS_KEY to the contents of
              id_ed25519.pub.
            </span>
          </div>
        )}
      </div>
    </Card>
  );
}

function CopyText({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="flex items-center gap-2">
      <code className="min-w-0 flex-1 rounded bg-slate-100 px-2 py-1 text-xs break-all dark:bg-slate-950">{text}</code>
      <Button
        size="sm"
        type="button"
        onClick={() => {
          navigator.clipboard?.writeText(text).then(() => setCopied(true), () => {});
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        <Copy size={12} /> {copied ? "Copied" : "Copy"}
      </Button>
    </span>
  );
}

function Providers() {
  const settings = useQuery({ queryKey: ["settings"], queryFn: () => api<ServerSettings>("/settings") });
  const list = useQuery({ queryKey: ["oidc-providers"], queryFn: () => api<OIDCProvider[]>("/oidc-providers") });
  const [editing, setEditing] = useState<{ p: OIDCProvider | null } | null>(null);
  return (
    <Card
      title="Single sign-on (OpenID Connect)"
      actions={
        <Button size="sm" variant="primary" onClick={() => setEditing({ p: null })}>
          <Plus size={14} /> Add provider
        </Button>
      }
    >
      <div className="space-y-2 border-b border-slate-200 px-4 py-3 text-sm dark:border-slate-800">
        <p>
          Lets people sign in to RustDesk and this console with Google, Microsoft Entra, Keycloak, Authentik and other OpenID Connect providers.
          Register this redirect URL at the provider:
        </p>
        {settings.data && <CopyText text={settings.data.oidc_redirect_url} />}
      </div>
      {list.isPending ? (
        <Loading />
      ) : list.error ? (
        <div className="p-4">
          <ErrorText error={list.error} />
        </div>
      ) : (
        <Table head={["Name", "Issuer", "New users", ""]} empty={list.data.length === 0}>
          {list.data.map((p) => (
            <tr key={p.id}>
              <Td>
                <div className="flex items-center gap-2 font-medium">
                  {p.name} {!p.enabled && <Badge>Off</Badge>}
                </div>
              </Td>
              <Td className="font-mono text-xs break-all">{p.issuer}</Td>
              <Td>{p.auto_create ? "Created on first login" : "Must exist (matched by email)"}</Td>
              <Td className="text-right">
                <Button size="sm" variant="ghost" onClick={() => setEditing({ p })}>
                  Edit
                </Button>
              </Td>
            </tr>
          ))}
        </Table>
      )}
      {editing && <ProviderForm provider={editing.p} onClose={() => setEditing(null)} />}
    </Card>
  );
}

const issuerHints: Record<string, string> = {
  google: "https://accounts.google.com",
  azure: "https://login.microsoftonline.com/<tenant-id>/v2.0",
  keycloak: "https://keycloak.example.com/realms/<realm>",
};

function ProviderForm({ provider, onClose }: { provider: OIDCProvider | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({
    name: provider?.name ?? "",
    issuer: provider?.issuer ?? "",
    client_id: provider?.client_id ?? "",
    client_secret: "",
    scopes: provider?.scopes ?? "",
    auto_create: provider?.auto_create ?? false,
    trust_email: provider?.trust_email ?? false,
    enabled: provider?.enabled ?? true,
  });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const done = () => {
    qc.invalidateQueries({ queryKey: ["oidc-providers"] });
    onClose();
  };
  const save = useMutation({
    mutationFn: () => (provider ? api(`/oidc-providers/${provider.id}`, { method: "PATCH", body: f }) : api("/oidc-providers", { method: "POST", body: f })),
    onSuccess: done,
  });
  const remove = useMutation({ mutationFn: () => api(`/oidc-providers/${provider!.id}`, { method: "DELETE" }), onSuccess: done });
  const text = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const check = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.checked });

  return (
    <Modal title={provider ? `Edit ${provider.name}` : "Add sign-in provider"} open onClose={onClose} wide>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name (button label; google, azure, okta… get an icon)">
            <Input value={f.name} onChange={text("name")} required pattern="[a-zA-Z0-9_\-]{1,32}" />
          </Field>
          <Field label="Issuer URL">
            <Input value={f.issuer} onChange={text("issuer")} required placeholder={issuerHints[f.name.toLowerCase()] ?? "https://…"} />
          </Field>
          <Field label="Client ID">
            <Input value={f.client_id} onChange={text("client_id")} required />
          </Field>
          <Field label={provider?.has_secret ? "Client secret (saved; type to replace)" : "Client secret"}>
            <Input type="password" value={f.client_secret} onChange={text("client_secret")} autoComplete="new-password" />
          </Field>
        </div>
        <Field label="Extra scopes (optional, besides openid email profile)">
          <Input value={f.scopes} onChange={text("scopes")} />
        </Field>
        <div className="space-y-2 text-sm">
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1" checked={f.auto_create} onChange={check("auto_create")} />
            <span>
              Create a user on first sign-in
              <span className="block text-xs text-slate-500">Off: only people who already have a user here (same email) can sign in.</span>
            </span>
          </label>
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1" checked={f.trust_email} onChange={check("trust_email")} />
            <span>
              Trust email addresses from this provider
              <span className="block text-xs text-slate-500">
                Needed for Microsoft Entra, which doesn&apos;t mark emails as verified. Only turn on for a provider whose users can&apos;t pick any email address.
              </span>
            </span>
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={f.enabled} onChange={check("enabled")} /> Enabled
          </label>
        </div>
        <ErrorText error={save.error ?? remove.error} />
        <div className="flex justify-between gap-2 pt-2">
          {provider ? (
            confirmDelete ? (
              <Button type="button" variant="danger" disabled={remove.isPending} onClick={() => remove.mutate()}>
                Really delete?
              </Button>
            ) : (
              <Button type="button" variant="ghost" className="text-red-600" onClick={() => setConfirmDelete(true)}>
                Delete
              </Button>
            )
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={save.isPending}>
              Save
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

function DeployTokens() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["deploy-tokens"], queryFn: () => api<DeployToken[]>("/deploy-tokens") });
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [days, setDays] = useState("0");
  const [created, setCreated] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () => api<{ token: string }>("/deploy-tokens", { method: "POST", body: { name, expires_days: Number(days) } }),
    onSuccess: (res) => {
      setCreated(res.token);
      setName("");
      qc.invalidateQueries({ queryKey: ["deploy-tokens"] });
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => api(`/deploy-tokens/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["deploy-tokens"] }),
  });
  const example = `rustdesk.exe --assign --token ${created ?? "<token>"} --device_group_name "Office" --user_name alice`;

  return (
    <Card
      title="Deploy tokens"
      actions={
        <Button size="sm" variant="primary" onClick={() => setCreating(true)}>
          <Plus size={14} /> New token
        </Button>
      }
    >
      <div className="space-y-2 border-b border-slate-200 px-4 py-3 text-sm dark:border-slate-800">
        <p>
          Used by install scripts to register a machine and assign its owner, group, strategy or address book. Run as administrator on an
          installed RustDesk:
        </p>
        <CopyText text={example} />
        <p className="text-xs text-slate-500">
          Other options: --strategy_name, --address_book_name (with --address_book_tag, --address_book_alias, --address_book_password), --note,
          --device_name, --device_username.
        </p>
      </div>
      {list.isPending ? (
        <Loading />
      ) : (
        <Table head={["Name", "Token", "Expires", "Created", ""]} empty={(list.data ?? []).length === 0}>
          {list.data?.map((t) => (
            <tr key={t.id}>
              <Td className="font-medium">{t.name}</Td>
              <Td className="font-mono text-xs">{t.prefix}…</Td>
              <Td>{t.expires_at ? dateTime(t.expires_at) : "Never"}</Td>
              <Td>{dateTime(t.created_at)}</Td>
              <Td className="text-right">
                <Button size="sm" variant="ghost" disabled={remove.isPending} onClick={() => remove.mutate(t.id)}>
                  Revoke
                </Button>
              </Td>
            </tr>
          ))}
        </Table>
      )}
      <Modal
        title={created ? "Token created" : "New deploy token"}
        open={creating}
        onClose={() => {
          setCreating(false);
          setCreated(null);
        }}
      >
        {created ? (
          <div className="space-y-3 text-sm">
            <p>Copy it now; it won&apos;t be shown again.</p>
            <CopyText text={created} />
          </div>
        ) : (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              create.mutate();
            }}
          >
            <Field label="Name">
              <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} required placeholder="e.g. Office rollout" />
            </Field>
            <Field label="Expires">
              <Select value={days} onChange={(e) => setDays(e.target.value)} className="w-full">
                <option value="1">After 1 day</option>
                <option value="7">After 7 days</option>
                <option value="30">After 30 days</option>
                <option value="0">Never</option>
              </Select>
            </Field>
            <ErrorText error={create.error} />
            <div className="flex justify-end">
              <Button variant="primary" type="submit" disabled={create.isPending}>
                Create
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </Card>
  );
}

type APIToken = { id: number; name: string; owner: string; last_used_at: string; expires_at: string | null; created_at: string };

function APITokens() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["api-tokens"], queryFn: () => api<APIToken[]>("/api-tokens") });
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [days, setDays] = useState("90");
  const [created, setCreated] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () => api<{ token: string }>("/api-tokens", { method: "POST", body: { name, expires_days: Number(days) } }),
    onSuccess: (res) => {
      setCreated(res.token);
      setName("");
      qc.invalidateQueries({ queryKey: ["api-tokens"] });
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => api(`/api-tokens/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["api-tokens"] }),
  });
  const example = `curl -H "Authorization: Bearer ${created ?? "<token>"}" ${window.location.origin}/admin/api/devices`;

  return (
    <Card
      title="API tokens"
      actions={
        <Button size="sm" variant="primary" onClick={() => setCreating(true)}>
          <Plus size={14} /> New token
        </Button>
      }
    >
      <div className="space-y-2 border-b border-slate-200 px-4 py-3 text-sm dark:border-slate-800">
        <p>
          Let scripts use the admin API with full admin rights. A token acts as the admin who created it and stops working if that account is
          disabled, loses admin rights or changes its password.
        </p>
        <CopyText text={example} />
      </div>
      {list.isPending ? (
        <Loading />
      ) : (
        <Table head={["Name", "Created by", "Last used", "Expires", ""]} empty={(list.data ?? []).length === 0}>
          {list.data?.map((t) => (
            <tr key={t.id}>
              <Td className="font-medium">{t.name}</Td>
              <Td>{t.owner}</Td>
              <Td>
                <span title={dateTime(t.last_used_at)}>{Math.abs(Date.parse(t.last_used_at) - Date.parse(t.created_at)) < 2000 ? "Never" : timeAgo(t.last_used_at)}</span>
              </Td>
              <Td>{t.expires_at ? dateTime(t.expires_at) : "Never"}</Td>
              <Td className="text-right">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={remove.isPending}
                  onClick={() => confirm(`Revoke the API token "${t.name}"? Scripts using it stop working.`) && remove.mutate(t.id)}
                >
                  Revoke
                </Button>
              </Td>
            </tr>
          ))}
        </Table>
      )}
      <Modal
        title={created ? "Token created" : "New API token"}
        open={creating}
        onClose={() => {
          setCreating(false);
          setCreated(null);
        }}
      >
        {created ? (
          <div className="space-y-3 text-sm">
            <p>Copy it now; it won&apos;t be shown again.</p>
            <CopyText text={created} />
          </div>
        ) : (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              create.mutate();
            }}
          >
            <Field label="Name">
              <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} required placeholder="e.g. Inventory sync" />
            </Field>
            <Field label="Expires">
              <Select value={days} onChange={(e) => setDays(e.target.value)} className="w-full">
                <option value="30">After 30 days</option>
                <option value="90">After 90 days</option>
                <option value="365">After 1 year</option>
                <option value="0">Never</option>
              </Select>
            </Field>
            <ErrorText error={create.error} />
            <div className="flex justify-end">
              <Button variant="primary" type="submit" disabled={create.isPending}>
                Create
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </Card>
  );
}
