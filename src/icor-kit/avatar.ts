/* ICOR kit 1.15.0, copied from icor-for-life-objects/kit by kit/sync.mjs. Do not edit this copy: change kit/ in ICOR Objects, then sync. */
/* ICOR kit: an object's avatar (kit 1.11.0, feedback, 6 Dec 2026: "For person we should add a profile image property that
 * gets used across the app e.g. in the map it would show those images. same for companies with company logos. and if no
 * image is added it shows only the object icon.")
 *
 * A person's or a company's `image` (a link to a picture in 10 Files/Images) is drawn wherever the plugin would draw the
 * note's type badge: round for a person (and any kind of person), a rounded square for a company (and any kind of
 * company, at the badge's radius for its size). Without an image, or when the picture cannot be found or read, it is
 * the type badge, exactly as typeBadge draws it. Read only: nothing here writes to a note.
 *
 *   objectAvatar(el, { app, file, size: 28 })            // the avatar, or the type badge (in index.ts, beside typeBadge)
 *   avatarSrc(app, file)                                 // the picture's resource URL, or null
 *   imageLinkOf(fm.image)                                 // "10 Files/Images/beth.png" from "[[10 Files/Images/beth.png]]"
 *
 * Its look is .ik-avatar in kit/settings.css. Plain TypeScript, no imports from Obsidian (the app is read through the
 * same loose shape as the rest of the kit). */
import type { KitSchema, KitFile } from './index';

/** The property that holds an object's picture. */
export const IMAGE_FIELD = 'image';
/** The picture types an avatar takes (the schema's Images extensions a browser draws). */
export const AVATAR_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'svg', 'bmp'];
/** The types that wear an avatar, and its shape. A kind of one (`extends`) wears its parent's. */
export const AVATAR_SHAPES: Readonly<Record<string, AvatarShape>> = { person: 'round', company: 'square' };
export type AvatarShape = 'round' | 'square';

/** The link target an `image` value names, without brackets, an alias, a heading or a size: "[[x.png]]", "![[x.png|40]]",
 *  "x.png", "![](x.png)" and "[x](x.png)" all give "x.png". Null for no value or one that is not a picture's name. Pure. */
/** A markdown link's path, decoded (%20 → space); a path that is not valid escaping stays as written (kit 1.12.3: no
 *  empty catch). */
const asWritten = (t: string): string => { try { return decodeURI(t); } catch { return t; } };

export function imageLinkOf(value: unknown): string | null {
  const v: unknown = Array.isArray(value) ? (value as unknown[]).find((x) => typeof x === 'string' && !!x.trim()) : value;
  if (typeof v !== 'string') return null;
  let s = v.trim();
  if (!s) return null;
  const wiki = /^!?\[\[([^\]|#]+)(?:[#|][^\]]*)?\]\]$/.exec(s);
  const md = /^!?\[[^\]]*\]\(<?([^)>]+)>?\)$/.exec(s);
  if (wiki) s = (wiki[1] ?? '').trim();
  else if (md) s = asWritten((md[1] ?? '').trim());
  if (/^[a-z]+:\/\//i.test(s)) return null;              // a web address: never fetched
  const ext = /\.([a-z0-9]+)$/i.exec(s)?.[1]?.toLowerCase();
  return ext && AVATAR_EXTENSIONS.includes(ext) ? s : null;
}

/** The avatar's shape for a type: round for a person, a rounded square for a company (a kind of either: its parent's);
 *  null for a type that wears no avatar. Pure. */
export function avatarShapeIn(schema: KitSchema, type: string | null | undefined): AvatarShape | null {
  for (let t: string | undefined = type ?? undefined, depth = 0; t && depth < 10; depth++) {
    const own = AVATAR_SHAPES[t];
    if (own) return own;
    t = schema.types?.[t]?.extends;
  }
  return null;
}

/** The corner radius of a square avatar, px: the type badge's at its sizes (20 → 5, 24 → 6, 28 → 7, 40 → 10), a quarter
 *  of any other size. Pure. */
export function avatarRadius(size: number): number {
  const at: Record<number, number> = { 16: 4, 20: 5, 24: 6, 28: 7, 40: 10 };
  return at[size] ?? Math.max(3, Math.round(size / 4));
}

interface AvApp {
  metadataCache?: {
    getFileCache?(f: KitFile): { frontmatter?: Record<string, unknown> } | null;
    getFirstLinkpathDest?(link: string, from: string): (KitFile & { extension?: string }) | null;
  };
  vault?: { getResourcePath?(f: KitFile): string };
}

/** The picture file a note's `image` names (resolved like a link, from the note), or null: no value, no such file, or
 *  not a picture. */
export function avatarFile(app: object, file: KitFile | null | undefined): (KitFile & { extension?: string }) | null {
  if (!file?.path) return null;
  const a = app as AvApp;
  const link = imageLinkOf(a.metadataCache?.getFileCache?.(file)?.frontmatter?.[IMAGE_FIELD]);
  if (!link) return null;
  const f = a.metadataCache?.getFirstLinkpathDest?.(link, file.path) ?? null;
  const ext = (f?.extension ?? /\.([a-z0-9]+)$/i.exec(f?.path ?? '')?.[1] ?? '').toLowerCase();
  return f && AVATAR_EXTENSIONS.includes(ext) ? f : null;
}

/** The URL a note's picture is drawn from (Obsidian's resource path, which changes when the picture does), or null. */
export function avatarSrc(app: object, file: KitFile | null | undefined): string | null {
  const f = avatarFile(app, file);
  return f ? (app as AvApp).vault?.getResourcePath?.(f) ?? null : null;
}
