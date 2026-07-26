import ActivityKit
import Foundation

// CANONICAL COPY.
//
// This file is mirrored into `targets/widget/` at prebuild time by
// `plugins/withWorkoutActivityAttributes.js`. Edit it here only — the copy is
// overwritten on every `expo prebuild`.
//
// Two copies exist because the app side of the bridge compiles as a CocoaPod
// (this local Expo module) while the widget is a separate Xcode target, and a
// pod's Swift is not visible to that target. ActivityKit matches the attributes
// by type name and Codable shape, so the two must stay byte-identical.

struct WorkoutActivityAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    var title: String
    var startedAt: Date
    var setsDone: Int
    var setsTotal: Int
    var progress: Double

    /// Nil renders the no-exercise-selected layout.
    var exerciseName: String?
    /// "Set 3 of 4"
    var setLabel: String?
    /// "185 × 8"
    var lastSetSummary: String?
    var nextExerciseName: String?

    var restStartedAt: Date?
    var restEndsAt: Date?
    /// Non-nil renders the countdown frozen at the pause point.
    var restPausedAt: Date?
  }
}
