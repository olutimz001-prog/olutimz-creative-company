/**
 * Lines of text whose letters rise into place one after another, shifting colour as they come.
 * The animation is in globals.css (.wave), so it starts at once, without waiting for any script.
 */
export function WaveText({ lines }: { lines: string[] }) {
  let n = 0;
  return (
    <>
      {/* Screen readers get the whole sentence instead of single letters. */}
      <span className="sr-only">{lines.join(" ")}</span>
      {lines.map((line) => (
        <span key={line} className="wave" aria-hidden>
          {[...line].map((c, i) => (c === " " ? " " : <i key={i} style={{ "--i": n++ } as React.CSSProperties}>{c}</i>))}
        </span>
      ))}
    </>
  );
}
