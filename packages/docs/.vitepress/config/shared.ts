import type { HeadConfig } from 'vitepress'
import { defineConfig } from 'vitepress'
import { zhSearch } from './zh.ts'
import {
  groupIconMdPlugin,
  groupIconVitePlugin,
} from 'vitepress-plugin-group-icons'
import { transformerTwoslash } from '@shikijs/vitepress-twoslash'
import { ModuleResolutionKind } from 'typescript'
// TODO: simplify and only importwm from '../twoslash/files'
import { typedRouterFileAsModule } from '../twoslash-files.ts'
import { extraFiles, typedRouterForRoute } from '../twoslash/files.ts'
import llmstxt from 'vitepress-plugin-llms'

// Twoslash compiles every Vue block as `index.vue`. Blocks that read the route
// declare `// @page: src/pages/...` (a twoslash tag, removed from the output),
// and this maps it to the route the `sfc-typed-router` Volar plugin uses to
// type `useRoute()` for the block.
const pageFileRE = /\/\/\s*@page:\s*(src\/pages\/[^\s]+\.vue)/

function routeNameFromPageFile(file: string): string {
  const segments = file
    .replace(/^src\/pages\//, '')
    .replace(/\.vue$/, '')
    .split('/')
    .filter(segment => !segment.startsWith('('))

  if (segments[segments.length - 1] === 'index') segments.pop()

  return '/' + segments.join('/')
}

// TODO:
// export const META_IMAGE = 'https://router.vuejs.org/social.png'
export const META_IMAGE = null
export const isProduction =
  process.env.NETLIFY && process.env.CONTEXT === 'production'

if (process.env.NETLIFY) {
  console.log('Netlify build', process.env.CONTEXT)
}

// eslint-disable-next-line no-control-regex -- intentional control char matching for slug generation
const rControl = /[\u0000-\u001f]/g
const rSpecial = /[\s~`!@#$%^&*()\-_+=[\]{}|\\;:"'“”‘’<>,.?/]+/g
const rCombining = /[\u0300-\u036F]/g

/**
 * Default slugification function
 */
export const slugify = (str: string): string =>
  str
    .normalize('NFKD')
    // Remove accents
    .replace(rCombining, '')
    // Remove control characters
    .replace(rControl, '')
    // Replace special characters
    .replace(rSpecial, '-')
    // ensure it doesn't start with a number
    .replace(/^(\d)/, '_$1')

const productionHead: HeadConfig[] = [
  [
    'script',
    {
      src: 'https://cdn.usefathom.com/script.js',
      'data-site': 'RENJQDQI',
      'data-spa': 'auto',
      defer: '',
    },
  ],
]

const versionsCache: Record<string, string> = {}

async function getPackageVersion(
  packageName: string,
  oldVersion: string | number
) {
  const majorVersion = String(oldVersion).replace(/\..*/, '')
  const packagePath = `${packageName}@${majorVersion}`

  if (!versionsCache[packagePath]) {
    const url = `https://unpkg.com/${packagePath}/package.json`
    console.log(`- Loading ${url}`)
    const response = await fetch(url)

    if (!response.ok) {
      throw new Error(`Failed to load ${url}, status code ${response.status}`)
    }

    const { version } = await response.json()

    if (!version || typeof version !== 'string') {
      throw new Error(
        `Failed to load version for ${packageName}, version ${version}`
      )
    }

    versionsCache[packagePath] = version
    console.log(`- Loaded ${packageName}@${version}`)
  }

  return versionsCache[packagePath]
}

