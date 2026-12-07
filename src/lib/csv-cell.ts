export function csvCell(value: string | number) {
  const text = String(value);
  // A spreadsheet may skip leading whitespace before looking for a formula operator.
  // biome-ignore lint/suspicious/noControlCharactersInRegex: check the operator after leading controls.
  const safe = /^[\s\x00-\x1f\x7f-\x9f]*[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}
