import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const processSchema = z.object({
  pid: z.number().int().positive().max(2147483647),
  name: z.string().max(200).default(""),
  cpu: z.number().min(0).max(1000).default(0),
  mem_mb: z.number().min(0).max(4000000).default(0),
  title: z.string().max(400).optional().default(""),
});

const bodySchema = z.object({
  hostname: z.string().max(200).optional().default(""),
  platform: z.string().max(40).optional().default("windows"),
  cpu_percent: z.number().min(0).max(100).default(0),
  memory_percent: z.number().min(0).max(100).default(0),
  memory_used_mb: z.number().min(0).max(40000000).default(0),
  memory_total_mb: z.number().min(0).max(40000000).default(0),
  processes: z.union([z.array(processSchema), processSchema]).optional(),
  wifi: z
    .object({
      connected: z.boolean().default(false),
      ssid: z.string().max(120).optional().default(""),
    })
    .optional(),
  apps: z
    .array(z.object({ name: z.string().max(160), target: z.string().max(600) }))
    .max(300)
    .optional(),
  agent_version: z.string().max(20).optional().default(""),
});

const HISTORY_POINTS = 60;

export const Route = createFileRoute("/api/agent/snapshot")({
  server: {
    handlers: {
      POST: async ({ request, context }) => {
        const token = request.headers.get("x-agent-token");
        if (!token || token.length < 24) {
          return Response.json({ error: "Missing agent token" }, { status: 401 });
        }

        let body;
        try {
          body = bodySchema.parse(await request.json());
        } catch (error) {
          return Response.json({
            error: "Invalid snapshot payload",
            details: error instanceof z.ZodError
              ? error.issues.slice(0, 5).map((issue) => ({ field: issue.path.join("."), message: issue.message }))
              : [{ field: "body", message: "Expected valid JSON" }],
          }, { status: 400 });
        }

        const base44 = context.getBase44().asServiceRole;
        const matches = await base44.entities.Device.filter({ agent_token: token });
        const device = Array.isArray(matches) ? matches[0] : null;
        if (!device) return Response.json({ error: "Unknown agent" }, { status: 401 });

        const incoming = Array.isArray(body.processes) ? body.processes : body.processes ? [body.processes] : [];
        const processes = [...incoming].sort((a, b) => b.cpu - a.cpu).slice(0, 200);
        const history = [
          ...(Array.isArray(device.history) ? device.history : []),
          { t: Date.now(), cpu: body.cpu_percent, mem: body.memory_percent },
        ].slice(-HISTORY_POINTS);

        await base44.entities.Device.update(device.id, {
          hostname: body.hostname || device.hostname || "",
          platform: body.platform,
          status: "online",
          cpu_percent: body.cpu_percent,
          memory_percent: body.memory_percent,
          memory_used_mb: body.memory_used_mb,
          memory_total_mb: body.memory_total_mb,
          process_count: incoming.length,
          processes,
          history,
          ...(body.wifi
            ? {
                wifi_connected: !!body.wifi.connected,
                wifi_ssid: body.wifi.ssid ? body.wifi.ssid : device.wifi_ssid || "",
              }
            : {}),
          ...(body.apps ? { apps: body.apps } : {}),
          ...(body.agent_version && body.agent_version !== device.agent_version ? {
            screen_file_uri: "",
            screen_at: "",
            screen_error: "",
            screen_error_at: "",
          } : {}),
          agent_version: body.agent_version || device.agent_version || "",
          agent_error: "",
          last_seen: new Date().toISOString(),
        });

        const pending = await base44.entities.AgentCommand.filter({ device_id: device.id, status: "pending" });
        const commands = (Array.isArray(pending) ? pending : []).slice(0, 10);

        if (commands.length) {
          await base44.entities.AgentCommand.updateMany(
            { id: { $in: commands.map((c) => c.id) } },
            { $set: { status: "sent" } },
          );
        }

        const liveUntil = device.screen_live_until ? new Date(device.screen_live_until).getTime() : 0;

        return Response.json({
          ok: true,
          stream_screen: liveUntil > Date.now(),
          commands: commands.map((c) => ({
            id: c.id,
            action: c.action || "kill",
            pid: c.pid || 0,
            name: c.process_name || "",
            target: c.target || "",
            path: c.path || "",
            query: c.query || "",
            duration: c.duration || 0,
          })),
        });
      },
    },
  },
});