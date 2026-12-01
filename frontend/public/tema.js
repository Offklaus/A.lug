// Aplica o modo claro ou escuro antes de a tela aparecer, para não piscar no modo errado.
// A escolha feita no botão do menu fica guardada neste computador; sem escolha, segue o
// modo do sistema operacional. É um arquivo à parte porque a política de segurança da página
// não deixa rodar script escrito dentro do HTML.
(function () {
  var tema = null;
  try {
    tema = window.localStorage.getItem('alug-tema');
  } catch (erro) {
    tema = null;
  }
  if (tema !== 'claro' && tema !== 'escuro') {
    var sistemaEscuro = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    tema = sistemaEscuro ? 'escuro' : 'claro';
  }
  document.documentElement.setAttribute('data-tema', tema);
})();
