// src/config/env.ts
import { z } from "zod";
try {
  process.loadEnvFile();
} catch {
}
var envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4e3),
  MONGODB_URI: z.string().min(1).default("mongodb://localhost:27017/inventory?replicaSet=rs0&directConnection=true"),
  CORS_ORIGIN: z.string().default("http://localhost:5173").transform(
    (value) => value.split(",").map((origin) => origin.trim()).filter(Boolean)
  ),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  /** Secret for signing access tokens. Must be long and random in production. */
  JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET must be at least 32 characters").optional(),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(86400).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  /** Send the refresh cookie over HTTPS only. Defaults to true in production. */
  COOKIE_SECURE: z.stringbool().optional(),
  /**
   * `strict` works when the web app and API share a site (Vite proxy, nginx, one domain).
   * Use `none` (with HTTPS) only if they are deployed on different sites.
   */
  COOKIE_SAME_SITE: z.enum(["strict", "lax", "none"]).default("strict"),
  /** Google AI Studio key for the assistant. Without it the assistant is off; all else works. */
  GEMINI_API_KEY: z.string().trim().transform((v) => v || void 0).optional(),
  /** Google's alias for its current Flash model, so the default keeps working as models retire. */
  GEMINI_MODEL: z.string().trim().min(1).default("gemini-flash-latest")
});
var DEV_JWT_SECRET = "dev-only-insecure-jwt-secret-do-not-use-in-production";
var resolvedSchema = envSchema.refine((e) => e.COOKIE_SAME_SITE !== "none" || e.COOKIE_SECURE !== false, {
  message: "COOKIE_SAME_SITE=none requires COOKIE_SECURE=true (browsers reject it otherwise)",
  path: ["COOKIE_SAME_SITE"]
}).refine((e) => e.NODE_ENV !== "production" || e.JWT_ACCESS_SECRET !== void 0, {
  message: "JWT_ACCESS_SECRET is required in production (generate one with: openssl rand -hex 32)",
  path: ["JWT_ACCESS_SECRET"]
}).transform((e) => ({
  ...e,
  JWT_ACCESS_SECRET: e.JWT_ACCESS_SECRET ?? DEV_JWT_SECRET,
  COOKIE_SECURE: e.COOKIE_SECURE ?? e.NODE_ENV === "production"
}));
function loadEnv() {
  const parsed = resolvedSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error("Invalid environment configuration:\n" + z.prettifyError(parsed.error));
    process.exit(1);
  }
  return parsed.data;
}
var env = loadEnv();
var isProduction = env.NODE_ENV === "production";

// src/utils/logger.ts
import { pino } from "pino";
var logger = pino({
  level: env.LOG_LEVEL,
  ...env.NODE_ENV === "development" && {
    transport: {
      target: "pino-pretty",
      options: { colorize: true, translateTime: "SYS:HH:MM:ss" }
    }
  }
});

// ../../packages/shared/src/gst.ts
var GST_RATES = [0, 0.25, 3, 5, 18, 40];
function calculateGst(taxable, rate, interState) {
  if (!Number.isInteger(taxable) || taxable < 0) {
    throw new RangeError(`Taxable amount must be a non-negative integer of paise: ${taxable}`);
  }
  if (interState) {
    const igst = Math.round(taxable * rate / 100);
    return { taxable, cgst: 0, sgst: 0, igst, totalTax: igst, total: taxable + igst };
  }
  const half = Math.round(taxable * rate / 200);
  return {
    taxable,
    cgst: half,
    sgst: half,
    igst: 0,
    totalTax: half * 2,
    total: taxable + half * 2
  };
}
function taxableFromInclusive(inclusive, rate) {
  return Math.round(inclusive * 100 / (100 + rate));
}
var GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
var GSTIN_CHARSET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
function gstinCheckCharacter(first14) {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const value = GSTIN_CHARSET.indexOf(first14[i] ?? "");
    if (value < 0) throw new RangeError(`Invalid GSTIN character at position ${i + 1}`);
    const product = value * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + product % 36;
  }
  return GSTIN_CHARSET[(36 - sum % 36) % 36];
}
function isValidGstin(gstin2) {
  return GSTIN_PATTERN.test(gstin2) && gstinCheckCharacter(gstin2.slice(0, 14)) === gstin2[14];
}

// ../../packages/shared/src/money.ts
function rupeesToPaise(rupees) {
  if (!Number.isFinite(rupees)) throw new RangeError(`Invalid rupee amount: ${rupees}`);
  return Math.round(rupees * 100);
}
function paiseToRupees(paise4) {
  return paise4 / 100;
}
var inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});
function formatINR(paise4) {
  return inrFormatter.format(paiseToRupees(paise4));
}
var inrWholeFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0
});

// ../../packages/shared/src/schemas/users.ts
import { z as z3 } from "zod";

// ../../packages/shared/src/constants.ts
var ROLES = ["admin", "manager", "cashier"];
var PAYMENT_METHODS = ["cash", "card", "upi"];
var UNITS = ["pcs", "kg", "g", "litre", "ml", "box", "pack", "dozen", "metre"];
var FRACTIONAL_UNITS = ["kg", "g", "litre", "ml", "metre"];
function allowsFractions(unit) {
  return FRACTIONAL_UNITS.includes(unit);
}
var STOCK_MOVEMENT_TYPES = [
  "purchase",
  "sale",
  "sale_return",
  "purchase_return",
  "adjustment",
  "opening"
];
var ADJUSTMENT_REASONS = ["count", "damaged", "expired", "lost", "other"];
var REDUCING_REASONS = ["damaged", "expired", "lost"];
var PURCHASE_ORDER_STATUSES = [
  "draft",
  "ordered",
  "partially_received",
  "received",
  "closed",
  "cancelled"
];
var OPEN_PURCHASE_ORDER_STATUSES = [
  "ordered",
  "partially_received"
];
var PAYMENT_METHOD_LABELS = {
  cash: "Cash",
  upi: "UPI",
  card: "Card"
};
var SALE_STATUSES = ["completed", "partially_returned", "returned", "cancelled"];

// ../../packages/shared/src/schemas/auth.ts
import { z as z2 } from "zod";
var emailSchema = z2.string().trim().toLowerCase().pipe(z2.email("Enter a valid email address"));
function utf8Length(value) {
  let bytes = 0;
  for (const char of value) {
    const code = char.codePointAt(0);
    bytes += code < 128 ? 1 : code < 2048 ? 2 : code < 65536 ? 3 : 4;
  }
  return bytes;
}
var passwordSchema = z2.string().min(8, "Password must be at least 8 characters").refine((p) => utf8Length(p) <= 72, "Password is too long").refine(
  (p) => /[A-Za-z]/.test(p) && /[0-9]/.test(p),
  "Password must contain a letter and a number"
);
var loginSchema = z2.object({
  email: emailSchema,
  // No strength rules on login: just check what was typed.
  password: z2.string().min(1, "Enter your password").max(200)
});
var changePasswordSchema = z2.object({
  currentPassword: z2.string().min(1, "Enter your current password"),
  newPassword: passwordSchema
}).refine((v) => v.currentPassword !== v.newPassword, {
  message: "The new password must be different",
  path: ["newPassword"]
});

// ../../packages/shared/src/schemas/users.ts
var nameSchema = z3.string().trim().min(2, "Name must be at least 2 characters").max(100);
var createUserSchema = z3.object({
  name: nameSchema,
  email: emailSchema,
  role: z3.enum(ROLES),
  password: passwordSchema
});
var updateUserSchema = z3.object({
  name: nameSchema,
  role: z3.enum(ROLES),
  isActive: z3.boolean()
}).partial().refine((v) => Object.keys(v).length > 0, "Nothing to update");
var resetPasswordSchema = z3.object({ password: passwordSchema });

// ../../packages/shared/src/barcode.ts
function gtinCheckDigit(withoutCheck) {
  let sum = 0;
  for (let i = 0; i < withoutCheck.length; i++) {
    const digit = Number(withoutCheck[withoutCheck.length - 1 - i]);
    sum += digit * (i % 2 === 0 ? 3 : 1);
  }
  return (10 - sum % 10) % 10;
}
function isValidGtin(code) {
  if (!/^(\d{8}|\d{12,14})$/.test(code)) return false;
  return gtinCheckDigit(code.slice(0, -1)) === Number(code.at(-1));
}

// ../../packages/shared/src/dates.ts
var BUSINESS_TIME_ZONE = "Asia/Kolkata";
var partsFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: BUSINESS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});
function istDateParts(date) {
  const parts = Object.fromEntries(
    partsFormatter.formatToParts(date).map((part) => [part.type, part.value])
  );
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day) };
}
function istDateKey(date) {
  const { year, month, day } = istDateParts(date);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
function financialYear(date) {
  const { year, month } = istDateParts(date);
  const start = month >= 4 ? year : year - 1;
  return `${String(start % 100).padStart(2, "0")}-${String((start + 1) % 100).padStart(2, "0")}`;
}
var MAX_DOCUMENT_NUMBER_LENGTH = 16;
function formatDocumentNumber(prefix, date, sequence) {
  if (!/^[A-Z]{1,4}$/.test(prefix)) {
    throw new RangeError(`Prefix must be 1-4 capital letters: ${prefix}`);
  }
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw new RangeError(`Sequence must be a positive integer: ${sequence}`);
  }
  const value = `${prefix}/${financialYear(date)}/${String(sequence).padStart(5, "0")}`;
  if (value.length > MAX_DOCUMENT_NUMBER_LENGTH) {
    throw new RangeError(`Document number exceeds ${MAX_DOCUMENT_NUMBER_LENGTH} characters`);
  }
  return value;
}
var IST_OFFSET_MS = 330 * 6e4;
function istDayRange(dateKey5) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey5);
  if (!match) throw new RangeError(`Expected a date like 2026-10-16: ${dateKey5}`);
  const startMs = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) - IST_OFFSET_MS;
  return { start: new Date(startMs), end: new Date(startMs + 864e5) };
}

