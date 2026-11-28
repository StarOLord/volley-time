import type { Meta, StoryObj } from '@storybook/react';
import { Avatar, AvatarStack } from './Avatar';
import { MiniScreen } from '../MiniApp/MiniScreen';

/** Демо-логотип организации: в сторибуке — знак Volley Time из ассетов пакета. */
const DEMO_LOGO = new URL('../../assets/logo/vt-mark-color.svg', import.meta.url).href;

const meta: Meta<typeof Avatar> = {
  title: 'Компоненты/Avatar',
  component: Avatar,
  args: { children: 'АР', tone: 'flame', size: 'md' },
  argTypes: {
    tone: { control: 'select', options: ['neutral', 'flame', 'ink', 'amber', 'grass', 'orange', 'brand'] },
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] },
  },
};
export default meta;

type Story = StoryObj<typeof Avatar>;

export const Default: Story = {};
export const Brand: Story = { args: { tone: 'brand', size: 'lg', 'aria-label': 'Volley Time' } };

export const Sizes: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      <Avatar size="sm" tone="flame">АР</Avatar>
      <Avatar size="md" tone="ink">НК</Avatar>
      <Avatar size="lg" tone="amber">МА</Avatar>
    </div>
  ),
};

export const Tones: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 8 }}>
      <Avatar>ДН</Avatar>
      <Avatar tone="flame">АР</Avatar>
      <Avatar tone="ink">ИГ</Avatar>
      <Avatar tone="amber">МА</Avatar>
      <Avatar tone="grass">ЛР</Avatar>
      <Avatar tone="orange">СН</Avatar>
      <Avatar tone="brand" aria-label="Volley Time" />
    </div>
  ),
};

/** В продукте (Mini App, кабинет, вход, Menu) оболочка переназначает --vt-avi-* — монограммы пастельные. */
export const InProduct: Story = {
  render: () => (
    <div style={{ height: 120, maxWidth: 360 }}>
      <MiniScreen>
        <div style={{ display: 'flex', gap: 8 }}>
          <Avatar>ДН</Avatar>
          <Avatar tone="flame">АР</Avatar>
          <Avatar tone="ink">ИГ</Avatar>
          <Avatar tone="amber">МА</Avatar>
          <Avatar tone="grass">ЛР</Avatar>
          <Avatar tone="orange">СН</Avatar>
        </div>
      </MiniScreen>
    </div>
  ),
};

/** Загруженная картинка (логотип организации): круг тот же, монограммы нет. */
export const WithImage: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
      {(['sm', 'md', 'lg'] as const).map(s => (
        <Avatar key={s} size={s} src={DEMO_LOGO} aria-label="VolleyTime Минск" />
      ))}
      <Avatar size="lg" tone="amber" aria-label="СпайкКлуб">СК</Avatar>
    </div>
  ),
};

export const Stack: Story = {
  render: () => (
    <AvatarStack>
      <Avatar tone="flame">АР</Avatar>
      <Avatar tone="ink">НК</Avatar>
      <Avatar tone="amber">МА</Avatar>
      <Avatar tone="grass">ЛР</Avatar>
      <Avatar>+8</Avatar>
    </AvatarStack>
  ),
};
