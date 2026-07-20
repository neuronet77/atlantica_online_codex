// Item icon sprite. Atlas = /icons/atlas<file>.png (512px wide, 40px tiles, 10 cols, row-major).
// ImageFont is 1-based: idx = font-1, col = idx%10, row = floor(idx/10).
export function ItemIcon({ file, font, size = 40, className = '' }: { file: number | null; font: number | null; size?: number; className?: string }) {
  const empty = file == null || font == null || font < 1;
  const scale = size / 40;
  const idx = (font ?? 1) - 1, col = idx % 10, row = Math.floor(idx / 10);
  return (
    <div
      className={className}
      style={{
        width: size, height: size, flex: `0 0 ${size}px`, borderRadius: 6,
        backgroundColor: '#16233a',
        border: '1px solid var(--border)',
        ...(empty ? {} : {
          backgroundImage: `url(/icons/atlas${file}.png)`,
          backgroundSize: `${512 * scale}px auto`,
          backgroundPosition: `-${col * 40 * scale}px -${row * 40 * scale}px`,
          backgroundRepeat: 'no-repeat',
        }),
      }}
    />
  );
}