export const sharedConfig = defineConfig({
  title: 'Vue Router',
  appearance: 'dark',

  sitemap: {
    hostname: 'https://router.vuejs.org',
  },

  markdown: {
    theme: {
      dark: 'one-dark-pro',
      light: 'github-light',
    },

    // twoslash renders the code fences found in JSDoc comments synchronously,
    // so their languages can't be lazy loaded and must be preloaded here
    languages: ['vue', 'ts', 'js'],

    attrs: {
      left: '%{',
      right: '}%',
    },

    anchor: {
      slugify,
    },
    config: md => {
      md.use(groupIconMdPlugin)
    },
    codeTransformers: [
      transformerTwoslash({
        twoslashOptions: {
          compilerOptions: {
            moduleResolution: ModuleResolutionKind.Bundler,
            // extraFiles are placed at the virtual fs root, e.g. '@/stores/index.ts'.
            // TS 6 removed baseUrl so they must be mapped explicitly
            paths: {
              '@/*': ['./@/*'],
            },
          },
          extraFiles: {
            ...extraFiles,
            'router.ts': typedRouterFileAsModule,
            // 'typed-router.d.ts': typedRouterFile,
          },
          // Type `useRoute()` in pages the way the app does, instead of typing
          // it with every route. `@page` is a twoslash-only tag: it is removed
          // from the rendered code.
          customTags: ['page'],
          vueCompilerOptions: {
            rootDir: process.cwd(),
            plugins: [
              {
                name: 'vue-router/volar/sfc-typed-router',
                options: { rootDir: process.cwd() },
              },
            ],
          },
        },
        typesCache: {
          preprocess(code, _lang, options) {
            const pageFile = code.match(pageFileRE)?.[1]

            if (options?.extraFiles) {
              options.extraFiles['typed-router.d.ts'] = typedRouterForRoute(
                pageFile && routeNameFromPageFile(pageFile)
              )
            }
          },
          // The route changes with each block: do not reuse a cached result.
          read: () => null,
          write: () => {},
        },
      }),
    ],
  },

  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/logo.svg' }],
    ['link', { rel: 'icon', type: 'image/png', href: '/logo.png' }],

    [
      'meta',
      { name: 'wwads-cn-verify', content: '7e7757b1e12abcb736ab9a754ffb617a' },
    ],

    [
      'meta',
      {
        property: 'og:type',
        content: 'website',
      },
    ],

    [
      'meta',
      {
        property: 'twitter:card',
        content: 'summary_large_image',
      },
    ],
    // [
    //   'meta',
    //   {
    //     property: 'twitter:image',
    //     content: META_IMAGE,
    //   },
    // ],

    // Vue School Top banner
    [
      'script',
      {
        src: 'https://media.bitterbrains.com/main.js?from=vuerouter&type=top',
        // @ts-expect-error: vitepress bug
        async: true,
        type: 'text/javascript',
      },
    ],

    // analytics and other prod only head tags
    ...(isProduction ? productionHead : []),
  ],

  async transformPageData(pageData) {
    if (!process.env.NETLIFY) {
      return
    }

    const { packageVersions } = pageData.frontmatter

    if (packageVersions) {
      console.log(
        `Updating frontmatter package versions for ${pageData.filePath}`
      )

      for (const pkg in packageVersions) {
        packageVersions[pkg] = await getPackageVersion(
          pkg,
          packageVersions[pkg]
        )
      }
    }
  },

  themeConfig: {
    logo: '/logo.svg',
    // object form (not the `[2, 3]` array) so locale configs merge instead of
    // replacing: VitePress 2 layers locale themeConfig with `stackView`, which
    // only merges plain objects
    outline: { level: [2, 3] },

    socialLinks: [
      { icon: 'x', link: 'https://twitter.com/posva' },
      {
        icon: 'github',
        link: 'https://github.com/vuejs/router',
      },
      {
        icon: 'discord',
        link: 'https://chat.vuejs.org',
      },
    ],

    footer: {
      copyright: 'Copyright © 2014-present Evan You, Eduardo San Martin Morote',
      message: 'Released under the MIT License.',
    },

    editLink: {
      pattern: 'https://github.com/vuejs/router/edit/main/packages/docs/:path',
      text: 'Suggest changes',
    },

    search: {
      provider: 'local',
      options: {
        locales: { ...zhSearch },
        miniSearch: {
          options: {
            // Chinese has no spaces: index Han runs as character bigrams.
            // Serialized to the client by source, so it must stay self-contained
            tokenize: text => {
              const tokens: string[] = []
              for (const word of text.split(/[\n\r\p{Z}\p{P}]+/u)) {
                for (const part of word.split(/(\p{Script=Han}+)/u)) {
                  if (!part) continue
                  if (!/\p{Script=Han}/u.test(part) || part.length === 1) {
                    tokens.push(part)
                    continue
                  }
                  for (let i = 0; i < part.length - 1; i++) {
                    tokens.push(part.slice(i, i + 2))
                  }
                }
              }
              return tokens
            },
          },
        },
      },
    },

    carbonAds: {
      code: 'CEBICK3I',
      // custom: 'CEBICK3M',
      placement: 'routervuejsorg',
    },
  },
  vite: {
    plugins: [
      groupIconVitePlugin(),
      // TODO: write a proper llms.txt
      llmstxt({
        description: 'The official Router for Vue.js',
        details: `
- Type Safe routes
- File based routing
- Data Loaders for efficient data fetching
`.trim(),
        ignoreFiles: ['index.md', 'api/**/*', 'zh/**/*'],
      }),
    ],
  },
})
