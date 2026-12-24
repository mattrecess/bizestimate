"use client";
import { useState } from "react";
import Link from "next/link";
import { money } from "@/lib/format";

// Insurance on the employer's benefit plans, from its Form 5500 Schedule A filings (public, US Dept. of Labor).
// Carriers, coverage and people covered for everyone; premiums, brokers and commissions for Pro (/api/benefits).
type Contract = { carrier: string; kinds?: string[]; covered?: number | null; policy_from?: string | null; policy_to?: string | null };
type ProContract = { carrier: string; premium: number | null; broker_commissions: number | null; broker_fees: number | null };
type Broker = { name: string; carrier: string; city: string | null; state: string | null; commissions: number | null; fees: number | null };
type ProData = { contracts: ProContract[]; brokers: Broker[] };

const n = (v?: number | null) => (v == null ? "" : v.toLocaleString());

export default function BenefitsInsurance({ id, data }: { id: string | number; data?: { year?: number; contracts?: Contract[] } }) {
  const [pro, setPro] = useState<ProData | null>(null);
  const [msg, setMsg] = useState<{ text: string; upgrade?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const contracts = data?.contracts ?? [];
  if (!contracts.length) return null;
  const covered = Math.max(0, ...contracts.map((c) => c.covered ?? 0));
  const show = async () => {
    setBusy(true);
    try {
      const r = await fetch(`/api/benefits/${id}`, { cache: "no-store" });
      const d = await r.json();
      if (r.ok) setPro(d);
      else setMsg({ text: d.error ?? "Couldn't load this.", upgrade: r.status === 402 });
    } catch { setMsg({ text: "Couldn't load this." }); }
    setBusy(false);
  };
  const byCarrier = new Map((pro?.contracts ?? []).map((c) => [c.carrier, c]));
  return (
    <div className="section">
      <h2>Benefits &amp; insurance</h2>
      <p className="muted">
        From the company&apos;s Form 5500 filings{data?.year ? ` (filed ${data.year})` : ""}: the insurers behind its employee
        benefit plans{covered ? `, covering up to ${n(covered)} people` : ""}.
      </p>
      <div className="ref-table"><table className="mini hc-table">
        <thead><tr><th>Insurer</th><th>Coverage</th><th>People covered</th>{pro && <th>Premium</th>}{pro && <th>Broker pay</th>}</tr></thead>
        <tbody>
          {contracts.map((c, i) => {
            const p = byCarrier.get(c.carrier);
            const pay = p ? (p.broker_commissions ?? 0) + (p.broker_fees ?? 0) : 0;
            return (
              <tr key={i}>
                <td>{c.carrier}</td>
                <td>{(c.kinds ?? []).join(", ") || "—"}</td>
                <td>{n(c.covered) || "—"}</td>
                {pro && <td>{p?.premium ? money(p.premium) : "—"}</td>}
                {pro && <td>{pay ? money(pay) : "—"}</td>}
              </tr>
            );
          })}
        </tbody>
      </table></div>
      {pro ? (
        pro.brokers.length ? (
          <>
            <h3>Insurance brokers</h3>
            <ul className="deal-list">
              {pro.brokers.map((b, i) => (
                <li key={i}>
                  <b>{b.name}</b>{b.city && <span className="muted"> · {b.city}{b.state ? `, ${b.state}` : ""}</span>}
                  <div className="muted">
                    {b.carrier}{b.commissions ? ` · commissions ${money(b.commissions)}` : ""}{b.fees ? ` · fees ${money(b.fees)}` : ""}
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : <p className="muted">No broker listed on these filings.</p>
      ) : msg ? (
        <p className="muted">{msg.text} {msg.upgrade && <Link href="/pro">See Pro</Link>}</p>
      ) : (
        <button className="btn" onClick={show} disabled={busy}>{busy ? "Loading…" : "Show premiums and brokers (Pro)"}</button>
      )}
    </div>
  );
}
