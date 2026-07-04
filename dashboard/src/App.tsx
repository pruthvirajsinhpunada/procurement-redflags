import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import regionYear from "./data/regionYear.json";
import monthly from "./data/monthly.json";
import sector from "./data/sector.json";
import bunching from "./data/bunching.json";
import buyers from "./data/buyers.json";
import meta from "./data/meta.json";
import "./styles.css";

/* ---------- types ---------- */
type RY = { r: string; y: number; p: string; n: number; v: number };
type Mo = { y: number; m: number; p: string; n: number; v: number };
type Sec = { c: string; label: string; y: number; p: string; n: number; v: number };
type Bun = { y: number; b: number; n: number };
type Buyer = { name: string; n: number; v: number; ds: number; med: number };

const RY_ = regionYear as RY[];
const MO_ = monthly as Mo[];
const SEC_ = sector as Sec[];
const BUN_ = bunching as Bun[];
const BUYERS_ = buyers as Buyer[];

const YEARS = [...new Set(RY_.map((d) => d.y))].sort();
const REGIONS = [...new Set(RY_.map((d) => d.r))].sort();
const PROCS = ["direct award", "negotiated", "open", "restricted", "other"];
const PROC_COLOR: Record<string, string> = {
  "direct award": "#e5484d",
  negotiated: "#c98500",
  open: "#3987e5",
  restricted: "#199e70",
  other: "#7d7b72",
};

const eur = (v: number) =>
  v >= 1e9 ? `€${(v / 1e9).toFixed(1)}B` : v >= 1e6 ? `€${(v / 1e6).toFixed(1)}M` : `€${(v / 1e3).toFixed(0)}k`;
const num = (v: number) => v.toLocaleString("en-US");

