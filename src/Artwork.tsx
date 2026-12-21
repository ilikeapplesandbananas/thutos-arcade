import { useId } from 'react'

function Spark({ x, y, s = 1, color = '#fff4c4' }: { x: number; y: number; s?: number; color?: string }) {
  return <path transform={`translate(${x} ${y}) scale(${s})`} fill={color} d="M-3-12h6v9h9v6H3v9h-6V3h-9v-6h9z" />
}

export function Cabinet() {
  return <svg aria-hidden="true" viewBox="0 0 570 340" className="h-full w-full" shapeRendering="crispEdges">
    <defs>
      <pattern id="hero-grid" width="27" height="27" patternUnits="userSpaceOnUse"><path d="M27 0H0V27" stroke="#aeb3ff" strokeOpacity=".24" fill="none" /></pattern>
      <pattern id="hero-check" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M0 0h16v16H0zm16 16h16v16H16z" fill="#4548e5" /></pattern>
    </defs>
    <path d="M40 0H570V340H40z" fill="url(#hero-grid)" />
    <path d="M89 260H534L570 340H29z" fill="#3b41d9" />
    <path d="M89 260H534L570 340H29z" fill="url(#hero-check)" />
    <path d="M175 297h235v8h21v11h-26v7H161v-7h-22v-11h36z" fill="#2326a5" />
    <path d="M88 70h5v10h10v5H93v10h-5V85H78v-5h10zm358 111h5v8h8v5h-8v8h-5v-8h-8v-5h8z" fill="#acacff" />
    <Spark x={460} y={60} s={1.45} color="#ffe571" /><Spark x={146} y={153} s={1.05} color="#75f3db" />
    <Spark x={509} y={124} s={.55} /><Spark x={107} y={219} s={.7} color="#ff9ccd" />
    <Spark x={413} y={30} s={.55} color="#fff" /><Spark x={488} y={251} s={.8} color="#ffe571" />
    <path d="M153 54h7v7h-7zm-34 62h5v5h-5zm359 39h6v6h-6zm-74 79h5v5h-5zm-274 44h6v6h-6zm306-153h6v6h-6z" fill="#898fff" />
    <g stroke="#171540" strokeWidth="7" strokeLinejoin="miter">
      <path d="M208 42h143l47 24v83l-17 30v112l-31 19H188V205l24-40-12-99z" fill="#7776e9" />
      <path d="M351 42l47 24v83l-17 30v112l-31 19V200l21-35-10-80z" fill="#8583f4" />
      <path d="M208 42h143l17 40H199z" fill="#ff83bc" />
      <path d="M200 82h168l-15 84H216z" fill="#b3a8ff" />
      <path d="M217 94h131l-9 60H227z" fill="#242165" />
      <path d="M216 166h137l-3 36H188z" fill="#ffe278" />
      <path d="M188 202h162v28H188z" fill="#ffa6cb" />
      <path d="M188 230h162v80H188z" fill="#aaa0ff" />
    </g>
    <path d="M214 54h133l6 15H210z" fill="#392579" />
    <text x="281" y="66" textAnchor="middle" fill="#fff1ae" fontFamily="'Space Mono', monospace" fontWeight="700" fontSize="12" letterSpacing="2">THUTO'S</text>
    <path d="M226 102h112l-7 43h-97z" fill="#2e36b9" />
    <path d="M277 109h13v6h9v7h-9v7h-13v-7h-8v-7h8zm-13 26h39v4h-39z" fill="#81f4df" />
    <path d="M248 111h4v4h-4zm60 15h4v4h-4zm-69 5h4v4h-4zm81-15h4v4h-4z" fill="#ffda7d" />
    <path d="M229 182h21v6h-21zm6-22h8v23h-8z" fill="#26194c" /><path d="M230 150h18v5h4v9h-4v5h-18v-5h-5v-9h5z" fill="#201747" /><path d="M231 155h15v9h-15z" fill="#ff6ba7" /><path d="M231 155h6v4h-6z" fill="#ffd1d8" />
    <path d="M284 177h14v8h-14zm18 8h14v8h-14zm18-8h14v8h-14z" fill="#292050" /><path d="M286 177h10v4h-10zm18 8h10v4h-10zm18-8h10v4h-10z" fill="#f26da7" />
    <path d="M209 240h121v56H209z" fill="#8a7deb" /><path d="M239 246h59v42h-59z" fill="#2a245e" /><path d="M247 253h43v28h-43z" fill="#574e9a" /><path d="M254 261h11v4h-11zm18 0h11v4h-11z" fill="#ffe278" />
    <path d="M358 210l15-12v85l-15 10z" fill="#6e69cb" /><path d="M367 106l23-14v50l-26 16z" fill="#a29afa" />
    <path d="M194 237h5v61h-5zm7-28h139v4H201z" fill="#d5ccff" />
  </svg>
}

