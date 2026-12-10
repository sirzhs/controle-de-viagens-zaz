import { ReutilizarCadastros } from "@/components/ReutilizarCadastros";
import { usePapel } from "@/lib/acesso-client";
import { PlanejamentoEditor } from "@/components/PlanejamentoEditor";
import { useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TrechoPicker } from "@/components/TrechoPicker";
import {
  BASES, MODAIS, STATUS_CIOT, STATUS_VIAGEM, TIPOS_MC, TIPOS_MOTORISTA, formatCpf, rotuloTipoMc, temDoisDocumentos, validarDocumentosDuplos, viagemSchema,
  type UF, type ViagemForm,
} from "@/lib/viagens";
import { z } from "zod";
import { FUSOS_BRASIL, fusoDaOrigem, nomeFuso } from "@/lib/fusos";

type Props = {
  initial: ViagemForm;
  readOnly?: boolean;
  somenteCadastro?: boolean;
  ocultarCpf?: boolean;
  fusoBloqueado?: boolean;
  submitLabel: string;
  onSubmit: (v: z.output<typeof viagemSchema>) => Promise<void>;
  onCancel: () => void;
};

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border bg-card p-4 sm:p-5">
      <header className="mb-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-primary">{title}</h2>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </header>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </section>
  );
}

function Field({ id, label, required, error, children, wide }: {
  id: string; label: string; required?: boolean; error?: string | undefined; children: ReactNode; wide?: boolean;
}) {
  return (
    <div className={wide ? "sm:col-span-2 lg:col-span-3" : undefined}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label} {required && <span className="text-destructive" aria-hidden>*</span>}
      </label>
      {children}
      {error && <p id={`${id}-err`} className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}

const selectCls = "h-10 w-full rounded-md border border-input bg-card px-3 text-sm aria-[invalid=true]:border-destructive";

export function ViagemFormView({ initial, submitLabel, onSubmit, onCancel, readOnly = false, somenteCadastro = false, ocultarCpf = false, fusoBloqueado = false }: Props) {
  const admin = usePapel() === "admin";
  const [v, setV] = useState<ViagemForm>(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof ViagemForm, string>>>({});
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const set = <K extends keyof ViagemForm>(k: K, val: ViagemForm[K]) => {
    setV((p) => ({ ...p, [k]: val }));
    if (k === "mc" || k === "mdf") {
      setErrors((e) => ({ ...e, mc: "", mdf: "" }));
    } else if (errors[k]) {
      setErrors((e) => ({ ...e, [k]: "" }));
    }
  };
  const txt = (k: keyof ViagemForm, extra?: Partial<React.ComponentProps<typeof Input>>) => (
    <Input id={k} value={(v[k] as string) ?? ""} onChange={(e) => set(k, e.target.value as never)}
      aria-invalid={!!errors[k]} aria-describedby={errors[k] ? `${k}-err` : undefined} {...extra} />
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    setSubmitError(null);
    const r = viagemSchema.safeParse(v);
    if (!r.success) {
      const errs: Partial<Record<keyof ViagemForm, string>> = {};
      for (const i of r.error.issues) errs[i.path[0] as keyof ViagemForm] ??= i.message;
      setErrors(errs);
      document.getElementById(Object.keys(errs)[0] === "via_uf" ? "via-select" : (Object.keys(errs)[0] ?? ""))?.focus();
      return;
    }
    const documentos = validarDocumentosDuplos(r.data, initial);
    if (documentos) {
      setErrors({ [documentos.campo]: documentos.mensagem });
      document.getElementById(documentos.campo)?.focus();
      return;
    }
    setSaving(true);
    try {
      await onSubmit(r.data);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  };

  const fluvialRelevante = v.modal === "Aquaviário" || v.status_viagem === "Trecho-fluvial";

  return (
    <form onSubmit={submit} noValidate className="space-y-4 pb-24">
      <fieldset disabled={readOnly} className="min-w-0 space-y-4">
      {!readOnly && <ReutilizarCadastros permitirMotorista={!ocultarCpf} onApply={(dados) => { setV(atual => ({ ...atual, ...dados })); setErrors(atuais => { const proximos = { ...atuais }; for (const chave of Object.keys(dados) as (keyof ViagemForm)[]) delete proximos[chave]; return proximos; }); }} />}
      <Section title="Identificação">
        <Field id="data" label="Data da saída" required error={errors.data}>
          {txt("data", { type: "date" })}
          {!somenteCadastro && <p className="mt-1 text-xs text-muted-foreground">
            Se a viagem já saiu, informe a data real e selecione Em viagem ou Trecho-fluvial.
          </p>}
        </Field>
        <Field id="tipo_mc" label="Tipo MC" required error={errors.tipo_mc}>
          <select id="tipo_mc" className={selectCls} value={v.tipo_mc} onChange={(e) => set("tipo_mc", e.target.value as never)}>
            {TIPOS_MC.map((t) => <option key={t} value={t}>{rotuloTipoMc(t)}</option>)}
          </select>
        </Field>
        {!somenteCadastro && <Field id="status_viagem" label="Status de viagem" required error={errors.status_viagem}>
          <select id="status_viagem" className={selectCls} value={v.status_viagem} onChange={(e) => set("status_viagem", e.target.value as never)}>
            {STATUS_VIAGEM.map((t) => <option key={t}>{t}</option>)}
          </select>
        </Field>}
        <Field id="fuso_horario" label="Fuso horário da viagem">
          <select id="fuso_horario" className={selectCls} disabled={fusoBloqueado}
            value={v.fuso_horario ?? ""} onChange={(e) => set("fuso_horario", e.target.value as ViagemForm["fuso_horario"])}>
            <option value="">Automático pela origem — {nomeFuso(fusoDaOrigem(v.via_uf))}</option>
            {FUSOS_BRASIL.map((fuso) => <option key={fuso.valor} value={fuso.valor}>{fuso.nome}</option>)}
          </select>
          <p className="mt-1 text-xs text-muted-foreground">O prazo vence no fim do dia deste fuso. Defina antes de iniciar.</p>
        </Field>
        {!somenteCadastro && <Field id="prazo_dias" label="Prazo da viagem (dias corridos)" error={errors.prazo_dias}>
          <Input id="prazo_dias" type="number" min={1} max={730} step={1}
            value={v.prazo_dias ?? ""} onChange={(e) => set("prazo_dias", e.target.value === "" ? null : Number(e.target.value))}
            aria-invalid={!!errors.prazo_dias} aria-describedby="prazo-hint" />
          <p id="prazo-hint" className="mt-1 text-xs text-muted-foreground">O início vale como dia 1. O prazo começa ao iniciar a viagem.</p>
        </Field>}
        <Field id="mc" label="MC" required error={errors.mc}>
          {txt("mc", { placeholder: "Ex.: 12345/54321", className: "font-mono" })}
          {temDoisDocumentos(v.mc) && <p className="mt-1 text-xs text-muted-foreground">2 MC identificados</p>}
        </Field>
        <Field id="mdf" label="MDF" error={errors.mdf}>
          {txt("mdf", { placeholder: "Ex.: 12345/54321", className: "font-mono" })}
          {temDoisDocumentos(v.mdf) && <p className="mt-1 text-xs text-muted-foreground">2 MDF identificados</p>}
        </Field>
        <Field id="base" label="Base" error={errors.base}>
          <select id="base" className={selectCls} value={v.base ?? ""} onChange={(e) => set("base", e.target.value)}
            aria-invalid={!!errors.base} aria-describedby={errors.base ? "base-err" : undefined}>
            <option value="">Selecione a base</option>
            {initial.base && !BASES.includes(initial.base) && <option value={initial.base}>{initial.base}</option>}
            {BASES.map((base) => <option key={base}>{base}</option>)}
          </select>
        </Field>
      </Section>

      <Section title="Veículo e motorista">
        <Field id="placa_cavalo" label="Placa do cavalo" error={errors.placa_cavalo}>
          {txt("placa_cavalo", { placeholder: "ABC-1234 ou ABC1D23", className: "font-mono uppercase", maxLength: 8 })}
        </Field>
        <Field id="placa_carreta" label="Placa da carreta" error={errors.placa_carreta}>
          {txt("placa_carreta", { placeholder: "ABC-1234 ou ABC1D23", className: "font-mono uppercase", maxLength: 8 })}
        </Field>
        <Field id="motorista_tipo" label="Tipo de motorista">
          <select id="motorista_tipo" className={selectCls} value={v.motorista_tipo} onChange={(e) => set("motorista_tipo", e.target.value as never)}>
            <option value="">—</option>
            {TIPOS_MOTORISTA.map((t) => <option key={t}>{t}</option>)}
          </select>
        </Field>
        <Field id="motorista_nome" label="Nome do motorista" error={errors.motorista_nome}>{txt("motorista_nome")}</Field>
        {!ocultarCpf && <Field id="motorista_cpf" label="CPF do motorista" error={errors.motorista_cpf}>
          <Input id="motorista_cpf" inputMode="numeric" placeholder="000.000.000-00" className="font-mono"
            value={v.motorista_cpf ?? ""} onChange={(e) => set("motorista_cpf", formatCpf(e.target.value))}
            aria-invalid={!!errors.motorista_cpf} aria-describedby={errors.motorista_cpf ? "motorista_cpf-err" : undefined} />
        </Field>}
      </Section>

      <Section title="Documentação">
        <Field id="contrato" label="Contrato" error={errors.contrato}>{txt("contrato", { className: "font-mono" })}</Field>
        <Field id="ciot" label="CIOT" error={errors.ciot}>{txt("ciot", { className: "font-mono" })}</Field>
        <Field id="status_ciot" label="Status CIOT">
          <select id="status_ciot" className={selectCls} value={v.status_ciot} onChange={(e) => set("status_ciot", e.target.value as never)}>
            {STATUS_CIOT.map((t) => <option key={t}>{t}</option>)}
          </select>
        </Field>
      </Section>

      <section className="rounded-lg border bg-card p-4 sm:p-5">
        <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-primary">Rota</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">Clique nas UFs do mapa ou use as listas. O mapa representa UFs, sem cálculo de rota.</p>
          </div>
          <div className="w-full sm:w-56">
            <label htmlFor="modal" className="mb-1 block text-sm font-medium">Modal principal <span className="text-destructive">*</span></label>
            <select id="modal" className={selectCls} value={v.modal} onChange={(e) => set("modal", e.target.value as never)}>
              {MODAIS.map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
        </header>
        <TrechoPicker
          readOnly={readOnly}
          via={v.via_uf as UF | ""}
          trecho={v.trecho as UF[]}
          onViaChange={(uf) => set("via_uf", uf)}
          onTrechoChange={(t) => set("trecho", t)}
          error={errors.trecho}
          viaError={errors.via_uf}
        />
      </section>

      <Section title="Trecho fluvial" hint={fluvialRelevante ? "Preencha para a etapa aquaviária." : "Disponível também para viagens multimodais com modal principal rodoviário."}>
        <Field id="balsa_empurrador" label="Balsa / Empurrador" error={errors.balsa_empurrador}>{txt("balsa_empurrador")}</Field>
        <Field id="capitao_nome" label="Nome do capitão" error={errors.capitao_nome}>{txt("capitao_nome")}</Field>
        <Field id="porto" label="Porto" error={errors.porto}>{txt("porto")}</Field>
      </Section>

      {admin && <PlanejamentoEditor value={v} onChange={setV} />}
      {errors.planejamento || errors.etapas || errors.documentos ? <p role="alert" className="text-sm text-destructive">{errors.planejamento || errors.etapas || errors.documentos}</p> : null}
      </fieldset>
      {!readOnly && <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <p role="alert" className="flex-1 text-sm text-destructive">
            {submitError ?? (Object.values(errors).some(Boolean) ? "Revise os campos destacados." : "")}
          </p>
          <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>Cancelar</Button>
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="size-4 animate-spin" />} {submitLabel}
          </Button>
        </div>
      </div>}
    </form>
  );
}
