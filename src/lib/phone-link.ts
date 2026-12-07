export function phoneLink(pathname: string, search: string, discreet: boolean) {
  const path = pathname.startsWith("/") && !pathname.startsWith("//") ? pathname : "/";
  const query = search.startsWith("?") ? search : search ? `?${search}` : "";
  return { url: `${path}${discreet ? "" : query}`, trimmed: discreet && query.length > 1 };
}
