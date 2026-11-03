import type { Meta, StoryObj } from '@storybook/react';
import { ToneIcon } from './ToneIcon';
import { Card } from '../Card/Card';

const meta: Meta<typeof ToneIcon> = {
  title: 'Данные/ToneIcon',
  component: ToneIcon,
  args: { icon: 'ball', tone: 'orange', size: 'sm' },
  argTypes: {
    tone: { control: 'select', options: ['flame', 'grass', 'amber', 'rose', 'orange', 'cool', 'bone', 'ink'] },
    size: { control: 'select', options: ['xs', 'sm', 'md'] },
  },
};
export default meta;

type Story = StoryObj<typeof ToneIcon>;

export const Default: Story = {};

/** Тона — пары soft + ink. */
export const Tones: Story = {
  render: () => (
    <Card variant="paper" style={{ padding: 16, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
      {(['flame', 'grass', 'amber', 'rose', 'orange', 'cool', 'bone', 'ink'] as const).map(t => (
        <ToneIcon key={t} icon="bell" tone={t} title={t} />
      ))}
    </Card>
  ),
};

/** Размеры: xs 32 — строка журнала; sm 38 — уведомление, зал; md 48 — сбор. */
export const Sizes: Story = {
  render: () => (
    <Card variant="paper" style={{ padding: 16, display: 'flex', gap: 12, alignItems: 'center' }}>
      <ToneIcon icon="arrowD" tone="grass" size="xs" />
      <ToneIcon icon="wallet" tone="amber" size="sm" />
      <ToneIcon icon="trophy" tone="cool" size="md" />
    </Card>
  ),
};