// ../../packages/shared/src/reports.ts
var DAY_MS = 864e5;
var toUtc = (dateKey5) => Date.parse(`${dateKey5}T00:00:00Z`);
var fromUtc = (ms) => new Date(ms).toISOString().slice(0, 10);
function addDays(dateKey5, days) {
  return fromUtc(toUtc(dateKey5) + days * DAY_MS);
}
function daysInPeriod(from, to) {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS) + 1;
}
function daysOf(from, to) {
  const count = daysInPeriod(from, to);
  return Array.from({ length: Math.max(0, count) }, (_, i) => addDays(from, i));
}
function previousPeriod(from, to) {
  const days = daysInPeriod(from, to);
  return { from: addDays(from, -days), to: addDays(from, -1) };
}
var REPORT_GROUPINGS = ["day", "week", "month"];
var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
var shortDate = (dateKey5) => {
  const [, m, d] = dateKey5.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}`;
};
function bucketOf(dateKey5, grouping) {
  if (grouping === "day") return dateKey5;
  if (grouping === "month") return dateKey5.slice(0, 7);
  const weekday2 = new Date(toUtc(dateKey5)).getUTCDay();
  return addDays(dateKey5, -((weekday2 + 6) % 7));
}
function bucketLabel(bucket, grouping) {
  if (grouping === "day") return shortDate(bucket);
  if (grouping === "week") return `Week of ${shortDate(bucket)}`;
  const [y, m] = bucket.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}
function presetPeriod(preset, now = /* @__PURE__ */ new Date()) {
  const today = istDateKey(now);
  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "last7":
      return { from: addDays(today, -6), to: today };
    case "last30":
      return { from: addDays(today, -29), to: today };
    case "thisMonth":
      return { from: `${today.slice(0, 8)}01`, to: today };
    case "lastMonth": {
      const end = addDays(`${today.slice(0, 8)}01`, -1);
      return { from: `${end.slice(0, 8)}01`, to: end };
    }
    case "thisFy": {
      const [y, m] = today.split("-").map(Number);
      return { from: `${m >= 4 ? y : y - 1}-04-01`, to: today };
    }
  }
}
function marginPercent(profit, taxable) {
  return taxable > 0 ? Math.round(profit / taxable * 1e3) / 10 : null;
}
var REPORT_KINDS = ["sales", "products", "gst", "stock"];
function gstSetOff(liability, credit) {
  const due = {
    cgst: Math.max(0, liability.cgst),
    sgst: Math.max(0, liability.sgst),
    igst: Math.max(0, liability.igst)
  };
  const left = {
    cgst: Math.max(0, credit.cgst),
    sgst: Math.max(0, credit.sgst),
    igst: Math.max(0, credit.igst)
  };
  const use = (from, against, cap = Infinity) => {
    const amount = Math.min(left[from], due[against], cap);
    left[from] -= amount;
    due[against] -= amount;
  };
  use("igst", "igst");
  const half = Math.floor(left.igst / 2);
  use("igst", "cgst", half);
  use("igst", "sgst");
  use("igst", "cgst");
  use("cgst", "cgst");
  use("cgst", "igst");
  use("sgst", "sgst");
  use("sgst", "igst");
  return { payable: due, carriedForward: left };
}

// ../../packages/shared/src/festivals.ts
var FESTIVAL_CALENDAR = [
  { name: "Dussehra", date: "2025-10-02", leadDays: 4 },
  { name: "Diwali", date: "2025-10-20", leadDays: 8 },
  { name: "Christmas", date: "2025-12-25", leadDays: 3 },
  { name: "Makar Sankranti", date: "2026-01-14", leadDays: 2 },
  { name: "Holi", date: "2026-03-04", leadDays: 3 },
  { name: "Eid al-Fitr", date: "2026-03-20", leadDays: 3 },
  { name: "Raksha Bandhan", date: "2026-08-28", leadDays: 2 },
  { name: "Ganesh Chaturthi", date: "2026-09-14", leadDays: 3 },
  { name: "Dussehra", date: "2026-10-20", leadDays: 9 },
  { name: "Diwali", date: "2026-11-08", leadDays: 8 },
  { name: "Christmas", date: "2026-12-25", leadDays: 3 },
  { name: "Makar Sankranti", date: "2027-01-14", leadDays: 2 },
  { name: "Eid al-Fitr", date: "2027-03-10", leadDays: 3 },
  { name: "Holi", date: "2027-03-22", leadDays: 3 },
  { name: "Raksha Bandhan", date: "2027-08-17", leadDays: 2 },
  { name: "Ganesh Chaturthi", date: "2027-09-04", leadDays: 3 },
  { name: "Dussehra", date: "2027-10-09", leadDays: 9 },
  { name: "Diwali", date: "2027-10-29", leadDays: 8 }
];
var daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 864e5);
function festivalOn(dateKey5, calendar = FESTIVAL_CALENDAR) {
  let best;
  for (const festival of calendar) {
    const before = daysBetween(dateKey5, festival.date);
    if (before < 0 || before > festival.leadDays) continue;
    const weight = 1 - before / (festival.leadDays + 1);
    if (!best || weight > best.weight) best = { festival, weight };
  }
  return best;
}

// ../../packages/shared/src/forecast.ts
var MIN_HOLT_WINTERS_DAYS = 28;
var SEASON = 7;
var INIT_DAYS = 2 * SEASON;
var ALPHAS = [0.02, 0.05, 0.1, 0.2, 0.3, 0.5, 0.7];
var BETAS = [0, 0.01, 0.05];
var GAMMAS = [0.02, 0.05, 0.1, 0.2, 0.3];
var TREND_DAMPING = 0.8;
var Z80 = 1.2816;
var weekday = (dateKey5) => (/* @__PURE__ */ new Date(`${dateKey5}T00:00:00Z`)).getUTCDay();
var mean = (values) => values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length;
var clamp = (value, min, max) => Math.min(max, Math.max(min, value));
function prepare(history, calendar) {
  const first = history.quantities.findIndex((q) => q > 0);
  if (first < 0) return void 0;
  const start = addDays(history.start, first);
  const y = history.quantities.slice(first);
  const days = y.map((_, i) => festivalOn(addDays(start, i), calendar));
  return {
    start,
    y,
    stockedOut: history.stockedOut.slice(first),
    weekday: y.map((_, i) => (weekday(start) + i) % SEASON),
    weight: days.map((d) => d?.weight ?? 0),
    festival: days.map((d) => d?.festival.name)
  };
}
function run(p, alpha, beta, gamma, phi) {
  const { y } = p;
  const firstWeek = mean(y.slice(0, SEASON));
  const secondWeek = mean(y.slice(SEASON, INIT_DAYS));
  let level = mean(y.slice(0, INIT_DAYS));
  let trend = (secondWeek - firstWeek) / SEASON;
  const season = Array.from({ length: SEASON }, () => 0);
  for (let i = 0; i < INIT_DAYS; i++) {
    const weekMean = i < SEASON ? firstWeek : secondWeek;
    season[p.weekday[i]] += (y[i] - weekMean) / 2;
  }
  const initDrift = mean(season);
  for (let i = 0; i < SEASON; i++) season[i] -= initDrift;
  let sse = 0;
  const errors = [];
  const festivals = [];
  for (let t = INIT_DAYS; t < y.length; t++) {
    const w = p.weekday[t];
    const forecast = Math.max(0, level + phi * trend + season[w]);
    if (p.weight[t] > 0) {
      if (!p.stockedOut[t]) {
        festivals.push({
          name: p.festival[t],
          weight: p.weight[t],
          actual: y[t],
          baseline: forecast
        });
      }
      level += phi * trend;
      trend *= phi;
      continue;
    }
    let observed = y[t];
    if (p.stockedOut[t]) observed = Math.max(observed, forecast);
    else {
      const error = observed - forecast;
      sse += error * error;
      errors.push(error);
    }
    const nextLevel = alpha * (observed - season[w]) + (1 - alpha) * (level + phi * trend);
    trend = beta * (nextLevel - level) + (1 - beta) * phi * trend;
    season[w] = gamma * (observed - nextLevel) + (1 - gamma) * season[w];
    level = nextLevel;
    const drift = mean(season);
    for (let i = 0; i < SEASON; i++) season[i] -= drift;
    level += drift;
  }
  return { sse, level, trend, season, errors, festivals };
}
function upliftOf(observations, prior, strength) {
  let numerator = 0;
  let denominator = 0;
  for (const o of observations) {
    const expected = o.baseline * (1 + (prior - 1) * o.weight);
    numerator += o.baseline * o.weight * (o.actual - expected);
    denominator += (o.baseline * o.weight) ** 2;
  }
  return clamp(prior + numerator / (denominator + strength), 0.5, 8);
}
function learnUplifts(observations) {
  const typical = mean(observations.map((o) => o.baseline)) || 1;
  const strength = (k) => k * typical * typical;
  const generalUplift = upliftOf(observations, 1, strength(3));
  const byName = /* @__PURE__ */ new Map();
  for (const o of observations) byName.set(o.name, [...byName.get(o.name) ?? [], o]);
  const festivalUplift = {};
  for (const [name, list] of byName) {
    festivalUplift[name] = round2(upliftOf(list, generalUplift, strength(3)));
  }
  return { festivalUplift, generalUplift: round2(generalUplift) };
}
var round2 = (value) => Math.round(value * 100) / 100;
var std = (values) => {
  if (values.length < 2) return 0;
  const m = mean(values);
  return Math.sqrt(values.reduce((a, v) => a + (v - m) ** 2, 0) / (values.length - 1));
};
function recentAverages(p, history) {
  const window = (fromEnd) => {
    const end = history.quantities.length - fromEnd;
    const values = [];
    for (let i = Math.max(0, end - 28); i < end; i++) {
      if (!history.stockedOut[i]) values.push(history.quantities[i]);
    }
    return round2(mean(values));
  };
  return p ? { last28: window(0), previous28: window(28) } : { last28: 0, previous28: 0 };
}
function fitDemandModel(history, calendar = FESTIVAL_CALENDAR) {
  const n = history.quantities.length;
  const lastDate = addDays(history.start, n - 1);
  let lastSale = -1;
  for (let i = n - 1; i >= 0; i--) {
    if (history.quantities[i] > 0) {
      lastSale = i;
      break;
    }
  }
  const p = prepare(history, calendar);
  const base = {
    alpha: 0,
    beta: 0,
    gamma: 0,
    trend: 0,
    season: Array.from({ length: SEASON }, () => 0),
    festivalUplift: {},
    generalUplift: 1,
    lastDate,
    historyDays: p?.y.length ?? 0,
    recent: recentAverages(p, history),
    daysSinceSale: lastSale < 0 ? null : n - 1 - lastSale
  };
  if (!p) return { ...base, method: "none", level: 0, sigma: 0 };
  if (p.y.length < MIN_HOLT_WINTERS_DAYS) {
    const usable = p.y.filter((_, i) => !p.stockedOut[i] && p.weight[i] === 0).slice(-14);
    const values = usable.length > 0 ? usable : p.y;
    return { ...base, method: "moving-average", level: mean(values), sigma: std(values) };
  }
  let best;
  for (const alpha of ALPHAS) {
    for (const beta of BETAS) {
      for (const gamma of GAMMAS) {
        const { sse } = run(p, alpha, beta, gamma, TREND_DAMPING);
        if (!best || sse < best.sse - 1e-9) best = { alpha, beta, gamma, sse };
      }
    }
  }
  const fit = run(p, best.alpha, best.beta, best.gamma, TREND_DAMPING);
  return {
    ...base,
    method: "holt-winters",
    alpha: best.alpha,
    beta: best.beta,
    gamma: best.gamma,
    level: fit.level,
    trend: fit.trend,
    season: fit.season,
    sigma: std(fit.errors),
    ...learnUplifts(fit.festivals)
  };
}
function forecastDemand(model15, days, calendar = FESTIVAL_CALENDAR) {
  return Array.from({ length: days }, (_, i) => {
    const h = i + 1;
    const date = addDays(model15.lastDate, h);
    if (model15.method === "none") return { date, expected: 0, low: 0, high: 0 };
    const phi = TREND_DAMPING;
    const damped = phi * (1 - phi ** h) / (1 - phi);
    const base = Math.max(0, model15.level + damped * model15.trend + model15.season[weekday(date)]);
    const fest = festivalOn(date, calendar);
    const lift = fest ? 1 + ((model15.festivalUplift[fest.festival.name] ?? model15.generalUplift) - 1) * fest.weight : 1;
    const expected = base * lift;
    const spread = Z80 * model15.sigma * Math.sqrt(1 + (h - 1) * model15.alpha * model15.alpha) * Math.max(lift, 1);
    return {
      date,
      expected: round2(expected),
      low: round2(Math.max(0, expected - spread)),
      high: round2(expected + spread),
      ...fest && { festival: fest.festival.name }
    };
  });
}
function backtest(history, holdoutDays = 28, calendar = FESTIVAL_CALENDAR) {
  const n = history.quantities.length;
  const cut = n - holdoutDays;
  if (cut < MIN_HOLT_WINTERS_DAYS) return void 0;
  const train = {
    start: history.start,
    quantities: history.quantities.slice(0, cut),
    stockedOut: history.stockedOut.slice(0, cut)
  };
  const model15 = fitDemandModel(train, calendar);
  if (model15.method !== "holt-winters") return void 0;
  const forecast = forecastDemand(model15, holdoutDays, calendar);
  const recent = train.quantities.slice(-28).filter((_, i) => !train.stockedOut.slice(-28)[i]);
  const baselineDaily = mean(recent);
  const errors = [];
  const baselineErrors = [];
  const totals = { actual: 0, forecast: 0, error: 0, baselineForecast: 0, baselineError: 0 };
  for (let week = 0; week + SEASON <= holdoutDays; week += SEASON) {
    const range = Array.from({ length: SEASON }, (_, i) => cut + week + i);
    if (range.some((i) => history.stockedOut[i])) continue;
    const actual = range.reduce((a, i) => a + history.quantities[i], 0);
    if (actual <= 0) continue;
    const predicted = range.reduce((a, i) => a + forecast[i - cut].expected, 0);
    const baseline = baselineDaily * SEASON;
    errors.push(Math.abs(predicted - actual) / actual);
    baselineErrors.push(Math.abs(baseline - actual) / actual);
    totals.actual += actual;
    totals.forecast += predicted;
    totals.error += Math.abs(predicted - actual);
    totals.baselineForecast += baseline;
    totals.baselineError += Math.abs(baseline - actual);
  }
  if (errors.length === 0) return void 0;
  return {
    mape: round2(mean(errors) * 100),
    baselineMape: round2(mean(baselineErrors) * 100),
    weeks: errors.length,
    totals
  };
}
var SERVICE_LEVEL_Z = 1.65;
var REVIEW_DAYS = 7;
var DEAD_STOCK_DAYS = 60;
var STOCKOUT_HORIZON = 120;
var WATCH_DAYS = 3;
var daysBetween2 = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 864e5);
var roundUp = (quantity3, pack) => quantity3 <= 0 ? 0 : Math.ceil(quantity3 / pack - 1e-9) * pack;
function adviseRestock(model15, inputs, calendar = FESTIVAL_CALENDAR) {
  const lead = Math.max(1, Math.round(inputs.leadTimeDays));
  const pack = Math.max(1, inputs.packSize);
  const forecast = forecastDemand(model15, STOCKOUT_HORIZON, calendar);
  const sum = (days) => forecast.slice(0, days).reduce((a, d) => a + d.expected, 0);
  const lasts = (quantity3) => {
    let left = quantity3;
    for (const [i, day] of forecast.entries()) {
      left -= day.expected;
      if (left < 0) return i;
    }
    return null;
  };
  const daysUntilStockout = lasts(inputs.stock);
  const leadTimeDemand = sum(lead);
  const safetyStock = SERVICE_LEVEL_Z * model15.sigma * Math.sqrt(lead);
  const reorderPoint = leadTimeDemand + safetyStock;
  const position = inputs.stock + inputs.onOrder;
  const dailyDemand = sum(SEASON) / SEASON;
  const cover = lead + REVIEW_DAYS;
  const festivalDay = forecast.slice(0, cover).find((d) => d.festival);
  const festivalInfo = festivalDay && calendar.find((f) => f.name === festivalDay.festival && f.date >= festivalDay.date);
  const uplift = festivalInfo ? model15.festivalUplift[festivalInfo.name] ?? model15.generalUplift : 1;
  const result = {
    dailyDemand: round2(dailyDemand),
    leadTimeDemand: round2(leadTimeDemand),
    safetyStock: round2(safetyStock),
    reorderPoint: round2(reorderPoint),
    daysUntilStockout,
    ...festivalInfo && uplift >= 1.2 && {
      festival: {
        name: festivalInfo.name,
        inDays: daysBetween2(addDays(model15.lastDate, 1), festivalInfo.date),
        uplift
      }
    }
  };
  if (model15.method === "none") {
    return { ...result, status: inputs.stock > 0 ? "dead" : "new", suggestedQuantity: 0 };
  }
  if (inputs.stock > 0 && (model15.daysSinceSale ?? 0) >= DEAD_STOCK_DAYS) {
    return { ...result, status: "dead", suggestedQuantity: 0 };
  }
  const floor = Math.max(reorderPoint, inputs.reorderLevel);
  const positionLasts = lasts(position);
  if (position <= floor + 1e-9 || positionLasts !== null && positionLasts <= lead) {
    const target = Math.max(sum(cover) + safetyStock, inputs.reorderLevel + sum(REVIEW_DAYS));
    const suggestedQuantity = Math.max(pack, roundUp(target - position, pack));
    return { ...result, status: "reorder", suggestedQuantity };
  }
  const shelfShort = inputs.stock <= floor + 1e-9 || daysUntilStockout !== null && daysUntilStockout <= lead;
  const status = inputs.onOrder > 0 && shelfShort ? "ordered" : position <= floor + WATCH_DAYS * dailyDemand ? "watch" : "ok";
  return { ...result, status, suggestedQuantity: 0 };
}
var formatCount = (value) => value >= 10 ? String(Math.round(value)) : String(Math.round(value * 10) / 10);
function restockReasons(model15, advice, inputs) {
  const unit = inputs.unit && inputs.unit !== "pcs" ? ` ${inputs.unit}` : "";
  const reasons = [];
  if (advice.status === "dead") {
    reasons.push(
      model15.daysSinceSale === null ? "Has never sold" : `No sale in ${model15.daysSinceSale} days, so it is not reordered`
    );
    return reasons;
  }
  let rate = `Sells about ${formatCount(advice.dailyDemand)}${unit} a day`;
  const { last28, previous28 } = model15.recent;
  if (previous28 > 0 && last28 > 0) {
    const change = Math.round((last28 - previous28) / previous28 * 100);
    if (Math.abs(change) >= 15) {
      rate += `, ${Math.abs(change)}% ${change > 0 ? "more" : "less"} than the month before`;
    }
  }
  reasons.push(rate);
  if (inputs.stock <= 0) reasons.push("Out of stock now");
  else if (advice.daysUntilStockout !== null) {
    const days = advice.daysUntilStockout;
    reasons.push(
      `${formatCount(inputs.stock)}${unit} left: ${days === 0 ? "runs out today" : `about ${days} day${days === 1 ? "" : "s"}`}`
    );
  }
  if (inputs.onOrder > 0) reasons.push(`${formatCount(inputs.onOrder)}${unit} already on order`);
  if (advice.festival) {
    const { name, inDays, uplift } = advice.festival;
    reasons.push(
      `${name} ${inDays <= 0 ? "is here" : `in ${inDays} day${inDays === 1 ? "" : "s"}`}: expected to lift sales ${uplift.toFixed(1)}\xD7`
    );
  }
  const lead = Math.round(inputs.leadTimeDays);
  reasons.push(`Supplier takes ${lead} day${lead === 1 ? "" : "s"}`);
  return reasons;
}

// ../../packages/shared/src/invoice.ts
function calculateLine(input, interState) {
  const { unitPrice, quantity: quantity3, gstRate: gstRate2, taxInclusive } = input;
  const discount = input.discount ?? 0;
  if (!Number.isInteger(unitPrice) || unitPrice < 0) {
    throw new RangeError(`Unit price must be a non-negative integer of paise: ${unitPrice}`);
  }
  if (!(quantity3 > 0) || !Number.isFinite(quantity3)) {
    throw new RangeError(`Quantity must be positive: ${quantity3}`);
  }
  const gross = Math.round(unitPrice * quantity3);
  if (!Number.isInteger(discount) || discount < 0 || discount > gross) {
    throw new RangeError(`Discount must be between 0 and the line amount: ${discount}`);
  }
  const net = gross - discount;
  if (!taxInclusive) {
    const gst = calculateGst(net, gstRate2, interState);
    return { gross, discount, ...gst };
  }
  const taxable = taxableFromInclusive(net, gstRate2);
  const totalTax = net - taxable;
  if (interState) {
    return { gross, discount, taxable, cgst: 0, sgst: 0, igst: totalTax, totalTax, total: net };
  }
  const cgst = Math.ceil(totalTax / 2);
  return {
    gross,
    discount,
    taxable,
    cgst,
    sgst: totalTax - cgst,
    igst: 0,
    totalTax,
    total: net
  };
}
function calculateInvoiceTotals(lines) {
  const sum = (key) => lines.reduce((acc, line) => acc + line[key], 0);
  const exact = sum("total");
  const grandTotal = Math.round(exact / 100) * 100;
  return {
    gross: sum("gross"),
    discount: sum("discount"),
    taxable: sum("taxable"),
    cgst: sum("cgst"),
    sgst: sum("sgst"),
    igst: sum("igst"),
    totalTax: sum("totalTax"),
    roundOff: grandTotal - exact,
    grandTotal
  };
}
var ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen"
];
var TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
function belowHundred(n) {
  if (n < 20) return ONES[n];
  const unit = n % 10;
  return TENS[Math.floor(n / 10)] + (unit ? `-${ONES[unit]}` : "");
}
function belowThousand(n) {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  return [hundreds ? `${ONES[hundreds]} Hundred` : "", rest ? belowHundred(rest) : ""].filter(Boolean).join(" ");
}
function numberInWords(value) {
  if (!Number.isInteger(value) || value < 0) throw new RangeError(`Invalid number: ${value}`);
  if (value === 0) return "Zero";
  const crore = Math.floor(value / 1e7);
  const lakh = Math.floor(value % 1e7 / 1e5);
  const thousand = Math.floor(value % 1e5 / 1e3);
  const rest = value % 1e3;
  return [
    crore ? `${numberInWords(crore)} Crore` : "",
    lakh ? `${belowHundred(lakh)} Lakh` : "",
    thousand ? `${belowHundred(thousand)} Thousand` : "",
    rest ? belowThousand(rest) : ""
  ].filter(Boolean).join(" ");
}
function amountInWords(paise4) {
  if (!Number.isInteger(paise4) || paise4 < 0) throw new RangeError(`Invalid amount: ${paise4}`);
  const rupees = Math.floor(paise4 / 100);
  const rest = paise4 % 100;
  return `Rupees ${numberInWords(rupees)}${rest ? ` and ${belowHundred(rest)} Paise` : ""} Only`;
}
function hsnSummary(lines) {
  const groups = /* @__PURE__ */ new Map();
  for (const line of lines) {
    const key = `${line.hsnCode}|${line.gstRate}`;
    const group = groups.get(key) ?? { ...line, taxable: 0, cgst: 0, sgst: 0, igst: 0 };
    group.taxable += line.taxable;
    group.cgst += line.cgst;
    group.sgst += line.sgst;
    group.igst += line.igst;
    groups.set(key, group);
  }
  return [...groups.values()].sort(
    (a, b) => a.hsnCode.localeCompare(b.hsnCode) || a.gstRate - b.gstRate
  );
}

// ../../packages/shared/src/permissions.ts
var PERMISSIONS = [
  "users:manage",
  "settings:manage",
  "audit:read",
  "products:read",
  "products:write",
  "inventory:read",
  "inventory:adjust",
  "purchases:read",
  "purchases:manage",
  "sales:create",
  "sales:read",
  "returns:create",
  "customers:read",
  "customers:write",
  "reports:read",
  "forecast:read",
  "assistant:use"
];
var MANAGER = PERMISSIONS.filter(
  (p) => !["users:manage", "settings:manage", "audit:read"].includes(p)
);
var CASHIER = [
  "products:read",
  "inventory:read",
  "sales:create",
  "sales:read",
  "returns:create",
  "customers:read",
  "customers:write"
];
var ROLE_PERMISSIONS = {
  admin: new Set(PERMISSIONS),
  manager: new Set(MANAGER),
  cashier: new Set(CASHIER)
};
function can(role, permission) {
  return role !== void 0 && ROLE_PERMISSIONS[role].has(permission);
}

// ../../packages/shared/src/pricing.ts
function stockStatus(stock, reorderLevel) {
  if (stock <= 0) return "out";
  if (stock <= reorderLevel) return "low";
  return "ok";
}

// ../../packages/shared/src/returns.ts
var round3 = (value) => Math.round(value * 1e3) / 1e3;
var KEYS = ["taxable", "cgst", "sgst", "igst"];
function returnableQuantity(line) {
  return Math.max(0, round3(line.quantity - line.returnedQuantity));
}
function returnLineAmounts(line, quantity3) {
  const remaining = returnableQuantity(line);
  if (!(quantity3 > 0) || quantity3 > remaining + 1e-9) {
    throw new RangeError(`Can return between 0 and ${remaining}`);
  }
  const all = quantity3 >= remaining - 1e-9;
  const share = (key) => {
    const left = line[key] - line.refunded[key];
    return all ? left : Math.round(left * quantity3 / remaining);
  };
  const [taxable, cgst, sgst, igst] = KEYS.map(share);
  return { taxable, cgst, sgst, igst, total: taxable + cgst + sgst + igst };
}
function calculateReturnTotals(lines, sale, completesSale) {
  const sum = (key) => lines.reduce((acc, l) => acc + l[key], 0);
  const exact = sum("total");
  const left = Math.max(0, sale.grandTotal - sale.refundedTotal);
  const totalRefund = completesSale ? left : Math.min(left, Math.round(exact / 100) * 100);
  const cgst = sum("cgst");
  const sgst = sum("sgst");
  const igst = sum("igst");
  return {
    taxable: sum("taxable"),
    cgst,
    sgst,
    igst,
    totalTax: cgst + sgst + igst,
    roundOff: totalRefund - exact,
    totalRefund
  };
}

// ../../packages/shared/src/schemas/assistant.ts
import { z as z4 } from "zod";
var assistantChatSchema = z4.object({
  messages: z4.array(
    z4.object({
      role: z4.enum(["user", "assistant"]),
      content: z4.string().trim().min(1, "Type a question").max(2e3, "Keep it under 2,000 characters")
    })
  ).min(1).max(20, "Start a new chat: at most 20 messages").refine((m) => m.at(-1)?.role === "user", "The last message must be the question")
});

// ../../packages/shared/src/schemas/catalog.ts
import { z as z5 } from "zod";

// ../../packages/shared/src/states.ts
var INDIAN_STATES = [
  { code: "01", name: "Jammu and Kashmir" },
  { code: "02", name: "Himachal Pradesh" },
  { code: "03", name: "Punjab" },
  { code: "04", name: "Chandigarh" },
  { code: "05", name: "Uttarakhand" },
  { code: "06", name: "Haryana" },
  { code: "07", name: "Delhi" },
  { code: "08", name: "Rajasthan" },
  { code: "09", name: "Uttar Pradesh" },
  { code: "10", name: "Bihar" },
  { code: "11", name: "Sikkim" },
  { code: "12", name: "Arunachal Pradesh" },
  { code: "13", name: "Nagaland" },
  { code: "14", name: "Manipur" },
  { code: "15", name: "Mizoram" },
  { code: "16", name: "Tripura" },
  { code: "17", name: "Meghalaya" },
  { code: "18", name: "Assam" },
  { code: "19", name: "West Bengal" },
  { code: "20", name: "Jharkhand" },
  { code: "21", name: "Odisha" },
  { code: "22", name: "Chhattisgarh" },
  { code: "23", name: "Madhya Pradesh" },
  { code: "24", name: "Gujarat" },
  { code: "26", name: "Dadra and Nagar Haveli and Daman and Diu" },
  { code: "27", name: "Maharashtra" },
  { code: "29", name: "Karnataka" },
  { code: "30", name: "Goa" },
  { code: "31", name: "Lakshadweep" },
  { code: "32", name: "Kerala" },
  { code: "33", name: "Tamil Nadu" },
  { code: "34", name: "Puducherry" },
  { code: "35", name: "Andaman and Nicobar Islands" },
  { code: "36", name: "Telangana" },
  { code: "37", name: "Andhra Pradesh" },
  { code: "38", name: "Ladakh" },
  { code: "97", name: "Other Territory" }
];
function getStateName(code) {
  return INDIAN_STATES.find((s) => s.code === code)?.name;
}

// ../../packages/shared/src/schemas/catalog.ts
var optionalText = (max) => z5.string().trim().max(max).transform((v) => v === "" ? void 0 : v).optional();
var paise = (label) => z5.number().int(`${label} must be a whole number of paise`).min(0, `${label} cannot be negative`);
var objectId = z5.string().regex(/^[a-f0-9]{24}$/i, "Invalid id");
var stateCodeSchema = z5.enum(
  INDIAN_STATES.map((s) => s.code),
  "Choose a state"
);
var gstinSchema = z5.string().trim().toUpperCase().refine(isValidGstin, "Enter a valid 15-character GSTIN");
var phoneSchema = z5.string().trim().regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number");
var pincodeSchema = z5.string().trim().regex(/^[1-9]\d{5}$/, "Enter a 6-digit PIN code");
var optional = (schema) => z5.preprocess(
  (v) => typeof v === "string" && v.trim() === "" ? void 0 : v,
  schema.optional()
);
var categoryInputSchema = z5.object({
  name: z5.string().trim().min(2, "Name must be at least 2 characters").max(60),
  description: optionalText(300),
  isActive: z5.boolean().optional()
});
var categoryUpdateSchema = categoryInputSchema.partial();
var supplierInputSchema = z5.object({
  name: z5.string().trim().min(2, "Name must be at least 2 characters").max(120),
  contactPerson: optionalText(100),
  phone: optional(phoneSchema),
  email: optional(z5.string().trim().toLowerCase().pipe(z5.email("Enter a valid email address"))),
  gstin: optional(gstinSchema),
  stateCode: stateCodeSchema,
  address: z5.object({
    line1: optionalText(120),
    line2: optionalText(120),
    city: optionalText(60),
    pincode: optional(pincodeSchema)
  }).optional(),
  leadTimeDays: z5.number().int().min(0, "Cannot be negative").max(90, "At most 90 days"),
  isActive: z5.boolean().optional()
}).refine((s) => !s.gstin || s.gstin.slice(0, 2) === s.stateCode, {
  message: "The GSTIN's first two digits must match the supplier's state",
  path: ["gstin"]
});
var productFields = {
  sku: z5.string().trim().toUpperCase().regex(/^[A-Z0-9-]{3,32}$/, "Use 3\u201332 letters, digits or dashes"),
  barcode: optional(
    z5.string().trim().refine(isValidGtin, "Not a valid EAN/UPC barcode (check the digits)")
  ),
  name: z5.string().trim().min(2, "Name must be at least 2 characters").max(120),
  description: optionalText(1e3),
  category: objectId,
  brand: optionalText(60),
  unit: z5.enum(UNITS),
  hsnCode: z5.string().trim().regex(/^(\d{4}|\d{6}|\d{8})$/, "HSN code must be 4, 6 or 8 digits"),
  gstRate: z5.union(
    GST_RATES.map((r) => z5.literal(r)),
    {
      error: "Choose a GST rate"
    }
  ),
  costPrice: paise("Cost price"),
  sellingPrice: paise("Selling price").min(1, "Selling price is required"),
  mrp: optional(paise("MRP")),
  taxInclusive: z5.boolean(),
  reorderLevel: z5.number().min(0, "Cannot be negative"),
  reorderQuantity: z5.number().min(0, "Cannot be negative"),
  /** Restock orders are rounded up to whole packs; 1 when it is ordered by the unit. */
  packSize: z5.number().int("Use a whole number").min(1, "At least 1").max(1e3).optional(),
  preferredSupplier: optional(objectId),
  imageUrl: optional(z5.url("Enter a full URL starting with https://")),
  isActive: z5.boolean().optional()
};
var mrpCheck = (p) => p.mrp === void 0 || p.sellingPrice === void 0 || !p.taxInclusive || p.sellingPrice <= p.mrp;
var mrpMessage = { message: "Selling price cannot be more than the MRP", path: ["sellingPrice"] };
var productCreateSchema = z5.object({
  ...productFields,
  /** Stock already on the shelf when the product is added; recorded in the stock ledger. */
  openingStock: z5.number().min(0, "Cannot be negative").default(0)
}).refine(mrpCheck, mrpMessage);
var productUpdateSchema = z5.strictObject(productFields, {
  error: (issue) => issue.code === "unrecognized_keys" ? `Cannot update ${issue.keys.join(", ")}. Stock only changes through a stock adjustment.` : void 0
}).partial().refine(mrpCheck, mrpMessage);
var PRODUCT_SORTS = [
  "name",
  "-name",
  "sku",
  "stock",
  "-stock",
  "sellingPrice",
  "-sellingPrice",
  "-updatedAt"
];
var productListQuerySchema = z5.object({
  search: z5.string().trim().max(100).optional(),
  category: objectId.optional(),
  supplier: objectId.optional(),
  stock: z5.enum(["ok", "low", "out"]).optional(),
  status: z5.enum(["active", "inactive", "all"]).default("active"),
  sort: z5.enum(PRODUCT_SORTS).default("name"),
  page: z5.coerce.number().int().min(1).default(1),
  pageSize: z5.coerce.number().int().min(1).max(100).default(20)
});

// ../../packages/shared/src/schemas/customers.ts
import { z as z6 } from "zod";
var optionalText2 = (max) => z6.string().trim().max(max).transform((v) => v === "" ? void 0 : v).optional();
var optional2 = (schema) => z6.preprocess(
  (v) => typeof v === "string" && v.trim() === "" ? void 0 : v,
  schema.optional()
);
var customerInputSchema = z6.object({
  name: z6.string().trim().min(2, "Name must be at least 2 characters").max(120),
  /** Used to find the customer at the till, so it must be unique. */
  phone: optional2(phoneSchema),
  email: optional2(z6.string().trim().toLowerCase().pipe(z6.email("Enter a valid email address"))),
  /** Business customers give a GSTIN so they can claim input tax credit. */
  gstin: optional2(gstinSchema),
  /** Place of supply. Leave out for a local customer: the shop's own state is used. */
  stateCode: optional2(stateCodeSchema),
  address: z6.object({
    line1: optionalText2(120),
    line2: optionalText2(120),
    city: optionalText2(60),
    pincode: optional2(pincodeSchema)
  }).optional(),
  isActive: z6.boolean().optional()
}).transform(
  (c) => c.gstin && !c.stateCode ? { ...c, stateCode: c.gstin.slice(0, 2) } : c
).refine((c) => !c.gstin || c.gstin.slice(0, 2) === c.stateCode, {
  message: "The GSTIN's first two digits must match the customer's state",
  path: ["gstin"]
});
var CUSTOMER_STATUS_FILTERS = ["active", "inactive", "all"];
var customerListQuerySchema = z6.object({
  /** Name, phone or GSTIN. */
  search: z6.string().trim().max(60).optional(),
  status: z6.enum(CUSTOMER_STATUS_FILTERS).default("active"),
  page: z6.coerce.number().int().min(1).default(1),
  pageSize: z6.coerce.number().int().min(1).max(100).default(20)
});

// ../../packages/shared/src/schemas/inventory.ts
import { z as z7 } from "zod";
var objectId2 = z7.string().regex(/^[a-f0-9]{24}$/i, "Invalid id");
var dateKey = z7.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-10-16");
var threeDecimals = (v) => Math.abs(v * 1e3 - Math.round(v * 1e3)) < 1e-6;
var adjustmentItemSchema = z7.object({
  product: objectId2,
  /** "set": the counted quantity on the shelf. "change": add (+) or remove (−) this much. */
  mode: z7.enum(["set", "change"]),
  quantity: z7.number("Enter a quantity").refine(Number.isFinite, "Enter a quantity").refine(threeDecimals, "At most 3 decimal places")
}).refine((i) => i.mode === "change" || i.quantity >= 0, {
  message: "A counted quantity cannot be negative",
  path: ["quantity"]
}).refine((i) => i.mode === "set" || i.quantity !== 0, {
  message: "Enter a change other than 0",
  path: ["quantity"]
});
var stockAdjustmentSchema = z7.object({
  reason: z7.enum(ADJUSTMENT_REASONS, "Choose a reason"),
  note: z7.string().trim().max(300).transform((v) => v === "" ? void 0 : v).optional(),
  items: z7.array(adjustmentItemSchema).min(1, "Add at least one product").max(200, "At most 200 products at once")
}).refine((a) => new Set(a.items.map((i) => i.product)).size === a.items.length, {
  message: "Each product can appear only once",
  path: ["items"]
}).refine((a) => a.reason !== "other" || a.note !== void 0, {
  message: 'Explain the adjustment when the reason is "Other"',
  path: ["note"]
}).refine(
  (a) => !REDUCING_REASONS.includes(a.reason) || a.items.every((i) => i.mode === "set" || i.quantity < 0),
  {
    message: "Damaged, expired or lost stock can only be removed",
    path: ["items"]
  }
);
var movementListQuerySchema = z7.object({
  product: objectId2.optional(),
  type: z7.enum(STOCK_MOVEMENT_TYPES).optional(),
  from: dateKey.optional(),
  to: dateKey.optional(),
  page: z7.coerce.number().int().min(1).default(1),
  pageSize: z7.coerce.number().int().min(1).max(100).default(25)
}).refine((q) => !q.from || !q.to || q.from <= q.to, {
  message: '"From" must be before "to"',
  path: ["from"]
});

// ../../packages/shared/src/schemas/purchasing.ts
import { z as z8 } from "zod";
var objectId3 = z8.string().regex(/^[a-f0-9]{24}$/i, "Invalid id");
var dateKey2 = z8.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-10-16");
var threeDecimals2 = (v) => Math.abs(v * 1e3 - Math.round(v * 1e3)) < 1e-6;
var optionalText3 = (max) => z8.string().trim().max(max).transform((v) => v === "" ? void 0 : v).optional();
var quantity = z8.number("Enter a quantity").positive("Quantity must be more than 0").refine(threeDecimals2, "At most 3 decimal places");
var purchaseOrderItemInputSchema = z8.object({
  product: objectId3,
  quantity,
  /** Cost per unit excluding GST, in paise. */
  unitCost: z8.number("Enter a cost").int("Whole paise only").min(0, "Cannot be negative")
});
var purchaseOrderInputSchema = z8.object({
  supplier: objectId3,
  items: z8.array(purchaseOrderItemInputSchema).min(1, "Add at least one product").max(200, "At most 200 lines"),
  /** Expected delivery date (IST). Defaults to today + the supplier's delivery time. */
  expectedAt: dateKey2.optional(),
  notes: optionalText3(500),
  /** true: place the order now; false: keep it as a draft to finish later. */
  place: z8.boolean().default(false)
}).refine((po) => new Set(po.items.map((i) => i.product)).size === po.items.length, {
  message: "Each product can appear only once",
  path: ["items"]
});
var receiveGoodsSchema = z8.object({
  items: z8.array(z8.object({ product: objectId3, quantity })).min(1, "Enter at least one received quantity").refine(
    (items) => new Set(items.map((i) => i.product)).size === items.length,
    "Each product can appear only once"
  ),
  supplierInvoiceNumber: optionalText3(40),
  note: optionalText3(300)
});
var cancelPurchaseOrderSchema = z8.object({
  reason: z8.string().trim().min(3, "Give a short reason").max(300)
});
var purchaseOrderListQuerySchema = z8.object({
  /** "open" = ordered or partly received. */
  status: z8.enum([...PURCHASE_ORDER_STATUSES, "open"]).optional(),
  supplier: objectId3.optional(),
  search: z8.string().trim().max(40).optional(),
  page: z8.coerce.number().int().min(1).default(1),
  pageSize: z8.coerce.number().int().min(1).max(100).default(20)
});

// ../../packages/shared/src/schemas/reports.ts
import { z as z9 } from "zod";
var objectId4 = z9.string().regex(/^[a-f0-9]{24}$/i, "Invalid id");
var dateKey3 = z9.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-10-16").refine((v) => {
  const ms = Date.parse(`${v}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().startsWith(v);
}, "Not a real date");
var MAX_REPORT_DAYS = 1100;
var period = {
  /** IST calendar days, inclusive. Leave out for the default period. */
  from: dateKey3.optional(),
  to: dateKey3.optional()
};
var checkPeriod = (schema) => schema.refine((q) => !q.from || !q.to || q.from <= q.to, {
  message: "The start date must be before the end date",
  path: ["to"]
}).refine((q) => !q.from || !q.to || daysInPeriod(q.from, q.to) <= MAX_REPORT_DAYS, {
  message: `Choose at most ${MAX_REPORT_DAYS} days`,
  path: ["from"]
});
var dashboardQuerySchema = checkPeriod(z9.object(period));
var STOCK_REPORT_FILTERS = ["all", "low", "out", "dead"];
var PRODUCT_REPORT_SORTS = ["sales", "profit", "quantity"];
var REPORT_FORMATS = ["json", "csv", "pdf"];
var reportQuerySchema = checkPeriod(
  z9.object({
    ...period,
    /** Sales report: one row per day, week or month. */
    groupBy: z9.enum(REPORT_GROUPINGS).default("day"),
    /** Products and stock reports. */
    category: objectId4.optional(),
    sort: z9.enum(PRODUCT_REPORT_SORTS).default("sales"),
    stock: z9.enum(STOCK_REPORT_FILTERS).default("all"),
    format: z9.enum(REPORT_FORMATS).default("json"),
    /** CSV holds one table: which section to export (the first by default). */
    section: z9.string().regex(/^[a-z-]{1,30}$/).optional()
  })
);

