import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// GitHub Pages では /poker/ の下に置かれるため、どの場所でも動く相対パスで書き出す
export default defineConfig({ base: './', plugins: [react(), tailwindcss()] });
