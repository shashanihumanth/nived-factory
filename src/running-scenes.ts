/** The lines shown while an agent works, each with a small scene in which our character does what the line says. */

/** The logo's body, in whole numbers because it is only 16px high here. */
const BODY = '<path d="M92 0C93 3 94 6 95 10C95 13 96 16 96 19C96 23 96 26 95 29C95 32 94 36 92 39C91 42 90 45 88 47C86 50 84 53 82 55C80 57 77 59 74 61C72 63 69 65 66 66C63 67 60 68 57 69C53 70 49 69 47 70C44 71 43 74 41 76C38 78 36 80 34 81C31 83 29 84 26 85C23 86 20 87 18 88C15 89 12 89 9 90C6 90 3 90 0 90C-3 90 -6 90 -9 89C-11 89 -14 88 -17 87C-20 86 -22 85 -25 84C-28 82 -30 81 -32 79C-35 77 -36 75 -39 74C-42 73 -46 74 -49 74C-52 74 -55 73 -59 72C-62 71 -65 70 -68 68C-71 67 -74 65 -76 63C-79 61 -81 59 -84 56C-86 54 -88 51 -90 48C-91 46 -93 42 -94 39C-95 36 -96 33 -97 30C-97 26 -98 23 -98 20C-98 16 -97 13 -97 10C-96 7 -95 3 -94 0C-92 -3 -91 -6 -89 -8C-87 -11 -85 -14 -83 -16C-81 -19 -78 -21 -76 -23C-74 -25 -72 -27 -72 -29C-71 -32 -71 -35 -71 -38C-70 -40 -70 -43 -69 -46C-68 -48 -67 -51 -65 -53C-64 -56 -62 -58 -60 -60C-59 -62 -57 -64 -54 -66C-52 -68 -50 -70 -48 -71C-45 -73 -43 -74 -40 -75C-37 -76 -34 -76 -32 -77C-29 -77 -26 -77 -23 -77C-21 -77 -18 -77 -15 -77C-12 -76 -10 -75 -7 -74C-5 -74 -2 -72 0 -71C3 -70 5 -68 7 -66C9 -65 11 -64 13 -64C15 -64 18 -66 20 -66C23 -67 26 -67 28 -67C31 -68 34 -67 36 -67C39 -67 41 -66 44 -65C47 -64 49 -63 51 -62C54 -61 56 -59 58 -57C60 -56 62 -54 64 -52C65 -50 67 -48 68 -45C70 -43 71 -40 72 -38C72 -35 73 -33 74 -30C74 -27 73 -24 74 -22C75 -20 78 -18 81 -16C83 -13 85 -11 87 -8C89 -6 90 -3 92 0Z" fill="#c56141"/>'
const GRAY = '#8a8a8a'
const BLUE = '#4f83cc'
const AMBER = '#d19a2a'
const WHITE = '#f9f9f9'

const stroke = (color: string, width: number, path: string, more = '') =>
  `<path d="${path}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`
const fill = (color: string, path: string, more = '') => `<path d="${path}" fill="${color}" ${more}/>`

const eyes = {
  open: stroke(WHITE, 21, 'M-12 -19V3M31 -21V1'),
  squint: stroke(WHITE, 18, 'M-36 -30L-4 -9L-36 12M58 -32L26 -11L58 10'),
  happy: stroke(WHITE, 17, 'M-28 0Q-12 -30 4 0M22 -2Q38 -32 54 -2'),
  sleepy: stroke(WHITE, 17, 'M-26 -4H2M24 -6H52'),
  stern: stroke(WHITE, 18, 'M-24 -20L2 -8M54 -22L28 -10'),
  visor: '<rect x="-46" y="-46" width="122" height="66" rx="14" fill="#3d3d3d"/>' + stroke(AMBER, 14, 'M-20 -14H52'),
}
/** The character. `b` is the part that moves. */
const nived = (look: keyof typeof eyes) => `<g class="b">${BODY}${eyes[look]}</g>`

