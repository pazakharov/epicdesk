export function getMcpUrl(): string {
  return new URL('/mcp', window.location.origin).toString();
}
