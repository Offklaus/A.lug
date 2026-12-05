// A logo do A.lug: a assinatura horizontal, com o monograma Marcador (A, ponto, l, u e g num traço só)
// e o nome escrito no mesmo traço. Tudo em currentColor: a cor vem do CSS (.marca usa a --tinta),
// por isso a logo acompanha o modo escuro sem precisar da versão branca.
const TRACO = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' };

export function Logo() {
  return (
    <svg className="logo" viewBox="9.5 11.5 520.42 234" role="img" aria-label="A.lug">
      <g {...TRACO} strokeWidth="21">
        <path d="M20 126 L62 22 L76 152 C78.6 176 92 190 106 190 C117 190 124 182 124 170" />
        <path d="M27.3 108 H71.3" />
        <path d="M124 128 V204 C124 222 112 230 99 230 C88 230 79 225 73 217" />
      </g>
      <circle cx="123" cy="97" r="11" fill="currentColor" />
      <g transform="translate(184.71 194.29) scale(2)">
        <path
          {...TRACO}
          strokeWidth="6.21"
          d="M0 0 L22 -54 L44 0 M7.33 -18 H36.67 M71 -58 V0 M86 -40 V-16 A15 16 0 0 0 116 -16 M116 -40 V0 M169 -20 A20 20 0 1 1 129 -20 A20 20 0 1 1 169 -20 Z M169 -40 V4 A18 18 0 0 1 135.41 13"
        />
        <circle cx="56" cy="0" r="4.97" fill="currentColor" />
      </g>
    </svg>
  );
}
