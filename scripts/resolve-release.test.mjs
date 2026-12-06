import assert from "node:assert/strict";
import test from "node:test";
import { checkRegistry, resolveRelease } from "./resolve-release.mjs";

test("resolves a prerelease tag to its package and the next dist-tag", () => {
    const release = resolveRelease("pg-v1.0.0-beta.0");
    assert.equal(release.name, "@nqp/pg");
    assert.equal(release.directory, "pg");
    assert.equal(release.distTag, "next");
    assert.deepEqual(release.internalDependencies.map(d => d.name), ["@nqp/core", "@nqp/node", "@nqp/postgresql"]);
});

test("rejects malformed tags, unknown packages and version mismatches", () => {
    assert.throws(() => resolveRelease("v1.0.0"), /must look like/);
    assert.throws(() => resolveRelease("nope-v1.0.0-beta.0"), /unknown package/);
    assert.throws(() => resolveRelease("core-v9.9.9"), /does not match/);
});

test("registry check rejects republishing and missing internal dependencies", async () => {
    const release = { name: "@nqp/pg", version: "1.0.0-beta.0", internalDependencies: [{ name: "@nqp/core", version: "1.0.0-beta.0" }] };
    const respond = published => async url => ({ status: published.some(p => url.endsWith(p)) ? 200 : 404 });

    await assert.rejects(checkRegistry(release, respond(["%2Fpg/1.0.0-beta.0"])), /already published/);
    await assert.rejects(checkRegistry(release, respond([])), /Publish it first/);
    await checkRegistry(release, respond(["%2Fcore/1.0.0-beta.0"]));
});