const dark = '#1c2441'
function Ball({ x, y, r, color, number }: { x: number; y: number; r: number; color: string; number?: string }) {
  return <g transform={`translate(${x} ${y})`}><circle cy="4" r={r} fill={dark} opacity=".22" /><circle r={r} fill={color} stroke={dark} strokeWidth="2.5" />
    <path d={`M${-r * .68} ${-r * .45}Q${-r * .4} ${-r * .85} 0 ${-r * .8}`} fill="none" stroke="#fff" opacity=".5" strokeLinecap="round" strokeWidth="3" />
    {number && <><circle cx="2" cy="2" r={r * .53} fill="#fff9e7" /><text x="2" y={2 + r * .24} fontSize={r * .72} textAnchor="middle" fontWeight="900" fill={dark}>{number}</text></>}
  </g>
}

function Tile({ x, y, letter, rotate = 0, color = '#fff4cd' }: { x: number; y: number; letter: string; rotate?: number; color?: string }) {
  return <g transform={`translate(${x} ${y}) rotate(${rotate})`}><rect x="-21" y="-16" width="42" height="39" rx="7" fill={dark} /><rect x="-21" y="-21" width="42" height="39" rx="7" fill={color} stroke={dark} strokeWidth="2.5" /><text x="0" y="8" textAnchor="middle" fontWeight="900" fontSize="26" fill={dark}>{letter}</text></g>
}

