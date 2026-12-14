export default function Sparkline({ values = [], color = "#60a5fa", className = "" }) {
  const data = values.filter((v) => Number.isFinite(v));
  if (data.length < 2) return <div className={className} aria-hidden="true" />;

  const w = 100;
  const h = 28;
  const max = Math.max(...data, 100);
  const min = Math.min(...data, 0);
  const span = Math.max(1, max - min);
  const points = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - ((v - min) / span) * (h - 2) - 1;
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  });

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className={className}
      aria-hidden="true"
      role="presentation"
    >
      <polyline
        points={`0,${h} ${points.join(" ")} ${w},${h}`}
        fill={color}
        fillOpacity="0.12"
        stroke="none"
      />
      <polyline points={points.join(" ")} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}