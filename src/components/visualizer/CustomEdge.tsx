import { BaseEdge, EdgeLabelRenderer, getBezierPath, EdgeProps, Edge } from "@xyflow/react";
import { ReactNode } from "react";

export type CustomEdgeType = Edge<{
  type?: string;
  relationName?: string;
  relationNames?: string[];
  permissionNames?: string[];
  label?: ReactNode; // JSX label content
}>;

// A longer list does not fit between two nodes.
const MAX_LISTED_RELATIONS = 5;

/**
 * RelationsLabel lists the labels of multiple relations that share a single edge.
 */
export function RelationsLabel({ labels }: { labels: ReactNode[] }) {
  // The "+N more" line takes the place of one relation.
  const listed =
    labels.length > MAX_LISTED_RELATIONS ? labels.slice(0, MAX_LISTED_RELATIONS - 1) : labels;

  return (
    <div>
      <strong>Relations:</strong>
      <ul style={{ margin: "2px 0 0 0", paddingLeft: "12px", listStyleType: "disc" }}>
        {listed.map((label, idx) => (
          <li key={idx}>{label}</li>
        ))}
      </ul>
      {listed.length < labels.length && <div>+{labels.length - listed.length} more</div>}
    </div>
  );
}

export default function CustomEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
  markerEnd,
  data,
}: EdgeProps<CustomEdgeType>) {
  // Calculate bezier path and label position
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  return (
    <>
      {/* Render the edge line */}
      <BaseEdge id={id} path={edgePath} markerEnd={markerEnd} style={style} />

      {/* Render complex label using EdgeLabelRenderer if label exists */}
      {data?.label && (
        <EdgeLabelRenderer>
          <div
            // TODO: Make this use Tailwind
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              background: "var(--card)",
              color: "var(--card-foreground)",
              padding: "4px 8px",
              borderRadius: "4px",
              border: "1px solid var(--border)",
              fontSize: "10px",
              lineHeight: "1.2",
              pointerEvents: "all",
            }}
            className="nodrag nopan"
          >
            {data.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
