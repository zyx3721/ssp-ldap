import { describe, expect, it } from "vitest";

import { mapAdError } from "@/server/ad/errors";

function ldapError(message: string, code: number | string = 49): Error {
  const error = new Error(message);
  (error as Error & { code?: number | string }).code = code;
  return error;
}

describe("AD error mapping", () => {
  it("识别密码历史限制", () => {
    const mapped = mapAdError(ldapError("... data 2245 ..."));
    expect(mapped.kind).toBe("policy");
    expect(mapped.dataCode).toBe("2245");
  });

  it("识别密码策略限制", () => {
    const mapped = mapAdError(ldapError("... data 2226 ..."));
    expect(mapped.kind).toBe("policy");
  });

  it("识别密码过期", () => {
    const mapped = mapAdError(ldapError("... data 532 ..."));
    expect(mapped.kind).toBe("password-expired");
  });

  it("识别账号锁定", () => {
    const mapped = mapAdError(ldapError("... data 775 ..."));
    expect(mapped.kind).toBe("account-locked");
  });

  it("识别普通凭证错误", () => {
    const mapped = mapAdError(ldapError("... data 52e ..."));
    expect(mapped.kind).toBe("invalid-credentials");
  });

  it("识别查询结果过多", () => {
    const mapped = mapAdError(ldapError("... size limit exceeded ...", 4));
    expect(mapped.kind).toBe("ambiguous");
  });

  it("识别未加密写入", () => {
    const mapped = mapAdError(
      ldapError("0000001F: SvcErr: DSID-031A12D2, problem 5003 (WILL_NOT_PERFORM), data 0", 53),
    );
    expect(mapped.kind).toBe("connection");
    expect(mapped.message).toContain("LDAPS");
  });

  it("识别旧版 TLS 协议不兼容", () => {
    const mapped = mapAdError(
      ldapError(
        "B43A0000:error:0A000102:SSL routines:ssl_choose_client_version:unsupported protocol",
        1,
      ),
    );
    expect(mapped.kind).toBe("connection");
    expect(mapped.message).toContain("兼容旧版 TLS");
  });
});
