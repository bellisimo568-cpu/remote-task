import { createFileRoute } from "@tanstack/react-router";
import { buildInstallerScript } from "@/lib/agentScript";

export const Route = createFileRoute("/api/agent/install")({
  server: {
    handlers: {
      GET: async ({ request, context }) => {
        const token = new URL(request.url).searchParams.get("token") || "";
        if (token.length < 24) {
          return new Response("Missing token", { status: 401 });
        }

        const base44 = context.getBase44().asServiceRole;
        const matches = await base44.entities.Device.filter({ agent_token: token });
        if (!Array.isArray(matches) || !matches.length) {
          return new Response("Unknown agent token", { status: 401 });
        }

        const script = buildInstallerScript({ appUrl: new URL(request.url).origin, token });

        return new Response(script, {
          headers: {
            "content-type": "text/plain; charset=utf-8",
            "cache-control": "no-store",
          },
        });
      },
    },
  },
});