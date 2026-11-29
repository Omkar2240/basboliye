import React, { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { AppHeader } from "@/components/AppHeader";
import { ErrorBanner } from "@/components/ErrorBanner";
import { WaveformBars } from "@/components/WaveformBars";
import { useAppState } from "@/context/AppStateContext";
import { ApiClientError, extractIntent, transcribeAudioUri } from "@/services/api";
import { SANS_FONT, SERIF_FONT } from "@/theme/tokens";

export default function VoiceScreen() {
  const router = useRouter();
  const {
    theme,
    sessionId,
    setSessionId,
    setTranscript,
    setIntent,
    setTimeContext,
    detectedArea,
  } = useAppState();

  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(audioRecorder);
  const isRecording = recorderState.isRecording;

  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [editableText, setEditableText] = useState("");
  const [providerLabel, setProviderLabel] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [error, setError] = useState<{
    title: string;
    message: string;
    actionHint?: string | null;
  } | null>(null);

  const startRecording = async () => {
    setError(null);
    setEditableText("");
    setProviderLabel(null);
    try {
      const perm = await AudioModule.requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setError({
          title: "Microphone permission required",
          message: "basboliye needs microphone access to record your voice.",
          actionHint: "Enable microphone permission in your device or browser settings.",
        });
        return;
      }

      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });

      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();
    } catch (err) {
      setError({
        title: "Could not start recording",
        message: err instanceof Error ? err.message : "Microphone initialization failed.",
      });
    }
  };

  const stopRecordingAndTranscribe = async () => {
    setIsTranscribing(true);
    setError(null);

    try {
      await audioRecorder.stop();
      const uri = audioRecorder.uri;

      if (!uri) {
        setError({
          title: "Recording missing",
          message: "No audio file was captured.",
          actionHint: "Tap Speak Again and speak clearly.",
        });
        return;
      }

      const result = await transcribeAudioUri(uri, "audio/m4a");
      setEditableText(result.transcript);
      setProviderLabel(result.provider === "sarvam_ws" ? "Sarvam Realtime WS" : "Sarvam REST");
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError({
          title: "Sarvam AI transcription failed",
          message: err.message,
          actionHint: err.actionHint,
        });
      } else {
        setError({
          title: "Transcription error",
          message: err instanceof Error ? err.message : "Could not reach transcription server.",
        });
      }
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleConfirm = async () => {
    const trimmed = editableText.trim();
    if (!trimmed) return;
    setIsExtracting(true);
    setError(null);
    try {
      const res = await extractIntent({
        text: trimmed,
        sessionId,
        defaultLocation: detectedArea,
      });
      setTranscript(trimmed);
      setSessionId(res.session_id);
      setIntent(res.intent);
      setTimeContext(res.time_context);
      router.push("/confirm");
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError({
          title: "Intent extraction failed",
          message: err.message,
          actionHint: err.actionHint,
        });
      } else {
        setError({
          title: "Network error",
          message: "Could not reach Inception Labs extraction endpoint.",
        });
      }
    } finally {
      setIsExtracting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={["top"]}>
      <AppHeader showBack onError={setError} />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={[styles.title, { color: theme.ink }]}>
          {isRecording ? "Listening..." : isTranscribing ? "Transcribing..." : "Speak your craving"}
        </Text>

        <View style={[styles.recorderCard, { backgroundColor: theme.pillDark }]}>
          <WaveformBars active={isRecording || isTranscribing} color="#6EE7B7" barCount={13} height={40} />

          <Pressable
            onPress={isRecording ? stopRecordingAndTranscribe : startRecording}
            disabled={isTranscribing}
            style={({ pressed }) => [
              styles.recordBtn,
              {
                backgroundColor: isRecording ? "#EF4444" : theme.lilac,
                opacity: isTranscribing ? 0.6 : pressed ? 0.85 : 1,
              },
            ]}
          >
            {isTranscribing ? (
              <ActivityIndicator size="large" color={theme.lilacInk} />
            ) : (
              <Ionicons
                name={isRecording ? "stop" : "mic"}
                size={32}
                color={isRecording ? "#FFFFFF" : theme.lilacInk}
              />
            )}
          </Pressable>

          <Text style={styles.hint}>
            {isRecording
              ? "Tap stop when you finish speaking"
              : isTranscribing
              ? "Processing via Sarvam AI..."
              : "Tap mic to record (English, Hindi, Marathi, Hinglish)"}
          </Text>
        </View>

        {error ? (
          <ErrorBanner
            title={error.title}
            message={error.message}
            actionHint={error.actionHint}
            actionLabel="Speak Again"
            onAction={startRecording}
          />
        ) : null}

        {editableText ? (
          <View
            style={[
              styles.transcriptCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.cardHeader}>
              <Text style={[styles.label, { color: theme.inkMuted }]}>TRANSCRIPTION</Text>
              {providerLabel ? (
                <Text style={[styles.providerBadge, { color: theme.forest }]}>
                  {providerLabel}
                </Text>
              ) : null}
            </View>

            <TextInput
              value={editableText}
              onChangeText={setEditableText}
              editable={isEditing}
              multiline
              style={[
                styles.transcriptInput,
                {
                  color: theme.ink,
                  backgroundColor: isEditing ? theme.surfaceElevated : "transparent",
                  borderColor: isEditing ? theme.forest : "transparent",
                },
              ]}
            />

            <View style={styles.actionsRow}>
              <Pressable
                onPress={handleConfirm}
                disabled={isExtracting}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { backgroundColor: theme.lilac, opacity: pressed || isExtracting ? 0.8 : 1 },
                ]}
              >
                {isExtracting ? (
                  <ActivityIndicator size="small" color={theme.lilacInk} />
                ) : (
                  <Text style={[styles.primaryText, { color: theme.lilacInk }]}>Confirm</Text>
                )}
              </Pressable>

              <Pressable
                onPress={() => setIsEditing((v) => !v)}
                style={[styles.secondaryBtn, { borderColor: theme.border }]}
              >
                <Text style={[styles.secondaryText, { color: theme.ink }]}>
                  {isEditing ? "Done" : "Edit"}
                </Text>
              </Pressable>

              <Pressable
                onPress={startRecording}
                style={[styles.secondaryBtn, { borderColor: theme.border }]}
              >
                <Text style={[styles.secondaryText, { color: theme.ink }]}>Speak Again</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: {
    padding: 20,
    gap: 20,
    maxWidth: 680,
    width: "100%",
    alignSelf: "center",
  },
  title: {
    fontFamily: SERIF_FONT,
    fontSize: 30,
    fontWeight: "600",
    textAlign: "center",
  },
  recorderCard: {
    borderRadius: 28,
    paddingVertical: 32,
    paddingHorizontal: 20,
    alignItems: "center",
    gap: 20,
  },
  recordBtn: {
    width: 82,
    height: 82,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  hint: {
    fontFamily: SANS_FONT,
    color: "#D1D5DB",
    fontSize: 13,
    textAlign: "center",
  },
  transcriptCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  label: {
    fontFamily: SANS_FONT,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  providerBadge: {
    fontFamily: SANS_FONT,
    fontSize: 12,
    fontWeight: "600",
  },
  transcriptInput: {
    fontFamily: SANS_FONT,
    fontSize: 17,
    lineHeight: 24,
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
    minHeight: 72,
  },
  actionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  primaryBtn: {
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 999,
  },
  primaryText: {
    fontFamily: SANS_FONT,
    fontSize: 14,
    fontWeight: "700",
  },
  secondaryBtn: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  secondaryText: {
    fontFamily: SANS_FONT,
    fontSize: 14,
    fontWeight: "600",
  },
});
