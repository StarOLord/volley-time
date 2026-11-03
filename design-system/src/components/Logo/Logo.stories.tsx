import type { Meta, StoryObj } from '@storybook/react';
import { Logo } from './Logo';
import { Card } from '../Card/Card';

const meta: Meta<typeof Logo> = {
  title: 'Основы/Logo',
  component: Logo,
  argTypes: { onDark: { control: 'boolean' }, markOnly: { control: 'boolean' } },
};
export default meta;

type Story = StoryObj<typeof Logo>;

export const Default: Story = {};
export const MarkOnly: Story = { args: { markOnly: true } };
export const AsLink: Story = { args: { href: '#top' } };

export const OnDark: Story = {
  render: () => (
    <Card variant="hero" style={{ padding: 24 }}>
      <Logo onDark />
    </Card>
  ),
};
