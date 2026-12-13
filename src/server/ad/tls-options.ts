import type { ConnectionOptions } from "node:tls";

import type { AdConfig } from "@/server/config/schema";

/** AD LDAPS/StartTLS 共用的 TLS 参数；旧域控兼容必须显式开启。 */
export function buildAdTlsOptions(config: AdConfig, hostname: string): ConnectionOptions {
  const options: ConnectionOptions = {
    rejectUnauthorized: config.rejectUnauthorized,
    servername: hostname,
    ...(config.caCert ? { ca: config.caCert } : {}),
  };

  if (config.allowLegacyTLS) {
    options.minVersion = "TLSv1";
    options.ciphers = "DEFAULT@SECLEVEL=0";
  }

  return options;
}
