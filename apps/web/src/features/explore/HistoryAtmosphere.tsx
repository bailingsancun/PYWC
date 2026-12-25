import type { CSSProperties } from 'react'

const motes = [
  [86, 176], [214, 702], [338, 132], [462, 520], [596, 244], [718, 742],
  [842, 116], [974, 608], [1098, 276], [1218, 724], [1326, 164], [1390, 488],
] as const

export function HistoryAtmosphere() {
  return (
    <div className="history-atmosphere" aria-hidden="true">
      <svg viewBox="0 0 1440 900" preserveAspectRatio="none">
        <g className="history-atmosphere__curtains history-atmosphere__curtains--far">
          <path d="M88 -70 C 202 132, 18 326, 122 970" />
          <path d="M384 -70 C 500 176, 318 392, 426 970" />
          <path d="M742 -70 C 858 158, 674 386, 786 970" />
          <path d="M1098 -70 C 1210 166, 1034 418, 1142 970" />
          <path d="M1372 -70 C 1456 188, 1320 432, 1420 970" />
        </g>
        <g className="history-atmosphere__curtains history-atmosphere__curtains--near">
          <path d="M-64 24 C 112 214, -18 494, 154 926" />
          <path d="M526 -52 C 662 174, 510 446, 650 952" />
          <path d="M920 -42 C 1066 194, 908 452, 1048 958" />
          <path d="M1284 -34 C 1422 182, 1280 468, 1478 912" />
        </g>
        <g className="history-atmosphere__time-ribbons">
          <path d="M-180 712 C 214 522, 512 788, 864 594 S 1392 382, 1636 206" />
          <path d="M-160 754 C 242 576, 544 826, 902 634 S 1418 430, 1624 270" />
          <path d="M-126 794 C 282 632, 576 856, 940 674 S 1442 486, 1598 348" />
        </g>
        <path className="history-atmosphere__stitch" d="M-120 466 C 244 390, 474 546, 782 442 S 1240 304, 1568 430" />
        <g className="history-atmosphere__motes">
          {motes.map(([x, y], index) => (
            <path d="M 0 -4 L 4 0 L 0 4 L -4 0 Z" key={`${x}-${y}`} style={{ '--mote-index': index } as CSSProperties} transform={`translate(${x} ${y})`} />
          ))}
        </g>
      </svg>
    </div>
  )
}
