import { Category, Animation } from "./Animation.jsx";
import {
  extensions,
  extension,
  categories,
  targetSize,
} from "./categories.js";
import React, { useState as state, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  LayoutDashboard,
  Images,
  Upload,
  Clock3,
  History,
  RotateCcw,
  Rocket,
  ScrollText,
  Users,
  ShieldCheck,
  Settings,
  Bell,
  Sun,
  Moon,
  Search,
  ChevronDown,
  ChevronRight,
  LogOut,
  X,
  ArrowRight,
  CheckCircle2,
  XCircle,
  LayoutGrid,
  List,
  CloudUpload,
  MessageSquare,
  Play,
  Blocks,
  FilePenLine,
  Download,
  PanelLeft,
} from "lucide-react";
import "./style.css";
const statuses = [
  "All",
  "Pending",
  "Approved",
  "Rejected",
  "Revision required",
  "Published",
  "Draft",
];
const colors = [
  "#6755ea",
  "#dd880c",
  "#15a474",
  "#e45265",
  "#9970e7",
  "#3782ec",
  "#64748b",
];
const icons = [
  Images,
  Clock3,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Rocket,
  FilePenLine,
];
const labels = [
  "Total assets",
  "Pending",
  "Approved",
  "Rejected",
  "In revision",
  "Published",
  "Draft",
];
const pages = [
  "Dashboard",
  "Media library",
  "Upload media",
  "Pending approvals",
  "Approval history",
  "Revisions",
  "Deployments",
  "Activity logs",
  "Users",
  "Roles & permissions",
  "Settings",
  "Notifications",
  "Media details",
  "New version",
];
const nav = [
  LayoutDashboard,
  Images,
  CloudUpload,
  Clock3,
  History,
  RotateCcw,
  Rocket,
  ScrollText,
  Users,
  ShieldCheck,
  Settings,
];
const date = (t) =>
  new Date(t).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
const time = (t) => new Date(t).toLocaleString();
function ago(t) {
  const min = Math.max(0, Math.floor((Date.now() - t) / 60000));
  return min < 1
    ? "Just now"
    : min < 60
      ? min + "m ago"
      : min < 1440
        ? Math.floor(min / 60) + "h ago"
        : date(t);
}
const initials = (s) =>
  s
    .split(" ")
    .slice(0, 2)
    .map((x) => x[0])
    .join("")
    .toUpperCase();