// ../../packages/shared/src/schemas/restock.ts
import { z as z10 } from "zod";
var objectId5 = z10.string().regex(/^[a-f0-9]{24}$/i, "Invalid id");
var threeDecimals3 = (v) => Math.abs(v * 1e3 - Math.round(v * 1e3)) < 1e-6;
var RESTOCK_PLAN_STATUSES = ["draft", "confirmed", "cancelled", "expired"];
var RESTOCK_PLAN_SOURCES = ["manual", "alert", "assistant"];
var RESTOCK_PLAN_TTL_HOURS = 24;
var restockPlanCreateSchema = z10.object({
  /** Only this supplier's products. */
  supplier: objectId5.optional(),
  /** Spend at most this much including GST, in paise; the most urgent items go first. */
  budget: z10.number("Enter an amount").int("Whole paise only").min(100, "Budget must be at least \u20B91").optional(),
  source: z10.enum(["manual", "alert"]).default("manual")
});
var restockPlanUpdateSchema = z10.object({
  /** The plan's lines after editing; products left out are removed. */
  items: z10.array(
    z10.object({
      product: objectId5,
      quantity: z10.number("Enter a quantity").positive("Quantity must be more than 0").max(1e5, "That is too many").refine(threeDecimals3, "At most 3 decimal places")
    })
  ).min(1, "Keep at least one item, or cancel the plan").max(200, "At most 200 items").refine(
    (items) => new Set(items.map((i) => i.product)).size === items.length,
    "Each product can appear only once"
  )
});
var restockPlanListQuerySchema = z10.object({
  status: z10.enum(RESTOCK_PLAN_STATUSES).optional(),
  page: z10.coerce.number().int().min(1).default(1),
  pageSize: z10.coerce.number().int().min(1).max(100).default(20)
});

