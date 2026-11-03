import type { Meta, StoryObj } from '@storybook/react';
import { OverlayProvider, useActionSheet, useConfirm } from './Overlay';
import { useToast } from '../Toast/Toast';
import { Button } from '../Button/Button';

const meta: Meta<typeof OverlayProvider> = {
  title: 'Компоненты/OverlayProvider',
  component: OverlayProvider,
  parameters: { layout: 'fullscreen' },
};
export default meta;

type Story = StoryObj<typeof OverlayProvider>;

/** Как в макете: nav.toast / nav.alert / nav.sheet → useToast / useConfirm / useActionSheet. */
function Page() {
  const toast = useToast();
  const confirm = useConfirm();
  const openSheet = useActionSheet();

  const cancelEvent = async () => {
    const ok = await confirm({
      title: 'Отменить событие?',
      description: 'Все записи будут отменены. Credit вернётся, если запись не открывалась.',
      confirmLabel: 'Отменить событие',
      danger: true,
    });
    toast(ok ? 'Событие отменено · +1 credit' : 'Отмена не выполнена', { tone: ok ? 'default' : 'danger' });
  };

  const publish = async () => {
    if (await confirm({ title: 'Опубликовать в чате?', description: 'Участники получат уведомление.', confirmLabel: 'Опубликовать' })) {
      toast('Опубликовано в чате группы');
    }
  };

  const more = () =>
    openSheet({
      title: 'Основа · 28 мая',
      sub: 'Вт · 20:00 · Зелёный Луг',
      items: [
        { icon: 'copy', label: 'Дублировать', onSelect: () => toast('Событие дублировано') },
        { icon: 'send', label: 'В чат группы', onSelect: () => toast('Опубликовано в чате') },
        'divider',
        { icon: 'close', label: 'Отменить событие', tone: 'danger', onSelect: cancelEvent },
      ],
    });

  return (
    <div style={{ minHeight: 480, padding: 24, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-start' }}>
      <Button variant="ghost" size="sm" icon="more" onClick={more}>Действия (шторка)</Button>
      <Button variant="ink" size="sm" onClick={publish}>Подтверждение</Button>
      <Button variant="danger-ghost" size="sm" onClick={cancelEvent}>Отменить (опасное)</Button>
      <Button variant="ghost" size="sm" onClick={() => toast('Сохранено')}>Тост</Button>
    </div>
  );
}

export const Imperative: Story = {
  render: () => (
    <OverlayProvider>
      <Page />
    </OverlayProvider>
  ),
};
