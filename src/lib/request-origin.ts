/** Host validation runs first. Local listeners serve HTTP and the remote proxy terminates HTTPS. */
export function allowsWriteOrigin(headers: Headers, host: string, local: boolean): boolean {
  const origin = headers.get("origin");
  if (headers.get("sec-fetch-site") === "cross-site") return false;
  return origin === `${local ? "http" : "https"}://${host}`;
}
