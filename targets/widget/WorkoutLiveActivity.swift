import ActivityKit
import SwiftUI
import WidgetKit

private enum Palette {
  static let blue = Color(red: 0.04, green: 0.52, blue: 1.0)
  static let green = Color(red: 0.19, green: 0.82, blue: 0.35)
  static let grey = Color(red: 0.56, green: 0.56, blue: 0.58)
}

/// Live Activities are capped at 8 hours, so the upper bound only has to outlast
/// the activity itself for the count-up to keep running.
private let maxWorkoutDuration: TimeInterval = 8 * 60 * 60

private extension WorkoutActivityAttributes.ContentState {
  var isResting: Bool { restStartedAt != nil && restEndsAt != nil }
  var isRestPaused: Bool { restPausedAt != nil }

  var setsText: String { "\(setsDone)/\(setsTotal) sets" }

  var elapsedRange: ClosedRange<Date> {
    startedAt...startedAt.addingTimeInterval(maxWorkoutDuration)
  }

  /// Built defensively: `ClosedRange` traps when lower > upper, which can happen
  /// after the rest timer is adjusted down past its own start.
  var restRange: ClosedRange<Date>? {
    guard let start = restStartedAt, let end = restEndsAt else { return nil }
    return min(start, end)...end
  }
}

/// Counts up from the start of the workout. Rendered natively by SwiftUI, so it
/// keeps ticking on the Lock Screen with no app process running.
private struct ElapsedTimer: View {
  let state: WorkoutActivityAttributes.ContentState
  let size: CGFloat
  var color: Color = Palette.green
  /// Pass false where the timer is right-aligned. Reserving room for the hours
  /// field leaves the glyphs floating inside an over-wide frame, so a trailing
  /// timer looks detached from the edge. Minutes simply run past 60.
  var showsHours: Bool = true

  var body: some View {
    Text(timerInterval: state.elapsedRange, countsDown: false, showsHours: showsHours)
      .font(.system(size: size, weight: .medium).monospacedDigit())
      .foregroundStyle(color)
  }
}

/// Counts the rest period down. `pauseTime` freezes the display at the moment
/// the user paused, which is why pausing needs no further updates either.
private struct RestTimer: View {
  let state: WorkoutActivityAttributes.ContentState
  let size: CGFloat

  var body: some View {
    if let range = state.restRange {
      // showsHours defaults to true, which reserves width for "H:MM:SS" while
      // only ever drawing "2:30" — the glyphs then sit left inside an over-wide
      // frame and the timer looks like it isn't right-aligned. Rest is always
      // well under an hour, so drop the hours field.
      Text(
        timerInterval: range,
        pauseTime: state.restPausedAt,
        countsDown: true,
        showsHours: false
      )
      .font(.system(size: size, weight: .semibold).monospacedDigit())
      .foregroundStyle(state.isRestPaused ? Palette.grey : Palette.blue)
    }
  }
}

/// The single value shown when the Dynamic Island is collapsed: rest if there is
/// any, otherwise how long you have been training.
private struct GlanceTimer: View {
  let state: WorkoutActivityAttributes.ContentState
  var size: CGFloat = 15

  var body: some View {
    if state.isResting {
      RestTimer(state: state, size: size)
    } else {
      ElapsedTimer(state: state, size: size, showsHours: false)
    }
  }
}

private struct LockScreenBanner: View {
  let state: WorkoutActivityAttributes.ContentState

  var body: some View {
    if let exerciseName = state.exerciseName {
      VStack(alignment: .leading, spacing: 6) {
        HStack(spacing: 6) {
          Text(state.title)
          Text("·")
          ElapsedTimer(state: state, size: 12, color: Palette.grey)
          Spacer()
          Text(state.setsText)
        }
        .font(.caption)
        .foregroundStyle(Palette.grey)

        // The timer gets an explicit width with trailing alignment. Its intrinsic
        // width cannot be trusted — SwiftUI can't measure a live timer's glyphs,
        // so `fixedSize()` reports something enormous and pushes the rest of the
        // row off the banner entirely.
        HStack(alignment: .center, spacing: 12) {
          VStack(alignment: .leading, spacing: 2) {
            Text(exerciseName)
              .font(.title3.bold())
              .foregroundStyle(.white)
              .lineLimit(1)
            HStack(spacing: 6) {
              if let setLabel = state.setLabel {
                Text(setLabel)
              }
              if state.setLabel != nil, state.lastSetSummary != nil {
                Text("·")
              }
              if let lastSet = state.lastSetSummary {
                Text("Last \(lastSet)")
              }
            }
            .font(.caption)
            .foregroundStyle(Palette.grey)
            .lineLimit(1)
          }

          Spacer(minLength: 8)

          Group {
            if state.isResting {
              RestTimer(state: state, size: 36)
            } else {
              ElapsedTimer(state: state, size: 36, showsHours: false)
            }
          }
          .frame(width: 130, alignment: .trailing)
        }
      }
      .padding(16)
      // Without this the VStack sizes to its content and the whole block sits
      // clustered to the left of the banner.
      .frame(maxWidth: .infinity, alignment: .leading)
    } else {
      VStack(alignment: .leading, spacing: 8) {
        HStack {
          Text(state.title)
            .font(.headline)
            .foregroundStyle(.white)
            .lineLimit(1)
          Spacer()
          ElapsedTimer(state: state, size: 17)
        }

        ProgressView(value: state.progress)
          .tint(Palette.blue)

        HStack {
          Text(state.setsText)
          Spacer()
          if let next = state.nextExerciseName {
            Text("Up next · \(next)").lineLimit(1)
          }
        }
        .font(.caption)
        .foregroundStyle(Palette.grey)
      }
      .padding(16)
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}

struct WorkoutLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: WorkoutActivityAttributes.self) { context in
      LockScreenBanner(state: context.state)
        .activityBackgroundTint(Color.black.opacity(0.75))
        .activitySystemActionForegroundColor(.white)
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          VStack(alignment: .leading, spacing: 2) {
            Text(context.state.exerciseName ?? context.state.title)
              .font(.headline)
              .foregroundStyle(.white)
              .lineLimit(1)
            Text(context.state.setLabel ?? context.state.setsText)
              .font(.caption)
              .foregroundStyle(Palette.grey)
          }
          .padding(.leading, 4)
        }
        DynamicIslandExpandedRegion(.trailing) {
          GlanceTimer(state: context.state, size: 28)
            .padding(.trailing, 4)
        }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(alignment: .leading, spacing: 4) {
            ProgressView(value: context.state.progress)
              .tint(Palette.blue)
            Text(
              context.state.nextExerciseName.map {
                "\(context.state.setsText) · Up next \($0)"
              } ?? context.state.setsText
            )
            .font(.caption)
            .foregroundStyle(Palette.grey)
            .lineLimit(1)
          }
          .padding(.horizontal, 4)
        }
      } compactLeading: {
        Image(systemName: "figure.strengthtraining.traditional")
          .foregroundStyle(Palette.green)
      } compactTrailing: {
        GlanceTimer(state: context.state)
      } minimal: {
        GlanceTimer(state: context.state, size: 13)
      }
      .widgetURL(URL(string: "learnexpo://workout/active"))
    }
  }
}
