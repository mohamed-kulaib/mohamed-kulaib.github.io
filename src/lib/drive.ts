// روابط Google Drive: معاينة للملف، وصورة مصغرة له. الملف لازم يكون متاحًا لأي شخص معه الرابط.
export const driveFile = (url = '') =>
  /^https:\/\/drive\.google\.com\//.test(url) ? (url.match(/\/file\/d\/([\w-]{10,})/) ?? url.match(/[?&]id=([\w-]{10,})/))?.[1] : undefined;
export const drivePreview = (id: string) => `https://drive.google.com/file/d/${id}/preview`;
export const driveThumb = (id: string) => `https://drive.google.com/thumbnail?id=${id}&sz=w1200`;
// مجلد كامل: عرض شبكي لكل ملفاته، ويتحدث تلقائيًا مع المجلد.
export const driveFolder = (url = '') =>
  /^https:\/\/drive\.google\.com\//.test(url) ? url.match(/\/folders\/([\w-]{10,})/)?.[1] : undefined;
export const driveGrid = (id: string) => `https://drive.google.com/embeddedfolderview?id=${id}#grid`;
