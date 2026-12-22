/** 语枢 AI · Tailwind 配置
 *  P0-1：不再走 cdn.tailwindcss.com 运行时编译，改由 Vite 在构建时产出 CSS。
 *  颜色全部指向 /tokens.css 的 --*-rgb 变量（浅/深色随 data-theme 自动切换），
 *  因此大部分元素不再需要写 dark: 变体。
 */
/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './index.tsx',
    './App.tsx',
    './components/**/*.{ts,tsx}',
    './contexts/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  darkMode: ['class', '.dark'],
  theme: {
    extend: {
      colors: {
        paper: 'rgb(var(--bg-rgb) / <alpha-value>)',
        'paper-2': 'rgb(var(--bg-2-rgb) / <alpha-value>)',
        surface: 'rgb(var(--surface-rgb) / <alpha-value>)',
        ink: {
          DEFAULT: 'rgb(var(--ink-rgb) / <alpha-value>)',
          2: 'rgb(var(--ink-2-rgb) / <alpha-value>)',
          3: 'rgb(var(--ink-3-rgb) / <alpha-value>)',
        },
        // 旧类名 `text-link/60` 等仍可编译（值等于正文墨色），手工改动时逐步换成 ink / ink-2 / ink-3
        link: 'rgb(var(--ink-rgb) / <alpha-value>)',
        line: {
          DEFAULT: 'rgb(var(--line-rgb) / <alpha-value>)',
          strong: 'rgb(var(--line-strong-rgb) / <alpha-value>)',
        },
        accent: {
          DEFAULT: 'rgb(var(--accent-rgb) / <alpha-value>)',
          ink: 'rgb(var(--accent-ink-rgb) / <alpha-value>)',
        },
        seal: 'rgb(var(--seal-rgb) / <alpha-value>)',
        // 品牌绿：把默认 emerald 换成青碧色阶（见 tokens.css）
        emerald: {
          50: 'rgb(var(--brand-50-rgb) / <alpha-value>)',
          100: 'rgb(var(--brand-100-rgb) / <alpha-value>)',
          200: 'rgb(var(--brand-200-rgb) / <alpha-value>)',
          300: 'rgb(var(--brand-300-rgb) / <alpha-value>)',
          400: 'rgb(var(--brand-400-rgb) / <alpha-value>)',
          500: 'rgb(var(--brand-500-rgb) / <alpha-value>)',
          600: 'rgb(var(--brand-600-rgb) / <alpha-value>)',
          700: 'rgb(var(--brand-700-rgb) / <alpha-value>)',
          800: 'rgb(var(--brand-800-rgb) / <alpha-value>)',
          900: 'rgb(var(--brand-900-rgb) / <alpha-value>)',
          950: 'rgb(var(--brand-950-rgb) / <alpha-value>)',
        },
      },
      fontFamily: {
        serif: ['var(--font-display)'],
        display: ['var(--font-display)'],
        body: ['var(--font-body)'],
        kai: ['var(--font-kai)'],
        mono: ['var(--font-mono)'],
      },
      borderRadius: {
        DEFAULT: '6px',
      },
    },
  },
  plugins: [],
};
