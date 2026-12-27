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
