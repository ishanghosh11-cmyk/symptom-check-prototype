// Remembers which patients signed in on this phone, so testers don't retype codes. The sign-in passes are kept
// in the phone's secure storage (the iOS Keychain), not in plain files. In a web browser they go in local storage.
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import type { TestPatient } from "./api";

export interface SavedSession {
  patient: TestPatient;
  token: string;
}

const KEY = "patient_sessions_v1";

export async function loadSessions(): Promise<SavedSession[]> {
  try {
    const raw = Platform.OS === "web" ? globalThis.localStorage?.getItem(KEY) : await SecureStore.getItemAsync(KEY);
    const list = raw ? (JSON.parse(raw) as SavedSession[]) : [];
    return Array.isArray(list) ? list.filter((s) => s?.patient?.id && typeof s.token === "string") : [];
  } catch {
    return [];
  }
}

export async function saveSessions(list: SavedSession[]): Promise<void> {
  const raw = JSON.stringify(list.slice(0, 20));
  try {
    if (Platform.OS === "web") globalThis.localStorage?.setItem(KEY, raw);
    else await SecureStore.setItemAsync(KEY, raw);
  } catch {
    // Not saved: the tester types the code again next time.
  }
}
