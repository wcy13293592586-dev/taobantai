import JSZip from "jszip";

export async function buildZip(files: { name: string; data: Uint8Array }[]): Promise<Uint8Array> {
  const zip = new JSZip();
  for (const file of files) zip.file(file.name, file.data);
  const blob = await zip.generateAsync({ type: "uint8array", compression: "STORE" });
  return blob;
}
