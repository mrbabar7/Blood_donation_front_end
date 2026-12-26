// Choosing a document or taking a photo for an organization upload. Returns the file, or
// the text key of why it can't be sent, or null when the person cancelled.
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import type { PickedFile } from "../api/organizations";
import { whilePicking } from "../services/sessionStorage";
import { fileProblem, mimeFromName } from "./wizard";

export type PickResult = { file: PickedFile } | { problem: "orgFileTooLarge" | "orgFileWrongType" | "cameraDenied" } | null;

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
  const file = { uri: a.uri, name, mimeType: a.mimeType || mimeFromName(name) || "", size: a.size };
  const problem = fileProblem(file);
  return problem ? { problem } : { file: { uri: file.uri, name, mimeType: file.mimeType } };
}

export async function takeDocumentPhoto(fallbackName: string): Promise<PickResult> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) return { problem: "cameraDenied" };
  const res = await whilePicking(() => ImagePicker.launchCameraAsync({ quality: 0.7 }));
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  const name = a.fileName || `${fallbackName}.jpg`;
  const file = { uri: a.uri, name, mimeType: a.mimeType || mimeFromName(name) || "image/jpeg", size: a.fileSize };
  const problem = fileProblem(file);
  return problem ? { problem } : { file: { uri: file.uri, name, mimeType: file.mimeType } };
}
