const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

/**
 * Loopback is required. Browsers must send Sec-Fetch-Site: same-origin.
 * curl from stop.bat sends that header too; a cross-site page cannot.
 * @param {{ ip?: string, secFetchSite?: string }} input
 */
export function shutdownAllowed({ ip = "", secFetchSite = "" } = {}) {
  if (!LOOPBACK.has(ip)) return false;
  return secFetchSite === "same-origin";
}
