import { RastreioAereo } from "@/components/RastreioAereo";
import { AtalhoQualP } from "@/components/FerramentasOperacao";
import { ParticipantesViagem } from "@/components/ParticipantesViagem";
import { guardarParticipantes } from "@/lib/cadastros-base-client";
import { useQueryClient } from "@tanstack/react-query";
import { usePermissao } from "@/lib/acesso-client";
import { ReutilizarCadastros } from "@/components/ReutilizarCadastros";
import { usePapel } from "@/lib/acesso-client";
import { PlanejamentoEditor } from "@/components/PlanejamentoEditor";
import { useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TrechoPicker } from "@/components/TrechoPicker";
import {
  BASES,
  MODAIS,
  STATUS_CIOT,
  STATUS_VIAGEM,
  TIPOS_MC,
  TIPOS_MOTORISTA,
  formatCpf,
  rotuloTipoMc,
  temDoisDocumentos,
  validarDocumentosDuplos,
  viagemSchema,
  type UF,
  type ViagemForm,
} from "@/lib/viagens";
import { z } from "zod";
import { FUSOS_BRASIL, fusoDaOrigem, nomeFuso } from "@/lib/fusos";

type Props = {
  initial: ViagemForm;
  edicao?: boolean;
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

function Field({
  id,
  label,
  required,
  error,
  children,
  wide,
}: {
  id: string;
  label: string;
  required?: boolean;
  error?: string | undefined;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={wide ? "sm:col-span-2 lg:col-span-3" : undefined}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}{" "}
        {required && (
          <span className="text-destructive" aria-hidden>
            *
          </span>
        )}
      </label>
      {children}
      {error && (
        <p id={`${id}-err`} className="mt-1 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

const selectCls =
  "h-10 w-full rounded-md border border-input bg-card px-3 text-sm aria-[invalid=true]:border-destructive";

export function ViagemFormView({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
  readOnly = false,
  edicao = false,
  somenteCadastro = false,
  ocultarCpf = false,
  fusoBloqueado = false,
}: Props) {
  const qc = useQueryClient();
  const podeCadastrar = usePermissao("cadastrar");
  const [passo, setPasso] = useState(0);
  const passos = ["Motorista e veículo", "Identificação", "Documentação", "Rota"];
  const etapaCampo = (campo: string) =>
    ["motorista_nome", "motorista_cpf", "motorista_tipo", "placa_cavalo", "placa_carreta"].includes(
      campo,
    )
      ? 0
      : ["data", "tipo_mc", "mc", "base", "status_viagem", "fuso_horario", "prazo_dias"].includes(
            campo,
          )
        ? 1
        : ["awb", "mdf", "contrato", "ciot", "status_ciot", "documentos"].includes(campo)
          ? 2
          : 3;
  const admin = usePapel() === "admin";
  const [v, setV] = useState<ViagemForm>(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof ViagemForm, string>>>({});
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const set = <K extends keyof ViagemForm>(k: K, val: ViagemForm[K]) => {
    setV((p) => ({
      ...p,
      [k]: val,
      ...(["motorista_nome", "motorista_cpf", "motorista_tipo"].includes(k)
        ? { motorista_cadastro_id: null }
        : {}),
      ...(["placa_cavalo", "placa_carreta"].includes(k) ? { veiculo_cadastro_id: null } : {}),
    }));
    if (k === "mc" || k === "mdf") {
      setErrors((e) => ({ ...e, mc: "", mdf: "" }));
    } else if (errors[k]) {
      setErrors((e) => ({ ...e, [k]: "" }));
    }
  };
  const txt = (k: keyof ViagemForm, extra?: Partial<React.ComponentProps<typeof Input>>) => (
    <Input
      id={k}
      value={(v[k] as string) ?? ""}
      onChange={(e) => set(k, e.target.value as never)}
      aria-invalid={!!errors[k]}
      aria-describedby={errors[k] ? `${k}-err` : undefined}
      {...extra}
    />
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    if (passo < 3) {
      await avancar();
      return;
    }
    setSubmitError(null);
    const r = viagemSchema.safeParse(v);
    if (!r.success) {
      const errs: Partial<Record<keyof ViagemForm, string>> = {};
      for (const i of r.error.issues) errs[i.path[0] as keyof ViagemForm] ??= i.message;
      setErrors(errs);
      setPasso(etapaCampo(String(r.error.issues[0]?.path[0] ?? "via_uf")));
      document
        .getElementById(
          Object.keys(errs)[0] === "via_uf" ? "via-select" : (Object.keys(errs)[0] ?? ""),
        )
        ?.focus();
      return;
    }
    const documentos = validarDocumentosDuplos(r.data, initial);
    if (documentos) {
      setErrors({ [documentos.campo]: documentos.mensagem });
      setPasso(etapaCampo(documentos.campo));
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

  async function avancar() {
    const checked = viagemSchema.safeParse(v);
    const problemas = checked.success
      ? []
      : checked.error.issues.filter((i) => etapaCampo(String(i.path[0])) === passo);
    const errs: Partial<Record<keyof ViagemForm, string>> = {};
    for (const i of problemas) errs[i.path[0] as keyof ViagemForm] ??= i.message;
    if (passo === 0 && !edicao) {
      if (v.motorista_nome && !v.motorista_cadastro_id && !v.motorista_cpf)
        errs.motorista_cpf = "Informe o CPF para cadastrar o motorista.";
      if (v.motorista_cpf && !v.motorista_nome)
        errs.motorista_nome = "Informe o nome do motorista.";
      if (v.placa_carreta && !v.placa_cavalo)
        errs.placa_cavalo = "Informe o cavalo para cadastrar o conjunto.";
    }
    if (passo === 2) {
      const d = validarDocumentosDuplos(v, initial);
      if (d) {
        errs[d.campo] = d.mensagem;
        setPasso(etapaCampo(d.campo));
      }
    }
    if (Object.keys(errs).length) {
      setErrors(errs);
      return;
    }
    setErrors({});
    setSubmitError(null);
    setSaving(true);
    try {
      if (passo === 0 && !edicao && podeCadastrar) {
        const patch = await guardarParticipantes(v);
        setV((atual) => ({ ...atual, ...patch }));
        await qc.invalidateQueries({ queryKey: ["cadastros-base"] });
      }
      setPasso((p) => Math.min(3, p + 1));
    } catch (e) {
      setSubmitError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const fluvialRelevante = v.modal === "Aquaviário" || v.status_viagem === "Trecho-fluvial";

  return (
    <form onSubmit={submit} noValidate className="space-y-4 pb-24">
      <nav aria-label="Etapas do cadastro" className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {passos.map((nome, i) => (
          <button
            key={nome}
            type="button"
            disabled={saving || (!readOnly && i > passo)}
            aria-current={passo === i ? "step" : undefined}
            className="rounded-xl border bg-card p-3 text-left text-sm aria-[current=step]:border-primary aria-[current=step]:bg-primary/10"
            onClick={() => setPasso(i)}
          >
            <span className="mr-2 font-semibold">{i + 1}.</span>
            {nome}
          </button>
        ))}
      </nav>
      <p className="text-sm text-muted-foreground" role="status">
        Etapa {passo + 1} de 4 · {passos[passo]}
      </p>
      <fieldset disabled={readOnly || saving} className="min-w-0 space-y-4">
        <div hidden={passo !== 0}>
          {!readOnly && (
            <ParticipantesViagem
              edicao={edicao}
              busy={saving}
              onApply={(dados) => {
                setV((atual) => ({ ...atual, ...dados }));
                setErrors({});
              }}
            />
          )}
          <Section title="Veículo e motorista">
            <Field id="placa_cavalo" label="Placa do cavalo" error={errors.placa_cavalo}>
              {txt("placa_cavalo", {
                placeholder: "ABC-1234 ou ABC1D23",
                className: "font-mono uppercase",
                maxLength: 8,
              })}
            </Field>
            <Field id="placa_carreta" label="Placa da carreta" error={errors.placa_carreta}>
              {txt("placa_carreta", {
                placeholder: "ABC-1234 ou ABC1D23",
                className: "font-mono uppercase",
                maxLength: 8,
              })}
            </Field>
            <Field id="motorista_tipo" label="Tipo de motorista">
              <select
                id="motorista_tipo"
                className={selectCls}
                value={v.motorista_tipo}
                onChange={(e) => set("motorista_tipo", e.target.value as never)}
              >
                <option value="">—</option>
                {TIPOS_MOTORISTA.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
            <Field id="motorista_nome" label="Nome do motorista" error={errors.motorista_nome}>
              {txt("motorista_nome")}
            </Field>
            {!ocultarCpf && (
              <Field id="motorista_cpf" label="CPF do motorista" error={errors.motorista_cpf}>
                <Input
                  id="motorista_cpf"
                  inputMode="numeric"
                  placeholder="000.000.000-00"
                  className="font-mono"
                  value={v.motorista_cpf ?? ""}
                  onChange={(e) => set("motorista_cpf", formatCpf(e.target.value))}
                  aria-invalid={!!errors.motorista_cpf}
                  aria-describedby={errors.motorista_cpf ? "motorista_cpf-err" : undefined}
                />
              </Field>
            )}
          </Section>

          <p className="mt-3 text-xs text-muted-foreground">
            Motorista exige nome e CPF para cadastro próprio; o conjunto exige placa do cavalo.
            Esses dados podem ser selecionados nas próximas viagens. Identificação e documentos não
            são reutilizados.
          </p>
          {!readOnly && (
            <details className="mt-3">
              <summary className="cursor-pointer text-sm text-primary">
                Trazer dados de viagens anteriores
              </summary>
              <div className="mt-3">
                <ReutilizarCadastros
                  tipos={["motoristas", "veiculos"]}
                  permitirMotorista={!ocultarCpf}
                  onApply={(dados) =>
                    setV((atual) => ({
                      ...atual,
                      ...dados,
                      ...(dados.motorista_nome !== undefined
                        ? { motorista_cadastro_id: null }
                        : {}),
                      ...(dados.placa_cavalo !== undefined ? { veiculo_cadastro_id: null } : {}),
                    }))
                  }
                />
              </div>
            </details>
          )}
        </div>
        <div hidden={passo !== 1}>
          {" "}
          <Section title="Identificação">
            <Field id="data" label="Data da saída" required error={errors.data}>
              {txt("data", { type: "date" })}
              {!somenteCadastro && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Se a viagem já saiu, informe a data real e selecione Em viagem ou Trecho-fluvial.
                </p>
              )}
            </Field>
            <Field id="tipo_mc" label="Tipo MC" required error={errors.tipo_mc}>
              <select
                id="tipo_mc"
                className={selectCls}
                value={v.tipo_mc}
                onChange={(e) => set("tipo_mc", e.target.value as never)}
              >
                {TIPOS_MC.map((t) => (
                  <option key={t} value={t}>
                    {rotuloTipoMc(t)}
                  </option>
                ))}
              </select>
            </Field>
            {!somenteCadastro && (
              <Field
                id="status_viagem"
                label="Status de viagem"
                required
                error={errors.status_viagem}
              >
                <select
                  id="status_viagem"
                  className={selectCls}
                  value={v.status_viagem}
                  onChange={(e) => set("status_viagem", e.target.value as never)}
                >
                  {STATUS_VIAGEM.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </Field>
            )}
            <Field id="fuso_horario" label="Fuso horário da viagem">
              <select
                id="fuso_horario"
                className={selectCls}
                disabled={fusoBloqueado}
                value={v.fuso_horario ?? ""}
                onChange={(e) => set("fuso_horario", e.target.value as ViagemForm["fuso_horario"])}
              >
                <option value="">
                  Automático pela origem — {nomeFuso(fusoDaOrigem(v.via_uf))}
                </option>
                {FUSOS_BRASIL.map((fuso) => (
                  <option key={fuso.valor} value={fuso.valor}>
                    {fuso.nome}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-muted-foreground">
                O prazo vence no fim do dia deste fuso. Defina antes de iniciar.
              </p>
            </Field>
            {!somenteCadastro && (
              <Field
                id="prazo_dias"
                label="Prazo da viagem (dias corridos)"
                error={errors.prazo_dias}
              >
                <Input
                  id="prazo_dias"
                  type="number"
                  min={1}
                  max={730}
                  step={1}
                  value={v.prazo_dias ?? ""}
                  onChange={(e) =>
                    set("prazo_dias", e.target.value === "" ? null : Number(e.target.value))
                  }
                  aria-invalid={!!errors.prazo_dias}
                  aria-describedby="prazo-hint"
                />
                <p id="prazo-hint" className="mt-1 text-xs text-muted-foreground">
                  O início vale como dia 1. O prazo começa ao iniciar a viagem.
                </p>
              </Field>
            )}
            <Field id="mc" label="MC" required error={errors.mc}>
              {txt("mc", { placeholder: "Ex.: 12345/54321", className: "font-mono" })}
              {temDoisDocumentos(v.mc) && (
                <p className="mt-1 text-xs text-muted-foreground">2 MC identificados</p>
              )}
            </Field>
            <Field id="base" label="Base" error={errors.base}>
              <select
                id="base"
                className={selectCls}
                value={v.base ?? ""}
                onChange={(e) => set("base", e.target.value)}
                aria-invalid={!!errors.base}
                aria-describedby={errors.base ? "base-err" : undefined}
              >
                <option value="">Selecione a base</option>
                {initial.base && !BASES.includes(initial.base) && (
                  <option value={initial.base}>{initial.base}</option>
                )}
                {BASES.map((base) => (
                  <option key={base}>{base}</option>
                ))}
              </select>
            </Field>
          </Section>
        </div>
        <div hidden={passo !== 2}>
          {" "}
          <Section title="Documentação">
            <div className="space-y-3 sm:col-span-2">
              <Field id="awb" label="AWB / código de rastreio aéreo" error={errors.awb}>
                {txt("awb", { placeholder: "Prefixo e número do documento", className: "font-mono", maxLength: 50 })}
                <p className="mt-1 text-xs text-muted-foreground">Opcional. Copie como consta no documento, preservando os zeros à esquerda.</p>
              </Field>
              {(v.modal === "Aéreo" || !!v.awb) && <RastreioAereo compacto awb={v.awb} />}
            </div>
            <Field id="mdf" label="MDF" error={errors.mdf}>
              {txt("mdf", { placeholder: "Ex.: 12345/54321", className: "font-mono" })}
              {temDoisDocumentos(v.mdf) && (
                <p className="mt-1 text-xs text-muted-foreground">2 MDF identificados</p>
              )}
            </Field>

            <Field id="contrato" label="Contrato" error={errors.contrato}>
              {txt("contrato", { className: "font-mono" })}
            </Field>
            <Field id="ciot" label="CIOT" error={errors.ciot}>
              {txt("ciot", { className: "font-mono" })}
            </Field>
            <Field id="status_ciot" label="Status CIOT">
              <select
                id="status_ciot"
                className={selectCls}
                value={v.status_ciot}
                onChange={(e) => set("status_ciot", e.target.value as never)}
              >
                {STATUS_CIOT.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
          </Section>
          {admin && <PlanejamentoEditor value={v} onChange={setV} secao="documentos" />}
          {errors.documentos && (
            <p role="alert" className="text-sm text-destructive">
              {errors.documentos}
            </p>
          )}
        </div>
        <div hidden={passo !== 3}>
          {" "}
          {!readOnly && (
            <ReutilizarCadastros
              tipos={["balsas", "portos"]}
              permitirMotorista={false}
              onApply={(dados) => {
                setV((atual) => ({ ...atual, ...dados }));
                setErrors((atuais) => {
                  const proximos = { ...atuais };
                  for (const chave of Object.keys(dados) as (keyof ViagemForm)[])
                    delete proximos[chave];
                  return proximos;
                });
              }}
            />
          )}
          <section className="rounded-lg border bg-card p-4 sm:p-5">
            <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold uppercase tracking-wide text-primary">Rota</h2>
                <div className="mt-3"><AtalhoQualP compacto /></div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Clique nas UFs do mapa ou use as listas. O mapa representa UFs, sem cálculo de
                  rota.
                </p>
              </div>
              <div className="w-full sm:w-56">
                <label htmlFor="modal" className="mb-1 block text-sm font-medium">
                  Modal principal <span className="text-destructive">*</span>
                </label>
                <select
                  id="modal"
                  className={selectCls}
                  value={v.modal}
                  onChange={(e) => set("modal", e.target.value as never)}
                >
                  {MODAIS.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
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
          <Section
            title="Trecho fluvial"
            hint={
              fluvialRelevante
                ? "Preencha para a etapa aquaviária."
                : "Disponível também para viagens multimodais com modal principal rodoviário."
            }
          >
            <Field id="balsa_empurrador" label="Balsa / Empurrador" error={errors.balsa_empurrador}>
              {txt("balsa_empurrador")}
            </Field>
            <Field id="capitao_nome" label="Nome do capitão" error={errors.capitao_nome}>
              {txt("capitao_nome")}
            </Field>
            <Field id="porto" label="Porto" error={errors.porto}>
              {txt("porto")}
            </Field>
          </Section>
          {admin && <PlanejamentoEditor value={v} onChange={setV} secao="planejamento" />}
          {errors.planejamento || errors.etapas || errors.documentos ? (
            <p role="alert" className="text-sm text-destructive">
              {errors.planejamento || errors.etapas || errors.documentos}
            </p>
          ) : null}
        </div>
      </fieldset>
      {!readOnly && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-card/95 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
            <p role="alert" className="flex-1 text-sm text-destructive">
              {submitError ??
                (Object.values(errors).some(Boolean) ? "Revise os campos destacados." : "")}
            </p>
            <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
              Cancelar
            </Button>
            {passo > 0 && (
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => setPasso(passo - 1)}
              >
                Voltar
              </Button>
            )}
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="size-4 animate-spin" />}{" "}
              {passo < 3 ? "Próxima etapa" : submitLabel}
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}
