// روابط Google Drive: معاينة للملف، وصورة مصغرة له. الملف لازم يكون متاحًا لأي شخص معه الرابط.
export const driveFile = (url = '') =>
  /^https:\/\/drive\.google\.com\//.test(url) ? (url.match(/\/file\/d\/([\w-]{10,})/) ?? url.match(/[?&]id=([\w-]{10,})/))?.[1] : undefined;
const resourceKey = (url = '') => {
  try { const value = new URL(url).searchParams.get('resourcekey'); return value && /^[\w-]{10,90}$/.test(value) ? value : ''; } catch { return ''; }
};
export const drivePreview = (id: string, url = '') => `https://drive.google.com/file/d/${id}/preview${resourceKey(url) ? '?resourcekey=' + resourceKey(url) : ''}`;
export const driveThumb = (id: string, url = '') => `https://drive.google.com/thumbnail?id=${id}&sz=w1200${resourceKey(url) ? '&resourcekey=' + resourceKey(url) : ''}`;
// Prevent folder embeds from bypassing editorial selection.
export const driveFolder = (url = '') =>
  /^https:\/\/drive\.google\.com\//.test(url) ? (url.match(/\/folders\/([\w-]{10,})/) ?? url.match(/\/embeddedfolderview\?id=([\w-]{10,})/))?.[1] : undefined;

export const youtubeId = (url = '') => {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return undefined;
    const id = u.hostname === 'youtu.be' ? u.pathname.match(/^\/([\w-]+)\/?$/)?.[1] :
      ['youtube.com','www.youtube.com','m.youtube.com','youtube-nocookie.com','www.youtube-nocookie.com'].includes(u.hostname) ?
      (u.pathname === '/watch' ? u.searchParams.get('v') : u.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]+)\/?$/)?.[1]) : undefined;
    return id && /^[\w-]{11}$/.test(id) ? id : undefined;
  } catch { return undefined; }
};
export const youtubePreview = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1`;
export const youtubeThumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
