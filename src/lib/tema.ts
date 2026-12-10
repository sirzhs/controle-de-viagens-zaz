type Tema = "claro" | "escuro";
const chave = "zaz-tema";

export function temaSalvo(): Tema {
  try {
    return localStorage.getItem(chave) === "claro" ? "claro" : "escuro";
  } catch {
    return "escuro";
  }
}

export function aplicarTema(tema: Tema) {
  document.documentElement.classList.toggle("dark", tema === "escuro");
}

export function salvarTema(tema: Tema) {
  try {
    localStorage.setItem(chave, tema);
  } catch {
    // A sessão ainda pode alternar o tema sem armazenamento local.
  }
}
