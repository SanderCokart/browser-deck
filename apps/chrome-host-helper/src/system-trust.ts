import { execFile } from "node:child_process";
import path from "node:path";

/** The system's list of certificates the user trusts. */
export interface SystemTrust {
  has(thumbprint: string): Promise<boolean>;
  /** Resolves to whether it is trusted now; the system asks the user first. */
  add(file: string): Promise<boolean>;
  /** Resolves to whether it is gone; the system asks the user first. */
  remove(thumbprint: string): Promise<boolean>;
}

type Run = (args: string[], asksUser: boolean) => Promise<boolean>;

/** Hidden for the frequent checks. Not when Windows has to ask: hiding covers its question too. */
function runCertutil(args: string[], asksUser: boolean): Promise<boolean> {
  const program = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "certutil.exe");
  return new Promise((resolve) => {
    execFile(program, args, { windowsHide: !asksUser }, (error) => resolve(error === null));
  });
}

/**
 * The current user's Trusted Root list, which needs no administrator rights.
 * Chrome ignores this user's Trusted People list (`trust_store_win.cc`), the
 * obvious place for a single site's certificate. It does accept one from this
 * list, and still only for the hostnames in it, because it is no authority.
 * Windows shows its own confirmation for adding and for removing.
 */
export function windowsTrust(run: Run = runCertutil): SystemTrust {
  return {
    has: (thumbprint) => run(["-user", "-store", "Root", thumbprint], false),
    add: (file) => run(["-user", "-addstore", "Root", file], true),
    remove: (thumbprint) => run(["-user", "-delstore", "Root", thumbprint], true),
  };
}

export function systemTrust(platform: NodeJS.Platform): SystemTrust | undefined {
  return platform === "win32" ? windowsTrust() : undefined;
}
