import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

type Link = { id: number; destination_url: string; slug: string; click_cap: number | null; disabled: boolean; click_count: number; created_at: string };
type Listing = { items: Link[]; page: number; pages: number; total: number };
type Summary = { text: string; aiGenerated: boolean };

const API_BASE = `${location.protocol}//${location.hostname}:3001`;

const api = async (url: string, init?: RequestInit) => { const r = await fetch(`${API_BASE}${url}`, init); if (!r.ok && r.status !== 204) throw new Error((await r.json().catch(() => ({}))).error || "Request failed"); return r.status === 204 ? undefined : r.json(); };
const publicUrl = (slug: string) => `${location.protocol}//${location.hostname}:3001/r/${slug}`;

function App() {
  const [data, setData] = useState<Listing>({ items: [], page: 1, pages: 1, total: 0 });
  const [q, setQ] = useState(""); const [page, setPage] = useState(1); const [error, setError] = useState("");
  const [detail, setDetail] = useState<{ link: Link; daily: { day: string; clicks: number }[] } | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  const load = () => api(`/api/links?q=${encodeURIComponent(q)}&page=${page}`).then(setData).catch(e => setError(e.message));
  useEffect(() => { load(); }, [q, page]);

  const create = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    const form = e.currentTarget;
    const f = new FormData(form);
    try {
      await api("/api/links", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ destinationUrl: f.get("url"), slug: f.get("slug"), clickCap: f.get("cap") }) });
      form.reset();
      setPage(1);
      load();
    } catch (e: any) { setError(e.message); }
  };

  const detailFor = async (id: number) => {
    setSummary(null);
    try { setDetail(await api(`/api/links/${id}`)); } catch (e: any) { setError(e.message); }
  };

  const mutate = async (link: Link, action: "toggle" | "delete") => { if (action === "delete" && !confirm(`Delete /${link.slug}? This also removes its click history.`)) return; try { await api(`/api/links/${link.id}`, action === "delete" ? { method: "DELETE" } : { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ disabled: !link.disabled }) }); setDetail(null); load(); } catch (e: any) { setError(e.message); } };

  const summarize = async (id: number) => {
    setSummaryLoading(true);
    try {
      const res = await api(`/api/links/${id}/summary`);
      setSummary({ text: res.summary, aiGenerated: res.aiGenerated });
    } catch (e: any) { setError(e.message); }
    finally { setSummaryLoading(false); }
  };

  return <main><header><p className="eyebrow">Marketing tools</p><h1>Short link manager</h1><p>Make campaign URLs clean, measurable, and easy to share.</p></header>
    <section className="card"><h2>Create a short link</h2><form onSubmit={create}><label>Destination URL<input required name="url" type="url" placeholder="https://example.com/campaign" /></label><div className="fields"><label>Custom slug <small>optional</small><input name="slug" placeholder="summer-sale" /></label><label>Click cap <small>optional</small><input name="cap" type="number" min="1" placeholder="500" /></label></div><button>Create link</button></form>{error && <p className="error">{error}</p>}</section>
    <section className="card"><div className="toolbar"><div><h2>Links</h2><p>{data.total} total</p></div><input aria-label="Search links" value={q} onChange={e => { setQ(e.target.value); setPage(1); }} placeholder="Search by slug or URL" /></div>
      <div className="table-wrap"><table><thead><tr><th>Short link</th><th>Destination</th><th>Status</th><th>Clicks</th><th /></tr></thead><tbody>{data.items.map(link => <tr key={link.id}><td><a href={publicUrl(link.slug)} target="_blank">/r/{link.slug}</a></td><td className="destination" title={link.destination_url}>{link.destination_url}</td><td><span className={`badge ${link.disabled ? "off" : link.click_cap !== null && link.click_count >= link.click_cap ? "cap" : "on"}`}>{link.disabled ? "Disabled" : link.click_cap !== null && link.click_count >= link.click_cap ? "Capped" : "Active"}</span></td><td>{link.click_count}{link.click_cap !== null ? ` / ${link.click_cap}` : ""}</td><td className="actions"><button className="text" onClick={() => detailFor(link.id)}>Stats</button><button className="text" onClick={() => mutate(link, "toggle")}>{link.disabled ? "Enable" : "Disable"}</button><button className="text danger" onClick={() => mutate(link, "delete")}>Delete</button></td></tr>)}{!data.items.length && <tr><td colSpan={5} className="empty">No links found.</td></tr>}</tbody></table></div>
      <div className="pagination"><button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {data.page} of {data.pages}</span><button disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button></div></section>
    {detail && <div className="modal-backdrop" onMouseDown={() => setDetail(null)}><section className="modal" onMouseDown={e => e.stopPropagation()}><button className="close" onClick={() => setDetail(null)}>×</button><p className="eyebrow">Last 7 days · UTC</p><h2>/r/{detail.link.slug}</h2><p className="muted">{detail.link.click_count} total clicks</p><div className="chart">{Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setUTCDate(d.getUTCDate() - 6 + i); const day = d.toISOString().slice(0, 10); const value = detail.daily.find(x => x.day === day)?.clicks ?? 0; const max = Math.max(1, ...detail.daily.map(x => x.clicks)); return <div className="bar-col" key={day}><span>{value}</span><i style={{ height: `${Math.max(value ? 12 : 2, value / max * 130)}px` }} /><small>{day.slice(5)}</small></div>; })}</div><p className="muted">Stats remain available for capped and disabled links.</p>
      <div className="summary-block">
        {summary ? (
          <><p className="muted">{summary.text}</p><small className="muted">{summary.aiGenerated ? "Generated by AI" : "No AI key configured"}</small></>
        ) : (
          <button className="text" disabled={summaryLoading} onClick={() => summarize(detail.link.id)}>{summaryLoading ? "Summarizing..." : "Summarize last 7 days"}</button>
        )}
      </div>
    </section></div>}</main>;
}
createRoot(document.getElementById("root")!).render(<App />);