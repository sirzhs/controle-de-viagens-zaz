import { RouterProvider } from "@tanstack/react-router";
import { createRoot } from "react-dom/client";
import { aplicarTema, temaSalvo } from "./lib/tema";
import { getRouter } from "./router";
import "./styles.css";

aplicarTema(temaSalvo());

const router = getRouter();

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

createRoot(document.getElementById("root")!).render(<RouterProvider router={router} />);
