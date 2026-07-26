import ActivityKit
import ExpoModulesCore

/// Props as they arrive from JS. Timestamps cross as epoch milliseconds because
/// that is what survives the JS bridge cleanly; they become `Date`s here.
struct WorkoutActivityProps: Record {
  @Field var title: String = "Workout"
  @Field var startedAtMs: Double = 0
  @Field var setsDone: Int = 0
  @Field var setsTotal: Int = 0
  @Field var progress: Double = 0

  @Field var exerciseName: String?
  @Field var setLabel: String?
  @Field var lastSetSummary: String?
  @Field var nextExerciseName: String?

  @Field var restStartedAtMs: Double?
  @Field var restEndsAtMs: Double?
  @Field var restPausedAtMs: Double?
}

private func date(fromMs ms: Double?) -> Date? {
  guard let ms, ms > 0 else { return nil }
  return Date(timeIntervalSince1970: ms / 1000)
}

private func contentState(from props: WorkoutActivityProps) -> WorkoutActivityAttributes.ContentState {
  WorkoutActivityAttributes.ContentState(
    title: props.title,
    startedAt: date(fromMs: props.startedAtMs) ?? Date(),
    setsDone: props.setsDone,
    setsTotal: props.setsTotal,
    progress: props.progress,
    exerciseName: props.exerciseName,
    setLabel: props.setLabel,
    lastSetSummary: props.lastSetSummary,
    nextExerciseName: props.nextExerciseName,
    restStartedAt: date(fromMs: props.restStartedAtMs),
    restEndsAt: date(fromMs: props.restEndsAtMs),
    restPausedAt: date(fromMs: props.restPausedAtMs)
  )
}

/// Nudges the system to re-render when the rest timer runs out, so the banner
/// can switch out of its counting-down state without the app being awake.
private func staleDate(for props: WorkoutActivityProps) -> Date? {
  guard props.restPausedAtMs == nil else { return nil }
  return date(fromMs: props.restEndsAtMs)
}

private func activity(withId id: String) -> Activity<WorkoutActivityAttributes>? {
  Activity<WorkoutActivityAttributes>.activities.first { $0.id == id }
}

public class WorkoutLiveActivityModule: Module {
  public func definition() -> ModuleDefinition {
    Name("WorkoutLiveActivity")

    Function("areActivitiesEnabled") { () -> Bool in
      ActivityAuthorizationInfo().areActivitiesEnabled
    }

    /// Ids of activities still running, including ones started by a previous
    /// launch that was killed.
    Function("getActivityIds") { () -> [String] in
      Activity<WorkoutActivityAttributes>.activities.map { $0.id }
    }

    AsyncFunction("start") { (props: WorkoutActivityProps) -> String in
      guard ActivityAuthorizationInfo().areActivitiesEnabled else {
        throw LiveActivitiesDisabledException()
      }
      do {
        let activity = try Activity.request(
          attributes: WorkoutActivityAttributes(),
          content: .init(state: contentState(from: props), staleDate: staleDate(for: props))
        )
        return activity.id
      } catch {
        throw StartActivityException(error.localizedDescription)
      }
    }

    AsyncFunction("update") { (id: String, props: WorkoutActivityProps) in
      guard let activity = activity(withId: id) else { return }
      await activity.update(.init(state: contentState(from: props), staleDate: staleDate(for: props)))
    }

    /// `lingerSeconds` of nil dismisses immediately; otherwise the finished
    /// banner stays up for that long.
    AsyncFunction("end") { (id: String, props: WorkoutActivityProps?, lingerSeconds: Double?) in
      guard let activity = activity(withId: id) else { return }
      let policy: ActivityUIDismissalPolicy =
        lingerSeconds.map { .after(Date().addingTimeInterval($0)) } ?? .immediate
      let content = props.map {
        ActivityContent(state: contentState(from: $0), staleDate: nil)
      }
      await activity.end(content, dismissalPolicy: policy)
    }

    AsyncFunction("endAll") {
      for activity in Activity<WorkoutActivityAttributes>.activities {
        await activity.end(nil, dismissalPolicy: .immediate)
      }
    }
  }
}

private class LiveActivitiesDisabledException: Exception {
  override var reason: String {
    "Live Activities are disabled for this app in Settings."
  }
}

private class StartActivityException: GenericException<String> {
  override var reason: String {
    "Failed to start Live Activity: \(param)"
  }
}
