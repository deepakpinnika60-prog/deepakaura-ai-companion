import { z } from "zod";

const toolSchema = z.object({
  name: z.string(),
  title: z.string().optional(),
  description: z.string().optional(),
  readOnly: z.boolean().catch(false),
});
const connectionSchema = z.object({
  id: z.string(),
  name: z.string(),
  url: z.string(),
  status: z.enum(["pending", "connected", "error"]),
  tools: z.array(toolSchema),
});
export type MaxConnection = z.infer<typeof connectionSchema>;
export function parseMaxConnections(value: unknown): MaxConnection[] {
  return z.object({ connections: z.array(connectionSchema) }).parse(value).connections;
}
export function maxConnectionUrl(url: string) {
  return (url === "https://mcp.canva.com/mcp" ? "https://api.canva.com/connect/v1/mcp" : url)
    .replace(/\/+$/, "")
    .toLowerCase();
}
export function maxConnectionState(connection?: MaxConnection) {
  if (!connection) return "Not connected";
  return connection.status === "connected"
    ? "Connected"
    : connection.status === "pending"
      ? "Waiting for sign-in"
      : "Needs reconnect";
}
