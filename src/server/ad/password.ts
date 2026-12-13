import "server-only";

import { Attribute, Change, type Client } from "ldapts";

import type { AdConfig } from "@/server/config/schema";
import { connectAsUser, withServiceClient, type AdConnectionConfig } from "@/server/ad/client";
import { mapAdError } from "@/server/ad/errors";

/** AD 的 unicodePwd 值：UTF-16LE，且必须带双引号。 */
export function encodeAdPassword(password: string): Buffer {
  return Buffer.from(`"${password}"`, "utf16le");
}

/** 先用用户 DN + 旧密码绑定，验证旧密码；连接由调用方关闭。 */
export async function verifyUserPassword(
  config: AdConfig,
  userDn: string,
  oldPassword: string,
): Promise<void> {
  const client = await connectAsUser(config, userDn, oldPassword);
  await client.unbind().catch(() => undefined);
}

/**
 * 用户自助改密：在同一个 modify 请求中删除旧 unicodePwd、添加新 unicodePwd。
 * AD 要求删除旧值 + 添加新值一次完成，分两次会失败。
 */
export async function changePasswordAsUser(
  config: AdConfig,
  userDn: string,
  oldPassword: string,
  newPassword: string,
): Promise<void> {
  const client = await connectAsUser(config, userDn, oldPassword);
  try {
    await client.modify(userDn, [
      new Change({
        operation: "delete",
        modification: new Attribute({
          type: "unicodePwd",
          values: [encodeAdPassword(oldPassword)],
        }),
      }),
      new Change({
        operation: "add",
        modification: new Attribute({
          type: "unicodePwd",
          values: [encodeAdPassword(newPassword)],
        }),
      }),
    ]);
  } catch (error) {
    throw mapAdError(error);
  } finally {
    await client.unbind().catch(() => undefined);
  }
}

/** 服务账号解锁：replace lockoutTime=0；需要目标 OU 的写权限。 */
export async function unlockAccountAsService(
  config: AdConnectionConfig,
  userDn: string,
): Promise<void> {
  await withServiceClient(config, async (client: Client) => {
    try {
      await client.modify(userDn, [
        new Change({
          operation: "replace",
          modification: new Attribute({ type: "lockoutTime", values: ["0"] }),
        }),
      ]);
    } catch (error) {
      throw mapAdError(error);
    }
  });
}

/** 管理员/服务账号重置：replace unicodePwd；可同时解锁、要求下次登录改密。 */
export async function resetPasswordAsService(
  config: AdConnectionConfig,
  userDn: string,
  newPassword: string,
  options: { forceChange?: boolean; unlock?: boolean } = {},
): Promise<void> {
  const changes: Change[] = [
    new Change({
      operation: "replace",
      modification: new Attribute({
        type: "unicodePwd",
        values: [encodeAdPassword(newPassword)],
      }),
    }),
  ];

  if (options.forceChange) {
    changes.push(
      new Change({
        operation: "replace",
        modification: new Attribute({ type: "pwdLastSet", values: ["0"] }),
      }),
    );
  }
  if (options.unlock) {
    changes.push(
      new Change({
        operation: "replace",
        modification: new Attribute({ type: "lockoutTime", values: ["0"] }),
      }),
    );
  }

  await withServiceClient(config, async (client: Client) => {
    try {
      await client.modify(userDn, changes);
    } catch (error) {
      throw mapAdError(error);
    }
  });
}
