import {expect, test, type Page} from '@playwright/test';

test.describe.configure({mode: 'serial'});

const DEMO_PASSWORD = 'DemoPass123!';
const MAILPIT_URL = process.env.MAILPIT_URL || 'http://127.0.0.1:54324';

async function loginWithDemo(page: Page, roleLabel: string) {
  await page.goto('/entrar', {waitUntil: 'networkidle'});
  await page.getByRole('button', {name: roleLabel}).click();
  await page.waitForURL('http://localhost:3000/');
}

async function signOut(page: Page) {
  await page.locator('header details summary').click();
  await page.getByRole('button', {name: 'Sair'}).click();
  await page.waitForURL('http://localhost:3000/');
}

async function findVerificationLink(email: string) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const response = await fetch(`${MAILPIT_URL}/api/v1/messages`);
    if (response.ok) {
      const data = (await response.json()) as {
        messages: Array<{ID: string; To: Array<{Address: string}>}>;
      };
      const message = data.messages.find((item) =>
        item.To.some((to) => to.Address === email),
      );
      if (message) {
        const messageResponse = await fetch(
          `${MAILPIT_URL}/api/v1/message/${message.ID}`,
        );
        const body = (await messageResponse.json()) as {Text?: string; HTML?: string};
        const text = body.Text || body.HTML || '';
        const link = text.match(/https?:\/\/[^\s"'<>)]+/)?.[0];
        if (link) return link.replace(/&amp;/g, '&');
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`No verification email found for ${email} (is Mailpit running?)`);
}

test('visitors can explore research, repository metadata and search', async ({page, request}) => {
  const health = await request.get('/api/health');
  expect(health.status()).toBe(200);
  expect((await health.json()) as {status: string}).toMatchObject({status: 'ok'});

  // Pending sensitive research is absent from public discovery and sitemap
  // until a moderator approves it (verified after approval in the admin test).
  const pendingPage = await request.get('/experimentos/responsible-red-teaming-refusals');
  expect(pendingPage.status()).toBe(404);
  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.status()).toBe(200);
  const sitemapXml = await sitemap.text();
  expect(sitemapXml).toContain('/artigos/quando-a-recusa-vira-direcao');
  expect(sitemapXml).not.toContain('responsible-red-teaming-refusals');

  await page.goto('/', {waitUntil: 'networkidle'});
  await expect(page.locator('h1').first()).toHaveText(
    'Construindo IA mais segura, juntos.',
  );
  await expect(page.getByRole('heading', {name: 'Experimentos para começar'})).toBeVisible();

  await page.goto('/artigos/quando-a-recusa-vira-direcao', {waitUntil: 'networkidle'});
  await expect(page.locator('h1').first()).toHaveText(
    'Quando a recusa vira direção: o que sondas lineares revelam sobre segurança em português',
  );
  await expect(page.locator('.katex').first()).toBeVisible();
  await expect(page.getByRole('button', {name: 'Citar'})).toBeVisible();

  await page.goto('/experimentos/sondas-de-recusa-em-portugues', {
    waitUntil: 'networkidle',
  });
  await expect(page.locator('h1').first()).toHaveText(
    'Sondas de direção de recusa em modelos de linguagem em português',
  );
  await expect(page.getByRole('link', {name: 'Ver no GitHub'})).toBeVisible();
  await expect(page.getByText('Aviso de segurança:')).toBeVisible();
  await expect(page.getByText(/Commit:/)).toBeVisible();

  await page.goto('/buscar?q=interpretabilidade', {waitUntil: 'networkidle'});
  await expect(page.getByRole('link', {name: /Sondas de direção de recusa/}).first()).toBeVisible();
  await expect(page.getByRole('link', {name: /Marina Costa/}).first()).toBeVisible();

  await page.goto('/experimentos?category=mechanistic_interpretability', {
    waitUntil: 'networkidle',
  });
  await expect(
    page.getByRole('link', {name: /Sondas de direção de recusa/}).first(),
  ).toBeVisible();
});

test('language switch keeps the page and mobile navigation works', async ({page}) => {
  await page.goto('/artigos/quando-a-recusa-vira-direcao', {waitUntil: 'networkidle'});
  await page.getByRole('button', {name: 'EN', exact: true}).click();
  await page.waitForURL('**/en/articles/quando-a-recusa-vira-direcao', {timeout: 30_000});
  await expect(page.getByRole('link', {name: 'Articles', exact: true}).first()).toBeVisible();
  await expect(page.locator('h1').first()).toHaveText(
    'Quando a recusa vira direção: o que sondas lineares revelam sobre segurança em português',
  );
  await page.getByRole('button', {name: 'PT', exact: true}).click();
  await page.waitForURL('**/artigos/quando-a-recusa-vira-direcao', {timeout: 30_000});

  // Landing directly on /en sets NEXT_LOCALE=en; switching to PT must update
  // the cookie so middleware does not bounce the visitor back to /en.
  await page.goto('/en/articles/quando-a-recusa-vira-direcao', {waitUntil: 'networkidle'});
  await page.getByRole('button', {name: 'PT', exact: true}).click();
  await page.waitForURL('**/artigos/quando-a-recusa-vira-direcao', {timeout: 30_000});
  await page.reload({waitUntil: 'networkidle'});
  await expect(page).toHaveURL(/\/artigos\/quando-a-recusa-vira-direcao$/);
  await expect(page.getByRole('link', {name: 'Artigos', exact: true}).first()).toBeVisible();

  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/', {waitUntil: 'networkidle'});
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth + 1,
  );
  expect(overflow).toBe(true);
  await page.getByRole('button', {name: 'Abrir menu'}).click();
  await page
    .locator('#mobile-navigation')
    .getByRole('link', {name: 'Experimentos', exact: true})
    .click();
  await page.waitForURL('**/experimentos');
  await expect(page.locator('h1').first()).toHaveText('Experimentos');
});

