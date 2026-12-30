import { PlayClip } from "@/components/play-clip";

/*
 * Photographs with a piece of the app on top, for the home page. They are decoration:
 * the words under each one say the same thing, so screen readers skip them.
 */
const photo = (name: string) => `/samples/${name}.webp`;

function Icon({ d }: { d: string }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
}
const DOWN = "M12 4v11M7 11l5 5 5-5M5 20h14";
const CHAIN = "M10 14a4 4 0 0 0 5.7 0l3.500-3.500a4 4 0 0 0-5.700-5.700L12 6.300M14 10a4 4 0 0 0-5.700 0L4.800 13.500a4 4 0 0 0 5.700 5.700L12 17.700";
const LOCK = "M6 11h12a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1zM8 11V8a4 4 0 0 1 8 0v3";

export function UploadPreview() {
  return (
    <div className="pv" aria-hidden>
      <img className="pv-photo" src={photo("studio")} alt="" loading="lazy" />
      <div className="pv-panel">
        {([["First dance.mp4", "2.4 GB", 100, "garden"], ["Portraits 014.jpg", "18 MB", 100, "portrait"], ["Birthday.mov", "6.1 GB", 62, "cake"]] as const).map(([name, size, done, pic]) => (
          <div key={name} className="pv-file">
            <img src={photo(pic)} alt="" loading="lazy" />
            <div><p><b>{name}</b><span>{done === 100 ? size : `${done}%`}</span></p><div className="meter"><span style={{ width: `${done}%` }} /></div></div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PasswordPreview() {
  return (
    <div className="pv" aria-hidden>
      <img className="pv-photo" src={photo("couple")} alt="" loading="lazy" />
      <div className="pv-panel pv-lock">
        <b><Icon d={LOCK} />Password</b>
        <span className="pv-input">&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;</span>
        <span className="pv-button">Open gallery</span>
      </div>
    </div>
  );
}

export function DownloadPreview() {
  return (
    <div className="pv" aria-hidden>
      <img className="pv-photo" src={photo("portrait")} alt="" loading="lazy" />
      <span className="pv-button pv-save"><Icon d={DOWN} />Download</span>
    </div>
  );
}

export function VideoPreview() {
  return (
    <div className="pv">
      <PlayClip src="/samples/garden.mp4" poster={photo("garden")} label="sample wedding video" />
    </div>
  );
}

export function LinkPreview() {
  return (
    <div className="pv" aria-hidden>
      <img className="pv-photo" src={photo("garden")} alt="" loading="lazy" />
      <div className="pv-panel pv-lock">
        <b><Icon d={CHAIN} />Garden wedding</b>
        <span className="pv-input pv-link">/g/garden-wedding</span>
        <span className="pv-button">Copy link</span>
      </div>
    </div>
  );
}