const form = (e) => Object.fromEntries(new FormData(e.currentTarget));
async function api(path, data) {
  const multi = data instanceof FormData;
  const r = await fetch("/api/" + path, {
    method: data ? "POST" : "GET",
    headers: {
      "X-Portal": "1",
      ...(!multi && data ? { "Content-Type": "application/json" } : {}),
    },
    body: multi ? data : JSON.stringify(data),
  });
  if (!r.ok) throw Error((await r.json()).error);
  return data?.action === "export" ? r.blob() : r.json();
}
function Brand() {
  return (
    <div className="brand">
      <b>
        <Layers size={24} />
      </b>{" "}
      MediaFlow
    </div>
  );
}
function Badge({ s }) {
  return (
    <span
      className="badge"
      style={{ "--c": colors[statuses.indexOf(s)] || "#64748b" }}
    >
      {s}
    </span>
  );
}
function AppName({ a }) {
  return (
    <span className="appname">
      <b className={a === "Mega Live" ? "mega" : "mizvo"}>M</b>
      {a}
    </span>
  );
}
function Preview({ v, big = false, url, card = false, size }) {
  const src = url || "/api/media/" + v.id;
  return (
    <div
      className={big ? (size ? "preview sized" : "preview") : "thumb"}
      style={size && { "--w": size[0], "--h": size[1] }}
    >
      {(!big || card) && !!v.poster ? (
        <img loading="lazy" src={src + "?poster=1"} alt={v.title} />
      ) : v.mime === "application/svga" ? (
        big && !card ? (
          <Animation key={src} src={src} />
        ) : (
          <span>SVGA</span>
        )
      ) : v.mime.startsWith("image") ? (
        <img loading="lazy" src={src} alt={v.title || "Preview"} />
      ) : (
        <>
          <video
            poster={v.poster ? src + "?poster=1" : undefined}
            src={src}
            controls={big}
            preload="metadata"
          />
          {!big && <Play size={12} />}
        </>
      )}
    </div>
  );
}
function Input({ label, ...props }) {
  return (
    <label>
      {label}
      <input {...props} />
    </label>
  );
}
function Select({ options, value, set, ...props }) {
  return (
    <select
      value={value}
      onChange={set ? (e) => set(e.target.value) : undefined}
      {...props}
    >
      {options.map((o) => (
        <option key={o}>{o}</option>
      ))}
    </select>
  );
}
function Portal() {
  const revision = React.useRef(0);
  const [data, setData] = state(),
    [page, P] = state(0),
    [id, I] = state(),
    [app, A] = state("All applications"),
    [q, Q] = state(""),
    [status, S] = state("All"),
    [cat, C] = state("All categories"),
    [day, D] = state(""),
    [grid, G] = state(false),
    [modal, M] = state(null),
    [error, E] = state(""),
    [busy, B] = state(false),
    [menu, N] = state(false),
    [file, F] = state(null),
    [pick, K] = state(null);
  function go(p, i) {
    P(p);
    I(i);
    M(null);
    Q("");
    C("All categories");
    D("");
    S("All");
    N(false);
    F(null);
    K(null);
    E("");
    window.scrollTo(0, 0);
  }
  async function refresh() {
    const n = ++revision.current;
    try {
      const result = await api("state");
      if (n === revision.current) setData(result);
    } catch (e) {
      if (n !== revision.current) return;
      if (e.message === "Sign in to continue") setData(null);
      else E(e.message);
    }
  }
  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 30000);
    function key(e) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        document.getElementById("search")?.focus();
      }
      if (e.key === "Escape") {
        M(null);
        N(false);
      }
    }
    window.addEventListener("keydown", key);
    return () => {
      clearInterval(timer);
      window.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(
    () => () => {
      if (file) URL.revokeObjectURL(file.url);
    },
    [file],
  );
  async function send(path, b, next) {
    if (busy) return;
    B(true);
    E("");
    try {
      const result = await api(path, b);
      await refresh();
      M(null);
      next?.(result);
    } catch (e) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  const alert = error && (
    <div className="error" onClick={() => E("")}>
      {error} <X size={15} />
    </div>
  );
  if (data === undefined) return alert || "Loading…";
  if (!data)
    return (
      <main className="login">
        <form
          className="card stack"
          onSubmit={(e) => {
            e.preventDefault();
            send("login", form(e), () => go(0));
          }}
        >
          <Brand />
          <h1>Sign in</h1>
          <Input label="Email" type="email" name="email" required />
          <Input label="Password" type="password" name="password" required />
          {alert}
          <button className="primary" disabled={busy}>
            Sign in
          </button>
        </form>
      </main>
    );
  const { user, apps, versions, events, permissions, deployments } = data;
  const can = (a) =>
    permissions.some((p) => p.role === user.role && p.action === a);
  const matches = (v) => app === "All applications" || app === v.app;
  const scoped = versions.filter(matches),
    current = scoped.filter((v) => v.current === v.num),
    pending = current
      .filter((v) => v.status === "Pending")
      .sort((a, b) => b.submitted - a.submitted),
    recent = current
      .filter((v) => v.submitted)
      .sort((a, b) => b.submitted - a.submitted);
  const activity = events.filter(matches),
    v = versions.find((x) => x.id === id),
    config = apps.find((x) => x.name === v?.app),
    active = deployments.find(
      (d) => d.version === id && d.status === "In progress",
    );
  const get = (i) => versions.find((v) => v.id === i);
  const open = (i) => go(12, i);
  const appsList = apps.map((a) => a.name);
  const target = {
    asset: v?.asset,
    version: id,
    app: v?.app,
    target: config?.target,
    deployment: active?.id,
  };
  const actions = {
    submit: "Submit for approval",
    Approved: "Approve",
    Rejected: "Reject",
    "Revision required": "Request revision",
    start: "Start deployment",
    Published: "Confirm publication",
    Failed: "Record failure",
    comment: "Add comment",
  };
  function action(a) {
    return (
      <button
        className={
          ["submit", "Approved", "start", "Published"].includes(a)
            ? "primary"
            : ""
        }
        onClick={() => M({ action: a, ...target })}
      >
        {actions[a]}
      </button>
    );
  }
  function table(rows, compact = false) {
    return rows.length ? (
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Media title</th>
              <th>Application</th>
              <th>Status</th>
              {!compact && <th>Category</th>}
              <th>{compact || page === 3 ? "Submitted" : "Uploaded"}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr
                key={x.id}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter") open(x.id);
                }}
                onClick={() => open(x.id)}
              >
                <td>
                  <div className="row">
                    <Preview v={x} />
                    <div>
                      <strong>{x.title}</strong>
                      <small>
                        {extension(x.mime).toUpperCase()} · v{x.num}
                      </small>
                    </div>
                  </div>
                </td>
                <td>
                  <AppName a={x.app} />
                </td>
                <td>
                  <Badge s={x.status} />
                </td>
                {!compact && (
                  <td>
                    {x.category}
                    {x.width && (
                      <small>
                        {x.width} × {x.height} px
                      </small>
                    )}
                  </td>
                )}
                <td title={time(x.created)}>
                  {compact || page === 3 ? ago(x.submitted) : date(x.created)}
                </td>
                <td>
                  <ChevronRight size={15} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : (
      <p className="empty">No matching media</p>
    );
  }
  function feed(rows, mini = false) {
    return (
      <div className="feed">
        {rows.map((e) => {
          let i = statuses.indexOf(e.action);
          const Icon =
            icons[i] ||
            (/ubmit/.test(e.action)
              ? Clock3
              : /pload/.test(e.action)
                ? Upload
                : /omment/.test(e.action)
                  ? MessageSquare
                  : History);
          return (
            <div
              key={e.id}
              className="event"
              onClick={() => e.version && open(e.version)}
            >
              <span className="tile" style={{ "--c": colors[i] || colors[0] }}>
                <Icon size={16} />
              </span>
              <div>
                <strong>{e.action}</strong>
                {e.title && (
                  <div>
                    {e.title} · v{e.num}
                  </div>
                )}
                {!mini && e.detail && <p>{e.detail}</p>}
                <small>
                  {e.actorName} · {mini ? ago(e.created) : time(e.created)}
                </small>
              </div>
            </div>
          );
        })}
        {!rows.length && <p className="empty">No activity yet</p>}
      </div>
    );
  }
  const header = (title, p) => (
    <header>
      <h2>{title}</h2>
      {p != null && (
        <button className="link" onClick={() => go(p)}>
          View all <ArrowRight size={15} />
        </button>
      )}
    </header>
  );
  function cards(rows) {
    return (
      <div className="cards">
        {rows.map((x) => (
          <button key={x.id} className="card" onClick={() => open(x.id)}>
            <Preview v={x} big card />
            <div className="stack">
              <strong>{x.title}</strong>
              <div className="between">
                <AppName a={x.app} />
                <Badge s={x.status} />
              </div>
            </div>
          </button>
        ))}
        {!rows.length && <p className="empty">No matching media</p>}
      </div>
    );
  }
  function dashboard() {
    return (
      <>
        <div className="stats">
          {statuses.slice(0, 6).map((s, i) => {
            const Icon = icons[i],
              rows = current.filter((x) => !i || x.status === s);
            const counts = Array.from(
              { length: 12 },
              (_, j) =>
                rows.filter(
                  (x) =>
                    x.created > Date.now() - (12 - j) * 86400000 &&
                    x.created <= Date.now() - (11 - j) * 86400000,
                ).length,
            );
            const points = counts
              .map(
                (n, k) =>
                  k * 6 + "," + (24 - (n * 21) / Math.max(1, ...counts)),
              )
              .join(" ");
            return (
              <button
                title="Uploads in this group over the past 12 days"
                className="card stat"
                key={s}
                onClick={() => {
                  go(1);
                  S(s);
                }}
                style={{ "--c": colors[i] }}
              >
                <span className="row">
                  <span className="tile">
                    <Icon size={18} />
                  </span>
                  {labels[i]}
                </span>
                <span className="between">
                  <b>{rows.length}</b>
                  <svg viewBox="0 0 66 28">
                    <defs>
                      <linearGradient id={"g" + i} x2="0" y2="1">
                        <stop stopColor="currentColor" stopOpacity=".24" />
                        <stop
                          offset="1"
                          stopColor="currentColor"
                          stopOpacity="0"
                        />
                      </linearGradient>
                    </defs>
                    <polygon
                      points={"0,28 " + points + " 66,28"}
                      fill={"url(#g" + i + ")"}
                    />
                    <polyline
                      points={points}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
              </button>
            );
          })}
        </div>
        <div className="columns">
          <section className="card">
            {header("Recent submissions", 1)}
            {table(recent.slice(0, 6), true)}
          </section>
          <section className="card">
            {header("Recent activity", 7)}
            {feed(activity.filter((e) => e.asset).slice(0, 5), true)}
          </section>
        </div>
        <section className="card">
          {header("Pending approvals", 3)}
          <div className="pad">{cards(pending.slice(0, 4))}</div>
        </section>
      </>
    );
  }
  function editor() {
    const media = file || v;
    const size = targetSize(pick || v?.category, media);
    const still =
      file?.width && ["image/png", "image/jpeg", "image/webp"].includes(file.mime);
    return (
      <form
        className="card stack pad"
        onSubmit={(e) => {
          e.preventDefault();
          const b = new FormData(e.currentTarget);
          if (v) {
            b.set("asset", v.asset);
            b.set("version", v.id);
            b.set("app", v.app);
          }
          if (!file) b.delete("file");
          send("save", b, (r) => {
            open(r.version);
            A(b.get("app"));
          });
        }}
      >
        <Category
          key={v?.id || "create"}
          initial={v?.category}
          onPick={K}
        />
        <label className="drop">
          <CloudUpload />
          Choose an image, animation or video
          <small>
            SVGA 2.x, GIF, WEBP, WEBM, MOV, MP4, PNG, JPG, JPEG or static SVG •
            up to {data.limit / 1024 ** 2} MB
          </small>
          <input
            type="file"
            name="file"
            accept={extensions.map((x) => "." + x).join(",")}
            required={!v}
            onChange={async (e) => {
              const input = e.target;
              const f = input.files[0];
              const bitmap = f && (await createImageBitmap(f).catch(() => null));
              if (input.files[0] !== f) return;
              F(
                f
                  ? {
                      mime: /\.svga$/i.test(f.name)
                        ? "application/svga"
                        : f.type,
                      url: URL.createObjectURL(f),
                      width: bitmap?.width,
                      height: bitmap?.height,
                    }
                  : null,
              );
            }}
          />
        </label>
        {media && <Preview big v={media} url={file?.url} size={size} />}
        {media && size && (
          <small>
            Size · {size[0]} × {size[1]} px
            {still &&
              (file.width !== size[0] || file.height !== size[1]) &&
              ` · your ${file.width} × ${file.height} px image will be resized to fit when saved`}
          </small>
        )}
        <Input
          label="Media title"
          name="title"
          required
          maxLength={200}
          defaultValue={v?.title}
        />
        <label>
          Application
          <Select
            name="app"
            disabled={!!v}
            required
            options={["", ...appsList]}
            defaultValue={v?.app || (appsList.includes(app) ? app : "")}
          />
        </label>
        <label>
          Description
          <textarea
            name="description"
            defaultValue={v?.description}
            maxLength={3000}
          />
        </label>
        <label>
          Submission notes
          <textarea name="notes" maxLength={2000} />
        </label>
        {v && (
          <p>
            Saving creates a new draft and requires fresh approval. Leave the
            file unchanged to reuse it.
          </p>
        )}
        <button className="primary" disabled={busy}>
          Save draft
        </button>
      </form>
    );
  }
  function details() {
    if (!v) return <p>Version unavailable</p>;
    return (
      <div className="columns">
        <div className="stack">
          <section className="card pad stack">
            <div className="between">
              <h2>
                {v.title} · v{v.num}
              </h2>
              <Badge s={v.status} />
            </div>
            <Preview
              v={v}
              big
              size={v.width ? [v.width, v.height] : undefined}
            />
            <AppName a={v.app} />
            <div>
              {v.category} ·{" "}
              {v.width
                ? v.width + " × " + v.height + " px"
                : "Re-upload required"}{" "}
              · {v.name} · {time(v.created)} · {(v.size / 1048576).toFixed(2)}{" "}
              MB
            </div>
            <div>{v.description}</div>
            {v.notes && <div>Notes — {v.notes}</div>}
            {v.submitted && (
              <small>
                Submitted by {v.submitter} · {time(v.submitted)}
              </small>
            )}
            {v.decided && (
              <div>
                Reviewed by {v.reviewer} · {time(v.decided)}
                <p>{v.comment}</p>
              </div>
            )}
            {v.current === v.num && (
              <div className="row wrap">
                {can("write") && !active && (
                  <button onClick={() => go(13, id)}>New version</button>
                )}
                {can("write") && v.status === "Draft" && action("submit")}
                {can("review") && v.status === "Pending" && (
                  <>
                    {action("Approved")}
                    {action("Revision required")}
                    {action("Rejected")}
                  </>
                )}
                {action("comment")}
              </div>
            )}
            {v.current === v.num &&
              v.status === "Approved" &&
              can("deploy") && (
                <>
                  <h2>{config.target}</h2>
                  <small>SHA-256 {v.hash}</small>
                  {!config.enabled ? (
                    "Deployment disabled"
                  ) : !active ? (
                    action("start")
                  ) : (
                    <>
                      <p>
                        Manual deployment started by {active.name}. Transfer the
                        verified file to the target, then record the outcome.
                      </p>
                      {(active.actor === user.id || can("manage")) && (
                        <div className="row wrap">
                          <button
                            onClick={() =>
                              send(
                                "action",
                                { ...target, action: "export" },
                                (blob) => {
                                  const a = document.createElement("a");
                                  a.href = URL.createObjectURL(blob);
                                  a.download =
                                    v.app +
                                    "-" +
                                    v.asset +
                                    "-v" +
                                    v.num +
                                    "." +
                                    extension(v.mime);
                                  a.click();
                                  setTimeout(
                                    () => URL.revokeObjectURL(a.href),
                                    30000,
                                  );
                                },
                              )
                            }
                          >
                            <Download size={16} />
                            Release file
                          </button>
                          {action("Published")}
                          {action("Failed")}
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
          </section>
        </div>
        <div className="stack">
          <section className="card">
            {header("Versions")}
            {versions
              .filter((x) => x.asset === v.asset)
              .map((x) => (
                <button key={x.id} className="entry" onClick={() => open(x.id)}>
                  Version {x.num}
                  {x.num === x.current ? " · Current" : ""}
                  <Badge s={x.status} />
                </button>
              ))}
          </section>
          <section className="card">
            {header("Asset history")}
            {feed(events.filter((e) => e.asset === v.asset))}
          </section>
        </div>
      </div>
    );
  }
  function content() {
    switch (page) {
      case 0:
        return dashboard();
      case 2:
      case 13:
        return editor();
      case 12:
        return details();
      case 1: {
        const rows = current.filter(
          (x) =>
            (x.title + " " + x.description + " " + x.category)
              .toLowerCase()
              .includes(q.toLowerCase()) &&
            (status === "All" || x.status === status) &&
            (cat === "All categories" || cat === x.category) &&
            (!day || date(x.created) === date(new Date(day + "T12:00:00"))),
        );
        return (
          <>
            <div className="row wrap">
              <Select options={statuses} value={status} set={S} />
              <Select
                options={[
                  "All categories",
                  ...new Set([
                    ...Object.keys(categories),
                    ...current.map((x) => x.category),
                  ]),
                ]}
                value={cat}
                set={C}
              />
              <input
                type="date"
                value={day}
                onChange={(e) => D(e.target.value)}
              />
              <button onClick={() => G(!grid)}>
                {grid ? <List /> : <LayoutGrid />}
                {grid ? "List" : "Grid"}
              </button>
            </div>
            {grid ? (
              cards(rows)
            ) : (
              <section className="card">{table(rows)}</section>
            )}
          </>
        );
      }
      case 3:
        return <section className="card">{table(pending)}</section>;
      case 5:
        return (
          <section className="card">
            {table(
              current.filter(
                (x) =>
                  ["Rejected", "Revision required"].includes(x.status) ||
                  (x.num > 1 && x.status === "Draft"),
              ),
            )}
          </section>
        );
      case 6:
        return (
          <>
            <section className="card">
              {header("Approved for manual deployment")}
              {table(current.filter((x) => x.status === "Approved"))}
            </section>
            <section className="card">
              {header("Deployment history")}
              {deployments
                .filter((d) => matches(get(d.version)))
                .map((d) => (
                  <button
                    className="entry"
                    key={d.id}
                    onClick={() => open(d.version)}
                  >
                    {get(d.version).title} · v{get(d.version).num} · {d.target}{" "}
                    · {d.name} · {time(d.finished || d.created)} {d.reference}
                    <Badge s={d.status} />
                  </button>
                ))}
            </section>
          </>
        );
      case 4:
      case 7:
      case 11:
        return (
          <section className="card">
            {feed(
              activity.filter((e) =>
                page === 4
                  ? ["Approved", "Rejected", "Revision required"].includes(
                      e.action,
                    )
                  : page === 11
                    ? e.seen != null
                    : true,
              ),
            )}
          </section>
        );
      case 8:
        return (
          <section className="card">
            {data.users.map((x) => (
              <button
                key={x.id}
                className="entry"
                disabled={x.id === user.id}
                onClick={() => M({ person: x })}
              >
                {x.name} · {x.email} · {x.role}
                <Badge s={x.active ? "Active" : "Disabled"} />
              </button>
            ))}
          </section>
        );
      case 9:
        return (
          <section className="card pad stack">
            <p>
              All users can preview media, view media history and comment.
              Assign a role in Users.
            </p>
            {[...new Set(permissions.map((p) => p.role))].map((role) => (
              <div key={role}>
                <h2>{role}</h2>
                <p>
                  {permissions
                    .filter((p) => p.role === role)
                    .map(
                      (p) =>
                        ({
                          write: "Upload, revise and submit",
                          deploy: "Deploy approved media",
                          manage: "Manage accounts, settings and audit logs",
                          review: "Approve, reject and request revisions",
                        })[p.action],
                    )
                    .join(" · ")}
                </p>
              </div>
            ))}
          </section>
        );
      case 10:
        return apps.map((x) => (
          <form
            className="card stack pad"
            key={x.name}
            onSubmit={(e) => {
              e.preventDefault();
              M({ settings: { action: "settings", app: x.name, ...form(e) } });
            }}
          >
            <AppName a={x.name} />
            <Input
              label="Manual production destination"
              name="target"
              required
              defaultValue={x.target}
            />
            <label className="row">
              <input
                type="checkbox"
                name="enabled"
                defaultChecked={x.enabled}
              />
              Enable deployment
            </label>
            <button>Save settings</button>
          </form>
        ));
    }
  }
  const person = modal?.person;
  return (
    <div className={menu ? "shell toggle" : "shell"}>
      <aside>
        <Brand />
        {nav.map((Icon, i) =>
          (i === 2 && !can("write")) || (i >= 8 && !can("manage")) ? null : (
            <React.Fragment key={i}>
              {[0, 3, 8].includes(i) && (
                <h4>
                  {{ 0: "Workspace", 3: "Workflow", 8: "Administration" }[i]}
                </h4>
              )}
              <button
                className={page === i ? "selected" : ""}
                onClick={() => go(i)}
              >
                <Icon size={18} />
                {pages[i]}
                {i === 3 && pending.length > 0 && <em>{pending.length}</em>}
              </button>
            </React.Fragment>
          ),
        )}
        <div className="account row">
          <b>{initials(user.name)}</b>
          <div>
            <strong>{user.name}</strong>
            <small>{user.role}</small>
          </div>
          <button
            title="Sign out"
            onClick={() =>
              send("logout", {}, () => {
                go(0);
                A("All applications");
              })
            }
          >
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      <main>
        <div className="top">
          <button onClick={() => N(!menu)}>
            <PanelLeft size={19} />
          </button>
          <span>Workspace</span>
          <ChevronRight size={15} />
          <strong>{pages[page]}</strong>
          <div className="search row">
            <Search size={17} />
            <input
              id="search"
              placeholder="Search media..."
              value={q}
              onChange={(e) => {
                if (page !== 1) go(1);
                Q(e.target.value);
              }}
            />
            <kbd>⌘ K</kbd>
          </div>
          <button
            className="bell"
            title="Notifications"
            onClick={() => {
              A("All applications");
              go(11);
              send("read", {});
            }}
          >
            <Bell size={20} />
            {events.some((e) => e.seen === 0) && <i />}
          </button>
        </div>
        <article>
          <div className="between wrap heading">
            <div>
              <h1>{pages[page]}</h1>
              {page === 0 && (
                <p>Overview of your media and approval workflow.</p>
              )}
            </div>
            <div className="row wrap">
              {![2, 8, 9, 10, 12, 13].includes(page) && (
                <div className="switch">
                  <Blocks size={16} />
                  <Select
                    options={["All applications", ...appsList]}
                    value={app}
                    set={A}
                  />
                  <ChevronDown size={15} />
                </div>
              )}
              {[0, 1].includes(page) && can("write") && (
                <button className="primary" onClick={() => go(2)}>
                  <Upload size={16} />
                  Upload media
                </button>
              )}
              {page === 8 && (
                <button className="primary" onClick={() => M({ person: {} })}>
                  Add user
                </button>
              )}
              {[12, 13].includes(page) && (
                <button onClick={() => go(1)}>Media library</button>
              )}
            </div>
          </div>
          {!modal && alert}
          {content()}
        </article>
      </main>
      {modal && (
        <div className="overlay">
          <form
            className="card pad stack"
            onSubmit={(e) => {
              e.preventDefault();
              send(
                person || modal.settings ? "admin" : "action",
                person
                  ? { id: person.id, ...form(e) }
                  : modal.settings || { ...modal, ...form(e) },
              );
            }}
          >
            <div className="between">
              <h2>
                {person
                  ? person.id
                    ? "Edit user"
                    : "Add user"
                  : modal.settings
                    ? "Confirm settings"
                    : actions[modal.action]}
              </h2>
              <button type="button" onClick={() => M(null)}>
                <X size={16} />
              </button>
            </div>
            {person ? (
              <>
                <Input
                  label="Name"
                  name="name"
                  defaultValue={person.name}
                  required
                />
                <Input
                  label="Email"
                  type="email"
                  name="email"
                  defaultValue={person.email}
                  required
                />
                <Input
                  label="New password (12+ characters)"
                  type="password"
                  minLength={12}
                  name="password"
                  required={!person.id}
                />
                <label>
                  Role
                  <Select
                    name="role"
                    defaultValue={person.role}
                    options={["Development", "Management", "Administrator"]}
                  />
                </label>
                {person.id && (
                  <label className="row">
                    <input
                      type="checkbox"
                      name="active"
                      defaultChecked={person.active}
                    />
                    Active
                  </label>
                )}
              </>
            ) : modal.settings ? (
              <p>
                {modal.settings.app} · {modal.settings.target} ·{" "}
                {modal.settings.enabled ? "Enabled" : "Disabled"}
              </p>
            ) : (
              <>
                <p>
                  {v.title} · v{v.num} · {v.app}
                </p>
                {["start", "Published", "Failed"].includes(modal.action) && (
                  <>
                    <Preview big v={v} />
                    <strong>Destination — {modal.target}</strong>
                  </>
                )}
                {!["submit", "start"].includes(modal.action) && (
                  <label>
                    {modal.action === "Published"
                      ? "Production receipt or release reference"
                      : modal.action === "Approved"
                        ? "Comment (optional)"
                        : "Comment or reason"}
                    <textarea
                      name="comment"
                      required={modal.action !== "Approved"}
                      maxLength={2000}
                    />
                  </label>
                )}
              </>
            )}
            {alert}
            <button className="primary" disabled={busy}>
              Confirm
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
const savedTheme =
  localStorage.getItem("theme") ||
  (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
document.documentElement.dataset.theme = savedTheme;

function ThemeToggle() {
  const [theme, setTheme] = state(savedTheme);
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      className="theme-toggle"
      title={`Switch to ${next} mode`}
      aria-label={`Switch to ${next} mode`}
      onClick={() => {
        document.documentElement.dataset.theme = next;
        localStorage.setItem("theme", next);
        setTheme(next);
      }}
    >
      {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  );
}

createRoot(document.getElementById("root")).render(
  <>
    <Portal />
    <ThemeToggle />
  </>,
);