// ../../packages/shared/src/schemas/sales.ts
import { z as z11 } from "zod";
var objectId6 = z11.string().regex(/^[a-f0-9]{24}$/i, "Invalid id");
var dateKey4 = z11.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-10-16");
var threeDecimals4 = (v) => Math.abs(v * 1e3 - Math.round(v * 1e3)) < 1e-6;
var paise2 = (label) => z11.number(`Enter ${label}`).int("Whole paise only").min(0, "Cannot be negative");
var optionalText4 = (max) => z11.string().trim().max(max).transform((v) => v === "" ? void 0 : v).optional();
var saleItemInputSchema = z11.object({
  product: objectId6,
  quantity: z11.number("Enter a quantity").positive("Quantity must be more than 0").refine(threeDecimals4, "At most 3 decimal places"),
  /** Discount on the whole line, in paise. */
  discount: paise2("a discount").default(0)
});
var paymentInputSchema = z11.object({
  method: z11.enum(PAYMENT_METHODS, "Choose cash, UPI or card"),
  amount: paise2("an amount").positive("Amount must be more than 0"),
  /** UPI transaction id or card approval code. */
  reference: optionalText4(60)
});
var saleInputSchema = z11.object({
  items: z11.array(saleItemInputSchema).min(1, "Add at least one product").max(200, "At most 200 lines"),
  /** Registered customer; leave out for a walk-in customer. */
  customer: objectId6.optional(),
  payments: z11.array(paymentInputSchema).min(1, "Add a payment").max(3, "At most three payments").refine(
    (p) => new Set(p.map((x) => x.method)).size === p.length,
    "Use each payment method once"
  ),
  notes: optionalText4(500),
  /**
   * Chosen by the till for each bill. Sending the same bill twice (a double click, or a retry
   * after a dropped connection) returns the first invoice instead of billing twice.
   */
  clientRef: z11.string().regex(/^[A-Za-z0-9-]{8,64}$/, "Invalid bill reference").optional()
}).refine((s) => new Set(s.items.map((i) => i.product)).size === s.items.length, {
  message: "Each product can appear only once",
  path: ["items"]
});
var saleListQuerySchema = z11.object({
  /** IST calendar days, inclusive. */
  from: dateKey4.optional(),
  to: dateKey4.optional(),
  /** Invoice number, customer name or phone. */
  search: z11.string().trim().max(60).optional(),
  method: z11.enum(PAYMENT_METHODS).optional(),
  cashier: objectId6.optional(),
  /** A customer's purchase history. */
  customer: objectId6.optional(),
  page: z11.coerce.number().int().min(1).default(1),
  pageSize: z11.coerce.number().int().min(1).max(100).default(20)
}).refine((q) => !q.from || !q.to || q.from <= q.to, {
  message: "The start date must be before the end date",
  path: ["to"]
});
var returnQuantity = z11.number("Enter a quantity").positive("Quantity must be more than 0").refine(threeDecimals4, "At most 3 decimal places");
var saleReturnItemInputSchema = z11.object({
  product: objectId6,
  quantity: returnQuantity,
  /** Goods in sellable condition go back on the shelf; damaged ones do not. */
  restock: z11.boolean().default(true)
});
var saleReturnInputSchema = z11.object({
  /** The original sale; a return is always against an invoice. */
  sale: objectId6,
  items: z11.array(saleReturnItemInputSchema).min(1, "Choose at least one item to return").max(200, "At most 200 lines").refine(
    (items) => new Set(items.map((i) => i.product)).size === items.length,
    "Each product can appear only once"
  ),
  refundMethod: z11.enum(PAYMENT_METHODS, "Choose how the money goes back"),
  /** UPI transaction id or card reversal reference. */
  refundReference: optionalText4(60),
  reason: z11.string().trim().min(3, "Give a short reason").max(300),
  /** Same idea as on a sale: sending the same return twice takes the goods back once. */
  clientRef: z11.string().regex(/^[A-Za-z0-9-]{8,64}$/, "Invalid return reference").optional()
});
var saleReturnListQuerySchema = z11.object({
  from: dateKey4.optional(),
  to: dateKey4.optional(),
  /** Return number, invoice number or customer name. */
  search: z11.string().trim().max(60).optional(),
  customer: objectId6.optional(),
  sale: objectId6.optional(),
  page: z11.coerce.number().int().min(1).default(1),
  pageSize: z11.coerce.number().int().min(1).max(100).default(20)
}).refine((q) => !q.from || !q.to || q.from <= q.to, {
  message: "The start date must be before the end date",
  path: ["to"]
});

