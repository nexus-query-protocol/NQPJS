import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const TAG_PATTERN = /^([a-z][a-z0-9-]*)-v(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/;
const REGISTRY = "https://registry.npmjs.org";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function readManifest(root, directory) {
    const file = join(root, "packages", directory, "package.json");
    if (!existsSync(file)) {
        throw new Error(`Release tag refers to unknown package directory 'packages/${directory}'.`);
    }
    return JSON.parse(readFileSync(file, "utf8"));
}

/** Maps a release tag (`<package-dir>-v<version>`) to the single package to publish. */
export function resolveRelease(tag, root = repositoryRoot) {
    const match = TAG_PATTERN.exec(tag);
    if (!match) {
        throw new Error(`Release tag '${tag}' must look like '<package-dir>-v<version>', e.g. 'core-v1.0.0-beta.0'.`);
    }

    const [, directory, version] = match;
    const manifest = readManifest(root, directory);

    if (manifest.private) throw new Error(`${manifest.name} is private and cannot be published.`);
    if (manifest.version !== version) {
        throw new Error(`Tag version ${version} does not match ${manifest.name} version ${manifest.version}.`);
    }

    const internalDependencies = Object.entries(manifest.dependencies ?? {})
        .filter(([, range]) => String(range).startsWith("workspace:"))
        .map(([name]) => {
            const dependencyDirectory = name.replace(/^@nqp\//, "");
            return { name, version: readManifest(root, dependencyDirectory).version };
        });

    return {
        directory,
        name: manifest.name,
        version,
        distTag: version.includes("-") ? "next" : "latest",
        internalDependencies,
    };
}

async function versionExists(name, version, fetchImpl) {
    const response = await fetchImpl(`${REGISTRY}/${name.replace("/", "%2F")}/${version}`);
    if (response.status === 200) return true;
    if (response.status === 404) return false;
    throw new Error(`Registry lookup for ${name}@${version} failed with status ${response.status}.`);
}

/** Rejects a republish and a package whose internal dependencies are not on npm yet. */
export async function checkRegistry(release, fetchImpl = fetch) {
    if (await versionExists(release.name, release.version, fetchImpl)) {
        throw new Error(`${release.name}@${release.version} is already published.`);
    }
    for (const dependency of release.internalDependencies) {
        if (!(await versionExists(dependency.name, dependency.version, fetchImpl))) {
            throw new Error(
                `${release.name} depends on ${dependency.name}@${dependency.version}, which is not on npm. Publish it first.`,
            );
        }
    }
}

async function main() {
    const tag = process.argv[2];
    if (!tag) throw new Error("Usage: node scripts/resolve-release.mjs <tag> [--check-registry]");

    const release = resolveRelease(tag);
    if (process.argv.includes("--check-registry")) await checkRegistry(release);

    const lines = [`directory=${release.directory}`, `name=${release.name}`, `version=${release.version}`, `dist_tag=${release.distTag}`];
    console.log(lines.join("\n"));
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${lines.join("\n")}\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main().catch(error => {
        console.error(error instanceof Error ? error.message : String(error));
        process.exit(1);
    });
}
