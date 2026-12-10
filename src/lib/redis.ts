// Updated: 2026-12-10
export interface UpstashRestClient {
  get<T = unknown>(key: string): Promise<T | null>;
  incr(key: string): Promise<number>;
  del(...keys: string[]): Promise<number>;
  hget<T = unknown>(key: string, field: string): Promise<T | null>;
  hset(key: string, entries: Record<string, unknown>): Promise<number>;
  hdel(key: string, ...fields: string[]): Promise<number>;
  hgetall<T extends Record<string, unknown> = Record<string, unknown>>(
    key: string
  ): Promise<T | null>;
  lpush(key: string, ...values: unknown[]): Promise<number>;
  rpush(key: string, ...values: unknown[]): Promise<number>;
  lrange<T = unknown>(key: string, start: number, stop: number): Promise<T[]>;
  ltrim(key: string, start: number, stop: number): Promise<string>;
  sismember(key: string, member: string): Promise<number>;
  sadd(key: string, ...members: string[]): Promise<number>;
  srem(key: string, ...members: string[]): Promise<number>;
}

function serializeArg(val: unknown): string {
  if (typeof val === "string") return val;
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  return JSON.stringify(val);
}

function tryParseJson<T>(raw: unknown): T {
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (
      (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
      (trimmed.startsWith("[") && trimmed.endsWith("]"))
    ) {
      try {
        return JSON.parse(trimmed) as T;
      } catch {
        return raw as T;
      }
    }
  }
  return raw as T;
}

export function getRedisClient(): UpstashRestClient | null {
  const url =
    process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "";
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "";

  if (!url || !token) return null;

  const baseUrl = url.replace(/\/+$/, "");

  async function exec<T>(command: string[]): Promise<T> {
    const res = await fetch(baseUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(command),
      cache: "no-store",
    });

    if (!res.ok) {
      throw new Error(`Upstash REST error: ${res.status}`);
    }

    const data = (await res.json()) as { result: T; error?: string };
    if (data.error) {
      throw new Error(data.error);
    }
    return data.result;
  }

  return {
    async get<T = unknown>(key: string) {
      const res = await exec<unknown>(["GET", key]);
      return res === null || res === undefined ? null : tryParseJson<T>(res);
    },
    async incr(key: string) {
      return exec<number>(["INCR", key]);
    },
    async del(...keys: string[]) {
      return exec<number>(["DEL", ...keys]);
    },
    async hget<T = unknown>(key: string, field: string) {
      const res = await exec<unknown>(["HGET", key, field]);
      return res === null || res === undefined ? null : tryParseJson<T>(res);
    },
    async hset(key: string, entries: Record<string, unknown>) {
      const args: string[] = ["HSET", key];
      for (const [k, v] of Object.entries(entries)) {
        args.push(k, serializeArg(v));
      }
      return exec<number>(args);
    },
    async hdel(key: string, ...fields: string[]) {
      return exec<number>(["HDEL", key, ...fields]);
    },
    async hgetall<T extends Record<string, unknown> = Record<string, unknown>>(
      key: string
    ) {
      const flat = await exec<string[] | null>(["HGETALL", key]);
      if (!flat || !Array.isArray(flat) || flat.length === 0) return null;
      const obj: Record<string, unknown> = {};
      for (let i = 0; i < flat.length; i += 2) {
        const field = flat[i];
        const value = flat[i + 1];
        if (field !== undefined) {
          obj[field] = tryParseJson(value);
        }
      }
      return obj as T;
    },
    async lpush(key: string, ...values: unknown[]) {
      return exec<number>(["LPUSH", key, ...values.map(serializeArg)]);
    },
    async rpush(key: string, ...values: unknown[]) {
      return exec<number>(["RPUSH", key, ...values.map(serializeArg)]);
    },
    async lrange<T = unknown>(key: string, start: number, stop: number) {
      const list = await exec<unknown[] | null>([
        "LRANGE",
        key,
        String(start),
        String(stop),
      ]);
      if (!Array.isArray(list)) return [];
      return list.map((item) => tryParseJson<T>(item));
    },
    async ltrim(key: string, start: number, stop: number) {
      return exec<string>(["LTRIM", key, String(start), String(stop)]);
    },
    async sismember(key: string, member: string) {
      return exec<number>(["SISMEMBER", key, member]);
    },
    async sadd(key: string, ...members: string[]) {
      return exec<number>(["SADD", key, ...members]);
    },
    async srem(key: string, ...members: string[]) {
      return exec<number>(["SREM", key, ...members]);
    },
  };
}