// src/models/settings.ts
import { model, Schema } from "mongoose";

// src/models/common.ts
import mongoose from "mongoose";
mongoose.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform(_doc, ret) {
    const json = ret;
    delete json._id;
    delete json.passwordHash;
    return ret;
  }
});
var baseOptions = { timestamps: true, versionKey: false };
var paise3 = {
  type: Number,
  required: true,
  min: 0,
  validate: { validator: Number.isInteger, message: "{PATH} must be a whole number of paise" }
};
var signedPaise = {
  type: Number,
  required: true,
  validate: { validator: Number.isInteger, message: "{PATH} must be a whole number of paise" }
};
var quantity2 = {
  type: Number,
  required: true,
  min: [1e-3, "{PATH} must be positive"],
  validate: {
    validator: (value) => Math.abs(value * 1e3 - Math.round(value * 1e3)) < 1e-6,
    message: "{PATH} allows at most 3 decimal places"
  }
};
var gstRate = {
  type: Number,
  required: true,
  enum: { values: [...GST_RATES], message: "{VALUE} is not a valid GST rate" }
};
var stateCode = {
  type: String,
  enum: { values: INDIAN_STATES.map((s) => s.code), message: "{VALUE} is not a valid state code" }
};
var gstin = {
  type: String,
  uppercase: true,
  trim: true,
  validate: {
    validator: (value) => value == null || isValidGstin(value),
    message: "{VALUE} is not a valid GSTIN"
  }
};
var addressFields = {
  line1: { type: String, trim: true },
  line2: { type: String, trim: true },
  city: { type: String, trim: true },
  pincode: { type: String, trim: true, match: [/^[1-9][0-9]{5}$/, "Invalid PIN code"] }
};
var email = {
  type: String,
  trim: true,
  lowercase: true,
  match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Invalid email address"]
};
var phone = {
  type: String,
  trim: true,
  match: [/^[6-9][0-9]{9}$/, "Phone must be a 10-digit Indian mobile number"]
};
function gstinMatchesState(doc) {
  if (doc.gstin && doc.stateCode && doc.gstin.slice(0, 2) !== doc.stateCode) {
    doc.invalidate("gstin", "GSTIN state code does not match the selected state");
  }
}

