import type { Meta, StoryObj } from '@storybook/react';
import { Icon, ICONS, ICONS_FILLED, type IconName } from './icons';

const meta: Meta<typeof Icon> = {
  title: 'Основы/Icon',
  component: Icon,
  args: { name: 'calendar', size: 24, strokeWidth: 1.6 },
  argTypes: { name: { control: 'select', options: Object.keys(ICONS) } },
};
export default meta;

type Story = StoryObj<typeof Icon>;

export const One: Story = {};

/** Весь набор (icons.art.tsx). */
export const Catalog: Story = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 96px)', gap: 16 }}>
      {(Object.keys(ICONS) as IconName[]).map(name => (
        <div key={name} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, fontSize: 'var(--fs-2xs)', color: 'var(--vt-mute-2)' }}>
          <Icon name={name} size={24} style={{ color: 'var(--vt-ink)' }} />
          {name}
        </div>
      ))}
    </div>
  ),
};

/** Залитые силуэты (`filled`) рядом с контурными — вкладки таб-бара Mini App. */
export const Filled: Story = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 96px)', gap: 16 }}>
      {(Object.keys(ICONS_FILLED) as IconName[]).map(name => (
        <div key={name} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, fontSize: 'var(--fs-2xs)', color: 'var(--vt-mute-2)' }}>
          <div style={{ display: 'flex', gap: 8, color: 'var(--vt-ink)' }}>
            <Icon name={name} size={24} />
            <Icon name={name} size={24} filled />
          </div>
          {name}
        </div>
      ))}
    </div>
  ),
};
