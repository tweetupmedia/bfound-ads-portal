"use client";

import { useRef, useState } from "react";

const MAX_SIDE = 1600;

/** Shrinks a photo in the browser so uploads stay small and quick. Falls back to the original. */
async function shrink(file: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 1_500_000 && file.type === "image/jpeg") return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.88));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

/** A photo field named "photo": pick, preview, change. The chosen photo is sent with the form. */
export default function PhotoPicker({ current, label = "Choose a photo" }: { current?: string | null; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(current ?? null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex items-center gap-4">
      <button
        type="button"
        onClick={() => input.current?.click()}
        className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-line bg-black/[0.03] text-xs text-muted hover:border-ink"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- a local preview, not a page image */}
        {preview ? <img src={preview} alt="Your photo" className="h-full w-full object-cover" /> : busy ? "Getting it ready…" : "+ Photo"}
      </button>
      <div className="text-sm">
        <button type="button" onClick={() => input.current?.click()} className="rounded-full border border-line px-4 py-1.5 font-medium hover:border-ink">
          {preview ? "Change photo" : label}
        </button>
        <p className="mt-1 text-xs text-muted">JPG or PNG. A clear, bright photo of your team, office or work looks best.</p>
      </div>
      <input
        ref={input}
        type="file"
        name="photo"
        accept="image/jpeg,image/png"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setBusy(true);
          const small = await shrink(f);
          // Swap the picked file for the smaller one, so that's what the form sends.
          const dt = new DataTransfer();
          dt.items.add(small);
          e.target.files = dt.files;
          setPreview(URL.createObjectURL(small));
          setBusy(false);
        }}
      />
    </div>
  );
}
