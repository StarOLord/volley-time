import type { Meta, StoryObj } from '@storybook/react';
import { Skeleton, SkeletonGroup } from './Skeleton';
import { Card } from '../Card/Card';

const meta: Meta<typeof Skeleton> = {
  title: 'Данные/Skeleton',
  component: Skeleton,
  args: { shape: 'line', size: 'md', width: 200 },
  argTypes: {
    shape: { control: 'select', options: ['line', 'block', 'circle'] },
    size: { control: 'select', options: ['xs', 'sm', 'md', 'lg', 'xl'] },
  },
  parameters: { layout: 'padded' },
};
export default meta;

type Story = StoryObj<typeof Skeleton>;

export const Default: Story = {};

/** Формы: строка текста, плашка (число, кнопка), круг (аватар, логотип). */
export const Shapes: Story = {
  render: () => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
      <Skeleton width={160} />
      <Skeleton shape="block" width={88} height={34} />
      <Skeleton shape="circle" height={40} />
    </div>
  ),
};

/** Высота строки — по кеглю, который она заменяет. */
export const Sizes: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: 240 }}>
      {(['xs', 'sm', 'md', 'lg', 'xl'] as const).map(s => (
        <Skeleton key={s} size={s} width={`${40 + ['xs', 'sm', 'md', 'lg', 'xl'].indexOf(s) * 14}%`} />
      ))}
    </div>
  ),
};

/** Строка списка: аватар + две строки — так собираются болванки списков Mini App. */
const Row = () => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 12 }}>
    <Skeleton shape="circle" height={40} />
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
      <Skeleton width="60%" />
      <Skeleton size="sm" width="35%" />
    </div>
  </div>
);

/** На поверхностях: заливка от цвета текста — серая на холсте и панели, светлая на синем герое. */
export const OnSurfaces: Story = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 14, padding: 16, background: 'var(--vt-bone)' }}>
      {(['paper', 'tone', 'warm', 'hero'] as const).map(v => (
        <Card key={v} variant={v} style={{ padding: 8 }}>
          <Row />
          <Row />
        </Card>
      ))}
    </div>
  ),
};

/** Область загрузки: role="status", проявляется через 150 мс. */
export const Group: Story = {
  render: () => (
    <SkeletonGroup label="Загружаем список игроков" style={{ width: 360 }}>
      <Card variant="paper" style={{ padding: 4 }}>
        <Row />
        <Row />
        <Row />
      </Card>
    </SkeletonGroup>
  ),
};
