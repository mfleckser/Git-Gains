const { withDangerousMod } = require("expo/config-plugins");
const fs = require("fs");
const path = require("path");

const SOURCE = "modules/workout-live-activity/ios/WorkoutActivityAttributes.swift";
const DEST = "targets/widget/WorkoutActivityAttributes.generated.swift";

const BANNER = `// GENERATED FILE — DO NOT EDIT.
// Copied from ${SOURCE} by plugins/withWorkoutActivityAttributes.js on prebuild.
//
// The app side of the ActivityKit bridge compiles as a CocoaPod (the local
// workout-live-activity module) and the widget is a separate Xcode target, which
// cannot see that pod's Swift. ActivityKit matches the attributes by type name
// and Codable shape, so both targets must compile an identical definition.

`;

/**
 * Mirrors the canonical WorkoutActivityAttributes into the widget target so both
 * it and the app compile the same type. Runs before @bacons/apple-targets links
 * the target directory, so the copy is picked up in the same prebuild.
 */
const withWorkoutActivityAttributes = (config) =>
  withDangerousMod(config, [
    "ios",
    (cfg) => {
      const root = cfg.modRequest.projectRoot;
      const source = path.join(root, SOURCE);
      const dest = path.join(root, DEST);

      if (!fs.existsSync(source)) {
        throw new Error(
          `withWorkoutActivityAttributes: expected ${SOURCE} to exist. ` +
            `If the bridge module moved, update SOURCE in this plugin.`
        );
      }

      const body = fs.readFileSync(source, "utf8");
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, BANNER + body);

      return cfg;
    },
  ]);

module.exports = withWorkoutActivityAttributes;
