import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const fileSchema = z.object({
  name: z.string().max(300).default(""),
  path: z.string().max(600).default(""),
  size: z.number().min(0).max(1000000000000).default(0),
  dir: z.boolean().default(false),
});

const bodySchema = z.object({
  id: z.string().min(1).max(80),
  status: z.enum(["done", "failed"]),
  message: z.string().max(500).optional().default(""),
  results: z.array(fileSchema).max(300).optional(),
});

export const Route = createFileRoute("/api/agent/command-result")({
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

        let command;
        try {
          command = await base44.entities.AgentCommand.get(body.id);
        } catch {
          return Response.json({ error: "Command not found" }, { status: 404 });
        }
        if (command.device_id !== device.id) {
          return Response.json({ error: "Command does not belong to this PC" }, { status: 403 });
        }

        await base44.entities.AgentCommand.update(command.id, {
          status: body.status,
          message: body.message,
          ...(body.results ? { results: body.results } : {}),
        });

        return Response.json({ ok: true });
      },
    },
  },
});