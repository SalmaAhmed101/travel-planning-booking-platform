// Owner: M7 (Req: BLG-02, ACC-12). Types and helpers for blog pages.

export interface BlogImage {
  _id?: string;
  id?: string;
  url: string;
}

export interface BlogAuthor {
  id: string;
  fullName: string | null;
}

export interface BlogPost {
  _id: string;
  title: string;
  content: string;
  status: 'DRAFT' | 'PUBLISHED';
  tags: string[];
  images: BlogImage[];
  isHidden: boolean;
  likeCount: number;
  commentCount: number;
  publishedAt: string | null;
  createdAt?: string;
  updatedAt?: string;
  author: BlogAuthor;
}

// comments of deactivated users show "Deleted user" (ACC-12)
export function authorName(author?: BlogAuthor | null): string {
  return author?.fullName?.trim() || 'Deleted user';
}

export function excerptOf(content: string, max = 160): string {
  const text = (content ?? '').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max).trimEnd()}...` : text;
}

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export function formatDay(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function imageId(img: BlogImage): string {
  return String(img._id ?? img.id ?? img.url);
}