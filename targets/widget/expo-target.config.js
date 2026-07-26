/** @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: "widget",
  name: "widget",
  displayName: "Workout",
  // Match the app rather than take the plugin's iOS 18 default, which would
  // withhold the Live Activity from anyone on 16.4–17.x.
  deploymentTarget: "16.4",
  // No `entitlements` key: a Live Activity needs none, and adding App Groups or
  // push here would make the target unsignable with a free personal team.
  frameworks: ["SwiftUI", "WidgetKit", "ActivityKit"],
};
