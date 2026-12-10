export function SalesOverviewChart({ data = [], lastWeek = [] }) {
  const width = 560;
  const height = 205;
  const padLeft = 40;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 28;
  const allVals = [...data.map((d) => d.revenue), ...lastWeek.map((d) => d.revenue), 100];
  const maxVal = Math.max(...allVals);

  const mapPoints = (arr) =>
    arr.map((d, i) => {
      const x = padLeft + (i / Math.max(arr.length - 1, 1)) * (width - padLeft - padRight);
      const y = height - padBottom - (d.revenue / maxVal) * (height - padTop - padBottom);
      return { ...d, x, y };
    });

  const pts = mapPoints(data);
  const prevPts = mapPoints(lastWeek);

  const buildSmoothPath = (points) => {
    if (!points.length) return '';
    if (points.length === 1) return `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
    let d = `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const cx = ((p0.x + p1.x) / 2).toFixed(1);
      d += ` C${cx},${p0.y.toFixed(1)} ${cx},${p1.y.toFixed(1)} ${p1.x.toFixed(1)},${p1.y.toFixed(1)}`;
    }
    return d;
  };

  const linePath = buildSmoothPath(pts);
  const areaPath = pts.length
    ? `${linePath} L${pts[pts.length - 1].x.toFixed(1)},${height - padBottom} L${pts[0].x.toFixed(1)},${height - padBottom} Z`
    : '';
  const prevPath = buildSmoothPath(prevPts);

  return (
    <div className="w-100">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-100" style={{ maxHeight: 225 }}>
        <defs>
          <linearGradient id="bizpoaTealGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0D9488" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#0D9488" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {[0, 0.33, 0.66, 1].map((t) => {
          const y = height - padBottom - t * (height - padTop - padBottom);
          const labelVal = Math.round(maxVal * t);
          const label = labelVal >= 1000 ? `${(labelVal / 1000).toFixed(labelVal % 1000 === 0 ? 0 : 1)}k` : String(labelVal);
          return (
            <g key={t}>
              <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#E2E8F0" strokeDasharray="3 3" />
              <text x={6} y={y + 4} fontSize="10" fill="#64748B">
                {label}
              </text>
            </g>
          );
        })}
        {prevPath && <path d={prevPath} fill="none" stroke="#94A3B8" strokeWidth="1.75" strokeDasharray="4 4" />}
        {areaPath && <path d={areaPath} fill="url(#bizpoaTealGrad)" />}
        {linePath && <path d={linePath} fill="none" stroke="#0D9488" strokeWidth="2.6" />}
        {pts.map((p) => (
          <g key={p.full_date || p.date}>
            <circle cx={p.x} cy={p.y} r="4" fill="#0D9488" stroke="#FFFFFF" strokeWidth="2">
              <title>{`${p.date}: KES ${p.revenue.toLocaleString()} (${p.orders} sales)`}</title>
            </circle>
            <text x={p.x} y={height - 8} textAnchor="middle" fontSize="11" fill="#64748B">
              {p.date}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function SalesTrendBarChart({ data = [] }) {
  const width = 520;
  const height = 200;
  const padLeft = 40;
  const padBottom = 26;
  const padTop = 16;
  const maxVal = Math.max(...data.map((d) => d.revenue), 100);
  const count = Math.max(data.length, 1);
  const plotW = width - padLeft - 14;
  const slotW = plotW / count;
  const barW = Math.min(28, slotW * 0.62);

  return (
    <div className="w-100">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-100" style={{ maxHeight: 220 }}>
        {[0, 0.5, 1].map((t) => {
          const y = height - padBottom - t * (height - padTop - padBottom);
          const v = Math.round(maxVal * t);
          const label = v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v);
          return (
            <g key={t}>
              <line x1={padLeft} y1={y} x2={width - 10} y2={y} stroke="#E2E8F0" strokeDasharray="3 3" />
              <text x={4} y={y + 4} fontSize="10" fill="#64748B">
                {label}
              </text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const h = Math.max(4, (d.revenue / maxVal) * (height - padTop - padBottom));
          const x = padLeft + i * slotW + (slotW - barW) / 2;
          const y = height - padBottom - h;
          return (
            <g key={d.full_date || d.date}>
              <rect x={x} y={y} width={barW} height={h} rx="4" fill="#0D9488">
                <title>{`${d.date}: KES ${d.revenue.toLocaleString()}`}</title>
              </rect>
              {(count <= 8 || i % 2 === 0) && (
                <text x={x + barW / 2} y={height - 8} textAnchor="middle" fontSize="9.5" fill="#64748B">
                  {d.date}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function PaymentMethodChart({ data = [] }) {
  const filtered = data.filter((d) => d.method === 'cash' || d.method === 'mpesa');
  const maxVal = Math.max(...filtered.map((d) => d.total), 1);
  const colors = {
    mpesa: '#0D9488',
    cash: '#0B2239',
  };

  if (filtered.length === 0) {
    return <p className="text-muted small mb-0">No Cash or M-Pesa payments yet.</p>;
  }

  return (
    <div className="d-flex flex-column gap-3">
      {filtered.map((row) => {
        const pct = Math.max(8, Math.round((row.total / maxVal) * 100));
        return (
          <div key={row.method}>
            <div className="d-flex justify-content-between small mb-1">
              <span className="text-uppercase fw-semibold">{row.method === 'mpesa' ? 'M-Pesa' : 'Cash'}</span>
              <span className="text-muted mono-num">
                KES {row.total.toLocaleString()} ({row.count})
              </span>
            </div>
            <div className="progress" style={{ height: 9, borderRadius: 999, backgroundColor: '#F1F5F9' }}>
              <div
                className="progress-bar"
                style={{
                  width: `${pct}%`,
                  backgroundColor: colors[row.method] || '#0D9488',
                  borderRadius: 999,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
