import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { FileButton } from './FileButton';
import { Card } from '../Card/Card';

const meta: Meta<typeof FileButton> = {
  title: 'Компоненты/FileButton',
  component: FileButton,
  args: { children: 'Загрузить логотип', variant: 'ghost', size: 'sm', accept: 'image/png,image/jpeg,image/webp,image/svg+xml' },
  argTypes: {
    variant: { control: 'inline-radio', options: ['primary', 'ghost', 'ink'] },
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] },
    disabled: { control: 'boolean' },
  },
};
export default meta;

type Story = StoryObj<typeof FileButton>;

/** Выбор картинки: имя и размер выбранного файла — под кнопкой. */
export const Default: Story = {
  render: args => {
    const [file, setFile] = useState<File | null>(null);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' }}>
        <FileButton {...args} onFile={setFile} />
        <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--vt-mute-2)' }}>
          {file ? `${file.name} · ${Math.round(file.size / 1024)} КБ` : 'Файл не выбран'}
        </span>
      </div>
    );
  },
};

export const WithIcon: Story = { args: { icon: 'plus', onFile: () => {} } };
/** Идёт загрузка — кнопка недоступна, текст говорит, что происходит. */
export const Uploading: Story = { args: { children: 'Загружаем…', disabled: true, onFile: () => {} } };

/** ghost берёт заливку у поверхности, как Button ghost. */
export const OnSurfaces: Story = {
  render: args => (
    <div style={{ display: 'flex', gap: 16 }}>
      <Card variant="paper" style={{ padding: 20 }}>
        <FileButton {...args} onFile={() => {}} />
      </Card>
      <Card variant="tone" style={{ padding: 20 }}>
        <FileButton {...args} onFile={() => {}} />
      </Card>
    </div>
  ),
};
