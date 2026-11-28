import type { Meta, StoryObj } from '@storybook/react';
import { Card } from './Card';
import { Button } from '../Button/Button';
import { Chip } from '../Chip/Chip';
import { Toggle } from '../Toggle/Toggle';
import { RadioCard } from '../RadioCard/RadioCard';

const meta: Meta<typeof Card> = {
  title: 'Компоненты/Card',
  component: Card,
  args: { variant: 'tone', radius: 'card', children: 'Тон', style: { padding: 16, minWidth: 160 } },
  argTypes: {
    variant: { control: 'select', options: ['tone', 'raised', 'hero', 'warm', 'cool', 'amber', 'night', 'paper'] },
    radius: { control: 'select', options: ['btn', 'tile', 'card', 'block', 'stage', 'banner', 'band'] },
    float: { control: 'boolean' },
    inset: { control: 'boolean' },
  },
};
export default meta;

type Story = StoryObj<typeof Card>;

export const Tone: Story = {};
export const Raised: Story = { args: { variant: 'raised', children: 'Приподнятая' } };
export const Hero: Story = { args: { variant: 'hero', children: 'Акцент — один на экран' } };
export const Float: Story = { args: { variant: 'raised', float: true, children: 'Парит над контентом' } };

/** inset: поле 8, строки-контролы внутри — радиус концентричен подложке. */
export const Inset: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: 360, padding: 16, background: 'var(--vt-bone)' }}>
      <Card variant="paper" inset>
        <Toggle label="Напоминать о записи" description="Сообщение с кнопками «Подтверждаю» и «Не смогу»" checked onChange={() => undefined} />
      </Card>
      <Card variant="paper" inset style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <RadioCard label="За 2 часа" description="Успеете собраться" checked onChange={() => undefined} />
        <RadioCard label="За час" description="Если площадка рядом" checked={false} onChange={() => undefined} />
      </Card>
    </div>
  ),
};

export const Radii: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
      {(['btn', 'tile', 'card', 'block', 'stage', 'banner', 'band'] as const).map(r => (
        <Card key={r} radius={r} style={{ width: 96, height: 96, padding: 12, fontSize: 'var(--fs-xs)' }}>{r}</Card>
      ))}
    </div>
  ),
};

/** Тест «серое на сером»: те же контролы на семи поверхностях. */
export const SurfaceAwareControls: Story = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 220px)', gap: 16 }}>
      {(['tone', 'warm', 'cool', 'amber', 'raised', 'hero', 'night'] as const).map(v => (
        <Card key={v} variant={v} style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <b style={{ fontSize: 'var(--fs-sm)' }}>{v}</b>
          <div style={{ display: 'flex', gap: 8 }}>
            <Button variant="ghost" size="sm">Отмена</Button>
            <Button variant={v === 'hero' || v === 'night' ? 'accent' : 'ink'} size="sm">Сохранить</Button>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <Chip>за 2 ч</Chip>
            <Chip>до 3 мест</Chip>
          </div>
        </Card>
      ))}
    </div>
  ),
};

/** Серая плитка-ссылка на белом: под курсором темнеет (плашка Credits в сайдбаре кабинета). */
export const Hover: Story = {
  render: () => (
    <div style={{ background: 'var(--vt-paper)', padding: 24 }}>
      <Card as="a" {...{ href: '#' }} variant="tone" radius="tile" hover style={{ display: 'block', padding: '12px 14px', color: 'var(--vt-ink)' }}>
        Credits · 32 осталось
      </Card>
    </div>
  ),
};

/** Обводка (слой кабинета): ink — выделенный среди равных, danger — «Опасная зона». */
export const Outline: Story = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 200px)', gap: 16 }}>
      <Card variant="paper" style={{ padding: 16 }}>Обычный пакет</Card>
      <Card outline="ink" style={{ padding: 16 }}>Популярный</Card>
      <Card outline="danger" style={{ padding: 16 }}>Опасная зона</Card>
    </div>
  ),
};
