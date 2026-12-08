import { layoutCells } from "@/lib/sync-settings"
import type { SyncLightSettings } from "@/lib/types"
import { cn } from "@/lib/utils"

const WIDTH = 160
const SCREEN = "#141416"
const IDLE = ["#3a3a3f", "#4a4a50"]

const LAYOUT_NAMES = { columns: "columns", frame: "a frame around the edge", average: "one average color" }

export function LayoutPreview({
  entry,
  segments,
  aspect,
  colors,
  className,
}: {
  entry: SyncLightSettings
  segments: number
  aspect: number
  colors: string[] | null
  className?: string
}) {
  const ratio = Math.min(3.6, Math.max(0.5, aspect))
  const height = Math.round(WIDTH / ratio)
  const cells = layoutCells(entry, segments, WIDTH, height)
  const first = cells.find((cell) => cell.segment === 0)
  const showStart = entry.layout !== "average" && first && Math.min(first.width, first.height) >= 9
  const stand = 10
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${height + stand}`}
      role="img"
      aria-label={`The screen split into ${LAYOUT_NAMES[entry.layout]} for ${segments} segments`}
      className={cn("block w-full", className)}
    >
      <rect x={0} y={0} width={WIDTH} height={height} rx={5} fill={SCREEN} />
      {cells.map((cell, index) => (
        <rect
          key={index}
          x={cell.x}
          y={cell.y}
          width={cell.width}
          height={cell.height}
          fill={colors?.[cell.segment] ?? IDLE[cell.segment % 2]}
          stroke={SCREEN}
          strokeWidth={0.8}
        />
      ))}
      {showStart && first ? (
        <text
          x={first.x + first.width / 2}
          y={first.y + first.height / 2}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={8}
          fontWeight={600}
          fill="#ffffff"
          stroke={SCREEN}
          strokeWidth={2}
          paintOrder="stroke"
        >
          1
        </text>
      ) : null}
      <rect x={WIDTH / 2 - 12} y={height + 2} width={24} height={3} rx={1.5} fill="currentColor" opacity={0.25} />
      <rect x={WIDTH / 2 - 22} y={height + 6} width={44} height={3} rx={1.5} fill="currentColor" opacity={0.25} />
    </svg>
  )
}