test('administrators review sensitive research and reports', async ({page, request}) => {
  await loginWithDemo(page, 'Entrar como administração');

  await page.goto('/admin/conteudo', {waitUntil: 'networkidle'});
  await expect(
    page.getByRole('heading', {name: 'Experimentos sensíveis aguardando revisão'}),
  ).toBeVisible();
  const pendingTitle = 'A responsible red-teaming protocol for refusal failures in Portuguese-language assistants';
  const pendingSection = page.locator('section', {
    has: page.getByRole('heading', {
      name: 'Experimentos sensíveis aguardando revisão',
    }),
  });
  await expect(pendingSection.getByRole('link', {name: pendingTitle})).toBeVisible();
  await pendingSection.getByRole('button', {name: 'Aprovar publicação'}).click();
  await page.waitForURL('**/admin/conteudo?done=sensitiveApproved', {timeout: 30_000});
  await expect(page.getByText('Publicação sensível aprovada.')).toBeVisible();
  await expect(pendingSection.getByRole('link', {name: pendingTitle})).toHaveCount(0);

  // Approval makes the experiment public and updates the dynamic sitemap.
  const publicPage = await request.get('/experimentos/responsible-red-teaming-refusals');
  expect(publicPage.status()).toBe(200);
  const sitemapAfterApproval = await (await request.get('/sitemap.xml')).text();
  expect(sitemapAfterApproval).toContain('responsible-red-teaming-refusals');

  await page.goto('/admin/denuncias', {waitUntil: 'networkidle'});
  await expect(page.getByRole('heading', {name: 'Denúncias da comunidade'})).toBeVisible();
  const initialReports = await page.locator('article').count();
  expect(initialReports).toBeGreaterThanOrEqual(2);
  await page.getByRole('button', {name: 'Arquivar denúncia'}).first().click();
  await page.waitForURL('**/admin/denuncias?done=dismissed', {timeout: 30_000});
  await expect(page.getByText('Denúncia arquivada.')).toBeVisible();
  await expect(page.locator('article')).toHaveCount(initialReports - 1);

  await page.getByRole('button', {name: 'Ocultar comentário'}).first().click();
  await page.waitForURL('**/admin/denuncias?done=hidden', {timeout: 30_000});
  await expect(page.getByText('Conteúdo ocultado.')).toBeVisible();
});

