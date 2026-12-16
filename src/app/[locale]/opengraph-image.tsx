import {ImageResponse} from 'next/og';
import {getSiteName} from '@/lib/supabase/config';

export const alt = 'Alinhamento Brasil — AI Alignment & Safety Research';
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = 'image/png';

const COPY = {
  'pt-BR': {
    eyebrow: 'COMUNIDADE BRASILEIRA DE PESQUISA EM SEGURANÇA DE IA',
    title: 'Construindo IA mais segura, juntos.',
    subtitle:
      'Plataforma aberta para publicar, reproduzir e discutir experimentos e artigos em AI Alignment e AI Safety.',
    steps: ['Pergunta', 'Hipótese', 'Método', 'Resultado', 'Réplica'],
  },
  en: {
    eyebrow: 'BRAZILIAN AI SAFETY RESEARCH COMMUNITY',
    title: 'Building safer AI, together.',
    subtitle:
      'An open platform to publish, reproduce and discuss experiments and articles in AI Alignment and AI Safety.',
    steps: ['Question', 'Hypothesis', 'Method', 'Result', 'Replication'],
  },
} as const;

export default async function OpenGraphImage({
  params,
}: {
  params: Promise<{locale: string}>;
}) {
  const {locale} = await params;
  const copy = locale === 'en' ? COPY.en : COPY['pt-BR'];
  const siteName = getSiteName();

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#fbfaf7',
          color: '#171a21',
          padding: '64px 72px',
          fontFamily: 'Georgia, serif',
          border: '1px solid #e5e0d5',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{display: 'flex', alignItems: 'center', gap: '16px'}}>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '10px',
                backgroundColor: '#171a21',
                color: '#fbfaf7',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#fbfaf7"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="3" />
                <circle cx="19" cy="5" r="2" />
                <circle cx="5" cy="19" r="2" />
                <path d="M10.4 21.9a10 10 0 0 0 9.941-15.416" />
                <path d="M13.5 2.1a10 10 0 0 0-9.841 15.416" />
              </svg>
            </div>
            <span
              style={{
                fontSize: '28px',
                fontWeight: 700,
                letterSpacing: '-0.02em',
              }}
            >
              {siteName}
            </span>
          </div>
          <div
            style={{
              display: 'flex',
              fontSize: '15px',
              fontFamily: 'sans-serif',
              letterSpacing: '0.12em',
              color: '#3c4764',
              fontWeight: 600,
            }}
          >
            PT-BR · EN
          </div>
        </div>

        <div style={{display: 'flex', flexDirection: 'column', gap: '20px'}}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              fontSize: '16px',
              fontFamily: 'sans-serif',
              letterSpacing: '0.14em',
              color: '#3c4764',
              fontWeight: 600,
            }}
          >
            <div
              style={{
                width: '32px',
                height: '2px',
                backgroundColor: '#3b48c7',
              }}
            />
            {copy.eyebrow}
          </div>
          <div
            style={{
              fontSize: '64px',
              fontWeight: 700,
              lineHeight: 1.05,
              letterSpacing: '-0.03em',
              maxWidth: '940px',
            }}
          >
            {copy.title}
          </div>
          <div
            style={{
              fontSize: '26px',
              fontFamily: 'sans-serif',
              lineHeight: 1.45,
              color: '#525866',
              maxWidth: '920px',
            }}
          >
            {copy.subtitle}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            paddingTop: '24px',
            borderTop: '1px solid #e5e0d5',
            fontFamily: 'sans-serif',
          }}
        >
          {copy.steps.map((step, index) => (
            <div
              key={step}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '8px 16px',
                borderRadius: '999px',
                backgroundColor:
                  index === copy.steps.length - 1 ? '#3b48c7' : '#f2efe8',
                color:
                  index === copy.steps.length - 1 ? '#ffffff' : '#3d4557',
                fontSize: '16px',
                fontWeight: 600,
              }}
            >
              <span style={{opacity: 0.75}}>0{index + 1}</span>
              <span>{step}</span>
            </div>
          ))}
        </div>
      </div>
    ),
    {...size},
  );
}
