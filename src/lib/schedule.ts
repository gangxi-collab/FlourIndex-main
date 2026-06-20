// 수집 스케줄 — 설정 조회/저장 + 다음 실행 시각 계산 (모든 시각 KST, 헌법 제0조의2).
import { prisma } from "./db";

export interface ScheduleConfig {
  enabled: boolean;
  frequency: "daily" | "weekly" | "monthly";
  dayOfWeek: number; // 0=일 ~ 6=토
  dayOfMonth: number; // 1~28
  hour: number; // 0~23 (KST)
  minute: number; // 0~59
  lookbackMonths: number;
}

export const DEFAULT_SCHEDULE: ScheduleConfig = {
  enabled: false,
  frequency: "weekly",
  dayOfWeek: 5,
  dayOfMonth: 1,
  hour: 18,
  minute: 0,
  lookbackMonths: 24,
};

const WEEKDAY_KR = ["일", "월", "화", "수", "목", "금", "토"];
const TZ = "Asia/Seoul";

/** 단일 스케줄 행 조회 (없으면 기본값 생성) */
export async function getSchedule(): Promise<ScheduleConfig> {
  const row = await prisma.schedule.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1, ...DEFAULT_SCHEDULE },
  });
  return {
    enabled: row.enabled,
    frequency: row.frequency as ScheduleConfig["frequency"],
    dayOfWeek: row.dayOfWeek,
    dayOfMonth: row.dayOfMonth,
    hour: row.hour,
    minute: row.minute,
    lookbackMonths: row.lookbackMonths,
  };
}

/** 입력값 정규화·검증 후 저장 */
export async function saveSchedule(input: ScheduleConfig): Promise<ScheduleConfig> {
  const clamp = (n: number, lo: number, hi: number) =>
    Math.min(hi, Math.max(lo, Math.round(Number.isFinite(n) ? n : lo)));
  const data = {
    enabled: !!input.enabled,
    frequency: (["daily", "weekly", "monthly"].includes(input.frequency)
      ? input.frequency
      : "weekly") as string,
    dayOfWeek: clamp(input.dayOfWeek, 0, 6),
    dayOfMonth: clamp(input.dayOfMonth, 1, 28),
    hour: clamp(input.hour, 0, 23),
    minute: Math.min(50, Math.round(clamp(input.minute, 0, 59) / 10) * 10), // 10분 단위

    lookbackMonths: clamp(input.lookbackMonths, 1, 120),
  };
  await prisma.schedule.upsert({
    where: { id: 1 },
    update: data,
    create: { id: 1, ...data },
  });
  return { ...data, frequency: data.frequency as ScheduleConfig["frequency"] };
}

/** KST 달력 구성요소 추출 */
function kstParts(d: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: number;
} {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hour12: false,
  }).formatToParts(d);
  const g = (t: string) => f.find((x) => x.type === t)?.value ?? "";
  const wdMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    year: Number(g("year")),
    month: Number(g("month")),
    day: Number(g("day")),
    hour: Number(g("hour")) % 24,
    minute: Number(g("minute")),
    weekday: wdMap[g("weekday")] ?? 0,
  };
}

/** KST 벽시계(y,mo,d,H,M) → 실제 UTC 인스턴트 (KST = UTC+9) */
function kstInstant(y: number, mo: number, d: number, h: number, mi: number): Date {
  return new Date(Date.UTC(y, mo - 1, d, h - 9, mi, 0, 0));
}

/** 다음 실행 시각(Date). 비활성도 "다음 예정"을 계산해 표시에 사용한다. */
export function computeNextRun(s: ScheduleConfig, now: Date = new Date()): Date {
  const t = kstParts(now);
  // 오늘의 예정 시각부터 하루씩 전진하며 주기 조건과 미래 여부를 만족하는 첫 시각 반환
  const base = kstInstant(t.year, t.month, t.day, s.hour, s.minute);
  for (let i = 0; i < 400; i++) {
    const cand = new Date(base.getTime() + i * 86_400_000);
    const p = kstParts(cand);
    const matches =
      s.frequency === "daily" ||
      (s.frequency === "weekly" && p.weekday === s.dayOfWeek) ||
      (s.frequency === "monthly" && p.day === s.dayOfMonth);
    if (matches && cand.getTime() >= now.getTime()) return cand;
  }
  return base;
}

/** 사람이 읽는 주기 설명 */
export function describeSchedule(s: ScheduleConfig): string {
  const time = `${String(s.hour).padStart(2, "0")}:${String(s.minute).padStart(2, "0")}`;
  if (s.frequency === "daily") return `매일 ${time}`;
  if (s.frequency === "weekly") return `매주 ${WEEKDAY_KR[s.dayOfWeek]}요일 ${time}`;
  return `매월 ${s.dayOfMonth}일 ${time}`;
}

/** 외부 크론 등록용 cron 식 (KST 기준 — 크론 TZ=Asia/Seoul 권장) */
export function cronExpression(s: ScheduleConfig): string {
  const m = s.minute;
  const h = s.hour;
  if (s.frequency === "daily") return `${m} ${h} * * *`;
  if (s.frequency === "weekly") return `${m} ${h} * * ${s.dayOfWeek}`;
  return `${m} ${h} ${s.dayOfMonth} * *`;
}

/** Date → "M월 D일 (요일) HH:mm" (KST) */
export function formatKstLabel(d: Date): string {
  const p = kstParts(d);
  return `${p.month}월 ${p.day}일 (${WEEKDAY_KR[p.weekday]}) ${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}
