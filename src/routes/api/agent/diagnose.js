import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const bodySchema = z.object({
  message: z.string().min(1).max(2000),
  stage: z.string().max(120).optional().default(""),
  scope: z.enum(["agent", "screen"]).optional().default("agent"),
});

// The agent reports its own failure here, so the dashboard shows the real reason
// instead of the user having to open a log file on the PC.
export const Route = createFileRoute("/api/agent/diagnose")({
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
        } catch {
          return Response.json({ error: "Invalid payload" }, { status: 400 });
        }

        const base44 = context.getBase44().asServiceRole;
        const matches = await base44.entities.Device.filter({ agent_token: token });
        const device = Array.isArray(matches) ? matches[0] : null;
        if (!device) return Response.json({ error: "Unknown agent" }, { status: 401 });

        const prefix = body.stage ? `[${body.stage}] ` : "";
        const message = (prefix + body.message).slice(0, 1500);
        const at = new Date().toISOString();
        await base44.entities.Device.update(
          device.id,
          body.scope === "screen"
            ? { screen_error: message, screen_error_at: at }
            : { agent_error: message, agent_error_at: at },
        );

        return Response.json({ ok: true });
      },
    },
  },
});