/* ---------- tooltip ---------- */
function Tip({ active, payload, label, fmt }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="tooltip">
      <b>{label}</b>
      {payload.map((p: any) => (
        <div key={p.dataKey} style={{ color: p.color ?? p.fill }}>
          {p.name}: <b>{fmt ? fmt(p.value) : num(p.value)}</b>
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const [years, setYears] = useState<number[]>(YEARS);
  const [region, setRegion] = useState<string>("ALL");
  const [procs, setProcs] = useState<string[]>(PROCS);
  const [sortKey, setSortKey] = useState<keyof Buyer>("v");
  const [query, setQuery] = useState("");

  const toggle = <T,>(arr: T[], x: T, set: (v: T[]) => void, all: T[]) => {
    if (arr.length === all.length) set([x]);
    else if (arr.includes(x)) set(arr.length === 1 ? all : arr.filter((a) => a !== x));
    else set([...arr, x]);
  };

  const fRY = useMemo(
    () =>
      RY_.filter(
        (d) =>
          years.includes(d.y) &&
          procs.includes(d.p) &&
          (region === "ALL" || d.r === region)
      ),
    [years, region, procs]
  );

  /* KPIs */
  const kpi = useMemo(() => {
    const lots = fRY.reduce((s, d) => s + d.n, 0);
    const value = fRY.reduce((s, d) => s + d.v, 0);
    const direct = fRY.filter((d) => d.p === "direct award");
    const directN = direct.reduce((s, d) => s + d.n, 0);
    const directV = direct.reduce((s, d) => s + d.v, 0);
    return { lots, value, directShare: lots ? directN / lots : 0, directV };
  }, [fRY]);

  /* region bars */
  const regionBars = useMemo(() => {
    const m = new Map<string, { r: string; v: number; dv: number }>();
    for (const d of RY_.filter((d) => years.includes(d.y) && procs.includes(d.p))) {
      const e = m.get(d.r) ?? { r: d.r, v: 0, dv: 0 };
      e.v += d.v;
      if (d.p === "direct award") e.dv += d.v;
      m.set(d.r, e);
    }
    return [...m.values()]
      .map((e) => ({ ...e, ds: e.v ? e.dv / e.v : 0 }))
      .sort((a, b) => b.v - a.v)
      .slice(0, 20);
  }, [years, procs]);

  /* monthly stacked area */
  const monthlySeries = useMemo(() => {
    const m = new Map<string, any>();
    for (const d of MO_.filter((d) => years.includes(d.y) && procs.includes(d.p))) {
      const k = `${d.y}-${String(d.m).padStart(2, "0")}`;
      const e = m.get(k) ?? { t: k };
      e[d.p] = (e[d.p] ?? 0) + d.n;
      m.set(k, e);
    }
    return [...m.values()].sort((a, b) => a.t.localeCompare(b.t));
  }, [years, procs]);

  /* bunching histogram */
  const bunchingBars = useMemo(() => {
    const m = new Map<number, number>();
    for (const d of BUN_.filter((d) => years.includes(d.y))) {
      m.set(d.b, (m.get(d.b) ?? 0) + d.n);
    }
    return [...m.entries()]
      .map(([b, n]) => ({ b, n }))
      .sort((a, b) => a.b - b.b);
  }, [years]);

  /* sectors */
  const sectorBars = useMemo(() => {
    const m = new Map<string, any>();
    for (const d of SEC_.filter((d) => years.includes(d.y) && procs.includes(d.p))) {
      const e = m.get(d.c) ?? { c: d.c, label: d.label, total: 0 };
      e[d.p] = (e[d.p] ?? 0) + d.v;
      e.total += d.v;
      m.set(d.c, e);
    }
    return [...m.values()].sort((a, b) => b.total - a.total).slice(0, 12);
  }, [years, procs]);

  /* buyers table */
  const buyerRows = useMemo(() => {
    const q = query.toLowerCase();
    return BUYERS_.filter((b) => !q || b.name.toLowerCase().includes(q))
      .slice()
      .sort((a, b) => (b[sortKey] as number) - (a[sortKey] as number))
      .slice(0, 40);
  }, [sortKey, query]);

  return (
    <>
      <header className="masthead">
        <div className="wrap">
          <div className="kicker">
            Forensic data analysis · ANAC open data · {meta.y0}–{meta.y1}
          </div>
          <h1>
            Appalti sotto la lente — where Italian public money{" "}
            <em>avoids competition</em>
          </h1>
          <p className="sub">
            {num(meta.lots)} public tenders worth {eur(meta.value_eur)}, screened
            for red flags: no-bid direct awards, values bunched under oversight
            thresholds, and buyers that almost never run open procedures.
          </p>

          <div className="kpis">
            <div className="kpi">
              <div className="k-label">Tenders in view</div>
              <div className="k-value">{num(kpi.lots)}</div>
              <div className="k-sub">lots with positive value</div>
            </div>
            <div className="kpi">
              <div className="k-label">Total value</div>
              <div className="k-value">{eur(kpi.value)}</div>
              <div className="k-sub">published base amounts</div>
            </div>
            <div className="kpi">
              <div className="k-label">Direct-award share</div>
              <div className="k-value flagged">
                {(kpi.directShare * 100).toFixed(1)}%
              </div>
              <div className="k-sub">of lots, no competitive bidding</div>
            </div>
            <div className="kpi">
              <div className="k-label">Direct-award value</div>
              <div className="k-value flagged">{eur(kpi.directV)}</div>
              <div className="k-sub">awarded without competition</div>
            </div>
          </div>
        </div>
      </header>

      <div className="filterbar">
        <div className="wrap row">
          <span className="label">Years</span>
          {YEARS.map((y) => (
            <button
              key={y}
              className={`chip ${years.includes(y) ? "on" : ""}`}
              onClick={() => toggle(years, y, setYears, YEARS)}
            >
              {y}
            </button>
          ))}
          <span className="label" style={{ marginLeft: 12 }}>
            Region
          </span>
          <select
            className="chip"
            value={region}
            onChange={(e) => setRegion(e.target.value)}
          >
            <option value="ALL">ALL REGIONS</option>
            {REGIONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          <span className="label" style={{ marginLeft: 12 }}>
            Procedure
          </span>
          {PROCS.map((p) => (
            <button
              key={p}
              className={`chip ${
                procs.includes(p) ? (p === "direct award" ? "on flag-on" : "on") : ""
              }`}
              onClick={() => toggle(procs, p, setProcs, PROCS)}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <main className="wrap">
        <section className="panel">
          <div className="sec-head">
            <span className="num">01</span>
            <h2>Exposure by region</h2>
            <span className="note">click a bar to filter everything</span>
          </div>
          <div className="card">
            <ResponsiveContainer width="100%" height={420}>
              <BarChart
                data={regionBars}
                layout="vertical"
                margin={{ left: 40, right: 24 }}
              >
                <CartesianGrid stroke="#1c1d21" horizontal={false} />
                <XAxis type="number" tickFormatter={eur} stroke="#7d7b72" fontSize={12} />
                <YAxis
                  type="category"
                  dataKey="r"
                  width={150}
                  stroke="#7d7b72"
                  fontSize={11}
                  interval={0}
                  tickFormatter={(r: string) =>
                    r.replace("SEZIONE REGIONALE ", "").replace("PROVINCIA AUTONOMA DI ", "P.A. ")
                  }
                />
                <Tooltip
                  content={<Tip fmt={eur} />}
                  cursor={{ fill: "rgba(255,255,255,0.03)" }}
                />
                <Bar isAnimationActive={false}
                  dataKey="v"
                  name="total value"
                  radius={[0, 4, 4, 0]}
                  onClick={(d: any) => setRegion(region === d.r ? "ALL" : d.r)}
                  cursor="pointer"
                >
                  {regionBars.map((e) => (
                    <Cell
                      key={e.r}
                      fill={region === e.r ? "#e5484d" : "#3987e5"}
                      opacity={region === "ALL" || region === e.r ? 1 : 0.35}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel">
          <div className="sec-head">
            <span className="num">02</span>
            <h2>Procedure mix over time</h2>
            <span className="note">monthly lot counts, stacked</span>
          </div>
          <div className="card">
            <ResponsiveContainer width="100%" height={340}>
              <AreaChart data={monthlySeries} margin={{ right: 24 }}>
                <CartesianGrid stroke="#1c1d21" vertical={false} />
                <XAxis dataKey="t" stroke="#7d7b72" fontSize={11} minTickGap={40} />
                <YAxis stroke="#7d7b72" fontSize={12} tickFormatter={num} />
                <Tooltip content={<Tip />} />
                {PROCS.filter((p) => procs.includes(p)).map((p) => (
                  <Area isAnimationActive={false}
                    key={p}
                    dataKey={p}
                    stackId="1"
                    name={p}
                    stroke={PROC_COLOR[p]}
                    fill={PROC_COLOR[p]}
                    fillOpacity={0.55}
                    strokeWidth={1.4}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel">
          <div className="sec-head">
            <span className="num">03</span>
            <h2>The threshold game</h2>
            <span className="note">lot values bunch just under oversight limits</span>
          </div>
          <div className="card">
            <h3>Distribution of lot values, €1k bins</h3>
            <p className="hint">
              Red lines mark procedural thresholds (€40k simplified regime, €140k
              direct-award ceiling for services, €215k EU threshold). Spikes just
              below a line = values chosen to stay under it.
            </p>
            <ResponsiveContainer width="100%" height={360}>
              <BarChart data={bunchingBars} margin={{ right: 24 }}>
                <CartesianGrid stroke="#1c1d21" vertical={false} />
                <XAxis
                  dataKey="b"
                  stroke="#7d7b72"
                  fontSize={12}
                  tickFormatter={(b) => `€${b}k`}
                  minTickGap={30}
                />
                <YAxis stroke="#7d7b72" fontSize={12} tickFormatter={num} />
                <Tooltip
                  content={<Tip fmt={num} />}
                  labelFormatter={(b) => `€${Number(b)}k–${Number(b) + 1}k`}
                />
                <ReferenceLine x={39} stroke="#e5484d" strokeDasharray="4 3" />
                <ReferenceLine x={139} stroke="#e5484d" strokeDasharray="4 3" />
                <ReferenceLine x={214} stroke="#e5484d" strokeDasharray="4 3" />
                <Bar isAnimationActive={false} dataKey="n" name="lots" fill="#3987e5" radius={[2, 2, 0, 0]}>
                  {bunchingBars.map((e) => (
                    <Cell
                      key={e.b}
                      fill={[39, 139, 214].includes(e.b) ? "#e5484d" : "#3987e5"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel">
          <div className="sec-head">
            <span className="num">04</span>
            <h2>Sectors</h2>
            <span className="note">top CPV divisions by value</span>
          </div>
          <div className="card">
            <ResponsiveContainer width="100%" height={380}>
              <BarChart
                data={sectorBars}
                layout="vertical"
                margin={{ left: 60, right: 24 }}
              >
                <CartesianGrid stroke="#1c1d21" horizontal={false} />
                <XAxis type="number" tickFormatter={eur} stroke="#7d7b72" fontSize={12} />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={230}
                  stroke="#7d7b72"
                  fontSize={11}
                  tickFormatter={(s: string) =>
                    s.length > 34 ? s.slice(0, 32) + "…" : s
                  }
                />
                <Tooltip
                  content={<Tip fmt={eur} />}
                  cursor={{ fill: "rgba(255,255,255,0.03)" }}
                />
                {PROCS.filter((p) => procs.includes(p)).map((p) => (
                  <Bar isAnimationActive={false} key={p} dataKey={p} stackId="1" name={p} fill={PROC_COLOR[p]} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel">
          <div className="sec-head">
            <span className="num">05</span>
            <h2>Buyer watchlist</h2>
            <span className="note">agencies ≥100 lots · click headers to sort</span>
          </div>
          <div className="card">
            <input
              className="chip"
              style={{ width: 320, marginBottom: 16 }}
              placeholder="search agency…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div style={{ overflowX: "auto" }}>
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Agency</th>
                    <th
                      className={sortKey === "n" ? "sorted" : ""}
                      onClick={() => setSortKey("n")}
                    >
                      Lots
                    </th>
                    <th
                      className={sortKey === "v" ? "sorted" : ""}
                      onClick={() => setSortKey("v")}
                    >
                      Value
                    </th>
                    <th
                      className={sortKey === "med" ? "sorted" : ""}
                      onClick={() => setSortKey("med")}
                    >
                      Median
                    </th>
                    <th
                      className={sortKey === "ds" ? "sorted" : ""}
                      onClick={() => setSortKey("ds")}
                    >
                      Direct-award share
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {buyerRows.map((b) => (
                    <tr key={b.name}>
                      <td title={b.name}>{b.name}</td>
                      <td>{num(b.n)}</td>
                      <td>{eur(b.v)}</td>
                      <td>{eur(b.med)}</td>
                      <td>
                        <span
                          className="ds-bar"
                          style={{ width: `${b.ds * 90}px` }}
                        />
                        <span className={`ds-val ${b.ds > 0.7 ? "hot" : ""}`}>
                          {(b.ds * 100).toFixed(0)}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </main>

      <footer>
        <div className="wrap">
          Data:{" "}
          <a href="https://dati.anticorruzione.it/opendata">ANAC Open Data</a> (CC
          BY-SA 4.0) · {num(meta.lots)} lots, {meta.y0}–{meta.y1} · Pipeline:
          Python + DuckDB · Built by{" "}
          <a href="https://portfolio-pruthvi-rosy.vercel.app">
            Pruthvirajsinh Punada
          </a>{" "}
          · A high direct-award share is a screening signal, not proof of
          wrongdoing.
        </div>
      </footer>
    </>
  );
}
