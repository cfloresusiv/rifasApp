import { Minus, Plus, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { valesApi, ValesError } from "@/vales/api";
import { formatPhone, parseHouses } from "@/vales/houses";
import { rememberEvent, saveKey } from "@/vales/keys";
import { loginPath, useSession } from "@/vales/session";
import { Button, Card, Divider, Field, inputClass, LargeTitle, NavBar, Screen, SectionLabel, Spinner, cx } from "@/vales/ui";

type CatalogItem = { id: string; name: string; emoji: string };

type ProductDraft = { name: string; emoji: string; qty: number };

const PRESETS: ProductDraft[] = [
  { name: "Helado", emoji: "🍦", qty: 1 },
  { name: "Dulce", emoji: "🍭", qty: 1 },
  { name: "Jugo", emoji: "🧃", qty: 1 },
  { name: "Completo", emoji: "🌭", qty: 1 },
  { name: "Regalo", emoji: "🎁", qty: 1 },
];

export default function ValesCreate() {
  const { user, loading } = useSession();
  if (loading) return <Screen><NavBar back="/vales" /><Spinner /></Screen>;
  if (!user) return <Navigate to={loginPath()} replace />;
  return <CreateForm />;
}

function CreateForm() {
  const navigate = useNavigate();
  const [presets, setPresets] = useState<ProductDraft[]>(PRESETS);
  const [types, setTypes] = useState<CatalogItem[]>([]);
  const [eventType, setEventType] = useState<string | null>(null);
  useEffect(() => {
    valesApi<{ products: CatalogItem[]; types: CatalogItem[] }>("admin/catalog")
      .then((c) => {
        if (c.products.length) setPresets(c.products.map((p) => ({ name: p.name, emoji: p.emoji, qty: 1 })));
        setTypes(c.types);
      })
      .catch(() => undefined);
  }, []);
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [orgName, setOrgName] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [products, setProducts] = useState<ProductDraft[]>([PRESETS[0]]);
  const [listText, setListText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsed = useMemo(() => parseHouses(listText), [listText]);
  const people = parsed.houses;
  const kids = people.reduce((n, h) => n + h.units, 0);
  const withPhone = people.filter((h) => h.phone).length;

  const canNext = [name.trim().length > 0, products.some((p) => p.name.trim()), people.length > 0][step] ?? true;

  function toggleSuggestion(p: ProductDraft) {
    setProducts((list) =>
      list.some((x) => x.name === p.name) ? list.filter((x) => x.name !== p.name) : [...list, { ...p }].slice(0, 6),
    );
  }

  async function create() {
    setSaving(true);
    setError(null);
    try {
      const res = await valesApi<{ event: { id: string; name: string }; adminKey: string; staffKey: string }>("events", {
        body: {
          name,
          orgName,
          eventDate,
          eventType,
          products: products.filter((p) => p.name.trim()),
          participants: people,
        },
      });
      saveKey("staff", res.event.id, res.staffKey);
      rememberEvent({ id: res.event.id, name: res.event.name, createdAt: new Date().toISOString() });
      navigate(`/vales/e/${res.event.id}?nuevo=1`, { replace: true });
    } catch (e) {
      setError(e instanceof ValesError ? e.message : "No se pudo crear el evento.");
      setSaving(false);
    }
  }

  const titles = ["Tu evento", "¿Qué se entrega?", "Casas invitadas", "Revisa y crea"];

  return (
    <Screen>
      <NavBar back="/vales" />
      <main className="mx-auto max-w-xl px-5 pb-32 pt-6">
        <div className="mb-6 flex gap-1.5" aria-label={`Paso ${step + 1} de 4`}>
          {titles.map((_, i) => (
            <div key={i} className={cx("h-1 flex-1 rounded-full transition", i <= step ? "bg-[#0071e3]" : "bg-black/10")} />
          ))}
        </div>

        {step === 0 && (
          <>
            <LargeTitle eyebrow="Paso 1 de 4" title={titles[0]} subtitle="Así lo verán las familias en el vale." />
            {types.length > 0 && (
              <div className="mb-4 flex flex-wrap gap-2">
                {types.map((t) => {
                  const on = eventType === t.name;
                  return (
                    <button
                      key={t.id}
                      onClick={() => {
                        setEventType(on ? null : t.name);
                        if (!on && !name.trim()) setName(t.name);
                      }}
                      className={cx(
                        "rounded-full px-4 py-2 text-[15px] font-medium transition active:scale-95",
                        on ? "bg-[#1d1d1f] text-white" : "bg-white text-[#1d1d1f] shadow-[0_1px_3px_rgba(0,0,0,0.06)]",
                      )}
                    >
                      {t.emoji} {t.name}
                    </button>
                  );
                })}
              </div>
            )}
            <Card>
              <Field label="Nombre del evento">
                <input autoFocus className={inputClass} placeholder="Fiesta de Navidad 2°B" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
              </Field>
              <Divider />
              <Field label="Organiza (opcional)">
                <input className={inputClass} placeholder="Directiva de apoderados 2°B" value={orgName} onChange={(e) => setOrgName(e.target.value)} maxLength={80} />
              </Field>
              <Divider />
              <Field label="Fecha (opcional)">
                <input type="date" className={inputClass} value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
              </Field>
            </Card>
          </>
        )}

        {step === 1 && (
          <>
            <LargeTitle eyebrow="Paso 2 de 4" title={titles[1]} subtitle="Elige qué se canjea y cuántos le tocan a cada niño." />
            <div className="flex flex-wrap gap-2">
              {presets.map((p) => {
                const on = products.some((x) => x.name === p.name);
                return (
                  <button
                    key={p.name}
                    onClick={() => toggleSuggestion(p)}
                    className={cx(
                      "rounded-full px-4 py-2 text-[15px] font-medium transition active:scale-95",
                      on ? "bg-[#1d1d1f] text-white" : "bg-white text-[#1d1d1f] shadow-[0_1px_3px_rgba(0,0,0,0.06)]",
                    )}
                  >
                    {p.emoji} {p.name}
                  </button>
                );
              })}
            </div>
            <SectionLabel>Por niño</SectionLabel>
            <Card>
              {products.map((p, i) => (
                <div key={i}>
                  {i > 0 && <Divider />}
                  <div className="flex items-center gap-3 px-4 py-2.5">
                    <input
                      aria-label="Emoji"
                      className="w-10 bg-transparent text-center text-2xl focus:outline-none"
                      value={p.emoji}
                      onChange={(e) => setProducts((l) => l.map((x, j) => (j === i ? { ...x, emoji: e.target.value.slice(0, 4) } : x)))}
                    />
                    <input
                      aria-label="Producto"
                      className={cx(inputClass, "flex-1")}
                      value={p.name}
                      placeholder="Producto"
                      maxLength={40}
                      onChange={(e) => setProducts((l) => l.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                    />
                    <div className="flex items-center rounded-full bg-[#767680]/[0.12]">
                      <button aria-label="Menos" className="p-2 disabled:opacity-30" disabled={p.qty <= 1} onClick={() => setProducts((l) => l.map((x, j) => (j === i ? { ...x, qty: x.qty - 1 } : x)))}>
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="w-5 text-center text-[15px] font-semibold tabular-nums">{p.qty}</span>
                      <button aria-label="Más" className="p-2 disabled:opacity-30" disabled={p.qty >= 10} onClick={() => setProducts((l) => l.map((x, j) => (j === i ? { ...x, qty: x.qty + 1 } : x)))}>
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                    <button aria-label="Quitar" className="p-1 text-[#c7c7cc] hover:text-[#ff3b30]" onClick={() => setProducts((l) => l.filter((_, j) => j !== i))}>
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              ))}
              {products.length < 6 && (
                <>
                  {products.length > 0 && <Divider />}
                  <button className="flex w-full items-center gap-2 px-4 py-3 text-[17px] text-[#0071e3]" onClick={() => setProducts((l) => [...l, { name: "", emoji: "🎁", qty: 1 }])}>
                    <Plus className="h-5 w-5" /> Otro producto
                  </button>
                </>
              )}
            </Card>
          </>
        )}

        {step === 2 && (
          <>
            <LargeTitle
              eyebrow="Paso 3 de 4"
              title={titles[2]}
              subtitle="Una casa por línea: la casa, cuántos niños hay y el WhatsApp del papá o la mamá. Cada niño es un vale."
            />
            <Card className="p-1">
              <textarea
                autoFocus
                rows={8}
                className="w-full resize-y rounded-[20px] bg-transparent px-4 py-3 font-mono text-[16px] leading-relaxed placeholder:text-[#c7c7cc] focus:outline-none"
                placeholder={"1B 3 +56 9 1234 5678\n2 4 9 8765 4321\n3A 2 912345670"}
                value={listText}
                onChange={(e) => setListText(e.target.value)}
              />
            </Card>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-2 text-[15px] text-[#6e6e73]">
              <span>
                <b className="text-[#1d1d1f]">{people.length}</b> {people.length === 1 ? "casa" : "casas"} ·{" "}
                <b className="text-[#1d1d1f]">{kids}</b> {kids === 1 ? "niño" : "niños"}
              </span>
              {parsed.repeated > 0 && <span className="text-[#c93400]">{parsed.repeated} repetida(s) se omiten</span>}
            </div>
            {parsed.badPhones.length > 0 && (
              <p className="mt-2 px-2 text-[15px] text-[#c93400]">Revisa estos teléfonos: {parsed.badPhones.join(", ")}</p>
            )}
            {people.length > 0 && (
              <>
                <SectionLabel>Así quedan</SectionLabel>
                <Card className="max-h-[320px] overflow-y-auto">
                  {people.map((h, i) => (
                    <div key={h.name}>
                      {i > 0 && <Divider />}
                      <div className="flex items-center gap-3 px-4 py-2.5">
                        <span className="min-w-0 flex-1 truncate text-[17px]">{h.name}</span>
                        <span className="text-[15px] tabular-nums text-[#6e6e73]">{h.units} {h.units === 1 ? "niño" : "niños"}</span>
                        <span className={cx("w-[150px] text-right text-[13px] tabular-nums", h.phone ? "text-[#6e6e73]" : "text-[#c93400]")}>
                          {h.phone ? formatPhone(h.phone) : "sin WhatsApp"}
                        </span>
                      </div>
                    </div>
                  ))}
                </Card>
                {withPhone < people.length && (
                  <p className="mt-2 px-2 text-[13px] leading-snug text-[#86868b]">
                    Las casas sin WhatsApp también reciben su link; lo copias y se lo mandas como prefieras.
                  </p>
                )}
              </>
            )}
          </>
        )}

        {step === 3 && (
          <>
            <LargeTitle eyebrow="Paso 4 de 4" title={titles[3]} />
            <Card className="overflow-hidden">
              <div className="bg-gradient-to-br from-[#ff9f0a] via-[#ff375f] to-[#bf5af2] px-5 py-6 text-white">
                <div className="text-[13px] font-semibold uppercase tracking-wide opacity-80">{orgName || "Vale"}</div>
                <div className="mt-1 text-[26px] font-bold leading-tight tracking-tight">{name}</div>
              </div>
              <div className="divide-y divide-black/[0.08]">
                {products.filter((p) => p.name.trim()).map((p) => (
                  <div key={p.name} className="flex items-center justify-between px-5 py-3 text-[17px]">
                    <span>{p.emoji} {p.name}</span>
                    <span className="text-[#6e6e73]">{p.qty} por niño · {p.qty * kids} en total</span>
                  </div>
                ))}
                <div className="flex items-center justify-between px-5 py-3 text-[17px]">
                  <span>Casas</span>
                  <span className="text-[#6e6e73]">{people.length} · {kids} niños</span>
                </div>
                <div className="flex items-center justify-between px-5 py-3 text-[17px]">
                  <span>Con WhatsApp</span>
                  <span className="text-[#6e6e73]">{withPhone} de {people.length}</span>
                </div>
              </div>
            </Card>
            <p className="mt-4 px-2 text-[15px] leading-snug text-[#6e6e73]">
              Al crear el evento, cada casa recibe su link personal. Desde el panel se lo mandas por WhatsApp con un toque e
              imprimes el afiche con el QR del mesón. Puedes agregar casas después.
            </p>
            {error && <div className="mt-4 rounded-2xl bg-[#ff3b30]/10 px-4 py-3 text-[15px] text-[#d70015]">{error}</div>}
          </>
        )}
      </main>

      <div className="fixed inset-x-0 bottom-0 border-t border-black/5 bg-[#f5f5f7]/85 px-5 pb-[max(env(safe-area-inset-bottom),16px)] pt-3 backdrop-blur-xl">
        <div className="mx-auto flex max-w-xl gap-3">
          {step > 0 && (
            <Button variant="secondary" size="lg" className="flex-1" onClick={() => setStep((s) => s - 1)} disabled={saving}>
              Atrás
            </Button>
          )}
          {step < 3 ? (
            <Button size="lg" className="flex-[2]" disabled={!canNext} onClick={() => setStep((s) => s + 1)}>
              Continuar
            </Button>
          ) : (
            <Button size="lg" className="flex-[2]" loading={saving} onClick={create}>
              Crear evento
            </Button>
          )}
        </div>
      </div>
    </Screen>
  );
}
