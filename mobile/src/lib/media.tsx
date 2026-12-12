// Photos and videos a patient adds to a visit (a rash, a cut, a swollen ankle). Used on the visit review step
// (picked, then sent with the visit) and on the visit page (sent right away).
import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import { Image, Platform, Pressable, Text, View } from "react-native";
import { attachmentSource, type Attachment, type PickedMedia } from "./api";
import { Button, colors } from "./ui";

export const MAX_PER_VISIT = 10;
const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

const OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ["images", "videos"],
  quality: 0.7, // smaller photos send faster and still show detail
  videoMaxDuration: 60,
  videoQuality: ImagePicker.UIImagePickerControllerQualityType.Medium,
  videoExportPreset: ImagePicker.VideoExportPreset.MediumQuality,
  // iPhone photos come out as JPEG so every computer can open them.
  preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
};

function toPicked(a: ImagePicker.ImagePickerAsset, i: number): PickedMedia {
  const kind = a.type === "video" ? "video" : "photo";
  const mime = a.mimeType ?? (kind === "video" ? "video/mp4" : "image/jpeg");
  const ext = mime.split("/")[1]?.replace("quicktime", "mov").replace("jpeg", "jpg") ?? "bin";
  return { uri: a.uri, kind, mime, name: a.fileName ?? `${kind}-${Date.now()}-${i}.${ext}`, size: a.fileSize, file: a.file };
}

/**
 * Opens the camera or the photo library. Returns what was picked (empty if the patient cancelled), or an
 * error message to show (no permission, file too big).
 */
export async function pickMedia(from: "camera" | "library", room: number): Promise<{ picked: PickedMedia[]; error?: string }> {
  if (room <= 0) return { picked: [], error: `You can add up to ${MAX_PER_VISIT} photos or videos to one visit.` };
  if (from === "camera") {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return { picked: [], error: "To take a photo, allow camera access for this app in your phone's Settings." };
  }
  let result: ImagePicker.ImagePickerResult;
  try {
    result =
      from === "camera"
        ? await ImagePicker.launchCameraAsync(OPTIONS)
        : await ImagePicker.launchImageLibraryAsync({ ...OPTIONS, allowsMultipleSelection: true, selectionLimit: room });
  } catch {
    return { picked: [], error: from === "camera" ? "The camera isn't available on this device." : "Couldn't open your photos." };
  }
  if (result.canceled) return { picked: [] };
  const all = result.assets.slice(0, room).map(toPicked);
  const ok = all.filter((m) => !m.size || m.size <= (m.kind === "video" ? MAX_VIDEO_BYTES : MAX_PHOTO_BYTES));
  const error =
    ok.length < all.length ? "Some were too big to send. Videos can be about a minute long (50 MB), photos up to 15 MB." : undefined;
  return { picked: ok, error };
}

/** "Take a photo or video" and "Choose from library" buttons. */
export function AddMediaButtons({ onPick, room, busy }: { onPick: (from: "camera" | "library") => void; room: number; busy?: boolean }) {
  return (
    <View style={{ gap: 8 }}>
      {Platform.OS !== "web" && (
        <Button kind="secondary" icon="📷" title="Take a photo or video" disabled={room <= 0} busy={busy} onPress={() => onPick("camera")} />
      )}
      <Button kind="secondary" icon="🖼" title="Choose from my photos" disabled={room <= 0 || busy} onPress={() => onPick("library")} />
    </View>
  );
}

const TILE = 96;

function VideoTile({ label }: { label?: string }) {
  return (
    <View style={{ width: TILE, height: TILE, borderRadius: 12, backgroundColor: "#0b1220", alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: "#fff", fontSize: 26 }}>▶</Text>
      {label && <Text style={{ color: "#cbd5e1", fontSize: 11, marginTop: 2 }}>{label}</Text>}
    </View>
  );
}

/** One saved photo, loaded with the patient's sign-in (the server won't show it to anyone else). */
function SavedPhoto({ caseId, attId }: { caseId: string; attId: string }) {
  const src = attachmentSource(caseId, attId);
  const auth = src.headers?.authorization;
  const [webUri, setWebUri] = useState<string | null>(null);
  // Browsers can't send a sign-in header for <img>, so on the web we fetch it first.
  useEffect(() => {
    if (Platform.OS !== "web") return;
    let url: string | null = null;
    fetch(src.uri, { headers: auth ? { authorization: auth } : undefined })
      .then((r) => (r.ok ? r.blob() : null))
      .then((b) => {
        if (b) {
          url = URL.createObjectURL(b);
          setWebUri(url);
        }
      })
      .catch(() => undefined);
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [src.uri, auth]);
  const source = Platform.OS === "web" ? (webUri ? { uri: webUri } : undefined) : src;
  return (
    <View style={{ width: TILE, height: TILE, borderRadius: 12, overflow: "hidden", backgroundColor: colors.bg }}>
      {source && <Image source={source} style={{ width: TILE, height: TILE }} resizeMode="cover" accessibilityLabel="Your photo" />}
    </View>
  );
}

function Remove({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Remove"
      hitSlop={8}
      style={{
        position: "absolute",
        top: 4,
        right: 4,
        width: 26,
        height: 26,
        borderRadius: 13,
        backgroundColor: "rgba(0,0,0,0.6)",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ color: "#fff", fontSize: 16, lineHeight: 18 }}>×</Text>
    </Pressable>
  );
}

/** Thumbnails of photos picked but not sent yet. */
export function PickedGrid({ items, onRemove }: { items: PickedMedia[]; onRemove: (i: number) => void }) {
  if (items.length === 0) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {items.map((m, i) => (
        <View key={m.uri}>
          {m.kind === "video" ? (
            <VideoTile label="Video" />
          ) : (
            <Image source={{ uri: m.uri }} style={{ width: TILE, height: TILE, borderRadius: 12 }} accessibilityLabel="Photo to send" />
          )}
          <Remove onPress={() => onRemove(i)} />
        </View>
      ))}
    </View>
  );
}

/** Thumbnails of photos already sent with this visit. */
export function SavedGrid({ caseId, items, onRemove }: { caseId: string; items: Attachment[]; onRemove?: (id: string) => void }) {
  if (items.length === 0) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {items.map((m) => (
        <View key={m.id}>
          {m.kind === "video" ? <VideoTile label="Video sent" /> : <SavedPhoto caseId={caseId} attId={m.id} />}
          {onRemove && <Remove onPress={() => onRemove(m.id)} />}
        </View>
      ))}
    </View>
  );
}
