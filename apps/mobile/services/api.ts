import Constants from "expo-constants";
import { File } from "expo-file-system";
import { Platform } from "react-native";
import type {
  ApiErrorPayload,
  ExtractedIntent,
  IntentExtractResponse,
  SearchRestaurantsResponse,
  TimeContext,
  TranscriptionResponse,
} from "@/types/food";

function resolveApiBaseUrl(): string {
  if (process.env.EXPO_PUBLIC_API_BASE_URL) {
    return process.env.EXPO_PUBLIC_API_BASE_URL;
  }
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const hostIp = hostUri.split(":")[0];
    if (hostIp) {
      return `http://${hostIp}:8000`;
    }
  }
  return Platform.OS === "android" ? "http://10.0.2.2:8000" : "http://localhost:8000";
}

export const API_BASE_URL = resolveApiBaseUrl();

export class ApiClientError extends Error {
  code: string;
  actionHint: string | null;
  status: number;

  constructor(status: number, payload: ApiErrorPayload) {
    super(payload.message);
    this.status = status;
    this.code = payload.code || "API_ERROR";
    this.actionHint = payload.action_hint ?? null;
  }
}

async function parseError(res: Response): Promise<ApiClientError> {
  try {
    const data = await res.json();
    const detail = data?.detail ?? data;
    return new ApiClientError(res.status, {
      code: detail?.code || `HTTP_${res.status}`,
      message: detail?.message || `Request failed with status ${res.status}`,
      action_hint: detail?.action_hint ?? null,
    });
  } catch {
    return new ApiClientError(res.status, {
      code: `HTTP_${res.status}`,
      message: `Backend returned status ${res.status}`,
    });
  }
}

export async function fetchHealth(): Promise<{ status: string; time_context: TimeContext }> {
  const res = await fetch(`${API_BASE_URL}/health`);
  if (!res.ok) throw await parseError(res);
  return res.json();
}

async function uriToBase64(uri: string): Promise<string> {
  if (Platform.OS !== "web") {
    const file = new File(uri);
    return file.base64();
  }
  const response = await fetch(uri);
  const blob = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") {
        const commaIdx = reader.result.indexOf(",");
        resolve(commaIdx >= 0 ? reader.result.slice(commaIdx + 1) : reader.result);
      } else {
        reject(new Error("Failed to encode recorded audio."));
      }
    };
    reader.onerror = () => reject(new Error("Failed to read recorded audio."));
    reader.readAsDataURL(blob);
  });
}

export async function transcribeAudioUri(
  uri: string,
  mimeType = "audio/m4a"
): Promise<TranscriptionResponse> {
  const audioBase64 = await uriToBase64(uri);
  const ext = mimeType.includes("wav") ? "wav" : "m4a";

  const res = await fetch(`${API_BASE_URL}/api/v1/transcribe/base64`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      audio_base64: audioBase64,
      filename: `recording.${ext}`,
      mime_type: mimeType,
    }),
  });
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function extractIntent(params: {
  text: string;
  sessionId?: string | null;
  isRefinement?: boolean;
  defaultLocation?: string | null;
}): Promise<IntentExtractResponse> {
  const res = await fetch(`${API_BASE_URL}/api/v1/intent/extract`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text: params.text,
      session_id: params.sessionId ?? null,
      is_refinement: params.isRefinement ?? false,
      default_location: params.defaultLocation ?? null,
    }),
  });
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function searchRestaurants(params: {
  sessionId?: string | null;
  preferences: ExtractedIntent;
  refinementText?: string | null;
  swiggyToken?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}): Promise<SearchRestaurantsResponse> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (params.swiggyToken) {
    headers["X-Swiggy-Token"] = params.swiggyToken;
  }

  const res = await fetch(`${API_BASE_URL}/api/v1/restaurants/search`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      session_id: params.sessionId ?? null,
      preferences: params.preferences,
      refinement_text: params.refinementText ?? null,
      latitude: params.latitude ?? null,
      longitude: params.longitude ?? null,
    }),
  });
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function startSwiggyOAuth(redirectUri?: string): Promise<{
  authorize_url: string;
  state: string;
  code_verifier: string;
  client_id: string;
  redirect_uri: string;
}> {
  const qs = redirectUri ? `?redirect_uri=${encodeURIComponent(redirectUri)}` : "";
  const res = await fetch(`${API_BASE_URL}/api/v1/auth/swiggy/start${qs}`);
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function fetchSwiggyOAuthStatus(
  state?: string
): Promise<{ connected: boolean; access_token: string | null }> {
  const qs = state ? `?state=${encodeURIComponent(state)}` : "";
  const res = await fetch(`${API_BASE_URL}/api/v1/auth/swiggy/status${qs}`);
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function exchangeSwiggyToken(params: {
  code: string;
  state?: string;
}): Promise<{ access_token: string }> {
  const res = await fetch(`${API_BASE_URL}/api/v1/auth/swiggy/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      code: params.code,
      state: params.state ?? null,
    }),
  });
  if (!res.ok) throw await parseError(res);
  return res.json();
}
