'use client';

import { createContext, useCallback, useContext, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Dialog } from '../Dialog/Dialog';
import { ActionSheet, type ActionSheetEntry } from '../ActionSheet/ActionSheet';
import { ToastProvider } from '../Toast/Toast';

/* Императивные оверлеи для страниц — аналог nav.toast / nav.alert / nav.sheet макета (app-nav.jsx).
   Один провайдер в корне приложения; хуки бросают понятную ошибку вне него. */

export interface ConfirmOptions {
  title: ReactNode;
  description?: ReactNode;
  confirmLabel: ReactNode;
  cancelLabel?: ReactNode;
  /** Опасное действие: красная кнопка, фокус на «Отмене». */
  danger?: boolean;
}

/** Спросить подтверждение: true — подтвердили, false — отмена / Escape / подложка. */
export type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

export interface SheetOptions {
  title?: string;
  sub?: string;
  items: ActionSheetEntry[];
  /** Текст закрывающей кнопки: по умолчанию «Отмена»; для выбора из списка — «Закрыть». */
  cancelLabel?: string;
  /** Свой блок над строками (меню-плитки); функция получает close. См. ActionSheet → content. */
  content?: ReactNode | ((close: () => void) => ReactNode);
  /** Доступное имя шторки без заголовка. */
  'aria-label'?: string;
  /** Шторку отклонили (закрывающая кнопка, подложка, Escape). См. ActionSheet → onDismiss. */
  onDismiss?: () => void;
}

/** Открыть шторку действий; выбор строки закрывает шторку и вызывает её onSelect. */
export type OpenSheetFn = (options: SheetOptions) => void;

const ConfirmContext = createContext<ConfirmFn | null>(null);
const SheetContext = createContext<OpenSheetFn | null>(null);

interface ConfirmState extends ConfirmOptions {
  resolve: (ok: boolean) => void;
}

/** Хост оверлеев: тосты, алерт-подтверждение и шторка действий. Ставится один раз (корневой layout). */
export function OverlayProvider({ children }: { children?: ReactNode }) {
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [sheet, setSheet] = useState<SheetOptions | null>(null);
  const confirmed = useRef(false);

  const confirm = useCallback<ConfirmFn>(
    options =>
      new Promise<boolean>(resolve => {
        confirmed.current = false;
        setConfirmState(prev => {
          prev?.resolve(false); // новый запрос вытесняет незакрытый
          return { ...options, resolve };
        });
      }),
    [],
  );

  const openSheet = useCallback<OpenSheetFn>(options => setSheet(options), []);

  const closeConfirm = () => {
    confirmState?.resolve(confirmed.current);
    confirmed.current = false;
    setConfirmState(null);
  };

  return (
    <ToastProvider>
      <ConfirmContext.Provider value={confirm}>
        <SheetContext.Provider value={openSheet}>
          {children}
          <ActionSheet
            open={sheet !== null}
            onClose={() => setSheet(null)}
            title={sheet?.title}
            sub={sheet?.sub}
            items={sheet?.items ?? []}
            cancelLabel={sheet?.cancelLabel}
            content={sheet?.content}
            aria-label={sheet?.['aria-label']}
            onDismiss={sheet?.onDismiss}
          />
          <Dialog
            open={confirmState !== null}
            onClose={closeConfirm}
            onConfirm={() => { confirmed.current = true; }}
            title={confirmState?.title}
            description={confirmState?.description}
            confirmLabel={confirmState?.confirmLabel}
            cancelLabel={confirmState?.cancelLabel}
            danger={confirmState?.danger}
          />
        </SheetContext.Provider>
      </ConfirmContext.Provider>
    </ToastProvider>
  );
}

function outside(hook: string): never {
  throw new Error(`${hook}: компонент должен быть внутри <OverlayProvider> из @volley/design-system.`);
}

/** confirm({ title, description?, confirmLabel, cancelLabel?, danger? }) → Promise<boolean>. */
export function useConfirm(): ConfirmFn {
  return useContext(ConfirmContext) ?? outside('useConfirm');
}

/** openSheet({ title?, sub?, items, cancelLabel? }) — шторка действий. */
export function useActionSheet(): OpenSheetFn {
  return useContext(SheetContext) ?? outside('useActionSheet');
}
