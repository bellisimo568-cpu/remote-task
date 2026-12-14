import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";

const ONLINE_WINDOW_MS = 25000;

function newToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function withoutSecrets(device) {
  const { agent_token, processes, history, screen_file_uri, screen_live_until, ...rest } = device;
  return rest;
}

function isOnline(device) {
  if (!device?.last_seen) return false;
  return Date.now() - new Date(device.last_seen).getTime() < ONLINE_WINDOW_MS;
}

export const listDevices = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const devices = await context.getBase44().entities.Device.list();
    return devices
      .map((d) => ({ ...withoutSecrets(d), status: isOnline(d) ? "online" : "offline" }))
      .sort((a, b) => (a.created_date < b.created_date ? 1 : -1));
  });

export const createDevice = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ name: z.string().trim().min(1).max(60) }))
  .handler(async ({ data, context }) => {
    const token = newToken();
    const device = await context.getBase44().entities.Device.create({
      name: data.name,
      platform: "windows",
      agent_token: token,
      status: "offline",
      cpu_percent: 0,
      memory_percent: 0,
      memory_used_mb: 0,
      memory_total_mb: 0,
      process_count: 0,
      processes: [],
      history: [],
    });
    return { device: { ...withoutSecrets(device), status: "offline" }, token };
  });

export const getDeviceState = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ deviceId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    let device;
    try {
      device = await base44.entities.Device.get(data.deviceId);
    } catch (err) {
      if (err?.status === 404) return null;
      throw err;
    }
    const commands = await base44.entities.AgentCommand.filter(
      { device_id: device.id },
      { sort: "-created_date", limit: 8 },
    );
    return {
      ...withoutSecrets(device),
      status: isOnline(device) ? "online" : "offline",
      processes: Array.isArray(device.processes) ? device.processes : [],
      history: Array.isArray(device.history) ? device.history : [],
      commands: commands?.items ?? [],
    };
  });

export const getAgentToken = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ deviceId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const device = await context.getBase44().entities.Device.get(data.deviceId);
    return { token: device.agent_token };
  });

export const rotateAgentToken = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ deviceId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const token = newToken();
    await context.getBase44().entities.Device.update(data.deviceId, { agent_token: token });
    return { token };
  });

export const deleteDevice = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ deviceId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const device = await base44.entities.Device.get(data.deviceId);
    await base44.entities.AgentCommand.deleteMany({ device_id: device.id });
    await base44.entities.Device.delete(device.id);
    return { deleted: true };
  });

export const queueKill = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      deviceId: z.string().min(1),
      processes: z
        .array(
          z.object({
            pid: z.number().int().positive().max(2147483647),
            name: z.string().max(160),
          }),
        )
        .min(1)
        .max(20),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const device = await base44.entities.Device.get(data.deviceId);
    const records = data.processes.map((p) => ({
      device_id: device.id,
      device_name: device.name,
      action: "kill",
      pid: p.pid,
      process_name: p.name,
      status: "pending",
      message: "",
    }));
    const created = await base44.entities.AgentCommand.bulkCreate(records);
    return { queued: created.length };
  });

export const queueDeviceAction = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      deviceId: z.string().min(1),
      action: z.enum(["shutdown", "wifi_off", "wifi_on", "launch"]),
      target: z.string().max(600).optional().default(""),
      duration: z.number().int().min(0).max(240).optional().default(0),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const device = await base44.entities.Device.get(data.deviceId);
    const label = data.target ? data.target.split(/[\\/]/).pop() : data.action;
    const command = await base44.entities.AgentCommand.create({
      device_id: device.id,
      device_name: device.name,
      action: data.action,
      pid: 0,
      process_name: label,
      target: data.target,
      duration: data.duration,
      status: "pending",
      message: "",
    });
    return { id: command.id };
  });

// The live view asks the agent for frames; every poll keeps the stream open a little longer.
export const screenHeartbeat = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ deviceId: z.string().min(1), active: z.boolean() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    await base44.entities.Device.update(data.deviceId, {
      screen_live_until: data.active ? new Date(Date.now() + 45000).toISOString() : "",
    });
    if (!data.active) return { url: null, at: null, screen_error: "", agent_version: "" };
    const device = await base44.entities.Device.get(data.deviceId);
    const needsUpdate = !(Number.parseInt(device.agent_version, 10) >= 5);
    const status = {
      screen_error: needsUpdate
        ? "This PC’s agent shrinks screenshots to a single pixel. Run the updated setup command from Devices on this PC to repair live view."
        : device.screen_error || "",
      agent_version: device.agent_version || "",
      needs_update: needsUpdate,
    };
    if (needsUpdate || status.screen_error || !device.screen_file_uri) return { url: null, at: null, ...status };
    const signed = await base44.integrations.Core.CreateFileSignedUrl({
      file_uri: device.screen_file_uri,
      expires_in: 300,
    });
    return { url: signed.signed_url || null, at: device.screen_at || null, ...status };
  });

export const queueFileSearch = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      deviceId: z.string().min(1),
      path: z.string().max(600).optional().default(""),
      query: z.string().trim().max(80).optional().default(""),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const device = await base44.entities.Device.get(data.deviceId);
    const label = data.path ? data.path.split(/[\\/]/).filter(Boolean).pop() || data.path : data.query || "This PC";
    const command = await base44.entities.AgentCommand.create({
      device_id: device.id,
      device_name: device.name,
      action: "search_files",
      pid: 0,
      process_name: label,
      target: data.path,
      path: data.path,
      query: data.query,
      status: "pending",
      message: "",
      results: [],
    });
    return { id: command.id };
  });

export const getFileSearch = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ commandId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const command = await context.getBase44().entities.AgentCommand.get(data.commandId);
    return {
      status: command.status || "pending",
      message: command.message || "",
      path: command.path || "",
      query: command.query || "",
      results: Array.isArray(command.results) ? command.results : [],
    };
  });