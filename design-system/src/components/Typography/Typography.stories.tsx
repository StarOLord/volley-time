import type { Meta, StoryObj } from '@storybook/react';
import { Heading, Numeral, Caption } from './Typography';
import { Card } from '../Card/Card';

const meta: Meta<typeof Heading> = {
  title: 'Основы/Typography',
  component: Heading,
  args: { children: 'Запись за два тапа', size: 'display-3' },
  argTypes: {
    size: { control: 'select', options: ['display-1', 'display-2', 'display-3', 'display-4', 'title-1', 'title-2', 'title-3', '5xl', '4xl', '3xl', '2xl', 'xl'] },
  },
  parameters: { layout: 'padded' },
};
export default meta;

type Story = StoryObj<typeof Heading>;

export const HeadingDefault: Story = {};

export const HeadingScale: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {(['display-1', 'display-2', 'display-3', 'display-4', 'title-1', 'title-2', 'title-3', '5xl', '4xl', '3xl', '2xl', 'xl'] as const).map(s => (
        <div key={s} style={{ display: 'flex', alignItems: 'baseline', gap: 16 }}>
          <Caption style={{ width: 80 }}>{s}</Caption>
          <Heading as="div" size={s}>Игра без чата</Heading>
        </div>
      ))}
    </div>
  ),
};

/** font="body" — Golos Text, продуктовые экраны (кабинет, вход). ⚑ нет в Brand System. */
export const HeadingBody: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {(['5xl', '4xl', '3xl', '2xl', 'xl'] as const).map(s => (
        <div key={s} style={{ display: 'flex', alignItems: 'baseline', gap: 16 }}>
          <Caption style={{ width: 80 }}>{s}</Caption>
          <Heading as="div" size={s} font="body">Кабинет организатора</Heading>
        </div>
      ))}
    </div>
  ),
};

export const Numerals: Story = {
  render: () => (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 24, flexWrap: 'wrap' }}>
      <Numeral size="8xl">01</Numeral>
      <Numeral size="7xl">12</Numeral>
      <Numeral size="6xl">12/14</Numeral>
      <Numeral size="4xl">96%</Numeral>
      <Numeral size="2xl">15,00 Br</Numeral>
      <Numeral size="md">+82 Br</Numeral>
      <Numeral size="2xl" weight={600}>240</Numeral>
    </div>
  ),
};

export const Captions: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
      <Caption>Цена сессии</Caption>
      <Card variant="hero" style={{ padding: 16 }}>
        <Caption tone="onHero">Ср · 28 мая</Caption>
      </Card>
    </div>
  ),
};
