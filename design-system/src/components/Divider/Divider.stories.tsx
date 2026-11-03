import type { Meta, StoryObj } from '@storybook/react';
import { Divider } from './Divider';
import { Card } from '../Card/Card';

const meta: Meta<typeof Divider> = {
  title: 'Компоненты/Divider',
  component: Divider,
  decorators: [Story => <div style={{ maxWidth: 360 }}><Story /></div>],
};
export default meta;

type Story = StoryObj<typeof Divider>;

export const Default: Story = {};
/** «или» между способами входа (экран «Авторизация»). */
export const WithLabel: Story = { args: { label: 'или' } };

/** Отступы вокруг задаёт страница (className); здесь — обёртки со своим padding. */
export const InSection: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, fontSize: 'var(--fs-sm)' }}>
      <span>Абонементы включены</span>
      <Divider />
      <span>Взносы — 15 Br в месяц</span>
    </div>
  ),
};

/** Светлые поверхности. На герое и тёмной плитке линия --vt-bone-2 не работает — см. «Флаги» в divider.md. */
export const OnSurfaces: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {(['paper', 'tone', 'raised'] as const).map(v => (
        <Card key={v} variant={v} style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Divider />
          <Divider label="или" />
        </Card>
      ))}
    </div>
  ),
};
