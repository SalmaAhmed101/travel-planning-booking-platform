// Day-0 stub — Owner: M7 (Req: GEN-08)
'use client';

import { UploadedImage } from '@/lib/types';

export function ImageUploader({
  value,
  onUpload,
  onRemove,
  max,
}: {
  value: UploadedImage[];
  onUpload: (files: File[]) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  max: number;
}) {
  return (
    <div className="space-y-2">
      <input
        type="file"
        accept="image/jpeg,image/png"
        multiple={max > 1}
        disabled={value.length >= max}
        onChange={async (e) => {
          const files = Array.from(e.target.files ?? []).filter(
            (f) =>
              ['image/jpeg', 'image/png'].includes(f.type) &&
              f.size <= 5 * 1024 * 1024,
          );
          if (files.length) await onUpload(files.slice(0, max - value.length));
        }}
        className="text-sm"
      />
      {value.map((img) => (
        <div key={img.id} className="flex items-center gap-2 text-xs">
          <span>{img.filename ?? img.id}</span>
          <button type="button" onClick={() => onRemove(img.id)} className="text-danger">
            Remove
          </button>
        </div>
      ))}
    </div>
  );
}
