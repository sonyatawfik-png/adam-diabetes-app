"use client";
import { PageHeader } from "@/components/app/page-header";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { dayLabel, timeOf } from "@/lib/format";
import { mutate, uid, useDB } from "@/lib/store";
import { UtensilsCrossed } from "lucide-react";
import { useState } from "react";

const usual = [
  { desc: "Porridge + berries", carbs: 40 }, { desc: "Chicken wrap", carbs: 55 },
  { desc: "Salmon, rice, greens", carbs: 62 }, { desc: "Greek yoghurt + nuts", carbs: 18 }
];

export default function MealsScreen() {
  const db = useDB(); const toast = useToast();
  const [carbs, setCarbs] = useState(""); const [desc, setDesc] = useState("");
  const today = new Date().toISOString().slice(0, 10);
  const todayCarbs = db.meals.filter(m => m.eatenAt.slice(0, 10) === today).reduce((a, b) => a + b.carbsG, 0);
  const n = parseInt(carbs);
  const valid = !isNaN(n) && n >= 0 && n <= 500;

  function save() {
    if (!valid) return;
    const h = new Date().getHours();
    const mealType = h < 11 ? "breakfast" : h < 15 ? "lunch" : h < 21 ? "dinner" : "snack";
    mutate(d => { d.meals.push({ id: uid(), eatenAt: new Date().toISOString(), mealType, carbsG: n, description: desc || undefined }); });
    toast(`Meal saved — ${n}g carbs`); setCarbs(""); setDesc("");
  }

  return (
    <div>
      <PageHeader title="Meals" sub={`${todayCarbs}g carbs today`} />
      <Card className="mb-5"><CardBody className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {usual.map(u => (
            <button key={u.desc} onClick={() => { setCarbs(String(u.carbs)); setDesc(u.desc); }}
              className="rounded-full bg-overlay px-3 py-1.5 text-xs text-mute ring-1 ring-hairline/10 transition-colors hover:text-ink">
              {u.desc} · {u.carbs}g
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <Input inputMode="numeric" placeholder="Carbs" aria-label="Carbohydrates in grams" value={carbs}
            onChange={e => setCarbs(e.target.value.replace(/\D/g, ""))} className="tabular w-28" />
          <Input placeholder="What was it?" value={desc} onChange={e => setDesc(e.target.value)} />
        </div>
        <Button variant="primary" className="w-full" disabled={!valid} onClick={save}>Save meal</Button>
      </CardBody></Card>

      <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-mute">History</h2>
      <Card>
        <ul>
          {[...db.meals].sort((a, b) => b.eatenAt.localeCompare(a.eatenAt)).slice(0, 10).map((m, i) => (
            <li key={m.id} className={cn("flex items-center gap-3 px-5 py-3", i > 0 && "hairline-t")}>
              <UtensilsCrossed className="h-4 w-4 text-mute" aria-hidden />
              <div className="flex-1">
                <span className="tabular text-sm font-semibold">{m.carbsG}g</span>
                {m.description && <span className="text-sm text-mute"> · {m.description}</span>}
              </div>
              <span className="text-xs text-mute">{dayLabel(m.eatenAt)} {timeOf(m.eatenAt)}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
