import { useWorkout } from "@/lib/WorkoutContext";
import { REST_TIME_S, restRemainingMs } from "@/lib/workoutReducer";
import { Ionicons } from "@expo/vector-icons";
import { setAudioModeAsync, useAudioPlayer } from "expo-audio";
import { useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, Vibration, View } from "react-native";

const completeSound = require("../../../assets/audio/rest_complete.mp3");

// Re-asserted right before every playback rather than once at import, since the
// OS can reclaim/reset the session (calls, other apps, route changes) mid-workout.
const applyAudioMode = () =>
  setAudioModeAsync({
    playsInSilentMode: true,
    shouldPlayInBackground: true,
    interruptionMode: 'duckOthers'
  });

// Module-scoped (not a per-instance ref) so navigating away from an exercise
// screen after rest completes and back in doesn't re-fire the alert for the
// same already-alerted rest period.
let lastAlertedRestEndsAt: number | null = null;

const formatTime = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export default function RestTimer() {
  const { active, startRest, pauseRest, resumeRest, adjustRest } = useWorkout();

  // Re-sampled once a second to repaint the countdown. The timer itself is a
  // deadline in WorkoutContext, so it stays correct across nav and backgrounding.
  const [now, setNow] = useState(() => Date.now());
  const player = useAudioPlayer(completeSound);

  const rest = active?.rest ?? null;
  const restPaused = rest === null || rest.pausedAt !== null;
  const remainingMs = rest ? restRemainingMs(rest, now) : REST_TIME_S * 1000;
  const remainingS = Math.ceil(remainingMs / 1000);

  useEffect(() => {
    if (restPaused) return;
    // Depends on `rest` so a resume or a freshly started timer resamples the
    // clock right away rather than rendering a stale value for up to a second.
    const resync = setTimeout(() => setNow(Date.now()), 0);
    const intervalRef = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearTimeout(resync);
      clearInterval(intervalRef);
    };
  }, [restPaused, rest]);

  // Fire once per rest period, on the tick where it hits zero. Only works while
  // this screen is mounted and the app is foregrounded.
  useEffect(() => {
    if (!rest || remainingMs > 0) return;
    if (lastAlertedRestEndsAt === rest.endsAt) return;
    lastAlertedRestEndsAt = rest.endsAt;
    Vibration.vibrate([800, 800, 800]);
    (async () => {
      try {
        await applyAudioMode();
        await player.seekTo(0);
        player.play();
      } catch (err) {
        console.warn("Failed to play rest-complete sound", err);
      }
    })();
  }, [rest, remainingMs, player]);

  const onToggleRest = () => {
    if (rest === null) startRest();
    else if (rest.pausedAt !== null) resumeRest();
    else pauseRest();
  };

  return (
    <View style={styles.restTimerContainer}>
      <TouchableOpacity
        onPress={onToggleRest}
        activeOpacity={0.7}
        style={styles.restTimerPauseButton}
      >
        <Ionicons name={restPaused ? "play" : "pause"} size={16} style={{color: "#007AFF"}}/>
      </TouchableOpacity>
      <Text style={styles.restTimerText}>{formatTime(remainingS)}</Text>
      <View style={{display: "flex", flexDirection: "row"}}>
        <TouchableOpacity
          onPress={() => adjustRest(-30)}
          activeOpacity={0.7}
        >
          <Text style={styles.adjustTimerButton}>-30</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => adjustRest(30)}
          activeOpacity={0.7}
        >
          <Text style={styles.adjustTimerButton}>+30</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  restTimerContainer: {
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    margin: 18
  },
  restTimerPauseButton: {
    color: "#007AFF",
    marginHorizontal: 10,
    width: 100,
    backgroundColor: "#2C2C2E",
    alignItems: "center",
    padding: 10,
    borderRadius: 10,
    borderColor: "#3C3C3E",
    borderWidth: 1
  },
  restTimerText: {
    flex: 1,
    textAlign: "center",
    fontSize: 25,
    color: "#007AFF",
    fontWeight: 500,
    borderLeftWidth: 1,
    borderRightWidth: 1
  },
  adjustTimerButton: {
    fontSize: 15,
    color: "#007AFF",
    fontWeight: 300,
    marginHorizontal: 5,
    backgroundColor: "#2C2C2E",
    width: 50,
    height: 40,
    borderRadius: 999,
    textAlign: "center",
    paddingVertical: 10,
    borderColor: "#3C3C3E",
    borderWidth: 1
  },
});
