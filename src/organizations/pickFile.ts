// Choosing a document or taking a photo for an organization upload. Returns the file, or
// the text key of why it can't be sent, or null when the person cancelled.
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import type { PickedFile } from "../api/organizations";
import { whilePicking } from "../services/sessionStorage";
import { fileProblem, mimeFromName, typeFromBytes, type FileProblem } from "./wizard";

export type PickResult = { file: PickedFile } | { problem: FileProblem; name: string } | { problem: "cameraDenied" } | null;

/** The size and the real type of a file. Phones sometimes name the wrong type, and the server looks inside. */
function look(uri: string): { size?: number; type?: string | null } {
  try {
    const file = new File(uri);
    const handle = file.open();
    try {
      return { size: file.size ?? undefined, type: typeFromBytes(handle.readBytes(12)) };
    } finally {
      handle.close();
    }
  } catch {
    return {}; // it can't be read here; the server still checks it
  }
}

function checked(uri: string, name: string, said: string, size?: number | null): PickResult {
  const real = look(uri);
  const file = { uri, name, mimeType: real.type === undefined ? said : real.type ?? "", size: real.size ?? size };
  const problem = file.mimeType || file.size === 0 ? fileProblem(file) : "orgFileWrongType";
  return problem ? { problem, name } : { file: { uri, name, mimeType: file.mimeType } };
}

export async function chooseDocument(fallbackName: string): Promise<PickResult> {
  const res = await whilePicking(() =>
    DocumentPicker.getDocumentAsync({
      type: ["application/pdf", "image/jpeg", "image/png", "image/webp"],
      copyToCacheDirectory: true,
      multiple: false,
    }),
  );
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  const name = a.name || `${fallbackName}.pdf`;
  return checked(a.uri, name, a.mimeType || mimeFromName(name) || "", a.size);
}

export async function takeDocumentPhoto(fallbackName: string): Promise<PickResult> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) return { problem: "cameraDenied" };
  const res = await whilePicking(() => ImagePicker.launchCameraAsync({ quality: 0.7 }));
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  // The camera's own names are long codes that say nothing.
  return checked(a.uri, `${fallbackName}.jpg`, a.mimeType || "image/jpeg", a.fileSize);
}
