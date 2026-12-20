"use strict";
const path = require("node:path");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");

const project = path.resolve(__dirname, "../..");
const packageRoot = path.join(project, "packages/zcash-trust");
const webpack = createRequire(path.join(packageRoot, "package.json"))("webpack");
assert.deepEqual(
  fs.readFileSync(path.join(packageRoot, "contact-context.js")),
  fs.readFileSync(path.join(project, "public/contactTrustContext.js")),
  "Wallet and SDK contact policy modules differ",
);
const destination = process.argv[2] ? path.resolve(process.argv[2]) : path.join(project, "demo/assets");
webpack(
  {
    mode: "production",
    target: "web",
    context: project,
    entry: "./packages/zcash-trust/browser/entry.js",
    devtool: false,
    module: { rules: [{ test: /\.wasm$/, type: "asset/inline" }] },
    output: { path: destination, filename: "trust-layer.js" },
  },
  (error, report) => {
    if (error || report.hasErrors()) {
      console.error(error ?? report.toString({ all: false, errors: true }));
      process.exitCode = 1;
      return;
    }
    console.log(report.toString({ all: false, assets: true, warnings: true }));
  },
);
