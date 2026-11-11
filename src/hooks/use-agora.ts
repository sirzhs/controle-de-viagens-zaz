import { useEffect, useState } from "react";

export function useAgora() {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const refresh = () => setAgora(new Date());
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return agora;
}
