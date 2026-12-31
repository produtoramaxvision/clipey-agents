#!/usr/bin/env node
// Launcher for the Clipey MCP server (stdio). Registered by .mcp.json so the plugin works on
// every OS without a per-OS `claude mcp add` command. It finds the installed Clipey executable
// and runs `<executable> mcp`, handing over stdin, stdout and stderr untouched.
//
// Override the lookup with CLIPEY_EXECUTABLE (absolute path to Clipey.exe, the macOS binary,
// the Linux binary or an AppImage). An override that does not exist is an error, not ignored.
import { spawn } from "node:child_process";
import { accessSync, constants, readdirSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const APPIMAGE = /^Clipey-Linux-(x86_64|x64|amd64|arm64|aarch64)-(\d+)\.(\d+)\.(\d+)\.AppImage$/i;
const ARCH_NAMES = { x64: ["x86_64", "x64", "amd64"], arm64: ["arm64", "aarch64"] };

/**
 * Whether this module is the script Node was started with. Both sides are resolved to real paths:
 * Node resolves import.meta.url through symlinks and junctions but leaves argv[1] as typed.
 * @param {string} moduleUrl
 */
export function isMain(moduleUrl, entry = process.argv[1]) {
	if (!entry) return false;
	try {
		return realpathSync(entry) === realpathSync(fileURLToPath(moduleUrl));
	} catch {
		return false;
	}
}

/**
 * The AppImages in a folder built for this processor, newest version first.
 * @param {string} dir @param {string} arch
 */
export function appImages(dir, arch, list = readdirSync) {
	let names;
	try {
		names = list(dir);
	} catch {
		return [];
	}
	return names
		.map((name) => ({ name, match: APPIMAGE.exec(name) }))
		.filter(({ match }) => match && ARCH_NAMES[arch]?.includes(match[1].toLowerCase()))
		.sort((a, b) => {
			for (const i of [2, 3, 4]) {
				const difference = Number(b.match[i]) - Number(a.match[i]);
				if (difference) return difference;
			}
			return 0;
		})
		.map(({ name }) => path.join(dir, name));
}

/** @param {NodeJS.Platform} platform @param {NodeJS.ProcessEnv} env @param {string} home @returns {string[]} */
export function candidatePaths(platform, env, home, arch = process.arch) {
	/** @type {string[]} */
	const candidates = [];
	if (platform === "win32") {
		const roots = [
			env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, "Programs", "Clipey"),
			env.ProgramFiles && path.join(env.ProgramFiles, "Clipey"),
			env["ProgramFiles(x86)"] && path.join(env["ProgramFiles(x86)"], "Clipey"),
		];
		for (const root of roots) {
			if (root) {
				candidates.push(path.join(root, "Clipey.exe"));
			}
		}
	} else if (platform === "darwin") {
		candidates.push(
			"/Applications/Clipey.app/Contents/MacOS/Clipey",
			path.join(home, "Applications", "Clipey.app", "Contents", "MacOS", "Clipey"),
		);
	} else {
		candidates.push(
			"/opt/Clipey/clipey",
			"/opt/Clipey/Clipey",
			"/usr/bin/clipey",
			"/usr/local/bin/clipey",
		);
		for (const dir of [path.join(home, "Applications"), path.join(home, ".local", "bin"), "/opt"]) {
			candidates.push(...appImages(dir, arch));
		}
	}
	return candidates;
}

/** Search PATH for a bare `clipey` command. @param {NodeJS.ProcessEnv} env @param {NodeJS.Platform} platform */
function findOnPath(env, platform) {
	const names = platform === "win32" ? ["clipey.exe", "Clipey.exe"] : ["clipey"];
	for (const dir of (env.PATH ?? env.Path ?? "").split(path.delimiter)) {
		// A relative entry would run a file of whatever folder the session was opened in.
		if (!path.isAbsolute(dir)) continue;
		for (const name of names) {
			const full = path.join(dir, name);
			if (isRunnable(full)) {
				return full;
			}
		}
	}
	return null;
}

/** @returns {string | null} */
export function findClipeyExecutable(
	platform = process.platform,
	env = process.env,
	home = homedir(),
	exists = isRunnable,
) {
	if (env.CLIPEY_EXECUTABLE) {
		if (!(platform === "win32" ? path.win32 : path.posix).isAbsolute(env.CLIPEY_EXECUTABLE)) {
			throw new Error(`CLIPEY_EXECUTABLE must be a full path: ${env.CLIPEY_EXECUTABLE}`);
		}
		if (!exists(env.CLIPEY_EXECUTABLE)) {
			const hint = /\.app[\\/]?$/.test(env.CLIPEY_EXECUTABLE)
				? " On macOS point it at Contents/MacOS/Clipey inside the .app."
				: /\.AppImage$/i.test(env.CLIPEY_EXECUTABLE)
					? " Make the AppImage executable with chmod +x."
					: "";
			throw new Error(
				`CLIPEY_EXECUTABLE is not a file that can be run: ${env.CLIPEY_EXECUTABLE}.${hint}`,
			);
		}
		return env.CLIPEY_EXECUTABLE;
	}
	for (const candidate of candidatePaths(platform, env, home)) {
		if (exists(candidate)) {
			return candidate;
		}
	}
	return findOnPath(env, platform);
}

/** A regular file this user may run. Windows has no execute bit, so there it only has to be a file. */
export function isRunnable(file) {
	try {
		if (!statSync(file).isFile()) return false;
		accessSync(file, constants.X_OK);
		return true;
	} catch {
		return false;
	}
}

function main() {
	let executable;
	try {
		executable = findClipeyExecutable();
	} catch (error) {
		process.stderr.write(`clipey-mcp: ${error.message}\n`);
		process.exit(1);
	}
	if (!executable) {
		process.stderr.write(
			[
				"clipey-mcp: Clipey is not installed, or its executable was not found.",
				"Install it from https://clipey.com.br/download/ and start a new session,",
				"or set CLIPEY_EXECUTABLE to the full path of the Clipey executable.",
				"Linux: an AppImage must be executable (chmod +x) and outside ~/Downloads",
				"(for example in ~/Applications).",
				"",
			].join("\n"),
		);
		process.exit(1);
	}
	const child = spawn(executable, ["mcp"], { stdio: "inherit", windowsHide: true });
	for (const signal of /** @type {const} */ (["SIGINT", "SIGTERM", "SIGHUP"])) {
		process.on(signal, () => child.kill(signal));
	}
	child.on("error", (error) => {
		process.stderr.write(`clipey-mcp: could not start ${executable}: ${error.message}\n`);
		process.exit(1);
	});
	child.on("exit", (code, signal) => {
		process.exit(code ?? (signal ? 1 : 0));
	});
}

if (isMain(import.meta.url)) {
	main();
}
