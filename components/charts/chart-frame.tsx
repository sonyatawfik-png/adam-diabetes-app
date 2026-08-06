"use client";
/* Shared chart theming: reads live CSS tokens so charts follow dark/light. */
import { useEffect, useState } from "react";

export function useChartPalette() {
  const [p, setP] = useState({
    accent: "#30D5C8", low: "#FF453A", high: "#FFB340", data: "#5AA9F2",
    mute: "#8C98A6", grid: "rgba(140,152,166,0.15)", raised: "#171C24"
  });
  useEffect(() => {
    const read = () => {
      const css = getComputedStyle(document.documentElement);
      const rgb = (v: string) => `rgb(${css.getPropertyValue(v).trim().split(" ").join(",")})`;
      setP({
        accent: rgb("--accent"), low: rgb("--range-low"), high: rgb("--range-high"),
        data: rgb("--data-neutral"), mute: rgb("--text-secondary"),
        grid: "rgba(140,152,166,0.15)", raised: rgb("--surface-overlay")
      });
    };
    read();
    const obs = new MutationObserver(read);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);
  return p;
}
export function ChartTooltip({ active, payload, label, unit }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass rounded-xl px-3 py-2 text-xs shadow-softlg ring-1 ring-hairline/10">
      <div className="font-semibold">{label}</div>
      {payload.map((p: any, i: number) => (
        <div key={i} className="tabular" style={{ color: p.color }}>{p.name}: {p.value}{unit ? ` ${unit}` : ""}</div>
      ))}
    </div>
  );
}
