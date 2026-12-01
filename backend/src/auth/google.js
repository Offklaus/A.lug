// Login com Google por OpenID Connect, fluxo de código com PKCE, todo no backend (openid-client).
// O segredo do cliente fica no servidor; nenhum token do Google chega ao navegador.
import * as oidc from 'openid-client';

const EMISSOR = new URL('https://accounts.google.com');

// urlDeRetorno: <URL_PUBLICA>/api/auth/google/retorno, igual ao cadastrado no cliente OAuth do Google.
export function provedorGoogle({ clientId, clientSecret, urlDeRetorno }) {
  // A configuração do Google (endereços e chaves) é buscada na primeira entrada; se falhar, tenta de novo na próxima.
  let configuracao = null;
  function configurar() {
    configuracao ??= oidc.discovery(EMISSOR, clientId, clientSecret).catch((erro) => {
      configuracao = null;
      throw erro;
    });
    return configuracao;
  }

  return {
    // Endereço do Google para onde o navegador vai, e o segredo (state, nonce e verificador do
    // PKCE) que fica num cookie curto até a volta.
    async inicio() {
      const segredo = { estado: oidc.randomState(), nonce: oidc.randomNonce(), verificador: oidc.randomPKCECodeVerifier() };
      const url = oidc.buildAuthorizationUrl(await configurar(), {
        redirect_uri: urlDeRetorno,
        scope: 'openid email profile',
        state: segredo.estado,
        nonce: segredo.nonce,
        code_challenge: await oidc.calculatePKCECodeChallenge(segredo.verificador),
        code_challenge_method: 'S256',
        prompt: 'select_account'
      });
      return { url: url.href, segredo };
    },

    // Troca o código pelo ID token, que a biblioteca valida (emissor, audiência, validade, nonce e state).
    async retorno(urlAtual, segredo) {
      const tokens = await oidc.authorizationCodeGrant(await configurar(), urlAtual, {
        pkceCodeVerifier: segredo.verificador,
        expectedState: segredo.estado,
        expectedNonce: segredo.nonce,
        idTokenExpected: true
      });
      const dados = tokens.claims();
      const email = String(dados.email ?? '');
      return {
        sub: String(dados.sub),
        email,
        emailVerificado: dados.email_verified === true,
        nome: String(dados.name || email).slice(0, 200),
        foto: typeof dados.picture === 'string' ? dados.picture : null
      };
    }
  };
}