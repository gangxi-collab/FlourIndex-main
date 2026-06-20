// HTTP 유틸 — 타임아웃·오류 표준화. fetch 를 주입 가능하게 하여 어댑터를 테스트 가능하게 한다 (헌법 제8조).
import { IngestError } from "./types";

/** 주입 가능한 fetch 시그니처 (기본: 전역 fetch) */
export type HttpFn = (url: string, init?: RequestInit) => Promise<Response>;

const DEFAULT_TIMEOUT = 20_000;

async function request(
  url: string,
  accept: string,
  timeoutMs: number,
  http: HttpFn,
): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await http(url, { signal: ctrl.signal, headers: { accept } });
    if (!res.ok) throw new IngestError(`HTTP ${res.status} ${res.statusText}`);
    return res;
  } catch (e) {
    if (e instanceof IngestError) throw e;
    const reason = e instanceof Error ? e.message : String(e);
    throw new IngestError(`요청 실패: ${reason}`);
  } finally {
    clearTimeout(timer);
  }
}

/** JSON 응답 파싱 */
export async function httpJson(
  url: string,
  timeoutMs: number = DEFAULT_TIMEOUT,
  http: HttpFn = fetch,
): Promise<unknown> {
  const res = await request(url, "application/json", timeoutMs, http);
  return res.json();
}

/** 텍스트(XML 등) 응답 */
export async function httpText(
  url: string,
  timeoutMs: number = DEFAULT_TIMEOUT,
  http: HttpFn = fetch,
): Promise<string> {
  const res = await request(url, "application/xml,text/xml,*/*", timeoutMs, http);
  return res.text();
}
