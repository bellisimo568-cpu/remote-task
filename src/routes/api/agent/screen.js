import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { readScreenFrame } from "@/lib/screen-frame.server";

const MAX_FRAME_CHARS = 1500000;

const bodySchema = z.object({
  image: z.string().min(64).max(MAX_FRAME_CHARS),
  at: z.string().max(40).optional(),
});

// The agent posts one JPEG frame at a time. A frame is far too big for a record
// field, so it goes to private file storage and the PC only keeps the file uri.
export const Route = createFileRoute("/api/agent/screen")({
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
          return Response.json({ error: "Invalid frame" }, { status: 400 });
        }

        const base44 = context.getBase44().asServiceRole;
        const matches = await base44.entities.Device.filter({ agent_token: token });
        const device = Array.isArray(matches) ? matches[0] : null;
        if (!device) return Response.json({ error: "Unknown agent" }, { status: 401 });

        const frame = readScreenFrame(body.image);
        if (!frame || frame.width < 160 || frame.height < 90) {
          return Response.json({
            error: frame
              ? `The PC sent a ${frame.width} × ${frame.height} image instead of its desktop. Update the agent from Devices.`
              : "The PC sent an invalid JPEG screen image.",
          }, { status: 422 });
        }

        let fileUri = "";
        try {
          const file = new File([frame.bytes], `frame-${Date.now()}.jpg`, { type: "image/jpeg" });
          const uploaded = await base44.integrations.Core.UploadPrivateFile({ file });
          fileUri = uploaded.file_uri;
        } catch (error) {
          return Response.json({ error: "Could not store the frame", details: String(error?.message || error).slice(0, 200) }, { status: 502 });
        }

        await base44.entities.Device.update(device.id, {
          screen_file_uri: fileUri,
          screen_at: body.at || new Date().toISOString(),
          screen_error: "",
          screen_error_at: "",
        });

        return Response.json({ ok: true });
      },
    },
  },
});