// Middleware da Vercel: as páginas do hub só abrem com o login feito. Sem cookie de sessão válido
// (assinatura certa e ainda no prazo), vai para /entrar, que depois volta para a página pedida.
// Aqui não se consulta o banco: se a pessoa foi desativada, a página abre, mas a primeira chamada à API
// (o comum.js pergunta "eu" ao abrir) responde 401 e manda para /entrar. Os dados ficam sempre protegidos
// nas funções (api/_sessao.js); este arquivo só não deixa o HTML das ferramentas aberto para quem não entrou.
import { next } from '@vercel/functions/middleware';   // só o next(): leve para rodar no Edge
import { lerToken, cookieDe } from './api/_token.js';

// A lista precisa ser escrita por extenso: a Vercel lê o matcher no build, sem rodar o código.
// Página nova? Acrescente aqui as duas formas (com e sem .html). O cadencia-sdr.js tem as mensagens do SDR: só para quem entrou.
export const config = {
  matcher: [
    '/', '/index', '/index.html',
    '/hub', '/hub.html', '/processos', '/processos.html', '/distribuidor', '/distribuidor.html',
    '/calculadora', '/calculadora.html', '/custos', '/custos.html', '/acessos', '/acessos.html',
    '/usuarios', '/usuarios.html', '/gestao', '/gestao.html', '/midia/:caminho*',
    '/cadencia-sdr.js'
  ]
};

export default async function middleware(request) {
  if (await lerToken(cookieDe(request))) return next();
  const url = new URL(request.url);
  const volta = url.pathname.replace(/\.html$/, '').replace(/^\/index$/, '/') + url.search;
  const destino = new URL('/entrar', url);
  if (volta !== '/' && !url.pathname.startsWith('/midia/')) destino.searchParams.set('volta', volta);
  return Response.redirect(destino, 302);
}
