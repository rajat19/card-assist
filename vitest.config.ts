import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
    resolve: {
        alias: { '@': path.resolve(__dirname, './src') },
    },
    test: {
        environment: 'node',
        // Component tests need a DOM; the pure-logic tests stay on the faster node env.
        environmentMatchGlobs: [['src/**/*.test.tsx', 'jsdom']],
        include: ['src/**/*.test.{ts,tsx}'],
        coverage: {
            provider: 'v8',
            include: ['src/**/*.{ts,tsx}'],
            // shadcn primitives are vendored, not ours to test.
            exclude: ['src/**/__tests__/**', 'src/components/ui/**', 'src/**/*.d.ts'],
            reporter: ['text-summary', 'text', 'html', 'json-summary'],
        },
    },
});
