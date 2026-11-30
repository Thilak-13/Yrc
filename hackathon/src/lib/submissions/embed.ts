/** YouTube video id from the link shapes people paste, or null. Used to embed demos for judges. */
export function youtubeId(link: string | null): string | null {
  if (!link) return null;
  let u: URL;
  try {
    u = new URL(link);
  } catch {
    return null;
  }
  const valid = (id: string | null | undefined) => (id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null);
  const host = u.hostname.replace(/^(www|m)\./, "");
  if (host === "youtu.be") return valid(u.pathname.slice(1).split("/")[0]);
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.pathname === "/watch") return valid(u.searchParams.get("v"));
    return valid(u.pathname.match(/^\/(?:shorts|embed|live)\/([^/?#]+)/)?.[1]);
  }
  return null;
}
