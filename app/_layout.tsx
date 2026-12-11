import ErrorBoundary from "@/components/ErrorBoundary";
import { AppDataProvider, useAppData } from "@/lib/AppDataContext";
import { WorkoutProvider } from "@/lib/WorkoutContext";
import { supabase } from "@/lib/supabase";
import { Stack } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";

function AppReadyGate() {
  const { loading } = useAppData();
  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: "#000000", justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator color="#007AFF" />
      </View>
    );
  }
  return (
    <WorkoutProvider>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: "#1C1C1E" },
          headerTintColor: "#FFFFFF",
          headerTitleStyle: { fontWeight: "600" },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ title: "Home", headerShown: false }} />
        <Stack.Screen name="select-template" options={{ title: "Select Template", presentation: "modal" }} />
        <Stack.Screen name="workout" options={{ headerShown: false }} />
      </Stack>
    </WorkoutProvider>
  );
}

export default function RootLayout() {
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          const { error } = await supabase.auth.signInWithPassword({
            email: process.env.EXPO_PUBLIC_USER_EMAIL!,
            password: process.env.EXPO_PUBLIC_USER_PASSWORD!,
          });
          if (error) {
            console.error(error);
            return;
          }
        }
        if (!cancelled) setAuthReady(true);
      } catch (error) {
        console.error(error);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (!authReady) {
    return (
      <View style={{ flex: 1, backgroundColor: "#000000", justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator color="#007AFF" />
      </View>
    );
  }

  return (
    <ErrorBoundary>
      <AppDataProvider>
        <AppReadyGate />
      </AppDataProvider>
    </ErrorBoundary>
  );
}
