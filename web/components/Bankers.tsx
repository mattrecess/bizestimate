"use client";
import { useEffect, useState } from "react";
import type { BankerResult } from "@/lib/bankers";
import { askSignIn } from "@/lib/saved";
import Icon from "./Icon";

// Bankers at the company's banks in its city (app/api/bankers): what's been found so far, and a button to search
// for the rest. Names, titles and LinkedIn for everyone; predicted work emails for signed-in users.
export default function Bankers({ id, name, city }: { id: string; name: string; city: string | null }) {
  const [data, setData] = useState<{ results: BankerResult[]; pending: number; signedIn: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const load = () => fetch(`/api/bankers/${id}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then(setData).catch(() => {});
  useEffect(() => { setData(null); setMsg(""); load(); }, [id]);   // eslint-disable-line react-hooks/exhaustive-deps

  async function search() {
    setBusy(true); setMsg("");
    const res = await fetch(`/api/bankers/${id}`, { method: "POST" });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.status === 401) { askSignIn({ ownerFor: name }); return; }
    if (res.status === 402) { window.dispatchEvent(new CustomEvent("upgrade-needed", { detail: { used: body.used, limit: body.limit, price: body.price, kind: "owner-search" } })); return; }
    if (!res.ok) { setMsg(body.error ?? "The search didn't go through."); return; }
    if (!body.found) setMsg(`No bankers at these banks found in ${city ?? "this city"} yet.`);
    load();
  }

  if (!data) return null;
  const people = data.results.flatMap((r) => r.bankers.map((b) => ({ ...b, bank: r.bank })));
  return (
    <>
      {people.length > 0 && (
        <>
          <div className="c-label" style={{ marginTop: 4 }}>Bankers in {city}</div>
          <ul className="bp-team">
            {people.map((p) => (
              <li key={p.linkedin}>
                <div className="bp-team-av" aria-hidden>{p.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("")}</div>
                <div className="bp-team-who">
                  <div className="name">{p.name}</div>
                  <div className="src">{p.title} · <a href={p.linkedin} target="_blank" rel="nofollow noopener noreferrer">LinkedIn</a></div>
                  {p.email && <div className="bp-team-mail"><Icon name="mail" size={13} /><a href={`mailto:${p.email}`}>{p.email}</a><span className="muted"> · predicted</span></div>}
                </div>
              </li>
            ))}
          </ul>
          {!data.signedIn && <div className="bp-owner-who"><div className="src"><button type="button" className="link-btn" onClick={() => askSignIn({ ownerFor: name })}>Sign in</button> to see their work emails.</div></div>}
        </>
      )}
      {msg && <div className="bp-owner-who"><div className="src">{msg}</div></div>}
      {data.pending > 0 && (
        <div className="bp-owner-actions">
          <button type="button" className="btn" disabled={busy} onClick={search}>
            {busy ? <><span className="spinner" aria-hidden /> Searching…</> : <><Icon name="search" size={15} />Find bankers in {city}</>}
          </button>
        </div>
      )}
    </>
  );
}
