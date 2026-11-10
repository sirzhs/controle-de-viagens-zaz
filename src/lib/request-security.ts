export function isForeignRequest(request: Request) {
  const origin = request.headers.get("Origin");
  return (
    (origin !== null && origin !== new URL(request.url).origin) ||
    request.headers.get("Sec-Fetch-Site") === "cross-site"
  );
}

export async function readJson(request: Request, maxBytes: number) {
  if (
    request.headers.get("Content-Type")?.split(";")[0]?.trim().toLowerCase() !== "application/json"
  ) {
    return { ok: false, status: 415 } as const;
  }
  const reader = request.body?.getReader();
  if (!reader) return { ok: false, status: 400 } as const;

  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let body = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel().catch(() => {});
        return { ok: false, status: 413 } as const;
      }
      body += decoder.decode(value, { stream: true });
    }
    const data: unknown = JSON.parse(body + decoder.decode());
    return { ok: true, data } as const;
  } catch {
    return { ok: false, status: 400 } as const;
  } finally {
    reader.releaseLock();
  }
}
