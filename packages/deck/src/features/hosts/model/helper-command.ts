/** Windows' own Downloads folder, which is often not the one in the user's folder. */
const WINDOWS_DOWNLOADS =
  "$((New-Object -ComObject Shell.Application).NameSpace('shell:Downloads').Self.Path)";

const installCommand = (file: string, extensionId: string) =>
  `node "${file}" install ${extensionId}`;

/** Installs the file from where Chrome saves downloads unless told otherwise. */
export function helperCommand(fileName: string, extensionId: string, windows: boolean): string {
  return installCommand(
    // `$HOME`, not `~`, which a shell does not expand between quotes.
    windows ? `${WINDOWS_DOWNLOADS}\\${fileName}` : `$HOME/Downloads/${fileName}`,
    extensionId,
  );
}

/**
 * The same for a file saved elsewhere. Explorer's "Copy as path" puts quotes
 * around it, and a shell does not expand `~` between them. A folder is completed
 * with the file's name.
 */
export function helperCommandAt(typed: string, fileName: string, extensionId: string): string {
  const path = typed
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/^~(?=[\\/]|$)/, "$$HOME");
  if (/\.mjs$/i.test(path)) {
    return installCommand(path, extensionId);
  }
  const separator = path.includes("\\") ? "\\" : "/";
  return installCommand(`${path.replace(/[\\/]+$/, "")}${separator}${fileName}`, extensionId);
}
