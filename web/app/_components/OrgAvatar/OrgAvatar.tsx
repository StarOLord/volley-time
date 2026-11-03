import { Avatar, type AvatarSize, type AvatarTone } from '@volley/design-system';

export interface OrgAvatarData {
  id: string;
  name: string;
  /** Загруженный логотип; нет — цветная монограмма. */
  logo?: string;
}

/** Только цветные заливки: без чёрной (ink) и серой (neutral) — организация не должна выглядеть «пустой». */
const ORG_TONES: AvatarTone[] = ['flame', 'amber', 'grass', 'orange'];

/** Цвет монограммы закреплён за организацией: один и тот же id → один и тот же цвет. */
export function orgTone(id: string): AvatarTone {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return ORG_TONES[h % ORG_TONES.length];
}

/** «СпайкКлуб Гомель» → «СГ», «VolleyTime Минск» → «VМ», одно слово → две первые буквы. */
export function orgInitials(name: string): string {
  const [first = '', second] = name.match(/[\p{L}\p{N}]+/gu) ?? [];
  return (second ? first.charAt(0) + second.charAt(0) : first.slice(0, 2)).toUpperCase();
}

/** Аватар организации: логотип, если загружен, иначе монограмма цветом организации. */
export function OrgAvatar({ org, size = 'sm', label = true }: { org: OrgAvatarData; size?: AvatarSize; label?: boolean }) {
  const a11y = label ? { 'aria-label': org.name, role: 'img' } : { 'aria-hidden': true };
  return org.logo ? (
    <Avatar size={size} src={org.logo} {...a11y} />
  ) : (
    <Avatar size={size} tone={orgTone(org.id)} {...a11y}>
      {orgInitials(org.name)}
    </Avatar>
  );
}
