export default {
  '*': {
    theme: {
      breadcrumb: false
    }
  },
  index: {
    display: 'hidden',
    type: 'page',
    title: 'Home',
    theme: {
      copyPage: false,
      breadcrumb: false,
      footer: true,
      sidebar: false,
      toc: false,
      pagination: false
    }
  },
  '-- docs': {
    title: 'Docs',
    type: 'page',
    href: '/getting-started'
  },
  'change-log': {
    title: 'Change Log',
    href: 'https://github.com/sukkaw/foxact/releases',
    type: 'page'
  },
  '-- separator guide': {
    type: 'separator',
    title: 'Guide'
  },
  'getting-started': 'Getting Started',
  'best-practice': 'Best Practice',
  'you-might-not-need-global-state-magement-library': 'You might not need a global state management library',
  'where-is': 'Where is ...?',
  '-- separator hooks': {
    type: 'separator',
    title: 'Hooks'
  },
  'use-abortable-effect': {},
  'use-async-status': {},
  'use-clipboard': {},
  'use-component-will-receive-update': {},
  'use-composition-input': {},
  'use-debounced-state': {},
  'use-debounced-value': {},
  'use-error-boundary': {},
  'use-fast-click': {},
  'use-intersection': {},
  'use-is-client': {},
  'use-is-online': {},
  'use-isomorphic-layout-effect': {},
  'use-local-storage': {},
  'use-media-query': {},
  'use-page-visibility': {},
  'use-resizing': {},
  'use-retimer': {},
  'use-readonly-search-params': {},
  'use-session-storage': {},
  'use-singleton': {},
  'use-stable-handler-only-when-you-know-what-you-are-doing-or-you-will-be-fired': {
    title: 'useStableHandler'
  },
  'use-state-with-deps': {},
  'use-typescript-happy-callback': {},
  'use-uncontrolled': {},
  '-- separator components': {
    type: 'separator',
    title: 'Components'
  },
  'compose-context-provider': {},
  'current-year': {},
  'noop-component': {},
  '-- separator utilities': {
    type: 'separator',
    title: 'Utilities'
  },
  breadcrumbs: {},
  browser: {},
  'context-reducer': {},
  'context-state': {},
  'create-local-storage-state': {},
  'create-session-storage-state': {},
  'create-fixed-array': {},
  'fetch-jsonp': {},
  'get-react-children': {},
  'get-single-react-children': {},
  'invariant-nullthrow': {},
  'magic-portal': {},
  'merge-props': {},
  'merge-refs': {},
  noop: {},
  polymorphic: {},
  'no-ssr': {},
  rem: {},
  'request-idle-callback': {},
  'typescript-happy-forward-ref': {},
  'is-safari': {}
};
