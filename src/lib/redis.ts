// Updated: 2026-12-10

interface RedisConfig {
  url: string;
  token: string;
}

export interface TrustMeshRedisClient {
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string, exSeconds?: number) => Promise<void>;
  del: (key: string) => Promise<void>;
  getJson: <T>(key: string) => Promise<T | null>;
  setJson: <T>(key: string, value: T, exSeconds?: number) => Promise<void>;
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

export async function redisGet(key: string): Promise<string | null> {
  const result = await execRedisCommand(["GET", key]);
  if (result === null || result === undefined) return null;
  return typeof result === "string" ? result : JSON.stringify(result);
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

export async function redisGetJson<T>(key: string): Promise<T | null> {
  const raw = await redisGet(key);
  if (raw === null) return null;

  try {
    return JSON.parse(raw) as T;
  } catch {
    return raw as unknown as T;
  }
}

export async function redisSetJson<T>(
  key: string,
  value: T,
  exSeconds?: number
): Promise<void> {
  const serialized = JSON.stringify(value);
  await redisSet(key, serialized, exSeconds);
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
    zadd: redisZAdd,
    zrange: redisZRange,
    incr: redisIncr,
  };
}
