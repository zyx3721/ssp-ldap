import "server-only";

import { Client } from "ldapts";

import type { AdConfig } from "@/server/config/schema";
import { AdError, mapAdError } from "@/server/ad/errors";
import { buildAdTlsOptions } from "@/server/ad/tls-options";

export type AdConnectionConfig = AdConfig & { bindPassword: string };

function createClient(config: AdConfig, url: string): Client {
  const parsed = new URL(url);
  return new Client({
    url,
    timeout: config.timeoutSeconds * 1000,
    connectTimeout: config.timeoutSeconds * 1000,
    ...(parsed.protocol === "ldaps:"
      ? { tlsOptions: buildAdTlsOptions(config, parsed.hostname) }
      : {}),
  });
}

async function prepareClient(client: Client, config: AdConfig, url: string): Promise<void> {
  if (config.startTLS && url.startsWith("ldap://")) {
    const parsed = new URL(url);
    await client.startTLS(buildAdTlsOptions(config, parsed.hostname));
  }
}

async function close(client: Client): Promise<void> {
  await client.unbind().catch(() => undefined);
}

export async function withServiceClient<T>(
  config: AdConnectionConfig,
  handler: (client: Client) => Promise<T>,
): Promise<T> {
  let lastError: unknown;

  for (const url of config.urls) {
    const client = createClient(config, url);
    try {
      await prepareClient(client, config, url);
      await client.bind(config.bindDN, config.bindPassword);
      return await handler(client);
    } catch (error) {
      const mapped = mapAdError(error);
      lastError = mapped;
      if (mapped.kind !== "connection") {
        throw mapped;
      }
    } finally {
      await close(client);
    }
  }

  if (lastError instanceof AdError) throw lastError;
  throw new AdError("connection", "无法连接 AD 域控");
}

export async function connectAsUser(
  config: AdConfig,
  userDn: string,
  password: string,
): Promise<Client> {
  let lastError: unknown;

  for (const url of config.urls) {
    const client = createClient(config, url);
    try {
      await prepareClient(client, config, url);
      await client.bind(userDn, password);
      return client;
    } catch (error) {
      const mapped = mapAdError(error);
      lastError = mapped;
      await close(client);
      if (mapped.kind !== "connection") {
        throw mapped;
      }
    }
  }

  if (lastError instanceof AdError) throw lastError;
  throw new AdError("connection", "无法连接 AD 域控");
}

export async function testServiceConnection(
  config: AdConnectionConfig,
): Promise<{ matched: number }> {
  return withServiceClient(config, async (client) => {
    const result = await client.search(config.baseDN, {
      scope: "base",
      filter: "(objectClass=*)",
      sizeLimit: 1,
      timeLimit: Math.max(1, Math.ceil(config.timeoutSeconds)),
      attributes: ["dn"],
    });
    return { matched: result.searchEntries.length };
  });
}

export async function testUserLookup(
  config: AdConnectionConfig,
  login: string,
): Promise<{ dn: string; mail: string | null }> {
  const { findUserByLogin } = await import("@/server/ad/user");
  return withServiceClient(config, async (client) => {
    const user = await findUserByLogin(client, config, login);
    if (!user) throw new AdError("not-found", "未找到该用户");
    return { dn: user.dn, mail: user.mail };
  });
}
