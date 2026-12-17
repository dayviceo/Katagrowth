/**
 * Validacao compartilhada de arquivo de imagem das server actions
 * (Etapa 2): JPG/PNG/WebP ate 5 MB (bodySizeLimit do Next e 6mb).
 * Campo opcional vazio = sem foto, sem erro. Mensagens prontas para
 * a tela, sem jargao.
 */
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export type ImageFileResult =
  | { ok: true; file: File | null }
  | { ok: false; error: "filetype" | "filesize" };

/** Foto opcional: ausente/vazia vira null; presente e validada. */
export function optionalImageFile(formData: FormData, name = "file"): ImageFileResult {
  const value = formData.get(name);
  if (!(value instanceof File) || value.size === 0) return { ok: true, file: null };
  if (!(IMAGE_TYPES as readonly string[]).includes(value.type)) {
    return { ok: false, error: "filetype" };
  }
  if (value.size > IMAGE_MAX_BYTES) return { ok: false, error: "filesize" };
  return { ok: true, file: value };
}
