import { requireNativeModule } from "expo-modules-core";
import { Platform } from "react-native";
import type { WorkoutActivityProps } from "@/lib/liveActivityProps";

type WorkoutLiveActivityModule = {
  areActivitiesEnabled(): boolean;
  getActivityIds(): string[];
  start(props: WorkoutActivityProps): Promise<string>;
  update(id: string, props: WorkoutActivityProps): Promise<void>;
  /** `lingerSeconds` of null dismisses the banner immediately. */
  end(
    id: string,
    props: WorkoutActivityProps | null,
    lingerSeconds: number | null
  ): Promise<void>;
  endAll(): Promise<void>;
};

/**
 * Null on anything but iOS, and on iOS builds where the native module is absent
 * (Expo Go, or a dev client built before the widget target existed).
 */
const native: WorkoutLiveActivityModule | null =
  Platform.OS === "ios"
    ? (() => {
        try {
          return requireNativeModule<WorkoutLiveActivityModule>("WorkoutLiveActivity");
        } catch {
          return null;
        }
      })()
    : null;

export default native;
