import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import SetupPanel from "@/components/devices/SetupPanel";
import { createDevice } from "@/lib/server-fns";

export default function AddDeviceDialog() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [created, setCreated] = useState(null);

  const mutation = useMutation({
    mutationFn: () => createDevice({ data: { name: name.trim() } }),
    onSuccess: (res) => {
      setCreated(res);
      queryClient.invalidateQueries({ queryKey: ["devices"] });
    },
  });

  const handleOpenChange = (next) => {
    setOpen(next);
    if (!next) {
      setCreated(null);
      setName("");
      mutation.reset();
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button size="sm" className="h-9 gap-1.5 text-xs">
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add a PC
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-heading">
            {created ? `Connect ${created.device.name}` : "Add a PC"}
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            {created
              ? "Run the agent on that PC once. It reports processes and waits for your commands."
              : "Give this PC a name you'll recognise in the console."}
          </DialogDescription>
        </DialogHeader>

        {created ? (
          <SetupPanel deviceName={created.device.name} token={created.token} />
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) mutation.mutate();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="device-name" className="text-xs text-muted-foreground">
                PC name
              </Label>
              <Input
                id="device-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Studio PC"
                maxLength={60}
                autoFocus
              />
            </div>
            {mutation.error && (
              <p className="text-xs text-destructive">{mutation.error.message || "Could not add the PC."}</p>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => handleOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={!name.trim() || mutation.isPending}>
                {mutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                Create device
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}