function Cup({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${s})`} stroke={dark} strokeWidth="3" strokeLinejoin="round"><path d="M-24 0h48l-8 40Q0 48-16 40z" fill="#fa4868" /><path d="M-17 11l5 23" stroke="#ffb1a9" strokeWidth="4" /><ellipse rx="24" ry="8" fill="#fff3e5" /><ellipse rx="18" ry="4" fill="#982848" stroke="none" /></g>
}

export function GameArt({ game, color, shade }: { game: string; color: string; shade: string }) {
  const p = useId()
  const pool = game === '8ball' || game === '9ball'
  return <svg aria-hidden="true" viewBox="0 0 300 156" preserveAspectRatio="xMidYMid slice" className="block h-full w-full">
    <defs><pattern id={p} width="13" height="13" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.15" fill={shade} opacity=".50" /></pattern></defs>
    <path d="M0 0h300v156H0z" fill={color} /><path d="M0 0h300v156H0z" fill={`url(#${p})`} />
    <circle cx="151" cy="77" r="59" fill={shade} opacity=".43" />
    <circle cx="151" cy="77" r="70" fill="none" stroke={shade} strokeWidth="1.5" opacity=".65" />
    <Spark x={58} y={40} s={.65} /><Spark x={236} y={112} s={.85} /><Spark x={227} y={36} s={.42} />
    <ellipse cx="150" cy="126" rx="76" ry="9" fill={dark} opacity=".13" />
    {pool && <>
      <path d="M76 119l136-94 8 7-137 98z" fill="#e5a760" stroke={dark} strokeWidth="2.5" />
      <Ball x={187} y={99} r={23} color={game === '8ball' ? '#ffce71' : '#f4f2de'} />
      <Ball x={123} y={104} r={21} color={game === '8ball' ? '#fbf1da' : '#56ab79'} />
      <Ball x={151} y={68} r={39} color={game === '8ball' ? '#28324a' : '#ffd449'} number={game === '8ball' ? '8' : '9'} />
    </>}
    {game === 'basketball' && <>
      <path d="M160 38l67-11v42l-67 11z" fill="#ffecda" stroke={dark} strokeWidth="3" strokeLinejoin="round" />
      <path d="M180 49l29-5v21l-29 5z" fill="none" stroke="#e26548" strokeWidth="3" />
      <path d="M164 77l8 30 34-5 8-31m-42 22l34-5m-28-13l11 29 12-33" fill="none" stroke="#fff1dd" strokeWidth="3" />
      <ellipse cx="189" cy="74" rx="28" ry="6" transform="rotate(-10 189 74)" fill="none" stroke={dark} strokeWidth="4" />
      <g transform="translate(128 87) rotate(-24)"><Ball x={0} y={0} r={37} color="#fc8d42" /><path d="M-36 0h72M0-36v72M-24-27q36 27 0 54M24-27q-36 27 0 54" fill="none" stroke={dark} strokeWidth="2.8" /></g>
      <path d="M77 90l-18 9m23 6l-23 13" stroke="#fff1dd" strokeWidth="3" strokeLinecap="round" />
    </>}
    {game === 'cuppong' && <><Cup x={180} y={61} s={1.02} /><Cup x={124} y={67} s={.96} /><Cup x={152} y={92} s={1.05} /><path d="M164 36q-35-26-65 6" stroke="#fff1df" strokeWidth="2.5" strokeDasharray="5 5" fill="none" /><Ball x={165} y={34} r={13} color="#fffae9" /></>}
    {game === 'minigolf' && <><path d="M67 105l70-40 95 27-67 49z" fill="#325646" stroke={dark} strokeWidth="3" /><path d="M67 99l70-38 95 25-67 46z" fill="#9ee381" stroke={dark} strokeWidth="3" /><ellipse cx="161" cy="91" rx="18" ry="8" fill="#273b38" /><path d="M161 91V25l44 13-44 15" fill="#ff836e" stroke={dark} strokeWidth="3" strokeLinejoin="round" /><Ball x={109} y={101} r={10} color="#fffae9" /></>}
    {(game === 'archery' || game === 'darts') && <g transform="rotate(-13 147 78)"><circle cx="147" cy="79" r="51" fill={dark} stroke={dark} strokeWidth="5" />{(game === 'archery' ? ['#f7e8d3','#524e81','#64bbed','#ec5671','#ffcf62'] : ['#f9e7d2','#e66b74','#454459','#f7e8d3','#e66b74']).map((fill, i) => <circle key={i} cx="143" cy="76" r={48 - i * 10} fill={fill} stroke={dark} strokeWidth="1.8" />)}<path d="M145 77l80-36-1-10 19-8-5 14 10 5-19 9-4-6" fill="#ffe28a" stroke={dark} strokeWidth="3" strokeLinejoin="round" /></g>}
    {game === 'knockout' && <><path d="M73 105l48-22 84 6 23 20-44 26-79-4z" fill="#d9f4fa" stroke={dark} strokeWidth="3" />{[111, 183].map((x, i) => <g key={x} transform={`translate(${x} ${i ? 69 : 84}) rotate(${i ? 13 : -12})`}><ellipse rx="27" ry="35" fill={i ? '#795fc2' : '#3775a8'} stroke={dark} strokeWidth="3" /><ellipse cy="7" rx="17" ry="24" fill="#fff4df" /><circle cx="-7" cy="-8" r="2.4" fill={dark} /><circle cx="7" cy="-8" r="2.4" fill={dark} /><path d="M-6-2h12L0 5z" fill="#ed9c49" /></g>)}</>}
    {game === 'wordhunt' && <><Tile x={122} y={54} letter="W" rotate={-13} /><Tile x={174} y={53} letter="O" rotate={8} color="#bff5c0" /><Tile x={125} y={106} letter="R" rotate={-8} color="#bff5c0" /><Tile x={179} y={104} letter="D" rotate={12} /></>}
    {game === 'anagrams' && <><path d="M91 73q20-61 93-34m10-7l-8 10-13 2m35 41q-20 61-93 34m-10 7l8-10 13-2" fill="none" stroke="#fff3df" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /><Tile x={104} y={85} letter="A" rotate={-15} /><Tile x={151} y={73} letter="B" rotate={-5} color="#ffe099" /><Tile x={198} y={84} letter="C" rotate={14} /></>}
    {game === 'wordbites' && <><Tile x={149} y={38} letter="B" color="#b3e9ff" /><Tile x={103} y={81} letter="B" /><Tile x={149} y={81} letter="I" color="#b3e9ff" /><Tile x={195} y={81} letter="T" /><Tile x={149} y={124} letter="E" color="#b3e9ff" /></>}
  </svg>
}
