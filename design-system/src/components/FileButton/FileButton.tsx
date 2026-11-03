'use client';

import { forwardRef, useRef } from 'react';
import type { ChangeEvent, MouseEvent } from 'react';
import { Button, type ButtonProps } from '../Button/Button';

export interface FileButtonProps extends Omit<ButtonProps, 'href' | 'target' | 'rel' | 'decorative' | 'type'> {
  /** Какие файлы предлагать в окне выбора: MIME-типы или расширения, как у `<input accept>`. */
  accept?: string;
  /** Выбранный файл. Тот же файл можно выбрать повторно — событие придёт снова. */
  onFile: (file: File) => void;
}

/** Кнопка выбора файла: вид и пропсы — от Button, окно выбора — системное (скрытый `<input type="file">`).
 *  Проверку типа и размера и саму загрузку делает экран. */
export const FileButton = forwardRef<HTMLElement, FileButtonProps>(function FileButton(
  { accept, onFile, onClick, disabled, ...rest },
  ref,
) {
  const input = useRef<HTMLInputElement>(null);

  const open = (e: MouseEvent<HTMLButtonElement>) => {
    onClick?.(e);
    if (!e.defaultPrevented) input.current?.click();
  };
  const change = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // повторный выбор того же файла снова вызовет change
    if (file) onFile(file);
  };

  return (
    <>
      <Button ref={ref} {...rest} disabled={disabled} onClick={open} />
      <input ref={input} type="file" accept={accept} hidden tabIndex={-1} aria-hidden="true" disabled={disabled} onChange={change} />
    </>
  );
});