/** Movements of the body. All origins are on the ground, below its middle. */
const PUSH = '.b{transform-origin:0 90px;animation:b .6s steps(6) infinite alternate}@keyframes b{to{transform:scale(1.07,.86)}}'
const LEAN = '.b{transform-origin:0 90px;animation:b .6s steps(6) infinite alternate}@keyframes b{to{transform:skewX(-7deg)}}'
const HOP = '.b{animation:b .3s steps(3) infinite alternate}@keyframes b{from{transform:translateY(6px)}to{transform:translateY(-18px)}}'

/**
 * Each scene as shapes and their movement. The character stands at 0,0 on a ground at y=90, with room for one prop
 * from x=100 to x=250. Movements take steps, ten a second: that looks smooth at 20px and costs a processor little.
 */
export const scenes: Readonly<Record<string, readonly [shapes: string, movement: string]>> = {
  'Sweating binaries': [
    nived('squint')
      + stroke(BLUE, 17, 'M112 -96L126 -106V-52', 'class="d"')
      + stroke(BLUE, 16, 'M124 -104C104 -104 104 -54 124 -54S144 -104 124 -104Z', 'class="d e" transform="translate(56 84)"'),
    PUSH + '.d{animation:d 1.2s steps(6) infinite}.e{animation-delay:-.6s}'
      + '@keyframes d{0%{transform:translate(-30px,20px);opacity:0}50%{transform:translate(50px,10px);opacity:1}100%{transform:translate(95px,140px);opacity:.3}}',
  ],
  'Hammering semicolons': [
    nived('open')
      + `<g class="s"><circle cx="206" cy="36" r="13" fill="${BLUE}"/>${stroke(BLUE, 20, 'M207 70Q207 84 197 92')}</g>`
      + `<g class="h">${stroke(AMBER, 14, 'M108 50V-32')}<rect x="76" y="-62" width="64" height="34" rx="7" fill="${GRAY}"/></g>`,
    LEAN + '.h{transform-origin:108px 50px;animation:h .8s step-end infinite}.s{transform-origin:206px 100px;animation:s .8s step-end infinite}'
      + '@keyframes h{0%{transform:rotate(-20deg);animation-timing-function:steps(4)}50%{transform:rotate(74deg);animation-timing-function:step-end}62%{transform:rotate(62deg);animation-timing-function:steps(3)}100%{transform:rotate(-20deg)}}'
      + '@keyframes s{0%{transform:none}50%{transform:scale(1.15,.7)}75%{transform:none}}',
  ],
  'Bribing the compiler': [
    nived('sleepy')
      + `<circle class="c" cx="126" cy="26" r="24" fill="${AMBER}"/>`
      + `<rect x="168" y="-50" width="80" height="140" rx="12" fill="${GRAY}"/>${stroke(WHITE, 12, 'M188 -26L204 -12L188 2M214 4H230')}${stroke('#3d3d3d', 12, 'M174 16V40')}`,
    LEAN + '.c{animation:c 1.2s step-end infinite}@keyframes c{0%{transform:translateX(-26px) scale(1);animation-timing-function:steps(3)}30%{transform:none;animation-timing-function:step-end}50%{transform:none;animation-timing-function:steps(4)}90%,100%{transform:translateX(74px)}}',
  ],
  'Herding pointers': [
    nived('open')
      + fill(BLUE, 'M116 10V84L133 68L146 96L160 89L147 63H170Z', 'class="p"')
      + fill(GRAY, 'M190 10V84L207 68L220 96L234 89L221 63H244Z', 'class="p q"'),
    HOP + '.p{animation:p .3s steps(3) infinite alternate}.q{animation-delay:-.3s}@keyframes p{from{transform:translate(-4px,0)}to{transform:translate(6px,-56px) rotate(4deg)}}',
  ],
  'Greasing the pipeline': [
    nived('open')
      + `<g class="o">${fill(GRAY, 'M112 -96H160V-40H112Z')}${stroke(GRAY, 12, 'M160 -58L204 -84')}</g>`
      + fill(AMBER, 'M206 -62C216 -46 222 -38 222 -28A16 16 0 0 1 190 -28C190 -38 196 -46 206 -62Z', 'class="d"')
      + `<path d="M104 48H250V84H104Z" fill="${GRAY}"/><path d="M160 38H180V94H160Z" fill="${BLUE}"/>`,
    PUSH + '.o{transform-origin:112px -40px;animation:o .6s steps(3) infinite alternate}@keyframes o{to{transform:rotate(12deg)}}'
      + '.d{transform-origin:206px -62px;animation:d 1.2s step-end infinite}@keyframes d{0%{transform:scale(0);animation-timing-function:steps(6)}50%{transform:none;animation-timing-function:steps(4)}85%,100%{transform:translateY(80px)}}',
  ],
  'Welding brackets': [
    nived('visor')
      + stroke(GRAY, 18, 'M156 -20H130V84H156M212 -20H238V84H212')
      + `<g class="f">${stroke(AMBER, 13, 'M184 6V58M158 32H210M166 14L202 50M202 14L166 50')}</g>`
      + stroke(AMBER, 12, 'M160 -36L150 -56M184 -44V-66M208 -36L218 -56', 'class="k"'),
    LEAN + '.f{transform-origin:184px 32px;animation:f .6s step-end infinite}@keyframes f{0%{transform:none}33%{transform:scale(.45) rotate(20deg)}50%{transform:scale(1.1) rotate(40deg)}83%{transform:scale(.6)}}'
      + '.k{animation:k .6s steps(6) infinite}@keyframes k{from{transform:translateY(40px)}to{transform:translateY(-34px);opacity:0}}',
  ],
  'Feeding the hamsters': [
    nived('happy')
      + `<g class="w"><circle cx="184" cy="26" r="58" fill="none" stroke="${GRAY}" stroke-width="13"/>${stroke(GRAY, 8, 'M184 -30V-14M184 66V82M128 26H144M224 26H240')}</g>`
      + `<g class="m"><ellipse cx="182" cy="50" rx="33" ry="22" fill="${AMBER}"/><circle cx="208" cy="36" r="15" fill="${AMBER}"/><circle cx="213" cy="33" r="5" fill="#3d3d3d"/></g>`
      + `<circle class="g" cx="96" cy="-60" r="13" fill="${BLUE}"/>`,
    PUSH + '.w{transform-origin:184px 26px;animation:w .9s steps(9) infinite}@keyframes w{to{transform:rotate(-90deg)}}'
      + '.m{animation:m .2s step-end infinite}@keyframes m{50%{transform:translateY(-9px)}}'
      + '.g{animation:g 1.2s step-end infinite}@keyframes g{0%{transform:none;animation-timing-function:steps(3)}30%{transform:translate(50px,-40px);animation-timing-function:steps(5)}80%,100%{transform:translate(116px,88px);opacity:0}}',
  ],
  'Interrogating a bug': [
    nived('stern')
      + `<g class="l">${fill(AMBER, 'M176 -84L118 90H248L196 -84Z', 'opacity=".7"')}${fill(GRAY, 'M160 -84Q186 -140 212 -84Z')}</g>`
      + `<g class="u">${stroke('#3d3d3d', 9, 'M154 44L140 34M154 62H136M154 78L142 90M214 44L228 34M214 62H232M214 78L226 90')}<ellipse cx="184" cy="60" rx="32" ry="28" fill="#3d3d3d"/>${stroke(WHITE, 11, 'M174 52V54M196 52V54')}</g>`,
    LEAN + '.l{transform-origin:186px -130px;animation:l 1.2s steps(6) infinite alternate}@keyframes l{from{transform:rotate(5deg)}to{transform:rotate(-5deg)}}'
      + '.u{animation:u .2s step-end infinite}@keyframes u{50%{transform:translateX(7px)}}',
  ],
  'Burning midnight tokens': [
    nived('sleepy')
      + `<g fill="${GRAY}"><rect x="132" y="70" width="88" height="20" rx="9"/><rect x="138" y="44" width="88" height="20" rx="9"/><rect x="130" y="18" width="88" height="20" rx="9"/></g>`
      + `<g class="f">${fill(AMBER, 'M174 -92C186 -62 212 -46 208 -14C206 8 142 8 140 -14C138 -34 158 -40 158 -60C168 -56 172 -70 174 -92Z')}${fill('#c56141', 'M174 -42C182 -28 192 -22 190 -8C188 4 160 4 158 -8C158 -20 170 -26 174 -42Z')}</g>`
      + fill(BLUE, 'M236 -120A26 26 0 1 0 248 -76A30 30 0 0 1 236 -120Z'),
    PUSH + '.f{transform-origin:174px 12px;animation:f .6s step-end infinite}@keyframes f{0%{transform:none}17%{transform:scale(.94,1.1)}33%{transform:skewX(6deg)}50%{transform:scale(1.05,.86)}67%{transform:skewX(-7deg)}83%{transform:scale(.96,1.05)}}',
  ],
  'Polishing the stack trace': [
    nived('happy')
      + `<g fill="${GRAY}"><rect x="112" y="66" width="136" height="24" rx="6"/><rect x="112" y="34" width="112" height="24" rx="6"/><rect x="112" y="2" width="128" height="24" rx="6"/></g>`
      + fill(BLUE, 'M112 0Q106 -34 134 -34H152Q178 -34 172 0Z', 'class="r"')
      + fill(AMBER, 'M222 -92L230 -70L252 -62L230 -54L222 -32L214 -54L192 -62L214 -70Z', 'class="t"'),
    LEAN + '.r{animation:r .6s steps(6) infinite alternate}@keyframes r{to{transform:translateX(66px)}}'
      + '.t{transform-origin:222px -62px;animation:t 1.2s step-end infinite}@keyframes t{0%{transform:scale(0)}50%{transform:scale(.5)}58%{transform:none}83%{transform:scale(.5)}}',
  ],
  'Untangling spaghetti': [
    nived('squint')
      + stroke(AMBER, 13, 'M72 30Q92 4 112 30T152 30', 'stroke-dasharray="26 20" class="n"')
      + `<g class="g">${stroke(AMBER, 13, 'M140 26C140 -40 236 -30 234 30S150 92 150 40S214 -14 214 30S172 70 172 42S196 16 196 34')}</g>`,
    LEAN + '.n{animation:n .5s steps(5) infinite}@keyframes n{to{stroke-dashoffset:46px}}.g{transform-origin:188px 30px;animation:g .6s steps(6) infinite alternate}@keyframes g{from{transform:rotate(-24deg)}to{transform:rotate(24deg) scale(.92)}}',
  ],
  'Tightening loose types': [
    nived('squint')
      + `<g class="x"><path d="M186 -21L224 1V45L186 67L148 45V1Z" fill="${BLUE}"/>${stroke(WHITE, 13, 'M170 8H202M186 8V42')}</g>`
      + `<g class="w"><circle cx="186" cy="23" r="54" fill="none" stroke="${GRAY}" stroke-width="18"/>${stroke(GRAY, 24, 'M186 -40V-112')}</g>`,
    PUSH + '.x,.w{transform-origin:186px 23px;animation:x 1.2s step-end infinite}.w{animation-name:w}'
      + '@keyframes x{0%{transform:none;animation-timing-function:steps(6)}50%,100%{transform:rotate(60deg)}}'
      + '@keyframes w{0%{transform:rotate(-20deg);animation-timing-function:steps(6)}50%{transform:rotate(40deg);animation-timing-function:steps(4)}100%{transform:rotate(-20deg)}}',
  ],
}

/** One scene as a picture, in the 3 to 2 shape of its place in the chat. */
export const picture = (shapes: string, movement = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 240"><style>${movement}</style><g transform="translate(103 135)">${shapes}</g></svg>`
