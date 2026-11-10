import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Controle de Viagens" },
      { name: "description", content: "Painel interno para cadastro e acompanhamento de viagens, MC, MDF e trechos por UF." },
      { property: "og:title", content: "Controle de Viagens" },
      { property: "og:description", content: "Painel interno para cadastro e acompanhamento de viagens." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: () => {
    throw redirect({ to: "/viagens" });
  },
});
