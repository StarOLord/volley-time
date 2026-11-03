import React, { useEffect } from 'react';
import type { Preview, Decorator } from '@storybook/react';
import '../src/styles/tokens.css';
import '../src/styles/global.css';

/** Применяет выбранную в тулбаре тему через data-theme на <html>
    (тот же механизм, что в приложении) и подкладывает холст под стори. */
const withTheme: Decorator = (Story, context) => {
  const theme = (context.globals.theme as string) || 'light';
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);
  return (
    <div style={{ background: 'var(--vt-paper)', color: 'var(--vt-ink)', padding: 24, borderRadius: 'var(--r-card)' }}>
      <Story />
    </div>
  );
};

const preview: Preview = {
  decorators: [withTheme],
  globalTypes: {
    theme: {
      description: 'Тема дизайн-системы',
      defaultValue: 'light',
      toolbar: {
        title: 'Тема',
        icon: 'circlehollow',
        items: [
          { value: 'light', title: 'Светлая' },
          { value: 'dark', title: 'Тёмная' },
        ],
        dynamicTitle: true,
      },
    },
  },
  parameters: {
    layout: 'centered',
    controls: { matchers: { color: /(background|color)$/i, date: /Date$/i } },
  },
};

export default preview;