// src/models/settings.ts
var settingsSchema = new Schema(
  {
    shopName: { type: String, required: true, trim: true },
    legalName: { type: String, trim: true },
    gstin: { ...gstin, required: true },
    /** The shop's state decides intra-state (CGST+SGST) vs inter-state (IGST) supply. */
    stateCode: { ...stateCode, required: true },
    address: addressFields,
    phone,
    email,
    invoicePrefix: { type: String, default: "INV", match: /^[A-Z]{1,4}$/ },
    purchaseOrderPrefix: { type: String, default: "PO", match: /^[A-Z]{1,4}$/ },
    returnPrefix: { type: String, default: "RET", match: /^[A-Z]{1,4}$/ },
    invoiceFooter: { type: String, trim: true, maxlength: 300 }
  },
  baseOptions
);
settingsSchema.pre("validate", function() {
  gstinMatchesState(this);
});
var SettingsModel = model("Settings", settingsSchema, "settings");

// src/models/user.ts
import { model as model2, Schema as Schema2 } from "mongoose";
var userSchema = new Schema2(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { ...email, required: true, unique: true },
    /** bcrypt hash; never returned by queries unless explicitly selected. */
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, required: true, default: "cashier" },
    isActive: { type: Boolean, default: true },
    lastLoginAt: Date
  },
  baseOptions
);
var UserModel = model2("User", userSchema);

// src/models/audit-log.ts
import { model as model3, Schema as Schema3 } from "mongoose";
var auditLogSchema = new Schema3(
  {
    user: { type: Schema3.Types.ObjectId, ref: "User" },
    action: { type: String, required: true },
    entity: { type: String, required: true },
    entityId: { type: Schema3.Types.ObjectId },
    /** Before/after values or other context. */
    details: { type: Schema3.Types.Mixed },
    ip: String
  },
  { ...baseOptions, timestamps: { createdAt: true, updatedAt: false } }
);
auditLogSchema.index({ entity: 1, entityId: 1, createdAt: -1 });
auditLogSchema.index({ createdAt: -1 });
var AuditLogModel = model3("AuditLog", auditLogSchema);

// src/models/category.ts
import { model as model4, Schema as Schema4 } from "mongoose";
var categorySchema = new Schema4(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 300 },
    isActive: { type: Boolean, default: true }
  },
  baseOptions
);
categorySchema.index({ name: 1 }, { unique: true, collation: { locale: "en", strength: 2 } });
var CategoryModel = model4("Category", categorySchema);

// src/models/counter.ts
import { model as model5, Schema as Schema5 } from "mongoose";
var counterSchema = new Schema5(
  {
    _id: { type: String, required: true },
    seq: { type: Number, required: true, default: 0 }
  },
  { versionKey: false }
);
var CounterModel = model5("Counter", counterSchema);
async function nextSequence(key, session) {
  const counter = await CounterModel.findOneAndUpdate(
    { _id: key },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after", session }
  ).lean();
  return counter.seq;
}

// src/models/customer.ts
import { model as model6, Schema as Schema6 } from "mongoose";
var customerSchema = new Schema6(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    phone,
    email,
    /** Business customers provide a GSTIN to claim input tax credit (B2B invoice). */
    gstin,
    /** Place of supply; defaults to the shop's state when not set. */
    stateCode,
    address: addressFields,
    isActive: { type: Boolean, default: true }
  },
  baseOptions
);
customerSchema.index(
  { phone: 1 },
  { unique: true, partialFilterExpression: { phone: { $type: "string" } } }
);
customerSchema.index({ name: "text", phone: "text" });
customerSchema.pre("validate", function() {
  gstinMatchesState(this);
});
var CustomerModel = model6("Customer", customerSchema);

