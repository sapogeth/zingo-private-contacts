"use strict";
const path = require("node:path");
const webpack = require("webpack");

const project = path.resolve(__dirname, "../..");
const destination = process.argv[2] ? path.resolve(process.argv[2]) : path.join(project, "demo/assets");
webpack(
  {
    mode: "production",
    target: "web",
    context: project,
    entry: "./packages/zcash-trust/browser/entry.js",
    devtool: false,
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
