import {locale as localeParam} from 'next/root-params';
import {hasLocale} from 'next-intl';
import {getRequestConfig} from 'next-intl/server';
import {notFound} from 'next/navigation';
import {routing} from './routing';

export default getRequestConfig(async ({locale}) => {
  if (!locale) {
    const requested = await localeParam();
    if (hasLocale(routing.locales, requested)) {
      locale = requested;
    } else {
      notFound();
    }
  }

  const [baseMessages, legalMessages] = await Promise.all([
    import(`../../messages/${locale}.json`),
    import(`../../messages/legal/${locale}.json`),
  ]);

  return {
    locale,
    messages: {
      ...baseMessages.default,
      ...legalMessages.default,
    },
    timeZone: 'America/Sao_Paulo',
  };
});