// src/models/product.ts
import { model as model7, Schema as Schema7 } from "mongoose";
var productSchema = new Schema7(
  {
    sku: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      unique: true,
      match: [/^[A-Z0-9-]{3,32}$/, "SKU may contain only letters, digits and dashes (3-32)"]
    },
    /** EAN-13 / UPC / internal barcode. Optional but unique when present. */
    barcode: { type: String, trim: true, match: [/^[0-9]{8,14}$/, "Barcode must be 8-14 digits"] },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 1e3 },
    category: { type: Schema7.Types.ObjectId, ref: "Category", required: true },
    brand: { type: String, trim: true, maxlength: 60 },
    unit: { type: String, enum: UNITS, required: true, default: "pcs" },
    /** Harmonised System of Nomenclature code printed on GST invoices (4, 6 or 8 digits). */
    hsnCode: {
      type: String,
      required: true,
      match: [/^([0-9]{4}|[0-9]{6}|[0-9]{8})$/, "Invalid HSN code"]
    },
    gstRate,
    /** Purchase cost per unit, excluding GST (input tax is claimed back). */
    costPrice: paise3,
    /** Selling price per unit; includes GST when `taxInclusive` is true. */
    sellingPrice: paise3,
    /** Maximum retail price printed on the pack, if any. */
    mrp: { ...paise3, required: false },
    taxInclusive: { type: Boolean, default: true },
    /** Current stock on hand. Only changed together with a StockMovement. */
    stock: { type: Number, required: true, default: 0, min: [0, "Stock cannot go negative"] },
    /** Raise a low-stock alert when stock falls to or below this level. */
    reorderLevel: { type: Number, required: true, min: 0, default: 10 },
    /** Default quantity to order when restocking. */
    reorderQuantity: { type: Number, required: true, min: 0, default: 50 },
    /** The supplier sells it in packs (cartons, crates) of this many; restock orders round up to it. */
    packSize: {
      type: Number,
      required: true,
      min: [1, "Pack size must be at least 1"],
      default: 1,
      validate: { validator: Number.isInteger, message: "Pack size must be a whole number" }
    },
    preferredSupplier: { type: Schema7.Types.ObjectId, ref: "Supplier" },
    imageUrl: { type: String, trim: true },
    isActive: { type: Boolean, default: true }
  },
  baseOptions
);
productSchema.index(
  { barcode: 1 },
  { unique: true, partialFilterExpression: { barcode: { $type: "string" } } }
);
productSchema.index({ category: 1, isActive: 1 });
productSchema.index({ name: "text", brand: "text", sku: "text" });
productSchema.virtual("isLowStock").get(function() {
  return this.stock <= this.reorderLevel;
});
productSchema.pre("validate", function() {
  if (this.mrp != null && this.taxInclusive && this.sellingPrice > this.mrp) {
    this.invalidate("sellingPrice", "Selling price cannot exceed MRP");
  }
});
var ProductModel = model7("Product", productSchema);

// src/models/purchase-order.ts
import { model as model8, Schema as Schema8 } from "mongoose";
var purchaseOrderItemSchema = new Schema8(
  {
    product: { type: Schema8.Types.ObjectId, ref: "Product", required: true },
    name: { type: String, required: true },
    quantity: quantity2,
    receivedQuantity: { type: Number, required: true, default: 0, min: 0 },
    /** Cost per unit excluding GST. */
    unitCost: paise3,
    gstRate,
    taxable: paise3,
    cgst: paise3,
    sgst: paise3,
    igst: paise3,
    total: paise3
  },
  { _id: false }
);
var receiptSchema = new Schema8(
  {
    receivedAt: { type: Date, required: true },
    receivedBy: { type: Schema8.Types.ObjectId, ref: "User" },
    supplierInvoiceNumber: { type: String, trim: true },
    note: { type: String, trim: true, maxlength: 300 },
    items: [
      new Schema8(
        {
          product: { type: Schema8.Types.ObjectId, ref: "Product", required: true },
          quantity: quantity2
        },
        { _id: false }
      )
    ]
  },
  { _id: false }
);
var purchaseOrderSchema = new Schema8(
  {
    poNumber: { type: String, required: true, unique: true },
    supplier: { type: Schema8.Types.ObjectId, ref: "Supplier", required: true },
    status: { type: String, enum: PURCHASE_ORDER_STATUSES, required: true, default: "draft" },
    items: {
      type: [purchaseOrderItemSchema],
      validate: {
        validator: (items) => items.length > 0,
        message: "At least one item is required"
      }
    },
    interState: { type: Boolean, required: true },
    taxable: paise3,
    cgst: paise3,
    sgst: paise3,
    igst: paise3,
    total: paise3,
    orderedAt: Date,
    expectedAt: Date,
    /** When the last outstanding goods arrived. */
    receivedAt: Date,
    /** Supplier's bill number from the latest delivery. */
    supplierInvoiceNumber: { type: String, trim: true },
    receipts: { type: [receiptSchema], default: [] },
    cancelledAt: Date,
    cancelReason: { type: String, trim: true, maxlength: 300 },
    notes: { type: String, trim: true, maxlength: 500 },
    createdBy: { type: Schema8.Types.ObjectId, ref: "User" }
  },
  baseOptions
);
purchaseOrderSchema.index({ supplier: 1, orderedAt: -1 });
purchaseOrderSchema.index({ status: 1, expectedAt: 1 });
purchaseOrderSchema.index({ createdAt: -1 });
purchaseOrderSchema.index({ "items.product": 1 });
var PurchaseOrderModel = model8("PurchaseOrder", purchaseOrderSchema);

// src/models/restock-plan.ts
import { model as model9, Schema as Schema9 } from "mongoose";
var restockPlanItemSchema = new Schema9(
  {
    product: { type: Schema9.Types.ObjectId, ref: "Product", required: true },
    name: { type: String, required: true },
    sku: { type: String, required: true },
    unit: { type: String, enum: UNITS, required: true },
    supplier: { type: Schema9.Types.ObjectId, ref: "Supplier", required: true },
    stock: { type: Number, required: true, min: 0 },
    onOrder: { type: Number, required: true, min: 0 },
    dailyDemand: { type: Number, required: true, min: 0 },
    /** null: lasts more than 120 days. */
    daysUntilStockout: { type: Number, default: null },
    packSize: { type: Number, required: true, min: 1 },
    suggestedQuantity: { type: Number, required: true, min: 0 },
    /** What will be ordered; the owner can change it. */
    quantity: quantity2,
    /** Cost per unit excluding GST. */
    unitCost: paise3,
    gstRate,
    reasons: { type: [String], default: [] }
  },
  { _id: false }
);
var restockPlanSchema = new Schema9(
  {
    planNumber: { type: String, required: true, unique: true },
    status: { type: String, enum: RESTOCK_PLAN_STATUSES, required: true, default: "draft" },
    source: { type: String, enum: RESTOCK_PLAN_SOURCES, required: true, default: "manual" },
    /** Spending limit including GST, if one was given. */
    budget: { ...paise3, required: false },
    /** Only this supplier's products, if one was chosen. */
    supplier: { type: Schema9.Types.ObjectId, ref: "Supplier" },
    items: { type: [restockPlanItemSchema], default: [] },
    skipped: {
      type: [
        new Schema9(
          {
            product: { type: Schema9.Types.ObjectId, ref: "Product", required: true },
            name: { type: String, required: true },
            reason: { type: String, required: true }
          },
          { _id: false }
        )
      ],
      default: []
    },
    expiresAt: { type: Date, required: true },
    createdBy: { type: Schema9.Types.ObjectId, ref: "User" },
    confirmedAt: Date,
    confirmedBy: { type: Schema9.Types.ObjectId, ref: "User" },
    /** One per supplier, placed when the plan was confirmed. */
    purchaseOrders: [{ type: Schema9.Types.ObjectId, ref: "PurchaseOrder" }],
    cancelledAt: Date,
    expiredReason: { type: String, trim: true, maxlength: 300 }
  },
  baseOptions
);
restockPlanSchema.index({ status: 1, createdAt: -1 });
restockPlanSchema.index({ createdAt: -1 });
var RestockPlanModel = model9("RestockPlan", restockPlanSchema);

// src/models/sale.ts
import { model as model10, Schema as Schema10 } from "mongoose";
var refundedSchema = new Schema10(
  {
    taxable: { ...paise3, default: 0 },
    cgst: { ...paise3, default: 0 },
    sgst: { ...paise3, default: 0 },
    igst: { ...paise3, default: 0 }
  },
  { _id: false }
);
var saleItemSchema = new Schema10(
  {
    product: { type: Schema10.Types.ObjectId, ref: "Product", required: true },
    name: { type: String, required: true },
    sku: { type: String, required: true },
    hsnCode: { type: String, required: true },
    unit: { type: String, enum: UNITS, required: true },
    quantity: quantity2,
    unitPrice: paise3,
    taxInclusive: { type: Boolean, required: true },
    gstRate,
    discount: { ...paise3, default: 0 },
    taxable: paise3,
    cgst: paise3,
    sgst: paise3,
    igst: paise3,
    total: paise3,
    /** Cost per unit (excl. GST) at the time of sale, for profit reports. */
    unitCost: paise3,
    returnedQuantity: { type: Number, required: true, default: 0, min: 0 },
    /** Taxable value and GST refunded on returns so far, so later returns refund only the rest. */
    refunded: {
      type: refundedSchema,
      default: () => ({})
    }
  },
  { _id: false }
);
var paymentSchema = new Schema10(
  {
    method: { type: String, enum: PAYMENT_METHODS, required: true },
    amount: paise3,
    /** Card approval code / UPI transaction reference. */
    reference: { type: String, trim: true }
  },
  { _id: false }
);
var saleSchema = new Schema10(
  {
    invoiceNumber: { type: String, required: true, unique: true },
    customer: { type: Schema10.Types.ObjectId, ref: "Customer" },
    /** Buyer details as printed on the invoice. */
    customerSnapshot: {
      name: String,
      phone: String,
      gstin: String,
      stateCode: String
    },
    placeOfSupply: { ...stateCode, required: true },
    interState: { type: Boolean, required: true },
    items: {
      type: [saleItemSchema],
      validate: {
        validator: (items) => items.length > 0,
        message: "At least one item is required"
      }
    },
    gross: paise3,
    discount: paise3,
    taxable: paise3,
    cgst: paise3,
    sgst: paise3,
    igst: paise3,
    totalTax: paise3,
    roundOff: signedPaise,
    grandTotal: paise3,
    payments: {
      type: [paymentSchema],
      validate: {
        validator: (p) => p.length > 0,
        message: "At least one payment is required"
      }
    },
    /** Paid back on returns so far; never more than the grand total. */
    refundedTotal: { ...paise3, default: 0 },
    status: { type: String, enum: SALE_STATUSES, required: true, default: "completed" },
    cashier: { type: Schema10.Types.ObjectId, ref: "User", required: true },
    soldAt: { type: Date, required: true, default: Date.now },
    notes: { type: String, trim: true, maxlength: 500 },
    /** The till's own reference for this bill, so a resent request cannot bill twice. */
    clientRef: { type: String, trim: true }
  },
  baseOptions
);
saleSchema.index({ soldAt: -1 });
saleSchema.index({ customer: 1, soldAt: -1 });
saleSchema.index({ "items.product": 1, soldAt: 1 });
saleSchema.index(
  { clientRef: 1 },
  { unique: true, partialFilterExpression: { clientRef: { $type: "string" } } }
);
saleSchema.pre("validate", function() {
  const paid = this.payments.reduce((sum, p) => sum + p.amount, 0);
  if (paid !== this.grandTotal) {
    this.invalidate(
      "payments",
      `Payments (${paid}) must equal the grand total (${this.grandTotal})`
    );
  }
});
var SaleModel = model10("Sale", saleSchema);

