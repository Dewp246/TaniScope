import inertia from '@inertiajs/vite';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import laravel from 'laravel-vite-plugin';
import { defineConfig, lazyPlugins } from 'vite-plus';

export default defineConfig(({ isSsrBuild }) => ({
    lint: {
        ignorePatterns: ['public/**', 'bootstrap/ssr/**', 'storage/**', 'target/**'],
        options: { denyWarnings: true, typeAware: true, typeCheck: true },
    },
    fmt: {
        printWidth: 120,
        tabWidth: 4,
        singleQuote: true,
        ignorePatterns: ['**/*.md', 'resources/views/**'],
    },
    plugins: lazyPlugins(() => [
        laravel({
            input: 'resources/js/app.tsx',
            refresh: ['resources/views/**'],
            detectTls: false,
        }),
        inertia(),
        react(),
        tailwindcss(),
    ]),
    build: isSsrBuild
        ? undefined
        : {
              rolldownOptions: {
                  output: {
                      codeSplitting: {
                          groups: [
                              {
                                  name: 'vendor-map',
                                  test: /node_modules\/(leaflet|leaflet-draw|@turf\/area|@turf\/centroid)/,
                                  priority: 30,
                              },
                              {
                                  name: 'vendor-charts',
                                  test: /node_modules\/recharts/,
                                  priority: 25,
                              },
                              {
                                  name: 'vendor-react',
                                  test: /node_modules\/(react|react-dom|@inertiajs\/react)/,
                                  priority: 20,
                              },
                          ],
                      },
                  },
              },
          },
    ssr: isSsrBuild ? { noExternal: true } : undefined,
    server: {
        host: 'localhost',
        watch: { ignored: ['**/storage/**', '**/target/**'] },
    },
}));
