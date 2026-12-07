import lineClamp from '@tailwindcss/line-clamp';

export default {
  content: ['./index.html', './src/**/*.{js,ts}'],
  theme: { extend: {} },
  plugins: [lineClamp]
};
