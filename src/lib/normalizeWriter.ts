export function normalizeWriter(writer: string | string[]): string {
  return (Array.isArray(writer) ? writer[0] : writer) || "Unknown";
}
