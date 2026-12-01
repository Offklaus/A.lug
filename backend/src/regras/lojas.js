// Regras das lojas: para onde a pessoa vai depois do login.

// Sem conta, o login falhou: volta para Entrar com o aviso. Conta sem loja cadastra a loja primeiro.
export function destinoDepoisDoLogin({ conta, loja }) {
  if (!conta) return '/entrar?erro=1';
  return loja ? '/' : '/nova-loja';
}