// src/models/sale-return.ts
import { model as model11, Schema as Schema11 } from "mongoose";
var returnItemSchema = new Schema11(
  {
    product: { type: Schema11.Types.ObjectId, ref: "Product", required: true },
    name: { type: String, required: true },
    sku: { type: String, required: true },
    hsnCode: { type: String, required: true },
    unit: { type: String, enum: UNITS, required: true },
    gstRate,
    quantity: quantity2,
    /** Cost per unit (excl. GST) from the sale, for the stock ledger and profit reports. */
    unitCost: paise3,
    taxable: paise3,
    cgst: paise3,
    sgst: paise3,
    igst: paise3,
    /** Amount refunded for this line (taxable + tax). */
    total: paise3,
    /** Returned goods in sellable condition go back to stock. */
    restock: { type: Boolean, default: true }
  },
  { _id: false }
);
var saleReturnSchema = new Schema11(
  {
    returnNumber: { type: String, required: true, unique: true },
    sale: { type: Schema11.Types.ObjectId, ref: "Sale", required: true },
    invoiceNumber: { type: String, required: true },
    customer: { type: Schema11.Types.ObjectId, ref: "Customer" },
    /** Buyer as on the invoice, so the credit note matches it. */
    customerName: { type: String, trim: true },
    placeOfSupply: { ...stateCode, required: true },
    interState: { type: Boolean, required: true },
    items: {
      type: [returnItemSchema],
      validate: {
        validator: (items) => items.length > 0,
        message: "At least one item is required"
      }
    },
    taxable: paise3,
    cgst: paise3,
    sgst: paise3,
    igst: paise3,
    totalTax: paise3,
    /** Adjustment to reach a whole rupee. */
    roundOff: { ...signedPaise, default: 0 },
    totalRefund: paise3,
    refundMethod: { type: String, enum: PAYMENT_METHODS, required: true },
    /** UPI transaction id or card reversal reference. */
    refundReference: { type: String, trim: true },
    reason: { type: String, required: true, trim: true, maxlength: 300 },
    processedBy: { type: Schema11.Types.ObjectId, ref: "User", required: true },
    returnedAt: { type: Date, required: true, default: Date.now },
    /** The till's own reference, so a resent request cannot refund twice. */
    clientRef: { type: String, trim: true }
  },
  baseOptions
);
saleReturnSchema.index({ sale: 1 });
saleReturnSchema.index({ returnedAt: -1 });
saleReturnSchema.index({ customer: 1, returnedAt: -1 });
saleReturnSchema.index(
  { clientRef: 1 },
  { unique: true, partialFilterExpression: { clientRef: { $type: "string" } } }
);
var SaleReturnModel = model11("SaleReturn", saleReturnSchema);

// src/models/session.ts
import { model as model12, Schema as Schema12 } from "mongoose";
var sessionSchema = new Schema12(
  {
    user: { type: Schema12.Types.ObjectId, ref: "User", required: true },
    tokenHash: { type: String, required: true, unique: true },
    family: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    revokedAt: Date,
    revokedReason: {
      type: String,
      enum: ["rotated", "logout", "reuse", "password_change", "admin"]
    },
    userAgent: { type: String, maxlength: 300 },
    ip: String
  },
  baseOptions
);
sessionSchema.index({ family: 1 });
sessionSchema.index({ user: 1, revokedAt: 1 });
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
var SessionModel = model12("Session", sessionSchema);

// src/models/stock-movement.ts
import { model as model13, Schema as Schema13 } from "mongoose";
var stockMovementSchema = new Schema13(
  {
    product: { type: Schema13.Types.ObjectId, ref: "Product", required: true },
    type: { type: String, enum: STOCK_MOVEMENT_TYPES, required: true },
    /** Signed change: positive adds stock, negative removes it. */
    quantity: {
      type: Number,
      required: true,
      validate: { validator: (v) => v !== 0, message: "Quantity cannot be zero" }
    },
    /** Stock on hand right after this movement. */
    balanceAfter: { type: Number, required: true, min: 0 },
    /** Cost per unit at the time (paise, excl. GST), for stock valuation. */
    unitCost: { type: Number, min: 0 },
    /** The document that caused the movement, if any. */
    refModel: { type: String, enum: ["Sale", "PurchaseOrder", "SaleReturn"] },
    refId: { type: Schema13.Types.ObjectId, refPath: "refModel" },
    /** Why stock was adjusted by hand (adjustments only). */
    reason: { type: String, enum: ADJUSTMENT_REASONS },
    note: { type: String, trim: true, maxlength: 300 },
    createdBy: { type: Schema13.Types.ObjectId, ref: "User" },
    /** Business time of the movement (may differ from createdAt for back-dated entries). */
    occurredAt: { type: Date, required: true, default: Date.now }
  },
  baseOptions
);
stockMovementSchema.index({ product: 1, occurredAt: -1 });
stockMovementSchema.index({ type: 1, occurredAt: -1 });
stockMovementSchema.index({ refModel: 1, refId: 1 });
stockMovementSchema.index({ occurredAt: -1 });
stockMovementSchema.pre("validate", function() {
  if (this.type === "adjustment" && !this.reason) {
    this.invalidate("reason", "A reason is required for stock adjustments");
  }
  if (this.reason === "other" && !this.note) {
    this.invalidate("note", 'Explain the adjustment when the reason is "Other"');
  }
});
var StockMovementModel = model13("StockMovement", stockMovementSchema);

// src/models/supplier.ts
import { model as model14, Schema as Schema14 } from "mongoose";
var supplierSchema = new Schema14(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    contactPerson: { type: String, trim: true },
    phone,
    email,
    gstin,
    stateCode: { ...stateCode, required: true },
    address: addressFields,
    /** Typical days between ordering and receiving goods; used by restock forecasting. */
    leadTimeDays: { type: Number, required: true, min: 0, max: 90, default: 7 },
    isActive: { type: Boolean, default: true }
  },
  baseOptions
);
supplierSchema.index({ name: 1 }, { unique: true, collation: { locale: "en", strength: 2 } });
supplierSchema.pre("validate", function() {
  gstinMatchesState(this);
});
var SupplierModel = model14("Supplier", supplierSchema);

// src/db/connect.ts
import mongoose2 from "mongoose";
var closing = false;
async function connectDatabase(uri = env.MONGODB_URI) {
  closing = false;
  mongoose2.set("strictQuery", true);
  mongoose2.connection.on("disconnected", () => {
    if (!closing) logger.warn("MongoDB disconnected");
  });
  mongoose2.connection.on("reconnected", () => logger.info("MongoDB reconnected"));
  const connection = await mongoose2.connect(uri, { serverSelectionTimeoutMS: 1e4 });
  logger.info({ host: connection.connection.host }, "MongoDB connected");
  return connection;
}
async function disconnectDatabase() {
  closing = true;
  await mongoose2.disconnect();
}
function databaseStatus() {
  return mongoose2.STATES[mongoose2.connection.readyState] ?? "unknown";
}

// src/utils/password.ts
import bcrypt from "bcryptjs";
var ROUNDS = env.NODE_ENV === "test" ? 4 : 12;
function hashPassword(password) {
  return bcrypt.hash(password, ROUNDS);
}
function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}

export {
  env,
  isProduction,
  logger,
  ROLES,
  allowsFractions,
  REDUCING_REASONS,
  OPEN_PURCHASE_ORDER_STATUSES,
  PAYMENT_METHOD_LABELS,
  BUSINESS_TIME_ZONE,
  istDateParts,
  istDateKey,
  financialYear,
  formatDocumentNumber,
  istDayRange,
  addDays,
  daysOf,
  previousPeriod,
  bucketOf,
  bucketLabel,
  presetPeriod,
  marginPercent,
  REPORT_KINDS,
  gstSetOff,
  FESTIVAL_CALENDAR,
  fitDemandModel,
  forecastDemand,
  backtest,
  adviseRestock,
  restockReasons,
  calculateGst,
  taxableFromInclusive,
  gstinCheckCharacter,
  isValidGstin,
  calculateLine,
  calculateInvoiceTotals,
  amountInWords,
  hsnSummary,
  rupeesToPaise,
  formatINR,
  can,
  stockStatus,
  returnableQuantity,
  returnLineAmounts,
  calculateReturnTotals,
  assistantChatSchema,
  loginSchema,
  changePasswordSchema,
  getStateName,
  categoryInputSchema,
  categoryUpdateSchema,
  supplierInputSchema,
  productCreateSchema,
  productUpdateSchema,
  productListQuerySchema,
  customerInputSchema,
  customerListQuerySchema,
  stockAdjustmentSchema,
  movementListQuerySchema,
  purchaseOrderInputSchema,
  receiveGoodsSchema,
  cancelPurchaseOrderSchema,
  purchaseOrderListQuerySchema,
  dashboardQuerySchema,
  reportQuerySchema,
  RESTOCK_PLAN_TTL_HOURS,
  restockPlanCreateSchema,
  restockPlanUpdateSchema,
  restockPlanListQuerySchema,
  saleInputSchema,
  saleListQuerySchema,
  saleReturnInputSchema,
  saleReturnListQuerySchema,
  createUserSchema,
  updateUserSchema,
  resetPasswordSchema,
  AuditLogModel,
  CategoryModel,
  CounterModel,
  nextSequence,
  CustomerModel,
  ProductModel,
  PurchaseOrderModel,
  RestockPlanModel,
  SaleModel,
  SaleReturnModel,
  SessionModel,
  SettingsModel,
  StockMovementModel,
  SupplierModel,
  UserModel,
  hashPassword,
  verifyPassword,
  connectDatabase,
  disconnectDatabase,
  databaseStatus
};
//# sourceMappingURL=chunk-ZBLRYGIF.js.map