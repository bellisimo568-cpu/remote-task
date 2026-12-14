import { useEffect, useState } from "react";
import { Check, Copy, Download, Terminal } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { buildAgentScript, buildInstallCommand, buildRunCommand } from "@/lib/agentScript";

function CopyButton({ text, label = "Copy" }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(t);
  }, [copied]);

  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className="h-7 shrink-0 gap-1.5 text-[0.6875rem]"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          toast.success("Copied");
        } catch {
          toast.error("Could not copy — select the text instead");
        }
      }}
    >
      {copied ? <Check className="h-3 w-3" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
      {copied ? "Copied" : label}
    </Button>
  );
}

export default function SetupPanel({ deviceName, token }) {
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const command = origin ? buildRunCommand({ appUrl: origin, token }) : "";
  const installCommand = origin ? buildInstallCommand({ appUrl: origin, token }) : "";
  const script = origin ? buildAgentScript({ appUrl: origin, token }) : "";
  const logCommand = "& { $log = Join-Path (Join-Path $env:LOCALAPPDATA 'Taskwatch') 'agent-error.log'; if (Test-Path -LiteralPath $log) { Get-Content -LiteralPath $log -Tail 15 } else { Write-Host 'No agent error log was found. Run setup again to display any connection error.' } }";

  const download = () => {
    const blob = new Blob([script], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "taskwatch-agent.ps1";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-border/70 bg-background/50 p-3">
        <p className="text-[0.6875rem] uppercase tracking-[0.1em] text-muted-foreground">Agent token</p>
        <div className="mt-1 flex items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded bg-secondary px-2 py-1 text-[0.6875rem] text-foreground">
            {token}
          </code>
          <CopyButton text={token} />
        </div>
        <p className="mt-2 text-[0.625rem] leading-relaxed text-muted-foreground">
          Keep this private. Anyone holding it can report and end tasks on {deviceName}.
        </p>
      </div>

      <ol className="space-y-3 text-[0.75rem] leading-relaxed text-muted-foreground">
        <li className="flex gap-2.5">
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-border text-[0.625rem] font-semibold text-foreground">
            1
          </span>
          <span>
            On {deviceName}, open <span className="text-foreground">PowerShell</span> from the Start menu. Choose
            “Run as administrator” if you also want to end tasks owned by other users.
          </span>
        </li>
        <li className="flex gap-2.5">
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-border text-[0.625rem] font-semibold text-foreground">
            2
          </span>
          <div className="min-w-0 flex-1">
            <p>Paste this line and press Enter to install or repair the agent. Setup checks that your PC can send a real report before starting it silently with Windows:</p>
            <div className="mt-2 flex items-start gap-2">
              <code className="min-w-0 flex-1 overflow-x-auto whitespace-pre-wrap break-all rounded-md border border-border/70 bg-background/60 p-2 text-[0.6875rem] text-foreground">
                {installCommand || "Loading…"}
              </code>
              {installCommand && <CopyButton text={installCommand} />}
            </div>
            <details className="mt-2">
              <summary className="cursor-pointer text-[0.6875rem] text-muted-foreground hover:text-foreground">
                Just once, without starting with Windows
              </summary>
              <div className="mt-2 flex items-start gap-2">
                <code className="min-w-0 flex-1 overflow-x-auto whitespace-pre-wrap break-all rounded-md border border-border/70 bg-background/60 p-2 text-[0.6875rem] text-muted-foreground">
                  {command || "Loading…"}
                </code>
                {command && <CopyButton text={command} />}
              </div>
            </details>
          </div>
        </li>
        <li className="flex gap-2.5">
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-border text-[0.625rem] font-semibold text-foreground">
            3
          </span>
          <span>
            Wait for <span className="text-foreground">First report received</span> before closing PowerShell. Your PC
            then runs silently and its processes appear in the console. If setup cannot send a report, it shows the
            reason here instead of claiming installation succeeded.
          </span>
        </li>
      </ol>

      <details className="rounded-lg border border-border/70 bg-background/50 p-3">
        <summary className="cursor-pointer text-[0.75rem] text-foreground">Read connection error</summary>
        <p className="mt-2 text-[0.6875rem] leading-relaxed text-muted-foreground">
          Copy this entire command and paste it into PowerShell on {deviceName}. It reads the error log as text;
          pasting just the log path makes PowerShell try to run it as a program.
        </p>
        <div className="mt-2 flex items-start gap-2">
          <code className="min-w-0 flex-1 overflow-x-auto whitespace-pre-wrap break-all rounded-md border border-border/70 bg-background/60 p-2 text-[0.6875rem] text-foreground">
            {logCommand}
          </code>
          <CopyButton text={logCommand} />
        </div>
        <p className="mt-2 text-[0.625rem] leading-relaxed text-muted-foreground">
          The console also shows this reason under the PC status, so you usually don’t need this at all. It only
          displays the error; it does not reinstall the agent or change your PC.
        </p>
      </details>

      <p className="text-[0.625rem] leading-relaxed text-muted-foreground">
        Runs automatically from now on. To stop that later, open <span className="text-foreground">shell:startup</span>{" "}
        (Win+R) and delete <span className="text-foreground">Taskwatch Agent</span>.
      </p>

      <div className="flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
        <Button type="button" size="sm" variant="outline" className="h-8 gap-1.5 text-[0.6875rem]" onClick={download}>
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Download .ps1 instead
        </Button>
        <span className="flex items-center gap-1.5 text-[0.625rem] text-muted-foreground">
          <Terminal className="h-3 w-3" aria-hidden="true" />
          Windows 10 / 11 · PowerShell 5.1 or newer
        </span>
      </div>
    </div>
  );
}