test('a member publishes an article and another member votes and comments', async ({page}) => {
  await loginWithDemo(page, 'Entrar como membro');
  const title = `Artigo E2E ${Date.now()}`;
  const comment = `Comentário E2E ${Date.now()}: obrigado pelo relato, o método está claro.`;

  await page.goto('/artigos/novo', {waitUntil: 'networkidle'});
  await page.getByLabel('Título', {exact: true}).fill(title);
  await page.getByLabel('Subtítulo').fill('Publicação criada pelo fluxo automatizado de ponta a ponta.');
  await page
    .getByLabel('Conteúdo', {exact: true})
    .fill(
      '# Introdução\n\nEste artigo foi criado pelo teste E2E para verificar o fluxo editorial de ponta a ponta.\n\n## Método\n\nUsamos **Markdown**, código e uma equação $a^2 + b^2 = c^2$.\n\n```python\nprint("teste")\n```\n',
    );
  await page.getByLabel('Temas').fill('Teste E2E, Publicação');
  await page.getByRole('button', {name: 'Publicar', exact: true}).click();
  await page.waitForURL(/\/artigos\/artigo-e2e-\d+/, {timeout: 60_000});
  const articleUrl = page.url();
  await expect(page.locator('h1').first()).toHaveText(title);

  await signOut(page);

  await page.goto('/entrar', {waitUntil: 'networkidle'});
  await page.getByLabel('E-mail').fill('helena.ribeiro@demo.local');
  await page.getByLabel('Senha').fill(DEMO_PASSWORD);
  await page.getByRole('button', {name: 'Entrar', exact: true}).click();
  await page.waitForURL('http://localhost:3000/');
  await expect(page.locator('header')).toContainText('Helena Ribeiro');

  await page.goto(articleUrl, {waitUntil: 'networkidle'});
  const helpful = page.getByRole('button', {name: /Útil/});
  await expect(helpful).toHaveAttribute('aria-pressed', 'false');
  await helpful.click();
  await expect(helpful).toHaveAttribute('aria-pressed', 'true');

  await page.getByPlaceholder('Escreva um comentário construtivo…').fill(comment);
  await page.getByRole('button', {name: 'Publicar comentário'}).click();
  await expect(page.getByText(comment)).toBeVisible();
});

test('a new account verifies email, edits its profile and deletes itself under LGPD', async ({page}) => {
  const suffix = Date.now().toString();
  const email = `e2e.${suffix}@example.org`;
  const username = `e2e_${suffix.slice(-8)}`;
  const fullName = 'Pessoa de Teste E2E';

  await page.goto('/cadastrar', {waitUntil: 'networkidle'});
  await page.getByLabel('Nome', {exact: true}).fill(fullName);
  await page.getByLabel('Nome de usuário').fill(username);
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill('SenhaForte123');
  await page.getByRole('button', {name: 'Criar conta'}).click();
  await page.waitForURL(/\/verificar-email/, {timeout: 30_000});
  await expect(page.getByRole('heading', {name: 'Verifique seu e-mail'})).toBeVisible();

  const link = await findVerificationLink(email);
  await page.goto(link, {waitUntil: 'networkidle'});
  await page.waitForURL('http://localhost:3000/', {timeout: 30_000});
  await expect(page.locator('header')).toContainText(fullName);

  await page.goto('/configuracoes/perfil', {waitUntil: 'networkidle'});
  await page.getByLabel('Biografia curta').fill('Biografia atualizada no teste E2E.');
  await page.getByRole('button', {name: 'Salvar perfil'}).click();
  await expect(page.getByText('Perfil atualizado.')).toBeVisible();

  await page.goto('/configuracoes/conta', {waitUntil: 'networkidle'});
  await expect(page.getByRole('link', {name: 'Baixar meus dados'})).toBeVisible();
  await page.getByLabel('Digite seu nome de usuário para confirmar').fill(username);
  await page.getByRole('button', {name: 'Excluir minha conta'}).click();
  await page.waitForURL('**/entrar?deleted=1', {timeout: 30_000});
  await expect(page.getByText('Conta excluída.')).toBeVisible();

  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill('SenhaForte123');
  await page.getByRole('button', {name: 'Entrar', exact: true}).click();
  await expect(page.getByText('E-mail ou senha inválidos.')).toBeVisible();
});
