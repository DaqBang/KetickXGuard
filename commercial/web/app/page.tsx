"use client";
import { HR, type Personnel } from "./hr";
import { Calendar } from "lucide-react";
import { Books, type LedgerData } from "./books";
import { BookOpen } from "lucide-react";
import { pending, enqueue, remove, type Pending, type Offline } from "./outbox";
import { money } from "./ui";
import { Overview, type Day } from "./overview";
import { Guardian, type Alert } from "./guardian";
import { ShieldCheck } from "lucide-react";
import { Jobs, type Job } from "./jobs";
import { Wrench } from "lucide-react";
import { CRM } from "./crm";
import { Contact } from "lucide-react";
import { Documents, type Doc } from "./documents";
import { FileText } from "lucide-react";
import { Stock } from "./stock";
import { Boxes } from "lucide-react";
import { Retail, type RetailData } from "./retail";
import { ShoppingCart } from "lucide-react";
import { useState, useEffect, useRef, ReactNode } from "react";
import {
  LayoutDashboard,
  Users,
  History,
  Monitor,
  RefreshCw,
} from "lucide-react";
import { Frame, Filter, brand, useDisplay } from "./ui";
type Account = { login: string; role: string; enabled: boolean };
type Workspace = Personnel &
  RetailData &
  LedgerData & {
    limit?: number;
    branches?: {
      id: string;
      name: string;
      status: string;
      expiresAt: string;
      net: number;
    }[];
    tasks?: Record<string, number>;
    ai?: boolean;
    brief?: string;
    offline?: Offline;
    days?: Day[];
    alerts?: Alert[];
    jobs?: Job[];
    link?: string;
    shared?: string;
    documents?: Doc[];
    mfa: boolean;
    secret?: string;
    recovery?: string;
    companies?: {
      id: string;
      name: string;
      status: string;
      expiresAt: string;
      seats: number;
      branchLimit: number;
      parentId?: string;
      _count: { users: number };
    }[];
    login: string;
    role: string;
    company?: string;
    seats?: number;
    expires?: string;
    users?: Account[];
    sessions: { current: boolean; ref: string; created: string }[];
    events?: {
      actor: string;
      action: string;
      detail: string;
      createdAt: string;
    }[];
  };
