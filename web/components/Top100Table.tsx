"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { money } from "@/lib/format";
import { industryLabel } from "@/lib/industries";
import { displayName } from "@/lib/seo";
import type { Ownership } from "@/lib/ownership";

type Row = { id: string; name: string; city: string | null; naics: string | null; industry: string | null; owner: string | null;
  ownership: Ownership | null; revenue: number; value: number };

// The Top 100 table. Signed in to /admin, you also get a ✕ to take a company off the list and a Publish switch
// (app/api/admin/top100).
export default function Top100Table({ rows, published, state = "OK", stateName = "Oklahoma" }: { rows: Row[]; published: boolean; state?: string; stateName?: string }) {
  const [admin, setAdmin] = useState(false);
  const [gone, setGone] = useState<string[]>([]);
  const [pub, setPub] = useState(published);
  useEffect(() => {
    fetch("/api/admin/people/1", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => setAdmin(!!d?.admin)).catch(() => {});
  }, []);
  async function send(body: object) {
    const r = await fetch("/api/admin/top100", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ state, ...body }) });
    return r.ok;
  }
  const shown = rows.filter((r) => !gone.includes(r.id));
  return (
    <>
      {admin && (
        <div className="top100-admin">
          <b>{pub ? "Published: visible to search engines." : "Not published: hidden from search engines until you publish."}</b>
          {" "}Remove anything that isn&apos;t an independent, privately held {stateName} company with ✕ (the next one moves up on reload).
          <button className="btn primary" onClick={async () => { if (await send({ action: "publish", value: !pub })) setPub(!pub); }}>
            {pub ? "Unpublish" : "Publish list"}</button>
        </div>
      )}
      <div className="table-scroll">
        <table className="biz-table top100">
          <thead><tr><th className="num">#</th><th>Company</th><th className="hide-md">Industry</th><th>City</th>
            <th className="num">Est. value</th><th className="num hide-sm">Est. revenue</th><th className="hide-md">Ownership</th>
            <th className="hide-sm">Owner</th>{admin && <th />}</tr></thead>
          <tbody>
            {shown.map((r, i) => (
              <tr key={r.id}>
                <td className="num">{i + 1}</td>
                <td className="t-name"><Link href={`/business/${r.id}`}>{displayName(r.name)}</Link></td>
                <td className="hide-md t-muted">{industryLabel(r.naics) ?? r.industry}</td>
                <td className="t-muted">{r.city}</td>
                <td className="num t-strong">{money(r.value)}</td>
                <td className="num hide-sm">{money(r.revenue)}</td>
                <td className="hide-md">{r.ownership && <span className={`bp-own sm ${r.ownership.kind}`}>{r.ownership.label}</span>}</td>
                <td className="hide-sm">{r.owner ?? <span className="t-muted">—</span>}</td>
                {admin && <td><button className="bp-fix-x" title={`Not an independent private ${stateName} company: remove`}
                  onClick={async () => { if (await send({ action: "hide", id: r.id })) setGone((g) => [...g, r.id]); }}>✕</button></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
