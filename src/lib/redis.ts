// Updated: 2026-12-10

interface RedisConfig {
  url: string;
  token: string;
}

export interface TrustMeshRedisClient {
  get: <T = string>(key: string) => Promise<T | null>;
  set: (key: string, value: string, exSeconds?: number) => Promise<void>;
  del: (key: string) => Promise<void>;
  getJson: <T = unknown>(key: string) => Promise<T | null>;
  setJson: <T = unknown>(key: string, value: T, exSeconds?: number) => Promise<void>;
  hget: <T = unknown>(key: string, field: string) => Promise<T | null>;
  hset: (key: string, field: string, value: unknown) => Promise<void>;
  hgetall: <T = Record<string, unknown>>(key: string) => Promise<T>;
  hdel: (key: string, field: string) => Promise<void>;
  lpush: (key: string, ...values: unknown[]) => Promise<number>;
  rpush: (key: string, ...values: unknown[]) => Promise<number>;
  lrange: <T = unknown>(key: string, start: number, stop: number) => Promise<T[]>;
  zadd: (key: string, score: number, member: string) => Promise<void>;
  zrange: (key: string, start: number, stop: number) => Promise<string[]>;
  incr: (key: string) => Promise<number>;
}

function getRedisConfig(): RedisConfig {
  const url = (
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");

  const token = (
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    ""
  ).trim();

  if (!url || !token) {
    throw new Error(
      "Missing Upstash Redis REST configuration (UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN)."
    );
  }

  return { url, token };
}

async function execRedisCommand(command: unknown[]): Promise<unknown> {
  const { url, token } = getRedisConfig();

  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Upstash Redis REST error (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as {
    result?: unknown;
    error?: string;
  };

  if (data?.error) {
    throw new Error(`Upstash Redis command error: ${data.error}`);
  }

  return data?.result;
}

function parseMaybeJson<T>(raw: unknown): T | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return raw as unknown as T;
    }
  }
  return raw as T;
}

function serializeListItem(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}

export async function redisGet<T = string>(key: string): Promise<T | null> {
  const result = await execRedisCommand(["GET", key]);
  if (result === null || result === undefined) return null;
  if (typeof result === "string") {
    try {
      return JSON.parse(result) as T;
    } catch {
      return result as unknown as T;
    }
  }
  return result as T;
}

export async function redisSet(
  key: string,
  value: string,
  exSeconds?: number
): Promise<void> {
  if (typeof exSeconds === "number" && exSeconds > 0) {
    await execRedisCommand(["SET", key, value, "EX", Math.floor(exSeconds)]);
  } else {
    await execRedisCommand(["SET", key, value]);
  }
}

export async function redisDel(key: string): Promise<void> {
  await execRedisCommand(["DEL", key]);
}

export async function redisGetJson<T = unknown>(key: string): Promise<T | null> {
  const raw = await execRedisCommand(["GET", key]);
  if (raw === null || raw === undefined) return null;
  const str = typeof raw === "string" ? raw : JSON.stringify(raw);
  try {
    return JSON.parse(str) as T;
  } catch {
    return str as unknown as T;
  }
}

export async function redisSetJson<T = unknown>(
  key: string,
  value: T,
  exSeconds?: number
): Promise<void> {
  const serialized = JSON.stringify(value);
  await redisSet(key, serialized, exSeconds);
}

export async function redisHGet<T = unknown>(
  key: string,
  field: string
): Promise<T | null> {
  const result = await execRedisCommand(["HGET", key, field]);
  return parseMaybeJson<T>(result);
}

export async function redisHSet(
  key: string,
  field: string,
  value: unknown
): Promise<void> {
  const serialized = typeof value === "string" ? value : JSON.stringify(value);
  await execRedisCommand(["HSET", key, field, serialized]);
}

export async function redisHGetAll<T = Record<string, unknown>>(
  key: string
): Promise<T> {
  const result = await execRedisCommand(["HGETALL", key]);
  const output: Record<string, unknown> = {};

  if (!result) {
    return output as T;
  }

  if (Array.isArray(result)) {
    for (let i = 0; i < result.length; i += 2) {
      const field = String(result[i] ?? "");
      const val = result[i + 1];
      if (field) {
        output[field] = parseMaybeJson(val);
      }
    }
    return output as T;
  }

  if (typeof result === "object") {
    for (const [field, val] of Object.entries(result as Record<string, unknown>)) {
      output[field] = parseMaybeJson(val);
    }
    return output as T;
  }

  return output as T;
}

export async function redisHDel(key: string, field: string): Promise<void> {
  await execRedisCommand(["HDEL", key, field]);
}

export async function redisLPush(
  key: string,
  ...values: unknown[]
): Promise<number> {
  if (values.length === 0) return 0;
  const serialized = values.map(serializeListItem);
  const result = await execRedisCommand(["LPUSH", key, ...serialized]);
  return typeof result === "number" ? result : Number(result || 0);
}

export async function redisRPush(
  key: string,
  ...values: unknown[]
): Promise<number> {
  if (values.length === 0) return 0;
  const serialized = values.map(serializeListItem);
  const result = await execRedisCommand(["RPUSH", key, ...serialized]);
  return typeof result === "number" ? result : Number(result || 0);
}

export async function redisLRange<T = unknown>(
  key: string,
  start: number,
  stop: number
): Promise<T[]> {
  const result = await execRedisCommand(["LRANGE", key, String(start), String(stop)]);
  if (!Array.isArray(result)) return [];
  return result
    .map((item) => parseMaybeJson<T>(item))
    .filter((item): item is T => item !== null && item !== undefined);
}

export async function redisZAdd(
  key: string,
  score: number,
  member: string
): Promise<void> {
  await execRedisCommand(["ZADD", key, String(score), member]);
}

export async function redisZRange(
  key: string,
  start: number,
  stop: number
): Promise<string[]> {
  const result = await execRedisCommand(["ZRANGE", key, String(start), String(stop)]);
  if (!Array.isArray(result)) return [];
  return result.map((item) => String(item));
}

export async function redisIncr(key: string): Promise<number> {
  const result = await execRedisCommand(["INCR", key]);
  return typeof result === "number" ? result : Number(result || 0);
}

export function getRedisClient(): TrustMeshRedisClient {
  return {
    get: redisGet,
    set: redisSet,
    del: redisDel,
    getJson: redisGetJson,
    setJson: redisSetJson,
    hget: redisHGet,
    hset: redisHSet,
    hgetall: redisHGetAll,
    hdel: redisHDel,
    lpush: redisLPush,
    rpush: redisRPush,
    lrange: redisLRange,
    zadd: redisZAdd,
    zrange: redisZRange,
    incr: redisIncr,
  };
}
