// Regras da sessão de login. "Agora" chega como parâmetro (os testes fixam o instante).

export const DIAS_SEM_USO_PARA_EXPIRAR = 7;
const UM_DIA_MS = 86_400_000;

// Cada uso empurra a expiração: a sessão só cai depois de 7 dias sem nenhum pedido.
export function novaExpiracao(agora) {
  return new Date(agora.getTime() + DIAS_SEM_USO_PARA_EXPIRAR * UM_DIA_MS);
}

// Sem data de expiração, a sessão não vale (falha fechada).
export function sessaoExpirada(sessao, agora) {
  if (!(sessao?.expiraEm instanceof Date)) return true;
  return agora.getTime() >= sessao.expiraEm.getTime();
}