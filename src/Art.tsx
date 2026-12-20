const colors: Record<string, string> = {
  x: '#242738',
  y: '#ffcc36',
  o: '#ea8529',
  w: '#fffbea',
  p: '#ff98b1',
  r: '#ec6183',
  h: '#ffc9d2',
  b: '#916046',
  c: '#65d5fa',
  d: '#5085d8',
  g: '#67d974',
  v: '#339c66',
  a: '#ff5948',
  s: '#c3cadb',
  t: '#68748d',
}
const sprites = [
  `.....xxxx
...xxxyyyx
..xyyyyyyyxx..xx
.xyywyyyyyyyxxox
.xyxxxyxxyyyyoyx
xyyxxyyyxyxyyyox
xyyyyyxyyyyxxyyx
xoxxoyyyxyyyxxox
.xyooyyyyyox..xx
..xxoooooxx
....xxxxx`,
  `.....x..x
....x..x
.....x..x
..xxxxxxxxxx
.xwwwwwwwwwwx
.xbbbbbbbbbbx
..xwwwwwwwwx
..xoooooooox
..xoyyxxoyox
..xoyxbbxyox
...xoyxxoox
...xoooooox
...xwwwwwwx
....xxxxxx`,
  `.....xxxxx
.xx.xsssssxx
xxxxxxxxxxxxxx
xsssssxxxssayx
xssxxxtttxxssx
xttxttxxxtxxtx
xbxxtxwcctxxbx
xbxxtxccdtxxbx
xbxxtxdddtxxbx
xttxxtxxxtxxtx
xsssxxtttxxssx
.xxxxxxxxxxxx`,
  `......xx..xxxx
.......xxxggvx
.......xxvvvx
...xxxx.xx
..xaaaaxxaaxx
.xawwaaaaaaaax
.xawaaaaaaaaarx
.xaaaaaaaaaaarx
.xaaaaaaaaaarrx
..xaaaaaaaarrx
..xraaaaaarrx
...xrrrxrrrx
....xxx.xxx`,
  `.........xxxxx
..........xggx
.........xgggx
........xggxgx
....xx.xggx.xx
...xggxggx..xx
..xgxgggx..xgx
.xgx.xxx...xgx
.xx.....xx.xgx
.....xx.xgx.xgx
..xx.xgxxgx.xgx
..xgxxgxxgx.xgx
..xxxxxxxxxxxxx`,
  `..xx..xx..xx
..xpxxppxxpx
..xphppppppx
..xpppppprrx
..xrpppprrrx
...xrrrrrrx
....xxxxxx
.xx...x...xx
.xgx..x..xgx
.xggx.x.xggx
..xgvxxxxvx
...xxvxvvx
.....xxx`,
  `...xxxxx
..xyyyyox
.xywwyyyox
xyyyoyyyyox
xyyooyyyyox
xyyyoyyyyox
xyyyoyyyyox
xoyyyyyyyox
.xoyyyyyox
..xooooox
...xxxxx`,
  `.....xxxx..........xxxx
....xhhhhxx......xxhhhhx
....xhpppppxxxxxxppppphx
....xhprpppppppppppprphx
....xpppppxxxxxxxxpppppx
...xhpppppppppppppppppppx
..xhpppppppppppppppppppppx
.xhhppppppppppppppppppppprx
.xhpppppppppppppppppppppprx
xhpppppxxppppppppppxxppppprx
xhpppppxxppppppppppxxppppprx..xx
xhpppppxxppxxxxxxppxxppppprx.xppx
xppprrrpppxhhhhhhxppprrrpprxxppx
xppppppppxppxppxppxppppppprxppx
xppppppppxprxppxrpxppppppprxxx
.xrpppppppxrrrrrrxppppppprx
.xrppppppppxxxxxxppppppprrx
..xrrppppppppppppppppprrrx
...xxrrrrrrrrrrrrrrrrrrxx
....xrrrxxxxxxxxxxxxrrrx
....xxxx............xxxx`,
]
export function Pixel({ n }: { n: number }) {
  const rows = sprites[n].split('\n')
  return (
    <svg
      aria-hidden="true"
      viewBox={
        '0 0 ' + Math.max(...rows.map((r) => r.length)) + ' ' + rows.length
      }
      shapeRendering="crispEdges"
    >
      {rows.map((row, y) =>
        Array.from(
          row,
          (v, x) =>
            colors[v] && (
              <rect key={x} x={x} y={y} width="1" height="1" fill={colors[v]} />
            ),
        ),
      )}
    </svg>
  )
}
export function Scene({ rank = 0 }: { rank?: number }) {
  return (
    <div className="scene" aria-hidden="true">
      <svg viewBox="0 0 400 170" preserveAspectRatio="none" className="land">
        <path
          fill="#fffdee"
          d="M12 65h12V54h18V42h33v12h12v11h16v10H12zM290 35h12V23h18V12h22v11h18v12h14v9h-84z"
        />
        <path
          fill="#85cf93"
          d="M0 170v-15h36v-12h24v-11h33v-10h50v11h140v-19h20V99h25V88h48v12h24v70z"
        />
        <path
          fill="#bbec80"
          d="M0 170v-9h42v-9h33v-10h65v-9h130v12h40v-12h27v-9h63v46z"
        />
        <path
          fill="#6dbf76"
          d="M95 154h201v7H95zM350 146h8v-6h6v6h7v5h-21zM52 158v-6h7v6z"
        />
      </svg>
      <i className="pig">
        <span className="hat">
          {['', '🧢', '🎧', '🎓', '🎩', '💎', '👑', '🏰', '🚀', '🌟'][rank]}
        </span>
        <Pixel n={7} />
      </i>
      <i className="floating">
        <Pixel n={6} />
      </i>
      {[0, 1, 2, 3, 4].map((n) => (
        <i
          key={n}
          className="stack"
          style={{
            right: n < 3 ? '20%' : '64%',
            bottom: 9 + (n % 3) * 6 + '%',
          }}
        >
          <Pixel n={6} />
        </i>
      ))}
      <b>✦</b>
      <b>✦</b>
    </div>
  )
}
