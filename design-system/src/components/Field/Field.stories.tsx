import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Field, TextArea } from './Field';
import { Card } from '../Card/Card';

const meta: Meta<typeof Field> = {
  title: 'Формы/Field',
  component: Field,
  args: { label: 'Название' },
  argTypes: {
    disabled: { control: 'boolean' },
    size: { control: 'inline-radio', options: ['md', 'sm'] },
  },
  decorators: [Story => <div style={{ maxWidth: 320 }}><Story /></div>],
};
export default meta;

type Story = StoryObj<typeof Field>;

export const Default: Story = {};
export const Filled: Story = { args: { defaultValue: 'Среда — основа' } };
export const Email: Story = { args: { label: 'Email', type: 'email', autoComplete: 'email' } };
export const WithError: Story = {
  args: { label: 'Email', type: 'email', defaultValue: 'ivan@example', error: 'Проверьте адрес — например, ivan@example.com' },
};
export const Disabled: Story = { args: { disabled: true, defaultValue: 'BYN' } };
export const WithoutLabel: Story = { args: { label: undefined, 'aria-label': 'Название', defaultValue: 'Основа · среда' } };

/** sm + иконка — поиск в шапке кабинета. */
export const Search: Story = {
  args: { label: undefined, 'aria-label': 'Поиск', size: 'sm', icon: 'search', type: 'search' },
  decorators: [Story => <div style={{ width: 260 }}><Story /></div>],
};

/** Иконка слева в обычном размере. */
export const WithIcon: Story = { args: { label: 'Дата', icon: 'calendar', defaultValue: 'Сб, 6 июня 2026' } };

/** Приставка, слитая с полем: короткая ссылка организации. */
export const WithPrefix: Story = { args: { label: 'Короткая ссылка', prefix: 'volleytime.app/', defaultValue: 'vt-minsk', placeholder: undefined } };
/** Единица справа внутри поля: валюта у цены. ⚑ нет в Brand System. */
/** Только для чтения — значение задаёт система: без заливки, рамка, приглушённый текст; не фокусируется и не выделяется. */
export const ReadOnly: Story = { args: { label: 'Часовой пояс', readOnly: true, defaultValue: 'Europe/Minsk (UTC+3)', placeholder: undefined } };
export const ReadOnlyWithPrefix: Story = {
  args: { label: 'Короткая ссылка', prefix: 'volleytime.app/', readOnly: true, defaultValue: 'vt-minsk', placeholder: undefined },
};
export const WithSuffix: Story = { args: { label: 'Цена', suffix: 'BYN', inputMode: 'decimal', defaultValue: '110', placeholder: undefined } };
export const WithSuffixError: Story = {
  args: { label: 'Цена', suffix: 'BYN', inputMode: 'decimal', defaultValue: '0', placeholder: undefined, error: 'Укажите цену больше нуля' },
};
export const WithPrefixError: Story = {
  args: { label: 'Короткая ссылка', prefix: 'volleytime.app/', defaultValue: 'vt minsk', placeholder: undefined, error: 'Только латиница, цифры и дефис — например, vt-minsk' },
};

/** Многострочное поле: описание группы, комментарий к платежу. */
export const TextAreaDefault: Story = {
  name: 'TextArea',
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <TextArea label="Описание" defaultValue="Любительская группа в Минске. Тренировки 3 раза в неделю, средний уровень B/A." />
      <TextArea label="Комментарий" rows={2} placeholder="Например: аренда Школа №24, 2 часа" />
      <TextArea label="С ошибкой" rows={2} defaultValue="…" error="Опишите группу хотя бы в двух словах" />
      <TextArea label="Недоступно" rows={2} defaultValue="Описание задаёт владелец" disabled />
    </div>
  ),
};

function NoteDemo() {
  const [v, setV] = useState('Берите светлую форму');
  return (
    <TextArea
      label="Заметка для игроков"
      rows={3}
      maxLength={300}
      showCount
      value={v}
      onChange={e => setV(e.target.value)}
      hint="Увидят все в расписании: что взять, как пройти, формат"
    />
  );
}

/** Подсказка и счётчик «N / 300» под полем (заметка к событию). */
export const TextAreaHintCount: Story = { name: 'TextArea · подсказка и счётчик', render: () => <NoteDemo /> };

/** Форма из витрины Brand System: поля в столбик и в ряд. */
export const Form: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Field label="Название" defaultValue="Среда — основа" />
      <div style={{ display: 'flex', gap: 8 }}>
        <div style={{ flex: 1 }}><Field label="Цена" defaultValue="15" inputMode="decimal" /></div>
        <div style={{ width: 90 }}><Field label="Валюта" defaultValue="BYN" readOnly /></div>
      </div>
    </div>
  ),
};

/** Заливку даёт поверхность: серое на холсте, белое на плитке, инверсия на приподнятой. */
export const OnSurfaces: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {(['paper', 'tone', 'raised', 'cool'] as const).map(v => (
        <Card key={v} variant={v} style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
          <Field label={`На поверхности ${v}`} placeholder="ivan@example.com" />
          <Field label="С ошибкой" defaultValue="ivan@" error="Проверьте адрес" />
          <Field aria-label="Поиск" size="sm" icon="search" placeholder="Поиск или ⌘K" />
          <Field label="Короткая ссылка" prefix="volleytime.app/" defaultValue="vt-minsk" />
          <Field label="Только для чтения" prefix="volleytime.app/" defaultValue="vt-minsk" readOnly />
          <TextArea label="Описание" rows={2} placeholder="Пара слов о группе" />
        </Card>
      ))}
    </div>
  ),
};
