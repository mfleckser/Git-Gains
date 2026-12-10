import { createRun } from "@/lib/api";
import { useAppData } from "@/lib/AppDataContext";
import DateTimePicker, {
    DateTimePickerAndroid,
    type DateTimePickerChangeEvent,
} from "@react-native-community/datetimepicker";
import { router } from "expo-router";
import { useState } from "react";
import {
    KeyboardAvoidingView,
    Platform,
    SafeAreaView,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { TAG_COLORS, TAGS, type Tag } from "@/lib/runTags";

export default function NewRunScreen() {
    const [distance, setDistance] = useState("");
    const [minutes, setMinutes] = useState("");
    const [seconds, setSeconds] = useState("");
    const [tag, setTag] = useState<Tag | null>(null);
    const [notes, setNotes] = useState("");
    // null means "now": created_at is omitted and the DB default applies.
    const [runDate, setRunDate] = useState<Date | null>(null);
    const [showPicker, setShowPicker] = useState(false);
    const { refreshRuns } = useAppData();

    const handleSave = async () => {
        const dist = parseFloat(distance || "0");
        const duration = 60 * parseInt(minutes || "0") + parseInt(seconds || "0");
        await createRun(dist, duration, tag || "", notes, runDate ?? undefined);
        await refreshRuns();
        router.back();
    }

    const handleDateChange = (_: DateTimePickerChangeEvent, date: Date) => {
        // Clamp in case the picker's maximumDate went stale while open.
        const now = new Date();
        setRunDate(date > now ? now : date);
    };

    const openDatePicker = () => {
        if (Platform.OS !== "android") {
            setShowPicker((s) => !s);
            return;
        }
        // Android has no combined datetime mode: pick the date, then the time.
        const now = new Date();
        DateTimePickerAndroid.open({
            mode: "date",
            value: runDate ?? now,
            maximumDate: now,
            onValueChange: (_, date) => {
                DateTimePickerAndroid.open({
                    mode: "time",
                    value: date,
                    onValueChange: handleDateChange,
                });
            },
        });
    };

    const clearDate = () => {
        setRunDate(null);
        setShowPicker(false);
    };

    return (
        <SafeAreaView style={styles.container}>
            <KeyboardAvoidingView
                style={styles.flex}
                behavior={Platform.OS === "ios" ? "padding" : undefined}
            >
                <ScrollView
                    contentContainerStyle={styles.scroll}
                    keyboardShouldPersistTaps="handled"
                >
                    {/* Distance */}
                    <Text style={styles.label}>Distance</Text>
                    <View style={styles.distanceField}>
                        <TextInput
                            style={styles.distanceInput}
                            value={distance}
                            onChangeText={setDistance}
                            placeholder="0.00"
                            placeholderTextColor="#48484A"
                            keyboardType="decimal-pad"
                            selectTextOnFocus
                        />
                        <Text style={styles.distanceUnit}>mi</Text>
                    </View>

                    {/* Duration */}
                    <Text style={styles.label}>Duration</Text>
                    <View style={styles.durationField}>
                        <View style={styles.durationCol}>
                            <TextInput
                                style={styles.durationInput}
                                value={minutes}
                                onChangeText={setMinutes}
                                placeholder="00"
                                placeholderTextColor="#48484A"
                                keyboardType="number-pad"
                                maxLength={3}
                                selectTextOnFocus
                            />
                            <Text style={styles.durationUnit}>min</Text>
                        </View>
                        <Text style={styles.durationColon}>:</Text>
                        <View style={styles.durationCol}>
                            <TextInput
                                style={styles.durationInput}
                                value={seconds}
                                onChangeText={setSeconds}
                                placeholder="00"
                                placeholderTextColor="#48484A"
                                keyboardType="number-pad"
                                maxLength={2}
                                selectTextOnFocus
                            />
                            <Text style={styles.durationUnit}>sec</Text>
                        </View>
                    </View>

                    {/* Tag */}
                    <Text style={styles.label}>Tag (optional)</Text>
                    <View style={styles.tagRow}>
                        {TAGS.map((t) => {
                            const colors = TAG_COLORS[t];
                            const selected = tag === t;
                            return (
                                <TouchableOpacity
                                    key={t}
                                    activeOpacity={0.7}
                                    onPress={() => setTag(selected ? null : t)}
                                    style={[
                                        styles.tag,
                                        {
                                            backgroundColor: selected
                                                ? colors.bg
                                                : "#1C1C1E",
                                            borderColor: selected
                                                ? colors.text
                                                : "transparent",
                                        },
                                    ]}
                                >
                                    <Text
                                        style={[
                                            styles.tagText,
                                            { color: selected ? colors.text : "#8E8E93" },
                                        ]}
                                    >
                                        {t}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>

                    {/* Date */}
                    <Text style={styles.label}>Date (optional)</Text>
                    <View style={styles.dateRow}>
                        <TouchableOpacity
                            style={styles.dateButton}
                            onPress={openDatePicker}
                            activeOpacity={0.7}
                        >
                            <Text
                                style={[
                                    styles.dateText,
                                    !runDate && styles.dateTextPlaceholder,
                                ]}
                            >
                                {runDate
                                    ? runDate.toLocaleString(undefined, {
                                          dateStyle: "medium",
                                          timeStyle: "short",
                                      })
                                    : "Now"}
                            </Text>
                        </TouchableOpacity>
                        {runDate && (
                            <TouchableOpacity
                                onPress={clearDate}
                                activeOpacity={0.7}
                                hitSlop={8}
                            >
                                <Text style={styles.dateClear}>Reset</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                    {showPicker && Platform.OS !== "android" && (
                        <DateTimePicker
                            value={runDate ?? new Date()}
                            mode="datetime"
                            display="inline"
                            maximumDate={new Date()}
                            onValueChange={handleDateChange}
                            themeVariant="dark"
                            accentColor="#007AFF"
                            style={styles.datePicker}
                        />
                    )}

                    {/* Notes */}
                    <Text style={styles.label}>Notes (optional)</Text>
                    <TextInput
                        style={[styles.input, styles.notesInput]}
                        value={notes}
                        onChangeText={setNotes}
                        placeholder="How did the run feel?…"
                        placeholderTextColor="#48484A"
                        multiline
                    />
                </ScrollView>

                <View style={styles.footer}>
                    <TouchableOpacity
                        style={styles.saveButton}
                        onPress={handleSave}
                        activeOpacity={0.85}
                    >
                        <Text style={styles.saveButtonText}>Save Run</Text>
                    </TouchableOpacity>
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: "#000000",
    },
    flex: {
        flex: 1,
    },
    scroll: {
        padding: 16,
        paddingBottom: 40,
    },
    label: {
        fontSize: 13,
        fontWeight: "600",
        color: "#8E8E93",
        textTransform: "uppercase",
        letterSpacing: 0.5,
        marginBottom: 8,
        marginTop: 8,
    },
    input: {
        backgroundColor: "#1C1C1E",
        borderRadius: 10,
        padding: 14,
        color: "#FFFFFF",
        fontSize: 16,
        marginBottom: 16,
    },
    // Distance
    distanceField: {
        backgroundColor: "#1C1C1E",
        borderRadius: 10,
        flexDirection: "row",
        alignItems: "baseline",
        justifyContent: "center",
        paddingVertical: 18,
        marginBottom: 16,
    },
    distanceInput: {
        color: "#FFFFFF",
        fontSize: 40,
        fontWeight: "700",
        textAlign: "center",
        minWidth: 120,
        padding: 0,
    },
    distanceUnit: {
        color: "#8E8E93",
        fontSize: 20,
        fontWeight: "600",
        marginLeft: 8,
    },
    // Duration
    durationField: {
        backgroundColor: "#1C1C1E",
        borderRadius: 10,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        paddingVertical: 16,
        marginBottom: 16,
    },
    durationCol: {
        alignItems: "center",
    },
    durationInput: {
        color: "#FFFFFF",
        fontSize: 40,
        fontWeight: "700",
        textAlign: "center",
        minWidth: 80,
        padding: 0,
    },
    durationUnit: {
        color: "#8E8E93",
        fontSize: 13,
        fontWeight: "600",
        marginTop: 2,
    },
    durationColon: {
        color: "#48484A",
        fontSize: 36,
        fontWeight: "700",
        marginHorizontal: 8,
        marginBottom: 16,
    },
    // Tag
    tagRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 10,
        marginBottom: 16,
    },
    tag: {
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 10,
        borderWidth: 1,
    },
    tagText: {
        fontSize: 14,
        fontWeight: "600",
        textTransform: "capitalize",
    },
    // Date
    dateRow: {
        backgroundColor: "#1C1C1E",
        borderRadius: 10,
        flexDirection: "row",
        alignItems: "center",
        paddingRight: 14,
        marginBottom: 16,
    },
    dateButton: {
        flex: 1,
        padding: 14,
    },
    dateText: {
        color: "#FFFFFF",
        fontSize: 16,
    },
    dateTextPlaceholder: {
        color: "#8E8E93",
    },
    dateClear: {
        color: "#007AFF",
        fontSize: 15,
        fontWeight: "600",
    },
    datePicker: {
        marginTop: -8,
        marginBottom: 16,
    },
    // Notes
    notesInput: {
        minHeight: 96,
        textAlignVertical: "top",
    },
    // Footer
    footer: {
        padding: 16,
        paddingBottom: 32,
        backgroundColor: "#000000",
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: "#2C2C2E",
    },
    saveButton: {
        backgroundColor: "#007AFF",
        borderRadius: 14,
        paddingVertical: 16,
        alignItems: "center",
    },
    saveButtonText: {
        color: "#FFFFFF",
        fontSize: 17,
        fontWeight: "600",
    },
});