function date(s: string) {
  return new Date(s).toLocaleString("en-MY", {
    timeZone: "Asia/Kuala_Lumpur",
    dateStyle: "medium",
    timeStyle: "short",
  });
}
export default function Home() {
  const { t, controls } = useDisplay();
  const [data, set] = useState<Workspace>(),
    [page, select] = useState(0),
    [query, search] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const [queue, list] = useState<Pending[]>([]);
  const [ready, mark] = useState(false);
  useEffect(() => {
    const o = data?.offline;
    let alive = true;
    mark(false);
    list([]);
    if (o)
      pending(o)
        .then((rows) => {
          if (alive) {
            list(rows);
            mark(true);
          }
        })
        .catch(() => {
          if (alive)
            fail(
              t("Storan jualan tidak tersedia.", "Sale storage unavailable."),
            );
        });
    return () => {
      alive = false;
    };
  }, [data?.offline?.scope]);
  async function drop(o: Offline, id: string) {
    await remove(o, id);
    list((rows) => rows.filter((row) => row.key !== id));
  }
  useEffect(() => {
    if (!data?.login) return;
    let timer: number;
    const logout = () => {
      set(undefined);
      select(0);
      search("");
      fail("");
      void fetch("/api/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "logout" }),
      }).catch(() => {});
    };
    const arm = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(logout, 30 * 60 * 1000);
    };
    arm();
    window.addEventListener("pointerdown", arm);
    window.addEventListener("keydown", arm);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", arm);
      window.removeEventListener("keydown", arm);
    };
  }, [data?.login]);
  const lock = useRef(false);
  async function send(type: string, values: Record<string, unknown> = {}) {
    if (lock.current) return false;
    if (type === "close" && (!ready || queue.length)) {
      fail(
        t("Selesaikan jualan menunggu dahulu.", "Resolve pending sales first."),
      );
      return false;
    }
    const o = data?.offline;
    const sale = type === "sale" && o ? (values as Pending) : undefined;
    if (sale && !ready) {
      fail(t("Storan belum sedia.", "Storage unavailable."));
      return false;
    }
    lock.current = true;
    wait(true);
    fail("");
    try {
      if (o && sale) await enqueue(o, sale);
      const r = await fetch("/api/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, type, actor: data?.login }),
      });
      if (
        o &&
        sale &&
        [400, 403, 409].includes(r.status) &&
        !queue.some((r) => r.key === sale.key)
      )
        await drop(o, sale.key);
      if (!r.ok) {
        if (o && sale && r.status >= 500) {
          list(await pending(o));
          fail(t("Belum disahkan", "Unconfirmed"));
          return true;
        }
        if (r.status === 401 || type === "read") {
          set(undefined);
          select(0);
          search("");
        }
        if (r.status === 401 && type === "read") return false;
        throw Error(
          r.status === 429
            ? t("Cuba lagi dalam lima minit.", "Retry in five minutes.")
            : r.status === 401
              ? t("Semak log masuk anda.", "Check your credentials.")
              : r.status === 403
                ? t(
                    "Akses ditolak. Semak lesen dan peranan.",
                    "Access denied. Check license and role.",
                  )
                : t(
                    "Semak butiran dan muat semula.",
                    "Check details and refresh.",
                  ),
        );
      }
      const result = await r.json();
      if (o && sale) await drop(o, sale.key);
      if (type === "logout" || (data && data.login !== result.login)) {
        set(undefined);
        select(0);
        search("");
      } else set(result);
      return true;
    } catch (e) {
      if (o && sale) {
        try {
          const rows = await pending(o);
          list(rows);
          if (rows.some((r) => r.key === sale.key)) {
            fail(t("Semak jualan menunggu.", "Check unconfirmed sale."));
            return true;
          }
        } catch {
          mark(false);
        }
      }
      fail(e instanceof Error ? e.message : "Error");
      return false;
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  useEffect(() => {
    void send("read");
  }, []);
  const notice = error ? (
    <div className="notice" role="alert">
      {error}
    </div>
  ) : null;
  const code = (
    <label>
      {t(
        "Kod 2FA atau kod pemulihan (jika aktif)",
        "2FA or recovery code (if enabled)",
      )}
      <input
        name="code"
        inputMode="text"
        autoComplete="one-time-code"
        maxLength={32}
      />
    </label>
  );
  const loginFields = (
    <>
      <label>
        {t("Nama pengguna", "Username")}
        <input
          name="login"
          autoComplete="username"
          required
          minLength={3}
          maxLength={90}
        />
      </label>
      <label>
        {t("Kata laluan", "Password")}
        <input
          name="password"
          type="password"
          required
          minLength={12}
          maxLength={128}
          autoComplete="current-password"
        />
      </label>
    </>
  );
  if (!data)
    return (
      <main className="auth box stack">
        {brand}
        {controls}
        <h1>{t("Log masuk", "Sign in")}</h1>
        {notice}
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            void send(
              "login",
              Object.fromEntries(new FormData(e.currentTarget)),
            );
          }}
        >
          {loginFields}
          {code}
          <button disabled={busy} className="primary">
            {t("Teruskan", "Continue")}
          </button>
        </form>
      </main>
    );
  const owner = data.role === "OWNER";
  const pages: [ReactNode, string][] = [
    [<LayoutDashboard />, t("Ringkasan", "Overview")],
    [<Monitor />, t("Keselamatan", "Security")],
  ];
  if (owner)
    pages.push(
      [<Users />, t("Pasukan", "Team")],
      [<History />, t("Jejak audit", "Audit trail")],
    );
  const admin = data.role === "PLATFORM";
  if (admin) pages.push([<Users />, t("Syarikat", "Companies")]);
  const retailPage = pages.length;
  if (!admin) pages.push([<ShoppingCart />, "POS"]);
  const stockPage = pages.length;
  if (owner) pages.push([<Boxes />, t("Stok", "Inventory")]);
  const documentsPage = pages.length;
  if (owner) pages.push([<FileText />, t("Dokumen", "Documents")]);
  const clientsPage = pages.length;
  if (owner) pages.push([<Contact />, "CRM"]);
  const jobPage = pages.length;
  if (!admin) pages.push([<Wrench />, t("Servis", "Service")]);
  const guardianPage = pages.length;
  if (owner)
    pages.push([
      <ShieldCheck />,
      "Guardian · " + data.alerts?.filter((a) => !a.result).length,
    ]);
  const booksPage = pages.length;
  if (owner) pages.push([<BookOpen />, t("Akaun", "Accounts")]);
  const hrPage = pages.length;
  if (!admin) pages.push([<Calendar />, "HR"]);
  const autoPage = pages.length;
  if (owner) pages.push([<RefreshCw />, t("Tindakan", "Actions")]);
  function form(
    type: string,
    fields: ReactNode,
    title: string,
    extra: Record<string, string> = {},
  ) {
    return (
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = e.currentTarget;
          if (
            await send(type, {
              ...Object.fromEntries(new FormData(f)),
              ...extra,
            })
          )
            f.reset();
        }}
      >
        {fields}
        <button disabled={busy} className="primary">
          {title}
        </button>
      </form>
    );
  }
  function licenseFields(
    seats = 3,
    status = "TRIAL",
    limit = 0,
    parent?: string,
  ) {
    return (
      <>
        <label>
          {t("Lesen", "License")}
          <select
            name="status"
            defaultValue={status === "ACTIVE" ? "ACTIVE" : "TRIAL"}
          >
            <option value="TRIAL">{t("Percubaan", "Trial")}</option>
            <option value="ACTIVE">{t("Aktif", "Active")}</option>
          </select>
        </label>
        <label>
          {t("Had pengguna setiap lokasi", "Users per location")}
          <input
            name="seats"
            type="number"
            min="1"
            max="1000"
            defaultValue={seats}
            required
          />
        </label>
        <label>
          {parent ? (
            <small>
              {t("Cawangan kepada", "Branch of")} {parent}
            </small>
          ) : (
            <>
              {t("Had cawangan tambahan", "Additional branch limit")}
              <input
                name="branchLimit"
                type="number"
                min="0"
                max="50"
                defaultValue={limit}
              />
            </>
          )}
        </label>
        <label>
          {t(
            "Tempoh baharu dari hari ini (hari)",
            "New term starting today (days)",
          )}
          <input
            name="days"
            type="number"
            min="1"
            max="3660"
            defaultValue={14}
            required
          />
        </label>
      </>
    );
  }
  const current = (
    <label>
      {t("Kata laluan semasa", "Current password")}
      <input
        type="password"
        name="current"
        required
        autoComplete="current-password"
      />
    </label>
  );
  const filter = <Filter t={t} value={query} change={search} />;
  const match = (text: string) =>
    text.toLowerCase().includes(query.trim().toLowerCase());
  const sessions = (
    <section className="stack">
      <h2>{t("Sesi aktif", "Active sessions")}</h2>
      {data.sessions.map((s) => (
        <div className="line" key={s.ref}>
          {date(s.created)}
          {s.current ? (
            <span className="chip">{t("Semasa", "Current")}</span>
          ) : (
            <button
              disabled={busy}
              onClick={() => send("revoke", { ref: s.ref })}
            >
              {t("Tamatkan", "Revoke")}
            </button>
          )}
        </div>
      ))}
    </section>
  );
  return (
    <Frame
      t={t}
      controls={controls}
      identity={data.login}
      pages={pages}
      index={page}
      select={(i) => {
        select(i);
        search("");
        fail("");
      }}
      logout={() => send("logout")}
    >
      <div className="stack">
        {notice}
        <div className="flex flex-wrap justify-between gap-3 items-center">
          <h2>{data.company || "KetickXGuard"}</h2>
          <button disabled={busy} onClick={() => send("read")}>
            <RefreshCw />
            {t("Muat semula", "Refresh")}
          </button>
        </div>
        {data.offline && queue.length > 0 && (
          <section className="stack">
            <h2>
              {t("Belum disahkan", "Unconfirmed")} · {queue.length}
            </h2>
            <small>
              {t(
                "Semak stok dan syif sebelum hantar semula. Tiada resit baharu sehingga pelayan mengesahkan jualan.",
                "Check inventory and shift before retry. No new receipt until confirmed by the server.",
              )}
            </small>
            {queue.map((sale, i) => (
              <div className="line" key={sale.key}>
                <span>
                  {sale.key.slice(0, 8)} ·{" "}
                  {sale.items.map((l) => l.sku + " × " + l.qty).join(", ")} ·{" "}
                  {money(sale.cash + sale.card + sale.qr)}
                </span>
                <button
                  disabled={busy || i > 0}
                  onClick={() => send("sale", sale)}
                >
                  {t("Segerakkan", "Sync")}
                </button>
                <button
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        t(
                          "Sudah semak rekod pelayan? Buang salinan tempatan sahaja?",
                          "Checked server records? Discard local copy only?",
                        ),
                      )
                    )
                      void drop(data.offline!, sale.key);
                  }}
                >
                  {t("Buang salinan", "Discard copy")}
                </button>
              </div>
            ))}
          </section>
        )}
        {!admin && page === jobPage && (
          <Jobs
            jobs={data.jobs || []}
            users={data.users}
            products={data.products}
            documents={data.documents || []}
            t={t}
            busy={busy}
            send={send}
          />
        )}
        {owner && page === guardianPage && (
          <Guardian alerts={data.alerts || []} t={t} busy={busy} send={send} />
        )}
        {owner && page === booksPage && (
          <Books
            accounts={data.accounts}
            ledger={data.ledger}
            closing={data.closing}
            t={t}
            busy={busy}
            send={send}
          />
        )}
        {!admin && page === hrPage && (
          <HR data={data} t={t} busy={busy} send={send} />
        )}
        {owner && page === autoPage && data.tasks && (
          <section className="stack">
            <h2>{t("Semakan automatik", "Automatic checks")}</h2>
            {[
              [t("Kes Guardian", "Guardian reviews"), "reviews", guardianPage],
              [t("Susulan", "Follow-ups"), "callbacks", clientsPage],
              [t("Tugasan perlu tindakan", "Jobs due"), "dueJobs", jobPage],
              [t("Stok rendah", "Low stock"), "stock", stockPage],
              [t("Permohonan cuti", "Leave requests"), "leave", hrPage],
            ].map(([label, key, target]) => (
              <button key={key} onClick={() => select(Number(target))}>
                {label} · {data.tasks?.[key]}
              </button>
            ))}
            {data.ai && (
              <button
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(
                      t(
                        "Hantar lima bilangan tugas ke model tempatan?",
                        "Send five task counts to the local model?",
                      ),
                    )
                  )
                    void send("brief", {
                      consent: true,
                      language: document.documentElement.lang,
                    });
                }}
              >
                {t("Jana ringkasan AI", "Generate AI summary")}
              </button>
            )}
            {data.brief && <p>{data.brief}</p>}
          </section>
        )}
        {owner && page === clientsPage && (
          <CRM
            documents={data.documents || []}
            t={t}
            busy={busy}
            shared={data.shared}
            link={data.link}
            send={send}
          />
        )}
        {owner && page === documentsPage && (
          <Documents
            documents={data.documents || []}
            t={t}
            busy={busy}
            company={data.company}
            send={send}
          />
        )}
        {owner && page === stockPage && (
          <Stock data={data} t={t} busy={busy} send={send} />
        )}
        {!admin && page === retailPage && (
          <Retail
            key={queue.length ? "pending" : "live"}
            t={t}
            data={data}
            busy={busy}
            send={send}
          />
        )}
        {owner && page === 0 && data.days && (
          <Overview
            days={data.days}
            jobs={data.jobs || []}
            products={data.products}
            documents={data.documents || []}
            alerts={data.alerts || []}
            send={send}
            busy={busy}
            t={t}
            go={(tab) => {
              search("");
              select(
                (
                  {
                    pos: retailPage,
                    docs: documentsPage,
                    stock: stockPage,
                    jobs: jobPage,
                    guard: guardianPage,
                    crm: clientsPage,
                  } as Record<string, number>
                )[tab],
              );
            }}
          />
        )}
        {page === 0 && data.branches && (
          <section className="stack">
            <h2>
              {t(
                "Jualan bersih hari ini mengikut lokasi",
                "Today's net sales by location",
              )}
            </h2>
            {data.branches.map((c) => (
              <div key={c.id} className="line">
                {c.name} ·{" "}
                {c.status !== "SUSPENDED" &&
                Date.parse(c.expiresAt) <= Date.now()
                  ? "EXPIRED"
                  : c.status}
                <b>{money(c.net)}</b>
              </div>
            ))}
            <div className="line">
              {t("Jumlah kumpulan", "Group total")}
              <b>{money(data.branches.reduce((s, c) => s + c.net, 0))}</b>
            </div>
            {data.branches.length <= (data.limit || 0) && (
              <details>
                <summary>{t("Tambah cawangan", "Add branch")}</summary>
                {form(
                  "branch",
                  <>
                    <label>
                      {t("Nama lokasi", "Location name")}
                      <input required name="name" maxLength={100} />
                    </label>
                    {loginFields}
                  </>,
                  t("Daftar cawangan", "Register branch"),
                )}
              </details>
            )}
          </section>
        )}
        {page === 0 && (
          <div className="columns">
            <section className="stack">
              <h2>{t("Akaun", "Account")}</h2>
              <div className="line">
                {t("Peranan", "Role")}
                <span className="chip">{data.role}</span>
              </div>
              {data.expires && (
                <div className="line">
                  {t("Tamat lesen", "License expiry")}
                  <b>{date(data.expires)}</b>
                </div>
              )}
              {owner && (
                <div className="line">
                  {t("Pengguna aktif", "Active users")}
                  <b>
                    {data.users?.filter((u) => u.enabled).length} / {data.seats}
                  </b>
                </div>
              )}
            </section>
            {sessions}
          </div>
        )}
        {page === 1 && sessions}
        {page === 1 && (
          <div className="columns">
            <section className="stack">
              <h2>{t("Pengesahan dua faktor", "Two-factor authentication")}</h2>
              {data.mfa ? (
                <span className="chip">{t("Aktif", "Enabled")}</span>
              ) : data.secret ? (
                <>
                  <p>
                    {t(
                      "Masukkan kunci ini dalam aplikasi pengesah. Sah selama 5 minit.",
                      "Enter this key in your authenticator. Valid for five minutes.",
                    )}
                  </p>
                  <code>{data.secret}</code>
                  {form(
                    "confirm",
                    <label>
                      {t("Kod 6 digit", "Six-digit code")}
                      <input
                        name="code"
                        autoComplete="one-time-code"
                        pattern="[0-9]{6}"
                        required
                      />
                    </label>,
                    t("Sahkan", "Confirm"),
                  )}
                </>
              ) : (
                form("enroll", current, t("Sediakan 2FA", "Set up 2FA"))
              )}
              {data.recovery && (
                <div className="notice">
                  <p>
                    {t(
                      "Simpan kod ini sekarang. Penggunaan sekali bersama kata laluan menyahaktifkan 2FA. Daftar semula selepas pemulihan.",
                      "Save this code now. Using it once with your password disables 2FA. Enroll again after recovery.",
                    )}
                  </p>
                  <code>{data.recovery}</code>
                  <button onClick={() => send("read")}>
                    {t("Sudah disimpan", "Saved")}
                  </button>
                </div>
              )}
            </section>
            <section className="stack">
              <h2>{t("Tukar kata laluan", "Change password")}</h2>
              {form(
                "password",
                <>
                  {current}
                  <label>
                    {t("Kata laluan baharu", "New password")}
                    <input
                      type="password"
                      name="next"
                      required
                      minLength={12}
                      maxLength={128}
                      autoComplete="new-password"
                    />
                  </label>
                  {data.mfa && code}
                </>,
                t(
                  "Simpan dan tamatkan sesi lain",
                  "Save and revoke other sessions",
                ),
              )}
            </section>
          </div>
        )}

        {admin && page === 0 && (
          <div className="columns">
            <section className="stack">
              <h2>{t("Lesen syarikat", "Company licenses")}</h2>
              {["ACTIVE", "TRIAL", "SUSPENDED", "EXPIRED"].map((status) => (
                <div key={status} className="line">
                  {status}
                  <b>
                    {
                      data.companies?.filter(
                        (c) =>
                          (c.status !== "SUSPENDED" &&
                          Date.parse(c.expiresAt) <= Date.now()
                            ? "EXPIRED"
                            : c.status) === status,
                      ).length
                    }
                  </b>
                </div>
              ))}
              <button onClick={() => select(2)}>
                {t("Urus syarikat", "Manage companies")}
              </button>
            </section>
          </div>
        )}
        {admin && page === 2 && (
          <div className="columns">
            <div className="stack">
              {filter}
              {data.companies
                ?.filter((c) => match(c.name))
                .map((c) => (
                  <section key={c.id} className="stack">
                    <h2>{c.name}</h2>
                    <small>{c.id}</small>
                    <div className="line">
                      <span className="chip">
                        {c.status !== "SUSPENDED" &&
                        Date.parse(c.expiresAt) <= Date.now()
                          ? "EXPIRED"
                          : c.status}
                      </span>
                      {c._count.users} / {c.seats}
                    </div>
                    <small>
                      {t("Tamat", "Expires")} · {date(c.expiresAt)}
                    </small>
                    <details>
                      <summary>{t("Ubah lesen", "Change license")}</summary>
                      {form(
                        "license",
                        licenseFields(
                          c.seats,
                          c.status,
                          c.branchLimit,
                          c.parentId,
                        ),
                        t("Tetapkan tempoh", "Set term"),
                        { id: c.id },
                      )}
                    </details>
                    {c.status !== "SUSPENDED" && (
                      <button
                        disabled={busy}
                        onClick={() => {
                          if (
                            confirm(
                              t(
                                "Gantung akses semua pengguna?",
                                "Suspend access for all users?",
                              ),
                            )
                          )
                            void send("suspend", { id: c.id });
                        }}
                      >
                        {t("Gantung", "Suspend")}
                      </button>
                    )}
                  </section>
                ))}
            </div>
            <section className="stack">
              <h2>{t("Daftar syarikat", "Register company")}</h2>
              {form(
                "create",
                <>
                  <label>
                    {t("Nama syarikat", "Company name")}
                    <input name="name" required maxLength={100} />
                  </label>
                  <h2>{t("Pemilik", "Owner")}</h2>
                  {loginFields}
                  {licenseFields()}
                </>,
                t("Daftar", "Register"),
              )}
            </section>
          </div>
        )}
        {owner && page === 2 && (
          <div className="columns">
            <section className="stack">
              {filter}
              {data.users
                ?.filter((u) => match(u.login))
                .map((u) => (
                  <div className="line" key={u.login}>
                    {u.login}
                    <span className="chip">{u.role}</span>
                    {u.role === "STAFF" && (
                      <button
                        disabled={busy}
                        onClick={() =>
                          send(u.enabled ? "disable" : "enable", {
                            login: u.login,
                          })
                        }
                      >
                        {u.enabled
                          ? t("Nyahaktif", "Disable")
                          : t("Aktifkan", "Enable")}
                      </button>
                    )}
                  </div>
                ))}
            </section>
            <section className="stack">
              <h2>{t("Tambah staf", "Add staff")}</h2>
              {form("invite", loginFields, t("Daftar staf", "Create staff"))}
            </section>
          </div>
        )}
        {owner && page === 3 && (
          <section className="stack">
            {filter}
            {data.events
              ?.filter((e) => match(e.actor + e.action + e.detail))
              .map((e, i) => (
                <div key={i} className="line">
                  <div>
                    <b>{e.action}</b> · {e.actor}
                    <p>{e.detail}</p>
                  </div>
                  <small>{date(e.createdAt)}</small>
                </div>
              ))}
          </section>
        )}
      </div>
    </Frame>
  );
}
