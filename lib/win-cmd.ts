/** One cmd.exe command line for a `.cmd` file and its arguments, each in double quotes (a path may hold spaces: "C:\Users\First Last\…").
 *  Node refuses to start a .cmd without a shell, and with `shell: true` it joins separate arguments unquoted, so the line is built here.
 *  shortcut: `%NAME%` inside an argument is still expanded by cmd.exe; quote it differently if a path ever holds a percent sign. */
export const cmdLine = (file: string, args: readonly string[]): string => [file, ...args].map(a => `"${a.replace(/"/g, '""')}"`).join(' ');
