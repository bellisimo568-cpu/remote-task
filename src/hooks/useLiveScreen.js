import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { screenHeartbeat } from "@/lib/server-fns";

export default function useLiveScreen(deviceId, online) {
  const [live, setLive] = useState(false);
  const [waitingLong, setWaitingLong] = useState(false);
  const { data, error } = useQuery({
    queryKey: ["screen", deviceId],
    queryFn: () => screenHeartbeat({ data: { deviceId, active: true } }),
    enabled: live && !!deviceId && online,
    refetchInterval: 2000,
    retry: false,
  });
  useEffect(() => {
    if (!live || !deviceId) return undefined;
    return () => {
      screenHeartbeat({ data: { deviceId, active: false } }).catch(() => {});
    };
  }, [live, deviceId]);
  useEffect(() => setLive(false), [deviceId, online]);
  useEffect(() => {
    setWaitingLong(false);
    if (!live || data?.url) return undefined;
    const timer = setTimeout(() => setWaitingLong(true), 15000);
    return () => clearTimeout(timer);
  }, [live, data?.url]);
  return { live, toggle: () => setLive((value) => !value), data, error, waitingLong };
}