import {defineRouting} from 'next-intl/routing';

export const routing = defineRouting({
  locales: ['pt-BR', 'en'],
  defaultLocale: 'pt-BR',
  localePrefix: 'as-needed',
  localeCookie: {
    name: 'NEXT_LOCALE',
    maxAge: 60 * 60 * 24 * 365,
  },
  pathnames: {
    '/': '/',
    '/articles': {'pt-BR': '/artigos', en: '/articles'},
    '/articles/new': {'pt-BR': '/artigos/novo', en: '/articles/new'},
    '/articles/[slug]': {'pt-BR': '/artigos/[slug]', en: '/articles/[slug]'},
    '/articles/[slug]/edit': {
      'pt-BR': '/artigos/[slug]/editar',
      en: '/articles/[slug]/edit',
    },
    '/experiments': {'pt-BR': '/experimentos', en: '/experiments'},
    '/experiments/new': {'pt-BR': '/experimentos/novo', en: '/experiments/new'},
    '/experiments/[slug]': {
      'pt-BR': '/experimentos/[slug]',
      en: '/experiments/[slug]',
    },
    '/experiments/[slug]/edit': {
      'pt-BR': '/experimentos/[slug]/editar',
      en: '/experiments/[slug]/edit',
    },
    '/people/[username]': {
      'pt-BR': '/pessoas/[username]',
      en: '/people/[username]',
    },
    '/search': {'pt-BR': '/buscar', en: '/search'},
    '/login': {'pt-BR': '/entrar', en: '/login'},
    '/register': {'pt-BR': '/cadastrar', en: '/register'},
    '/forgot-password': {
      'pt-BR': '/recuperar-senha',
      en: '/forgot-password',
    },
    '/reset-password': {
      'pt-BR': '/redefinir-senha',
      en: '/reset-password',
    },
    '/verify-email': {'pt-BR': '/verificar-email', en: '/verify-email'},
    '/settings/profile': {
      'pt-BR': '/configuracoes/perfil',
      en: '/settings/profile',
    },
    '/settings/account': {
      'pt-BR': '/configuracoes/conta',
      en: '/settings/account',
    },
    '/admin': {'pt-BR': '/admin', en: '/admin'},
    '/admin/reports': {'pt-BR': '/admin/denuncias', en: '/admin/reports'},
    '/admin/content': {'pt-BR': '/admin/conteudo', en: '/admin/content'},
    '/admin/people': {'pt-BR': '/admin/pessoas', en: '/admin/people'},
    '/guidelines': {'pt-BR': '/diretrizes', en: '/guidelines'},
    '/privacy': {'pt-BR': '/privacidade', en: '/privacy'},
    '/terms': {'pt-BR': '/termos', en: '/terms'},
  },
});

export type AppLocale = (typeof routing.locales)[number];
